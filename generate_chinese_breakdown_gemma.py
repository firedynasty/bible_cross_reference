#!/usr/bin/env python3
"""Generate one Chinese Bible chapter using local NLP plus Ollama Gemma.

Segmentation and tone-marked pinyin come from Stanley's natural_nlp project.
Gemma supplies only short, context-aware English glosses for those fixed tokens.
The output CSV uses the Verse N layout consumed by combine_chinese_breakdown.py.

Usage:
    python3 generate_chinese_breakdown_gemma.py Exodus 1
    python3 generate_chinese_breakdown_gemma.py Exodus 1 --overwrite
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path


REPO_DIR = Path(__file__).resolve().parent
DEFAULT_NATURAL_NLP = Path(
    "/Users/stanleytan/Documents/technical/ollama/natural_nlp"
)
DEFAULT_MODEL = "gemma4:e4b"
DEFAULT_OLLAMA_HOST = "http://127.0.0.1:11434"

GLOSS_SCHEMA = {
    "type": "object",
    "properties": {
        "verses": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "verse": {"type": "integer"},
                    "words": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "zh": {"type": "string"},
                                "en": {"type": "string"},
                            },
                            "required": ["zh", "en"],
                            "additionalProperties": False,
                        },
                    },
                },
                "required": ["verse", "words"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["verses"],
    "additionalProperties": False,
}

SYSTEM_PROMPT = """You provide concise, learner-friendly English glosses for
pre-segmented Traditional Chinese Bible text. Use the verse and nearby verses
to choose the intended meaning, including biblical names and terms.

The supplied Chinese tokens are authoritative. Return exactly one gloss for
each token, in the same order. Copy every zh token exactly. Never split, join,
omit, reorder, or add tokens. Punctuation is not included in the token list and
must not be added. Return only the requested JSON object."""


def load_natural_nlp(natural_nlp_dir: Path):
    if not (natural_nlp_dir / "chinese_csv.py").is_file():
        raise RuntimeError(
            f"Could not find chinese_csv.py in {natural_nlp_dir}. "
            "Pass --natural-nlp with the natural_nlp project path."
        )
    sys.path.insert(0, str(natural_nlp_dir))
    try:
        from chinese_csv import chinese_text_to_rows, load_cedict
    except Exception as exc:
        raise RuntimeError(
            "Could not import natural_nlp. Install its requirements into this "
            f"Python environment (see {natural_nlp_dir / 'requirements.txt'}): {exc}"
        ) from exc
    return chinese_text_to_rows, load_cedict


def read_verses(path: Path) -> list[str]:
    if not path.is_file():
        raise RuntimeError(f"Chinese source chapter not found: {path}")
    # bible_chinese stores one verse per line, with spaces added around some
    # punctuation. The app displays the original verse without those spaces.
    return [line.strip().replace(" ", "") for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def get_tokens(chinese_text_to_rows, verse: str, cedict: dict) -> list[dict[str, str]]:
    rows = chinese_text_to_rows(verse, cedict)
    # natural_nlp can emit multiple sentence and Dialogue header rows for one
    # verse. Rows with pinyin are the word rows; punctuation is already skipped.
    return [
        {"zh": row[0], "pinyin": row[1]}
        for row in rows[1:]
        if len(row) >= 2 and row[1].strip()
    ]


def make_batch_prompt(records: list[dict], book: str, chapter: int) -> str:
    return (
        f"Bible context: {book}, chapter {chapter}.\n"
        "Give a short English meaning for each supplied word token. Keep the "
        "tokens exactly as listed; do not provide pinyin or a full-verse "
        "translation. Use the verse context to gloss each occurrence.\n\n"
        "Return this shape: {\"verses\":[{\"verse\":1,\"words\":["
        "{\"zh\":\"token copied exactly\",\"en\":\"short gloss\"}]}]}\n\n"
        "Input:\n"
        + json.dumps(records, ensure_ascii=False, separators=(",", ":"))
    )


def ask_gemma(
    records: list[dict],
    model: str,
    ollama_host: str,
    book: str,
    chapter: int,
    timeout: int,
) -> dict:
    body = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": make_batch_prompt(records, book, chapter)},
        ],
        "format": GLOSS_SCHEMA,
        "stream": False,
        "think": False,
        "keep_alive": "30m",
        "options": {"temperature": 0},
    }
    request = urllib.request.Request(
        ollama_host.rstrip("/") + "/api/chat",
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.URLError as exc:
        raise RuntimeError(
            f"Could not reach Ollama at {ollama_host}. Start Ollama and make "
            f"sure {model} is available: {exc}"
        ) from exc
    try:
        return json.loads(payload["message"]["content"])
    except (KeyError, TypeError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Ollama returned invalid JSON content: {exc}") from exc


def validate_glosses(records: list[dict], result: dict) -> dict[int, list[str]]:
    returned = result.get("verses")
    if not isinstance(returned, list):
        raise ValueError("response has no verses array")
    expected_ids = [record["verse"] for record in records]
    if [item.get("verse") for item in returned] != expected_ids:
        raise ValueError("verse numbers or order differ from the request")

    glosses: dict[int, list[str]] = {}
    for record, item in zip(records, returned):
        words = item.get("words")
        expected_tokens = record["tokens"]
        if not isinstance(words, list):
            raise ValueError(f"verse {record['verse']} has no words array")
        actual_tokens = [word.get("zh") for word in words]
        if actual_tokens != expected_tokens:
            raise ValueError(
                f"verse {record['verse']} tokens changed: "
                f"expected {expected_tokens!r}, got {actual_tokens!r}"
            )
        meanings = [word.get("en", "").strip() for word in words]
        if any(not meaning for meaning in meanings):
            raise ValueError(f"verse {record['verse']} has an empty gloss")
        glosses[record["verse"]] = meanings
    return glosses


def gloss_batch(
    records: list[dict],
    model: str,
    ollama_host: str,
    book: str,
    chapter: int,
    timeout: int,
    retries: int,
) -> dict[int, list[str]]:
    last_error: Exception | None = None
    for attempt in range(retries + 1):
        try:
            return validate_glosses(
                records, ask_gemma(records, model, ollama_host, book, chapter, timeout)
            )
        except (ValueError, RuntimeError) as exc:
            last_error = exc
            if attempt < retries:
                print(f"  batch validation failed; retry {attempt + 1}: {exc}", file=sys.stderr)
    raise RuntimeError(f"Gemma failed to return aligned glosses: {last_error}")


def write_chapter(path: Path, verses: list[str], words_by_verse: dict[int, list[dict]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = path.with_suffix(path.suffix + ".tmp")
    with temporary_path.open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(["Chinese", "Pinyin", "English meaning"])
        for number, sentence in enumerate(verses, 1):
            writer.writerow([f"Verse {number}", "", ""])
            writer.writerow([sentence, "", ""])
            writer.writerows(
                [word["zh"], word["pinyin"], word["en"]]
                for word in words_by_verse[number]
            )
    temporary_path.replace(path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("book", help='book folder name, e.g. "Exodus"')
    parser.add_argument("chapter", type=int, help="chapter number")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--ollama-host", default=DEFAULT_OLLAMA_HOST)
    parser.add_argument("--natural-nlp", type=Path, default=DEFAULT_NATURAL_NLP)
    parser.add_argument("--batch-size", type=int, default=5)
    parser.add_argument("--timeout", type=int, default=300)
    parser.add_argument("--retries", type=int, default=1)
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args()
    if args.batch_size < 1:
        parser.error("--batch-size must be at least 1")
    if args.retries < 0:
        parser.error("--retries cannot be negative")

    book_folder = args.book.replace(" ", "_")
    slug = book_folder.lower()
    source_path = REPO_DIR / "bible_chinese" / book_folder / f"{slug}_{args.chapter}.txt"
    output_path = REPO_DIR / "public" / "chinese_breakdown" / slug / f"{slug}_{args.chapter}.csv"
    if output_path.exists() and not args.overwrite:
        print(f"{args.book} {args.chapter}: exists, skipping ({output_path})")
        return

    chinese_text_to_rows, load_cedict = load_natural_nlp(args.natural_nlp)
    verses = read_verses(source_path)
    if not verses:
        raise RuntimeError(f"No verses found in {source_path}")
    print(f"Loading CC-CEDICT for {len(verses)} verses...")
    cedict = load_cedict()

    words_by_verse: dict[int, list[dict[str, str]]] = {}
    records: list[dict] = []
    for number, sentence in enumerate(verses, 1):
        tokens = get_tokens(chinese_text_to_rows, sentence, cedict)
        if not tokens:
            raise RuntimeError(f"Verse {number} produced no Chinese word tokens")
        words_by_verse[number] = tokens
        records.append(
            {
                "verse": number,
                "sentence": sentence,
                "tokens": [token["zh"] for token in tokens],
            }
        )

    started = time.monotonic()
    batches = [records[i : i + args.batch_size] for i in range(0, len(records), args.batch_size)]
    for batch_no, batch in enumerate(batches, 1):
        print(
            f"Glossing verses {batch[0]['verse']}-{batch[-1]['verse']} "
            f"({batch_no}/{len(batches)}) with {args.model}..."
        )
        glosses = gloss_batch(
            batch,
            args.model,
            args.ollama_host,
            args.book,
            args.chapter,
            args.timeout,
            args.retries,
        )
        for record in batch:
            for token, meaning in zip(words_by_verse[record["verse"]], glosses[record["verse"]]):
                token["en"] = meaning

    write_chapter(output_path, verses, words_by_verse)
    elapsed = time.monotonic() - started
    print(f"{args.book} {args.chapter}: {len(verses)} verses -> {output_path} ({elapsed:.1f}s)")

    combine_script = REPO_DIR / "combine_chinese_breakdown.py"
    import subprocess

    subprocess.run([sys.executable, str(combine_script)], cwd=REPO_DIR, check=True)


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, ValueError, OSError) as exc:
        sys.exit(f"ERROR: {exc}")
