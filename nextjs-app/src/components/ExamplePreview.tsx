import { Cover } from "./RecCard";

// A fixed sample result, shown before the reader has added anything.
const SAMPLE = [
  {
    title: "The Girl on the Train",
    author: "Paula Hawkins",
    score: 94,
    vibe: "Psychological thriller",
    cover_url: "https://covers.openlibrary.org/b/id/7350360-M.jpg",
  },
  {
    title: "Sharp Objects",
    author: "Gillian Flynn",
    score: 91,
    vibe: "Dark small-town mystery",
    cover_url: "https://covers.openlibrary.org/b/id/167973-M.jpg",
  },
  {
    title: "The Silent Patient",
    author: "Alex Michaelides",
    score: 88,
    vibe: "Twisty one-sitting read",
    cover_url: "https://covers.openlibrary.org/b/id/9407338-M.jpg",
  },
];

export function ExamplePreview() {
  return (
    <aside className="panel example" aria-label="Example result">
      <p className="example-label">Example result</p>
      <p className="example-input">
        From: Gone Girl (loved), The Da Vinci Code (liked), Twilight (meh)
      </p>
      <p className="example-archetype">⚡ The Compulsive Page-Turner</p>
      <p className="example-tagline">reads the last page first and feels no guilt</p>
      <ul className="example-list">
        {SAMPLE.map((b) => (
          <li key={b.title}>
            <Cover rec={b} size="sm" />
            <span className="example-text">
              <span className="example-title">{b.title}</span>
              <span className="example-meta">{b.author}. {b.vibe}</span>
            </span>
            <span className="example-score">{b.score}%</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
