// Where the game is kept.
// On Reddit: on Reddit's servers, tied to the player's account (so it follows them across devices).
// On Reddit without an account, and in a plain browser (npm run local): in the browser's own storage.

import type { AlleyKind, AlleyResponse, DayResponse, DoorResponse, FeatsResponse, InitResponse, SaveRequest, ShareRequest, ShareResponse } from "../shared/api";
import { VERSION, type State } from "../shared/rules";

// Everything that is kept: the daily kitchen, the optional solo kitchen, and which one was open.
export interface Save {
  v: number;
  daily: State;
  solo: State | null;
  mode: "daily" | "solo";
  records?: Scores; // the best game in each kitchen; it stays when a kitchen ends or starts over
  far?: number; // the furthest day ever reached, in either kitchen (the pixel art look opens with it)
  feats?: Record<string, number>; // achievements: what the player has reached, by id (src/shared/achievements.ts)
  cheated?: boolean; // the test switch in Settings was used: this player's achievements stand still from then on
}
// The best game so far: its points (every day's score added up) and the day it got to.
// For the solo kitchen both count from where the solo game started: points earned and days played in solo.
export type Run = { points: number; day: number };
export type Scores = { daily: Run; solo: Run };

const KEY = "hem-save";
// Whose game the browser copy is: the Reddit name it was played under, or nothing when played without an account.
const OWNER = "hem-save-owner";
let online = false;
let signedIn = false; // on Reddit with an account: the game is kept on Reddit's servers
let current: Save | null = null;
let timer = 0;
let who: string | null = null; // the Reddit name, when signed in

function readOwner(): string | null {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
}

function readLocal(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Save | null;
    return s && s.v === VERSION ? s : null;
  } catch {
    return null;
  }
}

// Called once when the game opens.
// clockOffset = how far the server's clock is from this device's (0 when not on Reddit).
export async function init(): Promise<{ online: boolean; username: string | null; clockOffset: number; supporter: boolean }> {
  current = readLocal();
  try {
    const res = await fetch("/api/init");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as InitResponse;
    if (data.type !== "init") throw new Error("not a Devvit server");
    online = true;
    // Without an account the server keeps nothing: the copy in this browser is the game (it used to be thrown away).
    signedIn = data.signedIn ?? data.username !== null;
    if (signedIn) {
      who = data.username ?? "signed-in";
      const remote = data.save ? (JSON.parse(data.save) as Save) : null;
      const local = current;
      // Played without an account first, then signed in, and Reddit has nothing yet: the game in this browser
      // comes along to the account instead of starting over (and then follows the player to other devices).
      // Only a copy played without an account is taken; another account's game on a shared device is not.
      const anonymous = !readOwner();
      current = remote && remote.v === VERSION ? remote : local && anonymous && !data.save ? local : null;
      if (current && current === local) save(current);
    }
    return { online, username: data.username, clockOffset: typeof data.now === "number" ? data.now - Date.now() : 0, supporter: data.supporter === true };
  } catch {
    return { online: false, username: null, clockOffset: 0, supporter: false }; // not on Reddit: keep the browser copy
  }
}

// The last saved game, if there is one.
export function cached(): Save | null {
  return current;
}

export function save(state: Save) {
  current = JSON.parse(JSON.stringify(state)) as Save;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    if (who) localStorage.setItem(OWNER, who);
    else localStorage.removeItem(OWNER);
  } catch {
    /* private window or storage full: the game still works */
  }
  if (!signedIn) return;
  // Many small changes in a row (dragging, plus, minus) become one request.
  clearTimeout(timer);
  timer = window.setTimeout(() => void send(), 600);
}

// Sends the game to Reddit now. Requests go one after another, so an older one never lands after a newer one.
// keepalive lets the last one finish even when the page is going away (a reload, the post being closed).
let sending: Promise<void> = Promise.resolve();
// `now`: do not wait for the one before (the page is closing, there will be no later).
function send(now = false): Promise<void> {
  clearTimeout(timer);
  timer = 0;
  const body = JSON.stringify({ save: JSON.stringify(current) } satisfies SaveRequest);
  const go = () =>
    fetch("/api/save", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: body.length < 60_000 }).then(
      () => undefined,
      () => undefined, // offline for a moment: the next change tries again
    );
  sending = now ? go() : sending.then(go);
  return sending;
}

// Waits until the game is safely on Reddit's servers: a change still waiting for its turn goes out at once.
// Used before the page reloads (a new language), so the game that comes back is the one that was left.
export function flush(): Promise<void> {
  if (!signedIn) return Promise.resolve();
  return timer ? send() : sending;
}

// The post is being closed or the app put away: a change still waiting goes out now.
window.addEventListener("pagehide", () => {
  if (signedIn && timer) void send(true);
});

// ---------- the shared alley (only on Reddit) ----------

export const isOnline = () => online;

// Ask for the alley, or tell it what you did. Gives null when not on Reddit or when the answer does not come in time.
export async function alley(action?: "give" | "vote" | "rescue", kind?: AlleyKind): Promise<AlleyResponse | null> {
  if (!online) return null;
  try {
    const res = await fetch(action ? `/api/alley/${action}` : "/api/alley", {
      method: action ? "POST" : "GET",
      headers: action ? { "Content-Type": "application/json" } : undefined,
      body: action ? JSON.stringify({ kind }) : undefined,
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as AlleyResponse;
    return data.type === "alley" ? data : null;
  } catch {
    return null;
  }
}

// Tell the alley how you answered the old man. Gives how many people let him in today, or null when not on Reddit.
export async function door(answer: "in" | "no"): Promise<DoorResponse | null> {
  if (!online) return null;
  try {
    const res = await fetch("/api/door", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answer }), signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as DoorResponse;
    return data.type === "door" ? data : null;
  } catch {
    return null;
  }
}

// How the alley did today. With a score: count mine first (once a day). Gives null when not on Reddit.
export async function day(score?: number): Promise<DayResponse | null> {
  if (!online) return null;
  try {
    const sent = score !== undefined;
    const res = await fetch("/api/day", { method: sent ? "POST" : "GET", headers: sent ? { "Content-Type": "application/json" } : undefined, body: sent ? JSON.stringify({ score }) : undefined, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as DayResponse;
    return data.type === "day" ? data : null;
  } catch {
    return null;
  }
}

// How many players have each level of each achievement. Mine are counted first (each level once). Null when not on Reddit.
export async function feats(held: string[]): Promise<FeatsResponse | null> {
  if (!online) return null;
  try {
    const res = await fetch("/api/feats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ held }), signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as FeatsResponse;
    return data.type === "feats" ? data : null;
  } catch {
    return null;
  }
}

// Post the card of the day as a comment. "posted" = done, "already" = shared earlier today, "failed" = try copying instead.
export async function share(result: ShareRequest): Promise<"posted" | "already" | "failed"> {
  if (!online) return "failed";
  try {
    const res = await fetch("/api/share", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result), signal: AbortSignal.timeout(8000) });
    if (!res.ok) return "failed";
    const data = (await res.json()) as ShareResponse;
    return data.type !== "shared" ? "failed" : data.already ? "already" : "posted";
  } catch {
    return "failed";
  }
}
