"use client";

import { useState } from "react";
import { Copy, DownloadSimple, EnvelopeSimple, MapPin, ShareNetwork } from "@phosphor-icons/react";
import { ARCHETYPES, type Results as ResultsData } from "../lib/books";
import { postJSON } from "../lib/client/api";
import { downloadShareCard, shareText } from "../lib/client/share-card";
import { RecCard, RecSkeleton, type SwapReason } from "./RecCard";
import { IndieShops } from "./IndieShops";

export function ResultsSkeleton({ status }: { status: string }) {
  return (
    <section className="results" aria-busy="true" aria-labelledby="results-heading">
      <div className="profile">
        <h2 id="results-heading" className="profile-archetype">Reading your taste…</h2>
        <p className="muted" role="status">{status}</p>
      </div>
      <ol className="rec-list">
        {[0, 1, 2].map((i) => <RecSkeleton key={i} />)}
      </ol>
    </section>
  );
}

export function Results({
  results, swapping, swapErrors, onSwap, onStartOver,
}: {
  results: ResultsData;
  swapping: Record<number, boolean>;
  swapErrors: Record<number, string>;
  onSwap: (index: number, reason: SwapReason) => void;
  onStartOver: () => void;
}) {
  return (
    <section className="results" aria-labelledby="results-heading">
      <div className="profile">
        <p className="profile-emoji" aria-hidden="true">{ARCHETYPES[results.archetype]}</p>
        <h2 id="results-heading" className="profile-archetype">{results.archetype}</h2>
        {results.archetype_secondary && (
          <p className="profile-secondary">with a streak of {results.archetype_secondary}</p>
        )}
        {results.archetype_tagline && <p className="profile-tagline">{results.archetype_tagline}</p>}
        <p className="profile-text">{results.taste_profile}</p>
      </div>

      <h2 className="section-title">Your picks</h2>
      <ol className="rec-list">
        {results.recommendations.map((rec, i) => (
          <RecCard
            key={`${rec.title}-${i}`}
            rec={rec}
            swapping={swapping[i]}
            error={swapErrors[i]}
            onSwap={(reason) => onSwap(i, reason)}
          />
        ))}
      </ol>

      <SaveShare results={results} onStartOver={onStartOver} />
    </section>
  );
}

function SaveShare({ results, onStartOver }: { results: ResultsData; onStartOver: () => void }) {
  const [email, setEmail] = useState("");
  const [emailState, setEmailState] = useState<{ kind: "idle" | "sending" | "sent" | "error"; msg?: string }>({ kind: "idle" });
  const [imageBusy, setImageBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shopsOpen, setShopsOpen] = useState(false);
  const canNativeShare = typeof navigator !== "undefined" && "share" in navigator;

  async function sendEmail(e: React.FormEvent) {
    e.preventDefault();
    setEmailState({ kind: "sending" });
    try {
      await postJSON("/api/email", {
        email,
        taste_profile: results.taste_profile,
        short_taste_profile: results.short_taste_profile,
        recommendations: results.recommendations,
        archetype: results.archetype,
        archetype_secondary: results.archetype_secondary,
        archetype_tagline: results.archetype_tagline,
        sig: results.sig,
        colorScheme: window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark",
      }, false);
      setEmailState({ kind: "sent" });
    } catch (err) {
      setEmailState({ kind: "error", msg: err instanceof Error ? err.message : "Couldn't send. Please try again." });
    }
  }

  async function share() {
    const text = shareText(results);
    if (canNativeShare) {
      await navigator.share({ text }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="save">
      <form className="panel save-email" onSubmit={sendEmail}>
        <label htmlFor="email-input" className="save-label">
          <EnvelopeSimple size={18} /> Email these picks to yourself
        </label>
        {emailState.kind === "sent" ? (
          <p className="success" role="status">Sent. Check your inbox (and spam, just in case).</p>
        ) : (
          <>
            <div className="field-row">
              <input
                id="email-input"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={emailState.kind === "sending"}>
                {emailState.kind === "sending" ? "Sending…" : "Send"}
              </button>
            </div>
            <p className="muted small">One email, nothing else. We don&apos;t keep your address.</p>
            {emailState.kind === "error" && <p className="alert small" role="alert">{emailState.msg}</p>}
          </>
        )}
      </form>

      <div className="save-actions">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={imageBusy}
          onClick={async () => {
            setImageBusy(true);
            await downloadShareCard(results).finally(() => setImageBusy(false));
          }}
        >
          <DownloadSimple size={18} /> {imageBusy ? "Making image…" : "Download image"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={share}>
          {canNativeShare ? <ShareNetwork size={18} /> : <Copy size={18} />}
          {canNativeShare ? "Share" : copied ? "Copied" : "Copy summary"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setShopsOpen(true)}>
          <MapPin size={18} /> Bookshops near me
        </button>
      </div>

      <p className="save-foot muted small">
        Your list and these picks are saved in this browser.{" "}
        <button type="button" className="btn-text" onClick={onStartOver}>Start over</button>
      </p>

      <IndieShops open={shopsOpen} onClose={() => setShopsOpen(false)} />
    </div>
  );
}
