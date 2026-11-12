// Everything you see and touch: screens, dragging, animations.

import "@fontsource/be-vietnam-pro/300.css";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "./style.css";

import { CONFIG, GRID_IDS, SUPPLY_ORDER, type GridId, type SupplyId } from "../shared/config";
import * as G from "../shared/rules";
import * as store from "./store";
import { isMuted, setMuted, sfx } from "./audio";
import { icon } from "./icons";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const app = $("#app");
const layer = $("#drag-layer");
const boxEl = $("#box");
const sellEl = $("#sell");
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
// A small icon in the middle of the barrel and the canister says what each one is.
// It is drawn twice: in the colour of the liquid on the empty part, and in white inside the liquid.
for (const id of ["water", "gas"] as const) {
  $(`#tank-${id} .vbody`).insertAdjacentHTML("beforeend", icon(id));
  $(`#tank-${id} .fill`).insertAdjacentHTML("beforeend", icon(id));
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
let combo = 0; // items placed in a row today, drives the rising notes
let busy = false; // true while the night animation runs

// ---------- saving ----------
// See store.ts: on Reddit the game is kept on Reddit's servers, locally in the browser.

const save = () => store.save({ v: G.VERSION, daily, solo, mode: state.solo ? "solo" : "daily" });
const load = () => store.cached();

function enter(saved: store.Save) {
  daily = saved.daily;
  solo = saved.solo;
  state = saved.mode === "solo" && solo ? solo : daily;
  G.restore(daily);
  if (solo) G.restore(solo);
  combo = 0;
  renderAll();
  show("kitchen");
  checkNewDay();
  void syncAlley();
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
  for (const id of ["order", "alley", "card", "pause", "howto"]) close(id);
  goNextDay();
}

try {
  setTheme(localStorage.getItem("hem-theme") === "dark");
  setMuted(localStorage.getItem("hem-muted") === "1");
} catch {
  /* ignore */
}

// ---------- layout ----------

const BOX_SCALE = 1; // items in the delivery box are drawn at full size so their labels stay readable

function layout() {
  const w = app.clientWidth;
  const h = app.clientHeight;
  const sizes = { fridge: G.gridSize(state, "fridge"), shelf: G.gridSize(state, "shelf") };
  const cols = Math.max(sizes.fridge.cols, sizes.shelf.cols);
  const rows = sizes.fridge.rows + sizes.shelf.rows;
  const byWidth = (w - 32 - 60 - 14) / cols;
  const byHeight = (h - 278) / (rows + 2 * BOX_SCALE); // 278 = header, labels, gaps and the footer with its two buttons
  cell = Math.floor(Math.max(30, Math.min(byWidth, byHeight, 76)));
  const root = document.documentElement.style;
  root.setProperty("--cell", `${cell}px`);
  root.setProperty("--bcell", `${Math.round(cell * BOX_SCALE)}px`);
  for (const id of GRID_IDS) {
    gridEls[id].style.setProperty("--cols", String(sizes[id].cols));
    gridEls[id].style.setProperty("--rows", String(sizes[id].rows));
  }
}

// ---------- small helpers ----------

const dong = (n: number) => `${n.toLocaleString("en-US")} ₫`;
const short = (n: number) => `${Math.round(n / 1000)}k`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function daysText(n: number): string {
  if (n <= 0) return "empty";
  if (n === 1) return "last day";
  return `${n} days`;
}

let toastTimer = 0;
function toast(text: string) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("show"), 2400);
}

function show(screen: "menu" | "kitchen") {
  $("#menu").classList.toggle("is-active", screen === "menu");
  $("#kitchen").classList.toggle("is-active", screen === "kitchen");
}

const open = (id: string) => $(`#${id}`).classList.add("is-active");
const close = (id: string) => $(`#${id}`).classList.remove("is-active");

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
    // Neighbouring squares are joined by small bridges, so the shape reads as one piece.
    if (R) add(`--cx:${cx};--cy:${cy};left:calc(var(--c) * ${cx + 1} - var(--pad) - 0.5px);width:calc(var(--pad) * 2 + 1px)`);
    if (B) add(`--cx:${cx};--cy:${cy};top:calc(var(--c) * ${cy + 1} - var(--pad) - 0.5px);height:calc(var(--pad) * 2 + 1px)`);
    if (R && B && has(cx + 1, cy + 1))
      add(`left:calc(var(--c) * ${cx + 1} - var(--pad) - 0.5px);top:calc(var(--c) * ${cy + 1} - var(--pad) - 0.5px);width:calc(var(--pad) * 2 + 1px);height:calc(var(--pad) * 2 + 1px)`);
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
  return item.left === 1 ? "1 day" : `${item.left} days`;
}

function buildItem(item: G.Item): HTMLElement {
  const el = buildShape(item, `item k-${item.kind}${item.dark ? " dark" : ""}`, true);
  el.dataset.id = String(item.id);
  el.dataset.name = item.name; // shown above the item while it is held
  el.setAttribute("aria-label", `${item.name}, ${daysLabel(item)} left`);
  setLevel(el, item);
  // The icon says what it is. The text only says how long it still lasts.
  const label = document.createElement("div");
  label.className = "label";
  // On a small phone "3 days" is wider than a one-square item, so it shortens to "3d" there.
  let topRow = 0;
  while (item.cells.some((c) => c[0] === topRow && c[1] === 0)) topRow++;
  label.textContent = topRow * cell < 52 ? `${item.left}d` : daysLabel(item);
  el.querySelector(".body")!.appendChild(label);
  if (item.left <= 1) el.classList.add("last-day");
  el.addEventListener("pointerdown", (e) => beginDrag(e, item, el));
  return el;
}

// The icons come from two sets and do not all fill their square the same: a banana or a mango is drawn
// bigger than a chili. Each one is measured once and scaled so they all look about the same size.
const iconScale = new Map<string, number>();
function balanceIcon(el: HTMLElement) {
  const ico = el.querySelector<SVGGraphicsElement>(".body > .ico");
  const art = ico?.dataset.art;
  if (!ico || !art) return;
  let k = iconScale.get(art);
  if (k === undefined) {
    const b = ico.getBBox();
    const size = Math.max(b.width, b.height);
    if (!size) return; // not on screen yet, try again next time
    k = Math.min(1.12, Math.max(0.8, 17 / size));
    iconScale.set(art, k);
  }
  ico.style.scale = String(k);
}

function mount(el: HTMLElement, item: G.Item) {
  el.style.removeProperty("--c");
  if (item.where === "box") {
    // The box is two squares tall. Anything taller is shown smaller there, and grows back when picked up.
    if (item.h > 2) el.style.setProperty("--c", `calc(var(--bcell) * 2 / ${item.h})`);
    boxEl.appendChild(el);
  } else {
    el.style.setProperty("--x", String(item.x));
    el.style.setProperty("--y", String(item.y));
    gridEls[item.where].appendChild(el);
  }
  balanceIcon(el);
}

function renderItems() {
  document.querySelectorAll(".item").forEach((n) => n.remove());
  for (const item of state.items) mount(buildItem(item), item);
}

// quiet = do not flash the "low" warning (used while a fresh delivery is about to be poured in).
function renderTank(id: "water" | "gas", days: number, quiet = false) {
  const el = $(`#tank-${id}`);
  const t = CONFIG.tanks[id];
  el.querySelector<HTMLElement>(".fill")!.style.height = `${Math.min(100, (days / t.lastsDays) * 100)}%`;
  el.querySelector(".tank-days")!.textContent = daysText(days);
  el.querySelector(".tank-amount")!.textContent = `${Math.round((days / t.lastsDays) * t.size)} ${t.unit}`;
  el.classList.toggle("low", !quiet && days <= 1);
  el.classList.toggle("empty", !quiet && days <= 0);
}

// How to play: one small picture and one short line per step. The pictures use the game's own colours and icons.
const HOW: { art: string; color: string; dark?: boolean; title: string; text: string }[] = [
  { art: "grab", color: CONFIG.items.eggs.color, title: "Unpack", text: "Drag the delivery into the fridge and onto the shelf." },
  { art: "ring", color: CONFIG.items.noodles.color, title: "Watch the days", text: "Every item shows how long it still lasts." },
  { art: "basket", color: CONFIG.items.rice.color, title: "Order for tomorrow", text: "It arrives in the morning.<br>Too much? Drag it down to sell it." },
  { art: "water", color: "var(--water)", dark: true, title: "Keep the water", text: "Your streak counts the days with water<br>in the barrel." },
  { art: "handshake", color: CONFIG.items.coffee.color, dark: true, title: "Help the alley", text: "Give a little and vote on what the neighbours order." },
  { art: "next", color: "var(--ink)", dark: true, title: "Want more?", text: "After your day, play on in a solo kitchen." },
];
$("#how-steps").innerHTML = HOW.map((h) => {
  const pic = h.art === "ring" ? `<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10" cy="10" r="7" opacity=".25"/><circle cx="10" cy="10" r="7" pathLength="100" stroke-dasharray="62 100" transform="rotate(-90 10 10)"/></svg>` : icon(h.art);
  return `<div class="how-step"><div class="how-pic${h.dark ? " dark" : ""}" style="background:${h.color}">${pic}</div><div><b>${h.title}</b><span>${h.text}</span></div></div>`;
}).join("");

// "+ row" next to the name of the fridge and the shelf, in a solo kitchen that can still grow.
// The first tap asks, the second one buys.
let growArmed: GridId | null = null;
let growTimer = 0;
function renderGrow() {
  for (const id of GRID_IDS) {
    const btn = $(`[data-grow="${id}"]`) as HTMLButtonElement;
    const can = G.canExpand(state, id);
    btn.classList.toggle("hidden", can === "never");
    btn.classList.toggle("poor", can === "no-money");
    btn.classList.toggle("armed", growArmed === id);
    btn.textContent = growArmed === id ? `Buy for ${short(CONFIG.expand.price)}?` : `+ row · ${short(CONFIG.expand.price)}`;
  }
}
for (const id of GRID_IDS) {
  $(`[data-grow="${id}"]`).addEventListener("click", () => {
    const can = G.canExpand(state, id);
    if (can === "no-money") {
      sfx.reject();
      return toast(`A bigger ${id} costs ${dong(CONFIG.expand.price)}. Save up, or order less today.`);
    }
    clearTimeout(growTimer);
    if (growArmed !== id) {
      growArmed = id;
      sfx.tap();
      growTimer = window.setTimeout(() => {
        growArmed = null;
        renderGrow();
      }, 3000);
      return renderGrow();
    }
    growArmed = null;
    if (!G.expand(state, id)) return renderGrow();
    save();
    renderAll();
    sfx.morning();
    toast(`The ${id} is one row taller.`);
    gridEls[id].animate([{ transform: "scale(1.03)" }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.3,1.45,.5,1)" });
  });
}

function renderChrome() {
  renderGrow();
  $("#day-num").textContent = String(state.day);
  $("#streak-num").textContent = String(state.streak);
  const ev = CONFIG.events[G.eventOf(state)];
  const evEl = $("#event");
  evEl.style.setProperty("--dot", ev.color);
  evEl.querySelector("span")!.textContent = ev.name;
  const inBox = G.boxCount(state);
  $("#box-count").textContent = inBox ? `· ${inBox}` : "";
  // The first day explains itself: one short hint at a time, right where the next step is.
  const first = state.day === 1 && !state.solo && !state.orderConfirmed;
  $("#box-hint").textContent = first && inBox ? "Drag into the fridge or onto the shelf" : "";
  $("#primary").classList.toggle("nudge", first && inBox === 0);
  boxEl.classList.toggle("is-empty", inBox === 0);
  $("#solo-tag").classList.toggle("hidden", !state.solo);
  $("#primary").textContent = doneToday() ? "Today's card" : state.orderConfirmed ? "Finish the day" : "Order for tomorrow";
  const mode = $("#pause-mode");
  mode.classList.toggle("hidden", !solo);
  mode.textContent = state.solo ? "Back to today's kitchen" : `Solo kitchen · Day ${solo?.day ?? 1}`;
  const restart = $("#pause-restart");
  if (!restart.dataset.armed) restart.textContent = state.solo ? "End the solo game" : "Start over";
  $("#secondary").classList.toggle("hidden", !state.orderConfirmed);
  const sound = $("#pause-sound");
  sound.innerHTML = icon(isMuted() ? "volumeOff" : "volume");
  sound.classList.toggle("off", isMuted());
  sound.setAttribute("aria-label", isMuted() ? "Sound is off. Turn it on" : "Sound is on. Turn it off");
  const theme = $("#pause-theme");
  theme.innerHTML = icon(isDark() ? "sun" : "moon");
  theme.setAttribute("aria-label", isDark() ? "Dark mode is on. Switch to light" : "Light mode is on. Switch to dark");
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
  layout(); // the solo kitchen may have a taller fridge or shelf than the daily one
  renderItems();
  renderTank("water", state.water);
  renderTank("gas", state.gas);
  renderChrome();
}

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
  // Keep the finger on the same spot of the item, and lift it above the finger on touch screens.
  const offX = ((e.clientX - r.left) / r.width) * item.w * cell;
  const offY = ((e.clientY - r.top) / r.height) * item.h * cell + (e.pointerType === "touch" ? cell * 0.8 : 0);
  drag = { item, el, ghost: buildShape(item, "ghost"), offX, offY, next: el.nextElementSibling, fromBox: el.parentElement === boxEl, startX: e.clientX, startY: e.clientY, moved: false, overSell: false, x: 0, y: 0, target: null };
  el.style.removeProperty("--c");
  layer.appendChild(el);
  el.classList.add("dragging");
  // While something is held, the bottom of the kitchen is a neighbour who will buy it.
  const offer = G.sellPrice(item);
  sellEl.innerHTML = offer > 0 ? `${icon("coin")}<span>Sell to a neighbour · ${short(offer)}</span>` : "<span>Nobody wants to buy this</span>";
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
  drag.y = e.clientY - drag.offY;
  drag.el.style.transform = `translate3d(${drag.x}px, ${drag.y}px, 0)`;
  const s = sellEl.getBoundingClientRect();
  drag.overSell = drag.moved && e.clientY > s.top - 6;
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
      toast(`Sold for ${dong(got)}`);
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

  let placed = false;
  if (!moved) {
    toast(`${item.name} · ${daysLabel(item)} left · ${item.home === "fridge" ? "fridge" : "shelf"}`);
  } else if (overSell) {
    toast("Nobody wants to buy this");
    sfx.reject();
  } else if (target?.ok) {
    item.where = target.grid;
    item.x = target.x;
    item.y = target.y;
    placed = true;
  } else if (target) {
    const home = item.home;
    toast(home !== target.grid ? `That goes ${home === "fridge" ? "in the fridge" : "on the shelf"}` : "No room there");
    const g = gridEls[target.grid];
    g.classList.remove("shake");
    void g.offsetWidth;
    g.classList.add("shake");
    sfx.reject();
  } else {
    const b = boxEl.getBoundingClientRect();
    if (e.clientY > b.top - 10) item.where = "box"; // dropped back into the box
  }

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
    { duration: placed ? 230 : 300, easing: placed ? "cubic-bezier(.3,1.45,.5,1)" : "cubic-bezier(.2,.8,.2,1)" },
  );
  glide.onfinish = () => el.classList.remove("settling");

  if (placed) {
    sfx.snap(combo++);
    navigator.vibrate?.(8);
    el.querySelector(".body")!.animate(
      [
        { transform: "scale(1.06) rotate(0deg)" },
        { transform: "scale(.95) rotate(-1.6deg)", offset: 0.45 },
        { transform: "scale(1.02) rotate(1deg)", offset: 0.75 },
        { transform: "scale(1) rotate(0deg)" },
      ],
      { duration: 380, easing: "ease-out" },
    );
  }
  renderChrome();
  save();
}

// ---------- order screen ----------

function supplyColor(id: SupplyId): string {
  if (id === "water") return "var(--water)";
  if (id === "gas") return "var(--gas)";
  if (id === "veg") return "#4FAE7B";
  return id === "special" ? G.specialFor(state.cal).color : CONFIG.items[id].color;
}

function renderOrder() {
  const total = G.orderTotal(state);
  $("#budget-num").textContent = dong(state.money - total);
  $("#budget-sub").textContent = total ? `${dong(total)} in the order` : `+${short(CONFIG.budget.perDay)} arrives every morning`;
  $("#order-confirm").textContent = total ? "Confirm order" : "Order nothing";
  $("#order-hint").textContent =
    state.day === 1 && !state.solo && !state.order.water ? "Your barrel runs dry tonight. Add water first, then anything on its last day." : "";

  const todayId = G.eventOf(state);
  const list = $("#order-list");
  list.innerHTML = "";
  // Today's special goes first: it is the one row that is different every day.
  // Then whatever is about to run out, so the urgent rows are on screen without scrolling.
  const rank = (id: SupplyId) => (id === "special" ? 0 : G.daysLeft(state, id) <= 1 ? 1 : 2);
  for (const id of [...SUPPLY_ORDER].sort((a, b) => rank(a) - rank(b))) {
    const qty = state.order[id];
    const now = G.daysLeft(state, id);
    const after = G.daysLeft(state, id, true);
    const late = todayId === "rain" && (id === "water" || id === "gas");
    const cheap = todayId === "sale" && id === "veg";
    // The special changes every day, so its row shows what it is today.
    const sp = id === "special" ? G.specialFor(state.cal) : null;
    const name = sp ? sp.name : G.nameOf(id);
    let sub = now <= 0 ? "Empty" : now === 1 ? "Last day" : `${now} days left`;
    if (id === "veg") sub += ` · ${CONFIG.veg.perDay} a day`;
    if (sp) sub = `Today only · ${plural(sp.freshDays, "day")}`;
    const row = document.createElement("div");
    row.className = "row" + (sp ? " special" : now <= 1 ? " low" : "");
    row.innerHTML = `
      <div class="row-icon"></div>
      <div class="row-main">
        <div class="row-name">${name}</div>
        <div class="row-sub">${sub}${qty && after !== now && !sp ? ` <b>→ ${after}</b>` : ""}${late ? " <em>· a day late</em>" : ""}</div>
      </div>
      <div class="row-price${cheap ? " cheap" : ""}">${short(G.priceOf(state, id))}</div>
      <div class="stepper">
        <button class="step minus" ${qty ? "" : "disabled"} aria-label="Less ${name}"></button>
        <span class="qty${qty ? " on" : ""}">${qty}</span>
        <button class="step plus" ${G.canAdd(state, id) ? "" : "disabled"} aria-label="More ${name}"><i></i></button>
      </div>`;
    // The same colour and icon as the item in the kitchen, so the two are easy to connect.
    const sample = id === "water" || id === "gas" ? null : G.sample(state, id);
    row.querySelector(".row-icon")!.innerHTML = `<i class="chip-ico${!sample || sample.dark ? " dark" : ""}" style="background:${sample ? sample.color : supplyColor(id)}">${icon(sample ? sample.art : id)}</i>`;
    row.querySelector(".minus")!.addEventListener("click", () => {
      state.order[id]--;
      sfx.minus();
      renderOrder();
      save();
    });
    row.querySelector(".plus")!.addEventListener("click", () => {
      state.order[id]++;
      sfx.plus(state.order[id]);
      renderOrder();
      save();
    });
    list.appendChild(row);
  }

  const tomorrow = CONFIG.events[G.eventFor(state.cal + 1)];
  $("#forecast").innerHTML = `<i style="background:${tomorrow.color}"></i><div><b>Tomorrow: ${tomorrow.name}</b><span>${tomorrow.text.replace(/today|tonight/g, (m) => (m === "today" ? "that day" : "that night"))}</span></div>`;
}

function openOrder() {
  sfx.tap();
  renderOrder();
  open("order");
}

// ---------- the alley ----------

const ALLEY_NAMES: Record<G.AlleyKind, string> = { water: "Water", rice: "Rice", gas: "Gas" };

// reveal = the player has just voted for the first time today: the bars grow and the numbers count up.
function renderAlley(reveal = false) {
  const a = state.alley;
  const A = CONFIG.alley;
  const gauge = (k: G.AlleyKind) => `
    <div class="a-gauge ${k}${a.stock[k] <= 0 ? " empty" : a.stock[k] <= A.dailyUse ? " low" : ""}">
      <div class="a-vessel"><div class="fill" style="height:${(a.stock[k] / A.cap) * 100}%"></div></div>
      <div class="tank-name">${ALLEY_NAMES[k]}</div>
      <div class="tank-days">${daysText(a.stock[k])}</div>
    </div>`;
  const held = Array.from({ length: A.weekGoal }, (_, i) => `<i class="${i < a.held ? "on" : ""}"></i>`).join("");
  const gave = state.today.gave;
  const vote = state.today.vote;
  const most = Math.max(...G.ALLEY_KINDS.map((k) => G.votesFor(state, k)));

  $("#alley-body").innerHTML = `
    <div class="a-gauges">${gauge("rice")}${gauge("water")}${gauge("gas")}</div>
    <div class="a-info"><b>${a.neighbours}</b> neighbours chipped in today</div>
    <div class="a-held"><div class="held-dots">${held}</div><span>Stocked ${a.held} of ${A.weekGoal} nights${a.badges ? ` · ${plural(a.badges, "badge")}` : ""}</span></div>

    <h3 class="a-title">Give one day of yours</h3>
    <div class="a-chips">
      ${G.ALLEY_KINDS.map((k) => `<button class="chip${gave === k ? " on" : G.canGive(state, k) ? "" : " locked"}" data-give="${k}" ${G.canGive(state, k) ? "" : `aria-disabled="true"`}><i style="background:${supplyColor(k)}"></i>${ALLEY_NAMES[k]}</button>`).join("")}
    </div>
    <div class="a-hint" id="give-hint">${gave ? `Thank you. The alley got your ${ALLEY_NAMES[gave].toLowerCase()}.` : "Costs you one day of that supply. You need at least two."}</div>

    <h3 class="a-title">What should the alley order?</h3>
    <div class="a-votes${vote ? "" : " open"}">
      ${G.ALLEY_KINDS.map((k) => {
        const n = G.votesFor(state, k);
        return `<button class="v-row${vote === k ? " on" : ""}" data-vote="${k}">
          <span>${ALLEY_NAMES[k]}</span>
          <div class="v-bar"><i data-w="${vote ? (n / most) * 100 : 0}" style="width:${vote && !reveal ? (n / most) * 100 : 0}%;background:${supplyColor(k)}"></i></div>
          <b data-n="${n}">${vote ? (reveal ? 0 : n) : "?"}</b>
        </button>`;
      }).join("")}
    </div>
    <div class="a-hint">${vote ? "You can still change your vote today." : "Tap one to vote. Then you see how the neighbours voted."}</div>
    ${
      realAlley() && streaks?.leaders.length
        ? `<div class="unit-label">Longest water streaks</div>
    <div class="a-leaders">${streaks.leaders.map((l, i) => `<div><i>${i + 1}</i><span>${l.name.replace(/[<>&]/g, "")}</span><b>${plural(l.streak, "day")}</b></div>`).join("")}</div>
    ${streaks.rank ? `<div class="a-hint">You are number ${streaks.rank}.</div>` : ""}`
        : ""
    }
    ${realAlley() ? "" : `<p class="a-note">${state.solo ? "Solo kitchen: these neighbours are simulated." : "Outside Reddit the neighbours are simulated."}</p>`}`;

  $("#alley-body").querySelectorAll<HTMLElement>("[data-give]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const k = btn.dataset.give as G.AlleyKind;
      if (!G.canGive(state, k)) {
        // A greyed gift still answers: it says why it cannot be given.
        if (state.today.gave === k) return;
        const left = G.daysLeft(state, k);
        const name = ALLEY_NAMES[k].toLowerCase();
        const hint = $("#give-hint");
        hint.textContent = state.today.gave
          ? "One gift a day. You can give again tomorrow."
          : left <= 0
            ? `You have no ${name} to give.`
            : `You only have ${plural(left, "day")} of ${name}. Keep it, you need at least two to give.`;
        hint.classList.add("warn");
        sfx.tap();
        if (!REDUCED) {
          const shake = [{ transform: "translateX(0)" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(0)" }];
          btn.animate(shake, { duration: 220 });
          hint.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 300 });
        }
        return;
      }
      G.give(state, k);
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
      const first = state.today.vote === null;
      state.today.vote = btn.dataset.vote as G.AlleyKind;
      if (realAlley()) void syncAlley("vote", state.today.vote);
      sfx.plus(2);
      renderAlley(first);
      save();
      if (first) revealVotes();
    }),
  );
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
  open("alley");
}

// ---------- card of the day ----------

function renderCard() {
  // Opening the card finishes the day. The daily kitchen then waits for tomorrow.
  if (!state.solo && !state.done) {
    state.done = true;
    save();
    renderChrome();
  }
  $("#card").classList.toggle("is-daily", !state.solo);
  $("#card-note").textContent = state.solo
    ? "Solo kitchen. Nothing here changes your streak or the alley."
    : "Done for today. Your next delivery comes tomorrow.";
  $("#card-bored").classList.toggle("hidden", state.solo);
  $("#card-next").textContent = state.solo ? "Next day" : solo ? `Continue solo · Day ${solo.day}` : "Keep playing solo";
  $("#card-next").classList.toggle("outline", !state.solo);
  $("#card-share").classList.toggle("outline", state.solo);
  $("#card-share").textContent = realAlley() ? "Share as a comment" : "Share result";
  const sc = G.score(state);
  $("#card-kicker").textContent = `Day ${state.day} · ${CONFIG.events[G.eventOf(state)].name}`;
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

  const a = state.alley;
  $("#card-body").innerHTML =
    sc.parts.map((p) => `<div class="c-line${p.ok ? " ok" : ""}${REDUCED ? "" : " wait"}"><i></i><span>${p.label}</span><b>${p.ok ? `+${CONFIG.scorePerPart}` : "0"}</b></div>`).join("") +
    `<div class="c-foot"><span><b>${state.streak}</b> day streak</span><span>Alley stocked <b>${a.held}</b> of ${CONFIG.alley.weekGoal} nights</span></div>`;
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
      $("#card-score").animate([{ transform: "scale(1.1)" }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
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
    dot.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.4)", opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(angle) * far}px), calc(-50% + ${Math.sin(angle) * far - 20}px)) scale(1)`, opacity: 1, offset: 0.6 },
        { transform: `translate(calc(-50% + ${Math.cos(angle) * far * 1.15}px), calc(-50% + ${Math.sin(angle) * far * 1.15 + 14}px)) scale(0.6)`, opacity: 0 },
      ],
      { duration: 900, easing: "cubic-bezier(.2,.8,.3,1)", fill: "forwards" },
    ).onfinish = () => dot.remove();
  }
}

function shareText(): string {
  const sc = G.score(state);
  return G.shareText(state.cal, state.day, sc.total, sc.parts.map((p) => p.ok), state.streak);
}

// ---------- night and morning ----------

function line(kind: string, title: string, text: string, dot?: string) {
  return `<div class="m-line ${kind}"${dot ? ` style="--dot:${dot}"` : ""}><i></i><div><b>${title}</b><span>${text}</span></div></div>`;
}

function showMorning(report: G.Report | null) {
  const body: string[] = [];
  const ok = $("#morning-ok");
  const ev = CONFIG.events[G.eventOf(state)];
  $("#morning").classList.toggle("dry", !!report?.waterOut);
  $("#morning-rescue").classList.toggle("hidden", !G.canRescue(state));
  if (!report) {
    $("#morning-kicker").textContent = "Day 1";
    $("#morning-title").textContent = "Your first delivery is here.";
    body.push(line("in", "Unpack the box", "Drag everything into the fridge and onto the shelf."));
    body.push(line("warn", "The barrel is almost empty", "Order water today, it arrives tomorrow morning."));
    ok.textContent = "Unpack";
  } else {
    $("#morning-kicker").textContent = `Day ${state.day}`;
    if (report.waterOut) {
      $("#morning-title").textContent = "The barrel ran dry.";
      body.push(line("bad", "Out of water", report.streakBefore > 0 ? `Your ${report.streakBefore} day streak is back to 0.` : "Your streak stays at 0."));
    } else {
      $("#morning-title").textContent = `${plural(state.streak, "day")} with water.`;
    }
    // First what yesterday's event did in the night, in plain words.
    if (report.eventText) {
      const was = CONFIG.events[report.nightEvent];
      body.push(line("surprise", `Last night: ${was.name}`, report.eventText, was.color));
    }
    // Then a surprise: nobody told you about it yesterday.
    if (report.surprise) {
      const k = CONFIG.surprises.kinds[report.surprise.id];
      body.push(line("surprise", k.name, report.surprise.text, k.color));
    }
    // What the night took, in words. The same things then leave the kitchen when this sheet closes.
    if (report.dinner.length) {
      // More than five things would be a long sentence: name the first four and count the rest.
      const all = report.dinner;
      const d = all.length > 5 ? [...all.slice(0, 4), `${all.length - 4} more`] : all;
      const list = d.length > 1 ? `${d.slice(0, -1).join(", ")} and ${d[d.length - 1]}` : d[0];
      body.push(line("mute", "Used yesterday", `${list[0].toUpperCase()}${list.slice(1)}.${report.noGas ? " No gas, so nothing was cooked." : ""}`));
    }
    body.push(line("", `Today: ${ev.name}`, ev.text, ev.color));
    body.push(
      report.delivered.length
        ? line("in", "Delivered", report.delivered.map((d) => (d.count > 1 ? `${d.count} × ${d.name}` : d.name)).join(", "))
        : line("mute", "No delivery", report.delayed.length ? "The rain held everything up." : "You ordered nothing yesterday."),
    );
    if (report.delayed.length) body.push(line("warn", "Held up by the rain", `${report.delayed.join(", ")} will come tomorrow.`));
    if (report.spoiled) body.push(line("bad", "Spoiled", `${plural(report.spoiled, "piece")} of produce went bad.`));
    if (report.lost.length) body.push(line("bad", "Left in the box", `${report.lost.join(", ")}. Gone by morning.`));
    const out = report.out.filter((id) => id !== "water").map((id) => G.nameOf(id));
    if (out.length) body.push(line("warn", "You are out of", out.join(", ")));
    body.push(
      report.alleyBadge
        ? line("in", "The alley held for a week", "Everyone who chipped in gets a badge.")
        : line("mute", "The alley", `Voted to order ${ALLEY_NAMES[report.alleyWinner].toLowerCase()}.`),
    );
    ok.textContent = G.boxCount(state) ? "Unpack" : "Start the day";
  }
  $("#morning-body").innerHTML = body.join("");
  open("morning");

  ok.onclick = () => {
    close("morning");
    sfx.tap();
    settleMorning?.();
    settleMorning = null;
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
    $("#morning-title").textContent = "The alley shared its water.";
    $("#morning-rescue").classList.add("hidden");
    $("#morning-body").firstElementChild?.remove();
    $("#morning-body").insertAdjacentHTML("afterbegin", line("in", "Streak saved", `You can borrow again in ${CONFIG.alley.rescueEveryDays} days.`, "var(--water)"));
  };
}

// A small note that rises from an item and fades: "−1 day".
function floatNote(el: HTMLElement, text: string) {
  const note = document.createElement("span");
  note.className = "float-note";
  note.textContent = text;
  el.appendChild(note);
  note.animate(
    [
      { opacity: 0, transform: "translateY(4px)" },
      { opacity: 1, transform: "translateY(-6px)", offset: 0.25 },
      { opacity: 1, transform: "translateY(-14px)", offset: 0.75 },
      { opacity: 0, transform: "translateY(-22px)" },
    ],
    { duration: 1700, delay: 250, easing: "ease-out", fill: "both" },
  ).onfinish = () => note.remove();
}

// Runs when the morning sheet is closed: the kitchen then shows what the night took.
let settleMorning: (() => void) | null = null;

// How long the sunset, moon and sunrise take. Matches --night-ms in style.css.
const NIGHT_MS = REDUCED ? 900 : 1500;

function goNextDay() {
  if (busy) return;
  busy = true;
  sfx.night();
  open("night");
  window.setTimeout(async () => {
    const before = state.items.filter((i) => i.where !== "box").map((i) => ({ ...i }));
    const report = G.nextDay(state, state.solo ? undefined : todayCal());
    // On Reddit the real alley replaces what the game guessed for the night.
    if (realAlley()) {
      const res = await store.alley();
      applyAlley(res);
      if (res?.cal === state.cal) {
        if (res.lastWinner) report.alleyWinner = res.lastWinner;
        report.alleyBadge = res.weekHeldOn === res.cal;
      }
    }
    save();
    combo = 0;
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
          if (report.extra[now.id]) floatNote(el, `−${report.extra[now.id]} ${report.extra[now.id] === 1 ? "day" : "days"}`);
          if (hit.includes(now.id)) el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "translateX(-2px)" }, { transform: "translateX(0)" }], { duration: 420, delay: 120, easing: "ease-in-out" });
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
  if (saved) cont.textContent = `Continue · Day ${saved.daily.day}`;
  const fresh = $("#new");
  delete fresh.dataset.armed;
  fresh.textContent = saved ? "New game" : "Play";
  fresh.classList.toggle("outline", !!saved);
}

function startNew() {
  daily = G.newGame(todayCal());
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
  if (saved && !confirmTap(btn, `Erase day ${saved.daily.day}?`)) return;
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

$("#open-pause").addEventListener("click", () => {
  sfx.tap();
  renderChrome();
  open("pause");
});
$("#pause-how").addEventListener("click", () => {
  close("pause");
  open("howto");
});
$("#pause-theme").addEventListener("click", () => {
  setTheme(!isDark());
  try {
    localStorage.setItem("hem-theme", isDark() ? "dark" : "light");
  } catch {
    /* ignore */
  }
  renderChrome();
  sfx.tap();
});
$("#pause-sound").addEventListener("click", () => {
  setMuted(!isMuted());
  try {
    localStorage.setItem("hem-muted", isMuted() ? "1" : "0");
  } catch {
    /* ignore */
  }
  renderChrome();
  sfx.tap();
});
$("#pause-restart").addEventListener("click", (e) => {
  if (!confirmTap(e.currentTarget as HTMLElement, state.solo ? "Tap again to end the solo game" : "Tap again to erase this game")) return;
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
  toast(state.solo ? `Solo kitchen · Day ${state.day}` : "Back in today's kitchen");
  checkNewDay();
}

// A copy of today's kitchen that you can keep playing. The daily kitchen stays as it is.
function startSolo() {
  if (!solo) {
    solo = JSON.parse(JSON.stringify(daily)) as G.State;
    solo.solo = true;
    solo.done = false;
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

$("#event").addEventListener("click", () => toast(CONFIG.events[G.eventOf(state)].text));
$("#primary").addEventListener("click", () => {
  if (doneToday()) {
    sfx.tap();
    renderCard();
    open("card");
  } else if (state.orderConfirmed) openAlley();
  else openOrder();
});
$("#secondary").addEventListener("click", openOrder);
$("#order-confirm").addEventListener("click", () => {
  state.orderConfirmed = true;
  save();
  sfx.confirm();
  renderChrome();
  close("order");
  openAlley();
});
$("#alley-done").addEventListener("click", () => {
  sfx.tap();
  close("alley");
  renderCard();
  open("card");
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
    const how = await store.share({ day: state.day, score: sc.total, parts: sc.parts.map((p) => p.ok), streak: state.streak });
    if (how !== "failed") return toast(how === "posted" ? "Posted as your comment." : "You already shared today.");
  }
  try {
    await navigator.clipboard.writeText(shareText());
    toast("Copied.");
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

for (const id of ["pause", "howto", "card"]) {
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
void store.init().then(({ online, clockOffset: offset }) => {
  clockOffset = offset;
  renderTitle();
  if (!online) return;
  const saved = load();
  if (saved) {
    enter(saved);
  } else {
    startNew();
  }
});
