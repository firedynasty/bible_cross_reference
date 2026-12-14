import React, { useCallback, useEffect, useRef, useState } from "react";
import { Copy, X } from "lucide-react";

import { Button } from "./ui/button";
import {
  formatBibleChapters,
  formatSummaryChapters,
  loadChapterSummaries,
  loadWebBible,
} from "../lib/copyChapters";

const fileLoaders = { bible: loadWebBible, summary: loadChapterSummaries };

const CopyChaptersModal = ({ isOpen, onClose, books, initialBookIndex, isDarkMode, isSepiaMode }) => {
  const [bookIndex, setBookIndex] = useState(initialBookIndex);
  const [selectedChapters, setSelectedChapters] = useState(new Set());
  const [copying, setCopying] = useState(null);
  const [status, setStatus] = useState(null);
  // Per file: undefined while loading, null if loading failed, otherwise the data
  const [files, setFiles] = useState({});
  const closeButtonRef = useRef(null);

  const loadFile = useCallback(async (type) => {
    setFiles((current) => (current[type] ? current : { ...current, [type]: undefined }));
    try {
      const data = await fileLoaders[type]();
      setFiles((current) => ({ ...current, [type]: data }));
    } catch (error) {
      console.error("Copy chapters load failed:", error);
      setFiles((current) => ({ ...current, [type]: null }));
      setStatus({ type: "error", message: `${error.message}. Tap Retry.` });
    }
  }, []);

  // Fetch both files as soon as the modal opens. Safari and iOS browsers only allow a
  // clipboard write directly from a tap, so nothing can be awaited between the two.
  useEffect(() => {
    if (isOpen) {
      loadFile("bible");
      loadFile("summary");
    }
  }, [isOpen, loadFile]);

  useEffect(() => {
    if (isOpen) {
      setBookIndex(initialBookIndex);
      setSelectedChapters(new Set());
      setCopying(null);
      setStatus(null);
    }
  }, [isOpen, initialBookIndex]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      previouslyFocused?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const book = books[bookIndex];
  const chapterCount = book?.chapterCount || 0;
  const chapters = Array.from({ length: chapterCount }, (_, index) => index + 1);
  const selectedCount = selectedChapters.size;

  const changeBook = (event) => {
    setBookIndex(Number(event.target.value));
    setSelectedChapters(new Set());
    setStatus(null);
  };

  const toggleChapter = (chapter) => {
    setSelectedChapters((current) => {
      const updated = new Set(current);
      if (updated.has(chapter)) {
        updated.delete(chapter);
      } else {
        updated.add(chapter);
      }
      return updated;
    });
    setStatus(null);
  };

  const selectAll = () => {
    setSelectedChapters(new Set(chapters));
    setStatus(null);
  };

  const clearSelection = () => {
    setSelectedChapters(new Set());
    setStatus(null);
  };

  const copyChapters = async (type) => {
    if (selectedCount === 0 || copying) return;

    const data = files[type];
    if (!data) {
      setStatus(null);
      loadFile(type);
      return;
    }

    const copiedChapters = [...selectedChapters];
    setCopying(type);

    try {
      const text = type === "bible"
        ? formatBibleChapters(book.name, bookIndex, copiedChapters, data)
        : formatSummaryChapters(book.name, copiedChapters, data);

      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser");
      }
      await navigator.clipboard.writeText(text);
      setStatus({
        type: "success",
        message: `Copied ${type === "bible" ? "Bible text" : "summaries"} for ${copiedChapters.length} ${copiedChapters.length === 1 ? "chapter" : "chapters"}.`,
      });
    } catch (error) {
      console.error("Copy chapters failed:", error);
      setStatus({
        type: "error",
        message: `Copy failed: ${error.message || "please try again"}`,
      });
    } finally {
      setCopying(null);
    }
  };

  const renderCopyButton = (type, label) => {
    const isLoading = files[type] === undefined;
    let text = `Copy ${label}`;
    if (isLoading) text = "Loading…";
    else if (files[type] === null) text = `Retry ${label}`;
    else if (copying === type) text = "Copying…";

    return (
      <Button
        type="button"
        onClick={() => copyChapters(type)}
        disabled={selectedCount === 0 || isLoading || Boolean(copying)}
      >
        <Copy className="mr-2 h-4 w-4" />
        {text}
      </Button>
    );
  };

  const surfaceClass = isDarkMode
    ? "bg-gray-800 text-gray-100"
    : isSepiaMode ? "bg-[#f5efe0] text-[#4a3a1e]" : "bg-white text-gray-900";
  const borderClass = isDarkMode
    ? "border-gray-700"
    : isSepiaMode ? "border-[#d9cba8]" : "border-gray-200";
  const selectClass = isDarkMode
    ? "border-gray-600 bg-gray-700 text-gray-100"
    : isSepiaMode ? "border-[#d9cba8] bg-[#fffaf0] text-[#4a3a1e]" : "border-gray-300 bg-white text-gray-900";
  const rowClass = isDarkMode
    ? "hover:bg-gray-700"
    : isSepiaMode ? "hover:bg-[#eadfc3]" : "hover:bg-gray-100";

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-chapters-title"
        className={`flex h-[80vh] max-h-[42rem] w-full max-w-md flex-col overflow-hidden rounded-lg shadow-xl ${surfaceClass}`}
      >
        <div className={`flex items-center justify-between border-b px-4 py-3 ${borderClass}`}>
          <h2 id="copy-chapters-title" className="text-lg font-semibold">Copy chapters</h2>
          <Button
            ref={closeButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close copy chapters"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className={`space-y-3 border-b p-4 ${borderClass}`}>
          <label htmlFor="copy-chapters-book" className="block text-sm font-medium">
            Book
          </label>
          <select
            id="copy-chapters-book"
            value={bookIndex}
            onChange={changeBook}
            disabled={Boolean(copying)}
            className={`w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${selectClass}`}
          >
            {books.map((item, index) => (
              <option key={item.name} value={index}>{item.name}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={selectAll} disabled={Boolean(copying)}>
              Select all
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={clearSelection} disabled={selectedCount === 0 || Boolean(copying)}>
              Clear
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2" role="group" aria-label={`${book?.name || "Book"} chapters`}>
          {chapters.map((chapter) => (
            <label
              key={chapter}
              className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm ${rowClass}`}
            >
              <input
                type="checkbox"
                checked={selectedChapters.has(chapter)}
                onChange={() => toggleChapter(chapter)}
                disabled={Boolean(copying)}
                className="h-4 w-4 cursor-pointer"
              />
              <span>Chapter {chapter}</span>
            </label>
          ))}
        </div>

        <div className={`shrink-0 border-t p-4 ${borderClass} ${surfaceClass}`}>
          <p className="mb-3 text-sm font-medium" aria-live="polite">
            {selectedCount} {selectedCount === 1 ? "chapter" : "chapters"} selected
          </p>
          <div className="grid grid-cols-2 gap-2">
            {renderCopyButton("bible", "Bible")}
            {renderCopyButton("summary", "Summary")}
          </div>
          {status && (
            <p
              role={status.type === "error" ? "alert" : "status"}
              className={`mt-3 text-sm ${status.type === "error" ? "text-red-600 dark:text-red-400" : "text-green-700 dark:text-green-400"}`}
            >
              {status.message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default CopyChaptersModal;
