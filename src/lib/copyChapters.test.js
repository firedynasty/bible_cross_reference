import { formatBibleChapters, formatSummaryChapters } from "./copyChapters";

describe("copy chapter formatting", () => {
  it("copies Bible chapters in numerical order with one unnumbered verse per line", () => {
    const bible = [{ chapters: [["1:1", "1:2"], ["2:1"], ["3:1", "3:2"]] }];

    expect(formatBibleChapters("Genesis", 0, [3, 1], bible)).toBe(
      "Genesis 1\n1:1\n1:2\n\nGenesis 3\n3:1\n3:2"
    );
  });

  it("formats overview paragraphs and section lines", () => {
    const summaries = {
      "Genesis 1": {
        overview: "The first overview.",
        sections: [{ start_verse: 1, end_verse: 5, heading: "Creation of Light" }],
      },
      "Genesis 2": {
        overview: "The second overview.",
        sections: [{ start_verse: 1, end_verse: 3, heading: "Rest" }],
      },
    };

    expect(formatSummaryChapters("Genesis", [2, 1], summaries)).toBe(
      "Genesis 1\nThe first overview.\n\nSections:\n1-5  Creation of Light\n\n" +
      "Genesis 2\nThe second overview.\n\nSections:\n1-3  Rest"
    );
  });
});
