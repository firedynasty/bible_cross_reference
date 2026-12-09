#!/usr/bin/env python3
"""Generate Chinese Bible word glosses using OpenAI plus local NLP.

Segmentation and tone-marked pinyin come from natural_nlp.
OpenAI supplies only short, context-aware English glosses for those fixed tokens.
The output CSV uses the Verse N layout consumed by combine_chinese_breakdown.py.

Before glossing, a cheap name pass asks OpenAI for the proper names in each
chapter and feeds them to jieba, so transliterations stay whole (約拿 instead of
約 + 拿). Harvested names are cached in chinese_bible_names.json and reused.

Usage:
    export OPENAI_API_KEY='your-api-key'

    python3 generate_chinese_breakdown_openai.py Exodus 1       # one chapter
    python3 generate_chinese_breakdown_openai.py Exodus         # whole book
    python3 generate_chinese_breakdown_openai.py all            # whole Bible
    python3 generate_chinese_breakdown_openai.py all --dry-run   # segment only, no API
    python3 generate_chinese_breakdown_openai.py all --workers 6

Chapters that already have a CSV are skipped, so an interrupted run resumes by
re-running the same command. A chapter that fails does not stop the run: it is
listed at the end and picked up by the next run.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path


REPO_DIR = Path(__file__).resolve().parent
DEFAULT_NATURAL_NLP = Path(
    "/Users/stanleytan/Documents/technical/ollama/natural_nlp"
)
DEFAULT_MODEL = "gpt-6-luna"
OPENAI_URL = "https://api.openai.com/v1/chat/completions"
INPUT_USD_PER_MILLION = 0.10
OUTPUT_USD_PER_MILLION = 0.50

# Canonical order, matching the folder names in bible_chinese/ (and the
# BIBLE_BOOKS list in convert_chinese_bible.py).
BIBLE_BOOKS = [
    "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua",
    "Judges", "Ruth", "1_Samuel", "2_Samuel", "1_Kings", "2_Kings",
    "1_Chronicles", "2_Chronicles", "Ezra", "Nehemiah", "Esther", "Job",
    "Psalms", "Proverbs", "Ecclesiastes", "Song_of_Solomon", "Isaiah",
    "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
    "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai",
    "Zechariah", "Malachi", "Matthew", "Mark", "Luke", "John", "Acts",
    "Romans", "1_Corinthians", "2_Corinthians", "Galatians", "Ephesians",
    "Philippians", "Colossians", "1_Thessalonians", "2_Thessalonians",
    "1_Timothy", "2_Timothy", "Titus", "Philemon", "Hebrews", "James",
    "1_Peter", "2_Peter", "1_John", "2_John", "3_John", "Jude", "Revelation",
]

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

NAMES_SCHEMA = {
    "type": "object",
    "properties": {"names": {"type": "array", "items": {"type": "string"}}},
    "required": ["names"],
    "additionalProperties": False,
}

NAMES_SYSTEM_PROMPT = (
    "You find proper-name spans in Traditional Chinese Bible text (CUV)."
)

NAMES_USER_PROMPT = (
    "List every proper name (people, peoples, places, gods, titles used as "
    "names) that appears in the text below, each copied EXACTLY as a "
    "contiguous substring of the text, longest form first. Do not invent names "
    "that are not present verbatim. Do not include common nouns.\n\nText:\n"
)

CJK_ONLY = re.compile(r"^[㐀-鿿]{2,10}$")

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


def ask_openai(
    records: list[dict],
    model: str,
    book: str,
    chapter: int,
    timeout: int,
):
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set in this terminal.")

    body = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": make_batch_prompt(records, book, chapter)},
        ],
        "response_format": {
            "type": "json_schema",
            "json_schema": {
                "name": "chinese_bible_glosses",
                "strict": True,
                "schema": GLOSS_SCHEMA,
            },
        },
        "reasoning_effort": "none",
        "max_completion_tokens": 12000,
    }
    request = urllib.request.Request(
        OPENAI_URL,
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"OpenAI API returned HTTP {exc.code}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Could not reach the OpenAI API: {exc}") from exc
    try:
        result = json.loads(payload["choices"][0]["message"]["content"])
        usage = payload.get("usage", {})
        return result, usage
    except (KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"OpenAI returned invalid JSON content: {exc}") from exc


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
    book: str,
    chapter: int,
    timeout: int,
    retries: int,
) -> tuple[dict[int, list[str]], int, int]:
    last_error: Exception | None = None
    input_tokens = 0
    output_tokens = 0
    for attempt in range(retries + 1):
        try:
            result, usage = ask_openai(records, model, book, chapter, timeout)
            glosses = validate_glosses(records, result)
            input_tokens += int(usage.get("prompt_tokens", 0))
            output_tokens += int(usage.get("completion_tokens", 0))
            return glosses, input_tokens, output_tokens
        except (ValueError, RuntimeError) as exc:
            last_error = exc
            if attempt < retries:
                time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"OpenAI failed to return aligned glosses: {last_error}")


# ---------------------------------------------------------------------------
# Proper-name pass: keep transliterations whole when jieba segments
# ---------------------------------------------------------------------------

NAMES_CACHE = REPO_DIR / "chinese_bible_names.json"


def ask_openai_names(text: str, model: str, timeout: int) -> tuple[list[str], int, int]:
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set in this terminal.")
    body = {
        "model": model,
        "messages": [
            {"role": "system", "content": NAMES_SYSTEM_PROMPT},
            {"role": "user", "content": NAMES_USER_PROMPT + text},
        ],
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "names", "strict": True, "schema": NAMES_SCHEMA},
        },
        "reasoning_effort": "none",
        "max_completion_tokens": 4000,
    }
    request = urllib.request.Request(
        OPENAI_URL,
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"OpenAI API returned HTTP {exc.code}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Could not reach the OpenAI API: {exc}") from exc
    content = json.loads(payload["choices"][0]["message"]["content"])
    usage = payload.get("usage", {})
    names = content.get("names", [])
    # Only keep spans that really occur in this chapter: the model must not be
    # able to widen jieba's dictionary with anything it invented.
    kept = sorted({
        name for name in names
        if isinstance(name, str) and CJK_ONLY.match(name) and name in text
    })
    return kept, int(usage.get("prompt_tokens", 0)), int(usage.get("completion_tokens", 0))


def names_from_existing_csvs() -> set[str]:
    """Proper names already glossed "(name)" in generated CSVs (e.g. Genesis)."""
    found: set[str] = set()
    root = REPO_DIR / "public" / "chinese_breakdown"
    if not root.is_dir():
        return found
    for path in root.glob("*/*.csv"):
        try:
            with path.open(encoding="utf-8", newline="") as handle:
                for row in csv.reader(handle):
                    if len(row) >= 3 and row[1].strip() and "(name)" in row[2]:
                        if CJK_ONLY.match(row[0]):
                            found.add(row[0])
        except OSError:
            continue
    return found


def harvest_names(
    targets: list[tuple[str, int]],
    args: argparse.Namespace,
) -> tuple[set[str], int, int]:
    """Collect proper names for every target chapter, caching to disk."""
    cache: dict[str, list[str]] = {}
    if NAMES_CACHE.is_file():
        try:
            cache = json.loads(NAMES_CACHE.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            cache = {}

    missing = [
        (book, chapter)
        for book, chapter in targets
        if f"{book} {chapter}" not in cache
    ]
    if args.dry_run:
        missing = []  # a dry run spends nothing; use whatever is already cached
    input_tokens = 0
    output_tokens = 0
    if missing:
        print(f"Name pass: {len(targets) - len(missing)} chapter(s) cached, {len(missing)} to fetch...")
        lock = threading.Lock()
        done = 0

        def fetch(book: str, chapter: int):
            text = "\n".join(read_verses(source_path(book, chapter)))
            return book, chapter, ask_openai_names(text, args.model, args.timeout)

        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            futures = [pool.submit(fetch, book, chapter) for book, chapter in missing]
            for future in as_completed(futures):
                try:
                    book, chapter, (chapter_names, in_tok, out_tok) = future.result()
                except Exception as exc:
                    print(f"  name pass failed for a chapter: {exc}", file=sys.stderr)
                    continue
                with lock:
                    cache[f"{book} {chapter}"] = chapter_names
                    input_tokens += in_tok
                    output_tokens += out_tok
                    done += 1
                    if done % 50 == 0 or done == len(missing):
                        print(f"  names: {done}/{len(missing)} chapters")
                        NAMES_CACHE.write_text(
                            json.dumps(cache, ensure_ascii=False, indent=0, sort_keys=True),
                            encoding="utf-8",
                        )
        NAMES_CACHE.write_text(
            json.dumps(cache, ensure_ascii=False, indent=0, sort_keys=True),
            encoding="utf-8",
        )

    names: set[str] = set()
    for values in cache.values():
        names.update(values)
    names.update(names_from_existing_csvs())
    if args.names_file:
        extra = Path(args.names_file).read_text(encoding="utf-8").split()
        names.update(name for name in extra if CJK_ONLY.match(name))
    return names, input_tokens, output_tokens


NAME_JIEBA_FREQ = 100_000


def prune_name_candidates(names: set[str], cedict: dict) -> set[str]:
    """Drop spans that are really a name plus an ordinary word.

    The model is asked for verbatim substrings, so it occasionally returns
    something like 約拿大大 ("Jonah greatly") out of 約拿因這棵蓖麻大大喜樂.
    Feeding that to jieba would glue a real word onto the name. A one-character
    tail is left alone, so 尼尼微人 and 耶和華神 survive, as in the Genesis CSVs.
    """
    kept = set(names)
    for candidate in sorted(names, key=len, reverse=True):
        for split in range(2, len(candidate) - 1):
            head, tail = candidate[:split], candidate[split:]
            if (head in names and tail in cedict) or (tail in names and head in cedict):
                kept.discard(candidate)
                break
    return kept


def teach_jieba(names: set[str], natural_nlp_dir: Path) -> None:
    """Add each name, and its Simplified form, to jieba's dictionary.

    natural_nlp converts Traditional text to Simplified before segmenting, so
    the Simplified form is the one that actually steers word boundaries. The
    high frequency makes a name beat an overlapping common word, so
    約拿出城 segments as 約拿 + 出 + 城 rather than 約 + 拿出 + 城.
    """
    sys.path.insert(0, str(natural_nlp_dir))
    import jieba
    import opencc

    to_simplified = opencc.OpenCC("t2s")
    for name in names:
        jieba.add_word(name, freq=NAME_JIEBA_FREQ)
        simplified = to_simplified.convert(name)
        if simplified != name:
            jieba.add_word(simplified, freq=NAME_JIEBA_FREQ)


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


# ---------------------------------------------------------------------------
# Chapter / book / whole-Bible planning
# ---------------------------------------------------------------------------


def source_path(book_folder: str, chapter: int) -> Path:
    slug = book_folder.lower()
    return REPO_DIR / "bible_chinese" / book_folder / f"{slug}_{chapter}.txt"


def output_path(book_folder: str, chapter: int) -> Path:
    slug = book_folder.lower()
    return REPO_DIR / "public" / "chinese_breakdown" / slug / f"{slug}_{chapter}.csv"


def chapters_of(book_folder: str) -> list[int]:
    folder = REPO_DIR / "bible_chinese" / book_folder
    if not folder.is_dir():
        raise RuntimeError(f"No source folder for {book_folder}: {folder}")
    numbers = []
    for name in folder.iterdir():
        if name.suffix != ".txt":
            continue
        tail = name.stem.rsplit("_", 1)[-1]
        if tail.isdigit():
            numbers.append(int(tail))
    if not numbers:
        raise RuntimeError(f"No chapter .txt files in {folder}")
    return sorted(numbers)


def resolve_book(name: str) -> str:
    """Accept "Exodus", "exodus", "1 Samuel", "1_samuel", "song of solomon"."""
    wanted = name.strip().replace(" ", "_").lower()
    for book in BIBLE_BOOKS:
        if book.lower() == wanted:
            return book
    raise RuntimeError(
        f"Unknown book {name!r}. Use one of the 66 folder names in "
        "bible_chinese/, e.g. Genesis, 1_Samuel, Song_of_Solomon, or 'all'."
    )


def plan_targets(book_argument: str | None, chapter_argument: int | None) -> list[tuple[str, int]]:
    if book_argument is None or book_argument.lower() in {"all", "bible"}:
        if chapter_argument is not None:
            raise RuntimeError("A chapter number needs a book name.")
        return [(book, chapter) for book in BIBLE_BOOKS for chapter in chapters_of(book)]
    book = resolve_book(book_argument)
    if chapter_argument is not None:
        return [(book, chapter_argument)]
    return [(book, chapter) for chapter in chapters_of(book)]


def segment_chapter(
    chinese_text_to_rows,
    cedict: dict,
    verses: list[str],
    join_pinyin: bool,
) -> tuple[dict[int, list[dict[str, str]]], list[dict], list[int]]:
    """Split every verse into tokens. Returns (words_by_verse, records, empty_verses).

    A verse with no Chinese tokens (the known corrupt "a" placeholder lines in
    bible_chinese) is kept in the CSV with no word rows, so verse numbering
    stays aligned with the app, and its number is reported back to the caller.
    """
    words_by_verse: dict[int, list[dict[str, str]]] = {}
    records: list[dict] = []
    empty_verses: list[int] = []
    for number, sentence in enumerate(verses, 1):
        tokens = get_tokens(chinese_text_to_rows, sentence, cedict)
        if join_pinyin:
            for token in tokens:
                token["pinyin"] = token["pinyin"].replace(" ", "")
        words_by_verse[number] = tokens
        if not tokens:
            empty_verses.append(number)
            continue
        records.append(
            {
                "verse": number,
                "sentence": sentence,
                "tokens": [token["zh"] for token in tokens],
            }
        )
    return words_by_verse, records, empty_verses


class ChapterResult:
    def __init__(self, book: str, chapter: int):
        self.book = book
        self.chapter = chapter
        self.status = "ok"          # ok | skipped | failed | dry-run
        self.verses = 0
        self.tokens = 0
        self.input_tokens = 0
        self.output_tokens = 0
        self.empty_verses: list[int] = []
        self.error: str | None = None
        self.seconds = 0.0

    @property
    def cost(self) -> float:
        return (
            self.input_tokens * INPUT_USD_PER_MILLION
            + self.output_tokens * OUTPUT_USD_PER_MILLION
        ) / 1_000_000


def generate_chapter(
    book: str,
    chapter: int,
    chinese_text_to_rows,
    cedict: dict,
    args: argparse.Namespace,
) -> ChapterResult:
    result = ChapterResult(book, chapter)
    started = time.monotonic()
    destination = output_path(book, chapter)
    if destination.exists() and not args.overwrite:
        result.status = "skipped"
        return result

    try:
        verses = read_verses(source_path(book, chapter))
        if not verses:
            raise RuntimeError(f"No verses found in {source_path(book, chapter)}")
        words_by_verse, records, empty_verses = segment_chapter(
            chinese_text_to_rows, cedict, verses, args.join_pinyin
        )
        result.verses = len(verses)
        result.tokens = sum(len(words) for words in words_by_verse.values())
        result.empty_verses = empty_verses

        if args.dry_run:
            result.status = "dry-run"
            return result

        if not records:
            raise RuntimeError("no verse in this chapter produced Chinese tokens")

        batches = [
            records[i : i + args.batch_size]
            for i in range(0, len(records), args.batch_size)
        ]
        for batch in batches:
            glosses, input_tokens, output_tokens = gloss_batch(
                batch, args.model, book.replace("_", " "), chapter, args.timeout, args.retries
            )
            result.input_tokens += input_tokens
            result.output_tokens += output_tokens
            for record in batch:
                number = record["verse"]
                for token, meaning in zip(words_by_verse[number], glosses[number]):
                    token["en"] = meaning

        write_chapter(destination, verses, words_by_verse)
    except Exception as exc:  # one bad chapter must not stop the run
        result.status = "failed"
        result.error = str(exc)
    finally:
        result.seconds = time.monotonic() - started
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "book",
        nargs="?",
        help='book folder name ("Exodus", "1_Samuel"), or "all" for the whole Bible',
    )
    parser.add_argument("chapter", nargs="?", type=int, help="chapter number (omit for the whole book)")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--natural-nlp", type=Path, default=DEFAULT_NATURAL_NLP)
    parser.add_argument("--batch-size", type=int, default=22, help="verses per OpenAI request")
    parser.add_argument("--workers", type=int, default=4, help="chapters glossed in parallel")
    parser.add_argument("--limit", type=int, help="stop after this many chapters are generated")
    parser.add_argument("--timeout", type=int, default=180)
    parser.add_argument("--retries", type=int, default=1)
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="segment with natural_nlp only: no OpenAI calls, no CSVs written",
    )
    parser.add_argument(
        "--no-names",
        action="store_true",
        help="skip the proper-name pass (names may then be split: 約 + 拿)",
    )
    parser.add_argument(
        "--names-file",
        help="extra proper names to feed jieba, one per line",
    )
    parser.add_argument(
        "--join-pinyin",
        action="store_true",
        help='write pinyin without syllable spaces ("qichu" style), as in the Genesis CSVs',
    )
    parser.add_argument("--no-combine", action="store_true", help="skip rebuilding public/chinese_breakdown_books/")
    args = parser.parse_args()
    if args.batch_size < 1:
        parser.error("--batch-size must be at least 1")
    if args.workers < 1:
        parser.error("--workers must be at least 1")
    if args.retries < 0:
        parser.error("--retries cannot be negative")
    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be at least 1")

    if args.book is None:
        parser.error('name a book, or "all" for the whole Bible')
    targets = plan_targets(args.book, args.chapter)
    pending = [
        (book, chapter)
        for book, chapter in targets
        if args.overwrite or not output_path(book, chapter).exists()
    ]
    already = len(targets) - len(pending)
    if args.limit is not None:
        pending = pending[: args.limit]

    print(
        f"{len(targets)} chapter(s) requested; {already} already generated; "
        f"{len(pending)} to do."
    )
    if not pending:
        if not args.dry_run and not args.no_combine:
            run_combiner()
        return

    chinese_text_to_rows, load_cedict = load_natural_nlp(args.natural_nlp)
    print("Loading CC-CEDICT...")
    cedict = load_cedict()
    # Warm jieba's prefix dictionary on the main thread before fanning out.
    get_tokens(chinese_text_to_rows, "起初神創造天地", cedict)

    name_input_tokens = name_output_tokens = 0
    if not args.no_names:
        names, name_input_tokens, name_output_tokens = harvest_names(pending, args)
        pruned = prune_name_candidates(names, cedict)
        teach_jieba(pruned, args.natural_nlp)
        print(
            f"Name pass: {len(pruned):,} proper names added to the segmenter "
            f"({len(names) - len(pruned)} rejected as name + ordinary word)."
        )

    results: list[ChapterResult] = []
    totals = {"input": name_input_tokens, "output": name_output_tokens, "verses": 0, "ok": 0, "failed": 0}
    lock = threading.Lock()
    started = time.monotonic()
    workers = 1 if args.dry_run else args.workers

    def report(result: ChapterResult) -> None:
        with lock:
            results.append(result)
            totals["input"] += result.input_tokens
            totals["output"] += result.output_tokens
            totals["verses"] += result.verses
            if result.status == "failed":
                totals["failed"] += 1
            elif result.status in {"ok", "dry-run"}:
                totals["ok"] += 1
            done = len(results)
            run_cost = (
                totals["input"] * INPUT_USD_PER_MILLION
                + totals["output"] * OUTPUT_USD_PER_MILLION
            ) / 1_000_000
            label = f"{result.book.replace('_', ' ')} {result.chapter}"
            if result.status == "failed":
                print(f"[{done}/{len(pending)}] {label}: FAILED — {result.error}", file=sys.stderr)
            elif result.status == "dry-run":
                note = f" (no tokens in verse(s) {result.empty_verses})" if result.empty_verses else ""
                print(f"[{done}/{len(pending)}] {label}: {result.verses} verses, {result.tokens} tokens{note}")
            else:
                note = f" (no tokens in verse(s) {result.empty_verses})" if result.empty_verses else ""
                print(
                    f"[{done}/{len(pending)}] {label}: {result.verses} verses, "
                    f"{result.tokens} tokens, {result.seconds:.0f}s, "
                    f"${result.cost:.4f} — run total ${run_cost:.2f}{note}"
                )

    try:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {
                pool.submit(generate_chapter, book, chapter, chinese_text_to_rows, cedict, args): (book, chapter)
                for book, chapter in pending
            }
            for future in as_completed(futures):
                report(future.result())
    except KeyboardInterrupt:
        print("\nInterrupted. Finished chapters are on disk; re-run to resume.", file=sys.stderr)

    elapsed = time.monotonic() - started
    run_cost = (
        totals["input"] * INPUT_USD_PER_MILLION
        + totals["output"] * OUTPUT_USD_PER_MILLION
    ) / 1_000_000
    print(
        f"\nDone: {totals['ok']} chapter(s), {totals['verses']:,} verses in "
        f"{elapsed / 60:.1f} min."
    )
    if not args.dry_run:
        print(
            f"API usage: {totals['input']:,} input + {totals['output']:,} output tokens; "
            f"estimated cost ${run_cost:.4f} at current {args.model} rates."
        )

    empty = [
        (result.book, result.chapter, result.empty_verses)
        for result in results
        if result.empty_verses
    ]
    if empty:
        print(
            f"\n{sum(len(v) for _, _, v in empty)} verse(s) in "
            f"{len(empty)} chapter(s) had no Chinese text in bible_chinese "
            "(the known corrupt 'a' placeholder lines) and were written with no "
            "word rows:"
        )
        for book, chapter, numbers in sorted(empty):
            print(f"  {book.replace('_', ' ')} {chapter}: verse(s) {', '.join(map(str, numbers))}")

    failures = [result for result in results if result.status == "failed"]
    if failures:
        report_path = REPO_DIR / "chinese_breakdown_failures.txt"
        report_path.write_text(
            "\n".join(
                f"{result.book} {result.chapter}\t{result.error}" for result in sorted(
                    failures, key=lambda item: (item.book, item.chapter)
                )
            )
            + "\n",
            encoding="utf-8",
        )
        print(f"\n{len(failures)} chapter(s) failed; details in {report_path}.")
        print("Re-run the same command to retry only those chapters.")

    if not args.dry_run and not args.no_combine:
        run_combiner()


def run_combiner() -> None:
    import subprocess

    combine_script = REPO_DIR / "combine_chinese_breakdown.py"
    subprocess.run([sys.executable, str(combine_script)], cwd=REPO_DIR, check=True)


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, ValueError, OSError) as exc:
        sys.exit(f"ERROR: {exc}")
