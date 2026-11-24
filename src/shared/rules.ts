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
const GRID_LIST: GridId[] = ["fridge", "shelf"];

export interface Item {
  id: number;
  kind: ItemKind;
  name: string;
  color: string;
  dark: boolean;
  art: string; // which drawing it gets
  home: GridId; // where it is allowed to go
  any?: boolean; // keeps anywhere: the fridge and the shelf are both fine
  cells: number[][]; // [col, row] squares the item covers
  w: number;
  h: number;
  left: number; // uses left (rice, eggs, coffee) or fresh nights left (veg)
  max: number;
  where: "box" | GridId;
  x: number;
  y: number;
  got?: number; // the day it arrived. Only what arrived today can go back into the box.
  gift?: number; // a present from next door, still wrapped: which note came with it (CONFIG.gift.notes). Gone once it is put away.
  record?: string; // the present is a vinyl record: which soundtrack it opens (CONFIG.music.records). It never goes into a grid.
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
  wide?: boolean; // the last upgrade: one more column for the fridge and the shelf (CONFIG.expand.wide)
  records?: string[]; // soundtracks opened by records from next door (CONFIG.music.records), by id. They stay for good.
  fresh?: { id: string; day: number }; // the keepsake earned most recently and the day it came: shown as new that day
  total?: number; // every finished day's score added up
  from?: { day: number; total: number }; // solo: the day and the total it started from, so its record counts only what was played in solo
  top?: number; // the best single day
  feastDay?: number; // the day of the last family feast
  moments?: number[]; // which of the cat scenes the family has seen at dinner
  dinnerDay?: number; // the day whose dinner has already been shown (it plays when the day is finished, not again in the morning)
  catNew?: number; // a new cat moment seen at that dinner, told the next morning
  catFood?: boolean; // the kitchen has been given its first cat food (kitchens saved before cat food get some once)
  had?: Record<string, number>; // the last day each special was at home, so the family remembers what they had
  produce?: Record<string, number>; // produce in tomorrow's order, by name ("Greens": 2)
  big?: { water?: boolean; gas?: boolean }; // the bigger barrel and canister from Upgrades
  decor?: Record<string, string>; // what stands in the living room now, by kind ("plant": "monstera")
  decorOwned?: string[]; // every variant ever bought, as "plant.monstera": switching back to one is free
  joy?: Joy; // how happy each one in the family is (missing in kitchens saved before it existed: everyone at the start value)
  dry?: number; // mornings in a row with no water (see CONFIG.danger)
  hunger?: number; // nights in a row with nothing to eat
  catsHungry?: number; // mornings in a row the cats had no food
  catsAway?: boolean; // the cats went to live with the neighbours until there is cat food again
  keeps?: string[]; // keepsakes earned for long water streaks (CONFIG.keepsakes), by id. They stay for good.
  tasted?: string[]; // every special the family ever had at home, by name (the album)
  perfect?: number; // 100-point days in a row, up to yesterday
  perfectBest?: number; // the longest such run
  birthdays?: number; // solo: birthdays kept with a feast
  giftCal?: number; // the calendar day of the last present from next door (they are rare, see CONFIG.gift)
  exact?: number; // exact orders in a row, up to this morning (see CONFIG.exact)
  exactBest?: number; // the longest such run
  gone?: "water" | "food"; // the family could not go on: this kitchen is over (the farewell shows until a new one starts)
  // Hardcore (solo only, chosen from day 51, for good): a heat wave, and the alley keeps its water. The barrel runs dry a day
  // sooner and the first morning without water ends the kitchen. since = the day it began; the rewind can be used from day
  // `ready` on (it comes back 30 days after it was used, and there is never more than one).
  hard?: { since: number; ready: number };
  back?: State; // hardcore: this kitchen as it was this morning, for the rewind
  hardOffered?: boolean; // solo: hardcore has been offered once (after that it waits in Settings)
  skull?: number; // the Smoking skeleton earned in hardcore: 1 bronze frame (30 days), 2 silver (60), 3 gold (90). It stays.
  // What happened this morning and what you did today (feeds the score).
  today: {
    spoiled: number;
    out: SupplyId[];
    again?: boolean; // some food or cat food that ran out today had also run out yesterday
    noted?: boolean; // this finished day has been counted for the achievements (once per day)
    gave: AlleyKind | null;
    vote: AlleyKind | null;
    streakBefore: number;
    ms?: number; // solo: how long this day has been played, in milliseconds
    fast?: number; // solo: the day was finished and this much was paid for its speed (0 = too slow for a bonus)
    rows?: string[]; // full rows already paid today, as "fridge0", "shelf1"
    visitor?: "in" | "no"; // the old man knocked today: invited to dinner, or not today
    sold?: boolean; // something was sold today (an exact order never needs that)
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
  wentOff?: string[]; // opened and left on the shelf all day: thrown away
  openedIds?: number[]; // opened last night and standing on the shelf: they must go to the fridge today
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
  myVote: AlleyKind | null; // what the player voted for yesterday
  voteBonus: number; // money paid for voting with the majority
  joyBefore: Joy; // the family's happiness before the night
  joyBonus: number; // money for a fully happy family
  feast: boolean; // last night was a family feast: nothing was taken from the kitchen
  ate: boolean; // the family had something to eat last night
  visitorGift: number; // the old man ate with the family and left this under his bowl (0 = he did not come)
  gone: "water" | "food" | null; // the family could not go on: the game is over
  catsLeft: boolean; // the cats went to the neighbours this morning
  catsBack: boolean; // the cats came home this morning
  keepsake: string | null; // the water streak reached a milestone this morning: the name of the gift for the living room
  keepsakeId?: string; // and its id (CONFIG.keepsakes), so the morning report can show it in the room
  skull?: number; // hardcore: the Smoking skeleton came this morning, or got a better frame (1 bronze, 2 silver, 3 gold)
  birthday: Person | null; // solo: yesterday was this one's birthday and the family feasted
  birthdayGift: number; // the envelope that came with it
  exact: number; // yesterday's order was exact: how many in a row that makes (0 = it was not)
  exactBonus: number; // money paid for it
}

// ---------- the family's happiness ----------

export type Member = "dad" | "mum" | "kid" | "cats";
export type Joy = Record<Member, number>;
export const MEMBERS: Member[] = ["dad", "mum", "kid", "cats"];
// What each person feels like today: a supply, or one kind of produce by name. It changes every day,
// the same for every player on the same calendar day, and never the same thing two days in a row.
// A name twice in a list comes up more often (dad mostly wants his coffee).
export type Person = Exclude<Member, "cats">;
export const PEOPLE: Person[] = ["dad", "mum", "kid"];
export const CRAVINGS: Record<Person, string[]> = {
  dad: ["coffee", "beer", "chips", "coffee", "meat", "beer"],
  mum: ["Greens", "wine", "Dragon fruit", "tofu", "Coconut", "Greens"],
  kid: ["noodles", "crackers", "meat", "Grapes", "eggs", "Banana", "noodles"],
};
export function cravingFor(cal: number, m: Person): string {
  const pool = CRAVINGS[m];
  const salt = { dad: 11, mum: 23, kid: 37 }[m];
  let prev = "";
  let want = "";
  // Walk a few days forward so "not the same as yesterday" uses what yesterday really was.
  for (let d = cal - 6; d <= cal; d++) {
    let i = Math.floor(seeded(d * 131 + salt)() * pool.length);
    if (pool[i] === prev) i = (i + 1) % pool.length;
    if (pool[i] === prev) i = (i + 1) % pool.length;
    want = pool[i];
    prev = want;
  }
  return want;
}
// On the very first day they want something the first delivery brings, so nobody can be let down before the first order.
// (Eggs, not noodles: the first delivery has no noodles, see firstDelivery in config.)
const FIRST_WANT: Record<Person, string> = { dad: "coffee", mum: "Greens", kid: "eggs" };
export const wantToday = (s: State, m: Person) => (s.day <= 1 ? FIRST_WANT[m] : cravingFor(s.cal, m));
// Is it in the kitchen right now? (In the box does not count: it is not unpacked.) Cold beer, the special, counts as beer.
export function hasCraving(s: State, m: Person): boolean {
  const want = wantToday(s, m);
  if (produceDef(want)) return s.items.some((i) => i.kind === "veg" && i.name === want && i.where !== "box");
  if (want === "beer" && s.items.some((i) => i.kind === "special" && i.name === "Cold beer" && i.where !== "box")) return true;
  return daysLeft(s, want as SupplyId) > 0;
}
export const cravingName = (want: string) => (produceDef(want) ? want : nameOf(want as SupplyId));
// What counts as a meal: anything the family can eat for dinner (not coffee, sauce, drinks or snacks).
const FOOD = new Set<string>(["rice", "noodles", "eggs", "meat", "tofu"]);
export const foodAtHome = (s: State) => s.items.some((i) => FOOD.has(i.kind) || i.kind === "veg" || (i.kind === "special" && !i.record));

// How close the family is to the end: 0 = fine, 1 = a warning, 2 = the last warning.
export function danger(s: State): { water: 0 | 1 | 2; food: 0 | 1 | 2 } {
  const X = CONFIG.danger;
  const dry = s.water > 0 ? 0 : (s.dry ?? 0);
  const hunger = foodAtHome(s) ? 0 : (s.hunger ?? 0);
  return {
    water: dry >= X.dryEnd - 1 ? 2 : dry >= X.dryWarn ? 1 : 0,
    food: hunger >= X.hungerEnd - 1 ? 2 : hunger >= X.hungerWarn ? 1 : 0,
  };
}

// The old man knocks on some days, the same days for everyone: never early on, never when guests are coming.
export function visitorFor(s: State): boolean {
  const V = CONFIG.visitor;
  if (s.day < V.fromDay || eventOf(s) === "guests" || s.feastDay === s.day) return false;
  // Once every `every` days of the calendar, nudged a day or two either way so it does not feel like clockwork.
  const block = Math.floor(s.cal / V.every);
  return s.cal === block * V.every + 2 + Math.floor(seeded(block * 613 + 5)() * (V.every - 4));
}

export const catsFed = (s: State) => daysLeft(s, "kibble") > 0 && daysLeft(s, "catfood") > 0;

export function joyOf(s: State): Joy {
  const v = CONFIG.joy.start;
  return s.joy ?? { dad: v, mum: v, kid: v, cats: v };
}

// What the day just played does to everyone's happiness. Read before the night changes anything.
export function joyAfter(s: State): Joy {
  const J = CONFIG.joy;
  const now = joyOf(s);
  if (s.feastDay === s.day) return { dad: J.max, mum: J.max, kid: J.max, cats: J.max };
  const out = s.today.out;
  const missing = out.filter((id) => id !== "water" && id !== "gas" && id !== "kibble" && id !== "catfood").length;
  const treat = s.items.some((i) => i.kind === "special" && i.where !== "box");
  const people = (treat ? 1 : 0) - Math.min(missing, 2) - (s.water <= 0 ? 1 : 0) - (s.gas <= 0 ? 1 : 0);
  const clamp = (n: number) => Math.max(0, Math.min(J.max, n));
  const next = { ...now };
  // What they crave, at home: happier. Not at home: sadder. So a well-stocked kitchen lifts them even without a special.
  for (const m of ["dad", "mum", "kid"] as const) next[m] = clamp(now[m] + people + (hasCraving(s, m) ? 1 : -1));
  const treats = s.items.some((i) => i.kind === "treats" && i.where !== "box");
  next.cats = clamp(now.cats + (out.includes("kibble") || out.includes("catfood") ? -2 : treats ? 2 : 1));
  return next;
}
// Nice to have, never "ran out": today's special, the cat treats, drinks and snacks.
export const OPTIONAL = new Set<SupplyId>(["special", "treats", "beer", "wine", "chips", "crackers"]);
export const fullyHappy = (j: Joy) => MEMBERS.every((m) => j[m] >= CONFIG.joy.max);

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

// When the next calendar day starts, in milliseconds: one moment for the whole world.
export function nextDayAt(cal: number): number {
  return Date.parse(`${CONFIG.calendar.epoch}T00:00:00Z`) + CONFIG.calendar.newDayUtcHour * 3_600_000 + cal * 86_400_000;
}

// How the rest of the alley did today, when the neighbours are simulated (outside Reddit, or the solo game):
// their average score and how many of a hundred had a perfect day. The same numbers all day.
export function simulatedDay(cal: number): { average: number; perfect: number } {
  const r = seeded(cal * 2749 + 7);
  return { average: 62 + Math.floor(r() * 22), perfect: 12 + Math.floor(r() * 26) };
}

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

// The special of the day depends only on the day number. Every one comes round once in each round of CONFIG.specials.length days.
// The step from one day to the next (5) must share no factor with that count, or some specials would never come.
// One marked `rare` sits out every second round: the next one in the list takes its day (never yesterday's or tomorrow's).
export function specialFor(day: number): Special {
  const n = CONFIG.specials.length;
  const d = Math.max(0, day);
  const round = Math.floor(d / n);
  let i = (d * 5 + round) % n;
  if ((CONFIG.specials[i] as { rare?: boolean }).rare && round % 2) i = (i + 1) % n;
  return CONFIG.specials[i];
}

function size(cells: number[][]) {
  return { w: Math.max(...cells.map((c) => c[0])) + 1, h: Math.max(...cells.map((c) => c[1])) + 1 };
}

// ---------- produce ----------

export const PRODUCE = CONFIG.veg.shapes;
export type Produce = (typeof PRODUCE)[number];
export const produceDef = (name: string): Produce | undefined => PRODUCE.find((p) => p.name === name);
// On a market sale day every kind costs half (rounded to whole thousands, at least 1,000).
export function producePrice(s: State, name: string): number {
  const p = produceDef(name)?.price ?? 0;
  return eventOf(s) === "sale" ? Math.max(1000, Math.round(p / 2000) * 1000) : p;
}
export const produceCount = (s: State, name: string) => s.produce?.[name] ?? 0;
export function canAddProduce(s: State, name: string): boolean {
  return produceCount(s, name) < CONFIG.maxPerOrder && orderTotal(s) + producePrice(s, name) <= s.money;
}
export function addProduce(s: State, name: string, n = 1) {
  s.produce = { ...s.produce, [name]: Math.max(0, produceCount(s, name) + n) };
}

// For "special", day = the day it was on offer. For produce, name = which kind
// (left out: a kind picked by the day, for a neighbour's gift).
function makeItem(kind: ItemKind, day: number, index: number, name?: string): Item {
  const base = { id: nextId++, kind, where: "box" as const, x: 0, y: 0 };
  if (kind === "veg" || kind === "special") {
    const veg = kind === "veg" ? (produceDef(name ?? "") ?? PRODUCE[Math.floor(seeded(day * 7919 + index * 104729)() * PRODUCE.length)]) : null;
    const sp = kind === "special" ? ((CONFIG.specials as readonly Special[]).find((x) => x.name === name) ?? specialFor(day)) : null; // name = this very special (a present), else the one on offer that day
    const shape = sp ?? veg!;
    const cells = shape.cells.map((c) => [c[0], c[1]]);
    const fresh = sp ? sp.freshDays : veg!.freshDays;
    return {
      ...base,
      name: shape.name,
      color: shape.color,
      dark: sp ? sp.dark : !!(veg as { dark?: boolean }).dark,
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

// One item of a kind, only to draw it (the order screen). It never enters the game. name = which produce.
export function sample(s: State, id: ItemKind, name?: string): Item {
  const keep = nextId;
  const item = makeItem(id, s.cal, 0, name);
  nextId = keep;
  return item;
}

// A vinyl record from next door, wrapped like any present. It is not food and fits nowhere: trying to put it away
// opens it (see takeRecord).
function makeRecord(style: string): Item {
  return { id: nextId++, kind: "special", name: CONFIG.gift.record.name, color: "#2B2B31", dark: true, art: "vinyl", home: "shelf", cells: [[0, 0], [1, 0], [0, 1], [1, 1]], w: 2, h: 2, left: 1, max: 1, where: "box", x: 0, y: 0, gift: 0, record: style };
}
// The record leaves the kitchen and its soundtrack is open from now on. Gives the id of the soundtrack.
export function takeRecord(s: State, item: Item): string | null {
  if (!item.record || !s.items.includes(item)) return null;
  s.items = s.items.filter((i) => i !== item);
  if (!s.records?.includes(item.record)) s.records = [...(s.records ?? []), item.record];
  return item.record;
}
// The soundtracks that are still locked in this kitchen.
export const recordsLeft = (s: State) => CONFIG.music.records.filter((id) => !s.records?.includes(id));
// Which card comes with a present: a card about sweets only with something sweet.
function giftNoteFor(inside: string, roll: number): number {
  const sweet = (CONFIG.gift.sweets as readonly string[]).includes(inside);
  const fits = CONFIG.gift.notes.map((n, i) => (sweet || !(n as { sweet?: boolean }).sweet ? i : -1)).filter((i) => i >= 0);
  return fits[Math.floor(roll * fits.length)] ?? 0;
}

function emptyOrder(): Order {
  return { water: 0, gas: 0, rice: 0, noodles: 0, sauce: 0, coffee: 0, eggs: 0, meat: 0, tofu: 0, kibble: 0, catfood: 0, treats: 0, beer: 0, wine: 0, chips: 0, crackers: 0, veg: 0, special: 0 };
}

export function newGame(cal: number): State {
  const items: Item[] = [];
  // The first delivery's special is yesterday's, unless that one is too big for the first fridge (more than two
  // squares): then the last small one before it.
  let spDay = cal - 1;
  while (spDay > cal - 8 && specialFor(spDay).cells.length > 2) spDay--; // small enough for the first fridge
  for (const [kind, count] of Object.entries(CONFIG.firstDelivery)) {
    for (let i = 0; i < count; i++) items.push(makeItem(kind as ItemKind, kind === "special" ? spDay : cal, i));
  }
  CONFIG.firstProduce.forEach((name, i) => items.push(makeItem("veg", cal, i, name)));
  for (const i of items) i.got = 1;
  const s: State = {
    v: VERSION,
    solo: false,
    base: 4,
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
    catFood: true,
    today: { spoiled: 0, out: [], gave: null, vote: null, streakBefore: 0 },
    alley: { stock: { ...CONFIG.alley.start }, neighbours: 0, tallies: { water: 0, rice: 0, gas: 0 }, held: 0, badges: 0 },
  };
  rollNeighbours(s);
  return s;
}

// A new kitchen keeps what the family collected in the old one: the record, the living room, the keepsakes,
// the cat moments and the specials they tasted. Money, supplies and upgrades of the kitchen start again.
export function carryOver(from: State, to: State) {
  to.best = Math.max(from.best, from.streak);
  to.perfectBest = from.perfectBest;
  to.exactBest = from.exactBest;
  to.birthdays = from.birthdays;
  if (from.decor) to.decor = { ...from.decor };
  if (from.decorOwned) to.decorOwned = [...from.decorOwned];
  if (from.keeps) to.keeps = [...from.keeps];
  if (from.moments) to.moments = [...from.moments];
  if (from.tasted) to.tasted = [...from.tasted];
  if (from.records) to.records = [...from.records];
  if (from.skull) to.skull = Math.max(from.skull, to.skull ?? 0);
}

// Call after loading a saved game so new items do not reuse old ids.
export function restore(s: State) {
  nextId = Math.max(nextId, ...s.items.map((i) => i.id + 1));
  s.order = { ...emptyOrder(), ...s.order }; // supplies added since the game was saved start at 0
  // Saved before produce was bought kind by kind: a produce order becomes that many bunches of greens.
  if (s.order.veg) {
    addProduce(s, "Greens", s.order.veg);
    s.order.veg = 0;
  }
  // A present saved with the card about sweets on something that is not sweet (an avocado) gets a card that fits.
  for (const i of s.items) {
    if (i.gift === undefined || i.record) continue;
    if ((CONFIG.gift.notes[i.gift] as { sweet?: boolean } | undefined)?.sweet && !(CONFIG.gift.sweets as readonly string[]).includes(i.name)) i.gift = giftNoteFor(i.name, 0.5);
  }
  // A kitchen saved before the cats needed feeding finds a first bag and pack in the box.
  if (!s.catFood) {
    s.items.push(makeItem("kibble", s.cal, 0), makeItem("catfood", s.cal, 0));
    s.catFood = true;
  }
  // Kitchens saved before the grids started small keep the size they had: the difference counts as rows already bought.
  if (s.base === undefined || s.base < 2) {
    s.more = { fridge: (s.more?.fridge ?? 0) + 1, shelf: (s.more?.shelf ?? 0) + 1 };
    s.base = 2;
  }
  // Since base 3 the shelf starts a row taller. A shelf row bought before counts as that row, so the kitchen keeps
  // its size; a kitchen that had bought none simply gets the taller start.
  if (s.base === 2) {
    s.more = { fridge: s.more?.fridge ?? 0, shelf: Math.max(0, (s.more?.shelf ?? 0) - 1) };
    s.base = 3;
  }
  // Since base 4 the shelf starts with two rows again. A kitchen saved with the taller start keeps its size:
  // that row counts as one already bought.
  if (s.base === 3) {
    s.more = { fridge: s.more?.fridge ?? 0, shelf: (s.more?.shelf ?? 0) + 1 };
    s.base = 4;
  }
}

// How big a grid is in this kitchen: the usual size plus the rows that were bought.
export function gridSize(s: State, grid: GridId): { cols: number; rows: number } {
  const g = CONFIG.grids[grid];
  return { cols: g.cols + (s.wide ? CONFIG.expand.wide.cols : 0), rows: g.rows + (s.more?.[grid] ?? 0) };
}

// The last upgrade: one more column for the fridge and the shelf together, once both are as tall as they get.
export function canWide(s: State): "yes" | "no-money" | "locked" | "done" | "never" {
  if (!s.solo && !CONFIG.expand.daily) return "never";
  if (s.wide) return "done";
  if (GRID_LIST.some((g) => (s.more?.[g] ?? 0) < CONFIG.expand.max[g])) return "locked";
  return s.money - orderTotal(s) >= CONFIG.expand.wide.price ? "yes" : "no-money";
}
export function buyWide(s: State): boolean {
  if (canWide(s) !== "yes") return false;
  s.money -= CONFIG.expand.wide.price;
  s.wide = true;
  return true;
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

// The barrel or canister this kitchen has: the usual one, or the bigger one once it is bought.
// In hardcore the heat wave drinks a day more from every barrel.
export function tank(s: State, id: "water" | "gas"): { size: number; lastsDays: number; price: number; unit: string } {
  const t = CONFIG.tanks[id];
  const one = s.big?.[id] ? { ...t, ...t.big } : t;
  return s.hard && id === "water" ? { ...one, lastsDays: one.lastsDays - CONFIG.hardcore.heatDays } : one;
}

// ---------- hardcore ----------
export const canGoHard = (s: State) => s.solo && !s.hard && !s.gone && s.day >= CONFIG.hardcore.fromDay;
export function goHard(s: State) {
  if (!canGoHard(s)) return;
  // The water in the barrel stays the same: in the heat it is simply fewer days.
  const was = tank(s, "water").lastsDays;
  s.hard = { since: s.day, ready: s.day };
  if (s.water > 1) s.water = Math.max(1, Math.floor((s.water * tank(s, "water").lastsDays) / was));
  s.back = morningOf(s);
}
// Days played in hardcore, and whether the rewind is there now.
export const hardDays = (s: State) => (s.hard ? s.day - s.hard.since : 0);
export const canRewind = (s: State) => !!s.hard && !!s.back && s.day >= s.hard.ready;
// This kitchen as it is now, kept for a rewind (without the one kept before it).
export function morningOf(s: State): State {
  const { back: _old, ...rest } = s;
  return JSON.parse(JSON.stringify(rest)) as State;
}
// Back to the morning of the day that went wrong. The rewind is gone until 30 days later; what was earned stays.
export function rewind(s: State): State | null {
  if (!canRewind(s)) return null;
  const r = JSON.parse(JSON.stringify(s.back)) as State;
  r.hard = { since: s.hard!.since, ready: r.day + CONFIG.hardcore.rewindEvery };
  r.skull = Math.max(r.skull ?? 0, s.skull ?? 0);
  r.best = Math.max(r.best, s.best);
  r.back = morningOf(r);
  return r;
}

export function canBig(s: State, id: "water" | "gas"): "yes" | "no-money" | "never" {
  if (s.big?.[id]) return "never";
  return s.money - orderTotal(s) >= CONFIG.tanks[id].big.cost ? "yes" : "no-money";
}

// The new one comes empty of extras: what is in the old one is poured over, the next refill fills it up.
export function buyBig(s: State, id: "water" | "gas"): boolean {
  if (canBig(s, id) !== "yes") return false;
  s.money -= CONFIG.tanks[id].big.cost;
  s.big = { ...s.big, [id]: true };
  return true;
}

// ---------- the living room ----------
export type DecorSlot = keyof typeof CONFIG.decor;
export const DECOR_SLOTS = Object.keys(CONFIG.decor) as DecorSlot[];
export const decorOptions = (slot: DecorSlot) => CONFIG.decor[slot].options as Record<string, { name: string; price: number; earned?: boolean }>;
// What a player sees for a slot: everything for sale, and what can only be earned once it has been.
export const decorShown = (s: State, slot: DecorSlot) => Object.fromEntries(Object.entries(decorOptions(slot)).filter(([v, d]) => !d.earned || ownsDecor(s, slot, v)));
export const ownsDecor = (s: State, slot: DecorSlot, v: string) => !!s.decorOwned?.includes(`${slot}.${v}`);

// Put a variant into the room. One already bought costs nothing; a new one is paid from the free money.
export function setDecor(s: State, slot: DecorSlot, v: string): "set" | "bought" | "no-money" {
  const def = decorOptions(slot)[v];
  if (!def) return "no-money";
  if (def.earned && !ownsDecor(s, slot, v)) return "no-money"; // earned, never sold
  if (!ownsDecor(s, slot, v)) {
    if (s.money - orderTotal(s) < def.price) return "no-money";
    s.money -= def.price;
    s.decorOwned = [...(s.decorOwned ?? []), `${slot}.${v}`];
    s.decor = { ...s.decor, [slot]: v };
    return "bought";
  }
  s.decor = { ...s.decor, [slot]: v };
  return "set";
}

// Take a thing out of the room again. It stays bought: putting it back is free.
export function clearDecor(s: State, slot: DecorSlot) {
  const { [slot]: _gone, ...rest } = s.decor ?? {};
  s.decor = rest;
}

// ---------- shrinking as it is used ----------
// Only things that really come in pieces get smaller as they are used: eggs, pork, tofu, packs of noodles,
// and the specials marked "shrinks" (mangoes, fish, avocados, cans of beer). At half used, half the squares,
// down to one square. Sacks, bottles, tins and bags (rice, fish sauce, coffee, milk, peanuts) keep their size.
// The price a neighbour pays still follows what is left (see sellPrice), so nothing is gained by it.
const SHRINKS = new Set<ItemKind>(["eggs", "meat", "tofu", "noodles"]);

function fullCells(item: Item): number {
  if (item.kind === "special") return CONFIG.specials.find((sp) => sp.name === item.name)?.cells.length ?? item.cells.length;
  if (item.kind === "veg") return item.cells.length;
  return CONFIG.items[item.kind].w * CONFIG.items[item.kind].h;
}

// A piece of produce loses its last n squares (one square is one portion). Every shape is listed so that
// taking squares off the end keeps it in one piece.
function bite(item: Item, n: number) {
  const keep = item.cells.slice(0, item.cells.length - n);
  const minX = Math.min(...keep.map((c) => c[0]));
  const minY = Math.min(...keep.map((c) => c[1]));
  item.cells = keep.map((c) => [c[0] - minX, c[1] - minY]);
  Object.assign(item, size(item.cells));
  item.x += minX;
  item.y += minY;
}

// Keeps the first half of the squares, split along the longer side. If that half would fall apart (squares
// touching only at a corner, like the cake with one tier on top), the half from the other row is kept instead.
function halfShape(item: Item) {
  const wide = item.w >= item.h;
  const half = (dir: 1 | -1) =>
    [...item.cells].sort((a, b) => (wide ? a[0] - b[0] || dir * (a[1] - b[1]) : a[1] - b[1] || dir * (a[0] - b[0]))).slice(0, Math.ceil(item.cells.length / 2));
  const first = half(1);
  const keep = inOnePiece(first) ? first : half(-1);
  const minX = Math.min(...keep.map((c) => c[0]));
  const minY = Math.min(...keep.map((c) => c[1]));
  item.cells = keep.map((c) => [c[0] - minX, c[1] - minY]);
  Object.assign(item, size(item.cells));
  item.x += minX;
  item.y += minY;
}

// True when every square touches the others side by side (not only at a corner).
function inOnePiece(cells: number[][]): boolean {
  const seen = new Set([0]);
  for (const i of seen) cells.forEach((c, j) => !seen.has(j) && Math.abs(c[0] - cells[i][0]) + Math.abs(c[1] - cells[i][1]) === 1 && seen.add(j));
  return seen.size === cells.length;
}

export function shrink(item: Item): boolean {
  const special = item.kind === "special" && (CONFIG.specials.find((sp) => sp.name === item.name) as { shrinks?: boolean } | undefined)?.shrinks;
  if ((!SHRINKS.has(item.kind) && !special) || item.left <= 0) return false;
  const full = fullCells(item);
  let changed = false;
  // Halve while half of the current size still holds what is left.
  while (item.cells.length > 1 && Math.ceil(item.cells.length / 2) >= (full * item.left) / item.max) {
    halfShape(item);
    changed = true;
  }
  return changed;
}

// ---------- opened things go in the fridge ----------
// A sealed pack of wet cat food or a bottle of wine (openCold in config) keeps on the shelf or in the fridge.
// Once opened, after its first night of use, it belongs in the fridge. On the shelf it is marked in the morning,
// and if it is still there in the evening, it goes off that night.
export const opened = (i: Item) => i.left < i.max;
export const keepsCold = (i: Item) => i.kind !== "veg" && i.kind !== "special" && !!(CONFIG.items[i.kind] as { openCold?: boolean }).openCold;
export const goingOff = (i: Item) => keepsCold(i) && opened(i) && i.where === "shelf";
// Where an item may be put right now.
export function placesFor(i: Item): GridId[] {
  if (i.record) return []; // a record is not put away: it is opened
  if (keepsCold(i)) return opened(i) ? ["fridge"] : ["fridge", "shelf"];
  return i.any ? ["fridge", "shelf"] : [i.home];
}

export function canPlace(s: State, item: Item, grid: GridId, x: number, y: number): boolean {
  if (!placesFor(item).includes(grid)) return false;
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
// fresh = one number per portion (one square of a piece is one portion), its fresh nights left.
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
  // A barrel or canister the rain held up arrives tomorrow morning, just like one ordered today.
  if (id === "water" || id === "gas") return q > 0 || (withOrder && s.delayed[id]) ? tank(s, id).lastsDays : s[id];
  const mine = s.items.filter((i) => i.kind === id);
  if (id === "veg") {
    const portions = (name: string) => produceDef(name)?.cells.length ?? 1;
    const ordered = withOrder ? Object.entries(s.produce ?? {}).flatMap(([name, n]) => Array(n * portions(name)).fill(produceDef(name)?.freshDays ?? 0)) : [];
    return vegDays([...mine.flatMap((i) => Array(i.cells.length).fill(i.left)), ...ordered]);
  }
  if (id === "special") return Math.max(0, ...mine.filter((i) => !i.record).map((i) => i.left), q ? specialFor(s.cal).freshDays : 0);
  return mine.reduce((sum, i) => sum + i.left, 0) + q * CONFIG.items[id].lastsDays;
}

export function priceOf(s: State, id: SupplyId): number {
  if (id === "gas") {
    const ev = CONFIG.events[eventOf(s)] as { gasPrice?: number };
    return Math.round((tank(s, "gas").price * (ev.gasPrice ?? 1)) / 1000) * 1000;
  }
  if (id === "water") return tank(s, id).price;
  if (id === "veg") return 0; // produce is priced kind by kind (producePrice)
  if (id === "special") return specialFor(s.cal).price;
  return CONFIG.items[id].price;
}

export function nameOf(id: SupplyId): string {
  if (id === "water" || id === "gas") return CONFIG.tanks[id].name;
  if (id === "special") return "Something special";
  return id === "veg" ? CONFIG.veg.name : CONFIG.items[id].name;
}

export function maxOf(id: SupplyId): number {
  return id === "water" || id === "gas" ? 1 : id === "special" ? CONFIG.specialMax : CONFIG.maxPerOrder;
}

export function orderTotal(s: State): number {
  const produce = Object.entries(s.produce ?? {}).reduce((sum, [name, n]) => sum + n * producePrice(s, name), 0);
  return SUPPLY_ORDER.reduce((sum, id) => sum + s.order[id] * priceOf(s, id), produce);
}

// Held up by yesterday's rain and arriving tomorrow morning: no need to order another one.
export const onTheWay = (s: State, id: SupplyId) => (id === "water" || id === "gas") && s.delayed[id];

export function canAdd(s: State, id: SupplyId): boolean {
  if (onTheWay(s, id)) return false;
  return s.order[id] < maxOf(id) && orderTotal(s) + priceOf(s, id) <= s.money;
}

export function boxCount(s: State): number {
  return s.items.filter((i) => i.where === "box" && i.gift === undefined).length; // a present still wrapped is not a chore
}

// ---------- selling to a neighbour ----------

// What a neighbour pays for this item: a share of its price, less for what is already used up.
export function sellPrice(item: Item): number {
  if (item.gift !== undefined) return 0; // a present is not sold unopened
  const full =
    item.kind === "veg" ? (produceDef(item.name)?.price ?? 10_000) : item.kind === "special" ? (CONFIG.specials.find((sp) => sp.name === item.name)?.price ?? 0) : CONFIG.items[item.kind].price;
  // Produce already partly eaten is worth only the squares that are left.
  const eaten = item.kind === "veg" ? item.cells.length / (produceDef(item.name)?.cells.length ?? item.cells.length) : 1;
  return Math.floor((full * CONFIG.sell.share * (item.left / item.max) * eaten) / 1000) * 1000;
}

// The item leaves the kitchen, the money can be spent on today's order.
export function sell(s: State, item: Item): number {
  const price = sellPrice(item);
  if (price <= 0 || !s.items.includes(item)) return 0;
  s.items = s.items.filter((i) => i !== item);
  s.money += price;
  s.today.sold = true;
  return price;
}

// The present is put away: the wrapping comes off.
export function unwrap(item: Item) {
  delete item.gift;
}

// ---------- the alley ----------

// Voting with the majority pays a little. Called again on Reddit once the real winner is known,
// so it takes back or adds the bonus if the real result differs from the guess.
export function payVoteBonus(s: State, report: Report) {
  const due = report.myVote && report.myVote === report.alleyWinner ? CONFIG.alley.voteBonus : 0;
  s.money += due - report.voteBonus;
  report.voteBonus = due;
}

// Neighbours are simulated for now: how many showed up and how they voted.
// They lean towards whatever the alley has least of.
function rollNeighbours(s: State) {
  const r = seeded(s.cal * 31337 + 5);
  s.alley.neighbours = 9 + Math.floor(r() * 12);
  const lowest = [...ALLEY_KINDS].sort((a, b) => s.alley.stock[a] - s.alley.stock[b])[0];
  for (const k of ALLEY_KINDS) s.alley.tallies[k] = 2 + Math.floor(r() * 5) + (k === lowest ? 2 : 0);
}

export function canGive(s: State, k: AlleyKind): boolean {
  // Water borrowed from the alley this morning cannot be handed straight back for the points.
  if (k === "water" && s.rescueDay === s.day) return false;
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
  s.dry = 0;
  s.streak = s.today.streakBefore + 1;
  s.best = Math.max(s.best, s.streak);
  s.today.out = s.today.out.filter((id) => id !== "water");
}

// ---------- night surprises ----------

// Whether tonight brings a surprise, and which. The same night always gives the same answer.
export function surpriseFor(s: State): SurpriseId | null {
  const S = CONFIG.surprises;
  if (s.day < S.firstDay || (!s.solo && !S.daily.on)) return null;
  const entries = Object.entries(S.kinds) as [SurpriseId, { weight: number; money?: number }][];
  const pickFrom = (list: typeof entries, roll: number) => {
    roll *= list.reduce((sum, [, k]) => sum + k.weight, 0);
    for (const [id, k] of list) {
      roll -= k.weight;
      if (roll < 0) return id;
    }
    return null;
  };
  if (!s.solo) {
    // The daily game, the same for everyone. Bad luck has one night in every block of `badEvery` calendar days
    // where it may strike, and even then not always. Any other night can bring good luck.
    const D = S.daily;
    const good = entries.filter(([id, k]) => k.money || id === "gift");
    // The night of bad luck in a block, or 0 when that block has none. Two of them are never closer than
    // `badEvery` days: a night too soon after the one in the block before is dropped.
    const badNight = (block: number, depth = 0): number => {
      const b = seeded(block * 7129 + 41);
      const night = block * D.badEvery + Math.floor(b() * D.badEvery);
      if (b() >= D.bad) return 0;
      const before = depth < 8 ? badNight(block - 1, depth + 1) : 0;
      return before && night - before < D.badEvery ? 0 : night;
    };
    const block = Math.floor(s.cal / D.badEvery);
    if (s.cal === block * D.badEvery + Math.floor(seeded(block * 7129 + 41)() * D.badEvery)) {
      return badNight(block) === s.cal ? pickFrom(entries.filter((e) => !good.includes(e)), seeded(s.cal * 3301 + 9)()) : null;
    }
    const r = seeded(s.cal * 6007 + 11);
    return r() < D.good ? pickFrom(good, r()) : null;
  }
  const chance = Math.min(S.maxChance, S.chance + (s.day - S.firstDay) * S.chancePerDay);
  const r = seeded(s.cal * 6007 + s.day * 131 + 11);
  return r() < chance ? pickFrom(entries, r()) : null;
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
  // A present from next door is rare: not again within `every` days of the last one.
  if (id === "gift" && s.cal - (s.giftCal ?? -CONFIG.gift.every) < CONFIG.gift.every) return false;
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

// ---------- the clock of the solo game ----------

// What a day finished in this time is worth.
export function speedBonus(ms: number): number {
  for (const [sec, money] of CONFIG.speed.steps) if (ms < sec * 1000) return money;
  return 0;
}

// The day is finished: the clock stops and the bonus is paid, once, and only when the delivery was unpacked. Gives null when there is nothing to stop.
export function finishTime(s: State): number | null {
  if (!s.solo || s.today.fast !== undefined) return null;
  const bonus = boxCount(s) === 0 ? speedBonus(s.today.ms ?? 0) : 0; // rushing past a full box earns nothing
  s.today.fast = bonus;
  s.money += bonus;
  return bonus;
}

// ---------- score ----------

export function score(s: State) {
  const left = boxCount(s);
  const parts = [
    { label: t("Nothing ran out"), ok: s.today.out.length === 0 },
    { label: t("Delivery unpacked"), ok: left === 0 }, // written as the goal like the others; the empty dot says it was missed
    { label: t("Nothing spoiled"), ok: s.today.spoiled === 0 },
    { label: t("Gave to the alley"), ok: s.today.gave !== null },
    { label: t("Something special at home"), ok: s.feastDay === s.day || s.items.some((i) => i.kind === "special" && i.where !== "box") },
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
    myVote: s.today.vote,
    voteBonus: 0,
    joyBefore: joyOf(s),
    joyBonus: 0,
    feast: false,
    ate: false,
    visitorGift: 0,
    gone: null,
    catsLeft: false,
    catsBack: false,
    keepsake: null,
    birthday: null,
    birthdayGift: 0,
    exact: 0,
    exactBonus: 0,
  };
  const played = s.solo || s.done || s.orderConfirmed;
  const sold = !!s.today.sold;

  // 0. The day's score goes into the total, if the day was played at all.
  if (s.solo || s.done || s.orderConfirmed) {
    const sc = score(s).total;
    s.total = (s.total ?? 0) + sc;
    s.top = Math.max(s.top ?? 0, sc);
    s.perfect = sc >= 100 ? (s.perfect ?? 0) + 1 : 0;
    s.perfectBest = Math.max(s.perfectBest ?? 0, s.perfect);
  }

  // The family's happiness follows the day that was just played.
  const joy = joyAfter(s);
  // And they remember which specials they had today.
  for (const i of s.items) {
    if (i.kind !== "special" || i.where === "box") continue;
    s.had = { ...s.had, [i.name]: s.day };
    if (!s.tasted?.includes(i.name)) s.tasted = [...(s.tasted ?? []), i.name];
  }

  // Solo: a birthday kept with a feast is remembered, and the relatives send an envelope. One that passes without is not punished.
  const bday = birthdayIn(s);
  if (bday?.days === 0 && s.feastDay === s.day) {
    s.birthdays = (s.birthdays ?? 0) + 1;
    report.birthday = bday.who;
    report.birthdayGift = CONFIG.birthday.gift;
  }

  // 1. Whatever is still in the box is gone.
  // (Not a present still in its wrapping: nobody throws that out. It waits in the box.)
  report.lost = s.items.filter((i) => i.where === "box" && i.gift === undefined).map((i) => i.name);
  s.items = s.items.filter((i) => i.where !== "box" || i.gift !== undefined);

  // 2. Pay for the order, get tomorrow's money.
  const rest = s.money - orderTotal(s);
  s.money = (CONFIG.budget.carryOver ? rest : 0) + CONFIG.budget.perDay;
  s.joy = joy;
  s.money += report.birthdayGift;
  if (fullyHappy(joy)) {
    s.money += CONFIG.joy.bonus;
    report.joyBonus = CONFIG.joy.bonus;
  }

  // 3. One day of use (events can double it).
  s.water = Math.max(0, s.water - (ev === "heat" ? 2 : 1));
  s.gas = Math.max(0, s.gas - 1);
  report.waterBefore = s.water;
  report.gasBefore = s.gas;

  // Opened and left on the shelf all day (it was marked since the morning): it has gone off before dinner.
  const off = s.items.filter(goingOff);
  if (off.length) {
    report.wentOff = off.map((i) => i.name);
    report.spoiled += off.length;
    report.spoiledIds.push(...off.map((i) => i.id));
    s.items = s.items.filter((i) => !off.includes(i));
  }

  // The night of a family feast the meal is bought in: nothing from the fridge or the shelf is used.
  // (Produce still ages, and the barrel and the canister are still used.)
  const feasting = s.feastDay === s.day;
  report.feast = feasting;
  for (let round = 0; round < (feasting ? 0 : ev === "guests" ? 2 : 1); round++) {
    for (const kind of Object.keys(CONFIG.items) as (keyof typeof CONFIG.items)[]) {
      if (round > 0 && kind !== "rice" && kind !== "eggs" && kind !== "coffee") continue; // guests double only rice, eggs and coffee
      const open = s.items.filter((i) => i.kind === kind).sort((a, b) => a.left - b.left)[0];
      if (!open) continue;
      if (round === 0) report.dinner.push(open.name);
      if (FOOD.has(kind)) report.ate = true;
      open.left--;
      if (round > 0) report.extra[open.id] = 1;
      if (open.left <= 0) {
        s.items = s.items.filter((i) => i !== open);
        report.usedUp.push(open.name);
      }
    }
  }

  // The old man was invited: one more bowl of rice, or of noodles if there is no rice.
  const invited = s.today.visitor === "in" && !feasting;
  if (invited) {
    const bowl = s.items.filter((i) => i.kind === "rice").sort((a, b) => a.left - b.left)[0] ?? s.items.filter((i) => i.kind === "noodles").sort((a, b) => a.left - b.left)[0];
    if (bowl) {
      bowl.left--;
      report.extra[bowl.id] = (report.extra[bowl.id] ?? 0) + 1;
      if (bowl.left <= 0) {
        s.items = s.items.filter((i) => i !== bowl);
        report.usedUp.push(bowl.name);
      }
    }
  }

  // Produce: one square is one portion. The family eats perDay portions, from whatever would spoil first;
  // a big piece loses a square at a time and gets smaller.
  const veg = s.items.filter((i) => i.kind === "veg").sort((a, b) => a.left - b.left);
  let want = feasting ? 0 : CONFIG.veg.perDay;
  const eaten = new Set<Item>(); // pieces finished tonight
  for (const v of veg) {
    if (!want) break;
    const n = Math.min(want, v.cells.length);
    want -= n;
    report.dinner.push(v.name);
    report.ate = true;
    if (n === v.cells.length) eaten.add(v);
    else bite(v, n);
  }
  s.items = s.items.filter((i) => !eaten.has(i));
  const uneaten = veg.filter((v) => !eaten.has(v));
  for (const v of uneaten) {
    v.left -= ev === "power" ? 2 : 1;
    if (ev === "power") report.extra[v.id] = 1;
    if (v.left <= 0) {
      s.items = s.items.filter((i) => i !== v);
      report.spoiled++;
      report.spoiledIds.push(v.id);
    }
  }

  // A special is enjoyed a little every day until it is finished.
  // (Not a present still wrapped in the box: nobody has opened it yet.)
  for (const sp of s.items.filter((i) => i.kind === "special" && i.where !== "box" && !feasting)) {
    report.dinner.push(sp.name);
    report.ate = true;
    sp.left--;
  }
  s.items = s.items.filter((i) => i.kind !== "special" || i.left > 0);
  // Half used, half the size.
  for (const item of s.items) shrink(item);

  // What the event did, said plainly, so the morning can explain it.
  if (ev === "heat") report.eventText = t("The barrel lost two days of water instead of one.");
  if (ev === "guests") report.eventText = t("Rice, eggs and coffee went twice as fast.");
  if (ev === "power") {
    const hit = uneaten.map((v) => v.name);
    report.eventText = hit.length ? t`Lost an extra day in the warm fridge: ${listOf(hit.length > 3 ? [...hit.slice(0, 3).map((n) => t(n)), t`${hit.length - 3} more`] : hit.map((n) => t(n)))}.` : t("There was no produce in the fridge to lose.");
  }

  // A night surprise, after dinner and before the delivery.
  const surprise = surpriseFor(s);
  const gift = surprise ? applySurprise(s, surprise, report) : false;

  // Whatever was opened tonight and stands on the shelf has one day to be moved into the fridge.
  report.openedIds = s.items.filter(goingOff).map((i) => i.id);

  // Bought early: more than one package of a staple, or one that arrives while there is still plenty of the old.
  // (Produce and treats are left out: produce is judged by what spoils, treats are a choice.)
  const early = SUPPLY_ORDER.some((id) => s.order[id] > 0 && id !== "veg" && !OPTIONAL.has(id) && (s.order[id] > 1 || daysLeft(s, id) > CONFIG.exact.early));

  // 4. Delivery. First what the rain held up yesterday, then today's order.
  s.day++;
  s.cal = cal ?? s.cal + 1;
  s.done = false;
  if (gift) {
    // Wrapped: what it is shows only once it is put away. Something people really give: a treat, never a staple.
    const r = seeded(s.cal * 5471 + 23);
    const inside = CONFIG.gift.inside[Math.floor(r() * CONFIG.gift.inside.length)];
    const note = r();
    // Now and then it is a record: the next soundtrack this kitchen has not got yet (and is not already holding).
    const record = r() < CONFIG.gift.record.chance ? recordsLeft(s).find((id) => !s.items.some((i) => i.record === id)) : undefined;
    const g = record ? makeRecord(record) : inside in CONFIG.items ? makeItem(inside as ItemKind, s.cal, 97) : makeItem("special", s.cal, 97, inside);
    if (!record) g.gift = giftNoteFor(inside, note);
    s.giftCal = s.cal;
    s.items.push(g);
    report.surprise!.text = t("A wrapped present. It is in the box.");
    report.surprise!.hitIds.push(g.id);
  }
  for (const id of ["water", "gas"] as const) {
    if (!s.delayed[id]) continue;
    s.delayed[id] = false;
    s[id] = tank(s, id).lastsDays;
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
      s[id] = tank(s, id).lastsDays;
    } else {
      // Specials and produce are what was on offer on the day of the order (the order screen named them).
      for (let i = 0; i < count; i++) s.items.push(makeItem(id, id === "special" ? was : s.cal, i));
    }
    report.delivered.push({ name: id === "special" ? specialFor(was).name : nameOf(id), count });
  }
  // Produce, kind by kind.
  for (const [name, count] of Object.entries(s.produce ?? {})) {
    if (!count || !produceDef(name)) continue;
    for (let i = 0; i < count; i++) s.items.push(makeItem("veg", s.cal, i, name));
    report.delivered.push({ name, count });
  }
  s.produce = {};
  // Everything in the box arrived this morning (the box was emptied in the night).
  for (const i of s.items) if (i.where === "box") i.got = s.day;
  s.order = emptyOrder();
  s.orderConfirmed = false;

  // 5. What is missing this morning.
  report.out = SUPPLY_ORDER.filter((id) => !OPTIONAL.has(id) && daysLeft(s, id) <= 0);
  report.waterOut = s.water <= 0;
  s.streak = report.waterOut ? 0 : s.streak + 1;
  s.best = Math.max(s.best, s.streak);
  // A long streak brings a keepsake for the living room, once each.
  for (const k of CONFIG.keepsakes) {
    if (s.streak < k.days || s.keeps?.includes(k.id)) continue;
    s.keeps = [...(s.keeps ?? []), k.id];
    s.fresh = { id: k.id, day: s.day };
    report.keepsake = k.name;
    report.keepsakeId = k.id;
  }
  // Hardcore: every 30 days survived, the Smoking skeleton (or a better frame for it) goes up in the second frame.
  const tier = Math.min(3, Math.floor(hardDays(s) / CONFIG.hardcore.skullEvery));
  if (tier > (s.skull ?? 0)) {
    s.skull = tier;
    if (!ownsDecor(s, "picture2", "skull")) s.decorOwned = [...(s.decorOwned ?? []), "picture2.skull"];
    s.decor = { ...s.decor, picture2: "skull" };
    s.fresh = { id: "skull", day: s.day };
    report.keepsake = "Smoking skeleton";
    report.keepsakeId = "skull";
    report.skull = tier;
  }

  // An exact order: everyone finds what they crave today (in the kitchen or in this morning's box), nothing ran out,
  // nothing was wasted or sold, and nothing was bought early. A small thank-you, and a run to keep.
  const craved = PEOPLE.every((m) => {
    const want = wantToday(s, m);
    if (produceDef(want)) return s.items.some((i) => i.kind === "veg" && i.name === want);
    return daysLeft(s, want as SupplyId) > 0 || (want === "beer" && s.items.some((i) => i.kind === "special" && i.name === "Cold beer"));
  });
  // (A barrel or canister the rain held up is not the order's fault.)
  const rained = (id: SupplyId) => (id === "water" || id === "gas") && s.delayed[id];
  if (played && craved && !early && !sold && report.out.every(rained) && (!report.waterOut || s.delayed.water) && !report.spoiled && !report.lost.length) {
    s.exact = (s.exact ?? 0) + 1;
    s.exactBest = Math.max(s.exactBest ?? 0, s.exact);
    report.exact = s.exact;
    report.exactBonus = CONFIG.exact.bonus;
    s.money += report.exactBonus;
  } else s.exact = 0;

  // How long the family has gone without. Water held up by the rain is on its way: that morning does not count.
  if (feasting) report.ate = true;
  const X = CONFIG.danger;
  s.dry = !report.waterOut ? 0 : s.delayed.water ? (s.dry ?? 0) : (s.dry ?? 0) + 1;
  s.hunger = report.ate ? 0 : (s.hunger ?? 0) + 1;
  if (s.dry >= (s.hard ? 1 : X.dryEnd)) report.gone = "water";
  else if (s.hunger > X.hungerEnd || (s.hunger === X.hungerEnd && !foodAtHome(s))) report.gone = "food";
  if (report.gone) s.gone = report.gone;
  // The cats: hungry for a few mornings, they leave; fed again, they come home.
  const catsOut = report.out.includes("kibble") || report.out.includes("catfood");
  s.catsHungry = catsOut ? (s.catsHungry ?? 0) + 1 : 0;
  if (!catsOut && s.catsAway) {
    s.catsAway = false;
    report.catsBack = true;
  } else if (catsOut && !s.catsAway && s.catsHungry >= X.catsLeave) {
    s.catsAway = true;
    report.catsLeft = true;
  }

  // The old man leaves something under his bowl, and everyone is glad they asked him in.
  if (invited) {
    const V = CONFIG.visitor;
    report.visitorGift = V.gifts[Math.floor(seeded(s.cal * 7907 + s.day * 31)() * V.gifts.length)];
    s.money += report.visitorGift;
    const j = joyOf(s);
    s.joy = { ...j, dad: Math.min(CONFIG.joy.max, j.dad + 1), mum: Math.min(CONFIG.joy.max, j.mum + 1), kid: Math.min(CONFIG.joy.max, j.kid + 1) };
  }

  // 6. The alley: the vote winner is ordered, everything is used a little.
  const A = CONFIG.alley;
  report.alleyWinner = [...ALLEY_KINDS].sort((a, b) => votesFor(s, b) - votesFor(s, a))[0];
  const r = seeded(s.cal * 4421 + 3);
  for (const k of ALLEY_KINDS) {
    const add = Math.floor(r() * (A.neighboursAdd + 1)) + (k === report.alleyWinner ? A.voteAdds : 0);
    s.alley.stock[k] = Math.max(0, Math.min(A.cap, s.alley.stock[k] - A.dailyUse + add));
  }
  payVoteBonus(s, report);
  s.alley.held = ALLEY_KINDS.every((k) => s.alley.stock[k] > 0) ? s.alley.held + 1 : 0;
  if (s.alley.held >= A.weekGoal) {
    s.alley.held = 0;
    s.alley.badges++;
    report.alleyBadge = true;
  }

  // Did something run out for the second morning in a row? The family minds that more (see the faces at dinner).
  const again = report.out.some((id) => id !== "water" && id !== "gas" && s.today.out.includes(id));
  s.today = { spoiled: report.spoiled, out: report.out, again, gave: null, vote: null, streakBefore: report.streakBefore };
  rollNeighbours(s);
  return report;
}

// ---------- full rows ----------
// A row filled from wall to wall pays a little, but each row only once a day.
// Taking things out and putting them back, or moving them around, never pays the same row twice,
// so the most a day can bring is one bonus per row of the fridge and the shelf.
export function payRows(s: State, grid: GridId, rows: number[]): number {
  const paid = s.today.rows ?? [];
  const fresh = rows.filter((y) => !paid.includes(`${grid}${y}`));
  if (!fresh.length) return 0;
  s.today.rows = [...paid, ...fresh.map((y) => `${grid}${y}`)];
  const due = fresh.length * CONFIG.rowBonus;
  s.money += due;
  return due;
}

// ---------- the family feast ----------
// After a few stocked days in a row the family can have a feast: it costs money (something to save for),
// makes tonight's dinner a big one and counts as "something special at home".
// Solo: whose birthday comes next and in how many days (0 = today). Three in every `cycle` days, on the days
// listed in CONFIG.birthday.days: the kid's, mum's, dad's.
export function birthdayIn(s: State): { who: Person; days: number } | null {
  if (!s.solo) return null;
  const B = CONFIG.birthday;
  const at = ((s.day - 1) % B.cycle) + 1; // where this kitchen is in the cycle, 1 to cycle
  const i = B.days.findIndex((d) => d >= at);
  const who = (["kid", "mum", "dad"] as const)[(i < 0 ? 0 : i) % 3];
  return { who, days: i < 0 ? B.cycle - at + B.days[0] : B.days[i] - at };
}

export function canFeast(s: State): "yes" | "no-money" | "locked" | "tonight" | "wait" {
  const F = CONFIG.feast;
  if (s.feastDay === s.day) return "tonight";
  const today = birthdayIn(s)?.days === 0; // a birthday feast needs no streak and no waiting, only the money
  if (!today && s.streak < F.streak) return "locked";
  if (!today && s.feastDay !== undefined && s.day - s.feastDay < F.every) return "wait";
  return s.money - orderTotal(s) >= F.price ? "yes" : "no-money";
}
export function feast(s: State): boolean {
  if (canFeast(s) !== "yes") return false;
  s.money -= CONFIG.feast.price;
  s.feastDay = s.day;
  return true;
}

// ---------- the kitchen as squares, for sharing ----------
// 0 = an empty square, 1 to 7 = a colour (red, orange, yellow, green, blue, purple, brown). A blank row splits fridge and shelf.
export const SQUARES = ["⬜", "🟥", "🟧", "🟨", "🟩", "🟦", "🟪", "🟫"];
function squareOf(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.12) return max > 0.6 ? 0 : 7; // greys: white-ish or brown-ish
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const l = (max + min) / 2;
  if ((h < 50 || h > 330) && l < 0.42 && d < 0.5) return 7; // dark warm = brown (coffee, fish sauce)
  if (h >= 15 && h < 50 && d < 0.4) return l > 0.55 ? 3 : 7; // muted warm: a rice bag reads as yellow, a dark one as brown
  if (h < 15 || h >= 330) return 1;
  if (h < 40) return l < 0.5 ? 7 : 2;
  if (h < 70) return 3;
  if (h < 170) return 4;
  if (h < 255) return 5;
  return 6;
}
export function kitchenSquares(s: State): number[][] {
  const rows: number[][] = [];
  for (const grid of ["fridge", "shelf"] as GridId[]) {
    if (rows.length) rows.push([]);
    const { cols, rows: n } = gridSize(s, grid);
    const g = Array.from({ length: n }, () => Array<number>(cols).fill(0));
    for (const item of s.items.filter((i) => i.where === grid)) for (const [cx, cy] of item.cells) if (g[item.y + cy]) g[item.y + cy][item.x + cx] = squareOf(item.color);
    rows.push(...g);
  }
  return rows;
}

// What each square of a shared result stands for, in the order score() lists the parts.
export const SCORE_LABELS = ["Nothing ran out", "Delivery unpacked", "Nothing spoiled", "Gave to the alley", "Something special at home"];

// The shared result as text: one line per part, so a reader who has not played still understands it.
// `br` is the line break: Reddit comments need two spaces before a new line.
export function shareText(cal: number, day: number, total: number, parts: boolean[], streak: number, br = "\n", grid: number[][] = []): string {
  const lines = parts.map((ok, i) => `${ok ? "🟩" : "⬜"} ${SCORE_LABELS[i] ?? ""}`.trim());
  const tail = streak > 0 ? `${br}${br}💧 ${streak} day streak` : "";
  // My kitchen as coloured squares: the fridge, a gap, the shelf. Only known codes, so nothing else can be posted.
  const pic = grid.length ? `${br}${br}${grid.map((row) => row.map((c) => SQUARES[c] ?? SQUARES[0]).join("")).join(br)}` : "";
  return `Hẻm #${cal} · ${total}/100 · day ${day} of my kitchen${pic}${br}${br}${lines.join(br)}${tail}`;
}
