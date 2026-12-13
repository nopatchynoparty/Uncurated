// Keeps the reader's list and last results in this browser, so they're still
// there next visit. Nothing is stored on our servers.

import type { Book, Results } from "../books";

const KEY = "uncurated:v2";

export interface SavedState {
  books: Book[];
  results: Results | null;
  /** Every title we've suggested, so a later swap never repeats one. */
  seen: string[];
  savedAt?: number;
}

export const EMPTY: SavedState = { books: [], results: null, seen: [] };

export function loadState(): SavedState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const s = JSON.parse(raw) as Partial<SavedState>;
    return {
      books: Array.isArray(s.books) ? s.books : [],
      results: s.results && Array.isArray(s.results.recommendations) ? s.results : null,
      seen: Array.isArray(s.seen) ? s.seen : [],
      savedAt: s.savedAt,
    };
  } catch {
    return EMPTY;
  }
}

export function saveState(state: SavedState): void {
  try {
    if (state.books.length === 0 && !state.results) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ ...state, savedAt: Date.now() }));
  } catch {
    // Storage full or blocked (private mode): the app still works, it just won't remember.
  }
}
