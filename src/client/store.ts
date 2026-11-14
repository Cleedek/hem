// Where the game is kept.
// On Reddit: on Reddit's servers, tied to the player's account (so it follows them across devices).
// In a plain browser (npm run local): in the browser's own storage.

import type { AlleyKind, AlleyResponse, DoorResponse, InitResponse, SaveRequest, ShareRequest, ShareResponse } from "../shared/api";
import { VERSION, type State } from "../shared/rules";

// Everything that is kept: the daily kitchen, the optional solo kitchen, and which one was open.
export interface Save {
  v: number;
  daily: State;
  solo: State | null;
  mode: "daily" | "solo";
}

const KEY = "hem-save";
let online = false;
let current: Save | null = null;
let timer = 0;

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
export async function init(): Promise<{ online: boolean; username: string | null; clockOffset: number }> {
  current = readLocal();
  try {
    const res = await fetch("/api/init");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as InitResponse;
    if (data.type !== "init") throw new Error("not a Devvit server");
    online = true;
    const remote = data.save ? (JSON.parse(data.save) as Save) : null;
    current = remote && remote.v === VERSION ? remote : null;
    return { online, username: data.username, clockOffset: typeof data.now === "number" ? data.now - Date.now() : 0 };
  } catch {
    return { online: false, username: null, clockOffset: 0 }; // not on Reddit: keep the browser copy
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
  } catch {
    /* private window or storage full: the game still works */
  }
  if (!online) return;
  // Many small changes in a row (dragging, plus, minus) become one request.
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const body: SaveRequest = { save: JSON.stringify(current) };
    void fetch("/api/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {
      /* offline for a moment: the next change tries again */
    });
  }, 600);
}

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
