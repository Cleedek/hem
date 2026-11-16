// Achievements: small goals that belong to the player, not to one kitchen. They stay when a kitchen ends or starts over.
// Each one is a number that only ever goes up (days reached, gifts given, 1 for "done once") and one or more goals.
// One goal = a single badge. Three goals = bronze, silver and gold.
// Change the list here; the drawing is in renderFeats in src/client/game.ts.

import { CONFIG } from "./config";
import { eventOf, gridSize, orderTotal, score, type State } from "./rules";

export type Rarity = "common" | "rare" | "epic" | "legendary";
export interface Achievement {
  id: string;
  name: string;
  text: string; // {0} = the goal of the level shown
  icon: string; // one of the icons in src/client/icons.ts
  goals: number[]; // the number to reach for each level
  rarity: Rarity[]; // how rare each level is thought to be (the real share of players replaces it on Reddit)
  money?: boolean; // the goal is an amount of money
  hidden?: boolean; // the player does not see what it is for until they have it, only the hint
  hint?: string;
}

const SPECIALS = CONFIG.specials.length;
const DECOR = Object.values(CONFIG.decor).reduce((n, slot) => n + Object.keys(slot.options).length, 0);
const CAT_MOMENTS = 12; // as many as there are cat scenes in src/client/dinner.ts (CAT_SCENES)

export const ACHIEVEMENTS: Achievement[] = [
  // Three levels each.
  { id: "days", name: "The kitchen holds", text: "Reach day {0} in one kitchen.", icon: "sun", goals: [10, 30, 100], rarity: ["common", "rare", "legendary"] },
  { id: "perfect", name: "Not a crumb wrong", text: "Perfect days in a row: {0}.", icon: "confetti", goals: [3, 7, 14], rarity: ["common", "rare", "epic"] },
  { id: "exact", name: "To the gram", text: "Exact orders in a row: {0}.", icon: "basket", goals: [2, 5, 10], rarity: ["rare", "epic", "legendary"] },
  { id: "saver", name: "Piggy bank", text: "Money at home at once: {0}.", icon: "coin", goals: [500_000, 1_000_000, 2_000_000], rarity: ["common", "rare", "epic"], money: true },
  { id: "gourmet", name: "Gourmet", text: "Different specials tasted: {0}.", icon: "mango", goals: [5, 10, SPECIALS], rarity: ["common", "rare", "epic"] },
  { id: "cats", name: "Cat chronicle", text: "Cat moments seen at dinner: {0}.", icon: "paw", goals: [3, CAT_MOMENTS / 2, CAT_MOMENTS], rarity: ["common", "rare", "epic"] },
  { id: "neighbour", name: "Good neighbour", text: "Gifts to the alley: {0}.", icon: "handshake", goals: [5, 20, 50], rarity: ["common", "rare", "epic"] },
  { id: "decor", name: "Home maker", text: "Things bought for the living room: {0}.", icon: "house", goals: [4, 12, DECOR], rarity: ["common", "rare", "legendary"] },
  { id: "ascetic", name: "Ascetic", text: "Perfect days with nothing ordered: {0}.", icon: "leaf", goals: [1, 3, 7], rarity: ["rare", "epic", "legendary"] },
  // One badge each.
  { id: "first", name: "First dinner", text: "Finish your first day.", icon: "dinner", goals: [1], rarity: ["common"] },
  { id: "fridge", name: "Full fridge", text: "Fill every square of the fridge.", icon: "cube", goals: [1], rarity: ["common"] },
  { id: "guest", name: "A seat at the table", text: "Invite the old man to dinner.", icon: "guests", goals: [1], rarity: ["common"] },
  { id: "records", name: "Record collector", text: "Find every record from next door.", icon: "vinyl", goals: [CONFIG.music.records.length], rarity: ["epic"] },
  { id: "flash", name: "Lightning", text: "Solo: finish a day fast enough for the biggest speed bonus.", icon: "bolt", goals: [1], rarity: ["epic"] },
  { id: "month", name: "A month without a slip", text: "Perfect days in a row: {0}.", icon: "trophy", goals: [30], rarity: ["legendary"] },
  // Hidden: the list shows only the hint until the player finds out.
  { id: "zero", name: "To the last coin", text: "Finish a day with exactly 0 ₫ left.", icon: "cash", goals: [1], rarity: ["epic"], hidden: true, hint: "Money is there to be spent." },
  { id: "strait", name: "Stuck tanker", text: "Order gas on the day it costs half as much again.", icon: "ship", goals: [1], rarity: ["rare"], hidden: true, hint: "Some days are a bad time to buy." },
  { id: "catsback", name: "They came back", text: "Win the cats back from the neighbours.", icon: "heart", goals: [1], rarity: ["rare"], hidden: true, hint: "Even cats forgive." },
];

// What the player has reached, by achievement id.
export type Feats = Record<string, number>;

// Which level a number has reached: 0 = none yet, 1 = the first goal (bronze)...
export const tierOf = (a: Achievement, value: number) => a.goals.filter((g) => value >= g).length;
// How a level is named on the server and in the counts: "perfect:2".
export const tierKey = (id: string, tier: number) => `${id}:${tier}`;
// Below this many players the real share says little, so the game shows the guessed rarity instead.
export const RARITY_MIN_PLAYERS = 20;

// The numbers that can be read straight from the kitchens. Each is kept at the highest it has ever been.
// far = the furthest day ever reached, in any kitchen.
export function derive(feats: Feats, kitchens: State[], far: number): Feats {
  const most = (f: (s: State) => number) => Math.max(0, ...kitchens.map(f));
  const perfect = most((s) => Math.max(s.perfectBest ?? 0, s.perfect ?? 0));
  const full = (s: State) => {
    const g = gridSize(s, "fridge");
    return s.items.filter((i) => i.where === "fridge").reduce((n, i) => n + i.cells.length, 0) >= g.cols * g.rows;
  };
  const now: Feats = {
    days: Math.max(far, most((s) => s.day)),
    perfect,
    month: perfect,
    exact: most((s) => Math.max(s.exactBest ?? 0, s.exact ?? 0)),
    saver: most((s) => s.money),
    gourmet: most((s) => s.tasted?.length ?? 0),
    cats: most((s) => s.moments?.length ?? 0),
    decor: most((s) => s.decorOwned?.length ?? 0),
    records: most((s) => s.records?.length ?? 0),
    first: kitchens.some((s) => s.done || s.day > 1) ? 1 : 0,
    fridge: kitchens.some(full) ? 1 : 0,
  };
  const out = { ...feats };
  for (const [id, v] of Object.entries(now)) out[id] = Math.max(out[id] ?? 0, v);
  return out;
}

// What a finished day adds, as the ids to count once more. Called once per day, when the card of the day opens.
export function atFinish(s: State): string[] {
  const free = s.money - orderTotal(s);
  return [
    score(s).total === 100 && orderTotal(s) === 0 ? "ascetic" : "",
    free === 0 ? "zero" : "",
    eventOf(s) === "strait" && s.order.gas > 0 ? "strait" : "",
    s.solo && s.today.fast === CONFIG.speed.steps[0][1] ? "flash" : "",
  ].filter(Boolean);
}
