#!/usr/bin/env python3
"""
Build one JSON file per book from the per-chapter CSVs:

    public/chinese_breakdown/<book>/<book>_<chapter>.csv
      -> public/chinese_breakdown_books/<book>.json

The Chinese modal loads only the file for the book being viewed (there is no
combined public/chinese_breakdown.json any more; it was 32 MB loaded at startup).

Per-book layout: { "1": [ { "number": 1, "sentence": "...", "words": [ {"zh": ..., "pinyin": ..., "en": ...} ] } ] }
The file name is the CSV folder name ("song_of_solomon", "1_samuel"), which
is the same slug the modal computes (book name lowercased, spaces -> "_").

Usage:
  python3 combine_chinese_breakdown.py
"""

import csv
import json
import os

IN_DIR = os.path.join('public', 'chinese_breakdown')
OUT_DIR = os.path.join('public', 'chinese_breakdown_books')


def parse_chapter(path):
    verses = []
    current = None
    with open(path, encoding='utf-8', newline='') as f:
        for row in csv.reader(f):
            if not any(row):
                continue
            zh = row[0] if row else ''
            if zh == 'Chinese':  # header row
                continue
            if zh.startswith('Verse ') and zh[6:].isdigit():
                current = {'number': int(zh[6:]), 'sentence': None, 'words': []}
                verses.append(current)
            elif current is not None and current['sentence'] is None:
                current['sentence'] = zh
            elif current is not None:
                row += [''] * (3 - len(row))
                current['words'].append({'zh': row[0], 'pinyin': row[1], 'en': row[2]})
    return verses


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    books = 0
    total = 0
    for book_dir in sorted(os.listdir(IN_DIR)):
        book_path = os.path.join(IN_DIR, book_dir)
        if not os.path.isdir(book_path):
            continue
        chapters = {}
        for name in os.listdir(book_path):
            if not name.endswith('.csv'):
                continue
            chap = int(name.rsplit('_', 1)[1][:-4])
            verses = parse_chapter(os.path.join(book_path, name))
            if verses:
                chapters[str(chap)] = verses
        if not chapters:
            continue
        # Chapters in numeric order so the output is stable between runs
        chapters = {k: chapters[k] for k in sorted(chapters, key=int)}
        out_path = os.path.join(OUT_DIR, book_dir + '.json')
        with open(out_path, 'w', encoding='utf-8') as f:
            json.dump(chapters, f, ensure_ascii=False, separators=(',', ':'))
        books += 1
        total += len(chapters)

    print(f'{OUT_DIR}/: {books} books, {total} chapters')


if __name__ == '__main__':
    main()
