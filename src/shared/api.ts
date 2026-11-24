// The messages between the game in the post (client) and the code on Reddit's servers (server).

export type InitResponse = {
  type: "init";
  username: string | null;
  signedIn?: boolean; // false: looking at the post without a Reddit account, so the game can only be kept in the browser
  save: string | null; // the saved game as text, or null for a new player
  now: number; // the server's clock, so every player changes day at the same moment
  supporter?: boolean; // this player has left a tip with Reddit Gold
};

// The tip jar: three sizes in Reddit Gold, the same thank-you for each (a flair in the subreddit).
// The products themselves are listed in products.json; the SKUs and prices here must match it.
export const TIPS = [
  { sku: "hem-tip-small", gold: 50 },
  { sku: "hem-tip-medium", gold: 150 },
  { sku: "hem-tip-large", gold: 500 },
] as const;
export const SUPPORTER_FLAIR = "♥ Hẻm supporter";

export type SaveRequest = {
  save: string;
};

export type SaveResponse = {
  type: "saved";
};

export type ErrorResponse = {
  type: "error";
  message: string;
};

// ---------- the shared alley (one for the whole subreddit) ----------

export type AlleyKind = "water" | "rice" | "gas";

export type AlleyResponse = {
  type: "alley";
  cal: number; // the calendar day these numbers belong to
  stock: Record<AlleyKind, number>; // days of supply, gifts of today already counted
  players: number; // how many people gave or voted today
  tallies: Record<AlleyKind, number>; // votes today, yours included
  held: number; // nights in a row with nothing empty
  weeks: number; // how many full weeks the alley has held
  lastWinner: AlleyKind | null; // what the alley ordered last night
  weekHeldOn: number; // the calendar day the last full week was reached (0 = never)
  gave: AlleyKind | null; // what you gave today
  vote: AlleyKind | null; // your vote today
  leaders: { name: string; streak: number }[]; // the longest water streaks in the subreddit
  rank: number | null; // your place among them (1 = first), null when you are not on the list yet
};

// ---------- sharing the card of the day as a comment ----------

export type ShareRequest = {
  day: number;
  score: number;
  parts: boolean[]; // which parts of the score you got
  streak: number;
  grid?: number[][]; // the kitchen as colour codes, see kitchenSquares()
};

export type ShareResponse = {
  type: "shared";
  already: boolean; // true = you had already shared today, nothing new was posted
};

// ---------- the old man at the door ----------

export type DoorRequest = {
  answer: "in" | "no";
};

export type DoorResponse = {
  type: "door";
  invited: number; // how many people let him in today, you included
  answered: number; // how many people answered him today, you included
};

export type AlleyRequest = {
  kind: AlleyKind;
};

// ---------- how the alley did today ----------

export type DayRequest = {
  score: number; // your score for today, sent once when the day is finished
};

export type DayResponse = {
  type: "day";
  players: number; // how many people finished today so far, you included
  average: number; // their average score, 0 to 100
  perfect: number; // how many of a hundred had a perfect day
};

// ---------- achievements: how many players have each one ----------

export type FeatsRequest = {
  held: string[]; // every level this player has, as "perfect:2" (see tierKey in achievements.ts)
};

export type FeatsResponse = {
  type: "feats";
  players: number; // how many players have opened their achievements
  counts: Record<string, number>; // how many of them have each level
};
