// Game rules. No drawing here, only state and what happens to it.

import { CONFIG, SUPPLY_ORDER, type GridId, type ItemKind, type SupplyId } from "./config";
import { listOf, plural, t } from "./i18n";

export const VERSION = 6; // raise when the saved game shape changes

export type EventId = keyof typeof CONFIG.events;
export type SurpriseId = keyof typeof CONFIG.surprises.kinds;
import type { AlleyKind } from "./api";
export type { AlleyKind };
export const ALLEY_KINDS: AlleyKind[] = ["water", "rice", "gas"];
export const SUPPLIES = SUPPLY_ORDER; // every supply, in the order the game lists them

export interface Item {
  id: number;
  kind: ItemKind;
  name: string;
  color: string;
  dark: boolean;
  art: string; // which drawing it gets
  home: GridId; // where it is allowed to go
  any?: boolean; // keeps anywhere: the fridge and the shelf are both fine
  of?: number; // a piece cut from a bigger one: the id of the whole it came from. All its pieces are eaten together.
  cells: number[][]; // [col, row] squares the item covers
  w: number;
  h: number;
  left: number; // uses left (rice, eggs, coffee) or fresh nights left (veg)
  max: number;
  where: "box" | GridId;
  x: number;
  y: number;
}

export type Order = Record<SupplyId, number>;

export interface State {
  v: number;
  solo: boolean; // true = a free game on the side, you can go on to the next day whenever you like
  done: boolean; // the card of the day was opened: this day is finished
  day: number; // the player's own count: "Day 3" of this kitchen
  cal: number; // which day of the shared calendar this kitchen is on. Events, specials and produce depend on it.
  streak: number;
  best: number;
  money: number;
  water: number; // days left
  gas: number;
  items: Item[];
  order: Order;
  orderConfirmed: boolean;
  delayed: { water: boolean; gas: boolean }; // held up by a downpour, arrives next night
  rescueDay: number; // last day the alley saved you
  base?: number; // which starting size of the grids this kitchen was made with (see restore)
  more?: Record<GridId, number>; // extra rows bought for the fridge and the shelf (solo kitchen only)
  // What happened this morning and what you did today (feeds the score).
  today: {
    spoiled: number;
    out: SupplyId[];
    gave: AlleyKind | null;
    vote: AlleyKind | null;
    streakBefore: number;
  };
  alley: {
    stock: Record<AlleyKind, number>;
    neighbours: number; // how many chipped in today
    tallies: Record<AlleyKind, number>; // their votes today
    held: number; // nights in a row with nothing empty
    badges: number;
  };
}

export interface Report {
  nightEvent: EventId; // the event of the day that just ended
  waterBefore: number;
  gasBefore: number;
  delivered: { name: string; count: number }[];
  delayed: string[];
  lost: string[]; // left in the box
  spoiled: number;
  spoiledIds: number[];
  usedUp: string[]; // packages finished overnight
  dinner: string[]; // what the kitchen ate last night, in the order it was taken
  // Something unannounced happened in the night. text = what it did, hitIds = the items it touched.
  surprise: { id: SurpriseId; text: string; hitIds: number[] } | null;
  // What the event of the day did in the night, in words ("" = nothing worth telling).
  eventText: string;
  // Items that lost more than the usual one day (event or surprise): item id -> extra days lost.
  extra: Record<number, number>;
  noGas: boolean; // the canister was empty that night
  out: SupplyId[]; // nothing left this morning
  waterOut: boolean;
  streakBefore: number;
  alleyWinner: AlleyKind;
  alleyBadge: boolean;
}

let nextId = 1;

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- events ----------

// Which day of the shared calendar a moment in time belongs to (1 = the epoch date in config).
export function calOf(ms: number): number {
  const start = Date.parse(`${CONFIG.calendar.epoch}T00:00:00Z`) + CONFIG.calendar.newDayUtcHour * 3_600_000;
  return Math.max(1, Math.floor((ms - start) / 86_400_000) + 1);
}

// The event of this kitchen's day. A player's very first day is always quiet, so nobody starts with a disaster.
export function eventOf(s: State): EventId {
  return s.day <= 1 ? "calm" : eventFor(s.cal);
}

// The event depends only on the calendar day, so every player gets the same one.
export function eventFor(day: number): EventId {
  const entries = Object.entries(CONFIG.events) as [EventId, { weight: number }][];
  const total = entries.reduce((sum, [, e]) => sum + e.weight, 0);
  let roll = seeded(day * 9973 + 17)() * total;
  for (const [id, e] of entries) {
    roll -= e.weight;
    if (roll < 0) return id;
  }
  return "calm";
}

// ---------- items ----------

export type Special = (typeof CONFIG.specials)[number];

// The special of the day depends only on the day number. All of them come round within a week.
export function specialFor(day: number): Special {
  const n = CONFIG.specials.length;
  const d = Math.max(0, day);
  return CONFIG.specials[(d * 3 + Math.floor(d / n)) % n];
}

function size(cells: number[][]) {
  return { w: Math.max(...cells.map((c) => c[0])) + 1, h: Math.max(...cells.map((c) => c[1])) + 1 };
}

// For "special", day = the day it was on offer. For produce, day = the day it arrives.
function makeItem(kind: ItemKind, day: number, index: number, sale = false): Item {
  const base = { id: nextId++, kind, where: "box" as const, x: 0, y: 0 };
  if (kind === "veg" || kind === "special") {
    const shapes = sale ? CONFIG.veg.saleShapes : CONFIG.veg.shapes;
    const shape = kind === "special" ? specialFor(day) : shapes[Math.floor(seeded(day * 7919 + index * 104729)() * shapes.length)];
    const sp = kind === "special" ? specialFor(day) : null;
    const cells = shape.cells.map((c) => [c[0], c[1]]);
    const fresh = sp ? sp.freshDays : CONFIG.veg.freshDays;
    return {
      ...base,
      name: shape.name,
      color: shape.color,
      dark: sp ? sp.dark : false,
      art: shape.art,
      home: sp ? sp.home : CONFIG.veg.home,
      ...(sp && (sp as { any?: boolean }).any ? { any: true } : {}),
      cells,
      ...size(cells),
      left: fresh,
      max: fresh,
    };
  }
  const def = CONFIG.items[kind];
  const cells: number[][] = [];
  for (let y = 0; y < def.h; y++) for (let x = 0; x < def.w; x++) cells.push([x, y]);
  return { ...base, name: def.name, color: def.color, dark: def.dark, art: def.art, home: def.home, cells, w: def.w, h: def.h, left: def.lastsDays, max: def.lastsDays };
}

// One item of a kind, only to draw it (the order screen). It never enters the game.
export function sample(s: State, id: ItemKind): Item {
  const keep = nextId;
  const item = makeItem(id, s.cal, 0);
  nextId = keep;
  if (id === "veg") {
    const lime = CONFIG.veg.shapes[0];
    Object.assign(item, { name: lime.name, color: lime.color, art: lime.art, cells: lime.cells.map((c) => [c[0], c[1]]), w: 1, h: 1 });
  }
  return item;
}

function emptyOrder(): Order {
  return { water: 0, gas: 0, rice: 0, noodles: 0, sauce: 0, coffee: 0, eggs: 0, meat: 0, tofu: 0, veg: 0, special: 0 };
}

export function newGame(cal: number): State {
  const items: Item[] = [];
  for (const [kind, count] of Object.entries(CONFIG.firstDelivery)) {
    for (let i = 0; i < count; i++) items.push(makeItem(kind as ItemKind, kind === "special" ? cal - 1 : cal, i));
  }
  const s: State = {
    v: VERSION,
    solo: false,
    base: 2,
    done: false,
    day: 1,
    cal,
    streak: 0,
    best: 0,
    money: CONFIG.budget.start,
    water: CONFIG.tanks.water.startDays,
    gas: CONFIG.tanks.gas.startDays,
    items,
    order: emptyOrder(),
    orderConfirmed: false,
    delayed: { water: false, gas: false },
    rescueDay: -99,
    today: { spoiled: 0, out: [], gave: null, vote: null, streakBefore: 0 },
    alley: { stock: { ...CONFIG.alley.start }, neighbours: 0, tallies: { water: 0, rice: 0, gas: 0 }, held: 0, badges: 0 },
  };
  rollNeighbours(s);
  return s;
}

// Call after loading a saved game so new items do not reuse old ids.
export function restore(s: State) {
  nextId = Math.max(nextId, ...s.items.map((i) => i.id + 1));
  // Kitchens saved before the grids started small keep the size they had: the difference counts as rows already bought.
  if (s.base !== 2) {
    s.more = { fridge: (s.more?.fridge ?? 0) + 1, shelf: (s.more?.shelf ?? 0) + 1 };
    s.base = 2;
  }
}

// How big a grid is in this kitchen: the usual size plus the rows that were bought.
export function gridSize(s: State, grid: GridId): { cols: number; rows: number } {
  const g = CONFIG.grids[grid];
  return { cols: g.cols, rows: g.rows + (s.more?.[grid] ?? 0) };
}

// What the next extra row costs. Each one is dearer than the last.
export function expandPrice(s: State, grid: GridId): number {
  const p = CONFIG.expand.prices;
  return p[Math.min(s.more?.[grid] ?? 0, p.length - 1)];
}

// The money must be free, not already spent on today's order.
export function canExpand(s: State, grid: GridId): "yes" | "no-money" | "never" {
  if ((!s.solo && !CONFIG.expand.daily) || (s.more?.[grid] ?? 0) >= CONFIG.expand.max[grid]) return "never";
  return s.money - orderTotal(s) >= expandPrice(s, grid) ? "yes" : "no-money";
}

export function expand(s: State, grid: GridId): boolean {
  if (canExpand(s, grid) !== "yes") return false;
  s.money -= expandPrice(s, grid);
  s.more = { fridge: 0, shelf: 0, ...s.more };
  s.more[grid]++;
  return true;
}

// ---------- cutting in half ----------
// Produce, specials, eggs, pork and tofu can be cut in half to fit a gap. One square is the smallest piece.
// Sacks, bags and bottles (rice, noodles, fish sauce, coffee) stay whole.
const CUTTABLE = new Set<ItemKind>(["veg", "special", "eggs", "meat", "tofu"]);

export function canHalve(item: Item): boolean {
  if (!CUTTABLE.has(item.kind) || item.cells.length < 2) return false;
  // Eggs, pork and tofu split what is left in them, so they need at least two days to share.
  return item.kind === "veg" || item.kind === "special" || item.left >= 2;
}

// Cuts along the longer side. The first part stays where the item is, the second goes into the box.
export function halve(s: State, item: Item): Item | null {
  if (!canHalve(item)) return null;
  const wide = item.w >= item.h;
  const sorted = [...item.cells].sort((a, b) => (wide ? a[0] - b[0] || a[1] - b[1] : a[1] - b[1] || a[0] - b[0]));
  const cut = Math.floor(sorted.length / 2);
  const tidy = (cells: number[][]) => {
    const minX = Math.min(...cells.map((c) => c[0]));
    const minY = Math.min(...cells.map((c) => c[1]));
    return { cells: cells.map((c) => [c[0] - minX, c[1] - minY]), dx: minX, dy: minY };
  };
  const a = tidy(sorted.slice(0, cut));
  const b = tidy(sorted.slice(cut));
  const food = item.kind === "veg" || item.kind === "special";
  // Produce keeps its freshness in both pieces. Eggs, pork and tofu share the days that are left.
  const leftB = food ? item.left : Math.floor(item.left / 2);
  const maxB = food ? item.max : Math.max(1, Math.floor(item.max / 2));
  const piece: Item = {
    ...item,
    id: nextId++,
    cells: b.cells,
    ...size(b.cells),
    left: leftB,
    max: maxB,
    where: "box",
    x: 0,
    y: 0,
    ...(food ? { of: item.of ?? item.id } : {}),
  };
  if (food) item.of = item.of ?? item.id;
  else {
    item.left -= leftB;
    item.max = Math.max(1, item.max - maxB);
  }
  item.cells = a.cells;
  Object.assign(item, size(a.cells));
  item.x += a.dx;
  item.y += a.dy;
  s.items.push(piece);
  return piece;
}

export function canPlace(s: State, item: Item, grid: GridId, x: number, y: number): boolean {
  if (item.home !== grid && !item.any) return false;
  const { cols, rows } = gridSize(s, grid);
  const taken = new Set<string>();
  for (const o of s.items) {
    if (o.id === item.id || o.where !== grid) continue;
    for (const [cx, cy] of o.cells) taken.add(`${o.x + cx},${o.y + cy}`);
  }
  return item.cells.every(([cx, cy]) => {
    const px = x + cx;
    const py = y + cy;
    return px >= 0 && py >= 0 && px < cols && py < rows && !taken.has(`${px},${py}`);
  });
}

// How many days of produce are really usable, given that pieces spoil.
function vegDays(fresh: number[]): number {
  let days = 0;
  let eaten = 0;
  for (const f of [...fresh].sort((a, b) => a - b)) {
    if (f <= days) continue; // spoils before its turn
    if (++eaten === CONFIG.veg.perDay) {
      days++;
      eaten = 0;
    }
  }
  return days;
}

export function daysLeft(s: State, id: SupplyId, withOrder = false): number {
  const q = withOrder ? s.order[id] : 0;
  if (id === "water" || id === "gas") return q > 0 ? CONFIG.tanks[id].lastsDays : s[id];
  const mine = s.items.filter((i) => i.kind === id);
  if (id === "veg") return vegDays([...mine.map((i) => i.left), ...Array(q).fill(CONFIG.veg.freshDays)]);
  if (id === "special") return Math.max(0, ...mine.map((i) => i.left), q ? specialFor(s.cal).freshDays : 0);
  return mine.reduce((sum, i) => sum + i.left, 0) + q * CONFIG.items[id].lastsDays;
}

export function priceOf(s: State, id: SupplyId): number {
  if (id === "gas") {
    const ev = CONFIG.events[eventOf(s)] as { gasPrice?: number };
    return Math.round((CONFIG.tanks.gas.price * (ev.gasPrice ?? 1)) / 1000) * 1000;
  }
  if (id === "water") return CONFIG.tanks[id].price;
  if (id === "veg") return eventOf(s) === "sale" ? CONFIG.veg.price / 2 : CONFIG.veg.price;
  if (id === "special") return specialFor(s.cal).price;
  return CONFIG.items[id].price;
}

export function nameOf(id: SupplyId): string {
  if (id === "water" || id === "gas") return CONFIG.tanks[id].name;
  if (id === "special") return "Something special";
  return id === "veg" ? CONFIG.veg.name : CONFIG.items[id].name;
}

export function maxOf(id: SupplyId): number {
  return id === "water" || id === "gas" || id === "special" ? 1 : CONFIG.maxPerOrder;
}

export function orderTotal(s: State): number {
  return SUPPLY_ORDER.reduce((sum, id) => sum + s.order[id] * priceOf(s, id), 0);
}

export function canAdd(s: State, id: SupplyId): boolean {
  return s.order[id] < maxOf(id) && orderTotal(s) + priceOf(s, id) <= s.money;
}

export function boxCount(s: State): number {
  return s.items.filter((i) => i.where === "box").length;
}

// ---------- selling to a neighbour ----------

// What a neighbour pays for this item: a share of its price, less for what is already used up.
export function sellPrice(item: Item): number {
  const full =
    item.kind === "veg" ? CONFIG.veg.price : item.kind === "special" ? (CONFIG.specials.find((sp) => sp.name === item.name)?.price ?? 0) : CONFIG.items[item.kind].price;
  return Math.floor((full * CONFIG.sell.share * (item.left / item.max)) / 1000) * 1000;
}

// The item leaves the kitchen, the money can be spent on today's order.
export function sell(s: State, item: Item): number {
  const price = sellPrice(item);
  if (price <= 0 || !s.items.includes(item)) return 0;
  s.items = s.items.filter((i) => i !== item);
  s.money += price;
  return price;
}

// ---------- the alley ----------

// Neighbours are simulated for now: how many showed up and how they voted.
// They lean towards whatever the alley has least of.
function rollNeighbours(s: State) {
  const r = seeded(s.cal * 31337 + 5);
  s.alley.neighbours = 9 + Math.floor(r() * 12);
  const lowest = [...ALLEY_KINDS].sort((a, b) => s.alley.stock[a] - s.alley.stock[b])[0];
  for (const k of ALLEY_KINDS) s.alley.tallies[k] = 2 + Math.floor(r() * 5) + (k === lowest ? 2 : 0);
}

export function canGive(s: State, k: AlleyKind): boolean {
  return s.today.gave === null && daysLeft(s, k) >= 2;
}

// Give one day of your own supply to the alley. Once a day.
export function give(s: State, k: AlleyKind) {
  if (!canGive(s, k)) return;
  if (k === "rice") {
    const bag = s.items.filter((i) => i.kind === "rice").sort((a, b) => a.left - b.left)[0];
    bag.left--;
    if (bag.left <= 0) s.items = s.items.filter((i) => i !== bag);
  } else {
    s[k]--;
  }
  s.alley.stock[k] = Math.min(CONFIG.alley.cap, s.alley.stock[k] + CONFIG.alley.giveAdds);
  s.today.gave = k;
}

export function votesFor(s: State, k: AlleyKind): number {
  return s.alley.tallies[k] + (s.today.vote === k ? 1 : 0);
}

export function canRescue(s: State): boolean {
  return s.water <= 0 && s.alley.stock.water >= CONFIG.alley.rescueGives && s.day - s.rescueDay >= CONFIG.alley.rescueEveryDays;
}

// The alley lends you water and your streak survives.
export function rescue(s: State) {
  if (!canRescue(s)) return;
  s.water = CONFIG.alley.rescueGives;
  s.alley.stock.water -= CONFIG.alley.rescueGives;
  s.rescueDay = s.day;
  s.streak = s.today.streakBefore + 1;
  s.best = Math.max(s.best, s.streak);
  s.today.out = s.today.out.filter((id) => id !== "water");
}

// ---------- night surprises ----------

// Whether tonight brings a surprise, and which. The same night always gives the same answer.
export function surpriseFor(s: State): SurpriseId | null {
  const S = CONFIG.surprises;
  if (s.day < S.firstDay || (!s.solo && !S.daily)) return null;
  const chance = s.solo ? Math.min(S.maxChance, S.chance + (s.day - S.firstDay) * S.chancePerDay) : S.dailyChance;
  const r = seeded(s.cal * 6007 + (s.solo ? s.day * 131 : 0) + 11);
  if (r() >= chance) return null;
  const entries = Object.entries(S.kinds) as [SurpriseId, { weight: number }][];
  let roll = r() * entries.reduce((sum, [, k]) => sum + k.weight, 0);
  for (const [id, k] of entries) {
    roll -= k.weight;
    if (roll < 0) return id;
  }
  return null;
}

// Does it to the kitchen and writes down what happened. Returns true when a gift is to be put in the box.
// A surprise that finds nothing to touch simply does not happen.
function applySurprise(s: State, id: SurpriseId, report: Report): boolean {
  const k = CONFIG.surprises.kinds[id] as { days: number; money?: number; text?: string };
  const hit: Item[] = [];
  let text = "";
  if (k.money) {
    // Good luck: money for today's order.
    s.money += k.money;
    report.surprise = { id, text: t(k.text ?? "{money}").replace("{money}", `${k.money.toLocaleString("en-US")} ₫`), hitIds: [] };
    return false;
  }
  if (id === "ants") {
    // They find the fullest thing on the shelf.
    const target = s.items.filter((i) => i.where === "shelf").sort((a, b) => b.left - a.left || a.id - b.id)[0];
    if (!target) return false;
    hit.push(target);
    text = t`${t(target.name)} lost ${plural(k.days, "day")}.`;
  } else if (id === "blackout") {
    hit.push(...s.items.filter((i) => i.where === "fridge"));
    if (!hit.length) return false;
    text = t`Everything in the fridge lost ${plural(k.days, "day")}.`;
  } else if (id === "leak") {
    // It never takes the last day of water: a streak is not lost to bad luck.
    if (s.water <= k.days) return false;
    s.water -= k.days;
    report.waterBefore = s.water;
    text = t`The barrel lost ${plural(k.days, "day")} of water.`;
  }
  const ruined: string[] = [];
  for (const item of hit) {
    item.left -= k.days;
    report.extra[item.id] = (report.extra[item.id] ?? 0) + k.days;
    if (item.left > 0) continue;
    ruined.push(item.name);
    report.spoiledIds.push(item.id); // it fades out like spoiled food, but does not cost points
  }
  s.items = s.items.filter((i) => i.left > 0);
  // One thing, and it is finished: say only that. Otherwise add what did not survive.
  if (hit.length === 1 && ruined.length === 1) text = t`The ants got into this: ${t(ruined[0])}. It had to go.`;
  else if (ruined.length) text += " " + t`Thrown away: ${ruined.map((n) => t(n)).join(", ")}.`;
  report.surprise = { id, text, hitIds: hit.map((i) => i.id) };
  return id === "gift";
}

// ---------- score ----------

export function score(s: State) {
  const left = boxCount(s);
  const parts = [
    { label: t("Nothing ran out"), ok: s.today.out.length === 0 },
    { label: left ? t`Everything put away (${left} still in the box)` : t("Everything put away"), ok: left === 0 },
    { label: t("Nothing spoiled"), ok: s.today.spoiled === 0 },
    { label: t("Gave to the alley"), ok: s.today.gave !== null },
    { label: t("Something special at home"), ok: s.items.some((i) => i.kind === "special" && i.where !== "box") },
  ];
  return { parts, total: parts.filter((p) => p.ok).length * CONFIG.scorePerPart };
}

// ---------- the night ----------

// Use things up, spoil old produce, deliver the order, move the alley on.
// cal = the calendar day the kitchen wakes up on. Left out, it is simply the next one (solo kitchen).
export function nextDay(s: State, cal?: number): Report {
  const ev = eventOf(s);
  const was = s.cal;
  const report: Report = {
    nightEvent: ev,
    waterBefore: 0,
    gasBefore: 0,
    delivered: [],
    delayed: [],
    lost: [],
    spoiled: 0,
    spoiledIds: [],
    usedUp: [],
    dinner: [],
    surprise: null,
    eventText: "",
    extra: {},
    noGas: s.gas <= 0,
    out: [],
    waterOut: false,
    streakBefore: s.streak,
    alleyWinner: "water",
    alleyBadge: false,
  };

  // 1. Whatever is still in the box is gone.
  report.lost = s.items.filter((i) => i.where === "box").map((i) => i.name);
  s.items = s.items.filter((i) => i.where !== "box");

  // 2. Pay for the order, get tomorrow's money.
  const rest = s.money - orderTotal(s);
  s.money = (CONFIG.budget.carryOver ? rest : 0) + CONFIG.budget.perDay;

  // 3. One day of use (events can double it).
  s.water = Math.max(0, s.water - (ev === "heat" ? 2 : 1));
  s.gas = Math.max(0, s.gas - 1);
  report.waterBefore = s.water;
  report.gasBefore = s.gas;

  for (let round = 0; round < (ev === "guests" ? 2 : 1); round++) {
    for (const kind of Object.keys(CONFIG.items) as (keyof typeof CONFIG.items)[]) {
      if (round > 0 && kind !== "rice" && kind !== "eggs" && kind !== "coffee") continue; // guests double only rice, eggs and coffee
      const open = s.items.filter((i) => i.kind === kind).sort((a, b) => a.left - b.left)[0];
      if (!open) continue;
      if (round === 0) report.dinner.push(open.name);
      open.left--;
      if (round > 0) report.extra[open.id] = 1;
      if (open.left <= 0) {
        s.items = s.items.filter((i) => i !== open);
        report.usedUp.push(open.name);
      }
    }
  }

  // Pieces cut from one whole count as that one whole: they are eaten on the same night.
  const whole = (i: Item) => i.of ?? i.id;
  const veg = s.items.filter((i) => i.kind === "veg").sort((a, b) => a.left - b.left || whole(a) - whole(b));
  const eatenWholes = [...new Set(veg.map(whole))].slice(0, CONFIG.veg.perDay);
  const eaten = veg.filter((v) => eatenWholes.includes(whole(v)));
  report.dinner.push(...eatenWholes.map((w) => veg.find((v) => whole(v) === w)!.name));
  s.items = s.items.filter((i) => !eaten.includes(i));
  const spoiledWholes = new Set<number>();
  for (const v of veg.filter((x) => !eaten.includes(x))) {
    v.left -= ev === "power" ? 2 : 1;
    if (ev === "power") report.extra[v.id] = 1;
    if (v.left <= 0) {
      s.items = s.items.filter((i) => i !== v);
      if (!spoiledWholes.has(whole(v))) report.spoiled++;
      spoiledWholes.add(whole(v));
      report.spoiledIds.push(v.id);
    }
  }

  // A special is enjoyed a little every day until it is finished.
  const named = new Set<number>();
  for (const sp of s.items.filter((i) => i.kind === "special")) {
    if (!named.has(sp.of ?? sp.id)) report.dinner.push(sp.name);
    named.add(sp.of ?? sp.id);
    sp.left--;
  }
  s.items = s.items.filter((i) => i.kind !== "special" || i.left > 0);

  // What the event did, said plainly, so the morning can explain it.
  if (ev === "heat") report.eventText = t("The barrel lost two days of water instead of one.");
  if (ev === "guests") report.eventText = t("Rice, eggs and coffee went twice as fast.");
  if (ev === "power") {
    const hit = [...new Set(veg.filter((x) => !eaten.includes(x)).map((v) => v.name))];
    report.eventText = hit.length ? t`Lost an extra day in the warm fridge: ${listOf(hit.length > 3 ? [...hit.slice(0, 3).map((n) => t(n)), t`${hit.length - 3} more`] : hit.map((n) => t(n)))}.` : t("There was no produce in the fridge to lose.");
  }

  // A night surprise, after dinner and before the delivery.
  const surprise = surpriseFor(s);
  const gift = surprise ? applySurprise(s, surprise, report) : false;

  // 4. Delivery. First what the rain held up yesterday, then today's order.
  s.day++;
  s.cal = cal ?? s.cal + 1;
  s.done = false;
  if (gift) {
    const g = makeItem("veg", s.cal, 97);
    s.items.push(g);
    report.surprise!.text = t`${t(g.name)} from next door. It is in the box.`;
    report.surprise!.hitIds.push(g.id);
  }
  for (const id of ["water", "gas"] as const) {
    if (!s.delayed[id]) continue;
    s.delayed[id] = false;
    s[id] = CONFIG.tanks[id].lastsDays;
    report.delivered.push({ name: nameOf(id), count: 1 });
  }
  for (const id of SUPPLY_ORDER) {
    const count = s.order[id];
    if (!count) continue;
    if (id === "water" || id === "gas") {
      if (ev === "rain") {
        s.delayed[id] = true;
        report.delayed.push(nameOf(id));
        continue;
      }
      s[id] = CONFIG.tanks[id].lastsDays;
    } else {
      for (let i = 0; i < count; i++) s.items.push(makeItem(id, id === "special" ? was : s.cal, i, ev === "sale"));
    }
    report.delivered.push({ name: id === "special" ? specialFor(was).name : nameOf(id), count });
  }
  s.order = emptyOrder();
  s.orderConfirmed = false;

  // 5. What is missing this morning.
  report.out = SUPPLY_ORDER.filter((id) => id !== "special" && daysLeft(s, id) <= 0);
  report.waterOut = s.water <= 0;
  s.streak = report.waterOut ? 0 : s.streak + 1;
  s.best = Math.max(s.best, s.streak);

  // 6. The alley: the vote winner is ordered, everything is used a little.
  const A = CONFIG.alley;
  report.alleyWinner = [...ALLEY_KINDS].sort((a, b) => votesFor(s, b) - votesFor(s, a))[0];
  const r = seeded(s.cal * 4421 + 3);
  for (const k of ALLEY_KINDS) {
    const add = Math.floor(r() * (A.neighboursAdd + 1)) + (k === report.alleyWinner ? A.voteAdds : 0);
    s.alley.stock[k] = Math.max(0, Math.min(A.cap, s.alley.stock[k] - A.dailyUse + add));
  }
  s.alley.held = ALLEY_KINDS.every((k) => s.alley.stock[k] > 0) ? s.alley.held + 1 : 0;
  if (s.alley.held >= A.weekGoal) {
    s.alley.held = 0;
    s.alley.badges++;
    report.alleyBadge = true;
  }

  s.today = { spoiled: report.spoiled, out: report.out, gave: null, vote: null, streakBefore: report.streakBefore };
  rollNeighbours(s);
  return report;
}

// What each square of a shared result stands for, in the order score() lists the parts.
export const SCORE_LABELS = ["Nothing ran out", "Everything put away", "Nothing spoiled", "Gave to the alley", "Something special at home"];

// The shared result as text: one line per part, so a reader who has not played still understands it.
// `br` is the line break: Reddit comments need two spaces before a new line.
export function shareText(cal: number, day: number, total: number, parts: boolean[], streak: number, br = "\n"): string {
  const lines = parts.map((ok, i) => `${ok ? "🟩" : "⬜"} ${SCORE_LABELS[i] ?? ""}`.trim());
  const tail = streak > 0 ? `${br}${br}💧 ${streak} day streak` : "";
  return `Hẻm #${cal} · ${total}/100 · day ${day} of my kitchen${br}${br}${lines.join(br)}${tail}`;
}
