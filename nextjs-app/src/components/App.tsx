"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, FileCsv, Plus } from "@phosphor-icons/react";
import { MAX_BOOKS, MIN_BOOKS, type Book, type Rating, type Recommendation, type Results as ResultsData } from "../lib/books";
import { postJSON } from "../lib/client/api";
import { parseGoodreadsCSV } from "../lib/client/import";
import { EMPTY, loadState, saveState, type SavedState } from "../lib/client/storage";
import { BookList } from "./BookList";
import { ExamplePreview } from "./ExamplePreview";
import { Results, ResultsSkeleton } from "./Results";
import { ShelfScan } from "./ShelfScan";
import type { SwapReason } from "./RecCard";

const STATUS = [
  "Looking at what you loved, and what you didn't…",
  "Working out what connects your favourites…",
  "Choosing books and checking they exist…",
  "Nearly there…",
];

const newId = () => Math.random().toString(36).slice(2, 10);
const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function App() {
  const [state, setState] = useState<SavedState>(EMPTY);
  const [hydrated, setHydrated] = useState(false);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(STATUS[0]);
  const [swapping, setSwapping] = useState<Record<number, boolean>>({});
  const [swapErrors, setSwapErrors] = useState<Record<number, string>>({});
  const [scanOpen, setScanOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const csvRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const { books, results } = state;

  // Restore the saved list after mount (localStorage isn't available during server render).
  useEffect(() => {
    setState(loadState());
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (hydrated) saveState(state);
  }, [state, hydrated]);

  function addBooks(entries: { title: string; rating: Rating | null }[]) {
    setState((s) => {
      const next = [...s.books];
      for (const e of entries) {
        const title = e.title.trim().slice(0, 200);
        if (!title || next.length >= MAX_BOOKS || next.some((b) => sameTitle(b.title, title))) continue;
        next.push({ id: newId(), title, rating: e.rating });
      }
      return { ...s, books: next };
    });
  }

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(""), 4000);
  }

  function submitDraft(e: React.FormEvent) {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    if (books.some((b) => sameTitle(b.title, title))) flash(`"${title}" is already on your list.`);
    else addBooks([{ title, rating: null }]);
    setDraft("");
    inputRef.current?.focus();
  }

  async function importCsv(file: File) {
    setError("");
    try {
      const entries = parseGoodreadsCSV(await file.text());
      const fresh = entries.filter((e) => !books.some((b) => sameTitle(b.title, e.title)));
      addBooks(entries); // keeps anything already typed; duplicates are skipped
      const added = Math.min(fresh.length, MAX_BOOKS - books.length);
      flash(added === 0
        ? "Every book in that file is already on your list."
        : `Imported ${added} ${added === 1 ? "book" : "books"} from Goodreads.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that file.");
    }
  }

  async function getRecommendations() {
    if (books.length < MIN_BOOKS || loading) return;
    setError("");
    setLoading(true);
    setStatus(STATUS[0]);
    let step = 0;
    const timer = setInterval(() => setStatus(STATUS[Math.min(++step, STATUS.length - 1)]), 3500);
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    try {
      const data = await postJSON<ResultsData>("/api/recommendations", {
        items: books.map((b) => ({ name: b.title, rating: b.rating ?? "unrated" })),
      });
      setState((s) => ({
        ...s,
        results: data,
        seen: [...new Set([...s.seen, ...data.recommendations.map((r) => r.title)])],
      }));
      setSwapErrors({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      clearInterval(timer);
      setLoading(false);
    }
  }

  async function swap(index: number, reason: SwapReason) {
    if (!results) return;
    setSwapping((s) => ({ ...s, [index]: true }));
    setSwapErrors((s) => ({ ...s, [index]: "" }));
    try {
      const { recommendation } = await postJSON<{ recommendation: Recommendation }>("/api/recommendations/replace", {
        items: books.map((b) => ({ name: b.title, rating: b.rating ?? "unrated" })),
        exclude: [...new Set([...state.seen, ...results.recommendations.map((r) => r.title)])].slice(-100),
        reason,
      });
      setState((s) => {
        if (!s.results) return s;
        const recs = [...s.results.recommendations];
        recs[index] = recommendation;
        // "Already read it" means it belongs on their list too (unrated: we don't know how it landed).
        const swapped = s.results.recommendations[index];
        const books = reason === "read" && !s.books.some((b) => sameTitle(b.title, swapped.title))
          ? [...s.books, { id: newId(), title: swapped.title, rating: null }]
          : s.books;
        return { ...s, books, results: { ...s.results, recommendations: recs }, seen: [...s.seen, recommendation.title] };
      });
    } catch (err) {
      setSwapErrors((s) => ({ ...s, [index]: err instanceof Error ? err.message : "Couldn't swap that one." }));
    } finally {
      setSwapping((s) => ({ ...s, [index]: false }));
    }
  }

  function startOver() {
    if (!window.confirm("Clear your list and picks and start again?")) return;
    setState(EMPTY);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const needed = Math.max(0, MIN_BOOKS - books.length);

  return (
    <>
      <section className="hero">
        <div className="hero-main">
          <h1>Find books you&apos;ll actually love.</h1>
          <p className="lede">
            Tell us what you&apos;ve read and how it landed. We&apos;ll read your taste and pick five books. No sponsored picks.
          </p>

          <div className="panel add">
            <form onSubmit={submitDraft}>
              <label htmlFor="book-input" className="add-label">Add a book you&apos;ve read</label>
              <div className="field-row">
                <input
                  ref={inputRef}
                  id="book-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={200}
                  placeholder="e.g. The Remains of the Day"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
                  <Plus size={18} weight="bold" /> Add
                </button>
              </div>
            </form>
            <div className="add-imports">
              <span className="muted small">Or bring your shelf:</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setScanOpen(true)}>
                <Camera size={17} /> Scan a photo
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => csvRef.current?.click()}>
                <FileCsv size={17} /> Goodreads export
              </button>
              <input
                ref={csvRef}
                type="file"
                accept=".csv,text/csv"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void importCsv(f);
                }}
              />
            </div>
            {notice && <p className="notice small" role="status">{notice}</p>}
          </div>
        </div>

        <div className="hero-cta">
          {books.length > 0 && (
            <div className="cta">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={needed > 0 || loading}
                onClick={getRecommendations}
              >
                {loading ? "Finding your books…" : results ? "Refresh my picks" : "Get my recommendations"}
              </button>
              <p className="muted small">
                {needed > 0
                  ? `Add ${needed} more ${needed === 1 ? "book" : "books"} to continue.`
                  : "Takes about 15 seconds. The more you add, the better the picks."}
              </p>
            </div>
          )}
          {error && <p className="alert" role="alert">{error}</p>}
        </div>

        <div className="hero-side">
          {hydrated && books.length > 0 ? (
            <BookList
              books={books}
              onRate={(id, rating) =>
                setState((s) => ({ ...s, books: s.books.map((b) => (b.id === id ? { ...b, rating } : b)) }))
              }
              onRemove={(id) => setState((s) => ({ ...s, books: s.books.filter((b) => b.id !== id) }))}
              onClear={() => {
                if (window.confirm("Remove every book from your list?")) setState((s) => ({ ...s, books: [] }));
              }}
            />
          ) : (
            <ExamplePreview />
          )}
        </div>
      </section>

      <div ref={resultsRef} className="results-anchor">
        {loading ? (
          <ResultsSkeleton status={status} />
        ) : results ? (
          <Results
            results={results}
            swapping={swapping}
            swapErrors={swapErrors}
            onSwap={swap}
            onStartOver={startOver}
          />
        ) : null}
      </div>

      <ShelfScan
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onAdd={(titles) => {
          const fresh = titles.filter((t) => !books.some((b) => sameTitle(b.title, t))).length;
          const added = Math.min(fresh, MAX_BOOKS - books.length);
          addBooks(titles.map((title) => ({ title, rating: "liked" })));
          flash(added === 0
            ? "Those books are already on your list."
            : `Added ${added} ${added === 1 ? "book" : "books"} from your shelf. Check their ratings.`);
        }}
      />
    </>
  );
}
