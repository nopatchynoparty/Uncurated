import Link from "next/link";
import { App } from "../components/App";

const FEEDBACK_URL = "https://tally.so/r/2E1DP9";

export default function Home() {
  return (
    <div className="page">
      <header className="site-header">
        <Link href="/" className="wordmark" aria-label="Uncurated home">
          <span className="wordmark-un">Un</span>curated
        </Link>
        <a href={FEEDBACK_URL} className="header-link" target="_blank" rel="noopener noreferrer">
          Give feedback
        </a>
      </header>

      <main className="main">
        <App />
      </main>

      <footer className="site-footer">
        <p>
          Uncurated. Recommendations by Claude, with no sponsors and no paid placement.
        </p>
        <p>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">Give feedback</a>
        </p>
        <p className="small">
          Covers from Open Library. As an Amazon Associate we earn from qualifying purchases; it never affects which books we suggest.
        </p>
      </footer>
    </div>
  );
}
