"use client";

import { ArrowSquareOut, BookOpenText } from "@phosphor-icons/react";
import type { Recommendation } from "../lib/books";

export function Cover({ rec, size = "md" }: { rec: Pick<Recommendation, "title" | "cover_url">; size?: "sm" | "md" }) {
  return (
    <div className={`cover cover-${size}`}>
      {rec.cover_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={rec.cover_url} alt="" loading="lazy" width={size === "sm" ? 56 : 88} />
      ) : (
        <span className="cover-fallback" aria-hidden="true">
          <BookOpenText size={size === "sm" ? 20 : 28} />
        </span>
      )}
    </div>
  );
}

export type SwapReason = "read" | "not_for_me";

export function RecCard({
  rec, swapping, error, onSwap,
}: {
  rec: Recommendation;
  swapping?: boolean;
  error?: string;
  onSwap?: (reason: SwapReason) => void;
}) {
  return (
    <li className={`rec${swapping ? " is-swapping" : ""}`} aria-busy={swapping}>
      <Cover rec={rec} />
      <div className="rec-body">
        <div className="rec-head">
          <div>
            <h3 className="rec-title">{rec.title}</h3>
            <p className="rec-author">
              {rec.author}
              {rec.year ? <span className="rec-year"> ({rec.year})</span> : null}
            </p>
          </div>
          <p className="rec-score" aria-label={`${rec.match_score}% match`}>
            {rec.match_score}%<span>match</span>
          </p>
        </div>
        <p className="rec-vibe">{rec.vibe}</p>
        <p className="rec-why">{rec.why}</p>
        <div className="rec-actions">
          <a className="link-strong" href={rec.link} target="_blank" rel="noopener noreferrer sponsored">
            Find this book <ArrowSquareOut size={15} />
          </a>
          {onSwap && (
            <span className="rec-swap">
              <button type="button" className="btn-text" disabled={swapping} onClick={() => onSwap("read")}>
                Already read it
              </button>
              <button type="button" className="btn-text" disabled={swapping} onClick={() => onSwap("not_for_me")}>
                Not for me
              </button>
            </span>
          )}
        </div>
        {error && <p className="alert small" role="alert">{error}</p>}
      </div>
      {swapping && <span className="rec-swapping-label" role="status">Finding another book…</span>}
    </li>
  );
}

export function RecSkeleton() {
  return (
    <li className="rec rec-skeleton" aria-hidden="true">
      <div className="cover cover-md skeleton" />
      <div className="rec-body">
        <div className="skeleton line w60" />
        <div className="skeleton line w30" />
        <div className="skeleton line w90" />
        <div className="skeleton line w80" />
      </div>
    </li>
  );
}
