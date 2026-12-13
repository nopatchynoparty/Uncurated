"use client";

import { X } from "@phosphor-icons/react";
import { RATINGS, RATING_LABELS, type Book, type Rating } from "../lib/books";

export function BookList({
  books, onRate, onRemove, onClear,
}: {
  books: Book[];
  onRate: (id: string, rating: Rating | null) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const unrated = books.filter((b) => !b.rating).length;
  return (
    <section className="panel books" aria-labelledby="books-heading">
      <div className="books-head">
        <h2 id="books-heading">
          Your books <span className="count">{books.length}</span>
        </h2>
        <button type="button" className="btn-text" onClick={onClear}>Clear list</button>
      </div>
      <p className="muted small books-hint">
        {unrated > 0
          ? "Rate each book. The ones you didn't enjoy help as much as the ones you loved."
          : "Every book is rated. Add more any time for sharper picks."}
      </p>
      <ul className="book-list">
        {books.map((b) => (
          <li key={b.id} className="book">
            <span className="book-title">{b.title}</span>
            <div className="ratings" role="radiogroup" aria-label={`Your rating for ${b.title}`}>
              {RATINGS.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={b.rating === r}
                  className={`chip rating-${r}`}
                  onClick={() => onRate(b.id, b.rating === r ? null : r)}
                >
                  {RATING_LABELS[r]}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="icon-btn book-remove"
              aria-label={`Remove ${b.title}`}
              onClick={() => onRemove(b.id)}
            >
              <X size={16} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
