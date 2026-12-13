"use client";

import { useRef, useState } from "react";
import { Camera, Check } from "@phosphor-icons/react";
import { Dialog } from "./Dialog";
import { readResponse } from "../lib/client/api";
import { resizeForScan } from "../lib/client/import";

interface Found {
  title: string;
  author: string;
  confidence: "high" | "medium";
  keep: boolean;
}

type Step = "intro" | "scanning" | "review";

export function ShelfScan({
  open, onClose, onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (titles: string[]) => void;
}) {
  const [step, setStep] = useState<Step>("intro");
  const [found, setFound] = useState<Found[]>([]);
  const [unreadable, setUnreadable] = useState(0);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  function close() {
    onClose();
    // Reset after the close animation so the dialog doesn't flash its first step.
    setTimeout(() => { setStep("intro"); setError(""); setFound([]); }, 200);
  }

  async function scan(file: File) {
    setError("");
    setStep("scanning");
    try {
      const form = new FormData();
      form.append("image", await resizeForScan(file), "shelf.jpg");
      const res = await fetch("/api/scan-shelf", { method: "POST", body: form }).catch(() => null);
      const data = await readResponse<{ books: Omit<Found, "keep">[]; unreadable_count: number }>(res);
      if (data.books.length === 0) {
        throw new Error("We couldn't read any titles in that photo. Try better light, closer to the shelf.");
      }
      setFound(data.books.map((b) => ({ ...b, keep: true })));
      setUnreadable(data.unreadable_count);
      setStep("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setStep("intro");
    }
  }

  const kept = found.filter((b) => b.keep);
  const unsure = found.filter((b) => b.confidence === "medium").length;

  return (
    <Dialog
      open={open}
      onClose={close}
      title={step === "review" ? "Check the books we found" : "Scan a shelf"}
      footer={
        step === "review" ? (
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setStep("intro")}>
              Try another photo
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={kept.length === 0}
              onClick={() => { onAdd(kept.map((b) => b.title)); close(); }}
            >
              Add {kept.length} {kept.length === 1 ? "book" : "books"}
            </button>
          </>
        ) : step === "intro" ? (
          <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}>
            <Camera size={18} /> Choose a photo
          </button>
        ) : null
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void scan(file);
        }}
      />

      {step === "intro" && (
        <>
          <p>Take or choose a photo of your bookshelf and we&apos;ll pick out the titles on the spines.</p>
          <p className="muted">Works best in good light, with the camera straight on to the shelf. The photo isn&apos;t stored.</p>
          {error && <p className="alert" role="alert">{error}</p>}
        </>
      )}

      {step === "scanning" && (
        <div className="scan-progress" role="status">
          <span className="spinner" aria-hidden="true" />
          <p>Reading the spines. This usually takes 10 to 20 seconds.</p>
        </div>
      )}

      {step === "review" && (
        <>
          <p className="muted">
            Untick anything we got wrong.
            {unsure > 0 && ` ${unsure} marked "check" were hard to read.`}
            {unreadable > 0 && ` About ${unreadable} more spines weren't readable; you can type those in.`}
          </p>
          <ul className="review-list">
            {found.map((b, i) => (
              <li key={i}>
                <label className="review-row">
                  <input
                    type="checkbox"
                    checked={b.keep}
                    onChange={() => setFound((f) => f.map((x, j) => (j === i ? { ...x, keep: !x.keep } : x)))}
                  />
                  <span className="review-check" aria-hidden="true"><Check size={14} weight="bold" /></span>
                  <span className="review-text">
                    <span className="review-title">{b.title}</span>
                    {b.author && <span className="review-author">{b.author}</span>}
                  </span>
                  {b.confidence === "medium" && <span className="tag">check</span>}
                </label>
              </li>
            ))}
          </ul>
          <p className="muted small">New books are added as &ldquo;Liked&rdquo;. You can change ratings afterwards.</p>
        </>
      )}
    </Dialog>
  );
}
