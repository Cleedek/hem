// Everything you see and touch: screens, dragging, animations.

import "@fontsource/be-vietnam-pro/300.css";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/vt323/400.css"; // the pixel art look; the file is only fetched when that look is on
import "./style.css";

import { CONFIG, GRID_IDS, type GridId, type SupplyId } from "../shared/config";
import * as G from "../shared/rules";
import * as F from "../shared/achievements";
import * as store from "./store";
import { LANGS, deviceLang, form, getLang, listOf, low, plural, setLang, t } from "../shared/i18n";
import { CAT_SCENES, catScene, cooksInWok, pixelScene, playDinner, playFarewell, roomPreview, skullPainting } from "./dinner";
import { ambienceVolume, cooking, isAmbience, isMusic, isMuted, musicStyle, musicVolume, setAmbienceVolume, setMusicStyle, setMusicVolume, setSfxVolume, setStreetVendors, sfx, sfxVolume, VENDOR_IDS, type Vendor } from "./audio";

// Language: the player's choice, otherwise the language of the device. Set before anything is drawn.
try {
  setLang(localStorage.getItem("hem-lang") ?? deviceLang());
} catch {
  setLang(deviceLang());
}
document.documentElement.lang = getLang();
// The fixed texts of the page are written in English in game.html: swap each one for its translation.
{
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.nodeValue?.trim();
    if (text && n.parentElement?.tagName !== "SCRIPT") n.nodeValue = n.nodeValue!.replace(text, t(text));
  }
  for (const el of document.querySelectorAll("[aria-label]")) el.setAttribute("aria-label", t(el.getAttribute("aria-label")!));
}
{
  // Languages in settings, each written in its own language.
  const list = document.querySelector<HTMLElement>("#lang-list")!;
  list.innerHTML = LANGS.map((l) => `<button role="radio" data-lang="${l.id}" aria-checked="${l.id === getLang()}">${l.name}</button>`).join("");
  // Choosing one reloads the page: see "settings" further down.
}
import { icon } from "./icons";
import { OrderResultStatus, navigateTo, purchase } from "@devvit/web/client";
import { SUPPORTER_FLAIR, TIPS } from "../shared/api";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const app = $("#app");
const layer = $("#drag-layer");
const boxEl = $("#box");
const sellEl = $("#sell");
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
// Motion curves for the animations started from here (the same family as in style.css).
// SPRING is a real damped spring: it runs a little past the spot and settles. Older browsers get a close curve.
const SPRING = CSS.supports("transition-timing-function", "linear(0, 1)")
  ? "linear(0, 0.042, 0.143, 0.274, 0.415, 0.55, 0.671, 0.774, 0.857, 0.921, 0.968, 1.001, 1.022, 1.033, 1.038, 1.038, 1.035, 1.031, 1.025, 1.02, 1.015, 1.011, 1.007, 1.004, 1)"
  : "cubic-bezier(.3,1.3,.5,1)";
const EASE_OUT = "cubic-bezier(.22,1,.36,1)";
// "No": a shake that dies away instead of stopping dead.
const shakeNo = (el: Element, delay = 0) =>
  el.animate({ transform: [0, -5, 4.5, -3, 2, -1, 0].map((x) => `translateX(${x}px)`) }, { duration: 380, delay, easing: "ease-in-out" });
// A small label that rises and fades: one rise that slows down, with the fade on its own clock.
function riseAndFade(el: HTMLElement, x: string, from: number, to: number, ms: number, delay = 0): Animation {
  el.animate({ transform: [`translate(${x}, ${from}px)`, `translate(${x}, ${to}px)`] }, { duration: ms, delay, easing: EASE_OUT, fill: "both" });
  return el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 1, offset: 0.68 }, { opacity: 0 }], { duration: ms, delay, fill: "both" });
}
const gridEls = {
  fridge: $('[data-grid="fridge"]'),
  shelf: $('[data-grid="shelf"]'),
} satisfies Record<GridId, HTMLElement>;

// Two kitchens: the daily one (moves on once per real day) and an optional solo one (moves on whenever you like).
let clockOffset = 0; // on Reddit: the server's clock minus this device's
// Today on the shared calendar. One moment for the whole world, so every player changes day together.
const todayCal = () => G.calOf(Date.now() + clockOffset);

let daily = G.newGame(todayCal());
let solo: G.State | null = null;
let state = daily; // the kitchen on screen
let cell = 56; // size of one grid square in pixels, set by layout()
let combo = 0; // items placed one soon after another, drives the rising notes
let comboAt = 0; // when the last of them was placed
const COMBO_PAUSE = 3000; // after this long without placing anything (in ms) the notes start from the bottom again
let busy = false; // true while the night animation runs

// ---------- saving ----------
// See store.ts: on Reddit the game is kept on Reddit's servers, locally in the browser.

// The best game in each kitchen, and the furthest day ever reached. Kept beside the kitchens, so they stay
// when the family leaves, when you start over and when a solo game ends.
let scores: store.Scores = { daily: { points: 0, day: 0 }, solo: { points: 0, day: 0 } };
let far = 0;
// Achievements (src/shared/achievements.ts): what the player has reached, kept beside the kitchens like the scores.
let feats: F.Feats = {};
let cheated = false; // the test switch in Settings was used: achievements stand still from then on
let featQueue: { a: F.Achievement; tier: number }[] = []; // just earned, not told yet (told at once, or in the morning after a night)
const featNews = new Set<string>(); // earned since the album was last opened: a dot on its link
let featFresh = new Set<string>(); // the ones marked "New" in the album that is open now
let lookNews = false; // pixel art has just opened and the player has not been told yet
// A kitchen's points: every finished day's score added up (the card of a finished day already counts today).
// The solo kitchen starts as a copy of the daily one, so its record leaves out what it started with.
const pointsOf = (s: G.State) => (s.total ?? 0) + (s.done ? G.score(s).total : 0) - (s.from?.total ?? 0);
const daysOf = (s: G.State) => s.day - (s.from?.day ?? 0);
function noteScores(...kitchens: (G.State | null | undefined)[]) {
  const before = far;
  for (const s of kitchens) {
    if (!s) continue;
    const best = scores[s.solo ? "solo" : "daily"];
    const points = pointsOf(s);
    if (points > best.points || (points === best.points && daysOf(s) > best.day)) scores[s.solo ? "solo" : "daily"] = { points, day: daysOf(s) };
    far = Math.max(far, s.day);
  }
  // The first time a kitchen gets this far, the next morning says what it opened (see showMorning).
  if (before < CONFIG.pixel.day && far >= CONFIG.pixel.day) lookNews = true;
}
// What a saved game remembers of them, with its own kitchens counted in (older saves have no scores yet).
function adoptScores(saved: store.Save) {
  if (saved.records) scores = { daily: { ...saved.records.daily }, solo: { ...saved.records.solo } };
  // A solo game from before this was counted: take the daily kitchen as where it started.
  if (saved.solo && !saved.solo.from) saved.solo.from = { day: Math.min(saved.daily.day, saved.solo.day - 1), total: Math.min(saved.daily.total ?? 0, saved.solo.total ?? 0) };
  far = Math.max(far, saved.far ?? 0);
  noteScores(saved.daily, saved.solo);
  // What the kitchens already show (a game saved before achievements existed) is taken over quietly.
  cheated = !!saved.cheated;
  feats = cheated ? { ...saved.feats } : F.derive({ ...saved.feats }, [saved.daily, saved.solo].filter((k): k is G.State => !!k), far);
  applyLook();
}
// The look: the usual one, or pixel art once any kitchen has reached CONFIG.pixel.day. The choice is remembered
// on this device (like dark mode); whether it is open comes from the saved game.
const pixelOpen = () => far >= CONFIG.pixel.day;
function applyLook() {
  let want = false;
  try {
    want = localStorage.getItem("hem-look") === "pixel";
  } catch {
    /* ignore */
  }
  document.documentElement.dataset.look = want && pixelOpen() ? "pixel" : "classic";
  // The old man at the door is drawn in the page itself: draw him again in the look that is on.
  const door = document.querySelector<SVGSVGElement>(".door-art");
  if (door) {
    door.dataset.plain ??= door.innerHTML;
    door.innerHTML = door.dataset.plain;
    pixelScene(door);
  }
}
// "1840 points · Day 23" for the daily kitchen, "620 points · 9 days" for a solo game.
const bestLine = (k: "daily" | "solo") => `${plural(scores[k].points, "point")} · ${k === "solo" ? plural(scores[k].day, "day") : t`Day ${scores[k].day}`}`;

const save = () => {
  noteScores(daily, solo);
  noteFeats();
  store.save({ v: G.VERSION, daily, solo, mode: state.solo ? "solo" : "daily", records: scores, far, feats, cheated: cheated || undefined });
};

// ---------- achievements ----------
// Looks at the kitchens again, counts what just happened (`count`: ids to add one to) and notes every level newly reached.
function noteFeats(count: string[] = []) {
  if (cheated) return;
  const next = F.derive(feats, [daily, solo].filter((k): k is G.State => !!k), far);
  for (const id of count) next[id] = (next[id] ?? 0) + 1;
  for (const a of F.ACHIEVEMENTS) {
    const tier = F.tierOf(a, next[a.id] ?? 0);
    if (tier <= F.tierOf(a, feats[a.id] ?? 0)) continue;
    featQueue = [...featQueue.filter((q) => q.a !== a), { a, tier }];
    featNews.add(a.id);
  }
  feats = next;
  if (!busy) tellFeats(); // during dinner and the night it waits: the card of the day or the morning report says it
}
const tierName = (a: F.Achievement, tier: number) => (a.goals.length > 1 ? [t("Bronze"), t("Silver"), t("Gold")][tier - 1] : "");
// "Perfect days in a row: 7." for the level asked for (1 = the first).
const featText = (a: F.Achievement, tier: number) => t(a.text).replace("{0}", a.money ? dong(a.goals[tier - 1]) : String(a.goals[tier - 1]));
function tellFeats() {
  if (!featQueue.length) return;
  const [{ a, tier }, ...rest] = featQueue;
  featQueue = [];
  sfx.row();
  toast(`${[t("Achievement"), t(a.name), tierName(a, tier)].filter(Boolean).join(" · ")}${rest.length ? ` +${rest.length}` : ""}`, 4200);
  $("#open-album").classList.add("has-news");
}
const load = () => store.cached();

function enter(saved: store.Save) {
  adoptScores(saved);
  daily = saved.daily;
  solo = saved.solo;
  state = saved.mode === "solo" && solo ? solo : daily;
  G.restore(daily);
  if (solo) G.restore(solo);
  // A soundtrack that was already playing before records existed stays open.
  if (RECORDS.includes(musicStyle()) && !styleOpen(musicStyle())) openStyle(musicStyle());
  combo = 0;
  renderAll();
  show("kitchen");
  if (state.gone) return showFarewell();
  checkNewDay();
  void syncAlley();
  maybeDoor();
}

// The living room as it is drawn: what was bought for it, and the keepsakes earned for long water streaks.
// A keepsake that came this morning is lit up in the picture (`fresh`), so it is easy to find.
const freshKeep = () => (state.fresh?.day === state.day ? state.fresh.id : undefined);
const roomLook = (lit: string | undefined = freshKeep()) => ({ ...state.decor, ...Object.fromEntries((state.keeps ?? []).map((k) => [k, "on"])), skull: String(state.skull ?? 1), fresh: lit });

// ---------- soundtracks ----------
// Most are open from the start; the ones in CONFIG.music.records come as records from next door.
// A record found in either kitchen opens its soundtrack in both.
const RECORDS: readonly string[] = CONFIG.music.records;
const styleOpen = (id: string | undefined) => !!id && (!RECORDS.includes(id) || !!daily.records?.includes(id) || !!solo?.records?.includes(id));
const styleName = (id: string) => document.querySelector(`#music-styles [data-style="${id}"]`)?.textContent?.trim() ?? id;
function openStyle(id: string) {
  for (const k of [daily, solo]) if (k && !k.records?.includes(id)) k.records = [...(k.records ?? []), id];
}

// ---------- the real alley (on Reddit) ----------
// The daily kitchen shows the alley shared by the whole subreddit. The solo kitchen keeps its simulated one.

const realAlley = () => store.isOnline() && !state.solo;

let streaks: { leaders: { name: string; streak: number }[]; rank: number | null } | null = null;

function applyAlley(res: Awaited<ReturnType<typeof store.alley>>) {
  if (!res || res.cal !== daily.cal) return;
  streaks = { leaders: res.leaders, rank: res.rank };
  const a = daily.alley;
  a.stock = res.stock;
  a.neighbours = res.players;
  a.held = res.held;
  a.badges = res.weeks;
  // The game adds your own vote on top of the neighbours' votes, so take it out here.
  for (const k of G.ALLEY_KINDS) a.tallies[k] = Math.max(0, res.tallies[k] - (res.vote === k ? 1 : 0));
  if (res.vote) daily.today.vote = res.vote;
  if (res.gave) daily.today.gave = res.gave;
  if (state === daily && $("#alley").classList.contains("is-active")) renderAlley();
}

const syncAlley = (action?: "give" | "vote" | "rescue", kind?: G.AlleyKind) => (store.isOnline() ? store.alley(action, kind).then(applyAlley) : Promise.resolve());

// A new calendar day has started: the night happens now, finished or not.
function checkNewDay() {
  if (state.solo || daily.cal >= todayCal()) return;
  if (!$("#kitchen").classList.contains("is-active")) return;
  for (const id of ["order", "alley", "card", "pause", "howto", "shop", "family-sheet", "door", "album", "record"]) close(id);
  goNextDay();
}

try {
  setTheme(localStorage.getItem("hem-theme") === "dark");
  // Volumes from 0 to 100. Older saves only knew on and off ("hem-muted", "hem-music").
  const vol = (key: string, off: boolean, normal: number) => {
    const v = localStorage.getItem(key);
    return v === null ? (off ? 0 : normal) : Number(v) / 100;
  };
  setSfxVolume(vol("hem-sfx-vol", localStorage.getItem("hem-muted") === "1", 1));
  setMusicStyle(localStorage.getItem("hem-music-style"));
  setMusicVolume(vol("hem-music-vol", localStorage.getItem("hem-music") === "0", 0.6)); // it starts with the first tap
  setAmbienceVolume(vol("hem-street-vol", localStorage.getItem("hem-ambience") === "0", 0.6)); // the street outside is on unless it was turned off
} catch {
  /* ignore */
}

// ---------- layout ----------

const BOX_SCALE = 1; // items in the delivery box are drawn at full size so their labels stay readable

const WIDE = window.matchMedia("(min-width: 680px) and (min-height: 520px)");
// A list that scrolls fades out on the side where there is more (style.css, .scroll-fade): the top only once
// scrolled, the bottom while more is below. It keeps itself up to date as the list is scrolled, resized or
// filled again; the function it gives back updates it at once (when a sheet has just opened).
function scrollFade(el: HTMLElement) {
  const update = () => {
    el.classList.toggle("more-up", el.scrollTop > 4);
    el.classList.toggle("more-down", el.scrollTop + el.clientHeight < el.scrollHeight - 4);
  };
  el.classList.add("scroll-fade");
  el.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(el);
  new MutationObserver(() => requestAnimationFrame(update)).observe(el, { childList: true, subtree: true });
  return update;
}
const orderEdges = scrollFade($("#order-list"));
scrollFade($("#shop-list"));
scrollFade($("#morning-body"));

const CLOCK_ROW = 12; // the solo clock shares the header's second line, which is that much taller with it (style.css, .kitchen.has-clock .top)
const TANK_ROW = 70; // water, gas and the family as one row above the fridge: its height with the gap under it
let tanksTop = false;
function layout() {
  const w = app.clientWidth;
  const h = app.clientHeight;
  const sizes = { fridge: G.gridSize(state, "fridge"), shelf: G.gridSize(state, "shelf") };
  // The delivery box is two squares tall, three when something that tall is waiting in it.
  const boxRows = Math.max(2, ...state.items.filter((i) => i.where === "box").map((i) => i.h));
  boxEl.style.setProperty("--boxrows", String(boxRows));
  const cols = Math.max(sizes.fridge.cols, sizes.shelf.cols);
  const rows = sizes.fridge.rows + sizes.shelf.rows;
  // The water and gas column grows with the squares: 0.9 of a square, never under 46 px.
  const fit = (room: number) => Math.min((room - 32) / (cols + 0.9), (room - 32 - 46) / cols);
  const root = document.documentElement.style;
  const kit = $("#kitchen");
  const side = $(".tanks");
  side.style.zoom = "1";
  side.style.height = "";
  side.style.setProperty("--tcols", String(cols)); // as wide as the fridge when it lies above it
  // How tall the column of water, gas and the family is with squares of this size, when nothing squeezes it.
  const sideHeight = (c: number) => {
    kit.classList.remove("tanks-top");
    root.setProperty("--cell", `${Math.floor(c)}px`);
    side.style.height = "auto";
    const n = side.offsetHeight;
    side.style.height = "";
    return n;
  };
  if (WIDE.matches) {
    // Wide window: the kitchen on the left, the delivery and the buttons on the right.
    const inner = w - 64 - 32;
    const left = inner - Math.max(300, inner * 0.42);
    const beside = Math.min(fit(left), (h - 170) / rows, 84);
    // In a window that is not very wide, water, gas and the family go in a row above the fridge and the fridge
    // takes the whole left column: when that gives clearly bigger squares, or when the column would be clearly taller
    // than the fridge and the shelf beside it and the squares stay about as big. A column only a little too tall
    // stays beside and is drawn a little smaller (below).
    const above = Math.min(left / cols, (h - 170 - TANK_ROW) / rows, 84);
    tanksTop = above >= beside + 3 || (above >= beside * 0.9 && sideHeight(beside) > (Math.floor(beside) * rows + 50) * 1.1);
    cell = Math.floor(Math.max(30, tanksTop ? above : beside));
  } else {
    // 278 = header, labels, gaps and the footer with its two buttons; the solo clock has a line of its own under the header
    const spare = h - 278 - (state.solo ? CLOCK_ROW : 0);
    const squares = rows + boxRows * BOX_SCALE;
    const beside = Math.min(fit(w - 32), spare / squares, 76);
    // On a narrow, tall screen the column of water and gas makes the squares small. There the three gauges go
    // in a row above the fridge and the fridge takes the full width, when that gives clearly bigger squares.
    const above = Math.min((w - 36) / cols, (spare - TANK_ROW) / squares, 76);
    tanksTop = above >= beside + 3;
    cell = Math.floor(Math.max(30, tanksTop ? above : beside));
  }
  root.setProperty("--cell", `${cell}px`);
  root.setProperty("--bcell", `${Math.round(cell * BOX_SCALE)}px`);
  kit.classList.toggle("tanks-top", tanksTop);
  for (const id of GRID_IDS) {
    gridEls[id].style.setProperty("--cols", String(sizes[id].cols));
    gridEls[id].style.setProperty("--rows", String(sizes[id].rows));
  }
  if (WIDE.matches) {
    // The delivery box stands next to the fridge and the shelf: as tall as the two together, starting at the same height,
    // and both sit in the middle of the room between the header and the buttons. With the gauges in a row above the
    // fridge, the box starts under that row.
    const tall = cell * rows + 50; // two labels of 20 px and the gap of 10 px between fridge and shelf
    const row = tanksTop ? side.offsetHeight + 8 : 0; // the row of gauges and the gap under it
    const room = h - $(".kitchen .top").offsetHeight - $(".kitchen .bottom").offsetHeight;
    const k = kit.style;
    k.setProperty("--stor-h", `${tall}px`);
    k.setProperty("--tank-row", `${row}px`);
    k.setProperty("--kit-top", `${Math.max(0, Math.floor((room - tall - row) / 2))}px`);
    // A column beside the fridge that is still taller than it would run into the header: it is drawn smaller.
    if (!tanksTop) {
      const n = sideHeight(cell);
      if (n > tall) {
        const z = Math.max(0.55, tall / n);
        side.style.zoom = String(z);
        side.style.height = `${tall / z}px`;
      }
    }
    // The gap between the kitchen and the delivery box: 32 px, more where the screen has room, never over 64 px.
    const free = kit.clientWidth - 64 - $(".kitchen .room").offsetWidth - $(".kitchen .box").offsetWidth;
    k.setProperty("--kit-gap", `${Math.round(Math.min(64, Math.max(32, free)))}px`);
    return;
  }
  // The column with water, gas and the family has a fixed size. On a short screen it is taller than the room it has
  // and would run into the header and the delivery box: there it is drawn smaller, as much as it needs.
  const room = $(".room").clientHeight;
  if (!tanksTop && room > 0 && side.offsetHeight > room) side.style.zoom = String(Math.max(0.55, room / side.offsetHeight));
}

// A nudge for a player who seems stuck: after a few seconds of doing nothing with a full box,
// one short message says what to do. If nothing in the box fits anywhere, it says how to make room.
let idleTimer = 0;
let nudged = "";
function fitsSomewhere(item: G.Item): boolean {
  for (const grid of G.placesFor(item)) {
    const { cols, rows } = G.gridSize(state, grid);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (G.canPlace(state, item, grid, x, y)) return true;
  }
  return false;
}
function watchIdle() {
  clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (!$("#kitchen").classList.contains("is-active") || document.querySelector(".sheet-wrap.is-active, .slide.is-active") || drag || busy) return;
    const inBox = state.items.filter((i) => i.where === "box" && !i.record); // a record is opened, not put away
    if (!inBox.length) return;
    const stuck = inBox.every((i) => !fitsSomewhere(i));
    const kind = stuck ? "stuck" : "drag";
    if (nudged === `${state.day}${kind}` || (kind === "drag" && state.day > 2)) return;
    nudged = `${state.day}${kind}`;
    toast(stuck ? t("It does not fit. Move things around to make room, drag it down to sell it, or buy a row in Upgrades. What stays in the box is gone by morning.") : t("Drag the delivery into the fridge and onto the shelf."), 5200);
  }, 5000);
}
window.addEventListener("pointerdown", watchIdle, { passive: true });

// ---------- small helpers ----------

const dong = (n: number) => `${n.toLocaleString("en-US")} ₫`;
const short = (n: number) => `${Math.round(n / 1000)}k`;

function daysText(n: number): string {
  if (n <= 0) return t("empty");
  if (n === 1) return t("last day");
  return plural(n, "day");
}

let toastTimer = 0;
function toast(text: string, ms = 2400) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("show"), ms);
}

// Only what is on screen can be reached with the keyboard or a screen reader: hidden screens and closed sheets are inert.
function show(screen: "menu" | "kitchen") {
  for (const id of ["menu", "kitchen"] as const) {
    $(`#${id}`).classList.toggle("is-active", screen === id);
    $(`#${id}`).inert = screen !== id;
  }
}
for (const el of document.querySelectorAll<HTMLElement>(".sheet-wrap")) {
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  const label = el.querySelector(".unit-label, h2")?.textContent?.trim();
  if (label) el.setAttribute("aria-label", label);
  el.inert = !el.classList.contains("is-active");
}
for (const el of document.querySelectorAll<HTMLElement>(".screen")) el.inert = !el.classList.contains("is-active");
const open = (id: string) => {
  $(`#${id}`).classList.add("is-active");
  $(`#${id}`).inert = false;
};
// The card of the day always opens at the top, so the score is the first thing seen (not where the last card was scrolled to).
function openCard() {
  for (const el of [$("#card"), $("#card .sheet")]) el.scrollTop = 0;
  open("card");
}
const close = (id: string) => {
  $(`#${id}`).classList.remove("is-active");
  $(`#${id}`).inert = true;
};

// Dangerous buttons need two taps: the first one only asks.
function confirmTap(btn: HTMLElement, question: string): boolean {
  if (btn.dataset.armed) {
    delete btn.dataset.armed;
    btn.textContent = btn.dataset.label ?? "";
    return true;
  }
  btn.dataset.label = btn.textContent ?? "";
  btn.dataset.armed = "1";
  btn.textContent = question;
  window.setTimeout(() => {
    if (!btn.dataset.armed) return;
    delete btn.dataset.armed;
    btn.textContent = btn.dataset.label ?? "";
  }, 3000);
  return false;
}

// ---------- drawing items ----------

// Builds the coloured shape of an item out of its squares.
// How light a colour looks, from 0 (black) to 1 (white).
function brightness(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

function buildShape(item: G.Item, className: string, withArt = false): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.style.setProperty("--w", String(item.w));
  el.style.setProperty("--h", String(item.h));
  el.style.setProperty("--color", item.color);
  // The icon and the ring take a shade of the item's own colour, like the drop in the barrel:
  // nearly white on a strong colour, a deep shade of the same colour on a pale one.
  el.style.setProperty("--mark", brightness(item.color) < 0.42 ? `color-mix(in srgb, ${item.color} 18%, #fff)` : `color-mix(in srgb, ${item.color} 42%, #26262b)`);
  const body = document.createElement("div");
  body.className = "body";
  const tile = document.createElement("div");
  tile.className = "tile";
  body.appendChild(tile);
  const has = (x: number, y: number) => item.cells.some((c) => c[0] === x && c[1] === y);
  const add = (css: string) => {
    const sq = document.createElement("div");
    sq.className = "sq";
    sq.style.cssText = css;
    tile.appendChild(sq);
  };
  const corner = (round: boolean) => (round ? "var(--r)" : "0");
  for (const [cx, cy] of item.cells) {
    const L = has(cx - 1, cy);
    const R = has(cx + 1, cy);
    const T = has(cx, cy - 1);
    const B = has(cx, cy + 1);
    // Every square is drawn slightly smaller than its cell, rounded only on its free corners.
    add(`--cx:${cx};--cy:${cy};border-radius:${corner(!L && !T)} ${corner(!R && !T)} ${corner(!R && !B)} ${corner(!L && !B)}`);
    // Neighbouring squares are joined by small bridges, so the shape reads as one piece. The bridges reach 2px into
    // the squares on both sides: with less, a lifted (scaled, tilted) piece shows thin pale seams where they meet.
    if (R) add(`--cx:${cx};--cy:${cy};left:calc(var(--c) * ${cx + 1} - var(--pad) - 2px);width:calc(var(--pad) * 2 + 4px)`);
    if (B) add(`--cx:${cx};--cy:${cy};top:calc(var(--ch, var(--c)) * ${cy + 1} - var(--pad) - 2px);height:calc(var(--pad) * 2 + 4px)`);
    if (R && B && has(cx + 1, cy + 1))
      add(`left:calc(var(--c) * ${cx + 1} - var(--pad) - 2px);top:calc(var(--ch, var(--c)) * ${cy + 1} - var(--pad) - 2px);width:calc(var(--pad) * 2 + 4px);height:calc(var(--pad) * 2 + 4px)`);
  }
  const back = tile.cloneNode(true) as HTMLElement;
  back.className = "tile-back";
  body.prepend(back);
  if (withArt) {
    // One small icon in the bottom right corner of the shape (the lowest row, its last square).
    const low = Math.max(...item.cells.map((c) => c[1]));
    const last = Math.max(...item.cells.filter((c) => c[1] === low).map((c) => c[0]));
    body.insertAdjacentHTML("beforeend", icon(item.art));
    const ico = body.querySelector<SVGElement>(".ico");
    ico?.style.setProperty("--ix", String(last + 1));
    ico?.style.setProperty("--iy", String(low + 1));
    if (ico) ico.dataset.art = item.art;
    // A small ring in the bottom left corner: how much of the item is still left.
    const first = Math.min(...item.cells.filter((c) => c[1] === low).map((c) => c[0]));
    // On small squares there is no room for it under the "3 days" text of a one-row item.
    const cramped = cell < 44 && low === 0 && first === 0;
    if (!cramped) body.insertAdjacentHTML(
      "beforeend",
      `<svg class="ring" viewBox="0 0 20 20" aria-hidden="true" style="--rx:${first};--iy:${low + 1}"><circle class="ring-track" cx="10" cy="10" r="7"/><circle class="ring-fill" cx="10" cy="10" r="7" pathLength="100" transform="rotate(-90 10 10)"/></svg>`,
    );
  }
  el.appendChild(body);
  return el;
}

// How much of the item is used up. The used part is drawn pale from the top, like a glass being drunk.
function setLevel(el: HTMLElement, item: G.Item) {
  const used = CONFIG.itemLevels ? 1 - item.left / item.max : 0;
  el.style.setProperty("--lvl", `${Math.round(used * 100)}%`);
  // On dark items the white "3 days" text would vanish on the pale part, so it turns dark there.
  el.classList.toggle("pale-top", used * item.h * 100 >= 22);
  el.querySelector<SVGElement>(".ring-fill")?.style.setProperty("stroke-dasharray", `${Math.round((item.left / item.max) * 100)} 100`);
}

function daysLabel(item: G.Item): string {
  return plural(item.left, "day");
}

// The card that came with a present from next door.
const giftNote = (item: G.Item) => t(item.record ? CONFIG.gift.record.text : (CONFIG.gift.notes[item.gift ?? 0] ?? CONFIG.gift.notes[0]).text);

function buildItem(item: G.Item): HTMLElement {
  if (item.gift !== undefined) return buildGift(item);
  const el = buildShape(item, `item k-${item.kind}${item.dark ? " dark" : ""}`, true);
  el.dataset.id = String(item.id);
  el.dataset.name = t(item.name); // shown above the item while it is held
  el.setAttribute("aria-label", `${t(item.name)}, ${t`${daysLabel(item)} left`}`);
  setLevel(el, item);
  // The icon says what it is. The text only says how long it still lasts.
  const label = document.createElement("div");
  label.className = "label";
  // On a small phone "3 days" is wider than a one-square item, so it shortens to "3d" there.
  let topRow = 0;
  while (item.cells.some((c) => c[0] === topRow && c[1] === 0)) topRow++;
  label.textContent = topRow * cell < 52 ? t`${item.left}d` : daysLabel(item);
  // No name on the item, in the box or in the kitchen: the icon says what it is, and the name shows above it while it is held.
  el.querySelector(".body")!.appendChild(label);
  if (item.left <= 1) el.classList.add("last-day");
  el.addEventListener("pointerdown", (e) => beginDrag(e, item, el));
  // On an iPhone a double tap on an item opens the text magnifier, which then swallows the drag. Refusing the
  // touch itself is the only thing that stops it; the pointer events the drag runs on still arrive.
  el.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  return el;
}

// The icons come from two sets and do not all fill their square the same: a banana or a mango is drawn
// bigger than a chili. Each one is measured once and scaled so they all look about the same size.
const iconScale = new Map<string, number>();
// Equal length is not equal look: a full round shape still reads bigger than a thin bottle of the same height.
// These nudge the measured size by eye, from how much area each drawing covers (1 = leave it).
const OPTICAL: Record<string, number> = {
  passion: 0.9, peanuts: 0.93, chips: 0.93, avocado: 0.94, crackers: 0.94, tofu: 0.94, mango: 0.94,
  greens: 0.9, banana: 0.88, beer: 0.92,
  catfood: 1.12, wine: 1.1, fish: 1.08,
};
function balanceIcon(el: HTMLElement) {
  const ico = el.querySelector<SVGGraphicsElement>(".body > .ico");
  const art = ico?.dataset.art;
  if (!ico || !art) return;
  let k = iconScale.get(art);
  if (k === undefined) {
    const b = ico.getBBox();
    const size = Math.max(b.width, b.height);
    if (!size) return; // not on screen yet, try again next time
    k = Math.min(1.12, Math.max(0.8, 17 / size)) * (OPTICAL[art] ?? 1);
    iconScale.set(art, k);
  }
  ico.style.scale = String(k);
}

// A present still in its wrapping: the same shape (it has to fit somewhere), but paper and a ribbon instead of
// the item's colour and days. The neighbour's note shows above it while it is held.
function buildGift(item: G.Item): HTMLElement {
  const el = buildShape({ ...item, color: "#2F4B6E", art: "gift" }, "item wrapped dark", true);
  el.dataset.id = String(item.id);
  el.dataset.name = giftNote(item);
  el.setAttribute("aria-label", t("A present from next door"));
  el.querySelector(".ring")?.remove();
  el.addEventListener("pointerdown", (e) => beginDrag(e, item, el));
  el.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  return el;
}

function mount(el: HTMLElement, item: G.Item) {
  el.style.removeProperty("--ch");
  if (item.where === "box") {

    boxEl.appendChild(el);
  } else {
    el.style.setProperty("--x", String(item.x));
    el.style.setProperty("--y", String(item.y));
    gridEls[item.where].appendChild(el);
  }
  el.classList.toggle("warm", G.goingOff(item)); // opened and on the shelf: it wants the fridge
  balanceIcon(el);
}

function renderItems() {
  document.querySelectorAll(".item").forEach((n) => n.remove());
  for (const item of state.items) mount(buildItem(item), item);
}

// quiet = do not flash the "low" warning (used while a fresh delivery is about to be poured in).
function renderTank(id: "water" | "gas", days: number, quiet = false) {
  const el = $(`#tank-${id}`);
  const t = G.tank(state, id);
  el.querySelector<HTMLElement>(".fill")!.style.height = `${Math.min(100, (days / t.lastsDays) * 100)}%`;
  el.querySelector(".tank-days")!.textContent = daysText(days);
  el.querySelector(".tank-amount")!.textContent = `${Math.round((days / t.lastsDays) * t.size)} ${t.unit}`;
  el.classList.toggle("low", !quiet && days <= 1);
  el.classList.toggle("empty", !quiet && days <= 0);
}

// How to play: one small picture and one short line per step. The pictures use the game's own colours and icons.
const HOW: { art: string; color: string; dark?: boolean; title: string; text: string }[] = [
  { art: "grab", color: CONFIG.items.eggs.color, title: "Unpack", text: "Into the fridge and onto the shelf." },
  { art: "ring", color: CONFIG.items.noodles.color, title: "Watch the days", text: "Every item shows how many days it lasts." },
  { art: "basket", color: CONFIG.items.rice.color, title: "Order for tomorrow", text: "Arrives next morning." },
  { art: "confetti", color: "#4FAE7B", dark: true, title: "Order exactly", text: "What they crave and what runs out in two days. Nothing more earns a bonus." },
  { art: "water", color: "var(--water)", dark: true, title: "Keep the water", text: "No water, no streak." },
  { art: "handshake", color: CONFIG.items.coffee.color, dark: true, title: "Help the alley", text: "Give a little and vote on what to order." },
];
$("#how-steps").innerHTML = HOW.map((h) => {
  const pic = h.art === "ring" ? `<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10" cy="10" r="7" opacity=".25"/><circle cx="10" cy="10" r="7" pathLength="100" stroke-dasharray="62 100" transform="rotate(-90 10 10)"/></svg>` : icon(h.art);
  return `<div class="how-step"><div class="how-pic${h.dark ? " dark" : ""}" style="background:${h.color}">${pic}</div><div><b>${t(h.title)}</b><span>${t(h.text)}</span></div></div>`;
}).join("");

// The shop. Two parts: the kitchen (taller fridge and shelf, a bigger barrel and canister, the feast)
// and the living room (things for the room the family eats in).
let shopTab: "kitchen" | "room" = "kitchen";
let tryOn: Record<string, string> = {}; // the variant being looked at, by kind: it shows in the picture before it is bought
const nope = (btn: HTMLElement) => {
  sfx.reject();
  if (!REDUCED) shakeNo(btn);
};
function renderShop() {
  const free = state.money - G.orderTotal(state);
  $("#shop-tabs").innerHTML = (["kitchen", "room"] as const).map((id) => `<button class="${id === shopTab ? "on" : ""}" data-tab="${id}">${id === "kitchen" ? t("Kitchen") : t("Living room")}</button>`).join("");
  $("#shop-tabs").querySelectorAll<HTMLElement>("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      if (shopTab === b.dataset.tab) return;
      shopTab = b.dataset.tab as typeof shopTab;
      sfx.tap();
      renderShop();
      $("#shop-list").scrollTop = 0;
    }),
  );
  const have = `<b>${dong(Math.max(0, free))}</b>`;
  $("#shop-note").innerHTML = G.orderTotal(state) > 0 ? t`You have ${have} free after today's order.` : t`You have ${have} free.`;
  $("#shop-note").classList.remove("picked");
  $("#shop-room").classList.toggle("hidden", shopTab !== "room");
  if (shopTab === "room") return renderRoomShop();
  $("#shop-room").innerHTML = "";
  $("#shop-list").innerHTML = GRID_IDS.map((id) => {
    const can = G.canExpand(state, id);
    const size = G.gridSize(state, id);
    const level = state.more?.[id] ?? 0;
    const max = CONFIG.expand.max[id];
    const full = level >= max;
    const label = full ? t("Done") : can === "never" ? t("Solo only") : short(G.expandPrice(state, id));
    const dots = Array.from({ length: max }, (_, i) => `<i class="${i < level ? "on" : ""}"></i>`).join("");
    return `<div class="shop-row">
      <i class="shop-pic ${id}"></i>
      <div class="shop-text"><b>${id === "fridge" ? t("Taller fridge") : t("Taller shelf")}</b><span>${full ? t`${size.cols} × ${size.rows}, as big as it gets` : t`${size.cols} × ${size.rows} now · one more row`}</span><em class="shop-dots">${dots}</em></div>
      <button class="shop-buy${can === "yes" ? "" : can === "never" ? " owned" : " poor"}" data-buy="${id}">${label}</button>
    </div>`;
  }).join("");
  // The last step: one more column for both, once both are as tall as they get. Bought together, so the fridge
  // and the shelf stay the same width.
  {
    const can = G.canWide(state);
    const W = CONFIG.expand.wide;
    const f = G.gridSize(state, "fridge");
    const sh = G.gridSize(state, "shelf");
    const sub = can === "done" ? t`${f.cols} × ${f.rows} and ${sh.cols} × ${sh.rows}, as wide as they get` : can === "locked" ? t("First make the fridge and the shelf as tall as they get.") : t`One more column for both: ${f.cols + W.cols} × ${f.rows} and ${sh.cols + W.cols} × ${sh.rows}`;
    if (can !== "never")
      $("#shop-list").insertAdjacentHTML(
        "beforeend",
        `<div class="shop-row">
      <i class="shop-pic wide"></i>
      <div class="shop-text"><b>${t("Wider fridge and shelf")}</b><span>${sub}</span></div>
      <button class="shop-buy${can === "yes" ? "" : can === "no-money" ? " poor" : " owned"}" data-wide>${can === "done" ? t("Done") : can === "locked" ? t("Not yet") : short(W.price)}</button>
    </div>`,
      );
    $("#shop-list").querySelector<HTMLElement>("[data-wide]")?.addEventListener("click", (e) => {
      const btn = e.currentTarget as HTMLElement;
      const now = G.canWide(state);
      if (now === "done" || now === "locked" || now === "never") return sfx.tap();
      if (now === "no-money" || !G.buyWide(state)) {
        nope(btn);
        $("#shop-note").textContent = t`That costs ${dong(W.price)}. Save up, or order less today.`;
        return;
      }
      save();
      renderAll();
      sfx.morning();
      close("shop");
      toast(t("The fridge and the shelf are one column wider."), 4200);
      for (const id of GRID_IDS) gridEls[id].animate([{ transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 520, easing: SPRING });
    });
  }
  // A bigger water barrel and gas canister: one refill lasts longer.
  $("#shop-list").insertAdjacentHTML(
    "beforeend",
    (["water", "gas"] as const).map((id) => {
      const now = CONFIG.tanks[id];
      const big = now.big;
      const can = G.canBig(state, id);
      // One small vessel in the same square as the other rows. The text says what you gain: more days and more litres or kilos per refill.
      const pic = `<i class="shop-pic tank ${id}"><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">${
        id === "water"
          ? `<rect x="9.5" y="2.5" width="5" height="4" rx="1.2"/><rect x="6" y="5.5" width="12" height="16" rx="3.6"/>`
          : `<path d="M9 6.5V5a3 2.2 0 0 1 6 0v1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="6" y="6.5" width="12" height="15" rx="3.6"/>`
      }</svg></i>`;
      return `<div class="shop-row">
        ${pic}
        <div class="shop-text"><b>${id === "water" ? t("Bigger water barrel") : t("Bigger gas canister")}</b><span>+${plural(big.lastsDays - now.lastsDays, "day")} · +${big.size - now.size} ${now.unit} (+${Math.round((big.size / now.size - 1) * 100)}%)</span><span>${t`refill ${short(big.price)}`}</span></div>
        <button class="shop-buy${can === "yes" ? "" : can === "never" ? " owned" : " poor"}" data-big="${id}">${can === "never" ? t("Done") : short(big.cost)}</button>
      </div>`;
    }).join(""),
  );
  $("#shop-list").querySelectorAll<HTMLElement>("[data-big]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const id = btn.dataset.big as "water" | "gas";
      const can = G.canBig(state, id);
      if (can === "never") return sfx.tap();
      if (can === "no-money" || !G.buyBig(state, id)) {
        nope(btn);
        $("#shop-note").textContent = t`That costs ${dong(CONFIG.tanks[id].big.cost)}. Save up, or order less today.`;
        return;
      }
      save();
      renderAll();
      sfx.morning();
      close("shop");
      toast(id === "water" ? t("A bigger barrel. The next refill fills it up.") : t("A bigger canister. The next refill fills it up."), 4200);
    }),
  );
  // The family feast: something to save up for once the kitchen is running well.
  const F = CONFIG.feast;
  const fc = G.canFeast(state);
  const wait = state.feastDay === undefined ? 0 : F.every - (state.day - state.feastDay);
  const bd = G.birthdayIn(state);
  const fSub = fc !== "tonight" && bd?.days === 0 ? t`Birthday today: ${CONFIG.family[bd.who]}` : fc === "tonight" ? t("Tonight the family feasts.") : fc === "locked" ? t`Water streak needed: ${F.streak}` : fc === "wait" ? t`Next feast in ${plural(wait, "day")}` : t("A big dinner: everyone fully happy, and it counts as something special.");
  $("#shop-list").insertAdjacentHTML(
    "beforeend",
    `<div class="shop-row">
      <i class="shop-pic feast">${icon("confetti")}</i>
      <div class="shop-text"><b>${t("Family feast")}</b><span>${fSub}</span></div>
      <button class="shop-buy${fc === "yes" ? "" : fc === "no-money" ? " poor" : " owned"}" data-feast>${fc === "tonight" ? t("Tonight") : fc === "locked" || fc === "wait" ? t("Not yet") : short(F.price)}</button>
    </div>`,
  );
  $("#shop-list").querySelector<HTMLElement>("[data-feast]")!.addEventListener("click", (e) => {
    const btn = e.currentTarget as HTMLElement;
    const now = G.canFeast(state);
    if (now === "tonight" || now === "locked" || now === "wait") return sfx.tap();
    if (now === "no-money" || !G.feast(state)) {
      nope(btn);
      $("#shop-note").textContent = t`A feast costs ${dong(F.price)}. Save up, or order less today.`;
      return;
    }
    save();
    renderChrome();
    sfx.morning();
    close("shop");
    toast(t("A feast tonight. The whole family is coming."));
  });
  $("#shop-list").querySelectorAll<HTMLElement>("[data-buy]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const id = btn.dataset.buy as GridId;
      const can = G.canExpand(state, id);
      if (can === "never") return;
      if (can === "no-money" || !G.expand(state, id)) {
        nope(btn);
        $("#shop-note").textContent = id === "fridge" ? t`A taller fridge costs ${dong(G.expandPrice(state, id))}. Save up, or order less today.` : t`A taller shelf costs ${dong(G.expandPrice(state, id))}. Save up, or order less today.`;
        return;
      }
      save();
      renderAll();
      renderShop();
      sfx.morning();
      close("shop");
      toast(id === "fridge" ? t("The fridge is one row taller.") : t("The shelf is one row taller."));
      gridEls[id].animate([{ transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 520, easing: SPRING });
    }),
  );
}

// The Smoking skeleton in Upgrades: what it is and which frame it has.
const skullNote = (n: number) =>
  n >= 3
    ? t("Smoking skeleton, gold frame: the price of surviving 90 days of hardcore.")
    : n === 2
      ? t("Smoking skeleton, silver frame: the price of surviving 60 days of hardcore.")
      : t("Smoking skeleton, bronze frame: the price of surviving 30 days of hardcore.");
// The living room: a picture of the room on top, and under it one row for each kind of thing.
// Tapping a variant shows it in the picture; the button on the right buys it, or puts up one already bought.
function renderRoomShop() {
  const free = state.money - G.orderTotal(state);
  const keep = $("#shop-list").scrollTop;
  // A tap on the picture opens it big (see the room viewer below); the little arrows in its corner say so.
  $("#shop-room").innerHTML = `<button class="room-open" aria-label="${t("Bigger view")}">${roomPreview(state.day, { ...roomLook(), ...tryOn }, REDUCED)}<i class="room-grow"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></i></button>`;
  $("#shop-list").innerHTML = G.DECOR_SLOTS.map((slot) => {
    const opts = G.decorShown(state, slot);
    const inRoom = state.decor?.[slot];
    const sel = tryOn[slot] ?? inRoom;
    const pills = Object.entries(opts).map(([v, def]) => `<button class="pill${v === sel ? " on" : ""}${G.ownsDecor(state, slot, v) ? " mine" : ""}" data-slot="${slot}" data-v="${v}">${t(def.name)}</button>`).join("");
    const cheapest = Math.min(...Object.values(opts).filter((o) => !o.earned).map((o) => o.price));
    const owned = !!sel && G.ownsDecor(state, slot, sel);
    const label = !sel ? t`from ${short(cheapest)}` : sel === inRoom ? t("In the room") : owned ? t("Put up") : short(opts[sel].price);
    const cls = !sel || sel === inRoom ? " owned" : owned || free >= opts[sel].price ? "" : " poor";
    return `<div class="decor-row">
      <div class="decor-head"><b>${t(CONFIG.decor[slot].name)}</b><button class="shop-buy${cls}" data-decor="${slot}">${label}</button></div>
      <div class="decor-opts">${pills}</div>
      ${opts.skull ? `<p class="set-note">${skullNote(state.skull ?? 1)}</p>` : ""}
    </div>`;
  }).join("");
  $("#shop-list").scrollTop = keep;
  // Everything being tried on that is not bought yet, added up: what it costs together and what would be left.
  const picked = G.DECOR_SLOTS.reduce((sum, slot) => sum + (tryOn[slot] && !G.ownsDecor(state, slot, tryOn[slot]) ? G.decorOptions(slot)[tryOn[slot]].price : 0), 0);
  // While something is picked, a line sets what it costs apart from the list above.
  $("#shop-note").classList.toggle("picked", picked > 0);
  if (picked > 0) {
    const cost = `<b>${dong(picked)}</b>`;
    $("#shop-note").innerHTML = free >= picked ? t`Your selected items cost ${cost}. You would have ${`<b>${dong(free - picked)}</b>`} left.` : t`Your selected items cost ${cost}. You are ${`<b class="short">${dong(picked - free)}</b>`} short.`;
  }
  $("#shop-list").querySelectorAll<HTMLElement>(".pill").forEach((p) =>
    p.addEventListener("click", () => {
      const slot = p.dataset.slot as G.DecorSlot;
      const v = p.dataset.v!;
      const inRoom = state.decor?.[slot];
      if (v !== (tryOn[slot] ?? inRoom)) tryOn[slot] = v;
      else {
        // The one already picked, tapped again: it is put away. If it stood in the room, it leaves the room
        // (it stays bought, so putting it back costs nothing); if it was only being tried, the room shows what it had.
        if (v === inRoom) {
          G.clearDecor(state, slot);
          save();
          renderChrome();
        }
        delete tryOn[slot];
      }
      sfx.tap();
      renderShop();
    }),
  );
  $("#shop-list").querySelectorAll<HTMLElement>("[data-decor]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const slot = btn.dataset.decor as G.DecorSlot;
      const sel = tryOn[slot];
      if (!sel || sel === state.decor?.[slot]) return sfx.tap();
      const done = G.setDecor(state, slot, sel);
      if (done === "no-money") {
        nope(btn);
        $("#shop-note").textContent = t`That costs ${dong(G.decorOptions(slot)[sel].price)}. Save up, or order less today.`;
        return;
      }
      save();
      renderChrome();
      if (done === "bought") sfx.morning();
      else sfx.tap();
      renderShop();
    }),
  );
}
// The room viewer: the living room as big as the screen allows, with what is being tried on. On a phone the picture
// is wider than the screen, so it can be dragged sideways. A tap closes it.
// lit = a keepsake to light up (the morning report and the album open the room on a new one).
function openRoomView(look: Record<string, string | undefined>, lit?: string) {
  sfx.tap();
  const view = document.createElement("div");
  view.className = "room-zoom";
  view.innerHTML = `<div class="room-pan">${roomPreview(state.day, look, REDUCED)}</div><p>${t("Drag to look around. Tap to close.")}</p>`;
  app.appendChild(view);
  const pan = view.querySelector<HTMLElement>(".room-pan")!;
  // Start in the middle, on the table; or on the keepsake that is being shown.
  const ring = lit ? view.querySelector<SVGGraphicsElement>(".d-new") : null;
  const at = ring ? ring.getBoundingClientRect().left + ring.getBoundingClientRect().width / 2 - pan.getBoundingClientRect().left : pan.scrollWidth / 2;
  pan.scrollLeft = Math.max(0, at - pan.clientWidth / 2);
  view.addEventListener("click", () => {
    sfx.tap();
    view.remove();
  });
}
$("#shop-room").addEventListener("click", () => {
  if (shopTab !== "room") return;
  openRoomView({ ...roomLook(), ...tryOn });
});
// A keepsake in the morning report or in the album: a tap shows it in the living room, lit up.
document.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest?.<HTMLElement>("[data-see-keep]");
  if (el) openRoomView(roomLook(el.dataset.seeKeep), el.dataset.seeKeep);
});
$("#open-shop").addEventListener("click", () => {
  sfx.tap();
  tryOn = {};
  renderShop();
  open("shop");
});

// ---------- the album ----------
// Everything the family has collected, with an empty place for what is still missing: keepsakes for long water
// streaks, the specials they tasted, the cat moments, the living room, and the two records.
let albumTab: "album" | "feats" = "album";
let rarity: Awaited<ReturnType<typeof store.feats>> = null; // on Reddit: how many players have each level
function renderAlbum() {
  $("#album-tabs").innerHTML = (["album", "feats"] as const)
    .map((id) => `<button class="${id === albumTab ? "on" : ""}" data-tab="${id}">${id === "album" ? t("Collection") : t("Achievements")}${id === "feats" && albumTab !== "feats" && featFresh.size ? '<i class="seg-dot"></i>' : ""}</button>`)
    .join("");
  $("#album-tabs").querySelectorAll<HTMLElement>("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      sfx.tap();
      showAlbumTab(b.dataset.tab as typeof albumTab);
    }),
  );
  if (albumTab === "feats") return renderFeats();
  const head = (title: string, have: number, of: number, note = "") => `<div class="al-head"><b>${title}</b><span>${have} / ${of}</span></div>${note ? `<p class="al-note">${note}</p>` : ""}`;
  const keeps = state.keeps ?? [];
  const tasted = state.tasted ?? [];
  const moments = state.moments?.length ?? 0;
  const owned = state.decorOwned ?? [];
  const decorAll = G.DECOR_SLOTS.reduce((n, slot) => n + Object.keys(G.decorOptions(slot)).length, 0);
  const record = Math.max(state.best, state.streak);
  // Pixel art: a second look for the whole game. Until it opens, the album shows how far there is to go.
  const goal = CONFIG.pixel.day;
  const reached = Math.min(far, goal);
  $("#album-body").innerHTML =
    head(pixelOpen() ? t("Pixel art") : t("Secret mode"), reached, goal, pixelOpen() ? t("Unlocked. Turn it on in Settings.") : t`A new look for the whole game, kept secret until a kitchen reaches day ${goal}, daily or solo.`) +
    `<div class="al-bar${pixelOpen() ? " on" : ""}"><i style="width:${(reached / goal) * 100}%"></i></div>` +
    head(t("Keepsakes"), keeps.length, CONFIG.keepsakes.length, t("A gift for the living room when your water streak gets this long.")) +
    `<div class="al-tiles">${CONFIG.keepsakes.map((k) => (keeps.includes(k.id) ? `<button class="al-tile on${freshKeep() === k.id ? " new" : ""}" data-see-keep="${k.id}"><b>${t(k.name)}${freshKeep() === k.id ? `<em class="new-tag">${t("New")}</em>` : ""}</b><span>${icon("water")}${plural(k.days, "streak")}</span></button>` : `<div class="al-tile"><b>${t(k.name)}</b><span>${icon("water")}${plural(k.days, "streak")}</span></div>`)).join("")}</div>` +
    head(t("Specials tasted"), tasted.length, CONFIG.specials.length) +
    `<div class="al-specials"><div class="al-row">${CONFIG.specials.map((sp) => (tasted.includes(sp.name) ? `<i class="chip-ico${sp.dark ? " dark" : ""}" style="background:${sp.color}" title="${t(sp.name)}">${icon(sp.art)}</i>` : `<i class="chip-ico al-empty">?</i>`)).join("")}</div></div>` +
    head(t("Cat moments"), moments, CAT_SCENES) +
    `<div class="al-row">${Array.from({ length: CAT_SCENES }, (_, i) => `<i class="al-paw${i < moments ? " on" : ""}">${icon("paw")}</i>`).join("")}</div>` +
    head(t("Living room upgrades"), owned.length, decorAll) +
    `<div class="al-decor">${G.DECOR_SLOTS.map((slot) => `<div><span>${t(CONFIG.decor[slot].name)}</span><em>${Object.keys(G.decorShown(state, slot)).map((v) => `<i class="${G.ownsDecor(state, slot, v) ? "on" : ""}"></i>`).join("")}</em></div>`).join("")}</div>` +
    `<div class="al-head"><b>${t("Records")}</b></div>` +
    `<div class="al-rec"><span>${t("Longest water streak")}</span><b>${plural(record, "day")}</b></div>` +
    `<div class="al-rec"><span>${t("Most perfect days in a row")}</span><b>${plural(Math.max(state.perfectBest ?? 0, state.perfect ?? 0), "day")}</b></div>` +
    `<div class="al-rec"><span>${t("Most exact orders in a row")}</span><b>${Math.max(state.exactBest ?? 0, state.exact ?? 0)}</b></div>` +
    (state.solo || state.birthdays ? `<div class="al-rec"><span>${t("Birthdays celebrated")}</span><b>${state.birthdays ?? 0}</b></div>` : "") +
    `<div class="al-rec"><span>${t("Best daily game")}</span><b>${scores.daily.points ? bestLine("daily") : "0"}</b></div>` +
    `<div class="al-rec"><span>${t("Best solo game")}</span><b>${scores.solo.points ? bestLine("solo") : "0"}</b></div>`;
}
const albumEdges = scrollFade($("#album-body"));
// The second page of the album: every achievement with its badge, how far along it is and how rare.
// Three levels show as bronze, silver and gold; a hidden one shows only a hint until it is found.
function renderFeats() {
  const share = rarity && rarity.players >= F.RARITY_MIN_PLAYERS ? rarity : null;
  const rare = { common: t("Common"), rare: t("Rare"), epic: t("Epic"), legendary: t("Legendary") };
  const num = (a: F.Achievement, n: number) => (a.money ? short(n) : String(n));
  const row = (a: F.Achievement) => {
    const v = feats[a.id] ?? 0;
    const tier = F.tierOf(a, v);
    const levels = a.goals.length;
    const done = tier === levels;
    const shown = Math.min(tier, levels - 1); // the level the line speaks of: the next one, or the last when all are reached
    const secret = !!a.hidden && !tier;
    const medal = tier ? (levels > 1 ? ["bronze", "silver", "gold"][tier - 1] : "gold") : "";
    const have = share?.counts[F.tierKey(a.id, shown + 1)] ?? 0;
    const part = share ? (have * 100) / share.players : 0;
    const rarityLine = `${rare[a.rarity[shown]]}${share ? ` · ${have && part < 1 ? "<1" : Math.round(part)} %` : ""}`;
    return `<div class="ft${tier ? " on" : ""}${medal ? ` ${medal}` : ""}">
      <span class="ft-badge">${secret ? "?" : icon(a.icon)}</span>
      <div class="ft-text"><b>${secret ? "???" : t(a.name)}${featFresh.has(a.id) ? `<em class="new-tag">${t("New")}</em>` : ""}</b><span>${secret ? t(a.hint ?? "") : featText(a, shown + 1)}</span>${levels > 1 && !done ? `<div class="al-bar"><i style="width:${Math.min(100, (v / a.goals[shown]) * 100)}%"></i></div>` : ""}</div>
      <div class="ft-side">${levels > 1 ? `<span class="ft-pips" aria-label="${tier ? tierName(a, tier) : ""}">${a.goals.map((_, i) => `<i class="${a.rarity[shown]}${i < tier ? " on" : i === tier ? " next" : ""}"></i>`).join("")}</span>` : ""}<em class="ft-rare ${a.rarity[shown]}">${rarityLine}</em>${levels > 1 && !done ? `<span class="ft-num">${num(a, v)} / ${num(a, a.goals[shown])}</span>` : ""}</div>
    </div>`;
  };
  const got = F.ACHIEVEMENTS.filter((a) => F.tierOf(a, feats[a.id] ?? 0) > 0).length;
  $("#album-body").innerHTML =
    `<div class="al-head"><b>${t("Achievements")}</b><span>${got} / ${F.ACHIEVEMENTS.length}</span></div>` +
    `<p class="al-note">${cheated ? t("Achievements stand still: the test switch was used in this game.") : share ? t("The percentage says how many players of the alley have it.") : t("They stay with you when a kitchen ends or starts over.")}</p>` +
    F.ACHIEVEMENTS.map(row).join("");
}
function showAlbumTab(tab: typeof albumTab) {
  albumTab = tab;
  renderAlbum();
  $("#album-body").scrollTop = 0;
  requestAnimationFrame(albumEdges);
  if (tab !== "feats") return;
  // On Reddit: count the levels I hold (each once) and ask how many players have each. Elsewhere the answer is null.
  const held = cheated ? [] : F.ACHIEVEMENTS.flatMap((a) => Array.from({ length: F.tierOf(a, feats[a.id] ?? 0) }, (_, i) => F.tierKey(a.id, i + 1)));
  void store.feats(held).then((res) => {
    if (!res) return;
    rarity = res;
    if (albumTab === "feats" && $("#album").classList.contains("is-active")) renderFeats();
  });
}
let albumSeen = 0; // the day the album was last opened: a new keepsake puts a dot on its link until then
// With something new among the achievements the album opens on that page.
function openAlbum(tab: typeof albumTab = featNews.size ? "feats" : "album") {
  albumSeen = state.day;
  featFresh = new Set(featNews);
  featNews.clear();
  showAlbumTab(tab);
  open("album");
  renderChrome();
}
$("#open-album").addEventListener("click", () => {
  sfx.tap();
  openAlbum();
});
// An achievement in the morning report: a tap opens the album on that page.
document.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest?.("[data-see-feats]")) openAlbum("feats");
});

// ---------- the clock of the solo game ----------
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
// It runs only while the day is really being played: not in the morning report, the menu, Upgrades, at dinner or on the card.
const clockRuns = () =>
  state.solo &&
  state.today.fast === undefined &&
  !busy &&
  !document.hidden &&
  $("#kitchen").classList.contains("is-active") &&
  !$("#dinner").classList.contains("is-active") &&
  !["morning", "card", "pause", "howto", "settings", "shop", "family-sheet", "door", "farewell", "album", "record"].some((id) => document.getElementById(id)?.classList.contains("is-active"));
function renderSpeed() {
  const el = $("#speed");
  el.classList.toggle("hidden", !state.solo);
  $("#kitchen").classList.toggle("has-clock", state.solo);
  if (!state.solo) return;
  const ms = state.today.ms ?? 0;
  const done = state.today.fast !== undefined;
  const worth = done ? state.today.fast! : G.speedBonus(ms);
  el.classList.toggle("done", done);
  el.classList.toggle("late", !worth);
  el.querySelector("b")!.textContent = clock(ms);
  el.querySelector("em")!.textContent = worth ? `+${short(worth)}` : "";
}
let lastTick = performance.now();
window.setInterval(() => {
  const now = performance.now();
  const passed = Math.min(now - lastTick, 1000); // a sleeping tab does not count
  lastTick = now;
  if (!clockRuns()) return;
  state.today.ms = (state.today.ms ?? 0) + passed;
  renderSpeed();
}, 250);
$("#speed").addEventListener("click", () => {
  sfx.tap();
  toast(`${t("Solo: unpack the delivery and finish the day fast for a bonus.")} ${CONFIG.speed.steps.map(([sec, money]) => `${clock(sec * 1000)} +${short(money)}`).join(" · ")}`, 5200);
});

function renderChrome() {
  renderSpeed();
  renderFamily(); // the little faces follow every change, also the morning after a feast
  $("#open-shop").classList.toggle("hidden", !state.solo && !CONFIG.expand.daily);
  $("#day-num").textContent = String(state.day);
  $("#streak-num").textContent = String(state.streak);
  $("#streak span").textContent = form(state.streak, "streak"); // "day streak", in Czech "dny v řadě" or "dní v řadě"
  const ev = CONFIG.events[G.eventOf(state)];
  const evEl = $("#event");
  evEl.style.setProperty("--dot", ev.color);
  evEl.querySelector("span")!.textContent = t(ev.name);
  const inBox = state.items.filter((i) => i.where === "box").length; // a wrapped present too: it is lying there
  $("#box-count").textContent = inBox ? `· ${inBox}` : "";
  // The first day explains itself: one short hint at a time, right where the next step is.
  const first = state.day === 1 && !state.solo && !state.orderConfirmed;
  $("#box-hint").textContent = "";
  $("#primary").classList.toggle("nudge", first && inBox === 0);
  boxEl.classList.toggle("is-empty", inBox === 0);
  // A dot on Upgrades when it has the answer to something right now: a row for what does not fit, or a feast that can be had.
  const stuckIn = (grid: GridId) => state.items.some((i) => i.where === "box" && G.placesFor(i).includes(grid) && !fitsSomewhere(i));
  $("#open-shop").classList.toggle("has-news", G.canFeast(state) === "yes" || GRID_IDS.some((g) => stuckIn(g) && G.canExpand(state, g) === "yes"));
  $("#open-album").classList.toggle("has-news", (!!freshKeep() && albumSeen !== state.day) || featNews.size > 0);
  boxEl.dataset.empty = t("The box is empty");
  $("#solo-tag").classList.toggle("hidden", !state.solo);
  $("#solo-tag").classList.toggle("hard", !!state.hard);
  $("#solo-tag").textContent = state.hard ? t("Hardcore") : t("Solo");
  $("#primary").textContent = doneToday() ? t("Today's card") : state.orderConfirmed ? t("Finish the day") : t("Order for tomorrow");
  setStreetVendors(state.solo ? VENDOR_IDS : vendorsOn(state.cal), !!state.solo);
  const mode = $("#pause-mode");
  mode.classList.toggle("hidden", !solo);
  mode.textContent = state.solo ? t("Back to today's game") : t`Play solo · Day ${solo?.day ?? 1}`;
  const restart = $("#pause-restart");
  if (!restart.dataset.armed) restart.textContent = state.solo ? t("End the solo game") : t("Start over");
  $("#secondary").classList.toggle("hidden", !state.orderConfirmed);
  // The same three quick switches sit in the in-game menu and on the title screen.
  for (const where of ["pause", "title"]) {
    const sound = $(`#${where}-sound`);
    sound.innerHTML = icon(isMuted() ? "volumeOff" : "volume");
    sound.classList.toggle("off", isMuted());
    sound.setAttribute("aria-label", isMuted() ? t("Sound is off. Turn it on") : t("Sound is on. Turn it off"));
    const music = $(`#${where}-music`);
    music.innerHTML = icon(isMusic() ? "music" : "musicOff");
    music.classList.toggle("off", !isMusic());
    music.setAttribute("aria-label", isMusic() ? t("Music is on. Turn it off") : t("Music is off. Turn it on"));
    // A hint on hover: the quick switches only mute, the rest lives in Settings.
    music.dataset.tip = t("Volume and soundtrack are in Settings");
    sound.dataset.tip = t("Volume is in Settings");
    const street = $(`#${where}-street`);
    street.innerHTML = icon(isAmbience() ? "street" : "streetOff");
    street.classList.toggle("off", !isAmbience());
    street.setAttribute("aria-label", isAmbience() ? t("Vietnam ambiance is on. Turn it off") : t("Vietnam ambiance is off. Turn it on"));
    street.dataset.tip = t("Sounds of the street outside");
    const theme = $(`#${where}-theme`);
    theme.innerHTML = icon(isDark() ? "sun" : "moon");
    theme.setAttribute("aria-label", isDark() ? t("Dark mode is on. Switch to light") : t("Light mode is on. Switch to dark"));
  }
  // The look: pixel art stays locked until a kitchen has got far enough, and the line under it says how far.
  for (const b of document.querySelectorAll<HTMLElement>("#look-list button")) {
    b.setAttribute("aria-checked", String(b.dataset.look === (document.documentElement.dataset.look ?? "classic")));
    b.setAttribute("aria-disabled", String(b.dataset.look === "pixel" && !pixelOpen()));
    // Until it opens, nobody knows what the secret is; after that it goes by its real name.
    if (b.dataset.look === "pixel") b.textContent = pixelOpen() ? t("Pixel art") : t("Secret mode");
  }
  $("#look-note").textContent = pixelOpen() ? "" : t`Secret mode opens when a kitchen reaches day ${CONFIG.pixel.day}.`;
  ($("#vol-music") as HTMLInputElement).value = String(Math.round(musicVolume() * 100));
  ($("#vol-sfx") as HTMLInputElement).value = String(Math.round(sfxVolume() * 100));
  ($("#vol-street") as HTMLInputElement).value = String(Math.round(ambienceVolume() * 100));
  for (const b of document.querySelectorAll<HTMLElement>("#music-styles button")) {
    b.setAttribute("aria-checked", String(b.dataset.style === musicStyle()));
    b.setAttribute("aria-disabled", String(!styleOpen(b.dataset.style)));
  }
  const lockedN = RECORDS.filter((r) => !styleOpen(r)).length;
  $("#music-note").textContent = lockedN ? t`A neighbour sometimes leaves a record at the door. Records found: ${RECORDS.length - lockedN} of ${RECORDS.length}.` : "";
  for (const id of ["vol-music", "vol-sfx", "vol-street"]) $(`#${id}`).style.setProperty("--v", `${($(`#${id}`) as HTMLInputElement).value}%`);
}

// Light or dark. A plain switch in the menu, remembered on this device.
function isDark() {
  return document.documentElement.dataset.theme === "dark";
}
function setTheme(dark: boolean) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#1B1B1F" : "#F7F4EE");
}


const doneToday = () => !state.solo && state.done;

function renderAll() {
  watchIdle();
  layout(); // the solo kitchen may have a taller fridge or shelf than the daily one
  renderItems();
  renderTank("water", state.water);
  renderTank("gas", state.gas);
  renderChrome();
}

// ---------- the family's happiness ----------

const memberName = (m: G.Member) => (m === "dad" ? t("Dad") : m === "mum" ? t("Mum") : m === "kid" ? t("Kid") : t("Cats"));
const MEMBER_COLOR: Record<G.Member, string> = { dad: "#3E7CC9", mum: "#E08AA0", kid: "#F2CB3D", cats: "#8F8170" };
// A tiny face in the colour of their clothes (the cats get ears): a smile, a straight mouth or a frown.
function joyFace(m: G.Member, v: number, size = 14): string {
  const mouth = v >= 4 ? "M4.6 8.6 q2.4 2.2 4.8 0" : v >= 2 ? "M4.8 9.2 h4.4" : "M4.6 10 q2.4 -2.2 4.8 0";
  const ears = m === "cats" ? `<path d="M2.4 4.6 L2.6 0.6 L5.6 2.6 Z M11.6 4.6 L11.4 0.6 L8.4 2.6 Z" fill="${MEMBER_COLOR[m]}"/>` : "";
  return `<svg class="joy-face" viewBox="0 0 14 14" width="${size}" height="${size}" aria-hidden="true">${ears}<circle cx="7" cy="7.4" r="6" fill="${MEMBER_COLOR[m]}"/><circle cx="5" cy="6.4" r="0.9" fill="#26262B"/><circle cx="9" cy="6.4" r="0.9" fill="#26262B"/><path d="${mouth}" fill="none" stroke="#26262B" stroke-width="1.1" stroke-linecap="round"/></svg>`;
}
const joyDots = (v: number) => Array.from({ length: CONFIG.joy.max }, (_, i) => `<i class="${i < v ? "on" : ""}"></i>`).join("");

function renderFamily() {
  const j = G.joyOf(state);
  const btn = $("#family");
  btn.innerHTML = `<span class="tank-name">${t("Family")}</span>${G.MEMBERS.map((m) => `<span class="joy-row">${joyFace(m, j[m])}<span class="joy-dots">${joyDots(j[m])}</span></span>`).join("")}`;
  btn.classList.toggle("full", G.fullyHappy(j));
  // Too long without water or food: a red mark, pulsing on the last warning.
  const d = G.danger(state);
  const level = Math.max(d.water, d.food);
  btn.classList.toggle("danger", level > 0);
  btn.classList.toggle("last", level > 1);
  if (level) btn.querySelector(".tank-name")!.insertAdjacentHTML("beforeend", `<span class="fam-alert" aria-hidden="true">!</span>`);
  btn.setAttribute("aria-label", level ? t("Family. They need help, tap to see why.") : t("Family"));
}

// What to say about the danger, for the family sheet and the morning report. Empty when all is well.
function dangerLines(): { title: string; text: string }[] {
  const d = G.danger(state);
  const X = CONFIG.danger;
  const out: { title: string; text: string }[] = [];
  if (d.water === 2) out.push({ title: t("Last warning · no water"), text: t("Order water today. Tomorrow is too late.") });
  else if (d.water === 1) out.push({ title: t("The family is thirsty"), text: t`Order water today. After ${plural(X.dryEnd, "day")} without water, the family cannot go on.` });
  if (d.food === 2) out.push({ title: t("Last warning · no food"), text: t("Order food today. Tomorrow is too late.") });
  else if (d.food === 1) out.push({ title: t("The family is hungry"), text: t`Nothing to eat for ${plural(state.hunger ?? 0, "night")}. After ${plural(X.hungerEnd, "night")} without food, the family cannot go on.` });
  return out;
}

// Tips for the family sheet: one line at a time, the arrow shows the next, and it moves on by itself every 3 s.
let tipTimer = 0;
let tipAt = 0;
function familyTips(): string[] {
  return [
    t("A special at home makes everyone a little happier."),
    t("Anything missing makes them sadder."),
    t("Everyone craves something different each day. The order shows tomorrow's cravings."),
    t("Getting what they crave makes them happier."),
    t("A family feast makes everyone fully happy."),
    t`The whole family fully happy: +${short(CONFIG.joy.bonus)} every morning.`,
  ];
}
function showTip(step = 0) {
  const tips = familyTips();
  tipAt = (tipAt + step + tips.length) % tips.length;
  const el = $("#family-tip-text");
  el.classList.remove("in", "back");
  el.style.transform = el.style.opacity = "";
  void el.offsetWidth; // restart the fade
  el.textContent = tips[tipAt];
  el.classList.add("in");
  el.classList.toggle("back", step < 0); // going back, the tip comes in from the left
  $("#family-tip-dots").innerHTML = tips.map((_, i) => `<i class="${i === tipAt ? "on" : ""}"></i>`).join("");
}
function startTips() {
  window.clearInterval(tipTimer);
  tipTimer = window.setInterval(() => {
    if (!$("#family-sheet").classList.contains("is-active")) return window.clearInterval(tipTimer);
    showTip(1);
  }, 3000);
}

function openFamily() {
  const j = G.joyOf(state);
  // Each one: what they feel like today, and whether it is in the kitchen right now.
  const status = (m: G.Member): { text: string; ok: boolean } => {
    if (m === "cats") {
      if (state.catsAway) return { text: t("They went to the neighbours. Cat food brings them home."), ok: false };
      if (!G.catsFed(state)) return { text: t("Out of cat food!"), ok: false };
      return { text: G.daysLeft(state, "treats") > 0 ? t("Fed, and there are treats.") : t("Fed. Treats cheer them up."), ok: true };
    }
    const want = low(t(G.cravingName(G.wantToday(state, m))));
    return G.hasCraving(state, m) ? { text: t`Craving ${want} today · at home`, ok: true } : { text: t`Craving ${want} today · none at home`, ok: false };
  };
  // Fully happy: the money it brings goes on a line of its own, in green.
  $("#family-title").innerHTML = dangerLines().length
    ? t("They need help.")
    : G.fullyHappy(j)
      ? `${t("Everyone is happy.")}<span class="family-bonus">${t`+${short(CONFIG.joy.bonus)} every morning`}</span>`
      : t("Keep them smiling.");
  const danger = dangerLines();
  $("#family-danger").classList.toggle("hidden", !danger.length);
  $("#family-danger").innerHTML = danger.map((d) => `<b>${d.title}</b><p>${d.text}</p>`).join("");
  $("#family-list").innerHTML = G.MEMBERS.map((m) => {
    const st = status(m);
    return `<div class="fam-row">${joyFace(m, j[m], 28)}<div class="fam-text"><b>${memberName(m)}</b><span class="${st.ok ? "" : "miss"}">${st.text}</span></div><span class="joy-dots big">${joyDots(j[m])}</span></div>`;
  }).join("");
  tipAt = 0;
  showTip();
  open("family-sheet");
  startTips();
}
$("#family-tip-next").addEventListener("click", () => {
  sfx.tap();
  showTip(1);
  startTips(); // a tap restarts the 3 s
});
// Swiping the tip: to the left for the next one, to the right for the one before. The text follows the finger
// a little; a short drag springs back. The tips stand still while the finger is down.
{
  const strip = $(".family-tip");
  const text = $("#family-tip-text");
  let from: { x: number; y: number; id: number } | null = null;
  let sideways = false;
  strip.addEventListener("pointerdown", (e) => {
    if ((e.target as HTMLElement).closest("button")) return; // the arrow keeps its own tap
    from = { x: e.clientX, y: e.clientY, id: e.pointerId };
    sideways = false;
    window.clearInterval(tipTimer);
  });
  strip.addEventListener("pointermove", (e) => {
    if (!from || e.pointerId !== from.id) return;
    const dx = e.clientX - from.x;
    if (!sideways) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - from.y)) return;
      sideways = true;
      strip.setPointerCapture(e.pointerId);
      text.classList.remove("in", "back");
    }
    text.style.transition = "none";
    text.style.transform = `translateX(${dx * 0.45}px)`;
    text.style.opacity = String(Math.max(0.3, 1 - Math.abs(dx) / 220));
  });
  const end = (e: PointerEvent) => {
    if (!from || e.pointerId !== from.id) return;
    const dx = e.clientX - from.x;
    from = null;
    text.style.transition = "";
    if (sideways && Math.abs(dx) > 40 && e.type === "pointerup") {
      sfx.tap();
      showTip(dx < 0 ? 1 : -1);
    } else {
      text.style.transform = text.style.opacity = ""; // springs back (style.css)
    }
    if ($("#family-sheet").classList.contains("is-active")) startTips();
  };
  strip.addEventListener("pointerup", end);
  strip.addEventListener("pointercancel", end);
}
$("#family").addEventListener("click", () => {
  sfx.tap();
  openFamily();
});

// ---------- dragging ----------

interface Target {
  grid: GridId;
  x: number;
  y: number;
  ok: boolean;
}

let drag: {
  item: G.Item;
  el: HTMLElement;
  ghost: HTMLElement;
  offX: number;
  offY: number;
  lift: number; // on a touch screen: how far the item rises above the finger once it is on the move
  startX: number;
  startY: number;
  next: Element | null; // what stood after it in the box, so it can go back to the same place
  fromBox: boolean;
  moved: boolean;
  overSell: boolean;
  x: number;
  y: number;
  target: Target | null;
} | null = null;

function beginDrag(e: PointerEvent, item: G.Item, el: HTMLElement) {
  if (drag || busy || e.button > 0) return;
  e.preventDefault();
  const r = el.getBoundingClientRect();
  // Keep the finger on the same spot of the item. On a touch screen it rises a little above the finger, so the finger
  // does not hide it, but only once it moves: pressed and held, it stays right where it was touched (it used to jump up
  // by most of a square at once, so on an iPad it felt as if the touch had landed somewhere else).
  const offX = ((e.clientX - r.left) / r.width) * item.w * cell;
  const offY = ((e.clientY - r.top) / r.height) * item.h * cell;
  const lift = e.pointerType === "touch" ? Math.min(cell * 0.45, 22) : 0;
  // Grabbed again while it is still gliding into place (a quick second tap): stop the glide, or it would keep
  // moving the item from the top-left corner of the screen, where everything held is measured from.
  el.getAnimations().forEach((a) => a.cancel());
  el.classList.remove("settling");
  drag = { item, el, ghost: buildShape(item, "ghost"), offX, offY, lift, next: el.nextElementSibling, fromBox: el.parentElement === boxEl, startX: e.clientX, startY: e.clientY, moved: false, overSell: false, x: 0, y: 0, target: null };
  el.style.removeProperty("--ch");
  layer.appendChild(el);
  el.classList.add("dragging");
  // While something is held, the bottom of the kitchen is a neighbour who will buy it.
  const offer = G.sellPrice(item);
  sellEl.innerHTML = offer > 0 ? `${icon("coin")}<span>${t`Sell to a neighbour · ${short(offer)}`}</span>` : `<span>${t("Nobody wants to buy this")}</span>`;
  sellEl.classList.toggle("none", offer <= 0);
  sellEl.classList.remove("over");
  $("#kitchen").classList.add("holding");
  moveDrag(e);
  sfx.pick();
  window.addEventListener("pointermove", moveDrag);
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
}

function findTarget(item: G.Item, x: number, y: number): Target | null {
  const midX = x + (item.w * cell) / 2;
  const midY = y + (item.h * cell) / 2;
  const slack = cell * 0.35;
  for (const grid of GRID_IDS) {
    const r = gridEls[grid].getBoundingClientRect();
    if (midX < r.left - slack || midX > r.right + slack || midY < r.top - slack || midY > r.bottom + slack) continue;
    const { cols, rows } = G.gridSize(state, grid);
    const gx = Math.max(0, Math.min(cols - item.w, Math.round((x - r.left) / cell)));
    const gy = Math.max(0, Math.min(rows - item.h, Math.round((y - r.top) / cell)));
    return { grid, x: gx, y: gy, ok: G.canPlace(state, item, grid, gx, gy) };
  }
  return null;
}

function moveDrag(e: PointerEvent) {
  if (!drag) return;
  if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 8) drag.moved = true;
  drag.x = e.clientX - drag.offX;
  // The rise grows over the first 40 pixels of travel, so it never jumps.
  drag.y = e.clientY - drag.offY - drag.lift * Math.min(1, Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) / 40);
  drag.el.style.transform = `translate3d(${drag.x}px, ${drag.y}px, 0)`;
  const s = sellEl.getBoundingClientRect();
  // Narrow screen: the buttons are the bottom edge, so anything dragged below them is sold.
  // Wide window: the buttons sit in the right column, so the item must really be over the pill.
  const near = 18;
  drag.overSell =
    drag.moved &&
    (WIDE.matches
      ? e.clientX > s.left - near && e.clientX < s.right + near && e.clientY > s.top - near && e.clientY < s.bottom + near
      : e.clientY > s.top - 6);
  sellEl.classList.toggle("over", drag.overSell);
  const t = drag.overSell ? null : findTarget(drag.item, drag.x, drag.y);
  drag.target = t;
  if (!t) {
    drag.ghost.remove();
    return;
  }
  drag.ghost.style.setProperty("--x", String(t.x));
  drag.ghost.style.setProperty("--y", String(t.y));
  drag.ghost.classList.toggle("bad", !t.ok);
  if (drag.ghost.parentElement !== gridEls[t.grid]) gridEls[t.grid].prepend(drag.ghost);
}

function endDrag(e: PointerEvent) {
  if (!drag) return;
  window.removeEventListener("pointermove", moveDrag);
  window.removeEventListener("pointerup", endDrag);
  window.removeEventListener("pointercancel", endDrag);
  const { item, el, ghost, moved, overSell, next, fromBox } = drag;
  $("#kitchen").classList.remove("holding");
  if (overSell) {
    const got = G.sell(state, item);
    if (got > 0) {
      drag = null;
      ghost.remove();
      sfx.confirm();
      toast(t`Sold for ${dong(got)}`);
      el.animate([{ opacity: 1 }, { opacity: 0, transform: `${el.style.transform} scale(.6)` }], { duration: 220, easing: "ease-in", fill: "forwards" });
      window.setTimeout(() => el.remove(), 240);
      renderChrome();
      save();
      return;
    }
  }
  // A tap without moving only asks "what is this?"
  const target = moved ? drag.target : null;
  drag = null;
  ghost.remove();

  // A record dragged to the fridge or the shelf: it does not belong there. It is unwrapped and its soundtrack opens.
  if (moved && !overSell && target && item.record) return openRecord(item, el);

  let placed = false;
  let rowsBefore: number[] = [];
  if (!moved) {
    // Opened and still on the shelf: say what to do with it. Otherwise what it is and where it may go.
    if (item.gift !== undefined) toast(`${t("A present from next door")} · ${giftNote(item)}`, 4200);
    else if (G.goingOff(item)) toast(t`${t(item.name)}: move to the fridge today, or it goes off tonight.`, 4200);
    else toast(`${t(item.name)} · ${t`${daysLabel(item)} left`} · ${G.placesFor(item).map((g) => (g === "fridge" ? t("fridge") : t("shelf"))).join(", ")}`);
  } else if (overSell) {
    toast(t("Nobody wants to buy this"));
    sfx.reject();
  } else if (target?.ok) {
    rowsBefore = fullRows(target.grid); // with the item still where it was
    item.where = target.grid;
    item.x = target.x;
    item.y = target.y;
    placed = true;
  } else if (target) {
    const ok = G.placesFor(item);
    toast(ok.includes(target.grid) ? t("No room there") : G.keepsCold(item) ? t("Opened: that goes in the fridge now") : ok[0] === "fridge" ? t("That goes in the fridge") : t("That goes on the shelf"));
    const g = gridEls[target.grid];
    g.classList.remove("shake");
    void g.offsetWidth;
    g.classList.add("shake");
    sfx.reject();
  } else {
    const b = boxEl.getBoundingClientRect();
    // Dropped back into the box: only what arrived today can go back; older things stay in the kitchen.
    if (e.clientY > b.top - 10) {
      if (item.where === "box" || item.got === state.day) item.where = "box";
      else {
        toast(t("Only today's delivery can go back in the box"));
        sfx.reject();
      }
    }
  }

  // A present put away: the wrapping comes off and what was inside takes its place.
  if (placed && item.gift !== undefined) {
    G.unwrap(item);
    const open = buildItem(item);
    open.style.transform = el.style.transform;
    open.className += " dragging";
    el.replaceWith(open);
    return finishDrop(open, item, e, { placed, rowsBefore, next, fromBox, unwrapped: true });
  }
  finishDrop(el, item, e, { placed, rowsBefore, next, fromBox, unwrapped: false });
}

// The record from next door. The parcel flies open, the record leaves the kitchen for the player, and a sheet says
// what it opened, with one tap to hear it.
let recordStyle = "";
function openRecord(item: G.Item, el: HTMLElement) {
  const id = G.takeRecord(state, item);
  if (!id) return;
  openStyle(id);
  recordStyle = id;
  el.animate([{ opacity: 1 }, { opacity: 0, transform: `${el.style.transform} scale(1.25) rotate(8deg)` }], { duration: 260, easing: "ease-in", fill: "forwards" }).onfinish = () => el.remove();
  sfx.row();
  navigator.vibrate?.(8);
  save();
  renderAll();
  const open_ = [...document.querySelectorAll<HTMLElement>("#music-styles [data-style]")].filter((b) => styleOpen(b.dataset.style)).length;
  const left = RECORDS.filter((r) => !styleOpen(r)).length;
  // The joke on a line of its own; how many records are still out there is left for the player to find out.
  $("#record-title").replaceChildren(t("A record!"), document.createElement("br"), t("That doesn't belong in the fridge."));
  $("#record-text").innerHTML = `${t`New soundtrack: ${`<b>${styleName(id)}</b>`}.`}<br>${left ? t`Soundtracks you can play: ${open_}.` : t`Soundtracks you can play: ${open_}. You have found every record.`}`;
  window.setTimeout(() => open("record"), 280);
}
function useStyle(id: string) {
  setMusicStyle(id);
  if (!isMusic()) setMusicVolume(lastMusic || 0.6);
  try {
    localStorage.setItem("hem-music-style", musicStyle());
  } catch {
    /* ignore */
  }
  keepVolumes();
}
$("#record-play").addEventListener("click", () => {
  close("record");
  useStyle(recordStyle);
  toast(`${t("Music")} · ${styleName(recordStyle)}`);
});
$("#record-browse").addEventListener("click", () => {
  sfx.tap();
  close("record");
  openSettings("sound");
});

// The item settles where it was dropped (or goes back), with the sounds and rewards of a placement.
function finishDrop(el: HTMLElement, item: G.Item, _e: PointerEvent, o: { placed: boolean; rowsBefore: number[]; next: Element | null; fromBox: boolean; unwrapped: boolean }) {
  const { placed, rowsBefore, next, fromBox } = o;
  // Glide from where the finger let go to the final spot.
  const from = el.getBoundingClientRect();
  el.classList.remove("dragging");
  el.style.transform = "";
  mount(el, item);
  // Back in the box it returns to where it was, not to the end of the row.
  if (item.where === "box" && fromBox && next?.parentElement === boxEl) boxEl.insertBefore(el, next);
  const to = el.getBoundingClientRect();
  el.classList.add("settling");
  const glide = el.animate(
    [
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` },
      { transform: "none" },
    ],
    // Placed: it snaps in on the spring (there by half-time, then it settles). Sent back: a calm slide home.
    { duration: REDUCED ? 0 : placed ? 380 : 340, easing: placed ? SPRING : EASE_OUT },
  );
  glide.onfinish = () => el.classList.remove("settling");

  if (placed) {
    // A row filled from wall to wall: a little chord and the row lights up.
    const grid = item.where as GridId;
    const done = fullRows(grid).filter((y) => !rowsBefore.includes(y));
    if (done.length) {
      if (!o.unwrapped) window.setTimeout(() => sfx.row(), 140);
      // Rows filled at the same time and next to each other light up as one block, with one note.
      const paidRows = done.filter((y) => !(state.today.rows ?? []).includes(`${grid}${y}`));
      const paid = G.payRows(state, grid, done);
      for (const [y, h] of blocks(done)) {
        flashRow(grid, y, h);
        // A small reward, once per row and day: the money floats up from the middle of the block.
        const n = paid ? paidRows.filter((r) => r >= y && r < y + h).length : 0;
        if (n) rowNote(grid, y + (h - 1) / 2, `+${short(CONFIG.rowBonus * n)}`);
      }
    }
    // Each item placed soon after the last rings a note higher; after a pause the climb starts over.
    const placedAt = performance.now();
    if (placedAt - comboAt > COMBO_PAUSE) combo = 0;
    comboAt = placedAt;
    sfx.snap(combo++);
    navigator.vibrate?.(8);
    el.querySelector(".body")!.animate(
      [
        { transform: "scale(1.06) rotate(0deg)", easing: "cubic-bezier(.4,0,.6,1)" },
        { transform: "scale(.955) rotate(-1.4deg)", offset: 0.38, easing: "ease-in-out" },
        { transform: "scale(1.018) rotate(.8deg)", offset: 0.68, easing: "ease-in-out" },
        { transform: "scale(.996) rotate(-.2deg)", offset: 0.86, easing: "ease-in-out" },
        { transform: "scale(1) rotate(0deg)" },
      ],
      { duration: 460 },
    );
    if (o.unwrapped) {
      // The paper flies off, a little chord, and the name of what it was.
      if (!REDUCED) {
        const paper = document.createElement("i");
        paper.className = "unwrap";
        el.appendChild(paper);
        window.setTimeout(() => paper.remove(), 700);
      }
      window.setTimeout(() => sfx.row(), 120);
      toast(t`From next door: ${t(item.name)}`, 3600);
    }
  }
  renderChrome();
  save();
}

// Which rows of a grid are full from wall to wall.
function fullRows(grid: GridId): number[] {
  const { cols, rows } = G.gridSize(state, grid);
  const taken = new Set<string>();
  for (const i of state.items) if (i.where === grid) for (const [cx, cy] of i.cells) taken.add(`${i.x + cx},${i.y + cy}`);
  const out: number[] = [];
  for (let y = 0; y < rows; y++) if (Array.from({ length: cols }, (_, x) => taken.has(`${x},${y}`)).every(Boolean)) out.push(y);
  return out;
}
// Neighbouring rows joined: [first row, how many].
function blocks(rows: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const y of [...rows].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[0] + last[1] === y) last[1]++;
    else out.push([y, 1]);
  }
  return out;
}
function flashRow(grid: GridId, y: number, h = 1) {
  if (REDUCED) return;
  const el = document.createElement("i");
  el.className = "row-flash";
  el.style.setProperty("--y", String(y));
  el.style.setProperty("--h", String(h));
  gridEls[grid].appendChild(el);
  // Lights up fast, glows out slowly.
  el.animate([{ opacity: 0, easing: "ease-out" }, { opacity: 1, offset: 0.16, easing: "cubic-bezier(.4,0,.6,1)" }, { opacity: 0 }], { duration: 800 }).onfinish = () => el.remove();
}

// "+1k" rising from the middle of a row.
function rowNote(grid: GridId, y: number, text: string) {
  const el = document.createElement("span");
  el.className = "row-note";
  el.textContent = text;
  el.style.setProperty("--y", String(y));
  gridEls[grid].appendChild(el);
  riseAndFade(el, "-50%", 0, REDUCED ? 0 : -30, REDUCED ? 900 : 1500).onfinish = () => el.remove();
}

// ---------- order screen ----------

function supplyColor(id: SupplyId): string {
  if (id === "water") return "var(--water)";
  if (id === "gas") return "var(--gas)";
  if (id === "veg") return "#4FAE7B";
  return id === "special" ? G.specialFor(state.cal).color : CONFIG.items[id].color;
}

// One row of the order screen: icon, name with its shape in small squares, a line under it, price and + / −.
// With nothing ordered only the + shows (more room for the name on a phone); the first tap adds − and the count.
let grewRow = ""; // the row whose − and count just appeared, so only that one animates
interface RowOpts {
  name: string;
  tag?: string; // a small label above the name ("Today's special")
  sub: string;
  price: number;
  cheap: boolean;
  qty: number;
  canAdd: boolean;
  sample: G.Item | null; // the item as it looks in the kitchen (null for water and gas)
  fallback?: SupplyId; // colour and icon when there is no sample
  cls: string;
  change: (d: number) => void;
  count: () => number;
}
function orderRow(o: RowOpts): HTMLElement {
  const row = document.createElement("div");
  row.className = `row${o.cls ? ` ${o.cls}` : ""}`;
  // The label ("Today's special", "Tomorrow's craving") is a line of its own across the top, from the left edge.
  row.innerHTML = `
      ${o.tag ? `<div class="row-tag">${o.tag}</div>` : ""}
      <div class="row-icon"></div>
      <div class="row-main">
        <div class="row-name">${o.name}<span class="row-shape"></span></div>
        <div class="row-sub">${o.sub}</div>
      </div>
      <div class="row-price${o.cheap ? " cheap" : ""}">${short(o.price)}</div>
      <div class="stepper${o.qty ? "" : " empty"}${grewRow === o.name ? " grew" : ""}">
        <button class="step minus" ${o.qty ? "" : "disabled"} aria-label="${t`Less ${o.name}`}"></button>
        <span class="qty${o.qty ? " on" : ""}">${o.qty}</span>
        <button class="step plus" ${o.canAdd ? "" : "disabled"} aria-label="${t`More ${o.name}`}"><i></i></button>
      </div>`;
  // The same colour and icon as the item in the kitchen, so the two are easy to connect.
  const sm = o.sample;
  row.querySelector(".row-icon")!.innerHTML = `<i class="chip-ico${!sm || sm.dark ? " dark" : ""}" style="background:${sm ? sm.color : supplyColor(o.fallback!)}">${icon(sm ? sm.art : o.fallback!)}</i>`;
  // How much room one package takes: its shape drawn in small squares, to plan the fridge and the shelf.
  if (sm) {
    const w = Math.max(...sm.cells.map((c) => c[0])) + 1;
    const h = Math.max(...sm.cells.map((c) => c[1])) + 1;
    row.querySelector(".row-shape")!.innerHTML = `<svg viewBox="0 0 ${w * 8} ${h * 8}" width="${w * 8}" height="${h * 8}" aria-hidden="true">${sm.cells.map((c) => `<rect x="${c[0] * 8 + 0.5}" y="${c[1] * 8 + 0.5}" width="7" height="7" rx="2"/>`).join("")}</svg>`;
  }
  row.querySelector(".minus")!.addEventListener("click", () => {
    o.change(-1);
    sfx.minus();
    renderOrder();
    save();
  });
  row.querySelector(".plus")!.addEventListener("click", () => {
    if (!o.count()) grewRow = o.name; // the first one: minus and count slide out of the plus
    o.change(1);
    sfx.plus(o.count());
    renderOrder();
    save();
  });
  return row;
}

function renderOrder() {
  const total = G.orderTotal(state);
  $("#budget-num").textContent = dong(state.money - total);
  $("#budget-sub").textContent = total ? t`${dong(total)} in the order` : t`+${short(CONFIG.budget.perDay)} arrives every morning`;
  $("#order-confirm").textContent = total ? t("Confirm order") : t("Order nothing");
  $("#order-hint").textContent =
    state.day === 1 && !state.solo && !state.order.water ? t("Your barrel runs dry tonight. Add water first, then anything on its last day.") : "";

  const todayId = G.eventOf(state);
  // Who feels like what tomorrow: the order arrives in the morning, so this is what to plan for.
  const cravers = (want: string) => {
    const who = G.PEOPLE.filter((m) => G.cravingFor(state.cal + 1, m) === want).map((m) => memberName(m));
    // First in the line under the name: a heart and who ("♥ Kid"). The family tips say the order shows tomorrow's cravings.
    return who.length ? `<span class="sub-crave" title="${t`${who.join(" + ")} · tomorrow`}">${icon("heart")}${who.join(" + ")}</span> · ` : "";
  };
  // How long what is at home lasts: a little house and the days ("⌂ 6 days"). Warnings stay in words.
  const home = (n: number | string) => `<span class="sub-home">${icon("house")}${n}</span>`;
  // How long a new piece keeps: a little leaf and the days ("🍃 3 days"), so it does not read like the house.
  const fresh = (n: number) => `<span class="sub-fresh" title="${t`Stays fresh ${plural(n, "day")}`}">${icon("greens")}${plural(n, "day")}</span>`;
  const list = $("#order-list");
  list.innerHTML = "";
  // Today's special is always on top, marked as the offer of the day. Then everything else in groups,
  // the same order every day; whatever is about to run out is marked red in its group.
  const supplyRow = (id: SupplyId) => {
    const now = G.daysLeft(state, id);
    const after = G.daysLeft(state, id, true);
    const qty = state.order[id];
    const late = todayId === "rain" && (id === "water" || id === "gas");
    // The special changes every day, so its row shows what it is today.
    const sp = id === "special" ? G.specialFor(state.cal) : null;
    const optional = G.OPTIONAL.has(id);
    // Two different things, said two different ways: "⌂ 2 days" is how long what you have lasts,
    // "Stays fresh 2 days" is how long a new piece keeps.
    // Nothing at home is said in words for everything, drinks and snacks too.
    let sub = now <= 0 ? t("None at home") : now === 1 ? t("Runs out tonight") : home(plural(now, "day"));
    if (G.onTheWay(state, id)) sub = `<span class="sub-way">${t("On its way, arrives tomorrow")}</span>`; // held up by yesterday's rain: news, not an alarm
    if (sp) sub = `${fresh(sp.freshDays)} · ${t`up to ${CONFIG.specialMax}`}`;
    else if (id === "treats") sub = now > 0 ? `${home(plural(now, "day"))} · ${low(t("Cats get happier faster"))}` : t("Cats get happier faster");
    // Ordered: "⌂ 6 → 12 days", short enough for a phone now that − and the count take room.
    else if (qty && after !== now) sub = now > 1 ? `${home(now)} <b>→ ${plural(after, "day")}</b>` : `${sub} <b>→ ${after}</b>`;
    if (late) sub += ` <em>· ${t("a day late")}</em>`;
    if (!sp) sub = sub ? cravers(id) + sub : cravers(id).replace(/ · $/, ""); // no dot after the craving when nothing follows
    return orderRow({
      name: t(sp ? sp.name : G.nameOf(id)),
      tag: sp ? `${icon("tag")}<span>${t("Today's special")}</span>` : undefined,
      sub,
      price: G.priceOf(state, id),
      cheap: false,
      qty,
      canAdd: G.canAdd(state, id),
      sample: id === "water" || id === "gas" ? null : G.sample(state, id),
      fallback: id,
      cls: [sp ? "special" : "", now <= 1 && !optional && !G.onTheWay(state, id) ? "low" : ""].filter(Boolean).join(" "),
      change: (d) => (state.order[id] += d),
      count: () => state.order[id],
    });
  };
  const produceRow = (p: G.Produce) =>
    orderRow({
      name: t(p.name),
      // Fruit and veg are counted together, so each kind only says when none of it is left in the kitchen.
      sub: cravers(p.name) + (state.items.some((i) => i.kind === "veg" && i.name === p.name) ? "" : `${t("None at home")} · `) + fresh(p.freshDays),
      price: G.producePrice(state, p.name),
      cheap: todayId === "sale",
      qty: G.produceCount(state, p.name),
      canAdd: G.canAddProduce(state, p.name),
      sample: G.sample(state, "veg", p.name),
      cls: "",
      change: (d) => G.addProduce(state, p.name, d),
      count: () => G.produceCount(state, p.name),
    });
  const heading = (title: string, note = "", low = false) => {
    const head = document.createElement("div");
    head.className = "row-group" + (low ? " low" : "");
    head.innerHTML = `<b>${title}</b>${note ? `<span>${note}</span>` : ""}`;
    list.appendChild(head);
  };
  list.appendChild(supplyRow("special"));
  heading(t("Essentials"));
  for (const id of ["water", "gas"] as const) list.appendChild(supplyRow(id));
  heading(t("Pantry"));
  for (const id of ["rice", "noodles", "sauce", "coffee"] as const) list.appendChild(supplyRow(id));
  heading(t("Eggs, meat and tofu"));
  for (const id of ["eggs", "meat", "tofu"] as const) list.appendChild(supplyRow(id));
  // Vegetables and fruit are eaten together: two pieces a day, any kind. Their heading says how long they last.
  const now = G.daysLeft(state, "veg");
  const after = G.daysLeft(state, "veg", true);
  // The heading speaks for fruit and veg together, and says so.
  const status = now <= 0 ? t("Fruit and veg at home: none") : now === 1 ? t("Fruit and veg run out tonight") : t`Fruit and veg at home: ${plural(now, "day")}`;
  heading(t("Vegetables"), `${status}${after !== now ? ` <b>→ ${after}</b>` : ""} · ${t`the family eats ${plural(CONFIG.veg.perDay, "portion")} a day`}`, now <= 1);
  for (const p of G.PRODUCE.filter((p) => p.group === "veg")) list.appendChild(produceRow(p));
  heading(t("Fruit"), t("One square of the shape is one portion")); // said once here: the rows are too narrow on a phone
  for (const p of G.PRODUCE.filter((p) => p.group === "fruit")) list.appendChild(produceRow(p));
  heading(t("Drinks and snacks"));
  for (const id of ["beer", "wine", "chips", "crackers"] as const) list.appendChild(supplyRow(id));
  heading(t("For the cats"));
  for (const id of ["kibble", "catfood", "treats"] as const) list.appendChild(supplyRow(id));

  grewRow = "";
  // Tomorrow's event as the same small card the day card shows. It says "Tomorrow": the header of the kitchen
  // names today's event, and without the word the two looked like they disagreed.
  $("#forecast").innerHTML = eventCard(G.eventFor(state.cal + 1), t("Tomorrow"), false);
}

// Tomorrow's event (the card of the day uses it to warn about water in a heat wave).
function tomorrow() {
  const ev = CONFIG.events[G.eventFor(state.cal + 1)];
  return { color: ev.color, title: t`Tomorrow · ${t(ev.name)}`, text: t(ev.text.replace(/today|tonight/g, (m) => (m === "today" ? "that day" : "that night"))), heat: G.eventFor(state.cal + 1) === "heat" };
}

function openOrder() {
  sfx.tap();
  renderOrder();
  $("#order-list").scrollTop = 0; // every day starts at the top, not where yesterday's scrolling stopped
  open("order");
  orderEdges();
}

// ---------- the alley ----------

const alleyName = (k: G.AlleyKind) => (k === "water" ? t("Water") : k === "rice" ? t("Rice") : t("Gas"));

const ALLEY_INTRO = () => t("The shared store of the whole alley. Keep it stocked: when your barrel runs dry, the alley lends you water and saves your streak.");
// The alley is drawn left to right as rice, water, gas: the tanks, the give buttons and the vote rows all in that
// order, so each button sits under its tank. (G.ALLEY_KINDS keeps its own order: it settles a tied vote.)
const ALLEY_ORDER: readonly G.AlleyKind[] = ["rice", "water", "gas"];
// reveal = the player has just voted for the first time today: the bars grow and the numbers count up.
function renderAlley(reveal = false) {
  const a = state.alley;
  const A = CONFIG.alley;
  const gauge = (k: G.AlleyKind) => `
    <div class="a-gauge ${k}${a.stock[k] <= 0 ? " empty" : a.stock[k] <= A.dailyUse ? " low" : ""}">
      <div class="a-vessel"><div class="fill" style="height:${(a.stock[k] / A.cap) * 100}%"></div></div>
      <div class="tank-name">${alleyName(k)}</div>
      <div class="tank-days">${daysText(a.stock[k])}</div>
    </div>`;
  const held = Array.from({ length: A.weekGoal }, (_, i) => `<i class="${i < a.held ? "on" : ""}"></i>`).join("");
  const gave = state.today.gave;
  const vote = state.today.vote;
  const most = Math.max(...G.ALLEY_KINDS.map((k) => G.votesFor(state, k)));

  $("#alley-body").innerHTML = `
    ${state.day <= 1 ? `<p class="a-intro">${ALLEY_INTRO()}</p>` : ""}
    <div class="a-gauges">${ALLEY_ORDER.map(gauge).join("")}</div>
    <div class="a-info">${t`Neighbours who chipped in today: ${`<b>${a.neighbours}</b>`}`} <button class="a-why" id="a-why" aria-label="${t("About the alley")}">${icon("info")}</button></div>
    <div class="a-held"><div class="held-dots">${held}</div><span>${t`Stocked ${a.held} of ${A.weekGoal} nights`}</span></div>
    <button class="a-badges${a.badges ? " has" : ""}" id="a-badges">${icon("medal")}<span>${plural(a.badges, "badge")}</span></button>

    <h3 class="a-title">${t("Give one day of your supplies")}</h3>
    <div class="a-chips">
      ${ALLEY_ORDER.map((k) => `<button class="chip${gave === k ? " on" : G.canGive(state, k) ? "" : " locked"}" data-give="${k}" ${G.canGive(state, k) ? "" : `aria-disabled="true"`}><i style="background:${supplyColor(k)}"></i>${alleyName(k)}</button>`).join("")}
    </div>
    <div class="a-hint" id="give-hint">${gave ? t("Thank you. The alley got this from you.") : ""}</div>

    <h3 class="a-title" id="a-vote-title">${t("What should the alley order?")}</h3>
    <div class="a-votes${vote ? "" : " open"}">
      ${ALLEY_ORDER.map((k) => {
        const n = G.votesFor(state, k);
        return `<button class="v-row${vote === k ? " on" : ""}" data-vote="${k}"${vote ? ` aria-disabled="true"` : ""}>
          <span>${alleyName(k)}</span>
          <div class="v-bar"><i data-w="${vote ? (n / most) * 100 : 0}" style="width:${vote && !reveal ? (n / most) * 100 : 0}%;background:${supplyColor(k)}"></i></div>
          <b data-n="${n}">${vote ? (reveal ? 0 : n) : "?"}</b>
        </button>`;
      }).join("")}
    </div>
    <div class="a-hint">${
      !vote
        ? t`Pick the winner: +${short(CONFIG.alley.voteBonus)} tomorrow.`
        : G.votesFor(state, vote) >= most
          ? t`Leading · +${short(CONFIG.alley.voteBonus)} tomorrow`
          : t`Behind · +${short(CONFIG.alley.voteBonus)} if it wins`
    }</div>
    ${
      realAlley() && streaks?.leaders.length
        ? `<div class="unit-label">${t("Longest water streaks")}</div>
    <div class="a-leaders">${streaks.leaders.map((l, i) => `<div><i>${i + 1}</i><span>${l.name.replace(/[<>&]/g, "")}</span><b>${plural(l.streak, "day")}</b></div>`).join("")}</div>
    ${streaks.rank ? `<div class="a-hint">${t`You are number ${streaks.rank}.`}</div>` : ""}`
        : ""
    }
`;
  // Badges are always on show, even none yet, and say how one is earned.
  $("#alley-body").querySelector("#a-badges")?.addEventListener("click", () => toast(t`The alley earns a badge for ${A.weekGoal} nights in a row with nothing empty.`, 3200));
  // What the alley is for is said in full only on the first day; after that it waits behind the small info button,
  // together with the note about simulated neighbours (solo, or outside Reddit).
  $("#alley-body").querySelector("#a-why")?.addEventListener("click", () => toast(`${ALLEY_INTRO()}${realAlley() ? "" : ` ${state.solo ? t("Solo game: these neighbours are simulated.") : t("Outside Reddit the neighbours are simulated.")}`}`, 7000));

  $("#alley-body").querySelectorAll<HTMLElement>("[data-give]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const k = btn.dataset.give as G.AlleyKind;
      if (!G.canGive(state, k)) {
        // A greyed gift still answers: it says why it cannot be given.
        if (state.today.gave === k) return;
        const left = G.daysLeft(state, k);
        const name = low(alleyName(k));
        const hint = $("#give-hint");
        hint.textContent = state.today.gave
          ? t("One gift a day. You can give again tomorrow.")
          : k === "water" && state.rescueDay === state.day
            ? t("Borrowed this morning. Give something else today.")
          : left <= 0
            ? t`Nothing to give here: ${name}.`
            : t`Only ${plural(left, "day")} left (${name}). Keep it, you need at least two to give.`;
        hint.classList.add("warn");
        sfx.tap();
        if (!REDUCED) {
          shakeNo(btn);
          hint.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 300 });
        }
        return;
      }
      G.give(state, k);
      noteFeats(["neighbour"]);
      if (realAlley()) void syncAlley("give", k);
      if (k === "water") sfx.bubbles();
      else sfx.confirm();
      renderAlley();
      renderAll();
      save();
    }),
  );
  $("#alley-body").querySelectorAll<HTMLElement>("[data-vote]").forEach((btn) =>
    btn.addEventListener("click", () => {
      // One vote a day, final: it pays a bonus when it matches the alley, so no switching to the leader.
      if (state.today.vote !== null) return;
      state.today.vote = btn.dataset.vote as G.AlleyKind;
      if (realAlley()) void syncAlley("vote", state.today.vote);
      sfx.plus(2);
      renderAlley(true);
      save();
      revealVotes();
    }),
  );
  alleyEdges();
}

function revealVotes() {
  const rows = [...$("#alley-body").querySelectorAll<HTMLElement>(".v-row")];
  rows.forEach((row, i) => {
    const bar = row.querySelector<HTMLElement>(".v-bar i")!;
    const num = row.querySelector<HTMLElement>("b")!;
    const n = Number(num.dataset.n);
    window.setTimeout(() => {
      bar.style.width = `${bar.dataset.w}%`;
      sfx.plus(i);
      countUp(num, n, 450);
    }, 120 + i * 160);
  });
}

// Counts a number up from 0, for a result that should feel earned.
function countUp(el: HTMLElement, to: number, ms: number) {
  if (REDUCED || to <= 0) {
    el.textContent = String(to);
    return;
  }
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / ms);
    el.textContent = String(Math.round(to * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function openAlley() {
  if (realAlley()) void syncAlley();
  renderAlley();
  $("#alley-body").scrollTop = 0; // always from the top: the tanks first
  open("alley");
  alleyEdges();
}
// On a short screen (an iPad held sideways) the vote is below the fold and easy to miss. While it is out of
// sight and not cast yet, the bottom edge fades and a button with the question points down to it.
const alleyFade = scrollFade($("#alley-body"));
function alleyEdges() {
  const el = $("#alley-body");
  alleyFade();
  const title = document.querySelector("#a-vote-title");
  const hidden = !!title && title.getBoundingClientRect().top > el.getBoundingClientRect().bottom - 40;
  $("#a-more").classList.toggle("show", hidden && state.today.vote === null);
}
$("#alley-body").addEventListener("scroll", alleyEdges, { passive: true });
$("#a-more").addEventListener("click", () => {
  sfx.tap();
  $("#a-vote-title").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
});

// ---------- card of the day ----------

function renderCard() {
  // Opening the card finishes the day. The daily kitchen then waits for tomorrow.
  const first = !state.solo && !state.done;
  if (first) {
    state.done = true;
    save();
    renderChrome();
  }
  // The finished day counts for the achievements once, and what was earned since dinner is said now.
  if (!state.today.noted) {
    state.today.noted = true;
    noteFeats(F.atFinish(state));
    save();
  }
  tellFeats();
  $("#card").classList.toggle("is-daily", !state.solo);
  renderCountdown();
  // How the rest of the alley did today. On Reddit the real players (my score is counted the first time the card
  // opens); elsewhere, and in the solo game, simulated neighbours.
  const others = (d: { average: number; perfect: number } | null) =>
    ($("#card-alley").innerHTML = d ? t`The alley today: average ${`<b>${d.average}</b>`} · a perfect day for ${`<b>${d.perfect} %</b>`}` : "");
  if (realAlley()) {
    others(null);
    const cal = state.cal;
    void store.day(first ? G.score(state).total : undefined).then((d) => {
      if (d && d.players >= 2 && state.cal === cal && !state.solo) others(d);
    });
  } else others(G.simulatedDay(state.cal));
  $("#card-bored").classList.toggle("hidden", state.solo);
  $("#card-next").textContent = state.solo ? t("Next day") : solo ? t`Continue solo · Day ${solo.day}` : t("Keep playing solo");
  $("#card-next").classList.toggle("outline", !state.solo);
  $("#card-share").classList.toggle("outline", state.solo);
  $("#card-share").textContent = realAlley() ? t("Share as a comment") : t("Share result");
  const sc = G.score(state);
  $("#card-kicker").textContent = `${t`Day ${state.day}`} · ${t(CONFIG.events[G.eventOf(state)].name)}`;
  $("#card-score").textContent = String(REDUCED ? sc.total : 0);
  $("#card-score").classList.toggle("perfect", REDUCED && sc.total >= 100);

  // A small picture of your kitchen.
  const mini = $("#card-mini");
  mini.innerHTML = "";
  for (const id of GRID_IDS) {
    const g = document.createElement("div");
    g.className = `mini-grid ${id}`;
    g.style.setProperty("--cols", String(G.gridSize(state, id).cols));
    g.style.setProperty("--rows", String(G.gridSize(state, id).rows));
    for (const item of state.items.filter((i) => i.where === id)) {
      const el = buildShape(item, "mini-item");
      setLevel(el, item);
      el.style.setProperty("--x", String(item.x));
      el.style.setProperty("--y", String(item.y));
      g.appendChild(el);
    }
    mini.appendChild(g);
  }

  // The running total and the record: the most days in a row with water, kept even when you start over.
  // (A best single day said little: 100 is within reach almost every day.)
  const record = Math.max(state.best, state.streak);
  const newRecord = state.streak > 1 && state.streak >= record; // on your longest run ever, each day pushes the record further
  $("#card-total").innerHTML = `<span>${t`Total ${`<b>${(state.total ?? 0) + sc.total}</b>`}`}</span><span>${newRecord ? `<em>${t`New record · ${plural(record, "day")} in a row`}</em>` : record > 0 ? t`Record ${`<b>${plural(record, "day")}</b>`} in a row` : ""}</span>`;
  // What tomorrow brings, so there is a reason to come back.
  const tm = tomorrow();
  const dry = G.daysLeft(state, "water", true) <= (tm.heat ? 2 : 1);
  const bdNext = G.birthdayIn(state);
  $("#card-tomorrow").innerHTML = `${eventCard(G.eventFor(state.cal + 1), t("Tomorrow"), false)}${dry ? `<em>${t("Your barrel will not last. Order water.")}</em>` : ""}${bdNext?.days === 1 ? `<em class="note">${t`Birthday tomorrow: ${CONFIG.family[bdNext.who]}`}</em>` : ""}`;

  const a = state.alley;
  // 100-point days in a row, today included (the count in the game is up to yesterday).
  const perfectRun = sc.total >= 100 ? (state.perfect ?? 0) + 1 : 0;
  $("#card-body").innerHTML =
    sc.parts.map((p) => `<div class="c-line${p.ok ? " ok" : ""}${REDUCED ? "" : " wait"}"><i></i><span>${p.label}</span><b>${p.ok ? `+${CONFIG.scorePerPart}` : "0"}</b></div>`).join("") +
    (state.solo && state.today.fast !== undefined ? `<div class="c-speed${state.today.fast ? " ok" : ""}"><i></i><span>${t`Time ${clock(state.today.ms ?? 0)}`}</span><b>${state.today.fast ? `+${short(state.today.fast)}` : "0"}</b></div>` : "") +
    // Four small figures, each an icon, a number and one short word; the full sentence is the label (tooltip, screen reader).
    `<div class="c-foot">${[
      ["water", `${state.streak} ${form(state.streak, "streak")}`, `<b>${state.streak}</b>`, t("Streak")],
      ["confetti", t`Perfect days in a row: ${perfectRun}`, `<b>${perfectRun}</b>`, t("Perfect")],
      ["paw", t`Cat moments ${state.moments?.length ?? 0} of ${CAT_SCENES}`, `<b>${state.moments?.length ?? 0}</b>/${CAT_SCENES}`, t("Cats")],
      ["handshake", t`Alley stocked ${a.held} of ${CONFIG.alley.weekGoal} nights`, `<b>${a.held}</b>/${CONFIG.alley.weekGoal}`, t("Alley")],
    ]
      .map(([art, label, fig, word]) => `<span role="img" title="${label}" aria-label="${label}">${icon(art)}<span>${fig}</span><small>${word}</small></span>`)
      .join("")}</div>`;
  if (REDUCED) return;

  // The result arrives one line at a time: each part you earned rings a note higher and adds to the score.
  const run = ++cardRun;
  let sum = 0;
  let step = 0;
  const lines = [...$("#card-body").querySelectorAll<HTMLElement>(".c-line")];
  lines.forEach((ln, i) => {
    window.setTimeout(() => {
      if (run !== cardRun) return; // the card was drawn again in the meantime
      ln.classList.remove("wait");
      if (!sc.parts[i].ok) return;
      ln.classList.add("hit");
      sum += CONFIG.scorePerPart;
      $("#card-score").textContent = String(sum);
      sfx.snap(step++);
      $("#card-score").animate([{ transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 380, easing: SPRING });
    }, 350 + i * 200);
  });
  window.setTimeout(() => {
    if (run !== cardRun || sc.total < 100) return;
    sfx.morning();
    const big = $("#card-score");
    big.classList.add("perfect");
    big.animate([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 520, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" });
    burst(big);
  }, 350 + lines.length * 200 + 160);
}

let cardRun = 0;

// The line under the card of the day: the daily game says how long until the next day starts.
// The day changes at one moment for the whole world, so the time left is the same for everyone.
function renderCountdown() {
  if (state.solo) return void ($("#card-note").textContent = t("Solo · doesn't count"));
  const min = Math.max(1, Math.ceil((G.nextDayAt(daily.cal) - (Date.now() + clockOffset)) / 60_000));
  const left = min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
  $("#card-note").innerHTML = t`Done for today. Next delivery in ${`<b>${left}</b>`}.`;
}
// While the card is open the time counts down; when the new day comes and today is finished, the night starts by itself.
window.setInterval(() => {
  if (state.solo || document.hidden) return;
  if ($("#card").classList.contains("is-active")) renderCountdown();
  if (state.done) checkNewDay();
}, 15_000);

// A perfect day: a few dots in the colours of the game fly out from the score.
function burst(from: HTMLElement) {
  const r = from.getBoundingClientRect();
  const colors = ["#3e9be0", "#ee6a3f", "#d8be92", "#f3a47e", "#6a4a3c", "#4fae7b", "#f2cb3d"];
  for (let i = 0; i < 14; i++) {
    const dot = document.createElement("i");
    dot.className = "burst-dot";
    dot.style.background = colors[i % colors.length];
    dot.style.left = `${r.left + r.width / 2}px`;
    dot.style.top = `${r.top + r.height / 2}px`;
    document.body.appendChild(dot);
    const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
    const far = 70 + Math.random() * 60;
    // Thrown like confetti: the push outwards slows down in the air while the fall speeds up, each on its own curve.
    const ms = 950 + Math.random() * 250;
    const size = 0.7 + Math.random() * 0.6;
    dot.animate({ translate: ["-50% -50%", `calc(-50% + ${Math.cos(angle) * far}px) calc(-50% + ${Math.sin(angle) * far - 16}px)`] }, { duration: ms, easing: "cubic-bezier(.12,.75,.3,1)", fill: "forwards" });
    dot.animate({ transform: ["translateY(0)", `translateY(${50 + Math.random() * 30}px)`] }, { duration: ms, easing: "cubic-bezier(.55,0,1,.6)", fill: "forwards" });
    dot.animate({ scale: [0.3, size, size * 0.5], offset: [0, 0.25, 1] }, { duration: ms, easing: "ease-out", fill: "forwards" });
    dot.animate({ opacity: [1, 1, 0], offset: [0, 0.6, 1] }, { duration: ms, fill: "forwards" }).onfinish = () => dot.remove();
  }
}

function shareText(): string {
  const sc = G.score(state);
  return G.shareText(state.cal, state.day, sc.total, sc.parts.map((p) => p.ok), state.streak, "\n", G.kitchenSquares(state));
}

// ---------- night and morning ----------

// One line of the morning report. With "art" it gets a small icon in its colour instead of the dot.
// amount = money that came in, shown on its own at the right of the line (not squeezed into the sentence).
function line(kind: string, title: string, text: string, dot?: string, art?: string, amount?: number) {
  return `<div class="m-line ${kind}${art ? " has-ico" : ""}"${dot ? ` style="--dot:${dot}"` : ""}>${art ? icon(art) : "<i></i>"}<div><b>${title}</b><span>${text}</span></div>${amount ? `<em class="m-amount">+${dong(amount)}</em>` : ""}</div>`;
}
// A card for news that matters: a picture in the colour of the event, its name, what it touches and one big figure.
// Green for good news, red for bad, sand for the rest. more = a longer story, shown when the card is tapped.
// when = "Last night", "Today"...; left out where the screen already says it (the order is for tomorrow).
function newsCard(o: { tone: string; color: string; art: string; when: string; title: string; sub?: string; big?: string; more?: string }) {
  return `<button class="ev-card ${o.tone}" style="--c:${o.color}"${o.more ? "" : " disabled"}>
    <span class="ev-pic art-${o.art}">${icon(o.art)}</span>
    <span class="ev-text">${o.when ? `<small>${o.when}</small>` : ""}<b>${o.title}</b>${o.sub ? `<span>${o.sub}</span>` : ""}</span>
    ${o.big ? `<em class="ev-big">${o.big}</em>` : ""}
    ${o.more ? `<span class="ev-more">${o.more}</span>` : ""}
  </button>`;
}
const signedDays = (n: number) => `${n > 0 ? "+" : "−"}${plural(Math.abs(n), "day")}`;
// The event of a day as a card. when = "Today" or "Tomorrow"; the sentence is reworded for a day that is not today.
function eventCard(id: G.EventId, when: string, today = true) {
  // The line under the name says it all; only an event with a story (the tanker in the strait) opens for more.
  const ev = CONFIG.events[id] as { name: string; text: string; color: string; tone: string; short?: string; big?: string; days?: number; story?: boolean };
  const more = today ? ev.text : ev.text.replace(/today|tonight/g, (m) => (m === "today" ? "that day" : "that night"));
  return newsCard({ tone: ev.tone, color: ev.color, art: EVENT_ART[id], when, title: t(ev.name), sub: ev.short ? t(ev.short) : undefined, big: ev.big ?? (ev.days ? signedDays(ev.days) : undefined), more: ev.story ? t(more) : undefined });
}
document.addEventListener("click", (e) => {
  const card = (e.target as HTMLElement).closest?.(".ev-card");
  if (!card || !card.querySelector(".ev-more")) return;
  card.classList.toggle("open");
  sfx.tap();
});
const EVENT_ART: Record<string, string> = { calm: "calm", heat: "sun", rain: "rain", power: "bolt", guests: "guests", sale: "tag", strait: "ship" };
const SURPRISE_ART: Record<string, string> = { ants: "ants", blackout: "bolt", leak: "leak", gift: "gift", auntie: "cash", pocket: "cash", lottery: "cash", refund: "cash" };

function showMorning(report: G.Report | null) {
  const body: string[] = [];
  const news: string[] = []; // the cards on top: today's event, what last night's event did, a night surprise
  const ok = $("#morning-ok");
  $("#morning").classList.toggle("dry", !!report?.waterOut);
  $("#morning-rescue").classList.toggle("hidden", !G.canRescue(state));
  if (!report) {
    $("#morning-kicker").textContent = t`Day ${1}`;
    $("#morning-title").textContent = t("Your first delivery is here.");
    body.push(line("in", t("Unpack the box"), t("Drag everything into the fridge and onto the shelf."), undefined, "basket"));
    body.push(line("warn", t("The barrel is almost empty"), t("Order water today, it arrives tomorrow morning."), undefined, "water"));
    ok.textContent = t("Unpack");
  } else {
    $("#morning-kicker").textContent = t`Day ${state.day}`;
    if (report.waterOut) {
      $("#morning-title").textContent = t("The barrel ran dry.");
      body.push(line("bad key", t("Out of water"), report.streakBefore > 0 ? t`Your ${report.streakBefore} day streak is back to 0.` : t("Your streak stays at 0."), undefined, "leak"));
    }
    // Too long without water or food: said right at the top, in red.
    for (const d of dangerLines()) body.push(line("bad danger key", d.title, d.text, undefined, "alert"));
    if (!report.waterOut) {
      $("#morning-title").textContent = t`${plural(state.streak, "day")} with water.`;
    }
    // First what yesterday's event did in the night, in plain words.
    if (report.eventText) {
      const was = CONFIG.events[report.nightEvent];
      news.push(newsCard({ tone: "bad", color: was.color, art: EVENT_ART[report.nightEvent], when: t("Last night"), title: t(was.name), sub: report.eventText }));
    }
    // Then a surprise: nobody told you about it yesterday.
    if (report.surprise) {
      const k = CONFIG.surprises.kinds[report.surprise.id];
      // Good luck is green, bad luck is red, whatever it was.
      const good = "money" in k || report.surprise.id === "gift";
      news.push(newsCard({ tone: good ? "good" : "bad", color: k.color, art: SURPRISE_ART[report.surprise.id], when: t("Last night"), title: t(k.name), sub: report.surprise.text, big: "money" in k ? `+${short(k.money)}` : k.days ? signedDays(-k.days) : undefined }));
    }
    // A long water streak brought a keepsake for the living room.
    // A tap on it opens the living room with the new thing lit up.
    if (report.keepsake)
      body.push(
        line("surprise new", `${t(report.keepsake)}<em class="new-tag">${t("New")}</em>`, t("A gift for your water streak. Tap to see it in the living room."), "var(--good)", "gift").replace(
          '<div class="m-line',
          `<div role="button" tabindex="0" data-see-keep="${report.keepsakeId ?? ""}" class="m-line`,
        ),
      );
    // Achievements earned overnight. A tap opens them in the album.
    for (const q of featQueue)
      body.push(
        line("surprise new", `${t(q.a.name)}<em class="new-tag">${t("New")}</em>`, [t("Achievement"), tierName(q.a, q.tier), featText(q.a, q.tier)].filter(Boolean).join(" · "), "var(--good)", "trophy").replace(
          '<div class="m-line',
          '<div role="button" tabindex="0" data-see-feats class="m-line',
        ),
      );
    featQueue = [];
    // The old man left something under his bowl.
    // Money that came in overnight: one line each when it is one thing, a single sum when it is several.
    const cash: { title: string; html: string; amount: number }[] = [];
    if (report.visitorGift) cash.push({ title: t("Under his bowl"), amount: report.visitorGift, html: line("surprise", t("Under his bowl"), t("The old man left what he could. Everyone is glad you asked him in."), "var(--good)", "cash", report.visitorGift) });
    // The cats left for the neighbours, or came home.
    if (report.catsLeft) body.push(line("bad", t("The cats went to the neighbours"), t("Three mornings without food. They come home when there is cat food again."), undefined, "paw"));
    if (report.catsBack) body.push(line("surprise", t("The cats came home"), t("Banh Mi and Poki smelled the cat food."), "var(--good)", "paw"));
    // The cats: a new moment is good news.
    if (catNote > 0) body.push(line("surprise", t("New cat moment"), `${catNote}/${CAT_SCENES}`, "var(--good)", "paw"));
    catNote = 0;
    // The family: fully happy pays; otherwise who is happier or sadder than yesterday.
    const jb = report.joyBefore;
    const ja = G.joyOf(state);
    const upM = G.MEMBERS.filter((m) => ja[m] > jb[m]);
    const downM = G.MEMBERS.filter((m) => ja[m] < jb[m]);
    const up = upM.map((m) => memberName(m));
    const down = downM.map((m) => memberName(m));
    // Who is happier or sadder, as their faces with an arrow; the sentence stays for screen readers.
    const said = [down.length ? t`Less happy: ${listOf(down)}.` : "", up.length ? t`Happier: ${listOf(up)}.` : ""].join(" ").trim();
    const faces = `<span class="m-faces" role="img" aria-label="${said}">${[...downM.map((m) => [m, "down"]), ...upM.map((m) => [m, "up"])]
      .map(([m, dir]) => `<span class="m-face ${dir}">${joyFace(m as G.Member, ja[m as G.Member], 20)}<i>${dir === "up" ? "↑" : "↓"}</i></span>`)
      .join("")}</span>`;
    if (report.joyBonus) cash.push({ title: t("A happy family"), amount: report.joyBonus, html: line("surprise", t("A happy family"), t("Everyone is fully happy."), "var(--good)", "heart", report.joyBonus) });
    // Anyone happier or sadder: a quiet line like the others, the faces right after the title.
    else if (down.length || up.length) body.push(line("mute faces", t("Family happiness"), faces, undefined, "heart"));
    // You voted with the majority: a small reward, green like all good news.
    if (report.voteBonus) cash.push({ title: t("Your vote won"), amount: report.voteBonus, html: line("surprise", t("Your vote won"), t("The alley ordered what you voted for."), "var(--good)", "cash", report.voteBonus) });
    if (report.exact) {
      const title = report.exact > 1 ? t`An exact order · ${report.exact} in a row` : t("An exact order");
      cash.push({ title: t("An exact order"), amount: report.exactBonus, html: line("surprise", title, t("Everyone got what they craved. Nothing ran out, nothing wasted, nothing extra."), "var(--good)", "confetti", report.exactBonus) });
    }
    if (cash.length === 1) body.push(cash[0].html);
    else if (cash.length) body.push(line("surprise", t("Money this morning"), `${listOf(cash.map((c) => c.title))}.`, "var(--good)", "cash", cash.reduce((sum, c) => sum + c.amount, 0)));
    // What the night took, in words. The same things then leave the kitchen when this sheet closes.
    if (report.birthday) body.push(line("surprise", t("A birthday to remember"), t`${CONFIG.family[report.birthday]}: the relatives sent an envelope.`, "var(--good)", "gift", report.birthdayGift));
    // Solo: a birthday is coming. Said a week ahead, then three days and one day before, and on the day itself.
    const bd = G.birthdayIn(state);
    if (bd && bd.days === 0) body.push(line("surprise", t`Birthday today: ${CONFIG.family[bd.who]}`, t("Hold the family feast tonight. It is in Upgrades."), "var(--gas)", "gift"));
    else if (bd && [CONFIG.birthday.notice, 3, 1].includes(bd.days)) body.push(line("", t`Birthday in ${plural(bd.days, "day")}: ${CONFIG.family[bd.who]}`, t`Save up for a family feast: ${dong(CONFIG.feast.price)}.`, undefined, "gift"));
    if (report.feast) body.push(line("surprise", t("Last night's feast"), t("The meal was bought in: nothing from the kitchen was used."), "var(--good)", "confetti"));
    else if (report.dinner.length) {
      // More than five things would be a long sentence: name the first four and count the rest.
      const all = report.dinner.map((n) => low(t(n.charAt(0).toUpperCase() + n.slice(1))));
      const d = all.length > 5 ? [...all.slice(0, 4), t`${all.length - 4} more`] : all;
      const list = listOf(d);
      body.push(line("mute", t("Used yesterday"), `${list[0].toUpperCase()}${list.slice(1)}.${report.noGas ? ` ${t("No gas, so nothing was cooked.")}` : ""}`, undefined, "dinner"));
    }
    news.push(eventCard(G.eventOf(state), t("Today"))); // last: what happened in the night comes first, then today
    body.push(
      report.delivered.length
        ? line("in", t("Delivered"), report.delivered.map((d) => (d.count > 1 ? `${d.count} × ${t(d.name)}` : t(d.name))).join(", "), undefined, "truck")
        : line("mute", t("No delivery"), "", undefined, "truck"),
    );
    if (report.delayed.length) body.push(line("warn", t("Held up by the rain"), t`Coming tomorrow: ${report.delayed.map((n) => t(n)).join(", ")}.`, undefined, "rain"));
    const off = report.wentOff ?? [];
    if (report.spoiled > off.length) body.push(line("bad", t("Spoiled"), t`Produce that went bad: ${plural(report.spoiled - off.length, "piece")}.`, undefined, "trash"));
    // Opened things: what went off on the shelf, and what was opened last night and has today to reach the fridge.
    if (off.length) body.push(line("bad", t("Went off on the shelf"), `${off.map((n) => t(n)).join(", ")}. ${t("Once opened, it belongs in the fridge.")}`, undefined, "trash"));
    const warm = state.items.filter((i) => (report.openedIds ?? []).includes(i.id) && G.goingOff(i)).map((i) => t(i.name));
    if (warm.length) body.push(line("warn", t("Opened last night"), t`${warm.join(", ")}: move to the fridge today, or it goes off tonight.`, undefined, "alert"));
    const lost = report.lost.map((n) => t(n));
    if (lost.length) body.push(line("bad", t("Left in the box"), lost.join(", "), undefined, "trash"));
    // Whatever was just named as left in the box is not named again here.
    const out = report.out.filter((id) => id !== "water").map((id) => t(G.nameOf(id))).filter((n) => !lost.includes(n));
    if (out.length) body.push(line("warn", t("You are out of"), out.join(", "), undefined, "alert"));
    body.push(
      report.alleyBadge
        ? line("in", t("The alley held for a week"), t("Everyone who chipped in gets a badge."), undefined, "handshake")
        : line("mute", t`The alley ordered ${low(alleyName(report.alleyWinner))}`, "", undefined, "handshake"),
    );
    ok.textContent = state.items.some((i) => i.where === "box") ? t("Unpack") : t("Start the day");
  }
  // Three levels, so that not everything shouts: alerts in a filled box on top, then the news of the night and of today
  // as small boxes side by side, then what needs a look, the good news, and last the routine lines, small and grey.
  const has = (l: string, k: string) => new RegExp(`class="m-line [^"]*\\b${k}\\b`).test(l);
  const key = report ? body.filter((l) => has(l, "key")) : [];
  const quiet = report ? body.filter((l) => !has(l, "key") && !has(l, "faces") && (has(l, "mute") || has(l, "in"))) : []; // the faces stay in sight: a small reward
  const rest = body.filter((l) => !key.includes(l) && !quiet.includes(l));
  const rank = (l: string) => (has(l, "bad") ? 0 : has(l, "warn") ? 1 : 2);
  if (report) rest.sort((a, b) => rank(a) - rank(b));
  $("#morning-body").innerHTML =
    key.join("") + (news.length ? `<div class="ev-stack">${news.join("")}</div>` : "") + rest.join("") + (quiet.length ? `<details class="m-quiet"><summary>${t("Details")}</summary>${quiet.join("")}</details>` : "");
  open("morning");

  ok.onclick = () => {
    close("morning");
    sfx.tap();
    settleMorning?.();
    settleMorning = null;
    // The secret mode has just opened: say what it is first, the old man at the door can knock after that.
    if (lookNews) {
      lookNews = false;
      window.setTimeout(() => showPixelNews(maybeDoor), 450);
    } else if (G.canGoHard(state) && !state.hardOffered) {
      // Day 51 of a solo game: hardcore is offered once. Said no, it waits in Settings.
      state.hardOffered = true;
      save();
      window.setTimeout(() => askHard(maybeDoor), 450);
    } else maybeDoor();
    // The gauges were showing the level before delivery; now they fill up.
    renderTank("water", state.water);
    renderTank("gas", state.gas);
    if (report && state.water > report.waterBefore) sfx.bubbles();
  };

  $("#morning-rescue").onclick = () => {
    G.rescue(state);
    if (realAlley()) void syncAlley("rescue");
    save();
    sfx.bubbles();
    renderTank("water", state.water);
    renderChrome();
    $("#morning").classList.remove("dry");
    $("#morning-title").textContent = t("The alley shared its water.");
    $("#morning-rescue").classList.add("hidden");
    $("#morning-body").firstElementChild?.remove();
    renderFamily();
    $("#morning-body").insertAdjacentHTML("afterbegin", line("in", t("Streak saved"), t`You can borrow again in ${plural(CONFIG.alley.rescueEveryDays, "day")}.`, "var(--water)", "water"));
  };
}

// A small note that rises from an item and fades: "−1 day".
function floatNote(el: HTMLElement, text: string) {
  const note = document.createElement("span");
  note.className = "float-note";
  note.textContent = text;
  el.appendChild(note);
  riseAndFade(note, "0", 4, -24, 1700, 250).onfinish = () => note.remove();
}

// Runs when the morning sheet is closed: the kitchen then shows what the night took.
let settleMorning: (() => void) | null = null;

// How long the sunset, moon and sunrise take. Matches --night-ms in style.css.
const NIGHT_MS = REDUCED ? 900 : 1500;

// What the cats did tonight, told in the morning: a new moment (its number), Banh Mi stayed away (-1) or nothing (0).
let catNote = 0;
// The day ends at the table: when the player finishes the day, the family sits down to dinner, then the card.
// The next morning goes straight into the night, without showing the same dinner again.
function goNextDay() {
  if (busy) return;
  busy = true;
  if (state.dinnerDay === state.day) {
    catNote = state.catNew ?? 0;
    startNight();
    return;
  }
  evening(startNight);
}
function evening(then: () => void) {
  // First the evening: the family the kitchen is kept for sits down to dinner.
  const home = state.items.filter((i) => i.where !== "box");
  const spItem = home.find((i) => i.kind === "special");
  const special = spItem?.name ?? null;
  // What the family remembers: did it come this morning, and when did they last have it?
  const newSpecial = !!spItem && spItem.got === state.day;
  const hadDay = special ? state.had?.[special] : undefined;
  const hadAgo = hadDay === undefined ? undefined : state.day - hadDay;
  // The table shows what is really in the kitchen: tonight's produce, eggs, meat or tofu, rice or noodles.
  // Produce goes first (the piece that would spoil soonest); then eggs, pork or tofu, a different one each evening.
  const veg = home.filter((i) => i.kind === "veg").sort((a, b) => a.left - b.left).map((i) => i.name);
  const mains = [...new Set(home.filter((i) => i.kind === "eggs" || i.kind === "meat" || i.kind === "tofu").map((i) => i.name))];
  const main = mains.length ? mains[state.day % mains.length] : null;
  const food = {
    dishes: [veg[0] ?? main, veg[0] ? (main ?? veg.find((n) => n !== veg[0]) ?? null) : null],
    bowls: home.some((i) => i.kind === "rice") ? ("rice" as const) : home.some((i) => i.kind === "noodles") ? ("noodles" as const) : null,
  };
  // Each set-up of the cats the family sees is a cat moment.
  catNote = 0;
  const scene = catScene(state.day);
  if (!state.catsAway && !state.moments?.includes(scene)) {
    state.moments = [...(state.moments ?? []), scene];
    catNote = state.moments.length;
  }
  state.dinnerDay = state.day;
  state.catNew = catNote;
  save();
  const feast = state.feastDay === state.day;
  // What is missing today shows on the faces at the table (water and gas have their own looks, cat food upsets the cats).
  const gone = state.today.out;
  const out = gone.filter((id) => id !== "water" && id !== "gas" && id !== "kibble" && id !== "catfood").map((id) => G.nameOf(id));
  const hungry = gone.includes("kibble") || gone.includes("catfood");
  const perfect = G.score(state).total === 100;
  const cravings = G.PEOPLE.map((m) => ({ who: m, name: G.cravingName(G.wantToday(state, m)), got: G.hasCraving(state, m) }));
  // The stove is heard while it is seen (1.3 s), then fades under the table. No gas, no cooking sound.
  const quiet = state.gas > 0 && !REDUCED ? cooking(cooksInWok(state.day) ? "fry" : "boil", 2.2) : () => {};
  const bdNow = G.birthdayIn(state);
  void playDinner($("#dinner"), { day: state.day, cooked: state.gas > 0, water: state.water > 0, special, reduced: REDUCED, food, feast, out, again: !!state.today.again, hungry, perfect, newSpecial, hadAgo, cravings, guest: G.eventOf(state) === "guests", visitor: state.today.visitor === "in", catsAway: !!state.catsAway, decor: roomLook(), birthday: feast && bdNow?.days === 0 ? { who: bdNow.who, name: CONFIG.family[bdNow.who] } : undefined }).then(() => {
    quiet();
    then();
  });
}
function startNight() {
  $("#night").classList.add("after-dinner");
  sfx.night();
  open("night");
  window.setTimeout(async () => {
    const before = state.items.filter((i) => i.where !== "box").map((i) => ({ ...i }));
    const catsWereAway = !!state.catsAway;
    const report = G.nextDay(state, state.solo ? undefined : todayCal());
    if (catsWereAway && !state.catsAway) noteFeats(["catsback"]);
    // On Reddit the real alley replaces what the game guessed for the night.
    if (realAlley()) {
      const res = await store.alley();
      applyAlley(res);
      if (res?.cal === state.cal) {
        if (res.lastWinner) report.alleyWinner = res.lastWinner;
        G.payVoteBonus(state, report);
        report.alleyBadge = res.weekHeldOn === res.cal;
      }
    }
    // Hardcore: this morning is kept, so a rewind can come back to it.
    if (state.hard && !report.gone) state.back = G.morningOf(state);
    // The Smoking skeleton is the player's for good: the daily kitchen gets it too (a solo kitchen ends one day).
    if (report.skull && state !== daily) {
      daily.skull = Math.max(daily.skull ?? 0, report.skull);
      if (!G.ownsDecor(daily, "picture2", "skull")) daily.decorOwned = [...(daily.decorOwned ?? []), "picture2.skull"];
    }
    save();
    combo = 0;
    if (report.gone && G.canRewind(state)) return rewindHard();
    if (report.gone) {
      close("night");
      busy = false;
      sfx.sadTrombone();
      sfx.spooky(4.3);
      await playFarewell($("#dinner"), { day: state.day, reduced: REDUCED, decor: roomLook() });
      return showFarewell();
    }
    renderItems();
    // Under the morning sheet the kitchen still looks like last night: old levels, finished things still there.
    const waiting: { el: HTMLElement; now: G.Item | null }[] = [];
    for (const old of before) {
      const now = state.items.find((i) => i.id === old.id) ?? null;
      let el = document.querySelector<HTMLElement>(`.item[data-id="${old.id}"]`);
      if (!el) {
        el = buildItem(old);
        el.classList.add("gone");
        if (report.spoiledIds.includes(old.id)) el.classList.add("spoiled");
        mount(el, old);
      }
      setLevel(el, old);
      waiting.push({ el, now });
    }
    const hit = report.surprise?.hitIds ?? [];
    settleMorning = () => {
      let n = 0;
      for (const { el, now } of waiting) {
        if (now) {
          setLevel(el, now); // the level sinks to today's
          if (report.extra[now.id]) floatNote(el, `−${plural(report.extra[now.id], "day")}`);
          if (hit.includes(now.id)) shakeNo(el, 120);
          continue;
        }
        el.style.setProperty("--lvl", "100%");
        const out = el.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.86)" }], {
          duration: 520,
          delay: 500 + n++ * 140,
          easing: "ease-in",
          fill: "forwards",
        });
        out.onfinish = () => el.remove();
      }
    };
    renderTank("water", report.waterBefore, state.water > report.waterBefore);
    renderTank("gas", report.gasBefore, state.gas > report.gasBefore);
    renderChrome();
    close("night");
    showMorning(report);
    if (report.waterOut) sfx.dry();
    else sfx.morning();
    busy = false;
  }, NIGHT_MS);
}

// ---------- title screen and menus ----------

function renderTitle() {
  const saved = load();
  const cont = $("#continue");
  cont.classList.toggle("hidden", !saved);
  // The button names the day you will play: the kitchen that opens (daily or solo), and a daily kitchen
  // saved on an earlier day moves on one night first.
  if (saved) {
    const k = saved.mode === "solo" && saved.solo ? saved.solo : saved.daily;
    cont.textContent = t`Continue · Day ${k.day + (!k.solo && k.cal < todayCal() ? 1 : 0)}`;
  }
  const fresh = $("#new");
  delete fresh.dataset.armed;
  fresh.textContent = saved ? t("New game") : t("Play");
  fresh.classList.toggle("outline", !!saved);
  // What today brings, the same for every player: the event and the special at the market.
  const cal = todayCal();
  const ev = CONFIG.events[G.eventFor(cal)];
  const sp = G.specialFor(cal);
  $("#title-today").innerHTML = `<div class="tt-day">${t("Today in the alley")}</div>
    <div class="tt-line"><span style="--d:${ev.color}">${icon(EVENT_ART[G.eventFor(cal)] ?? "calm")}${t(ev.name)}</span><span style="--d:${sp.color}">${icon(sp.art)}${t`${t(sp.name)} at the market`}</span></div>`;
  // The best game in each kitchen, once there is one.
  $("#title-best").innerHTML = (["daily", "solo"] as const)
    .filter((k) => scores[k].points > 0)
    .map((k) => `<div><span>${k === "daily" ? t("Best daily game") : t("Best solo game")}</span><b>${bestLine(k)}</b></div>`)
    .join("");
}

// ---------- the old man at the door ----------
// On some days (the same for everyone) he knocks once the morning report is closed. Asked once per day.
// The secret mode is revealed: the living room in the usual look turns into pixel art in a few steps.
let afterPixelNews: (() => void) | null = null;
function showPixelNews(then: () => void) {
  afterPixelNews = then;
  const look = document.documentElement.dataset.look;
  const plain = roomPreview(state.day, roomLook(), true);
  document.documentElement.dataset.look = "pixel"; // draw the same room once in pixels
  const px = roomPreview(state.day, roomLook(), true);
  document.documentElement.dataset.look = look;
  $("#pixel-reveal").innerHTML = `<div class="pr-plain">${plain}</div><div class="pr-px">${px}</div>`;
  sfx.row();
  navigator.vibrate?.(8);
  open("pixel-news");
}
function closePixelNews(on: boolean) {
  close("pixel-news");
  if (on) {
    try {
      localStorage.setItem("hem-look", "pixel");
    } catch {
      /* ignore */
    }
    applyLook();
    layout(); // the pixel letters are a different size
    renderAll();
  }
  sfx.tap();
  afterPixelNews?.();
  afterPixelNews = null;
}
$("#pixel-on").addEventListener("click", () => closePixelNews(true));
$("#pixel-later").addEventListener("click", () => {
  closePixelNews(false);
  toast(t("Pixel art is waiting in Settings."), 3200);
});

function maybeDoor() {
  if (!G.visitorFor(state) || state.today.visitor || doneToday() || state.gone) return;
  const food = state.items.some((i) => i.kind === "rice" || i.kind === "noodles");
  $("#door-text").textContent = food
    ? t("An old man from the end of the alley asks if he could eat with you tonight. He would have one more bowl of rice.")
    : t("An old man from the end of the alley asks if he could eat with you tonight. There is not much at home, but he does not mind.");
  window.setTimeout(() => {
    if (!$("#kitchen").classList.contains("is-active") || $("#morning").classList.contains("is-active")) return;
    sfx.tap();
    open("door");
  }, 450);
}
function answerDoor(v: "in" | "no") {
  state.today.visitor = v;
  if (v === "in") noteFeats(["guest"]);
  save();
  close("door");
  if (v === "in") {
    sfx.confirm();
    toast(t("He will join you for dinner."));
  } else sfx.tap();
  // On Reddit everyone gets the same knock: say how the alley answered him so far (you included).
  if (!realAlley()) return;
  void store.door(v).then((res) => {
    if (!res || res.answered < 2) return;
    window.setTimeout(() => toast(t`${res.invited} of ${res.answered} people in the alley let him in today.`, 3600), v === "in" ? 1800 : 0);
  });
}
$("#door-in").addEventListener("click", () => answerDoor("in"));
$("#door-no").addEventListener("click", () => answerDoor("no"));

// ---------- hardcore (solo only, from day 51) ----------
// In Settings > General: a solo game past day 50 can start it; once on, it says how the rewind stands.
function renderHardSetting() {
  const show = !!state.solo && !state.gone && (!!state.hard || state.day >= CONFIG.hardcore.fromDay);
  $("#hard-group").hidden = !show;
  $("#hard-start").hidden = !!state.hard;
  $("#hard-note").textContent = !state.hard
    ? t("Much harder, for good: a heat wave, and the first morning without water ends the game.")
    : G.canRewind(state)
      ? t`On since day ${state.hard.since}. Your rewind is ready.`
      : t`On since day ${state.hard.since}. Your rewind comes back on day ${state.hard.ready}.`;
}
$("#hard-start").addEventListener("click", () => {
  sfx.tap();
  close("settings");
  window.setTimeout(() => askHard(), 300);
});
let afterHard: (() => void) | undefined;
function hardStep(step: "ask" | "sure" | "story" | "again") {
  for (const el of document.querySelectorAll<HTMLElement>("#hard .hard-step")) el.classList.toggle("on", el.dataset.step === step);
}
function askHard(then?: () => void) {
  afterHard = then;
  // Bronze on the left, gold in the middle, silver on the right.
  $("#hard-prize").innerHTML = [1, 3, 2]
    .map((tier) => `<figure class="tier-${tier}">${skullPainting(tier)}<figcaption>${plural(tier * CONFIG.hardcore.skullEvery, "day")}</figcaption></figure>`)
    .join("");
  hardStep("ask");
  open("hard");
}
function leaveHard() {
  close("hard");
  const then = afterHard;
  afterHard = undefined;
  then?.();
}
$("#hard-yes").addEventListener("click", () => {
  sfx.tap();
  hardStep("sure");
});
$("#hard-back").addEventListener("click", () => {
  sfx.tap();
  hardStep("ask");
});
$("#hard-later").addEventListener("click", () => {
  sfx.tap();
  leaveHard();
});
$("#hard-sure").addEventListener("click", () => {
  G.goHard(state);
  save();
  renderAll();
  sfx.confirm();
  hardStep("story");
});
$("#hard-go").addEventListener("click", () => {
  sfx.tap();
  leaveHard();
});
$("#hard-again-go").addEventListener("click", () => {
  sfx.tap();
  leaveHard();
});

// The family could not go on, in hardcore with the rewind there: the farewell winds back, and the kitchen is back
// at the morning of the day that went wrong.
async function rewindHard() {
  close("night");
  busy = false;
  sfx.sadTrombone();
  await playFarewell($("#dinner"), { day: state.day, reduced: REDUCED, decor: roomLook(), rewind: true, onRewind: () => sfx.rewind() });
  const back = G.rewind(state);
  if (!back) return showFarewell();
  G.restore(back);
  solo = back;
  state = back;
  save();
  combo = 0;
  renderAll();
  show("kitchen");
  $("#hard-again-text").textContent = t`Back to the morning of day ${state.day}. That was your rewind: the next one comes back on day ${state.hard!.ready}.`;
  hardStep("again");
  open("hard");
}

// ---------- the end of a kitchen ----------
function showFarewell() {
  const record = Math.max(state.best, state.streak);
  $("#farewell-title").textContent = state.gone === "food" ? t("The family went too long without food.") : t("The family went too long without water.");
  $("#farewell-text").textContent = t`They kept this kitchen going for ${plural(Math.max(1, state.day - 1), "day")}. Banh Mi and Poki went to live with the neighbours.`;
  $("#farewell-record").innerHTML = record > 0 ? t`Record ${`<b>${plural(record, "day")}</b>`} in a row` : "";
  sfx.dry();
  open("farewell");
}
$("#farewell-new").addEventListener("click", () => {
  close("farewell");
  if (state.solo) {
    // The solo kitchen ends; the daily one goes on as it was.
    solo = null;
    state = daily;
    save();
    combo = 0;
    renderAll();
    sfx.confirm();
    toast(t("Back in today's game"));
    if (state.gone) return showFarewell();
    checkNewDay();
    return;
  }
  startNew();
});

function startNew() {
  const old = daily;
  daily = G.newGame(todayCal());
  G.carryOver(old, daily); // the record, the living room and the album survive starting over
  solo = null;
  state = daily;
  save();
  combo = 0;
  renderAll();
  show("kitchen");
  sfx.confirm();
  showMorning(null);
  void syncAlley();
}

$("#new").addEventListener("click", (e) => {
  const btn = e.currentTarget as HTMLElement;
  const saved = load();
  if (saved && !confirmTap(btn, t`Erase day ${saved.daily.day}?`)) return;
  startNew();
});

$("#continue").addEventListener("click", () => {
  const saved = load();
  if (!saved) return;
  enter(saved);
  sfx.confirm();
});

$("#how").addEventListener("click", () => {
  sfx.tap();
  open("howto");
});

// ---------- Hẻm and me: the tip jar and who made it ----------
// The last line of the menu opens the card on the "Tip" tab, the credit on the title screen on "About me".
// Tips are Reddit Gold (products.json), the only way Reddit allows; the thank-you is a flair, the game stays the same.
// Terms, Privacy and Credits sit at the foot of the menu, not on the card, so the card ends with Close alone.

const WORK_URL = "https://www.cleedek.com";
const TERMS_URL = "https://www.cleedek.com/hem/terms";
const PRIVACY_URL = "https://www.cleedek.com/hem/privacy";
const HEART = '<i class="heart" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.5 12.572l-7.5 7.428l-7.5-7.428a5 5 0 1 1 7.5-6.566a5 5 0 1 1 7.5 6.572"/></svg></i>';
// The official Reddit Gold icon: Reddit asks for it, and only it, next to anything paid in Gold.
const GOLD =
  '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="m17.08 4.953-4.073-2.958a5.118 5.118 0 0 0-6.018 0L2.917 4.953a5.12 5.12 0 0 0-1.86 5.723l1.555 4.786A5.12 5.12 0 0 0 7.482 19h5.032a5.12 5.12 0 0 0 4.87-3.537l1.554-4.786a5.117 5.117 0 0 0-1.859-5.723ZM14.31 9.765l-1.277 3.928a1.022 1.022 0 0 1-.972.706h-4.13c-.443 0-.835-.285-.972-.706L5.683 9.765a1.023 1.023 0 0 1 .371-1.143l3.342-2.427c.358-.26.843-.26 1.201 0l3.342 2.427c.358.26.51.722.372 1.143Z"/></svg>';
let supporter = false;

$("#credit").innerHTML = t`Made with ${HEART} by ${"<b>Cleedek</b>"} in Vietnam`;
$("#credit").setAttribute("aria-label", t`Made with ${"♥"} by ${"Cleedek"} in Vietnam`);
$("#pause-support").insertAdjacentHTML("afterbegin", HEART);

// On Reddit, Reddit itself asks before it leaves for another site. In a plain browser, a new tab.
function goTo(url: string) {
  if (store.isOnline()) navigateTo(url);
  else window.open(url, "_blank", "noopener");
}

// The first word on one line and the rest on the next, so every tip name takes two lines in every language.
const twoLines = (name: string) => {
  const at = name.indexOf(" ");
  return at < 0 ? name : `${name.slice(0, at)}<br>${name.slice(at + 1)}`;
};

function renderSupport() {
  const names = [t("Small tip"), t("Caramel latte"), t("Big tip")];
  $("#support-title").textContent = supporter ? t("Thank you for the tip.") : t("A little kitchen from Saigon.");
  $("#support-text").textContent = supporter
    ? t("You are a Hẻm supporter. Another tip is always welcome, and the game stays the same either way.")
    : t("If it makes your day a little nicer, a small tip keeps the stove on.");
  $("#tips").innerHTML = TIPS.map((tip, i) => `<button class="tip" data-sku="${tip.sku}" aria-label="${names[i]}, ${tip.gold} Gold"><b class="gold">${GOLD}${tip.gold}</b><span>${twoLines(names[i])}</span></button>`).join("");
  // Two short lines: that a tip changes nothing, then the thank-you.
  $("#support-note").replaceChildren(
    Object.assign(document.createElement("span"), { textContent: t("No perks, no unlocks, just a thank-you.") }),
    Object.assign(document.createElement("span"), { textContent: t`The ${SUPPORTER_FLAIR} flair shows up next to your name.` }),
  );
}

type SupportPane = "tip" | "me";
function showPane(pane: SupportPane) {
  for (const tab of document.querySelectorAll<HTMLElement>(".support-tabs [data-pane]")) {
    const on = tab.dataset.pane === pane;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
  }
  for (const el of document.querySelectorAll<HTMLElement>(".support-pane")) {
    const on = el.id === `support-pane-${pane}`;
    el.classList.toggle("is-shown", on);
    el.inert = !on;
  }
}

function openSupport(pane: SupportPane) {
  sfx.tap();
  close("pause");
  ($("#support-fact") as HTMLDetailsElement).open = false; // folded again every time the card opens
  renderSupport();
  showPane(pane);
  open("support");
}
$("#support-fact summary").insertAdjacentHTML("afterbegin", HEART);
$("#support-fact").addEventListener("toggle", () => sfx.tap());
$("#credit").addEventListener("click", () => openSupport("me"));
$("#pause-support").addEventListener("click", () => openSupport("tip"));
$(".support-tabs").addEventListener("click", (e) => {
  const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-pane]");
  if (!tab || tab.getAttribute("aria-selected") === "true") return;
  sfx.tap();
  showPane(tab.dataset.pane as SupportPane);
});
$("#support-work").addEventListener("click", () => {
  sfx.tap();
  goTo(WORK_URL);
});
$("#menu-terms").addEventListener("click", () => goTo(TERMS_URL));
$("#menu-privacy").addEventListener("click", () => goTo(PRIVACY_URL));

$("#tips").addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-sku]");
  if (!btn || btn.disabled) return;
  sfx.tap();
  if (!store.isOnline()) {
    toast(t("Tips work when the game is open on Reddit."));
    return;
  }
  const all = [...$("#tips").querySelectorAll<HTMLButtonElement>("[data-sku]")];
  for (const b of all) b.disabled = true;
  try {
    const result = await purchase(btn.dataset.sku!);
    if (result.status === OrderResultStatus.STATUS_SUCCESS) {
      supporter = true;
      renderSupport();
      sfx.confirm();
      toast(t("Thank you! The flair is on its way."), 3200);
      return;
    }
    if (result.status !== OrderResultStatus.STATUS_CANCELLED) toast(result.errorMessage || t("The tip did not go through. Nothing was charged."));
  } catch {
    toast(t("The tip did not go through. Nothing was charged."));
  }
  for (const b of all) b.disabled = false;
});
// The recordings in the Vietnam ambiance, with their authors and licences, as the licences ask (see sounds/CREDITS.md).
// Names and licences stay as they are in every language.
const SOUND_CREDITS: [what: string, who: string, licence: string, url: string][] = [
  ["Hanoi traffic", "Nick Nguyen", "CC BY-SA 2.0", "https://commons.wikimedia.org/wiki/File:Hanoi_traffic.ogv"],
  ["Saigon traffic", "Karel Bilek", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Saigon_traffic-oVbn3HeLDA0.webm"],
  ["Bánh chưng, bánh giò", "Vietnam Sound Library", "CC BY", "https://www.youtube.com/watch?v=T_YFxHVxXXQ"],
  ["Bánh bao", "Ca Mai", "YouTube", "https://www.youtube.com/watch?v=yTN0b4UBtik"],
  ["Rooster", "alys", "public domain", "https://commons.wikimedia.org/wiki/File:Medium_rooster_crowing.ogg"],
];
$("#credits-list").innerHTML = SOUND_CREDITS.map(([what, who, licence], i) => `<li><button data-credit="${i}"><b>${what}</b><span>${who} · ${licence}</span></button></li>`).join("") + `<li class="credits-note">${t("The street recordings are mixed and looped, shared under CC BY-SA 4.0.")}</li>`;
$("#menu-credits").addEventListener("click", () => {
  sfx.tap();
  open("credits"); // on top of the menu, so Close goes back to it
});
$("#credits-list").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-credit]");
  if (b) goTo(SOUND_CREDITS[Number(b.dataset.credit)][3]);
});

$("#open-pause").addEventListener("click", () => {
  sfx.tap();
  renderChrome();
  open("pause");
});
$("#pause-settings").addEventListener("click", () => {
  sfx.tap();
  close("pause");
  openSettings();
});
// Settings open from the in-game menu or straight from the title screen; Done goes back to where they came from.
// Two tabs: General (language, look, hardcore) first, then Sound. They open on General, or on the tab used last.
type SettingsTab = "sound" | "general";
let settingsTab: SettingsTab = "general";
function showSettingsTab(tab: SettingsTab) {
  settingsTab = tab;
  for (const b of document.querySelectorAll<HTMLElement>("#settings-tabs [data-tab]")) {
    b.classList.toggle("on", b.dataset.tab === tab);
    b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  }
  for (const el of document.querySelectorAll<HTMLElement>("#settings .set-tab")) el.classList.toggle("on", el.dataset.tab === tab);
}
function openSettings(tab: SettingsTab = settingsTab) {
  renderChrome();
  renderHardSetting();
  showSettingsTab(tab);
  open("settings");
}
$("#settings-tabs").addEventListener("click", (e) => {
  const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]")?.dataset.tab as SettingsTab | undefined;
  if (!tab || tab === settingsTab) return;
  sfx.tap();
  showSettingsTab(tab);
});
$("#title-settings").addEventListener("click", () => {
  sfx.tap();
  openSettings();
});
// A new language reloads the page: the simplest way to redraw every text. Before that, the game is saved and,
// on Reddit, the page waits until the save has reached the server (a reload would cut a request still on its way).
// Afterwards the player is back where they were: in the same kitchen (daily or solo), with Settings open on General, where the language is.
$("#lang-list").addEventListener("click", (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>("[data-lang]")?.dataset.lang;
  if (!id || id === getLang() || $("#lang-list").dataset.busy) return;
  $("#lang-list").dataset.busy = "1";
  const inKitchen = $("#kitchen").classList.contains("is-active");
  if (inKitchen) save(); // on the title screen the kitchens in memory are not the saved ones: leave the save alone
  try {
    localStorage.setItem("hem-lang", id);
    sessionStorage.setItem("hem-reopen", inKitchen ? "kitchen" : "menu");
  } catch {
    /* private window */
  }
  void Promise.race([store.flush(), new Promise((r) => window.setTimeout(r, 4000))]).then(() => location.reload());
});
$("#settings-done").addEventListener("click", () => {
  sfx.tap();
  close("settings");
  if (!$("#menu").classList.contains("is-active")) open("pause");
});
$("#pause-how").addEventListener("click", () => {
  close("pause");
  open("howto");
});
for (const id of ["#pause-theme", "#title-theme"]) $(id).addEventListener("click", () => {
  setTheme(!isDark());
  try {
    localStorage.setItem("hem-theme", isDark() ? "dark" : "light");
  } catch {
    /* ignore */
  }
  renderChrome();
  sfx.tap();
});
// Sound: two quick switches in the corner of the menu (music, effects). Volumes and the music style live in Settings.
const keepVolumes = () => {
  try {
    localStorage.setItem("hem-music-vol", String(Math.round(musicVolume() * 100)));
    localStorage.setItem("hem-sfx-vol", String(Math.round(sfxVolume() * 100)));
    localStorage.setItem("hem-street-vol", String(Math.round(ambienceVolume() * 100)));
  } catch {
    /* ignore */
  }
  renderChrome();
};
let lastMusic = 0.6;
let lastSfx = 1;
for (const id of ["#pause-music", "#title-music"]) $(id).addEventListener("click", () => {
  if (isMusic()) lastMusic = musicVolume();
  setMusicVolume(isMusic() ? 0 : lastMusic || 0.6);
  keepVolumes();
});
// The street: the quick switch turns it off and back on at the loudness it had (the slider is in Settings).
let lastStreet = 0.6;
for (const id of ["#pause-street", "#title-street"]) $(id).addEventListener("click", () => {
  if (isAmbience()) lastStreet = ambienceVolume();
  setAmbienceVolume(isAmbience() ? 0 : lastStreet || 0.6);
  keepVolumes();
});
// Some days of the daily game a street vendor rolls past with a loudspeaker, some days not, in no fixed rhythm
// (two days in a row, then nothing for five...). It follows the shared calendar, so everyone hears the same vendor on the same day.
function vendorsOn(cal: number): Vendor[] {
  const roll = (n: number) => {
    let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return (x >>> 0) / 2 ** 32;
  };
  return roll(cal * 7 + 3) < 0.4 ? [VENDOR_IDS[Math.floor(roll(cal * 7 + 5) * VENDOR_IDS.length)]] : [];
}
for (const id of ["#pause-sound", "#title-sound"]) $(id).addEventListener("click", () => {
  if (!isMuted()) lastSfx = sfxVolume();
  setSfxVolume(isMuted() ? lastSfx || 1 : 0);
  keepVolumes();
  sfx.tap();
});
$("#vol-street").addEventListener("input", (e) => {
  setAmbienceVolume(Number((e.target as HTMLInputElement).value) / 100);
  keepVolumes();
});
$("#vol-music").addEventListener("input", (e) => {
  setMusicVolume(Number((e.target as HTMLInputElement).value) / 100);
  keepVolumes();
});
// The look of the game. A locked pixel art chip only shakes its head: the line under it says what opens it.
for (const b of document.querySelectorAll<HTMLElement>("#look-list button")) {
  b.addEventListener("click", () => {
    if (b.dataset.look === "pixel" && !pixelOpen()) return sfx.reject();
    try {
      localStorage.setItem("hem-look", b.dataset.look ?? "classic");
    } catch {
      /* ignore */
    }
    applyLook();
    sfx.tap();
    layout(); // the pixel letters are a different size
    renderAll();
  });
}
// Which music: tapping a mood also turns the music on if it was off, so you hear what you picked.
// A soundtrack that still waits for its record only shakes its head: the line under the chips says how to get it.
for (const b of document.querySelectorAll<HTMLElement>("#music-styles button")) {
  b.addEventListener("click", () => {
    if (!styleOpen(b.dataset.style)) {
      sfx.reject();
      if (!REDUCED) shakeNo(b);
      return;
    }
    useStyle(b.dataset.style!);
  });
}
// A hidden switch for testing: with Settings open, type HESOYAM and press Enter. Every soundtrack opens, the kitchen
// gets every upgrade, the living room every thing and keepsake, pixel art opens, and there is money to spare.
const CHEAT = "hesoyam";
const CHEAT_MONEY = 5_000_000;
function cheat() {
  // On the title screen the saved kitchens are not on the table yet: change those too, so Continue finds them.
  const kept = $("#menu").classList.contains("is-active") ? load() : null;
  const kitchens = new Set([daily, solo, kept?.daily, kept?.solo].filter((k): k is G.State => !!k));
  for (const k of kitchens) {
    k.records = [...CONFIG.music.records];
    k.more = { ...CONFIG.expand.max };
    k.wide = true;
    k.big = { water: true, gas: true };
    k.decorOwned = G.DECOR_SLOTS.flatMap((slot) => Object.keys(G.decorOptions(slot)).map((v) => `${slot}.${v}`));
    // An empty place in the room gets its last (dearest) thing; what the player chose stays.
    k.decor = { ...Object.fromEntries(G.DECOR_SLOTS.map((slot) => [slot, Object.keys(G.decorOptions(slot)).pop()!])), ...k.decor };
    k.keeps = CONFIG.keepsakes.map((x) => x.id);
    k.money = Math.max(k.money, CHEAT_MONEY);
  }
  if (!pixelOpen()) lookNews = true; // the next morning reveals what the secret mode is, as it would have
  far = Math.max(far, CONFIG.pixel.day);
  cheated = true; // no achievements for a game that was handed everything
  if (kept) store.save({ ...kept, far, cheated: true });
  else if (!$("#menu").classList.contains("is-active")) save();
  renderAll();
  sfx.row();
  navigator.vibrate?.(8);
  if (!REDUCED) $("#settings .sheet").animate([{ boxShadow: "inset 0 0 0 0 var(--good)" }, { boxShadow: "inset 0 0 0 4px var(--good)" }, { boxShadow: "inset 0 0 0 0 var(--good)" }], { duration: 900, easing: "ease-out" });
  toast(t("HESOYAM: everything is unlocked."), 3600);
}
let typed = "";
document.addEventListener("keydown", (e) => {
  if (!$("#settings").classList.contains("is-active")) return void (typed = "");
  if (e.key === "Enter") {
    const hit = typed === CHEAT;
    typed = "";
    if (!hit) return;
    e.preventDefault(); // or Enter would also press the button that has the focus
    cheat();
  } else if (e.key.length === 1) typed = (typed + e.key.toLowerCase()).slice(-CHEAT.length);
});
$("#vol-sfx").addEventListener("input", (e) => {
  setSfxVolume(Number((e.target as HTMLInputElement).value) / 100);
  keepVolumes();
});
$("#vol-sfx").addEventListener("change", () => sfx.confirm()); // a sample at the new loudness
$("#pause-restart").addEventListener("click", (e) => {
  if (!confirmTap(e.currentTarget as HTMLElement, state.solo ? t("Tap again to end the solo game") : t("Tap again to erase this game"))) return;
  close("pause");
  if (!state.solo) return startNew();
  solo = null;
  switchTo(daily);
});
$("#pause-mode").addEventListener("click", () => {
  close("pause");
  sfx.tap();
  if (state.solo) switchTo(daily);
  else if (solo) switchTo(solo);
});

// ---------- solo kitchen ----------

function switchTo(next: G.State) {
  state = next;
  combo = 0;
  save();
  renderAll();
  toast(state.solo ? t`Solo game · Day ${state.day}` : t("Back in today's game"));
  checkNewDay();
}

// A copy of today's kitchen that you can keep playing. The daily kitchen stays as it is.
function startSolo() {
  if (!solo) {
    solo = JSON.parse(JSON.stringify(daily)) as G.State;
    solo.solo = true;
    solo.done = false;
    // Its record starts here: today's score belongs to the daily kitchen, the first solo day is the next one.
    solo.from = { day: solo.day, total: (solo.total ?? 0) + G.score(solo).total };
    state = solo;
    renderAll();
    goNextDay();
  } else {
    switchTo(solo);
  }
}
$("#pause-title").addEventListener("click", () => {
  save();
  close("pause");
  renderTitle();
  show("menu");
  sfx.tap();
});

// ---------- buttons ----------

$("#event").addEventListener("click", () => toast(t(CONFIG.events[G.eventOf(state)].text)));
$("#primary").addEventListener("click", () => {
  if (doneToday()) {
    sfx.tap();
    renderCard();
    openCard();
  } else if (state.orderConfirmed) openAlley();
  else openOrder();
});
$("#secondary").addEventListener("click", openOrder);
// From the alley too: change the order without going back to the kitchen first.
$("#alley-change").addEventListener("click", () => {
  close("alley");
  openOrder();
});
$("#order-confirm").addEventListener("click", () => {
  state.orderConfirmed = true;
  save();
  sfx.confirm();
  renderChrome();
  // The alley slides up over the order, which stays put underneath until it is covered. (Closing one while opening
  // the other made the kitchen flash between two sheets moving opposite ways.)
  const order = $("#order");
  order.classList.add("under");
  close("order");
  openAlley();
  window.setTimeout(() => order.classList.remove("under"), 520);
});
$("#alley-done").addEventListener("click", (e) => {
  const left = G.boxCount(state);
  // Things still in the box are lost tonight: one more tap to be sure.
  if (left && !confirmTap(e.currentTarget as HTMLElement, t`Delivery not unpacked: ${left} left. Finish anyway?`)) {
    sfx.reject();
    return;
  }
  sfx.tap();
  close("alley");
  if (busy) return;
  if (G.finishTime(state) !== null) save(); // solo: the clock stops here and the bonus for a quick day is paid
  renderChrome();
  busy = true;
  evening(() => {
    busy = false;
    renderCard();
    openCard();
  });
});
$("#card-next").addEventListener("click", () => {
  close("card");
  if (state.solo) goNextDay();
  else startSolo();
});
$("#card-share").addEventListener("click", async () => {
  sfx.confirm();
  // On Reddit the daily result goes under the post as your comment. Elsewhere it is copied.
  if (realAlley()) {
    const sc = G.score(state);
    const how = await store.share({ day: state.day, score: sc.total, parts: sc.parts.map((p) => p.ok), streak: state.streak, grid: G.kitchenSquares(state) });
    if (how !== "failed") return toast(how === "posted" ? t("Posted as your comment.") : t("You already shared today."));
  }
  try {
    await navigator.clipboard.writeText(shareText());
    toast(t("Copied."));
  } catch {
    toast(shareText());
  }
});

// Any button with data-close="x" closes the panel with id x.
document.querySelectorAll<HTMLElement>("[data-close]").forEach((btn) =>
  btn.addEventListener("click", () => {
    sfx.tap();
    close(btn.dataset.close!);
    renderChrome();
  }),
);
document.querySelectorAll(".icon-btn.back").forEach((b) => {
  b.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg>';
});

for (const id of ["pause", "howto", "card", "shop", "settings", "album", "support", "credits"]) {
  $(`#${id}`).addEventListener("click", (e) => {
    if (e.target === e.currentTarget) close(id);
  });
}

window.addEventListener("resize", () => {
  layout();
  if (!drag) renderItems(); // labels depend on the size of a square
});
// Coming back to an open tab the next day.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) checkNewDay();
});
document.addEventListener("contextmenu", (e) => e.preventDefault());

layout();
renderAll();

// Ask where we are running. On Reddit the post has its own start screen (splash),
// so the game opens straight in the kitchen. In a plain browser the title screen stays.
// After a language change the page reloads (see the language list): back to the screen the player was on,
// with Settings open again on General (the language).
let reopen: string | null = null;
try {
  reopen = sessionStorage.getItem("hem-reopen");
  sessionStorage.removeItem("hem-reopen");
} catch {
  /* ignore */
}
void store.init().then(({ online, clockOffset: offset, supporter: tipped }) => {
  clockOffset = offset;
  supporter = tipped;
  const kept = load();
  if (kept) adoptScores(kept);
  renderTitle();
  const saved = load();
  if (online || (reopen === "kitchen" && saved)) {
    if (saved) enter(saved);
    else startNew();
  }
  if (reopen) openSettings("general");
});
