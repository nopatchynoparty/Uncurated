// Types and constants shared by the browser and the API routes.

export const RATINGS = ["loved", "liked", "meh", "abandoned", "hated"] as const;
export type Rating = (typeof RATINGS)[number];

export const RATING_LABELS: Record<Rating, string> = {
  loved: "Loved",
  liked: "Liked",
  meh: "Meh",
  abandoned: "Didn't finish",
  hated: "Hated",
};

export interface Book {
  id: string;
  title: string;
  rating: Rating | null;
}

/** What the browser sends: a title and an optional rating. */
export interface RatedBook {
  name: string;
  rating: Rating | "unrated";
}

export interface Recommendation {
  title: string;
  author: string;
  match_score: number;
  why: string;
  vibe: string;
  /** Amazon search link, built on the server with the affiliate tag. */
  link: string;
  /** From Open Library, when the book was found there. */
  cover_url?: string;
  year?: number;
  verified: boolean;
  /** Proves our server wrote this, so it can be emailed. */
  sig?: string;
}

export interface Results {
  taste_profile: string;
  short_taste_profile: string;
  archetype: Archetype;
  archetype_secondary?: Archetype;
  archetype_tagline: string;
  recommendations: Recommendation[];
  /** Signs the profile fields; each recommendation carries its own. */
  sig?: string;
}

export const ARCHETYPES = {
  "The Dark Escapist": "🌙",
  "The Compulsive Page-Turner": "⚡",
  "The World-Builder": "🪐",
  "The Reluctant Literary": "📖",
  "The True Crime Mind": "🔍",
  "The Intellectual Adventurer": "🔭",
  "The Comfort Rereader": "🤍",
  "The Historical Immersionist": "⏳",
  "The Concept Reader": "👾",
  "The Quiet Realist": "👁",
  "The Epic Completionist": "🗺",
  "The Atmosphere Chaser": "✨",
} as const;

export type Archetype = keyof typeof ARCHETYPES;
export const ARCHETYPE_NAMES = Object.keys(ARCHETYPES) as Archetype[];

export const MIN_BOOKS = 3;
export const MAX_BOOKS = 500;
