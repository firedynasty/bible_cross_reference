export const copyChapterBooks = [
  ["Genesis", 50], ["Exodus", 40], ["Leviticus", 27], ["Numbers", 36],
  ["Deuteronomy", 34], ["Joshua", 24], ["Judges", 21], ["Ruth", 4],
  ["1 Samuel", 31], ["2 Samuel", 24], ["1 Kings", 22], ["2 Kings", 25],
  ["1 Chronicles", 29], ["2 Chronicles", 36], ["Ezra", 10], ["Nehemiah", 13],
  ["Esther", 10], ["Job", 42], ["Psalms", 150], ["Proverbs", 31],
  ["Ecclesiastes", 12], ["Song of Solomon", 8], ["Isaiah", 66], ["Jeremiah", 52],
  ["Lamentations", 5], ["Ezekiel", 48], ["Daniel", 12], ["Hosea", 14],
  ["Joel", 3], ["Amos", 9], ["Obadiah", 1], ["Jonah", 4], ["Micah", 7],
  ["Nahum", 3], ["Habakkuk", 3], ["Zephaniah", 3], ["Haggai", 2],
  ["Zechariah", 14], ["Malachi", 4], ["Matthew", 28], ["Mark", 16],
  ["Luke", 24], ["John", 21], ["Acts", 28], ["Romans", 16],
  ["1 Corinthians", 16], ["2 Corinthians", 13], ["Galatians", 6], ["Ephesians", 6],
  ["Philippians", 4], ["Colossians", 4], ["1 Thessalonians", 5], ["2 Thessalonians", 3],
  ["1 Timothy", 6], ["2 Timothy", 4], ["Titus", 3], ["Philemon", 1],
  ["Hebrews", 13], ["James", 5], ["1 Peter", 5], ["2 Peter", 3],
  ["1 John", 5], ["2 John", 1], ["3 John", 1], ["Jude", 1], ["Revelation", 22],
].map(([name, chapterCount]) => ({ name, chapterCount }));

let webBibleRequest;
let chapterSummariesRequest;

const fetchJson = async (filename) => {
  const response = await fetch(`${process.env.PUBLIC_URL}/${filename}`);
  if (!response.ok) {
    throw new Error(`Could not load ${filename} (${response.status})`);
  }
  return response.json();
};

export const loadWebBible = () => {
  if (!webBibleRequest) {
    webBibleRequest = fetchJson("en_web.json").catch((error) => {
      webBibleRequest = null;
      throw error;
    });
  }
  return webBibleRequest;
};

export const loadChapterSummaries = () => {
  if (!chapterSummariesRequest) {
    chapterSummariesRequest = fetchJson("chapter_summaries.json").catch((error) => {
      chapterSummariesRequest = null;
      throw error;
    });
  }
  return chapterSummariesRequest;
};

const sortChapters = (chapters) => [...new Set(chapters)].sort((a, b) => a - b);

export const formatBibleChapters = (bookName, bookIndex, chapters, bible) => {
  const book = bible[bookIndex];
  if (!book) {
    throw new Error(`Could not find ${bookName} in the WEB Bible`);
  }

  return sortChapters(chapters).map((chapter) => {
    const verses = book.chapters[chapter - 1];
    if (!verses) {
      throw new Error(`Could not find ${bookName} ${chapter} in the WEB Bible`);
    }
    return `${bookName} ${chapter}\n${verses.join("\n")}`;
  }).join("\n\n");
};

export const formatSummaryChapters = (bookName, chapters, summaries) => (
  sortChapters(chapters).map((chapter) => {
    const key = `${bookName} ${chapter}`;
    const summary = summaries[key];
    if (!summary) {
      throw new Error(`Could not find the summary for ${key}`);
    }

    const sections = summary.sections.map((section) => (
      `${section.start_verse}-${section.end_verse}  ${section.heading}`
    )).join("\n");

    return `${key}\n${summary.overview}\n\nSections:\n${sections}`;
  }).join("\n\n")
);
