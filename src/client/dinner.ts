// The family the kitchen is kept for. Every evening, before the night: a quick look at the pot on the gas,
// then dinner at the table, then the picture closes in a circle.
// Everything is drawn in code as flat shapes in the colours of the game. The motion is in style.css (search "dinner").

import { low, t } from "../shared/i18n";
import { pixelate } from "./pixelart";


export interface DinnerOpts {
  day: number; // picks the look of the room, so every evening is a little different
  cooked: boolean; // false = the gas is empty, nothing is on the stove
  water: boolean; // false = the barrel is empty, the glasses stay empty
  special: string | null; // name of today's special, if there is one in the kitchen
  reduced: boolean; // no motion: one still picture
  food?: { dishes: (string | null)[]; bowls: "rice" | "noodles" | null }; // what the kitchen really has tonight: two shared dishes (item names) and the bowls
  feast?: boolean; // the family feast: red lanterns, a kumquat tree, a red tablecloth and the table piled with food
  again?: boolean; // something that ran out today (food or cat food) had also run out yesterday: now they are really annoyed
  out?: string[]; // names of the food that ran out today (not water, gas or cat food): the family notices
  hungry?: boolean; // the cat food ran out: the cats are not amused
  perfect?: boolean; // a 100-point day: nobody at the table has a reason to be sad
  newSpecial?: boolean; // the special arrived this morning (not a leftover from yesterday)
  hadAgo?: number; // how many days ago they last had this special before (undefined = never)
  decor?: Decor; // what the family bought for the living room (see CONFIG.decor). Nothing = a bare room.
  guest?: boolean; // the event of the day is "Guests": someone joins the family at the table (grandma or a neighbour)
  visitor?: boolean; // the old man from the end of the alley was invited tonight: he takes the guest's seat
  catsAway?: boolean; // the cats went to live with the neighbours: no cats in the room
  birthday?: { who: "dad" | "mum" | "kid"; name: string }; // tonight's feast is this one's birthday: someone at the table says so
  cravings?: { who: "dad" | "mum" | "kid"; name: string; got: boolean }[]; // what each of them felt like today, and if it was there
}

const INK = "#26262B";

// Seven evenings, all at dusk or after dark. sky = top of the window, low = the glow near the horizon,
// lamp = colour of the shade. (The fishbowl on the sideboard is always the same: it lives there.)
const ROOMS = [
  { sky: "#6B6299", low: "#F3A47E", lamp: "#EE6A3F", night: false },
  { sky: "#4A5687", low: "#E8A2A6", lamp: "#F2CB3D", night: false },
  { sky: "#262F4D", low: "#2F3A5C", lamp: "#4FAE7B", night: true },
  { sky: "#57548A", low: "#EE6A3F", lamp: "#3E9BE0", night: false },
  { sky: "#3A446E", low: "#7C6FA8", lamp: "#EE6A3F", night: true },
  { sky: "#262F4D", low: "#3A446E", lamp: "#E8A2A6", night: true },
  { sky: "#4A5687", low: "#F3A47E", lamp: "#F2CB3D", night: false },
] as const;

// What stands in the living room, by kind: { plant: "monstera", lamp: "paper" }. A kind that is missing is not there.
// It is set at the start of every picture and read by the drawing functions below.
export type Decor = Record<string, string | undefined>;
let D: Decor = {};
// The table and the chairs: the plain set the family starts with, and the three from the shop.
const SETS: Record<string, { top: string; apron: string; leg: string; chair: string }> = {
  plain: { top: "#B8956A", apron: "#A5825A", leg: "#8A6B48", chair: "#6E5540" },
  dark: { top: "#7C543A", apron: "#69452F", leg: "#553726", chair: "#3F2A1F" },
  white: { top: "#F4EEE2", apron: "#DDD4C3", leg: "#C7BDAA", chair: "#8FA9B5" },
  bamboo: { top: "#DDBD6E", apron: "#C9A857", leg: "#B08F45", chair: "#8E7434" },
};
const tableSet = () => SETS[D.table ?? "plain"] ?? SETS.plain;

type Who = "dad" | "mum" | "kid";
// Who comes for dinner on a "Guests" day: mum's mother, or a neighbour from the alley. A different one each time.
type Guest = "gran" | "auntie" | "uncle" | "visitor";
type Seat = Who | Guest;
const GUESTS: Guest[] = ["gran", "auntie", "uncle"]; // the visitor only comes when he is invited
const GUEST_WEAR: Record<Guest, Outfit> = {
  gran: { color: "#9A7FB8", kind: "dots", bottom: { color: "#2F2F35", cut: "long" }, feet: "#D9473F" },
  auntie: { color: "#D98A5F", kind: "cardigan", bottom: { color: "#3A446E", cut: "skirt" }, feet: "#F2CB3D" },
  uncle: { color: "#5C7C8A", kind: "shirt", bottom: { color: "#8C7B66", cut: "shorts" }, feet: null },
  visitor: { color: "#A08C6E", kind: "shirt", bottom: { color: "#6E6A62", cut: "long" }, feet: "#4A3A2E" }, // a faded shirt, worn sandals
};
// What the guest says at the table.
const GUEST_TALK: Record<Guest, { text: string }[]> = {
  gran: [{ text: "Eat more, you are all too thin." }, { text: "I brought fruit from the garden." }],
  auntie: [{ text: "Thank you for having me." }, { text: "Next time, dinner is at our place." }],
  uncle: [{ text: "Next time, dinner is at our place." }, { text: "Thank you for having me." }],
  visitor: [{ text: "Thank you for sharing your table." }, { text: "I have not eaten with a family in a long time." }],
};
// meh = mildly put out (level brows, a flat mouth): one thing is missing, nothing more. cross = really annoyed
// (brows drawn together, corners down): kept for the cats going hungry and for the same thing missing two days running.
type Mood = "happy" | "meh" | "cross" | "laugh" | "surprised" | "tired" | "sad";
// fresh = only on the day it arrived; ages = only when they have not had it for a week or more.
interface Line { who: Seat; text: string; mood?: Mood; fresh?: boolean; ages?: boolean }

// Everyday talk at the table. They come in a mixed order, so the same one does not return for two weeks.
const TALK: Line[] = [
  { who: "kid", text: "More rice, please!" },
  { who: "mum", text: "Eat your greens first." },
  { who: "dad", text: "Smells like home." },
  { who: "kid", text: "Rice again?", mood: "meh" },
  { who: "mum", text: "How was school today?" },
  { who: "dad", text: "Who is washing up?" },
  { who: "kid", text: "Can I stay up late?" },
  { who: "dad", text: "Best table in the alley." },
  { who: "mum", text: "Save some for tomorrow." },
  { who: "kid", text: "I helped cook this!" },
  { who: "dad", text: "Pass the fish sauce, please." },
  { who: "mum", text: "Slow down, nobody is chasing you." },
  { who: "kid", text: "Do I have to eat the greens?", mood: "meh" },
  { who: "dad", text: "Thank you for dinner." },
  // The cats are named nowhere in a line: a player who has not met Banh Mi and Poki would think they are people.
  { who: "kid", text: "The cats want some too!" },
  { who: "mum", text: "No begging, kitties." },
  { who: "dad", text: "Who fed the cats already?" },
];

// When today's special is at home. {0} is its name. A drink for grown-ups is never the child's line.
const TREAT: Line[] = [
  { who: "kid", text: "{0} today! Wow.", mood: "surprised", fresh: true },
  { who: "dad", text: "{0}! What is the occasion?", mood: "surprised", fresh: true },
  { who: "mum", text: "I found {0} at the market.", fresh: true },
  { who: "kid", text: "We have not had {0} in ages!", mood: "surprised", fresh: true, ages: true },
  { who: "dad", text: "Is that {0}? Amazing.", mood: "surprised", fresh: true },
  { who: "kid", text: "{0} is my favourite!" },
  { who: "mum", text: "Leave some {0} for me." },
  { who: "dad", text: "{0}. Today is a good day." },
  { who: "kid", text: "Can we have {0} every day?" },
  { who: "mum", text: "{0}, just this once." },
  { who: "dad", text: "Nothing beats {0}." },
  { who: "kid", text: "Yes! {0}!", mood: "laugh", fresh: true },
];
const GROWN_UP = ["Cold beer"];
// When something ran out today. {0} is what is missing.
const MISSING: Line[] = [
  { who: "kid", text: "No {0} today?", mood: "meh" },
  { who: "mum", text: "We ran out of {0}.", mood: "meh" },
  { who: "dad", text: "Who forgot the {0}?", mood: "meh" },
  { who: "kid", text: "I miss the {0}.", mood: "sad" },
];
// When the cat food ran out.
const HUNGRY: Line[] = [
  { who: "kid", text: "The cats look hungry.", mood: "sad" },
  { who: "mum", text: "Who forgot the cat food?", mood: "cross" },
  { who: "dad", text: "The cats are giving me that look.", mood: "meh" },
];
// Today's craving, said by whoever had it. {0} is what they felt like.
const CRAVE_GOT: Omit<Line, "who">[] = [
  { text: "Just what I wanted: {0}!", mood: "laugh" },
  { text: "{0}! You read my mind." },
  { text: "I was dreaming of {0} all day.", mood: "laugh" },
];
const CRAVE_MISS: Omit<Line, "who">[] = [
  { text: "I really wanted {0} today.", mood: "sad" },
  { text: "No {0}? I was looking forward to it.", mood: "meh" },
  { text: "Maybe {0} tomorrow?", mood: "meh" },
];
// The family feast has its own happy lines.
const FEAST: Line[] = [
  { who: "kid", text: "A feast! Is it Tết already?" },
  { who: "mum", text: "Eat, eat. There is plenty." },
  { who: "dad", text: "To the best kitchen in the alley." },
];

// Soft light from the lamp, top left: the far side and the bottom of each shape go a little darker.
const SHADING = `<defs>
  <filter id="d-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.3"/></filter>
  <linearGradient id="d-side" x1="0" x2="1" y1="0" y2="0"><stop offset="0.5" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity="0.16"/></linearGradient>
  <linearGradient id="d-under" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${INK}" stop-opacity="0.24"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></linearGradient>
  <clipPath id="d-loaf"><ellipse cx="0" cy="-7" rx="14" ry="7.2"/></clipPath>
  <linearGradient id="d-low" x1="0" x2="0" y1="0" y2="1"><stop offset="0.45" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity="0.14"/></linearGradient>
</defs>`;
const shade = (hex: string) => `color-mix(in srgb, ${hex} 78%, #26262B)`;

// The pixel art look (pixelart.ts) draws every picture again on a grid of squares of PXS units.
// A round head with fine features turns to mush when it is cut, so there every head is drawn by hand on that grid,
// square by square, as a small sprite. Each square lands exactly on one square of the filter, so nothing blurs.
const PXS = 2;
const pixelLook = () => typeof document !== "undefined" && document.documentElement.dataset.look === "pixel";
// In the pixel look, every drawing in `svg` (its .d-px and .d-cook parts) is drawn again on the grid. The words stay sharp.
export function pixelScene(svg: Element | null) {
  if (!svg || !pixelLook()) return;
  const vb = (svg.getAttribute("viewBox") ?? "0 0 360 300").trim().split(/[\s,]+/).map(Number) as [number, number, number, number];
  const parts = svg.matches(".d-px, .d-cook") ? [svg] : [...svg.querySelectorAll(".d-px, .d-cook")];
  // The paintings on the wall (.d-fine) get a grid of half the size first, so more of their detail survives.
  // A glint in an eye or the line of a nose is smaller than one square there and would come out as big as the eye,
  // so it is left out, and the eyes grow a little to fill two squares by two. The second pass leaves them as they are.
  for (const f of svg.querySelectorAll(".d-fine")) {
    f.querySelectorAll(".d-glint").forEach((el) => el.remove());
    f.querySelectorAll(".d-eyeball").forEach((el) => el.setAttribute("r", String(parseFloat(el.getAttribute("r") ?? "0") * 1.3)));
    f.innerHTML = pixelate(f.innerHTML, { defs: SHADING, box: vb, cell: PXS / 2, cls: svg.getAttribute("class") ?? "d-svg" });
  }
  for (const g of parts) g.innerHTML = pixelate(g.innerHTML, { defs: SHADING, box: vb, cell: PXS, cls: svg.getAttribute("class") ?? "d-svg" });
}
const pixelSvg = (svg: string) => {
  if (!pixelLook()) return svg;
  const box = document.createElement("div");
  box.innerHTML = svg;
  pixelScene(box.firstElementChild);
  return box.innerHTML;
};
// s skin, d skin in shadow, w a glint of light, h hair, k hair in the light, t stubble, b beard, p hair tie,
// o gold earring, y straw hat, Y the hat in shadow. eye = the row of the top of the eyes; c = the middle column;
// l = the left column of the left eye, r = the right column of the right eye (each eye is two squares wide and two tall).
// The brows sit two rows over the eyes, the cheeks and the nose three rows under the top of the eyes, and the mouth
// on the two rows from m (five under the top of the eyes unless the sprite says otherwise).
interface Sprite { rows: string[]; eye: number; c: number; l: number; r: number; m?: number }
const SPRITES: Record<Seat, Sprite> = {
  // fair, shaved on top, a short beard along the jaw, glasses
  dad: { eye: 7, c: 9, l: 5, r: 13, rows: [
    "......ttttttt......",
    "....ttwtttttttt....",
    "...ttwtttttttttt...",
    "..ttwsssssssssdtt..",
    "..tssssssssssssdt..",
    ".ssssssssssssssssd.",
    ".ssssssssssssssssd.",
    "sssssssssssssssssds",
    "sssssssssssssssssds",
    "sssssssssssssssssds",
    ".ssssssssssssssssd.",
    ".bsssssssssssssssb.",
    "..bbsssssssssssbb..",
    "..bbbsssssssssbbb..",
    "...bbbsssssssbbb...",
    "....bbbbbbbbbbb....",
    "......bbbbbbb......",
  ] },
  // long dark hair with a fringe swept to one side (the rest of it falls behind her shoulders)
  mum: { eye: 7, c: 9, l: 5, r: 13, rows: [
    "......hhhhhhh......",
    "....hhhhhkkhhhh....",
    "...hhhhhkkhhhhhh...",
    "hhhhhhhkhhhhhhhhhhh",
    "hhhhhhhhhhhhhhhhhhh",
    "hhhhhhhhhhsssssdhhh",
    "hhhhhsssssssssssdhh",
    "hhhsssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhhssssssssssssdhhh",
    "hhh.ssssssssssd.hhh",
    "hhh...sssssss...hhh",
  ] },
  // a girl of six: a straight fringe and two pigtails with pink ties
  kid: { eye: 6, c: 11, l: 8, r: 14, m: 10, rows: [
    "........hhhhhhh........",
    "......hhhhkkhhhhh......",
    ".....hhhkkhhhhhhhh.....",
    ".hhphhhkhhhhhhhhhhhphh.",
    "hhhphhhhhhhhhhhhhhhphhh",
    "hkhhssssssssssssssdhhkh",
    "hhhhssssssssssssssdhhhh",
    ".hhhssssssssssssssdhhh.",
    ".hh.ssssssssssssssd.hh.",
    ".....ssssssssssssd.....",
    ".....ssssssssssssd.....",
    "......ssssssssssd......",
    ".......ssssssssd.......",
    ".........sssss.........",
  ] },
  // grey hair pulled back into a bun
  gran: { eye: 7, c: 9, l: 5, r: 13, rows: [
    ".......hkhhh.......",
    ".......kkhhh.......",
    "....hhhhhhhhhhh....",
    "..hhhkkhhhhhhhhhh..",
    ".hhhkhhhhhhhhhhhhh.",
    ".hhssssssssssssdhh.",
    ".hssssssssssssssdh.",
    "sssssssssssssssssds",
    "sssssssssssssssssds",
    "sssssssssssssssssds",
    ".ssssssssssssssssd.",
    ".ssssssssssssssssd.",
    "..ssssssssssssssd..",
    "...ssssssssssssd...",
    "....sssssssssss....",
    "......sssssss......",
  ] },
  // a black bob to the jaw with a full fringe, small gold earrings
  auntie: { eye: 7, c: 9, l: 5, r: 13, rows: [
    "......hhhhhhh......",
    "....hhhhhhhkkhh....",
    "...hhhhhhhhhkkhh...",
    ".hhhhhhhhhhhhhhhhh.",
    "hhhhhhhhhhhhhhhhhhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhssssssssssssssdhh",
    "hhhssssssssssssdhhh",
    ".o.ssssssssssssd.o.",
    "....ssssssssssd....",
    "......sssssss......",
  ] },
  // short black hair (his moustache is drawn with the face)
  uncle: { eye: 7, c: 9, l: 5, r: 13, rows: [
    "......hhhhhhh......",
    "....hhhhkkhhhhh....",
    "...hhhkkhhhhhhhh...",
    "..hhhhhhhhhhhhhhh..",
    "..hhhhhhhhhhhhhhh..",
    ".hhssssssssssssdhh.",
    ".hssssssssssssssdh.",
    "sssssssssssssssssds",
    "sssssssssssssssssds",
    "sssssssssssssssssds",
    ".ssssssssssssssssd.",
    ".ssssssssssssssssd.",
    "..ssssssssssssssd..",
    "..ssssssssssssssd..",
    "...ssssssssssssd...",
    "....sssssssssss....",
    "......sssssss......",
  ] },
  // the old man from the end of the alley: white hair under a conical straw hat
  visitor: { eye: 10, c: 12, l: 8, r: 16, rows: [
    "............y............",
    "............y............",
    "............y............",
    ".........yyyyYYY.........",
    "........yyyyyYYYY........",
    "......yyyyyyyyYYYYY......",
    "...yyyyyyyyyyyyYYYYYYY...",
    "............y............",
    "....hhssssssssssssdhh....",
    "....hssssssssssssssdh....",
    "...hssssssssssssssssdh...",
    "...sssssssssssssssssds...",
    "...sssssssssssssssssds...",
    "....ssssssssssssssssd....",
    "....ssssssssssssssssd....",
    ".....ssssssssssssssd.....",
    ".....ssssssssssssssd.....",
    "......ssssssssssssd......",
    "........sssssssss........",
  ] },
};
const MOUTH_RED = "#8A3B3B";
const BLUSH = "#E58F86";

// One head, drawn square by square. x = the middle of the head, cy = the middle of the face in the round drawing.
function pixelHead(who: Seat, x: number, cy: number, skin: string, hair: string, mood: Mood, talks: boolean) {
  const sp = SPRITES[who];
  const u = PXS;
  const left = Math.round((x - u / 2 - sp.c * u) / u) * u; // the middle column sits over x
  const top = Math.round(cy / u) * u - sp.eye * u; // the eyes sit where the round drawing has them
  const ink: Record<string, string> = {
    s: skin,
    d: `color-mix(in srgb, ${skin} 80%, #8A5A3C)`,
    w: `color-mix(in srgb, ${skin} 55%, #FFFFFF)`,
    h: hair,
    k: `color-mix(in srgb, ${hair} 82%, #FFE9D6)`,
    t: `color-mix(in srgb, ${skin} 58%, #7A6458)`,
    b: "#A88A76",
    p: "#E8A2A6",
    o: "#E8B04B",
    y: "#E6D3A3",
    Y: "#C9B27E",
  };
  const at = (col: number, row: number, c: string, cls = "") => `<rect${cls ? ` class="${cls}"` : ""} x="${left + col * u}" y="${top + row * u}" width="${u}" height="${u}" fill="${c}"/>`;
  // The head: each row is cut into runs of one colour, one rectangle each.
  let base = "";
  sp.rows.forEach((line, row) => {
    for (let i = 0; i < line.length; ) {
      let n = 1;
      while (line[i + n] === line[i]) n++;
      if (ink[line[i]]) base += `<rect x="${left + i * u}" y="${top + row * u}" width="${n * u}" height="${u}" fill="${ink[line[i]]}"/>`;
      i += n;
    }
  });
  const { eye: e, c, l, r } = sp;
  const R = r - 1; // the left column of the right eye
  const cheek = e + 3, m = sp.m ?? e + 5;
  const px = (pts: [number, number][], col = INK, cls = "") => pts.map(([i, j]) => at(i, j, col, cls)).join("");
  const span = (i0: number, i1: number, j: number): [number, number][] => Array.from({ length: i1 - i0 + 1 }, (_, k) => [i0 + k, j]);
  const skinAt = (i: number, j: number) => "sdbw".includes(sp.rows[j]?.[i] ?? ".");
  // Eyes: two squares by two, with a glint of light in the top corner. A blink takes the top row away for a moment.
  const open = (i: number, glint = true) => at(i, e, INK, "d-lid") + at(i + 1, e, glint ? "#FFFFFF" : INK, "d-lid") + px([[i, e + 1], [i + 1, e + 1]]);
  const eyes =
    mood === "laugh" && who !== "dad"
      ? px([[l, e], [l + 1, e], [l - 1, e + 1], [l + 2, e + 1], [R, e], [R + 1, e], [R - 1, e + 1], [R + 2, e + 1]]) // shut in a laugh: two small roofs
      : mood === "tired" || mood === "laugh" // behind glasses a laugh is a squint: roofs would fill the lenses
        ? px([[l, e + 1], [l + 1, e + 1], [R, e + 1], [R + 1, e + 1]]) // heavy lids: only the lower half shows
        : mood === "cross"
          ? px([[l, e], [l, e + 1], [l + 1, e + 1], [R + 1, e], [R, e + 1], [R + 1, e + 1]]) // the inner top corner cut: a glare
          : open(l) + open(R);
  // Brows, two rows over the eyes, only where there is skin (a fringe hides them). They say as much as the mouth.
  const BROW = `color-mix(in srgb, ${hair} 55%, ${INK})`;
  const brows = (pts: [number, number][]) => px(pts.filter(([i, j]) => skinAt(i, j)), BROW);
  const brow =
    who === "dad" // his glasses sit where brows would be
      ? ""
      : mood === "cross"
        ? brows([[l, e - 3], [l + 1, e - 2], [R + 1, e - 3], [R, e - 2]]) // down towards the nose
        : mood === "sad"
          ? brows([[l, e - 2], [l + 1, e - 3], [R + 1, e - 2], [R, e - 3]]) // up in the middle
          : mood === "surprised"
            ? brows([[l, e - 3], [l + 1, e - 3], [R, e - 3], [R + 1, e - 3]]) // raised high
            : brows([[l, e - 2], [l + 1, e - 2], [R, e - 2], [R + 1, e - 2]]);
  // Mouths sit on the rows from m. A wide frown only fits a wide chin: on a narrow one its corners would touch the jaw.
  const wide = skinAt(c - 3, m + 1) && skinAt(c + 3, m + 1);
  const mouth =
    mood === "laugh"
      ? px(span(c - 2, c + 2, m)) + px([[c - 2, m + 1], [c + 2, m + 1]]) + px(span(c - 1, c + 1, m + 1), MOUTH_RED) + px(span(c - 1, c + 1, m + 2))
      : mood === "surprised"
        ? px([[c, m], [c - 1, m + 1], [c + 1, m + 1], [c, m + 2]]) + at(c, m + 1, MOUTH_RED) // a small round O
        : mood === "meh"
          ? px(span(c - 2, c + 1, m + 1)) + at(c + 2, m, INK) // nearly straight, one corner a touch higher
          : mood === "tired"
            ? px(span(c - 1, c + 1, m + 1))
            : mood === "cross" || mood === "sad"
              ? wide
                ? px(span(c - 1, c + 1, m)) + px([[c - 2, m + 1], [c + 2, m + 1]])
                : px([[c, m], [c - 1, m + 1], [c + 1, m + 1]])
              : px([[c - 2, m], [c + 2, m]]) + px(span(c - 1, c + 1, m + 1));
  // The uncle's moustache covers his mouth: only a laugh or a word shows under it.
  const tash = px(span(c - 3, c + 3, m), hair);
  const under = (open: boolean) => tash + (open ? px(span(c - 1, c + 1, m + 1), MOUTH_RED) : "");
  // The one who speaks opens and closes the mouth in two frames, as in an old game.
  const frame = (inner: string, first: boolean) => `<g${first ? "" : ' visibility="hidden"'}>${inner}<animate attributeName="visibility" values="${first ? "visible;hidden" : "hidden;visible"}" keyTimes="0;0.5" calcMode="discrete" dur="0.44s" repeatCount="indefinite"/></g>`;
  const flip = (a: string, b: string) => frame(a, true) + frame(b, false);
  const talking = px(span(c - 1, c + 1, m)) + px([[c - 1, m + 1], [c + 1, m + 1]]) + at(c, m + 1, MOUTH_RED) + px(span(c - 1, c + 1, m + 2));
  // Eating, in frames as in the round look (style.css, .d-pm): chews with the lips shut, a step to one side and back,
  // the mood's own mouth while the hand is down, and open while the food is up at the mouth.
  const pm = (list: [string, string][]) => list.map(([k, svg], i) => `<g class="d-mf d-pm-${k}"${i ? ' opacity="0"' : ""}>${svg}</g>`).join("");
  const bite = px([[c, m], [c - 1, m + 1], [c + 1, m + 1], [c, m + 2]]) + at(c, m + 1, MOUTH_RED);
  const chewL = px([[c - 2, m], [c + 1, m]]) + px(span(c - 1, c, m + 1));
  const chewR = px([[c - 1, m], [c + 2, m]]) + px(span(c, c + 1, m + 1));
  const calm = mood === "meh" || mood === "tired" || mood === "cross" || mood === "sad";
  const said =
    who === "uncle"
      ? talks ? flip(under(false), under(true)) : calm ? under(false) : pm([["s", under(mood === "laugh" || mood === "surprised")], ["l", under(false)], ["r", under(false)], ["o", under(true)]])
      : mood === "surprised"
        ? mouth
        : talks
          ? flip(mouth, talking)
          : calm
            ? mouth
            : pm([["s", mouth], ["l", chewL], ["r", chewR], ["o", bite]]);
  const happyish = mood === "happy" || mood === "laugh" || mood === "surprised";
  const blush = happyish && who !== "dad" && who !== "visitor" ? px([[l - 2, cheek], [l - 1, cheek], [R + 2, cheek], [R + 3, cheek]], BLUSH) : "";
  // The nose: a small shadow under the middle of the eyes, never touching a narrow frown.
  const nose = who === "kid" || ((mood === "cross" || mood === "sad") && !wide) ? "" : px([[c, cheek - 1], [c, cheek]], ink.d);
  // Dad's glasses: a round frame round each eye with a pale lens beside it, joined over the nose, arms to the ears.
  const F = "#4A4048", LENS = "#DCE8EE";
  const ring = (i: number) =>
    px([...span(i - 1, i + 2, e - 1), [i - 2, e], [i + 3, e], [i - 2, e + 1], [i + 3, e + 1], ...span(i - 1, i + 2, e + 2)], F) + px([[i - 1, e], [i + 2, e], [i - 1, e + 1], [i + 2, e + 1]], LENS);
  const glasses = who === "dad" ? ring(l) + ring(R) + px([[c, e], [l - 3, e], [R + 4, e]], F) : "";
  // A tear for the girl when she is sad.
  const tear = who === "kid" && mood === "sad" ? px([[l, e + 2], [l, e + 3]], "#7FBCE6") : "";
  return `<g class="d-face d-${who}">${base}${nose}${blush}${glasses}${brow}${eyes}${tear}${said}</g>`;
}

function face(cx: number, cy: number, r: number, who: Seat, mood: Mood, talks = false) {
  const e = r * 0.4;
  const cross = mood === "cross";
  const meh = mood === "meh";
  const brows = cross
    ? `M${cx - e - 3} ${cy - r * 0.42} l6 2.2 M${cx + e + 3} ${cy - r * 0.42} l-6 2.2`
    : meh
      ? `M${cx - e - 3} ${cy - r * 0.36} h6 M${cx + e - 3} ${cy - r * 0.36} h6`
    : mood === "sad"
      ? `M${cx - e - 3} ${cy - r * 0.3} l6 -2.2 M${cx + e + 3} ${cy - r * 0.3} l-6 -2.2`
      : mood === "surprised"
      ? `M${cx - e - 3} ${cy - r * 0.5} q3 -3 6 0 M${cx + e - 3} ${cy - r * 0.5} q3 -3 6 0`
      : mood === "tired"
        ? `M${cx - e - 3} ${cy - r * 0.32} l6 -0.8 M${cx + e - 3} ${cy - r * 0.4} l6 0.8`
        : `M${cx - e - 3} ${cy - r * 0.3} q3 -2.4 6 0 M${cx + e - 3} ${cy - r * 0.3} q3 -2.4 6 0`;
  const mouth = cross || mood === "sad"
    ? `M${cx - r * 0.24} ${cy + r * 0.62} q${r * 0.24} -${r * 0.22} ${r * 0.48} 0`
    : meh
      ? `M${cx - r * 0.22} ${cy + r * 0.6} l${r * 0.44} -${r * 0.06}` // nearly straight, one corner a touch higher
    : mood === "tired"
      ? `M${cx - r * 0.2} ${cy + r * 0.58} h${r * 0.4}`
      : `M${cx - r * 0.28} ${cy + r * 0.52} q${r * 0.28} ${r * 0.3} ${r * 0.56} 0`;
  // Eyes: dots, or shut in a laugh, wide open in surprise, or heavy-lidded when tired.
  const eyes =
    mood === "laugh"
      ? `<path d="M${cx - e - r * 0.16} ${cy + 0.6} q${r * 0.16} -${r * 0.24} ${r * 0.32} 0 M${cx + e - r * 0.16} ${cy + 0.6} q${r * 0.16} -${r * 0.24} ${r * 0.32} 0" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>`
      : mood === "surprised"
        ? `<circle class="d-eye" cx="${cx - e}" cy="${cy}" r="${r * 0.16}" fill="${INK}"/><circle class="d-eye" cx="${cx + e}" cy="${cy}" r="${r * 0.16}" fill="${INK}"/>`
        : mood === "tired"
          ? `<path d="M${cx - e - r * 0.13} ${cy} a${r * 0.13} ${r * 0.13} 0 0 0 ${r * 0.26} 0 z M${cx + e - r * 0.13} ${cy} a${r * 0.13} ${r * 0.13} 0 0 0 ${r * 0.26} 0 z" fill="${INK}"/><path d="M${cx - e - r * 0.17} ${cy} h${r * 0.34} M${cx + e - r * 0.17} ${cy} h${r * 0.34}" stroke="${INK}" stroke-width="1" stroke-linecap="round"/>`
          : `<circle class="d-eye" cx="${cx - e}" cy="${cy}" r="${r * 0.125}" fill="${INK}"/>
    <circle class="d-eye" cx="${cx + e}" cy="${cy}" r="${r * 0.125}" fill="${INK}"/>
    <circle class="d-eye" cx="${cx - e + r * 0.05}" cy="${cy - r * 0.05}" r="${r * 0.04}" fill="#FFFFFF"/><circle class="d-eye" cx="${cx + e + r * 0.05}" cy="${cy - r * 0.05}" r="${r * 0.04}" fill="#FFFFFF"/>`;
  // A moving mouth is drawn shape by shape, never stretched: the frames take turns (style.css, .d-mf).
  // Eating: a few chews with the lips shut, the usual smile while the hand goes back down, a round open mouth when
  // the food comes up, and chewing again. Talking: open, half open, round, shut.
  const my = cy + r * 0.52;
  const lips = (d: string) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`;
  const inside = (d: string) => `<path d="${d}" fill="#8A3B3B"/>`;
  // Chewing: the lips shut in a small, content smile that moves a little to one side and back, rounder, then flatter.
  // Someone laughing chews with a wider smile.
  const wide = mood === "laugh" ? 1.3 : 1;
  const chew = (s: 1 | -1) => lips(`M${cx - r * 0.19 * wide + s * r * 0.06} ${my + r * 0.05} q${r * 0.19 * wide} ${r * (s > 0 ? 0.22 : 0.13) * wide} ${r * 0.38 * wide} 0`);
  const round = (rx: number, ry: number) => `<ellipse cx="${cx}" cy="${my + r * 0.12}" rx="${r * rx}" ry="${r * ry}" fill="#8A3B3B"/>`;
  const frames = (set: string, list: [string, string][]) =>
    list.map(([k, svg], i) => `<g class="d-mf d-${set}-${k}"${i ? ' opacity="0"' : ""}>${svg}</g>`).join("");
  // At rest: the mood's own mouth (a laugh is a wide open grin). Laughing or smiling, the mouth still eats and talks.
  const rest = mood === "laugh" ? inside(`M${cx - r * 0.3} ${cy + r * 0.46} q${r * 0.3} ${r * 0.5} ${r * 0.6} 0 z`) : lips(mouth);
  const mouthShape =
    mood === "surprised"
      ? `<ellipse cx="${cx}" cy="${cy + r * 0.6}" rx="${r * 0.12}" ry="${r * 0.16}" fill="#8A3B3B"/>`
      : talks
        ? frames("tm", [["s", rest], ["o", inside(`M${cx - r * 0.22} ${my} q${r * 0.22} ${r * 0.42} ${r * 0.44} 0 z`)], ["h", inside(`M${cx - r * 0.2} ${my + r * 0.04} q${r * 0.2} ${r * 0.2} ${r * 0.4} 0 z`)], ["m", round(0.11, 0.09)]])
        : cross || meh || mood === "tired" || mood === "sad"
          ? rest
          : frames("em", [["s", rest], ["l", chew(1)], ["r", chew(-1)], ["o", round(0.15, 0.13)]]);
  const glasses =
    who === "dad"
      ? `<g fill="none" stroke="${INK}" stroke-width="1.4"><circle cx="${cx - e}" cy="${cy}" r="${r * 0.3}"/><circle cx="${cx + e}" cy="${cy}" r="${r * 0.3}"/><path d="M${cx - e + r * 0.3} ${cy} h${2 * e - r * 0.6} M${cx - e - r * 0.3} ${cy} l-${r * 0.3} -1.5 M${cx + e + r * 0.3} ${cy} l${r * 0.3} -1.5"/></g>`
      : "";
  return `<g class="d-face d-${who}">
    ${cross || meh || mood === "tired" || mood === "sad" ? "" : `<circle cx="${cx - r * 0.6}" cy="${cy + r * 0.34}" r="${r * 0.2}" fill="#E58F86" opacity="0.45"/><circle cx="${cx + r * 0.6}" cy="${cy + r * 0.34}" r="${r * 0.2}" fill="#E58F86" opacity="0.45"/>`}
    <path d="${brows}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
    ${eyes}
    ${glasses}
    <path d="M${cx - 0.5} ${cy + r * 0.1} q${r * 0.16} ${r * 0.2} -${r * 0.02} ${r * 0.27}" fill="none" stroke="#B9805C" stroke-width="1.4" stroke-linecap="round"/>
    ${mouthShape}
  </g>`;
}

// Dad is fair, freshly shaved on top, with a short beard and glasses. Mum has dark hair. Their girl is about six.
const SKINS: Record<Seat, string> = { dad: "#F3CFB8", mum: "#E3AE86", kid: "#EDC09E", gran: "#DDAE8A", auntie: "#E6B691", uncle: "#D9A27C", visitor: "#C68E66" };

// What they wear tonight. tee = plain t-shirt; shirt = a collar and buttons; stripes and dots = a print;
// cardigan = open over a light top; pinafore = a dress with straps over a light t-shirt.
type Garment = "tee" | "shirt" | "stripes" | "dots" | "cardigan" | "pinafore";
// Under the table: long trousers, shorts (bare shins) or a skirt or dress (only bare shins show),
// and on their feet flip-flops or nothing at all, as at home in Vietnam.
type Bottom = { color: string; cut: "long" | "shorts" | "skirt" };
interface Outfit { color: string; kind: Garment; bottom: Bottom; feet: string | null } // feet = flip-flop colour, null = barefoot
const WARDROBE: Record<Who, { colors: string[]; kinds: Garment[] }> = {
  dad: { colors: ["#3E9BE0", "#4FAE7B", "#7C6FA8", "#3A446E", "#C96F53", "#8A9A5B"], kinds: ["tee", "shirt", "stripes", "shirt"] },
  mum: { colors: ["#E8A2A6", "#F2CB3D", "#4FAE7B", "#7FAECB", "#C96F53", "#7C6FA8"], kinds: ["tee", "cardigan", "dots", "tee", "stripes"] },
  kid: { colors: ["#F2CB3D", "#EE6A3F", "#E58FB4", "#4FAE7B", "#7FAECB", "#F3A47E"], kinds: ["tee", "pinafore", "stripes", "dots", "pinafore"] },
};
const BOTTOMS: Record<Who, Bottom[]> = {
  dad: [{ color: "#3A3F55", cut: "long" }, { color: "#8C7B66", cut: "shorts" }, { color: "#5E6B4A", cut: "long" }, { color: "#2F2F35", cut: "shorts" }, { color: "#B89F7A", cut: "long" }],
  mum: [{ color: "#2F2F35", cut: "long" }, { color: "#6B6299", cut: "skirt" }, { color: "#C9B08E", cut: "long" }, { color: "#3A446E", cut: "skirt" }],
  kid: [{ color: "#3E9BE0", cut: "shorts" }, { color: "#E58FB4", cut: "long" }, { color: "#4FAE7B", cut: "shorts" }, { color: "#7C6FA8", cut: "long" }],
};
const FLIPFLOPS = ["#3E9BE0", "#D9473F", "#4FAE7B", null, "#F2CB3D", null];
// A different combination every evening: each of them steps through their own colours and clothes at their own pace,
// so the same look comes back only rarely. Nobody wears the same colour as someone else at the table.
function outfits(day: number): Record<Who, Outfit> {
  const used: string[] = [];
  const pick = (who: Who, a: number, b: number): Outfit => {
    const w = WARDROBE[who];
    let i = (day * a + b) % w.colors.length;
    while (used.includes(w.colors[i])) i = (i + 1) % w.colors.length;
    used.push(w.colors[i]);
    const kind = w.kinds[(day * (a + 2) + b) % w.kinds.length];
    const bottoms = BOTTOMS[who];
    const bottom = kind === "pinafore" ? { color: w.colors[i], cut: "skirt" as const } : bottoms[(day * (a + 1) + b) % bottoms.length];
    return { color: w.colors[i], kind, bottom, feet: FLIPFLOPS[(day * (a + 3) + b * 2) % FLIPFLOPS.length] };
  };
  return { dad: pick("dad", 5, 0), mum: pick("mum", 1, 3), kid: pick("kid", 7, 2) };
}
const LIGHT_TOP = "#F4EEE4";

// One person sitting at the table (its top is at y = 210), seen from the front. The sizes follow a real seated body:
// the table reaches the chest, the seat is just under the table, the shins hang from the knees to the floor.
// dir = which side the eating hand is on: 1 right, -1 left. talks = the one who speaks tonight: they do not eat
// while they talk. MOVE = false draws one still picture (no motion wanted).
let MOVE = true;
// How fast each of them eats, and where in the bite they start, so the three never move together.
const PACE: Record<Seat, [number, number]> = { dad: [2.3, -0.2], mum: [2.7, -1.5], kid: [1.8, -0.9], gran: [3, -2], auntie: [2.5, -1.9], uncle: [2.2, -1.2], visitor: [2.8, -2.2] };
const SHOULDERS: Record<Seat, number> = { dad: 26, mum: 23.5, kid: 19, gran: 22, auntie: 24, uncle: 26, visitor: 24.5 }; // half the width

function person(who: Seat, x: number, outfit: Outfit, dir: 1 | -1, mood: Mood = "happy", talks = false) {
  const kind = outfit.kind;
  const color = kind === "pinafore" ? LIGHT_TOP : outfit.color; // the sleeves and the shirt under the dress
  const kid = who === "kid";
  const SKIN = SKINS[who];
  const neck = `color-mix(in srgb, ${SKIN} 86%, #8A5A3C)`;
  const gran = who === "gran"; // a little smaller than the other grown-ups
  const r = kid ? 14 : gran ? 15 : 16; // head
  const sh = SHOULDERS[who];
  const top = kid ? 181 : gran ? 170 : 166; // where the shoulders start: the table comes up to the chest
  const cy = top - r - (kid ? 5 : 7);
  const [dur, begin] = PACE[who];
  const eats = MOVE && !talks;
  // One bite: the hand waits at the bowl, goes up to the mouth, stays a moment and comes back down.
  // In the pixel look there are only two frames, as in an old game: hand down, hand up.
  const px = pixelLook();
  const cycle = (rest: string | number, up: string | number) =>
    px
      ? `values="${rest};${up};${rest}" keyTimes="0;0.55;1" calcMode="discrete" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"`
      : `values="${rest};${rest};${up};${up};${rest}" keyTimes="0;0.4;0.58;0.8;1" calcMode="spline" keySplines="0 0 1 1;0.4 0 0.2 1;0 0 1 1;0.4 0 0.2 1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"`;
  // The head comes down a little to meet the food (one whole square in the pixel look).
  const lean = eats ? `<animateTransform attributeName="transform" type="translate" ${cycle("0 0", px ? `0 ${PXS}` : `${dir * 1.6} 2.6`)}/>` : "";
  const hairColor = who === "mum" || who === "auntie" || who === "uncle" ? "#2B2326" : gran || who === "visitor" ? "#C9C4BA" : "#3A2A26";
  const back =
    who === "mum"
      ? `<path d="M${x - r - 4} ${cy + r + 12} v-${r + 12} a${r + 4} ${r + 4} 0 0 1 ${2 * r + 8} 0 v${r + 12} z" fill="${hairColor}"/>`
      : who === "auntie"
        ? // a short bob to the jaw
          `<path d="M${x - r - 3.5} ${cy + r * 0.7} v-${r * 0.7} a${r + 3.5} ${r + 3.5} 0 0 1 ${2 * r + 7} 0 v${r * 0.7} q-3 4 -6 0 h-${2 * r - 5} q-3 4 -6 0 z" fill="${hairColor}"/>`
        : gran
          ? // grey hair in a bun on top
            `<circle cx="${x}" cy="${cy - r - 2}" r="6.5" fill="${hairColor}"/>`
          : "";
  const hair =
    who === "visitor"
      ? // short white hair under a conical straw hat (nón lá), tied with a thin strap under the chin
        `<path d="M${x - r} ${cy - r * 0.2} a${r} ${r * 1.06} 0 0 1 ${2 * r} 0 q-${r} -${r * 0.8} -${2 * r} 0 z" fill="${hairColor}"/>
         <path d="M${x - r - 1} ${cy + 2} q${r + 1} ${r * 1.1} ${2 * r + 2} 0" fill="none" stroke="#8A6B48" stroke-width="0.8" opacity="0.7"/>
         <path d="M${x - r - 10} ${cy - r * 0.42} L${x} ${cy - r - 15} L${x + r + 10} ${cy - r * 0.42} Q${x} ${cy - r * 0.18} ${x - r - 10} ${cy - r * 0.42} Z" fill="#E6D3A3"/>
         <path d="M${x - r * 0.5} ${cy - r * 0.62} L${x} ${cy - r - 15} M${x + r * 0.5} ${cy - r * 0.62} L${x} ${cy - r - 15}" stroke="#C9B27E" stroke-width="0.9"/>
         <path d="M${x - r - 10} ${cy - r * 0.42} Q${x} ${cy - r * 0.18} ${x + r + 10} ${cy - r * 0.42}" fill="none" stroke="#B89A62" stroke-width="1.2"/>`
      : who === "uncle"
      ? // short black hair, and a moustache (drawn with it, over the face)
        `<path d="M${x - r} ${cy - r * 0.2} a${r} ${r * 1.06} 0 0 1 ${2 * r} 0 q-${r} -${r * 0.8} -${2 * r} 0 z" fill="${hairColor}"/>`
      : who === "mum" || who === "auntie" || gran
      ? `<path d="M${x - r - 1} ${cy} a${r + 1} ${r + 1} 0 0 1 ${2 * r + 2} 0 q-${r * 0.5} -${r * 0.75} -${r + 1} -${r * 0.45} q-${r * 0.6} ${r * 0.1} -${r + 1} ${r * 0.45} z" fill="${hairColor}"/>`
      : who === "dad"
        ? // a shaved head: only a shadow of hair on top, and a short trimmed beard along the jaw
          `<path d="M${x - r * 0.96} ${cy - r * 0.3} a${r} ${r * 1.06} 0 0 1 ${r * 1.92} 0 q-${r * 0.96} -${r * 0.62} -${r * 1.92} 0 z" fill="#8A7466" opacity="0.4"/>
           <path d="M${x - r} ${cy + 2} a${r} ${r * 1.06} 0 0 0 ${2 * r} 0 q-${r * 0.1} ${r * 0.42} -${r * 0.5} ${r * 0.42} q-${r * 0.5} -${r * 0.16} -${r} 0 q-${r * 0.4} 0 -${r * 0.5} -${r * 0.42} z" fill="#A88A76"/>`
        : // a girl: a fringe, and two small pigtails with pink ties
          `<circle cx="${x - r - 3}" cy="${cy + 5}" r="5.5" fill="${hairColor}"/><circle cx="${x + r + 3}" cy="${cy + 5}" r="5.5" fill="${hairColor}"/>
           <circle cx="${x - r}" cy="${cy + 1}" r="2.4" fill="#E8A2A6"/><circle cx="${x + r}" cy="${cy + 1}" r="2.4" fill="#E8A2A6"/>
           <path d="M${x - r - 0.5} ${cy + 1} a${r + 0.5} ${r + 0.5} 0 0 1 ${2 * r + 1} 0 q-${r} -${r * 0.55} -${2 * r + 1} 0 z" fill="${hairColor}"/>`;
  // Arms. The elbow rests on the edge of the table; the upper arm comes down to it from the shoulder.
  // A t-shirt or a dress has short sleeves, so the forearm is bare; a shirt or a cardigan covers it.
  const long = kind === "shirt" || kind === "cardigan";
  const armW = kid ? 8.4 : 10;
  const bare = `color-mix(in srgb, ${SKIN} 92%, #8A5A3C)`;
  const limb = long ? shade(color) : bare;
  const mouthY = cy + 3 + r * 0.52;
  const arm = (side: 1 | -1, eat: boolean) => {
    const sx = x + side * (sh - 5);
    const sy = top + 12;
    const ex = x + side * (sh + 6);
    const upper = `<path d="M${sx} ${sy} L${ex} 205" fill="none" stroke="${limb}" stroke-width="${armW}" stroke-linecap="round"/>
      ${long ? "" : `<path d="M${sx} ${sy} L${sx + (ex - sx) * 0.5} ${sy + (205 - sy) * 0.5}" fill="none" stroke="${shade(color)}" stroke-width="${armW + 1.6}" stroke-linecap="round"/>`}`;
    const fist = `<circle r="${kid ? 5 : 6}" fill="${SKIN}"/>`;
    if (!eat) {
      // The other hand lies on the table.
      const hx = x + side * (kid ? 10 : 13);
      return `${upper}<path d="M${ex} 205 L${hx} 202.5" fill="none" stroke="${limb}" stroke-width="${armW}" stroke-linecap="round"/><g transform="translate(${hx} 202.5)">${fist}</g>`;
    }
    // The eating hand: over the bowl with the chopsticks in the food, then up to the mouth, the chopsticks turning
    // to point at it. The elbow stays on the table, as it does when you eat rice from a bowl.
    const h0 = [x + side * (kid ? 9 : 22), kid ? 188 : 186]; // at the bowl
    const h1 = [x + side * (kid ? 10.5 : 11), mouthY + (kid ? 10 : 11)]; // at the mouth
    const tip = kid ? 9 : 11.5; // how far the chopsticks reach past the hand
    const turn0 = side * -8;
    const turn1 = side * 136;
    const go = (attr: string, n: 0 | 1) => (eats ? `<animate attributeName="${attr}" ${cycle(h0[n], h1[n])}/>` : "");
    return `${upper}<line x1="${ex}" y1="205" x2="${h0[0]}" y2="${h0[1]}" stroke="${limb}" stroke-width="${armW}" stroke-linecap="round">${go("x2", 0)}${go("y2", 1)}</line>
      <g transform="translate(${h0[0]} ${h0[1]})">${eats ? `<animateTransform attributeName="transform" type="translate" ${cycle(`${h0[0]} ${h0[1]}`, `${h1[0]} ${h1[1]}`)}/>` : ""}
        <g style="transform-box:view-box;transform-origin:0 0" transform="rotate(${turn0})">${eats ? `<animateTransform attributeName="transform" type="rotate" ${cycle(turn0, turn1)}/>` : ""}
          <path d="M-1.6 -${tip - 2.5} L-0.5 ${tip} M1.9 -${tip - 2.1} L0.9 ${tip}" stroke="#8A5A33" stroke-width="1.5" stroke-linecap="round"/>
        </g>${fist}
      </g>`;
  };
  // Shoulders a little wider than the waist, so nobody looks like a box.
  const waist = kid ? 2 : 4.5;
  const torso = `M${x - sh + waist} 226 L${x - sh} ${top + 13} a13 13 0 0 1 13 -13 h${2 * sh - 26} a13 13 0 0 1 13 13 L${x + sh - waist} 226 z`;
  const clip = `d-wear-${who}`;
  const print = (inner: string) => `<clipPath id="${clip}"><path d="${torso}"/></clipPath><g clip-path="url(#${clip})">${inner}</g>`;
  const rows = (step: number, f: (y: number, n: number) => string) =>
    Array.from({ length: Math.ceil((226 - top) / step) }, (_, n) => f(top + 6 + n * step, n)).join("");
  const clothes =
    kind === "stripes"
      ? print(rows(8, (y) => `<rect x="${x - sh}" y="${y}" width="${2 * sh}" height="3.2" fill="#FFFFFF" opacity="0.38"/>`))
      : kind === "dots"
        ? print(rows(8, (y, n) => Array.from({ length: 9 }, (_, i) => `<circle cx="${x - sh + (n % 2 ? 4 : 8) + i * 8}" cy="${y + 2}" r="1.4" fill="#FFFFFF" opacity="0.5"/>`).join("")))
        : kind === "shirt"
          ? `<path d="M${x} ${top + 9} V226" stroke="${shade(color)}" stroke-width="1"/>
             ${[16, 27, 38].map((d) => `<circle cx="${x + 2.4}" cy="${top + d}" r="1.1" fill="#F7F4EE"/>`).join("")}
             <path d="M${x - 10} ${top - 1} L${x - 1} ${top + 10} L${x - 3} ${top + 1} Z M${x + 10} ${top - 1} L${x + 1} ${top + 10} L${x + 3} ${top + 1} Z" fill="#F7F4EE"/>`
          : kind === "cardigan"
            ? `<path d="M${x - 9} ${top} L${x - 4} 226 H${x + 4} L${x + 9} ${top} Z" fill="${LIGHT_TOP}"/>
               <path d="M${x - 9} ${top} L${x - 4} 226 M${x + 9} ${top} L${x + 4} 226" stroke="${shade(color)}" stroke-width="1.6"/>
               ${[22, 34].map((d) => `<circle cx="${x - 6.5}" cy="${top + d}" r="1" fill="${shade(color)}"/>`).join("")}`
            : kind === "pinafore"
              ? `<path d="M${x - sh + 3} 226 L${x - 11} ${top + 14} H${x + 11} L${x + sh - 3} 226 Z" fill="${outfit.color}"/>
                 <path d="M${x - 9} ${top + 15} L${x - sh + 6} ${top + 2} M${x + 9} ${top + 15} L${x + sh - 6} ${top + 2}" stroke="${outfit.color}" stroke-width="3" stroke-linecap="round"/>
                 <circle cx="${x - 8}" cy="${top + 17}" r="1.1" fill="#F7F4EE"/><circle cx="${x + 8}" cy="${top + 17}" r="1.1" fill="#F7F4EE"/>`
              : "";
  // The chair. Everyone has the same one, so the girl's is too big for her: its back shows on both sides of her head.
  // The back posts and the rail are behind the sitter; under the seat the two front legs stand nearer to us (longer,
  // lighter) and the two back legs further away (shorter, darker, a little inside), which gives the chair its depth.
  const CHAIR = tableSet().chair;
  const cw = kid ? 29 : sh + 5; // half the width of the chair
  const railY = kid ? 153 : top - 12;
  const SEAT = 231;
  const bar = (px: number, from: number, to: number, w: number, c: string) => `<rect x="${px - w / 2}" y="${from}" width="${w}" height="${to - from}" rx="${w / 2}" fill="${c}"/>`;
  const chair = `${bar(x - cw + 6.5, SEAT, 258.5, 4.4, shade(CHAIR))}${bar(x + cw - 6.5, SEAT, 258.5, 4.4, shade(CHAIR))}
    ${bar(x - cw, railY, 266, 5, CHAIR)}${bar(x + cw, railY, 266, 5, CHAIR)}
    <rect x="${x - cw - 2.5}" y="${railY}" width="${2 * cw + 5}" height="9" rx="4.5" fill="${CHAIR}"/>
    <ellipse cx="${x - cw}" cy="266.6" rx="5" ry="1.3" fill="${INK}" opacity="0.12"/><ellipse cx="${x + cw}" cy="266.6" rx="5" ry="1.3" fill="${INK}" opacity="0.12"/>`;
  // The seat shows under the table, on both sides of the lap: that is what they sit on.
  const seat = `<rect x="${x - cw - 3}" y="${SEAT}" width="${2 * cw + 6}" height="6" rx="3" fill="${CHAIR}"/><rect x="${x - cw}" y="${SEAT + 6}" width="${2 * cw}" height="2.5" fill="${INK}" opacity="0.14"/>`;
  // The legs, seen from the front. The thighs lie on the seat and point at us, so all we see of them is the lap:
  // one wide shape at seat height with a round knee at each end, as wide as the hips. The shins hang from the knees,
  // narrowing to the ankle, and the feet point at us. The grown-ups' feet rest on the floor; the girl's do not reach
  // it, so she swings them. Long trousers, shorts or a skirt; flip-flops or bare feet.
  const b = outfit.bottom;
  const kw = kid ? 8.6 : 11.6; // width of the shin at the knee
  const aw = kid ? 5.8 : 7.6; // width at the ankle
  const apart = kid ? 7.4 : 11.2; // half the distance between the knees
  const capW = kw + (kid ? 3.4 : 4.6); // the knee: the end of the thigh, wider than the shin
  const capH = kid ? 12 : 15;
  const KNEE = 225;
  const footY = kid ? 252 : 265.5;
  const cloth = b.cut === "skirt" ? SKIN : b.color;
  const leg = (side: 1 | -1) => {
    const kx = x + side * apart;
    const ax = kx + side * (kid ? 0.6 : 1.6); // the ankle, a touch further out
    const fx = ax + side * (kid ? 1.2 : 2.2); // the foot points out a little
    const rx = kid ? 5 : 7.2;
    const ry = kid ? 2.8 : 3.6;
    const shin = `<path d="M${kx - kw / 2} ${KNEE + 6} L${ax - aw / 2} ${footY - 2.5} a${aw / 2} ${aw / 2} 0 0 0 ${aw} 0 L${kx + kw / 2} ${KNEE + 6} Z" fill="${SKIN}"/>
      <path d="M${kx + side * (kw / 2 - 2.6)} ${KNEE + capH} L${ax + side * (aw / 2 - 2)} ${footY - 3}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" opacity="0.07"/>`;
    const trouser =
      b.cut === "long"
        ? `<path d="M${kx - kw / 2 - 1.2} ${KNEE + 6} L${ax - aw / 2 - 2} ${footY - 5.5} H${ax + aw / 2 + 2} L${kx + kw / 2 + 1.2} ${KNEE + 6} Z" fill="${shade(b.color)}"/><path d="M${ax - aw / 2 - 2} ${footY - 6.1} H${ax + aw / 2 + 2}" stroke="${INK}" stroke-width="1.2" opacity="0.2"/>`
        : "";
    // A flip-flop: the sole shows all round the foot, the strap runs from between the toes to both sides.
    const sole = outfit.feet ? `<ellipse cx="${fx}" cy="${footY + 1.4}" rx="${rx + 1.4}" ry="${ry - 0.2}" fill="${shade(outfit.feet)}"/>` : "";
    const strap = outfit.feet
      ? `<path d="M${fx - rx * 0.66} ${footY - 0.8} L${fx} ${footY + ry * 0.6} L${fx + rx * 0.66} ${footY - 0.8}" fill="none" stroke="${outfit.feet}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<path d="M${fx - rx * 0.5} ${footY + ry * 0.5} v-1.4 M${fx} ${footY + ry * 0.7} v-1.5 M${fx + rx * 0.5} ${footY + ry * 0.5} v-1.4" stroke="${INK}" stroke-width="0.6" stroke-linecap="round" opacity="0.25"/>`;
    const knee = `<ellipse cx="${kx}" cy="${KNEE + capH - 0.2}" rx="${capW / 2 - 0.4}" ry="2" fill="${INK}" opacity="0.22"/>
      <rect x="${kx - capW / 2}" y="${KNEE}" width="${capW}" height="${capH}" rx="${capW / 2.2}" fill="${cloth}"/>
      <path d="M${kx - capW / 2 + 2.4} ${KNEE + capH - 4.8} q${capW / 2 - 2.4} 2.6 ${capW - 4.8} 0" fill="none" stroke="${INK}" stroke-width="0.9" stroke-linecap="round" opacity="0.16"/>`;
    const drawn = `${shin}${trouser}${knee}${sole}<ellipse cx="${fx}" cy="${footY}" rx="${rx}" ry="${ry}" fill="${SKIN}"/>${strap}`;
    return kid
      ? `<g class="d-swing" style="transform-box:view-box;transform-origin:${kx}px ${KNEE + 4}px;animation-delay:${side > 0 ? -0.9 : 0}s">${drawn}</g>`
      : `<ellipse cx="${fx}" cy="${footY + 3}" rx="${rx + 2.8}" ry="1.6" fill="${INK}" opacity="0.13"/>${drawn}`;
  };
  // The hips between the knees: the same cloth, a little in the shade.
  const lapW = apart + capW / 2 - 1;
  const lap = b.cut === "skirt" ? "" : `<rect x="${x - lapW}" y="${KNEE - 1}" width="${2 * lapW}" height="${capH - 3}" rx="5" fill="${shade(b.color)}"/>`;
  // A skirt or a dress is one piece of cloth across both knees.
  const hemW = apart + capW / 2 + (kid ? 2.5 : 3.5);
  const skirt = b.cut === "skirt" ? `<path d="M${x - hemW + 3} ${KNEE - 2} H${x + hemW - 3} L${x + hemW} ${KNEE + (kid ? 10 : 13.5)} q${-hemW} 4.5 ${-2 * hemW} 0 Z" fill="${b.color}"/><path d="M${x} ${KNEE + 3} v${kid ? 7 : 10}" stroke="${INK}" stroke-width="1" stroke-linecap="round" opacity="0.1"/>` : "";
  const legs = lap + leg(-1) + leg(1) + skirt;
  return `${chair}${seat}${legs}<g class="d-person d-p-${who}" style="--eat:${dur}s;--eat-d:${begin}s">
    ${back && !(px && (gran || who === "auntie")) ? `<g>${lean}${back}</g>` : ""}
    <path d="${torso}" fill="${color}"/>
    ${clothes}
    <path d="${torso}" fill="url(#d-side)"/>
    <rect x="${x - 5.5}" y="${cy + r - 4}" width="11" height="${top - cy - r + 9}" rx="5" fill="${neck}"/>
    <path d="M${x - 9} ${top} q9 9 18 0 z" fill="${neck}"/>
    <path d="M${x - 11} ${top + 0.5} q11 12 22 0" fill="none" stroke="${shade(color)}" stroke-width="2.2" stroke-linecap="round" opacity="0.7"/>
    <g>${lean}
    ${px ? pixelHead(who, x, cy + 3, SKIN, hairColor, mood, talks && MOVE) : `
    <circle cx="${x - r + 0.5}" cy="${cy + 3}" r="${r * 0.24}" fill="${SKIN}"/><circle cx="${x + r - 0.5}" cy="${cy + 3}" r="${r * 0.24}" fill="${SKIN}"/>
    <ellipse cx="${x}" cy="${cy}" rx="${r}" ry="${r * 1.06}" fill="${SKIN}"/>
    <ellipse cx="${x}" cy="${cy}" rx="${r}" ry="${r * 1.06}" fill="url(#d-side)" opacity="0.6"/>
    ${hair}
    ${
      who === "dad"
        ? `<ellipse cx="${x - r * 0.42}" cy="${cy - r * 0.7}" rx="${r * 0.3}" ry="${r * 0.14}" fill="#FFFFFF" opacity="0.35" transform="rotate(-24 ${x - r * 0.42} ${cy - r * 0.7})" style="transform-box:view-box"/>`
        : `<path d="M${x - r * 0.62} ${cy - r * 0.62} q${r * 0.36} -${r * 0.34} ${r * 0.86} -${r * 0.3}" fill="none" stroke="#FFFFFF" stroke-width="${kid ? 1.6 : 2}" stroke-linecap="round" opacity="0.2"/>`
    }
    ${face(x, cy + 3, r, who, mood, talks && MOVE)}`}
    ${who === "uncle" && !px ? `<path d="M${x - 5} ${cy + 3 + r * 0.42} q5 -3 10 0" fill="none" stroke="#2B2326" stroke-width="2.2" stroke-linecap="round"/>` : ""}
    ${who === "auntie" && !px ? `<circle cx="${x - r + 0.5}" cy="${cy + 7.5}" r="1.3" fill="#E8B04B"/><circle cx="${x + r - 0.5}" cy="${cy + 7.5}" r="1.3" fill="#E8B04B"/>` : ""}
    </g>
    ${arm(-dir as 1 | -1, false)}
    ${arm(dir, true)}
  </g>`;
}

// The family's goldfish in a round bowl on the sideboard (its top is at y = 150). It is always there.
// The fish swims slowly from side to side, turns round at the glass and wags its tail; now and then a bubble rises.
// With motion turned off it just floats in the middle (the transform attribute; the animation replaces it).
function fishbowl() {
  return `<g class="d-bowl">
    <ellipse cx="310" cy="150" rx="15" ry="2" fill="${INK}" opacity="0.14"/>
    <circle cx="310" cy="130" r="20" fill="#DCEBF6" opacity="0.85"/>
    <path d="M294 118 A20 20 0 1 0 326 118 Z" fill="#7FAECB" opacity="0.85"/>
    <path d="M298 146 A20 20 0 0 0 322 146 Z" fill="#E9D3A6"/>
    <circle cx="303" cy="145.5" r="1.6" fill="#C9B184"/><circle cx="318" cy="146" r="1.2" fill="#C9B184"/>
    <path class="d-weed" d="M314 146 q-3 -6 0 -11 q3 -5 0 -10 M317 146 q3 -5 0 -9" fill="none" stroke="#4FAE7B" stroke-width="1.8" stroke-linecap="round"/>
    <circle class="d-bub" cx="305" cy="138" r="1.2" fill="none" stroke="#F7F4EE" stroke-width="0.7"/>
    <circle class="d-bub b2" cx="308" cy="140" r="0.9" fill="none" stroke="#F7F4EE" stroke-width="0.7"/>
    <g class="d-swim" style="transform-box:view-box;transform-origin:0 0" transform="translate(310 132)">
      <path class="d-fin" d="M-4 0 L-9.5 -3.6 Q-8 0 -9.5 3.6 Z" fill="#F3A47E"/>
      <ellipse cx="0" cy="0" rx="5.2" ry="3.5" fill="#EE6A3F"/>
      <path d="M-0.5 -3.2 q1.5 -2 3.5 -0.6" fill="#F3A47E"/>
      <circle cx="2.6" cy="-0.8" r="0.8" fill="${INK}"/>
    </g>
    <ellipse cx="310" cy="112" rx="9" ry="1.8" fill="none" stroke="#F7F4EE" stroke-width="1.4"/>
    <path d="M296 124 a15 15 0 0 1 7 -9" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
  </g>`;
}

// What stands on the sideboard (its top is at y = 150): the goldfish, a radio or a television.
function onBoard() {
  if (D.board === "fish") return `<g transform="translate(7 0)">${fishbowl()}</g>`;
  if (D.board === "radio")
    return `<g transform="translate(7 0)">
      <ellipse cx="310" cy="150" rx="20" ry="2" fill="${INK}" opacity="0.14"/>
      <path d="M322 128 L335 108" stroke="#8A8F98" stroke-width="1.4" stroke-linecap="round"/><circle cx="335" cy="108" r="1.6" fill="#8A8F98"/>
      <path d="M298 128 v-4 a4 4 0 0 1 4 -4 h16 a4 4 0 0 1 4 4 v4" fill="none" stroke="#6A4A3C" stroke-width="2"/>
      <rect x="291" y="127" width="38" height="23" rx="5" fill="#C96F53"/>
      <rect x="291" y="143" width="38" height="7" rx="3.5" fill="${INK}" opacity="0.12"/>
      <circle cx="302" cy="138.5" r="7" fill="#6A4A3C"/>
      ${[[302, 138.5], [299, 136], [305, 136], [299, 141], [305, 141], [302, 134], [302, 143]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="0.8" fill="#C9A98F"/>`).join("")}
      <rect x="312" y="132" width="13" height="6" rx="2" fill="#FBE9A6"/><path d="M319 132.5 v5" stroke="#D9473F" stroke-width="1"/>
      <circle cx="315" cy="144" r="2" fill="${INK}"/><circle cx="322" cy="144" r="2" fill="${INK}"/>
      ${[[296, 119, ""], [306, 114, " n2"]].map(([a, b, c]) => `<g class="d-note${c}" fill="${INK}" stroke="${INK}"><ellipse cx="${a}" cy="${b}" rx="1.7" ry="1.3" stroke="none"/><path d="M${+a + 1.5} ${b} v-6.5 l3 1.2" fill="none" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/></g>`).join("")}
    </g>`;
  if (D.board === "tv")
    return `<g transform="translate(7 0)">
      <ellipse cx="310" cy="150" rx="23" ry="2" fill="${INK}" opacity="0.14"/>
      <path d="M310 119 L299 103 M310 119 L322 105" stroke="#8A8F98" stroke-width="1.4" stroke-linecap="round"/>
      <rect x="294" y="145" width="5" height="5" rx="1.5" fill="#4A382B"/><rect x="321" y="145" width="5" height="5" rx="1.5" fill="#4A382B"/>
      <rect x="288" y="117" width="44" height="30" rx="6" fill="#6E5540"/>
      <rect x="292" y="121" width="28" height="22" rx="5" fill="#7FB9EC"/>
      <path d="M292 136 q7 -6 14 0 t14 0 v2 a5 5 0 0 1 -5 5 h-18 a5 5 0 0 1 -5 -5 z" fill="#4FAE7B"/>
      <circle cx="313" cy="127" r="2.6" fill="#FBE9A6"/>
      <rect class="d-tv" x="292" y="121" width="28" height="22" rx="5" fill="#FFFFFF" opacity="0"/>
      <path d="M295 124 q3 -1.5 6 0" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="0.6"/>
      <circle cx="326" cy="125" r="1.9" fill="#E9D8C0"/><circle cx="326" cy="131" r="1.9" fill="#E9D8C0"/>
      <path d="M323.5 137 h5 M323.5 139.5 h5 M323.5 142 h5" stroke="#4A382B" stroke-width="0.9"/>
    </g>`;
  return "";
}

// A plant in the corner under the window: a monstera, a kumquat tree heavy with little orange fruit (with red
// envelopes on it, as at Tết), or a pot of bamboo. The feast always brings a kumquat tree, bought or not.
function cornerPlant(kind: string | undefined) {
  const x = 24;
  const pot = (c: string, rim: string) =>
    `<ellipse cx="${x}" cy="246" rx="15" ry="2.4" fill="${INK}" opacity="0.12"/>
     <path d="M${x - 11} 224 H${x + 11} L${x + 8.5} 245 H${x - 8.5} Z" fill="${c}"/>
     <rect x="${x - 12.5}" y="221" width="25" height="5" rx="2" fill="${rim}"/>`;
  if (kind === "kumquat") {
    const fruit = [[8, 170], [18, 160], [30, 166], [36, 182], [12, 190], [24, 184], [6, 204], [33, 200], [20, 204], [28, 152], [14, 176], [38, 194]]
      .map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2.6" fill="#F29A2E"/><circle cx="${a - 0.8}" cy="${b - 0.9}" r="0.8" fill="#FFFFFF" opacity="0.5"/>`)
      .join("");
    return `<g class="d-plant">
      <path d="M${x} 222 V196 M${x} 206 l-8 -8 M${x} 202 l9 -9" stroke="#7A5A3C" stroke-width="2.4" stroke-linecap="round"/>
      ${[[x, 178, 21], [x - 10, 190, 13], [x + 11, 188, 13], [x - 4, 160, 13], [x + 8, 164, 12]].map(([a, b, r]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="#4E8F4F"/>`).join("")}
      ${[[x - 8, 172, 8], [x + 6, 180, 9], [x, 158, 7]].map(([a, b, r]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="#63A55F"/>`).join("")}
      ${fruit}
      <rect x="${x - 15}" y="178" width="5" height="7" rx="1" fill="#D9473F"/><rect x="${x + 9}" y="194" width="5" height="7" rx="1" fill="#D9473F"/>
      <rect x="${x - 14}" y="180" width="3" height="1" fill="#E8B04B"/><rect x="${x + 10}" y="196" width="3" height="1" fill="#E8B04B"/>
      ${pot("#C8322E", "#E8B04B")}
    </g>`;
  }
  if (kind === "bamboo") {
    // Three straight canes with a ring at every joint and a few narrow leaves near the top.
    const cane = (cx: number, top: number, c: string) =>
      `<path d="M${cx} 223 V${top}" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/>
       ${Array.from({ length: Math.floor((223 - top) / 13) }, (_, k) => `<path d="M${cx - 2} ${212 - k * 13} h4" stroke="#3E7A50" stroke-width="1"/>`).join("")}`;
    const blade = (lx: number, ly: number, turn: number) =>
      `<path d="M0 0 Q4 -7 0 -15 Q-4 -7 0 0 Z" fill="#5DA85A" transform="translate(${lx} ${ly}) rotate(${turn})" style="transform-box:view-box"/>`;
    return `<g class="d-plant">
      ${cane(17, 176, "#7DBB5E")}${cane(24, 156, "#6CB04F")}${cane(31, 184, "#7DBB5E")}
      ${blade(17, 178, -50)}${blade(17, 190, -70)}${blade(24, 158, -30)}${blade(24, 158, 35)}${blade(24, 172, 65)}${blade(31, 186, 50)}${blade(31, 198, 72)}${blade(24, 184, -62)}
      ${pot("#F4EEE4", "#5B8FCF")}
    </g>`;
  }
  if (kind !== "monstera") return "";
  // Monstera leaves: a wide heart with deep cuts from the edge towards the middle rib, each on its own long stem.
  // The half away from the lamp is a little darker, and the leaves at the back are a darker green than those in front.
  const HALF = "C3 -0.5 8 -1 11 -4.5 L5.5 -6.5 L13 -9.5 C13.8 -11.5 13.6 -13.5 12.8 -15 L5.5 -12.5 L10.5 -19.5 C8 -22.5 4 -24 0 -24";
  const LEAF = `M0 0 ${HALF} C-4 -24 -8 -22.5 -10.5 -19.5 L-5.5 -12.5 L-12.8 -15 C-13.6 -13.5 -13.8 -11.5 -13 -9.5 L-5.5 -6.5 L-11 -4.5 C-8 -1 -3 -0.5 0 0 Z`;
  const leaf = (lx: number, ly: number, turn: number, k: number, c: string) =>
    `<path d="M${x} 222 Q${(x + lx) / 2 + (lx < x ? 3 : -3)} ${ly + 24} ${lx} ${ly}" fill="none" stroke="#3E7A50" stroke-width="1.7" stroke-linecap="round"/>
     <g transform="translate(${lx} ${ly}) rotate(${turn}) scale(${k})" style="transform-box:view-box">
       <path d="${LEAF}" fill="${c}"/>
       <path d="M0 0 ${HALF} Z" fill="${INK}" opacity="0.1"/>
       <path d="M0 -1 V-22" stroke="#8CC79D" stroke-width="0.9" stroke-linecap="round" fill="none"/>
     </g>`;
  return `<g class="d-plant">
    ${leaf(15, 176, -24, 0.9, "#2F7A4F")}${leaf(34, 180, 28, 0.82, "#2F7A4F")}
    ${leaf(13, 202, -46, 0.9, "#3F8F5E")}${leaf(39, 199, 54, 0.9, "#3F8F5E")}${leaf(25, 163, 3, 1, "#48A06A")}
    ${pot("#C2794F", "#A9643F")}
  </g>`;
}

// The three famous paintings, drawn in the game's own flat style. The people in them are drawn the way the family is
// (see face() and person()): the Mona Lisa is mum and the man on the bridge in The Scream is dad.
// In the pixel look a .d-glint (a glint in an eye, the line of a nose) is left out and a .d-eyeball grows a little: see pixelScene().
function paintings() {
  const star = ([x, y, r]: number[]) =>
    `<circle cx="${x}" cy="${y}" r="${r * 2.3}" fill="#C9D6A0" opacity="0.32"/><circle cx="${x}" cy="${y}" r="${r * 1.45}" fill="#EEE6A0" opacity="0.85"/><circle cx="${x}" cy="${y}" r="${r * 0.85}" fill="#F6D65A"/><circle cx="${x}" cy="${y}" r="${r * 0.35}" fill="#FFF9DC"/>`;
  // The Starry Night
  const starryStars = [[3.6, 2.6, 0.8], [9.4, 1.8, 0.7], [14.6, 1.3, 0.65], [19.8, 2.1, 0.7], [24.8, 4.3, 0.9], [9.6, 6.8, 0.9], [2.6, 12.2, 0.75], [12.6, 14.4, 1.25], [27.8, 10.4, 0.75]];
  const houses = [[10.8, 24, 2.4, 1.8], [13.8, 23.6, 2, 2.1], [20.8, 24, 2.6, 1.8], [24, 23.4, 2.2, 2.3], [27.4, 24.2, 2.6, 1.7], [30.8, 23.6, 2.2, 2.1], [33.6, 24.4, 2.6, 1.6], [15.6, 25.4, 2.4, 1.6], [22.4, 25.6, 2.6, 1.6], [28.8, 25.8, 2.4, 1.5]];
  const village = `
    ${[[11.8, 22.8, 2, 1.1], [26.2, 22.4, 2.4, 1.2], [32.4, 22.6, 2.2, 1], [21.2, 22.8, 1.6, 0.9]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#2C566C"/>`).join("")}
    ${houses.map(([x, y, w, h], i) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${i % 3 === 1 ? "#5A6E9A" : "#3B5592"}"/><path d="M${x - 0.3} ${y} L${x + w / 2} ${y - 1} L${x + w + 0.3} ${y} z" fill="#22356A"/>${i % 2 ? "" : `<rect x="${x + w / 2 - 0.35}" y="${y + 0.5}" width="0.7" height="0.6" fill="#F4D451"/>`}`).join("")}
    <rect x="17.6" y="22.6" width="2.8" height="2.8" fill="#C9D3E0"/><path d="M17.3 22.6 L19 21.4 L20.7 22.6 z" fill="#8E9CB4"/>
    <path d="M18.5 22.6 L19.1 16 L19.7 22.6 z" fill="#D5DDE8"/>
    <rect y="26.6" width="36" height="1.4" fill="#18285A"/>`;
  const cypress = `<path d="M4 28 C3.6 24 5 21 4.6 17 C4.4 13 6 9 6.4 5 C6.6 3 7 1.4 7.4 0.4 C7.8 3 8.6 5.4 8.4 8.4 C9.6 10.6 9 13 10.4 15.6 C11.6 18.4 10.6 21 12 24 C12.6 25.6 12.4 27 12.6 28 Z" fill="#1C281E"/>
    <path d="M7.2 3 C7 8 6 12 6.6 18 C7 22 6.4 25 6.8 28 M8.4 9 C9 13 8.4 17 9.4 21 C10 24 9.6 26 10.2 28 M5.6 14 C5.4 18 5.8 22 5.2 27" fill="none" stroke="#3A4A2C" stroke-width="0.5" stroke-linecap="round"/>
    <path d="M6.2 9 C6.6 12 7.6 15 7.4 20 M9.8 16 C10.6 19 10.2 23 11.2 26" fill="none" stroke="#4A3B2A" stroke-width="0.4" stroke-linecap="round"/>`;
  function starry() {
    return `<rect width="36" height="28" fill="#203C8A"/>
      <path d="M0 4.4 C4 2.6 8 5.6 12 4 M21 1.2 C24 0.4 26 2.2 28 1.4 M0 8.6 C3 7.6 5 9.4 8 8.4 M28 13.6 C31 13 33 14.2 36 13.6" stroke="#3F66B8" stroke-width="1" fill="none" stroke-linecap="round"/>
      <path d="M-1 13.6 C5 10.6 9 15.2 14.6 12.8 C19.6 10.6 21.6 7 26.4 8.4 C30.4 9.6 31.4 13.4 37 11.6" stroke="#7E9CD6" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M-1 13.6 C5 10.6 9 15.2 14.6 12.8 C19.6 10.6 21.6 7 26.4 8.4 C30.4 9.6 31.4 13.4 37 11.6" stroke="#C9D7E6" stroke-width="0.9" fill="none" stroke-linecap="round"/>
      <path d="M0 16.6 C6 14.8 12 17.4 18 15.4 C23 13.8 28 15.6 36 14.2" stroke="#5F82C8" stroke-width="1.4" fill="none"/>
      <path d="M12.6 9.8 C12 5.8 17.6 3.8 20.4 6.6 C22.6 9 20.4 12 17.8 11 C16 10.2 16.4 8 18.2 8.2" stroke="#9DB6E4" stroke-width="1.9" fill="none" stroke-linecap="round"/>
      <path d="M13.8 9.4 C13.6 6.6 17.6 5.2 19.6 7.2" stroke="#E2E6CF" stroke-width="0.45" fill="none" stroke-linecap="round"/>
      <path d="M21.6 13 C21.4 10.6 25 10 26 12 C26.8 13.8 24.6 14.8 23.6 13.6" stroke="#8FAADF" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      <circle cx="31.4" cy="4.8" r="4.4" fill="#E2DB8E" opacity="0.35"/><circle cx="31.4" cy="4.8" r="3.1" fill="#EFE4A0" opacity="0.75"/>
      <circle cx="31.4" cy="4.8" r="2.2" fill="#F2C443"/><circle cx="32.3" cy="4.1" r="1.75" fill="#EFE4A0"/>
      ${starryStars.map((s) => star(s)).join("")}
      <path d="M20 21.4 C24 19 27 19.2 29.6 17.8 C31.6 16.8 33 16 36 16.4 V23 H20 Z" fill="#2E4C92"/>
      <path d="M24 19.4 C27 18.2 30 18 33 17" stroke="#4C6EB4" stroke-width="0.6" fill="none"/>
      <path d="M8 22.8 C12 21.2 16 21.8 20 21 C24 20.4 28 21.4 36 20.6 V28 H8 Z" fill="#253F80"/>
      ${village}${cypress}`;
  }
  // people drawn the way the game draws its family
  // Everything here is in the game's own units: a head of radius 16 with its middle at 0 0, the shoulders 23 under it.
  // A painting then shrinks the whole person with one scale, so the eyes, cheeks, nose and mouth keep the game's proportions.
  const R = 16, E = R * 0.4;
  const eyes = (big = false) => `<circle class="d-eyeball" cx="${-E}" cy="0" r="${R * (big ? 0.17 : 0.125)}" fill="${INK}"/><circle class="d-eyeball" cx="${E}" cy="0" r="${R * (big ? 0.17 : 0.125)}" fill="${INK}"/>
    <g class="d-glint"><circle cx="${-E + R * 0.05}" cy="${-R * 0.05}" r="${R * 0.045}" fill="#FFFFFF"/><circle cx="${E + R * 0.05}" cy="${-R * 0.05}" r="${R * 0.045}" fill="#FFFFFF"/></g>`;
  const brows = `<path d="M${-E - 3} ${-R * 0.3} q3 -2.4 6 0 M${E - 3} ${-R * 0.3} q3 -2.4 6 0" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>`;
  const cheeks = `<circle cx="${-R * 0.6}" cy="${R * 0.34}" r="${R * 0.2}" fill="#E58F86" opacity="0.45"/><circle cx="${R * 0.6}" cy="${R * 0.34}" r="${R * 0.2}" fill="#E58F86" opacity="0.45"/>`;
  const nose = `<path class="d-glint" d="M-0.5 ${R * 0.1} q${R * 0.16} ${R * 0.2} ${-R * 0.02} ${R * 0.27}" fill="none" stroke="#B9805C" stroke-width="1.4" stroke-linecap="round"/>`;
  const torso = (sh: number, top: number, bottom: number, waist = 4.5) => `M${-sh + waist} ${bottom} L${-sh} ${top + 13} a13 13 0 0 1 13 -13 h${2 * sh - 26} a13 13 0 0 1 13 13 L${sh - waist} ${bottom} z`;
  const place = (x: number, y: number, s: number, inner: string) => `<g transform="translate(${x} ${y}) scale(${s})" style="transform-box:view-box">${inner}</g>`;

  // Mona Lisa, painted as mum
  // Mum from the game (her skin, her long dark hair with the fringe swept to one side) sits as in the original:
  // the body turned three quarters to her right (our left), the face turned back to us, the shoulders sloping,
  // her right hand on the arm of the chair and the left one laid over its wrist. The figure makes the same pyramid.
  const MUM = { skin: "#E3AE86", neck: "#CF9A71", hair: "#2B2326", hairLight: "#4A3D40", dress: "#3B3A22", dressLine: "#56532F", sleeve: "#8A6A30", sleeveDark: "#6E5226", chair: "#5A3A1E" };
  function monaMum() {
    const c = MUM, r = R, fx = -2.2; // the face is turned a little to her right, so the eyes, nose and mouth sit a little to our left
    const hand = `color-mix(in srgb, ${c.skin} 94%, #8A5A3C)`;
    return `
      <path d="M${-r - 4} ${r + 14} v${-(r + 14)} a${r + 4} ${r + 4} 0 0 1 ${2 * r + 8} 0 v${r + 14} z" fill="${c.hair}"/>
      <path d="M-44 96 L-38 46 Q-35 30 -19 26 L14 22 Q29 21 33 35 L40 96 Z" fill="${c.dress}"/>
      <path d="M-30 44 Q-28 60 -24 70 M24 38 Q27 54 26 66" stroke="${c.dressLine}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <rect x="-5.5" y="8" width="11" height="20" fill="${c.neck}"/>
      <path d="M-19 26 Q-5 41 14 22 Z" fill="${c.skin}"/>
      <path d="M-19 26 Q-5 41 14 22" fill="none" stroke="#6E5A2A" stroke-width="1.6"/>
      <path d="M-36 42 Q-42 56 -28 63" stroke="${c.sleeve}" stroke-width="11" fill="none" stroke-linecap="round"/>
      <path d="M31 34 Q38 50 24 59 Q8 63 -6 60" stroke="${c.sleeve}" stroke-width="11" fill="none" stroke-linecap="round"/>
      <path d="M31 38 Q35 50 24 56" stroke="${c.sleeveDark}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.7"/>
      <rect x="-52" y="64" width="34" height="8" rx="4" fill="${c.chair}"/>
      <ellipse cx="-19" cy="63" rx="8.5" ry="5" fill="${hand}"/>
      <ellipse cx="-8" cy="60" rx="9" ry="5" fill="${c.skin}"/>
      <path d="M-12 62 l-1.5 2.6 M-8 62.6 l-1 2.8 M-4 62.4 l-0.6 2.8" stroke="${hand}" stroke-width="1" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="${r}" fill="${c.skin}"/>
      <path d="M${-r - 1} 0 a${r + 1} ${r + 1} 0 0 1 ${2 * r + 2} 0 q${-r * 0.5} ${-r * 0.75} ${-(r + 1)} ${-r * 0.45} q${-r * 0.6} ${r * 0.1} ${-(r + 1)} ${r * 0.45} z" fill="${c.hair}"/>
      <path d="M${-r * 0.2} ${-r * 0.86} q${r * 0.3} ${r * 0.1} ${r * 0.55} ${r * 0.4}" stroke="${c.hairLight}" stroke-width="2" fill="none" stroke-linecap="round"/>
      <g transform="translate(${fx} 0)">${cheeks}${eyes()}${brows}${nose}
        <path d="M${-R * 0.2} ${R * 0.56} q${R * 0.2} ${R * 0.13} ${R * 0.4} 0" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/></g>`;
  }
  // The land behind her, as in the original: a winding road on the left, a bridge on the right,
  // and the horizon on the right a little higher than on the left, at the height of her eyes.
  const MONA_LAND = `<rect width="36" height="28" fill="#B4BE9C"/><rect width="36" height="5" fill="#C9CFAE"/>
    <path d="M0 12 V7.4 L1.6 6.2 L2.8 7.6 L4 5.6 L5.6 7.2 L7 6.2 L8.6 8.2 L10 7.4 L11.6 9.6 L12.4 12 Z" fill="#8FA29A"/>
    <path d="M23.6 9.6 L25 6.8 L26.6 7.6 L28 4.8 L29.6 6.2 L31 4 L32.6 5.8 L34 4.8 L36 6.2 V9.6 Z" fill="#8FA29A"/>
    <rect x="0" y="11.2" width="12.4" height="1.2" fill="#A2B6AE"/><rect x="23" y="9.4" width="13" height="1.4" fill="#A2B6AE"/>
    <path d="M0 12.2 C3 11.4 8 11.6 12.4 12.4 V18 H0 Z" fill="#7F8656"/><path d="M23 10.8 C27 10.2 32 10.8 36 10.4 V17 H23 Z" fill="#7F8656"/>
    <path d="M1.4 17.4 C4 16.2 7.4 16.4 6.2 15 C5.2 13.8 8.2 13.2 10.2 12.6" stroke="#C7A46A" stroke-width="0.8" fill="none" stroke-linecap="round"/>
    <path d="M27 14 q1 -1.2 2 0 q1 -1.2 2 0 q1 -1.2 2 0" stroke="#B8A070" stroke-width="0.7" fill="none"/>
    <path d="M0 18 C4 17 8 17.6 12 17.2 V28 H0 Z M24 16.2 C28 16.6 32 15.8 36 16.6 V28 H24 Z" fill="#7A5A34"/>`;
  const mona = MONA_LAND + place(17.6, 7.2, 0.3, monaMum());

  // The Scream: bolder bands, and the screamer drawn like the family
  const SC = { sky: "#E5552E", red: "#C8361F", orange: "#F07A2E", yellow: "#FFC04A", cream: "#FFE09A", fjord: "#23408A", fjordLine: "#5B7ED0", shore: "#1E2450", hills: "#3F7A5E", hillsLine: "#62A07E", deck: "#C9813F", deckLine: "#A8662F", rail: "#5A2E16", railLight: "#F2A055", men: "#26223A" };
  const railY = (x: number) => 8.2 + x * 16 / 36;
  function screamBg(c = SC) {
    const posts = [3, 6, 9, 21, 24, 27, 30, 33].map((x) => `<path d="M${x} ${railY(x) + 0.6} v2.6" stroke="${c.rail}" stroke-width="0.7"/>`).join("");
    return `<rect width="36" height="28" fill="${c.sky}"/>
      <path d="M0 0 H36 V2.4 C29 4.2 22 0.8 14 2.8 C8 4.2 4 2 0 3 Z" fill="${c.red}"/>
      <path d="M0 3.6 C7 2.4 12 5.4 20 3.8 C27 2.4 31 5.4 36 4 V6.6 C30 8 26 5.2 19 6.8 C11 8.4 6 5.8 0 7 Z" fill="${c.orange}"/>
      <path d="M0 7.6 C7 6.6 13 9 21 7.6 C28 6.4 32 8.8 36 8 V9.8 C30 10.6 26 9 20 10 C12 11.2 6 9.4 0 10.4 Z" fill="${c.yellow}"/>
      <path d="M0 8.6 C7 7.8 13 10 21 8.8 C28 7.8 32 9.6 36 9" stroke="${c.cream}" stroke-width="0.8" fill="none"/>
      <path d="M4 11 C11 10.2 18 11.2 24 10.7 C28 10.4 31 10.8 33 11.3 C29 12.4 27 14 25 16 C22.4 18.6 19 19.6 15.6 18.8 C11.6 17.8 8.6 15 4 14 Z" fill="${c.fjord}"/>
      <path d="M8 12.6 C13 11.8 19 12.6 24 12 M11 14.8 C15 15.6 20 14.6 23 13.6 M14 17 C17 17.6 20.4 16.6 22.6 15.2" stroke="${c.fjordLine}" stroke-width="0.9" fill="none" stroke-linecap="round"/>
      <path d="M3 10.9 C10 10 18 10.6 26 10.2 C30 10 32 10.4 34 11 C28 11.4 18 11.6 3 11.9 Z" fill="${c.shore}"/>
      <path d="M24.6 13.6 C27.4 11.8 31 11.2 36 11.4 V28 H22 C24.4 24 22.6 18 24.6 13.6 Z" fill="${c.hills}"/>
      <path d="M27.4 13 C26 17 27 21 25.8 26 M31 12.4 C29.6 16.6 30.6 21 29.6 26 M34.4 12 C33 16 34 20 33 25" stroke="${c.hillsLine}" stroke-width="0.9" fill="none" stroke-linecap="round"/>
      <path d="M0 8.2 L36 24.2 V28 H0 Z" fill="${c.deck}"/>
      <path d="M0 13 L34 28 M0 17.4 L24 28 M0 22 L13 28" stroke="${c.deckLine}" stroke-width="0.8"/>
      ${posts}
      <path d="M0 10 L36 26" stroke="${c.railLight}" stroke-width="1"/>
      <path d="M0 8.2 L36 24.2" stroke="${c.rail}" stroke-width="1.8"/>
      <path d="M0 11.6 L36 27.6" stroke="${c.rail}" stroke-width="0.8"/>
      <path d="M1.2 15 V9.8 q0 -0.9 0.75 -0.9 q0.75 0 0.75 0.9 V15 Z M3.4 15.6 V10.6 q0 -0.9 0.7 -0.9 q0.7 0 0.7 0.9 V15.6 Z" fill="${c.men}"/>
      <path d="M1.1 9 h1.7 M3.3 9.8 h1.6" stroke="${c.men}" stroke-width="0.6"/>`;
  }
  // The screamer is dad from the game: his shaved head, his short beard and his glasses, the hands pressed to the cheeks,
  // the eyes wide and the mouth a tall O. As in the original he stands low in the middle, a thin neck under a long head,
  // the elbows down and the forearms up to the face, in a dark coat.
  function screamer({ skin = "#F3CFB8", coat = "#2A2340", sleeve = "#3A3256" } = {}) {
    const sh = 19, top = R + 14; // the shoulders sit lower than at the table: the neck shows
    const hand = `color-mix(in srgb, ${skin} 74%, #8A5A3C)`;
    const neck = `color-mix(in srgb, ${skin} 84%, #8A5A3C)`;
    return `
      <rect x="-4.5" y="10" width="9" height="${top - 8}" fill="${neck}"/>
      <path d="${torso(sh, top, 150, 1)}" fill="${coat}"/>
      <path d="M-10 ${top + 1} L0 ${top + 9} L10 ${top + 1}" fill="none" stroke="${sleeve}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M${-sh + 5} ${top + 8} L${-sh - 4} ${top + 30} L${-R * 0.9} ${R * 0.55} M${sh - 5} ${top + 8} L${sh + 4} ${top + 30} L${R * 0.9} ${R * 0.55}" stroke="${sleeve}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <ellipse cx="0" cy="0" rx="${R * 0.9}" ry="${R * 1.1}" fill="${skin}"/>
      <path d="M${-R * 0.86} ${-R * 0.34} a${R * 0.86} ${R} 0 0 1 ${R * 1.72} 0 q${-R * 0.86} ${-R * 0.6} ${-R * 1.72} 0 z" fill="#8A7466" opacity="0.4" class="d-glint"/>
      <path d="M${-R * 0.9} 2 a${R * 0.9} ${R * 1.1} 0 0 0 ${R * 1.8} 0 q${-R * 0.1} ${R * 0.42} ${-R * 0.44} ${R * 0.46} q${-R * 0.46} ${-R * 0.18} ${-R * 0.92} 0 q${-R * 0.34} 0 ${-R * 0.44} ${-R * 0.46} z" fill="#A88A76"/>
      ${eyes(true)}
      <g fill="none" stroke="${INK}" stroke-width="1.4"><circle cx="${-E}" cy="0" r="${R * 0.3}"/><circle cx="${E}" cy="0" r="${R * 0.3}"/><path d="M${-E + R * 0.3} 0 h${2 * E - R * 0.6}"/></g>
      <ellipse cx="0" cy="${R * 0.6}" rx="${R * 0.17}" ry="${R * 0.3}" fill="#6A2A2A"/>
      <ellipse cx="${-R * 0.88}" cy="${R * 0.2}" rx="5" ry="8" fill="${hand}"/><ellipse cx="${R * 0.88}" cy="${R * 0.2}" rx="5" ry="8" fill="${hand}"/>`;
  }
  const scream = screamBg() + place(15.4, 14.2, 0.34, screamer());
  return { starry: starry(), scream, mona };
}
const ART = paintings();
// Framed pictures on the wall between the lamp and mum. The first frame: Saigon by night (Landmark 81), Prague by day
// (the astronomical clock), or the Mona Lisa. A second, smaller frame hangs below it to the left: The Scream,
// The Starry Night, or an abstract Reddit poster.
// Every picture is drawn for a 36 x 28 window whose corner is at 0, 0, and moved and scaled into its frame.
const PICTURES: Record<string, string> = {
  // Saigon at night: Landmark 81, the stepped tower with its spire, lit from inside, the lower towers around it,
  // trees on the bank and the river with the lights in it. A crescent moon and a few stars.
  saigon: `<rect width="36" height="28" fill="#171C3D"/><rect y="11" width="36" height="10" fill="#232A56"/><rect y="16" width="36" height="5" fill="#313769"/>
    <circle cx="30" cy="4.6" r="2.3" fill="#F7F4EE"/><circle cx="31" cy="3.9" r="2" fill="#171C3D"/>
    ${[[4, 3], [9, 6.5], [23, 2.5], [26.5, 8], [33.5, 9], [6.5, 9.5]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="0.45" fill="#F7F4EE"/>`).join("")}
    <path d="M1 20.5 v-7 h3.4 v7 z M5.2 20.5 v-9.5 h1.6 v-1.2 h1.4 v1.2 h1 v9.5 z M21.6 20.5 v-8.6 h3 v8.6 z M25.4 20.5 v-6 h3.6 v6 z M29.8 20.5 v-10.4 l2.2 -1.4 l2.2 1.4 v10.4 z" fill="#0F1430"/>
    ${[[1.8, 14.6], [3, 16.4], [1.8, 18.2], [6, 12.4], [7.6, 14.2], [6, 16], [7.6, 17.8], [22.4, 13.2], [23.6, 15], [22.4, 16.8], [23.6, 18.6], [26.4, 15.4], [27.8, 17.2], [30.8, 11.4], [32.6, 13.2], [30.8, 15], [32.6, 16.8], [30.8, 18.6]].map(([a, b]) => `<rect x="${a}" y="${b}" width="0.9" height="0.9" fill="#FBE9A6" opacity="0.85"/>`).join("")}
    <path d="M15 0.8 V3.4" stroke="#C9D4F2" stroke-width="0.5" stroke-linecap="round"/><circle cx="15" cy="0.9" r="0.55" fill="#EE6A3F"/>
    <path d="M11.4 20.5 V12.6 h0.9 V8.6 h0.9 V5.4 h0.8 V3.4 h2 V5.4 h0.8 V8.6 h0.9 V12.6 h0.9 V20.5 z" fill="#4A5B94"/>
    <path d="M15 3.4 h1 V5.4 h0.8 V8.6 h0.9 V12.6 h0.9 V20.5 H15 z" fill="#35437A"/>
    <path d="M13.3 5.6 V20.5 M15 3.6 V20.5 M16.7 5.6 V20.5" stroke="#262F5C" stroke-width="0.35"/>
    ${[4.6, 6.4, 7.6, 9.6, 10.8, 12, 13.8, 15, 16.2, 17.4, 18.6].map((y, i) => `<path d="M${y < 5.4 ? 14.4 : y < 8.6 ? 13.6 : y < 12.6 ? 12.7 : 11.9} ${y} h${y < 5.4 ? 1.2 : y < 8.6 ? 2.8 : y < 12.6 ? 4.6 : 6.2}" stroke="#FBE9A6" stroke-width="0.45" stroke-dasharray="${i % 2 ? "1.1 0.5" : "0.7 0.4"}" opacity="0.9"/>`).join("")}
    <path d="M0 21 q1.5 -2.4 3.2 -0.8 q1.6 -2 3.4 -0.2 q2 -1.6 3.6 0.4 q1 -1 2 0.6 z M18 21 q1.4 -1.8 3 -0.4 q1.8 -2 3.6 -0.2 q1.8 -1.8 3.6 0 q2 -1.8 3.8 0 q1.8 -1.4 4 0.6 z" fill="#17402F"/>
    <rect y="20.8" width="36" height="7.2" fill="#0F1533"/>
    <path d="M13.2 21.8 v4.6 M15 21.6 v5.4 M16.8 21.8 v4.6 M6.6 21.8 v2.6 M31.8 21.8 v3 M23 21.8 v2.2" stroke="#FBE9A6" stroke-width="0.8" stroke-dasharray="0.8 0.7" opacity="0.5"/>
    <path d="M2 23.4 h5 M21 24.6 h6 M9 26.4 h7 M27 26.8 h6" stroke="#4A5B94" stroke-width="0.5" stroke-linecap="round" opacity="0.8"/>
    <path d="M22.6 25.2 h6.2 l-1 1.5 h-4.2 z" fill="#070A1C"/><rect x="24.2" y="23.9" width="2.8" height="1.3" fill="#070A1C"/><rect x="24.8" y="24.3" width="0.7" height="0.6" fill="#FBE9A6"/>`,
  // Prague by day: the Old Town Hall tower with the astronomical clock (the blue and gold dial, the calendar dial
  // under it), the spires of the Týn church behind, pastel houses with red roofs and the cobbles of the square.
  prague: `<rect width="36" height="28" fill="#A8D3EE"/><rect y="14" width="36" height="8" fill="#C6E3F3"/>
    <ellipse cx="6" cy="4.6" rx="4" ry="1.5" fill="#FFFFFF" opacity="0.9"/><ellipse cx="8.4" cy="3.6" rx="2.4" ry="1.4" fill="#FFFFFF" opacity="0.9"/><ellipse cx="30.5" cy="3" rx="3" ry="1.1" fill="#FFFFFF" opacity="0.8"/>
    <path d="M25 22 V11.5 l0.5 -1 V8.4 l1.5 -5.4 l1.5 5.4 v2.1 l0.4 1 h1.2 l0.4 -1 V8.4 l1.5 -5.4 l1.5 5.4 v2.1 l0.5 1 V22 z" fill="#6F6C82"/>
    <path d="M25.8 8.6 l0.5 -2 l0.5 2 z M27.7 8.6 l0.5 -2 l0.5 2 z M30.3 8.6 l0.5 -2 l0.5 2 z M32.2 8.6 l0.5 -2 l0.5 2 z" fill="#57546A"/>
    <rect x="26.5" y="12.4" width="1" height="2.2" rx="0.5" fill="#3F3D52"/><rect x="31" y="12.4" width="1" height="2.2" rx="0.5" fill="#3F3D52"/>
    <path d="M-1 14.2 L3.5 9.6 L8 14.2 z" fill="#C8553D"/><rect x="0" y="14" width="7.4" height="8" fill="#F3DCA6"/>
    <path d="M7 15 L10 11.8 L13 15 z" fill="#B8483A"/><rect x="7.4" y="14.8" width="5.4" height="7.2" fill="#E9A9A0"/>
    <path d="M22.6 16.6 L25.6 13.4 L28.6 16.6 z" fill="#B8483A"/><rect x="23" y="16.4" width="5.4" height="5.6" fill="#F6EDDD"/>
    <path d="M28 16 L32.2 12 L36.4 16 z" fill="#C8553D"/><rect x="28.4" y="15.8" width="7.6" height="6.2" fill="#BFD9B0"/>
    ${[[1.4, 15.6], [4.4, 15.6], [1.4, 18.6], [4.4, 18.6], [8.6, 16.4], [10.8, 16.4], [8.6, 19], [10.8, 19], [24.2, 17.8], [26.2, 17.8], [29.8, 17.4], [32.2, 17.4], [34.4, 17.4]].map(([a, b]) => `<rect x="${a}" y="${b}" width="1.1" height="1.5" rx="0.3" fill="#6A5A4A" opacity="0.75"/>`).join("")}
    <path d="M12.6 6.6 L18 0.4 L23.4 6.6 z" fill="#46566B"/><path d="M18 0.4 L23.4 6.6 H18 z" fill="#38465A"/>
    <path d="M12.3 7 l0.9 -2.8 l0.9 2.8 z M21.9 7 l0.9 -2.8 l0.9 2.8 z" fill="#38465A"/>
    <rect x="13" y="6.4" width="10" height="15.6" fill="#DDBE86"/><rect x="18" y="6.4" width="5" height="15.6" fill="#C9A86E"/>
    <rect x="12.4" y="6.2" width="11.2" height="1.3" rx="0.4" fill="#B8956A"/>
    <rect x="15.3" y="8.3" width="1.5" height="1.7" rx="0.4" fill="#3F5F8F"/><rect x="19.2" y="8.3" width="1.5" height="1.7" rx="0.4" fill="#3F5F8F"/>
    <circle cx="18" cy="13.6" r="3.5" fill="#E8B04B"/><circle cx="18" cy="13.6" r="2.9" fill="#2F5FA8"/>
    <path d="M15.2 14.2 a2.9 2.9 0 0 0 5.6 0 z" fill="#E0703A"/><circle cx="18" cy="13.6" r="2.9" fill="none" stroke="#1F3F78" stroke-width="0.3"/>
    <circle cx="18.7" cy="13" r="1.5" fill="none" stroke="#F6D98A" stroke-width="0.45"/>
    <path d="M18 13.6 L20.3 11.9 M18 13.6 L16.6 15.4" stroke="${INK}" stroke-width="0.4" stroke-linecap="round"/><circle cx="18" cy="13.6" r="0.5" fill="#F6D98A"/>
    <circle cx="18" cy="19.4" r="2.1" fill="#E8B04B"/><circle cx="18" cy="19.4" r="1.4" fill="#F6EDDD"/><circle cx="18" cy="19.4" r="0.5" fill="#B8862E"/>
    <rect y="22" width="36" height="6" fill="#D6C7AE"/>
    <path d="M0 23.6 h36 M0 25.6 h36" stroke="#C2B196" stroke-width="0.35"/><path d="M3 22 v1.6 M9 22 v1.6 M15 22 v1.6 M21 22 v1.6 M27 22 v1.6 M33 22 v1.6 M6 23.6 v2 M12 23.6 v2 M18 23.6 v2 M24 23.6 v2 M30 23.6 v2" stroke="#C2B196" stroke-width="0.35"/>
    ${[[6, "#D9473F"], [10.4, "#3E6FB0"], [26.6, "#4FAE7B"]].map(([a, c]) => `<circle cx="${a}" cy="23" r="0.6" fill="#E3AE86"/><rect x="${+a - 0.6}" y="23.5" width="1.2" height="2" rx="0.5" fill="${c}"/>`).join("")}`,
  // The Mona Lisa, painted as mum. The key is still "meme": whoever bought the old cat meme has her now.
  meme: ART.mona,
  // Ninh Binh is no longer sold, but whoever bought it still has it on the wall until they hang something else.
  // Ninh Binh: limestone hills, a slow river between rice fields, and a small boat with a rower in a straw hat.
  ninhbinh: `<rect width="36" height="28" fill="#CFE6EC"/><circle cx="29" cy="5" r="2.6" fill="#FBE9A6"/>
    <path d="M0 18 v-7 q3 -8 6.5 -1 q2 -6 5 1 q1.5 3 2.5 7 z" fill="#5F9A6E"/><path d="M19 18 q2 -12 6 -3 q2 -7 5.5 0 q2 -3 5.5 0 v3 z" fill="#4E8F5C"/>
    <path d="M10 18 q3 -9 6.5 -1 q1.4 -3 3.5 1 z" fill="#86B98A"/>
    <rect y="18" width="36" height="10" fill="#C9D46A"/>
    <path d="M0 21 h36 M0 24.5 h36" stroke="#AEBB4E" stroke-width="0.7"/>
    <path d="M13 18 C19 20 9 23 15 28 H27 C19 24 29 21 21 18 Z" fill="#6FB6C9"/>
    <path d="M15 24 h6.5 l-1.2 1.6 h-4.1 z" fill="#6A4A3C"/><path d="M17.2 23.9 v-1.6" stroke="${INK}" stroke-width="0.8"/><path d="M15.6 22.3 l1.6 -1.6 l1.6 1.6 z" fill="#E6D3A3"/>`,
  // The Scream, with dad on the bridge. The key is still "dog": whoever bought the old dog meme has it now.
  dog: ART.scream,
  // The Starry Night: the cypress, the swirls of wind, the moon and the stars over the village with its spire.
  starry: ART.starry,
  // An abstract poster in Reddit's orange: a round white head with two eyes and an antenna, cut into plain shapes.
  reddit: `<rect width="36" height="28" fill="#FF5A1F"/><circle cx="6" cy="23" r="9" fill="#FF7A45"/><rect x="26" y="0" width="10" height="10" fill="#E8431A"/>
    <ellipse cx="18" cy="16.5" rx="10" ry="7.4" fill="#FBF9F5"/>
    <circle cx="8.6" cy="11.4" r="2.5" fill="#FBF9F5"/><circle cx="27.4" cy="11.4" r="2.5" fill="#FBF9F5"/>
    <circle cx="14" cy="15.6" r="1.9" fill="#FF5A1F"/><circle cx="22" cy="15.6" r="1.9" fill="#FF5A1F"/>
    <path d="M14 19.6 q4 2.6 8 0" fill="none" stroke="${INK}" stroke-width="1" stroke-linecap="round"/>
    <path d="M18 9.2 L20 3.6 L25 4.8" fill="none" stroke="#FBF9F5" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="26.4" cy="5" r="2.1" fill="#FBF9F5"/>`,
  // The Smoking skeleton, after Van Gogh's skull with a burning cigarette (1886): earned in hardcore, never sold.
  // A dark olive ground, the skull with its shoulders, a cigarette in the teeth and a thin curl of smoke.
  skull: `<rect width="36" height="28" fill="#2C2B22"/><rect y="20" width="36" height="8" fill="#24231C"/>
    <path d="M6 28 q5 -6 12 -6 q7 0 12 6 z" fill="#3A382D"/>
    <path d="M9 24.6 q4.5 -1.8 9 -1.8 q4.5 0 9 1.8" fill="none" stroke="#D9D1BB" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M18 19.6 v8.4" stroke="#D9D1BB" stroke-width="1.6" stroke-dasharray="1.2 0.7"/>
    <ellipse cx="18" cy="10.6" rx="6.6" ry="6.4" fill="#ECE5D0"/>
    <path d="M13.2 13.4 q0 4.6 2.4 5.8 h4.8 q2.4 -1.2 2.4 -5.8 z" fill="#ECE5D0"/>
    <ellipse cx="15.4" cy="11.2" rx="1.8" ry="2" fill="#2C2B22"/><ellipse cx="20.6" cy="11.2" rx="1.8" ry="2" fill="#2C2B22"/>
    <path d="M18 13.2 l-0.9 1.9 h1.8 z" fill="#2C2B22"/>
    <path d="M15.4 17 h5.2 M16.4 16.2 v1.6 M17.4 16.2 v1.6 M18.4 16.2 v1.6 M19.4 16.2 v1.6" stroke="#8C8470" stroke-width="0.4"/>
    <path d="M14.2 7.6 q1.8 -2.4 4.6 -2.2" fill="none" stroke="#FFFFFF" stroke-width="0.8" stroke-linecap="round" opacity="0.5"/>
    <path d="M19.4 17.3 L27.2 18.6" stroke="#F5F0E4" stroke-width="1.1" stroke-linecap="round"/><circle cx="27.4" cy="18.6" r="0.7" fill="#E2572B"/>
    <path d="M27.6 17.6 q-1.6 -2 0 -3.8 q1.6 -1.8 0 -3.8 q-1.2 -1.6 0.4 -3.4" fill="none" stroke="#B9B2A0" stroke-width="0.6" stroke-linecap="round" opacity="0.7"/>`,
};
// The frame the Smoking skeleton earns: bronze, silver, gold (base, highlight, shadow). The other pictures have a plain white one.
const SKULL_FRAMES = [
  ["#A86F35", "#E0A86C", "#5E3A1A"],
  ["#A9B1BC", "#EEF2F6", "#5F6773"],
  ["#D6A22C", "#FAE08A", "#7E5B0E"],
];
// An old, ornate frame around a picture of w by h at x, y, b wide: bevelled (lit from the top left), a line of small
// beads along its middle, a rosette in each corner and a little diamond in the middle of each side, and a dark lip
// next to the picture.
function ornateFrame(x: number, y: number, w: number, h: number, b: number, tier: number) {
  const [base, light, dark] = SKULL_FRAMES[Math.max(0, Math.min(2, tier - 1))];
  const X = x - b, Y = y - b, W = w + 2 * b, H = h + 2 * b;
  const p = (pts: number[][]) => pts.map(([a, c]) => `${+a.toFixed(2)},${+c.toFixed(2)}`).join(" ");
  const m = b / 2; // the middle of the frame
  const corners = [[X + m, Y + m], [X + W - m, Y + m], [X + m, Y + H - m], [X + W - m, Y + H - m]];
  const sides = [[X + W / 2, Y + m], [X + W / 2, Y + H - m], [X + m, Y + H / 2], [X + W - m, Y + H / 2]];
  const d = b * 0.3;
  return `<rect x="${X + 1}" y="${Y + 1.5}" width="${W}" height="${H}" rx="${b * 0.35}" fill="${INK}" opacity="0.14"/>
    <rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="${b * 0.35}" fill="${dark}"/>
    <rect x="${X + 0.35}" y="${Y + 0.35}" width="${W - 0.7}" height="${H - 0.7}" rx="${b * 0.3}" fill="${base}"/>
    <polygon points="${p([[X + 0.35, Y + 0.35], [X + W - 0.35, Y + 0.35], [x + w, y], [x, y]])}" fill="${light}" opacity="0.75"/>
    <polygon points="${p([[X + 0.35, Y + 0.35], [x, y], [x, y + h], [X + 0.35, Y + H - 0.35]])}" fill="${light}" opacity="0.45"/>
    <polygon points="${p([[X + 0.35, Y + H - 0.35], [x, y + h], [x + w, y + h], [X + W - 0.35, Y + H - 0.35]])}" fill="${dark}" opacity="0.45"/>
    <polygon points="${p([[X + W - 0.35, Y + 0.35], [X + W - 0.35, Y + H - 0.35], [x + w, y + h], [x + w, y]])}" fill="${dark}" opacity="0.28"/>
    <rect x="${X + m}" y="${Y + m}" width="${W - b}" height="${H - b}" fill="none" stroke="${light}" stroke-width="${b * 0.16}" stroke-linecap="round" stroke-dasharray="0.01 ${b * 0.42}"/>
    ${corners.map(([a, c]) => `<circle cx="${a}" cy="${c}" r="${b * 0.36}" fill="${light}"/><circle cx="${a}" cy="${c}" r="${b * 0.17}" fill="${dark}"/>`).join("")}
    ${sides.map(([a, c]) => `<path d="M${a} ${c - d} L${a + d} ${c} L${a} ${c + d} L${a - d} ${c} Z" fill="${light}" stroke="${dark}" stroke-width="${b * 0.06}"/>`).join("")}
    <rect x="${x - 0.5}" y="${y - 0.5}" width="${w + 1}" height="${h + 1}" fill="none" stroke="${dark}" stroke-width="1"/>`;
}
function framed(id: string, kind: string | undefined, x: number, y: number, k: number) {
  const art = kind && PICTURES[kind];
  if (!art) return "";
  const w = 36 * k;
  const h = 28 * k;
  const frame =
    kind === "skull"
      ? ornateFrame(x, y, w, h, 4.6, Number(D.skull ?? 1))
      : `<rect x="${x - 2.5}" y="${y - 1.5}" width="${w + 8}" height="${h + 8}" rx="5" fill="${INK}" opacity="0.1"/>
    <rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="5" fill="#FBF9F5"/>`;
  return `${frame}
    <g class="d-fine"><clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5"/></clipPath>
    <g clip-path="url(#${id})"><g transform="translate(${x} ${y}) scale(${k})" style="transform-box:view-box">${art}</g></g></g>`;
}
// The Smoking skeleton grows in like a keepsake on the morning it comes (or gets a better frame).
const wallPicture = () => framed("d-pic", D.picture, 215, 52, 1) + (D.picture2 === "skull" ? arrive("skull", framed("d-pic2", "skull", 197, 97, 0.72)) : framed("d-pic2", D.picture2, 197, 97, 0.72));

// The lamp over the table. A bare bulb to begin with; a shade can be bought: enamel in the colour of the evening,
// a round paper lantern, or woven rattan.
function ceilingLamp(color: string) {
  return `<line x1="180" y1="0" x2="180" y2="${LAMP_DROP + 2}" stroke="${INK}" stroke-width="1.6"/><g transform="translate(0 ${LAMP_DROP})">${lampShape(color)}</g>`;
}
const LAMP_DROP = 11; // how far the lamp hangs below where it used to: about 15 % lower
function lampShape(color: string) {
  const wire = (to: number) => `<line x1="180" y1="0" x2="180" y2="${to}" stroke="${INK}" stroke-width="1.6"/>`;
  if (D.lamp === "enamel")
    return `${wire(40)}<circle cx="180" cy="73" r="5.5" fill="#FBE9A6"/><circle cx="180" cy="73" r="9" fill="#FBE9A6" opacity="0.3"/>
      <rect x="174.5" y="38" width="11" height="7" rx="2.5" fill="${shade(color)}"/>
      <path d="M152 70 a28 28 0 0 1 56 0 z" fill="${color}"/>
      <path d="M180 42 a28 28 0 0 1 28 28 h-28 z" fill="${INK}" opacity="0.08"/>
      <path d="M159.5 61 a21.5 21.5 0 0 1 11 -13" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.4"/>
      <rect x="150" y="67.5" width="60" height="4.5" rx="2.25" fill="${shade(color)}"/>`; // the bulb first: the shade hides its top
  if (D.lamp === "paper")
    return `${wire(40)}<rect x="175" y="39" width="10" height="4" rx="1.5" fill="#8A6B48"/>
      <ellipse cx="180" cy="62" rx="23" ry="20" fill="#FBF3DF"/><ellipse cx="180" cy="64" rx="12" ry="11" fill="#FBE9A6" opacity="0.75"/>
      <path d="M158.5 55 q21.5 5 43 0 M157 62 q23 6 46 0 M158.5 69 q21.5 5 43 0 M163 75.5 q17 4 34 0 M163 48.5 q17 4 34 0" fill="none" stroke="#E2D2AE" stroke-width="0.9"/>
      <rect x="175" y="80.5" width="10" height="3" rx="1.5" fill="#8A6B48"/>`;
  if (D.lamp === "rattan")
    return `${wire(44)}<circle cx="180" cy="76" r="5.5" fill="#FBE9A6"/>
      <path d="M150 74 q2 -30 30 -30 q28 0 30 30 z" fill="#C99A5B"/>
      <path d="M156 60 q24 7 48 0 M152 68 q28 8 56 0 M164 51 q16 5 32 0 M168 45 q-10 12 -11 29 M180 44 v30 M192 45 q10 12 11 29 M174 44.5 q-4 14 -4 29.5 M186 44.5 q4 14 4 29.5" fill="none" stroke="#A67A3E" stroke-width="0.9"/>
      <rect x="149" y="72" width="62" height="3.5" rx="1.75" fill="#A67A3E"/>`;
  return `${wire(63)}<rect x="176.5" y="61" width="7" height="8" rx="1.5" fill="${INK}"/><circle cx="180" cy="74" r="6" fill="#FBE9A6"/><circle cx="180" cy="74" r="10" fill="#FBE9A6" opacity="0.35"/>`;
}

// Keepsakes: gifts for long water streaks (CONFIG.keepsakes). They come into the picture as D.clock, D.rug,
// D.lights, D.bird, D.lantern, D.drum and D.goldcat. A round rug under the table; on the wall a clock over the sideboard and a string of
// coloured lights; a songbird in a brass cage hanging from the ceiling (not at a feast: a lantern hangs there).
// Where each keepsake is in the room: the middle and the size of the ring that lights up a new one.
const NEW_SPOT: Record<string, [number, number, number, number]> = { clock: [316, 70, 20, 20], rug: [180, 267, 158, 14], lights: [250, 38, 116, 14], bird: [272, 49, 20, 20], lantern: [345, 62, 16, 26], drum: [277, 105, 23, 23], goldcat: [140, 93, 23, 25], skull: [210, 107, 21, 17] };
// The keepsake that came this morning grows into its place (D.fresh names it); the rest are simply there.
const arrive = (id: string, svg: string) => (D.fresh === id ? `<g class="d-arrive">${svg}</g>` : svg);
function rug() {
  if (!D.rug) return "";
  return arrive("rug", `<ellipse cx="180" cy="267" rx="150" ry="8.5" fill="#B5553F"/><ellipse cx="180" cy="267" rx="128" ry="5.4" fill="#C96F53"/>
    <ellipse cx="180" cy="267" rx="140" ry="7" fill="none" stroke="#F1D9A8" stroke-width="1.2" stroke-dasharray="5 4"/>`);
}
function keepsakes(feast: boolean) {
  let out = "";
  if (D.lights) {
    const BULBS = ["#EE6A3F", "#F2CB3D", "#4FAE7B", "#3E9BE0", "#E8A2A6"];
    const swag = (x0: number, x1: number, n: number) =>
      [0.14, 0.38, 0.62, 0.86].map((u, j) => {
        const x = x0 + (x1 - x0) * u;
        const y = 31 + 30 * u * (1 - u) + 2.6; // the wire sags 7.5 in the middle; the bulb hangs just under it
        const c = BULBS[(n + j) % BULBS.length];
        return `<circle cx="${x}" cy="${y}" r="5" fill="${c}" opacity="0.22"/><circle cx="${x}" cy="${y}" r="2.5" fill="${c}"/>`;
      }).join("");
    out += arrive("lights", `<path d="M138 31 Q200 46 262 31 Q311 46 360 31" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.55"/>${swag(138, 262, 0)}${swag(262, 360, 4)}`);
  }
  if (D.clock)
    out += arrive("clock", `<circle cx="317.5" cy="71.5" r="13" fill="${INK}" opacity="0.1"/><circle cx="316" cy="70" r="13" fill="#8A6B48"/><circle cx="316" cy="70" r="10.4" fill="#FBF9F5"/>
      <path d="M316 61.4 v2 M316 76.6 v2 M307.4 70 h2 M322.6 70 h2" stroke="#8A6B48" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M316 70 V63.4 M316 70 l4.6 2.6" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/><circle cx="316" cy="70" r="1.3" fill="#D9473F"/>`);
  if (D.bird && !feast)
    out += arrive("bird", `<path d="M272 0 V34" stroke="${INK}" stroke-width="0.8" opacity="0.5"/><circle cx="272" cy="34.5" r="1.8" fill="none" stroke="#B8862E" stroke-width="1"/>
      <path d="M264 57 h16" stroke="#8A6B48" stroke-width="1.2" stroke-linecap="round"/>
      <ellipse cx="271" cy="53.4" rx="4.2" ry="3.2" fill="#F2CB3D"/><circle cx="274.6" cy="50.6" r="2.3" fill="#F2CB3D"/><path d="M276.6 50.4 l2.4 0.7 l-2.4 0.8 z" fill="#EE6A3F"/>
      <circle cx="275.1" cy="50.2" r="0.5" fill="${INK}"/><path d="M267.4 53 l-3.4 1.8 l3.2 0.6 z" fill="#E0B02E"/>
      <path d="M261 47 a11 11 0 0 1 22 0 V60 H261 Z M265 39.6 V60 M268.5 36.8 V60 M272 36 V60 M275.5 36.8 V60 M279 39.6 V60" fill="none" stroke="#B8862E" stroke-width="1"/>
      <rect x="259" y="59.5" width="26" height="3.2" rx="1.6" fill="#B8862E"/>`);
  // 50 days: a red silk lantern from Hoi An, hanging in the corner right of the clock.
  if (D.lantern)
    out += arrive("lantern", `<path d="M345 0 V46" stroke="${INK}" stroke-width="0.8" opacity="0.5"/>
      <circle cx="345" cy="61" r="17" fill="#F6B84B" opacity="0.16"/>
      <rect x="341" y="45" width="8" height="3.4" rx="1.2" fill="#B8862E"/>
      <ellipse cx="345" cy="61" rx="10.5" ry="13" fill="#D9473F"/>
      <path d="M345 48 v26 M340.4 49.4 q-4.6 11.6 0 23.2 M349.6 49.4 q4.6 11.6 0 23.2" fill="none" stroke="#B5342E" stroke-width="0.9"/>
      <path d="M338.2 54 a10 12 0 0 1 3.4 -4.6" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.45"/>
      <rect x="341" y="73.6" width="8" height="3.4" rx="1.2" fill="#B8862E"/>
      <path d="M345 77 v5 M343.4 82 v7 M345 82 v8.4 M346.6 82 v7" stroke="#F2CB3D" stroke-width="1" stroke-linecap="round"/>`);
  // 75 days: a bronze drum (the Dong Son kind, with the star in the middle) on the wall above the sideboard's left end.
  if (D.drum) {
    const star = Array.from({ length: 24 }, (_, k) => {
      const a = (k * Math.PI) / 12 - Math.PI / 2;
      const r = k % 2 ? 2.6 : 6.4;
      return `${(277 + r * Math.cos(a)).toFixed(1)} ${(105 + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
    const studs = Array.from({ length: 16 }, (_, k) => {
      const a = (k * Math.PI) / 8;
      return `<circle cx="${(277 + 13.6 * Math.cos(a)).toFixed(1)}" cy="${(105 + 13.6 * Math.sin(a)).toFixed(1)}" r="0.8" fill="#E4BE86"/>`;
    }).join("");
    out += arrive("drum", `<path d="M277 84 v5" stroke="${INK}" stroke-width="0.8" opacity="0.5"/>
      <circle cx="278.5" cy="106.5" r="17" fill="${INK}" opacity="0.12"/>
      <circle cx="277" cy="105" r="17" fill="#7E5630"/><circle cx="277" cy="105" r="15.6" fill="#A8743F"/>
      <circle cx="277" cy="105" r="11.4" fill="none" stroke="#7E5630" stroke-width="1"/><circle cx="277" cy="105" r="8.6" fill="#B98A52"/>
      ${studs}<polygon points="${star}" fill="#EBCB96"/><circle cx="277" cy="105" r="1.5" fill="#7E5630"/>
      <path d="M264.6 97.4 a14.6 14.6 0 0 1 7.4 -6.2" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/>`);
  }
  // 100 days: a golden lucky cat on its own little shelf between the window and the lamp. Its paw waves and it glints.
  if (D.goldcat) {
    const wave = MOVE ? ` class="d-paw"` : "";
    const glint = (x: number, y: number, k: number, cls: string) =>
      `<path${MOVE ? ` class="d-glint ${cls}"` : ""} d="M${x} ${y - 3 * k} q0.5 ${2.5 * k} ${3 * k} ${3 * k} q-${2.5 * k} 0.5 -${3 * k} ${3 * k} q-0.5 -${2.5 * k} -${3 * k} -${3 * k} q${2.5 * k} -0.5 ${3 * k} -${3 * k} z" fill="#FFF3B8"/>`;
    out += arrive("goldcat", `<circle cx="140" cy="92" r="20" fill="#F6D24B" opacity="0.2"/>
      <rect x="126" y="108" width="28" height="3.4" rx="1.7" fill="#8A6B48"/><path d="M131 111.4 l3 5 M149 111.4 l-3 5" stroke="#6E5540" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M131.6 108 q-2.4 -14 8.4 -14 q10.8 0 8.4 14 z" fill="#EDBA24"/>
      <path${wave} d="M146.4 97 q5 -1.4 4.4 -7.6 q-0.3 -3 -2.8 -2.8 q-2.4 0.2 -2.3 3 q0.1 2.6 -1.5 4 z" fill="#F6D24B" stroke="#C99212" stroke-width="0.6"/>
      <ellipse cx="140" cy="103" rx="4.4" ry="4" fill="#FBE58A"/><circle cx="140" cy="103" r="2.2" fill="none" stroke="#C99212" stroke-width="0.7"/>
      <path d="M133.4 81.6 l-0.6 -5.4 l4.6 2.6 z M146.6 81.6 l0.6 -5.4 l-4.6 2.6 z" fill="#EDBA24"/><path d="M134.4 80.4 l-0.2 -2.6 l2.2 1.3 z M145.6 80.4 l0.2 -2.6 l-2.2 1.3 z" fill="#D9473F"/>
      <ellipse cx="140" cy="86.4" rx="8.2" ry="7.2" fill="#F6D24B"/>
      <path d="M135.2 85.6 q1.6 -1.8 3.2 0 M141.6 85.6 q1.6 -1.8 3.2 0" fill="none" stroke="${INK}" stroke-width="0.9" stroke-linecap="round"/>
      <path d="M139.2 88 h1.6 l-0.8 1 z" fill="#D9473F"/><path d="M140 89 q-1.4 1.6 -2.6 0.6 M140 89 q1.4 1.6 2.6 0.6" fill="none" stroke="${INK}" stroke-width="0.7" stroke-linecap="round"/>
      <path d="M133.4 93.6 q6.6 3 13.2 0" fill="none" stroke="#D9473F" stroke-width="1.8" stroke-linecap="round"/><circle cx="140" cy="95.8" r="1.5" fill="#FFF3B8" stroke="#C99212" stroke-width="0.5"/>
      <path d="M134 82.6 a7 6 0 0 1 3.6 -2.6" fill="none" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round" opacity="0.6"/>
      ${glint(128.5, 84, 0.9, "")}${glint(152, 100.5, 0.65, "g2")}`);
  }
  // A keepsake that came this morning is lit up (D.fresh names it): once it has grown in, a golden ring pulses around it twice and fades.
  const spot = D.fresh ? NEW_SPOT[D.fresh] : undefined;
  // Two lines (dark amber under bright yellow) so it shows on a pale wall too, with a faint warm tint inside.
  if (spot) {
    const e = `cx="${spot[0]}" cy="${spot[1]}" rx="${spot[2]}" ry="${spot[3]}"`;
    out += `<g class="d-new"><ellipse ${e} fill="#FFE27A" fill-opacity="0.22" stroke="#A8700C" stroke-width="4"/><ellipse ${e} fill="none" stroke="#FFD76A" stroke-width="2.5"/></g>`;
    // Five little golden sparkles just outside the ring, each twinkling once while it shows (one after another, round it).
    const [cx, cy, rx, ry] = spot;
    out += [0.2, 1.5, 2.6, 3.8, 5.1]
      .map((a, n) => {
        const x = cx + Math.cos(a) * (rx + 7), y = cy + Math.sin(a) * (ry + 7), k = n % 2 ? 1.1 : 1.6;
        return `<path class="d-spark" style="animation-delay:${(1.25 + n * 0.22).toFixed(2)}s" d="M${x} ${y - 3 * k} q0.5 ${2.5 * k} ${3 * k} ${3 * k} q${-2.5 * k} 0.5 ${-3 * k} ${3 * k} q-0.5 ${-2.5 * k} ${-3 * k} ${-3 * k} q${2.5 * k} -0.5 ${3 * k} ${-3 * k} z" fill="#FFE27A" stroke="#A8700C" stroke-width="0.6"/>`;
      })
      .join("");
  }
  return out;
}

// morning: the pale sky just after sunrise (the farewell: a kitchen ends when a morning comes and they could not go on).
function room(i: number, boardFree = false, feast = false, morning = false) {
  const r = morning ? { sky: "#BCD3E6", low: "#F4D7B4", lamp: ROOMS[i % ROOMS.length].lamp, night: false } : ROOMS[i % ROOMS.length];
  // The sun sets in a different spot each evening, and the moon rises in a different spot each night.
  const sx = 46 + ((i * 23) % 54); // 46 to 99, behind the roofs
  const sr = 10 + ((i * 7) % 6); // a bigger or a smaller sun
  const mx = 50 + ((i * 31) % 54); // 50 to 103
  const my = 56 + ((i * 13) % 18); // 56 to 73
  // The wall: bare plaster, or one of three wallpapers. The pattern lies over the glow of the lamp, so it shows everywhere.
  const wall = D.wall === "sage" ? ["#CBD6BE", "#DCE6CF"] : D.wall === "blossom" ? ["#F0DDD2", "#FAEEE2"] : ["#E9D8C0", "#F6E9CE"];
  const paper =
    D.wall === "stripes"
      ? `<pattern id="d-wp-s" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="13" height="26" fill="#B8855A" opacity="0.11"/><rect x="12.4" width="0.8" height="26" fill="#B8855A" opacity="0.2"/></pattern><rect width="360" height="231" fill="url(#d-wp-s)"/>`
      : D.wall === "blossom"
        ? `<pattern id="d-wp-b" width="38" height="36" patternUnits="userSpaceOnUse">${[[9, 9], [28, 27]].map(([a, b]) => `<g opacity="0.38">${[[0, -2.4], [2.3, -0.7], [1.4, 2], [-1.4, 2], [-2.3, -0.7]].map(([u, v]) => `<circle cx="${a + u}" cy="${b + v}" r="1.7" fill="#E58FB4"/>`).join("")}<circle cx="${a}" cy="${b}" r="1.1" fill="#F2CB3D"/></g>`).join("")}<path d="M27 11 q3 -3 6 0 q-3 2 -6 0 z M8 29 q3 -3 6 0 q-3 2 -6 0 z" fill="#86C68F" opacity="0.4"/></pattern><rect width="360" height="231" fill="url(#d-wp-b)"/>`
        : D.wall === "sage"
          ? `<rect y="196" width="360" height="35" fill="#B9C7AB"/><rect y="194" width="360" height="3" fill="#F6EDDD"/>`
          : "";
  // Curtains: none to begin with (a bare window), then peach, indigo or red and cream stripes on a wooden rod.
  const cloth = D.curtains === "indigo" ? "#4A5687" : D.curtains === "stripes" ? "#F6EDDD" : "#D9A58C";
  // Each drape hangs from rings on the rod, gathered in soft folds, and ends in a wavy hem just above the sill.
  const drape = (x: number) =>
    `<clipPath id="d-drape-${x}"><path d="M${x} 37 H${x + 15} V116 q-1.25 3 -2.5 0 t-2.5 0 t-2.5 0 t-2.5 0 t-2.5 0 t-2.5 0 Z"/></clipPath>
     <g clip-path="url(#d-drape-${x})"><rect x="${x}" y="36" width="15" height="84" fill="${cloth}"/>
       ${D.curtains === "stripes" ? `<path d="M${x + 2.5} 36 v84 M${x + 7.5} 36 v84 M${x + 12.5} 36 v84" stroke="#D9473F" stroke-width="1.7"/>` : ""}
       <path d="M${x + 5} 38 v80 M${x + 10} 38 v80" stroke="${INK}" stroke-width="2.2" opacity="${D.curtains === "stripes" ? 0.05 : 0.1}"/>
       <path d="M${x + 2.5} 38 v80 M${x + 12.5} 38 v80" stroke="#FFFFFF" stroke-width="1.4" opacity="0.14"/>
     </g>`;
  const rings = [24, 29.5, 35, 118, 123.5, 129].map((a) => `<circle cx="${a}" cy="35.5" r="2" fill="none" stroke="#6E5540" stroke-width="1"/>`).join("");
  const curtains = D.curtains ? `${drape(22)}${drape(115)}<rect x="17" y="33" width="118" height="4.5" rx="2.25" fill="#8A6B48"/><circle cx="17" cy="35.2" r="3" fill="#6E5540"/><circle cx="135" cy="35.2" r="3" fill="#6E5540"/>${rings}` : "";
  return `
    <rect width="360" height="300" fill="${wall[0]}"/>
    <circle class="d-glow" cx="180" cy="126" r="128" fill="${wall[1]}"/>
    ${paper}
    <rect y="236" width="360" height="64" fill="#D2BB97"/>
    <rect y="231" width="360" height="5" fill="#DDC9A8"/>
    <ellipse cx="180" cy="274" rx="128" ry="7" fill="#C2AA85"/>
    ${rug()}
    <rect x="30" y="42" width="92" height="80" rx="12" fill="${r.sky}"/>
    <rect x="30" y="92" width="92" height="30" fill="${r.low}"/>
    <rect x="30" y="110" width="92" height="12" rx="6" fill="${r.low}"/>
    ${morning ? `<circle cx="${sx}" cy="110" r="${sr + 2}" fill="#FFF1C9"/><circle cx="${sx}" cy="110" r="${sr + 7}" fill="#FFF1C9" opacity="0.35"/>` : r.night ? `<circle cx="${mx}" cy="${my}" r="9" fill="#F7F4EE"/><circle cx="${mx + 4}" cy="${my - 3}" r="8" fill="${r.sky}"/><circle cx="${mx > 75 ? 52 : 104}" cy="58" r="1.5" fill="#F7F4EE"/><circle cx="${mx > 75 ? 66 : 92}" cy="${my > 64 ? 54 : 80}" r="1.5" fill="#F7F4EE"/><circle cx="44" cy="96" r="1.2" fill="#F7F4EE"/>` : `<path d="M${sx - sr} 116 a${sr} ${sr} 0 0 1 ${sr * 2} 0 z" fill="#FBE0A8"/><circle cx="${sx > 70 ? 50 : 104}" cy="56" r="1.3" fill="#F7F4EE" opacity="0.8"/>`}
    <path d="M30 122 v-10 h14 v-8 h10 v8 h16 v-14 h12 v14 h18 v-6 h12 v16 z" fill="#262F4D" opacity="${morning ? 0.3 : 0.55}"/>
    <rect x="74" y="42" width="4" height="80" fill="#F6EDDD"/>
    <rect x="30" y="80" width="92" height="4" fill="#F6EDDD"/>
    ${curtains}
    <rect x="24" y="120" width="104" height="7" rx="3.5" fill="#CDAF7E"/>
    <ellipse cx="310" cy="241" rx="36" ry="2.4" fill="${INK}" opacity="0.1"/>
    <rect x="283" y="232" width="6" height="9" rx="2" fill="#A5825A"/><rect x="331" y="232" width="6" height="9" rx="2" fill="#A5825A"/>
    <rect x="278" y="152" width="64" height="84" rx="6" fill="#CDAF7E"/>
    <rect x="310" y="152" width="32" height="84" rx="6" fill="url(#d-side)"/>
    <rect x="284" y="161" width="52" height="31" rx="4" fill="#D9BE90"/><rect x="284" y="198" width="52" height="31" rx="4" fill="#D9BE90"/>
    <rect x="284" y="188" width="52" height="4" rx="2" fill="${INK}" opacity="0.07"/><rect x="284" y="225" width="52" height="4" rx="2" fill="${INK}" opacity="0.07"/>
    <circle cx="310" cy="176" r="2.6" fill="#8A6B48"/><circle cx="310" cy="213" r="2.6" fill="#8A6B48"/>
    <rect x="275" y="149.5" width="70" height="5.5" rx="2.75" fill="#B8956A"/>
    ${boardFree ? "" : onBoard()}
    ${cornerPlant(feast ? "kumquat" : D.plant)}
    ${wallPicture()}
    ${keepsakes(feast)}
    ${ceilingLamp(r.lamp)}`;
}

// The table: the shadow below, one leg at each end, the apron and the top. T0, T1 = its left and right edge.
// The legs go up behind the apron, which runs the full width between them and hides the joint, and the top lies
// over both: no leg sticks out under the rounded ends of the top.
function tableShape(T0: number, T1: number) {
  const c = tableSet();
  const legs = [T0 + 9, T1 - 21];
  return `<rect x="${T0 + 12}" y="229" width="${T1 - T0 - 24}" height="14" fill="url(#d-under)"/>
    ${legs.map((lx) => `<path d="M${lx} 220 h12 l-1.5 49 a4.5 4.5 0 0 1 -9 0 Z" fill="${c.leg}"/>`).join("")}
    <rect x="${T0 + 6}" y="222" width="${T1 - T0 - 12}" height="9" rx="2" fill="${c.apron}"/>
    <rect x="${T0}" y="210" width="${T1 - T0}" height="15" rx="7.5" fill="${c.top}"/>
    <rect x="${T0 + 9}" y="211.6" width="${T1 - T0 - 18}" height="2" rx="1" fill="#FFFFFF" opacity="0.22"/>
    ${D.table === "bamboo" ? legs.map((lx) => `<path d="M${lx + 0.6} 243 h10.8 M${lx + 1.1} 257 h9.8" stroke="${shade(c.leg)}" stroke-width="1.3" stroke-linecap="round"/>`).join("") + `<path d="M${T0 + 14} 228 H${T1 - 14}" stroke="${shade(c.apron)}" stroke-width="1" opacity="0.6"/>` : ""}`;
}

// The living room as it would look with these things in it, the family at the table: the picture in Upgrades.
// The page can hold several pictures of the room at once (Upgrades, the album, dinner). Their clip paths share names
// (d-pic for the frame on the wall...), and a url(#d-pic) always takes the first one on the page, even when that one
// sits in a closed sheet: the painting then vanished from its frame. So each picture gets names of its own.
let idSeq = 0;
function ownIds(svg: string) {
  const n = ++idSeq;
  return svg.replace(/\bid="([^"]+)"/g, `id="$1-s${n}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-s${n})`);
}

export function roomPreview(day: number, decor: Decor, still = false) {
  D = decor;
  MOVE = !still;
  const wear = outfits(day);
  return pixelSvg(ownIds(`<svg class="d-svg" viewBox="0 30 360 244" aria-hidden="true">${SHADING}<g class="d-px">${room(day)}
    ${person("dad", 88, wear.dad, 1)}${person("mum", 272, wear.mum, -1)}${person("kid", 180, wear.kid, 1)}
    ${tableShape(44, 316)}${bowl(112, "#7FAECB")}${bowl(180, "#F3A47E")}${bowl(248, "#7FAECB")}</g></svg>`));
}

// A rice bowl seen from the side, with a mound of rice in it.
function bowl(x: number, color: string, fill: "rice" | "noodles" | null = "rice") {
  const top = fill === "rice" ? "#FFFFFF" : fill === "noodles" ? "#F1D49A" : "";
  const curls = fill === "noodles" ? `<path d="M${x - 8} 195.5 q2 -2 4 0 t4 0 t4 0 t4 0 M${x - 6} 193 q2 -2 4 0 t4 0 t4 0" fill="none" stroke="#D9A548" stroke-width="0.9" stroke-linecap="round"/>` : "";
  return `${top ? `<path d="M${x - 11} 197 a11 7 0 0 1 22 0 z" fill="${top}"/>${curls}` : ""}<path d="M${x - 14} 197 h28 a14 13 0 0 1 -28 0 z" fill="${color}"/><rect x="${x - 6}" y="208" width="12" height="3" rx="1.5" fill="${shade(color)}"/>`;
}
// A shared dish, drawn after what it really is: greens, fried eggs, pork, tofu, a fish, fruit... Empty when there is nothing.
function dish(x: number, name: string | null) {
  const mound = (c: string) => `<path d="M${x - 13} 205 a13 9 0 0 1 26 0 z" fill="${c}"/>`;
  const f = (() => {
    switch (name) {
      case null:
        return "";
      case "Greens":
      case "Herbs":
        return `${mound(name === "Greens" ? "#4FAE7B" : "#86C68F")}<path d="M${x - 8} 201 q3 -4 6 -1 M${x + 1} 199 q3 -3.5 6 1 M${x - 4} 197.5 q2.5 -3 5 0" fill="none" stroke="#2F7E52" stroke-width="1.3" stroke-linecap="round"/>`;
      case "Carrots":
        return [-9, -3, 3, 9].map((d, i) => `<rect x="${x + d - 2}" y="${196 + (i % 2) * 2}" width="4" height="${9 - (i % 2) * 2}" rx="2" fill="#F0A24A" transform="rotate(${d * 3} ${x + d} 204)" style="transform-box:view-box"/>`).join("");
      case "Chili":
        return [-5, 5].map((d) => `<path d="M${x + d - 6} 203 q6 -6 12 -3 q-6 1 -12 3 z" fill="#E0503E"/><path d="M${x + d + 6} 200 l2 -2" stroke="#4FAE7B" stroke-width="1.4" stroke-linecap="round"/>`).join("");
      case "Lime":
        return [-6, 6].map((d) => `<path d="M${x + d - 6} 204 a6 6 0 0 1 12 0 z" fill="#8DB33A"/><path d="M${x + d - 4.4} 204 a4.4 4.4 0 0 1 8.8 0 z" fill="#D9EA8C"/>`).join("");
      case "Lemongrass":
        return [-6, -1, 4].map((d, i) => `<rect x="${x + d - 1.5}" y="${192 + i}" width="3.4" height="${12 - i}" rx="1.7" fill="${i % 2 ? "#CBD689" : "#A9BC5E"}" transform="rotate(${-20 + i * 18} ${x + d} 204)" style="transform-box:view-box"/>`).join("");
      case "Banana":
      case "Bananas":
        return `<path d="M${x - 12} 201 q12 9 24 -2 q-1 4 -3 5 q-9 5 -19 0 z" fill="#F2CB3D"/><path d="M${x - 10} 197 q10 8 21 -2 q-1 3 -3 4 q-8 5 -16 1 z" fill="#E9BD2E"/>`;
      case "Watermelon":
        return [-7, 7].map((d) => `<path d="M${x + d - 7} 203 L${x + d} 192 L${x + d + 7} 203 z" fill="#EE5A6E"/><path d="M${x + d - 7} 203 h14 v1.6 h-14 z" fill="#4E9A4A"/><circle cx="${x + d - 1.5}" cy="199" r="0.7" fill="${INK}"/><circle cx="${x + d + 1.5}" cy="200.5" r="0.7" fill="${INK}"/>`).join("");
      case "Eggs":
        return [-6.5, 6.5].map((d) => `<ellipse cx="${x + d}" cy="202.5" rx="7" ry="3.2" fill="#FFFFFF"/><ellipse cx="${x + d}" cy="201.6" rx="2.6" ry="2" fill="#F5B731"/>`).join("");
      case "Pork":
        return [-7, 0, 7].map((d, i) => `<ellipse cx="${x + d}" cy="${201 - (i === 1 ? 2 : 0)}" rx="6.5" ry="3.4" fill="#C9786A"/><path d="M${x + d - 6} ${201 - (i === 1 ? 2 : 0)} a6.5 3.4 0 0 0 12 0" fill="none" stroke="#F2D7C8" stroke-width="1.1"/>`).join("");
      case "Tofu":
        return [-8, -2.5, 3, 8.5].map((d, i) => `<rect x="${x + d - 2.8}" y="${197 + (i % 2) * 2}" width="5.6" height="5.6" rx="1.2" fill="#EBD796"/><rect x="${x + d - 2.8}" y="${197 + (i % 2) * 2}" width="5.6" height="1.6" rx="0.8" fill="#D9A548"/>`).join("");
      case "Mango":
        return [-6, 6].map((d) => `<path d="M${x + d - 7} 203 q7 -12 14 0 z" fill="#F6B84B"/><path d="M${x + d - 4} 201 l2 -2 M${x + d} 201 l2 -2 M${x + d - 2} 198.5 l2 -2" stroke="#E39A2A" stroke-width="0.8"/>`).join("");
      case "Passion fruit":
        return [-6, 6].map((d) => `<circle cx="${x + d}" cy="199" r="5.5" fill="#6B3F78"/><circle cx="${x + d}" cy="199" r="4" fill="#F2C94C"/><circle cx="${x + d - 1}" cy="198.4" r="0.6" fill="${INK}"/><circle cx="${x + d + 1.2}" cy="199.8" r="0.6" fill="${INK}"/>`).join("");
      case "Fresh fish":
        return `<path d="M${x - 13} 200 q10 -8 20 0 q-10 8 -20 0 z" fill="#C9864F"/><path d="M${x + 6} 200 l7 -5 v10 z" fill="#B87440"/><circle cx="${x - 8}" cy="199" r="1" fill="${INK}"/><path d="M${x - 3} 197 v6 M${x + 1} 197 v6" stroke="#E7B27E" stroke-width="0.9"/>`;
      case "Avocado":
        return [-6, 6].map((d) => `<ellipse cx="${x + d}" cy="199.5" rx="5.5" ry="4.8" fill="#5F8A3A"/><ellipse cx="${x + d}" cy="199.5" rx="4.3" ry="3.7" fill="#D7E39A"/><circle cx="${x + d}" cy="200" r="1.9" fill="#8A5A33"/>`).join("");
      case "Peanuts":
        return `${mound("#D9B07A")}${[[-6, 202], [-1, 199], [4, 201], [8, 203], [0, 203], [-4, 198]].map(([d, y]) => `<ellipse cx="${x + d}" cy="${y}" rx="1.8" ry="1.2" fill="#A97A45"/>`).join("")}`;
      case "Condensed milk":
        return `<rect x="${x - 6}" y="190" width="12" height="14" rx="2" fill="#E8DCC4"/><rect x="${x - 6}" y="190" width="12" height="7" rx="2" fill="#6A4A3C"/><rect x="${x - 6}" y="200" width="12" height="4" rx="2" fill="#F7F0E2"/>`;
      case "Dragon fruit":
        return [-6, 6].map((d) => `<ellipse cx="${x + d}" cy="199.5" rx="5.5" ry="4.8" fill="#E0559A"/><ellipse cx="${x + d}" cy="199.5" rx="4.2" ry="3.6" fill="#FBF6F2"/>${[[-1.5, -1], [1.5, 0.5], [0, 1.6], [-0.5, -2], [2, -1.4]].map(([a, b]) => `<circle cx="${x + d + a}" cy="${199.5 + b}" r="0.45" fill="${INK}"/>`).join("")}`).join("");
      case "Coconut":
        return `<ellipse cx="${x}" cy="198" rx="9" ry="7" fill="#9BBF6A"/><ellipse cx="${x}" cy="192.5" rx="5" ry="1.8" fill="#F4F1E4"/><path d="M${x + 2} 192 l4 -9" stroke="#EE6A3F" stroke-width="1.4" stroke-linecap="round"/>`;
      case "Grapes":
        return [[-4, 196], [0, 196], [4, 196], [-2, 199.5], [2, 199.5], [-6, 199.5], [6, 199.5], [0, 203], [-4, 203], [4, 203]].map(([d, y]) => `<circle cx="${x + d}" cy="${y}" r="2.4" fill="#8C6BC8"/>`).join("");
      case "Cold beer":
        return [-6, 6].map((d) => `<rect x="${x + d - 4}" y="191" width="8" height="13" rx="2" fill="#E9B949"/><rect x="${x + d - 4}" y="189" width="8" height="4" rx="2" fill="#FFFFFF"/>`).join("");
      case "Cheese":
        return `<path d="M${x - 12} 204 L${x + 10} 204 L${x + 10} 194 Z" fill="#F2C94C"/><path d="M${x - 12} 204 L${x + 10} 194 L${x + 12} 196 L${x + 12} 204 Z" fill="#E0B23A"/><circle cx="${x + 3}" cy="201" r="1.6" fill="#D9A52E"/><circle cx="${x - 3}" cy="202.4" r="1" fill="#D9A52E"/>`;
      case "Toast bread":
        return [-7, 0, 7].map((d) => `<rect x="${x + d - 5}" y="193" width="10" height="11" rx="2.5" fill="#C98A4B"/><rect x="${x + d - 3.6}" y="194.6" width="7.2" height="8" rx="1.6" fill="#F3DDB0"/>`).join("");
      case "Ham":
        return [-6, 5].map((d, i) => `<ellipse cx="${x + d}" cy="${201 - i}" rx="8" ry="3.6" fill="#E58C8A"/><ellipse cx="${x + d}" cy="${201 - i}" rx="5.6" ry="2.2" fill="#F2B3AE"/>`).join("");
      case "Donut":
        return [-6.5, 6.5].map((d) => `<ellipse cx="${x + d}" cy="200.6" rx="6" ry="3.6" fill="#C98A4B"/><ellipse cx="${x + d}" cy="199.8" rx="5.4" ry="2.8" fill="#E58FB4"/><ellipse cx="${x + d}" cy="199.8" rx="1.8" ry="0.9" fill="#FBF9F5"/>`).join("");
      case "Cookies":
        return [[-7, 202], [0, 200.6], [7, 202]].map(([d, y]) => `<ellipse cx="${x + d}" cy="${y}" rx="5" ry="2.6" fill="#B98A5A"/><circle cx="${x + d - 1.6}" cy="${y - 0.4}" r="0.8" fill="#5A3A2A"/><circle cx="${x + d + 1.8}" cy="${y + 0.4}" r="0.8" fill="#5A3A2A"/>`).join("");
      case "Little cake":
        return `<rect x="${x - 10}" y="194" width="20" height="10" rx="2" fill="#F3C9D4"/><rect x="${x - 10}" y="198.4" width="20" height="1.6" fill="#D9473F" opacity="0.6"/><path d="M${x - 10} 195.6 q2.5 -3 5 0 q2.5 -3 5 0 q2.5 -3 5 0 q2.5 -3 5 0 V194 H${x - 10} Z" fill="#FBF9F5"/><circle cx="${x}" cy="191.4" r="1.8" fill="#D9473F"/>`;
      case "Lychee":
        return [-7, 0, 7].map((d, i) => (i === 1 ? `<circle cx="${x + d}" cy="199" r="4.4" fill="#F2EBDD" stroke="#D9CDB8" stroke-width="0.8"/><ellipse cx="${x + d - 1.2}" cy="197.6" rx="1.2" ry="0.8" fill="#FFFFFF"/>` : `<circle cx="${x + d}" cy="${200 + (i ? 0 : 0.6)}" r="4.4" fill="#D6455A"/>${[[-1.6, -1], [1.4, -1.6], [0, 1], [-2, 1.4], [2, 1]].map(([a, b]) => `<circle cx="${x + d + a}" cy="${200 + b}" r="0.55" fill="#A92E45"/>`).join("")}`)).join("");
      case "Bubble tea":
        return `<path d="M${x - 6} 190 h12 l-1.6 14 h-8.8 z" fill="#D9B48F"/><path d="M${x - 6.6} 190.4 a6.6 3.2 0 0 1 13.2 0 z" fill="#FBF9F5" opacity="0.85"/><path d="M${x + 1} 189 l3 -8" stroke="#E0503E" stroke-width="1.7" stroke-linecap="round"/>${[[-2.6, 202], [0, 202.2], [2.6, 202], [-1.3, 199.8], [1.3, 199.8]].map(([a, y]) => `<circle cx="${x + a}" cy="${y}" r="1.15" fill="#4A3428"/>`).join("")}`;
      case "Prawns":
        return [-7, 0, 7].map((d, i) => { const y = 200 - (i % 2) * 2; return `<path d="M${x + d - 4.6} ${y - 1} q5.6 -4.4 8.6 0.6 q1.4 3 -1.6 4.4" fill="none" stroke="#F08A5D" stroke-width="3.3" stroke-linecap="round"/><path d="M${x + d - 4.6} ${y - 1} l-2.6 -2.2 l-0.4 3.8 z" fill="#E06E3E"/><path d="M${x + d - 1} ${y - 3.2} v2.4 M${x + d + 1.8} ${y - 2.6} l-0.6 2.2" stroke="#FBD3BE" stroke-width="0.6"/>`; }).join("");
      case "Clams":
        return [[-8, 203], [0, 202], [8, 203], [-4, 199], [4, 199]].map(([d, y]) => `<path d="M${x + d - 4.6} ${y} a4.6 4.4 0 0 1 9.2 0 z" fill="#C9D6CF"/><path d="M${x + d} ${y} v-3.6 M${x + d - 2.4} ${y} l-1 -2.6 M${x + d + 2.4} ${y} l1 -2.6" stroke="#8FB3A8" stroke-width="0.7" stroke-linecap="round"/>`).join("");
      case "Grilled chicken":
        return [[-6, 201, -12], [4, 199.5, 14]].map(([d, y, r]) => `<g transform="rotate(${r} ${x + d} ${y})" style="transform-box:view-box"><ellipse cx="${x + d - 2}" cy="${y}" rx="6.2" ry="4.2" fill="#C8672F"/><ellipse cx="${x + d - 3}" cy="${y - 1.4}" rx="3" ry="1.3" fill="#E08A4E"/><rect x="${x + d + 3}" y="${y - 1}" width="4.6" height="2" rx="1" fill="#FBF6EC"/><circle cx="${x + d + 7.6}" cy="${y - 1.2}" r="1.4" fill="#FBF6EC"/><circle cx="${x + d + 7.6}" cy="${y + 1.2}" r="1.4" fill="#FBF6EC"/></g>`).join("");
      case "Mushrooms":
        return [[-7, 199.5], [0, 197.5], [7, 199.5]].map(([d, y]) => `<rect x="${x + d - 1.8}" y="${y}" width="3.6" height="${204 - y}" rx="1.2" fill="#F1E6D2"/><path d="M${x + d - 5.2} ${y + 0.6} a5.2 4.8 0 0 1 10.4 0 z" fill="#B88A5E"/><circle cx="${x + d - 1.6}" cy="${y - 1.6}" r="0.8" fill="#E2C9A6"/>`).join("");
      case "Ice cream":
        return `<path d="M${x - 9} 198 h18 l-3.4 6 h-11.2 z" fill="#E8E2D6"/><circle cx="${x - 3.4}" cy="195.4" r="4.6" fill="#9ED8C4"/><circle cx="${x + 3.4}" cy="195.4" r="4.6" fill="#F7E2B5"/><circle cx="${x}" cy="191.2" r="4.2" fill="#F3A9B8"/><rect x="${x - 9}" y="197.4" width="18" height="1.6" rx="0.8" fill="#D6CFC0"/>`;
      case "Popsicle":
        return [[-5, "#F27FA0", -8], [5, "#F7B34F", 8]].map(([d, c, r]) => `<g transform="rotate(${r} ${x + (d as number)} 204)" style="transform-box:view-box"><rect x="${x + (d as number) - 1}" y="198" width="2" height="6" rx="1" fill="#D9B98A"/><rect x="${x + (d as number) - 3.6}" y="188" width="7.2" height="11.6" rx="3.6" fill="${c}"/><rect x="${x + (d as number) - 2.2}" y="190" width="1.4" height="6" rx="0.7" fill="#FFFFFF" opacity="0.5"/></g>`).join("");
      case "Chocolate":
        return `<rect x="${x - 10}" y="195" width="20" height="9" rx="1.5" fill="#6B3E26"/><path d="M${x - 3.4} 195 v9 M${x - 10} 199.5 h6.6" stroke="#4E2A18" stroke-width="0.8"/><rect x="${x + 1}" y="194.4" width="9.6" height="10.2" rx="1" fill="#C9473F"/><rect x="${x + 1}" y="197.6" width="9.6" height="2.4" fill="#F2C94C"/>`;
      case "Croissant":
        return `<path d="M${x - 12} 203.5 q1 -11 12 -11 q11 0 12 11 q-3 -2.6 -6 -1 q-6 -4 -12 0 q-3 -1.6 -6 1 z" fill="#E3A857"/><path d="M${x - 5} 194.4 l1.6 7.4 M${x} 193 v8.4 M${x + 5} 194.4 l-1.6 7.4" stroke="#C07F35" stroke-width="0.9" stroke-linecap="round"/>`;
      case "Swiss roll":
        return [-6.5, 6.5].map((d) => `<circle cx="${x + d}" cy="198.6" r="5.6" fill="#D9A548"/><circle cx="${x + d}" cy="198.6" r="4.6" fill="#F2D27A"/><path d="M${x + d} 198.6 a1.2 1.2 0 1 1 1.2 1.2 a2.6 2.6 0 1 1 -2.6 -2.6 a3.8 3.8 0 0 1 3.8 3.8" fill="none" stroke="#FBF6EC" stroke-width="1.1" stroke-linecap="round"/>`).join("");
      default:
        return mound("#E8A2A6");
    }
  })();
  return `${f}`;
}
// The plate under a dish.
function plate(x: number, food: string | null) {
  return `${food ? dish(x, food) : ""}<rect x="${x - 18}" y="204" width="36" height="6" rx="3" fill="#FBF9F5"/>`;
}

// Our two cats sit side by side on the windowsill, looking straight at us.
// Poki: a slim white street cat from Vietnam, big pink ears, a grey tabby cap and a patch on her shoulder.
// Banh Mi: a round brown tabby with stripes, green eyes and a white chin.
// Each is drawn around its own feet (0, 0), about 46 units tall, then moved onto the sill.
interface Cat {
  fur: string; // the main colour
  chest: string; // the lighter chest and paws
  eyes: string;
  wide: number; // 1 = slim, more = rounder
  ears: number; // how tall the ears are
  head: string; // markings on the head, drawn over the face
  body: string; // markings on the body
  tailTip: string;
  sleepHead: string; // markings on the head when curled up (the head lies at -8, -6)
  sleepBody: string; // markings on the back when curled up
  size: number; // 1 = Poki; Banh Mi is a little bigger and rounder (the whole curled-up cat grows, a bit less when sitting)
}
// How a cat looks tonight. Like the family, they have moods.
type CatMood = "calm" | "happy" | "bored" | "sad" | "crazy";
const CAT_MOODS: CatMood[] = ["calm", "happy", "bored", "sad", "crazy"];
function sittingCat(c: Cat, x: number, y: number, delay: number, mood: CatMood = "calm") {
  const w = c.wide;
  const open = (ex: number, rx: number, ry: number, pupil: string) =>
    `<g class="d-eye" style="animation-delay:${delay}s"><ellipse cx="${ex}" cy="-30" rx="${rx}" ry="${ry}" fill="${c.eyes}"/>${pupil}<circle cx="${ex + 0.8}" cy="-31" r="0.6" fill="#FFFFFF"/></g>`;
  const eye = (ex: number) => {
    const side = ex < 0 ? -1 : 1; // -1 = the cat's right eye (on our left)
    if (mood === "happy") return `<path d="M${ex - 2.6} -29.2 q2.6 -3.2 5.2 0" fill="none" stroke="${INK}" stroke-width="0.95" stroke-linecap="round"/>`;
    if (mood === "crazy") {
      const big = side > 0 ? 1.2 : 1; // one eye bigger than the other
      return open(ex, 3.1 * big, 3.3 * big, `<circle cx="${ex + side * 0.4}" cy="-29.8" r="${2.1 * big}" fill="${INK}"/>`);
    }
    if (mood === "bored")
      return `${open(ex, 2.7, 2.9, `<ellipse cx="${ex}" cy="-29.4" rx="0.85" ry="1.6" fill="${INK}"/>`)}<path d="M${ex - 3.1} -33.2 h6.2 v3.1 h-6.2 z" fill="${c.fur}"/><path d="M${ex - 2.8} -30.1 h5.6" stroke="${INK}" stroke-width="0.7" stroke-linecap="round"/>`;
    if (mood === "sad")
      return `${open(ex, 2.6, 2.8, `<ellipse cx="${ex}" cy="-29.2" rx="1.2" ry="1.9" fill="${INK}"/>`)}<path d="M${ex + side * 3} -31.4 L${ex - side * 2.4} -33.6" stroke="${INK}" stroke-width="0.75" stroke-linecap="round"/>`;
    return open(ex, 2.7, 2.9, `<ellipse cx="${ex}" cy="-30" rx="0.85" ry="2.2" fill="${INK}"/>`);
  };
  // The mouth under the nose: the usual little "w", plus what the mood adds.
  const mouth =
    mood === "happy"
      ? `<path d="M-1.9 -24.4 q1.9 3 3.8 0 z" fill="#C25B5E"/>`
      : mood === "sad"
        ? `<path d="M-1.8 -23 q1.8 -1.5 3.6 0" fill="none" stroke="${INK}" stroke-width="0.6" stroke-linecap="round"/><path d="M5.2 -27.4 q0.9 1.4 0 2.2 q-0.9 -0.8 0 -2.2 z" fill="#7FB7E0"/>`
        : mood === "bored"
          ? `<path d="M-1.6 -23.4 h3.2" stroke="${INK}" stroke-width="0.6" stroke-linecap="round"/>`
          : mood === "crazy"
            ? `<path d="M-1 -24.2 h2 v1.8 a1 1 0 0 1 -2 0 z" fill="#E88A93"/>`
            : "";
  const ear = (side: 1 | -1) => {
    const tip = -36 - c.ears;
    return `<path d="M${side * 10.5} -31 L${side * 9.4} ${tip + 1} Q${side * 9} ${tip - 0.6} ${side * 7.8} ${tip + 0.4} L${side * 2.5} -38.5 Z" fill="${c.fur}"/>
      <path d="M${side * 8.9} -33.5 L${side * 8.6} ${tip + 3.4} L${side * 4.6} -37.6 Z" fill="#EFB0AE"/>`;
  };
  const whiskers = [-1, 1]
    .map((d) => `<path d="M${d * 5.5} -25.6 L${d * 14.5} -27.2 M${d * 5.5} -24.6 L${d * 14.5} -24.2" stroke="#FFFFFF" stroke-width="0.45" stroke-linecap="round" opacity="0.85"/>`)
    .join("");
  const bodyD = `M${-12 * w} 0 C${-14.5 * w} -9 ${-11 * w} -19 ${-6 * w} -24 L${6 * w} -24 C${11 * w} -19 ${14.5 * w} -9 ${12 * w} 0 Z`;
  const headD = "M-11.5 -29 C-11.5 -36 -6 -39.5 0 -39.5 C6 -39.5 11.5 -36 11.5 -29 C11.5 -23.5 6.5 -20.5 0 -20.5 C-6.5 -20.5 -11.5 -23.5 -11.5 -29 Z";
  const k = 1 + (c.size - 1) * 0.4; // sitting up, a big cat looks less big than curled up
  return `<g class="d-cat" style="transform-box:view-box" transform="translate(${x} ${y}) scale(${k})">
    <ellipse cx="${1.5 * w}" cy="0.4" rx="${15 * w}" ry="2.2" fill="${INK}" opacity="0.13"/>
    <path class="d-tail" d="M${9 * w} -2 C${19 * w} -2 ${21 * w} -13 ${15 * w} -19" fill="none" stroke="${c.fur}" stroke-width="3.6" stroke-linecap="round"/>
    <circle cx="${15 * w}" cy="-19" r="1.9" fill="${c.tailTip}"/>
    <path d="${bodyD}" fill="${c.fur}"/>
    <clipPath id="d-sit-${Math.round(w * 100)}"><path d="${bodyD}"/></clipPath>
    <g clip-path="url(#d-sit-${Math.round(w * 100)})">${c.body}</g>
    <path d="${bodyD}" fill="url(#d-side)"/>
    <path d="M${-5 * w} -22 C${-7 * w} -14 ${-5 * w} -5 0 -4 C${5 * w} -5 ${7 * w} -14 ${5 * w} -22 Z" fill="${c.chest}"/>
    <ellipse cx="${-4.2 * w}" cy="-1.6" rx="3.6" ry="2.4" fill="${c.chest}"/><ellipse cx="${4.2 * w}" cy="-1.6" rx="3.6" ry="2.4" fill="${c.chest}"/>
    <path d="M${-4.2 * w - 1.2} -0.6 v-1.4 M${-4.2 * w + 1.2} -0.6 v-1.4 M${4.2 * w - 1.2} -0.6 v-1.4 M${4.2 * w + 1.2} -0.6 v-1.4" stroke="${INK}" stroke-width="0.4" opacity="0.35"/>
    ${ear(-1)}${ear(1)}
    <path d="${headD}" fill="${c.fur}"/>
    ${c.head}
    <path d="${headD}" fill="url(#d-side)" opacity="0.7"/>
    ${eye(-4.4)}${eye(4.4)}
    <ellipse cx="-1.7" cy="-24" rx="2.4" ry="1.8" fill="#F6EFE4"/><ellipse cx="1.7" cy="-24" rx="2.4" ry="1.8" fill="#F6EFE4"/>
    <path d="M-1.5 -26.4 h3 l-1.5 1.7 z" fill="#E59497"/>
    ${mood === "sad" || mood === "bored" ? "" : `<path d="M0 -24.7 q-1.1 1.3 -2.3 0.5 M0 -24.7 q1.1 1.3 2.3 0.5" fill="none" stroke="${INK}" stroke-width="0.55" stroke-linecap="round"/>`}
    ${mouth}
    ${whiskers}
  </g>`;
}
// A cat seen from the side, running to the right in a gallop: `stretch` is the moment in the air (front paws reaching
// forward, back paws pushing off), otherwise the paws are gathered under a rounded back. Drawn around the ground
// under its middle (0, 0), about 50 units long. Banh Mi (the bigger one) has stripes on his back, Poki a grey patch.
function runningCat(c: Cat, stretch: boolean) {
  const lift = stretch ? -3 : 0; // in the air, the whole cat is a little higher
  const leg = (x1: number, x2: number, y2: number, back = false) =>
    `<path d="M${x1} ${-12 + lift} L${x2} ${y2}" stroke="${back ? shade(c.fur) : c.fur}" stroke-width="3.8" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="1.9" fill="${c.chest}"/>`;
  const legs = stretch
    ? leg(-9, -23, -6 + lift, true) + leg(6, 20, -5 + lift, true) + leg(-11, -21, -3 + lift) + leg(8, 23, -7 + lift)
    : leg(-9, -3, -1.5, true) + leg(6, -1, -1.5, true) + leg(-11, -6, -1.5) + leg(8, 2, -1.5);
  const back = stretch ? `M-15 ${-14 + lift} C-12 ${-23 + lift} 10 ${-23 + lift} 14 ${-16 + lift} C15 ${-11 + lift} 8 ${-9 + lift} 0 ${-9 + lift} C-9 ${-9 + lift} -16 ${-10 + lift} -15 ${-14 + lift} Z` : "M-13 -12 C-12 -26 9 -26 12 -15 C13 -10 7 -8 0 -8 C-8 -8 -14 -8 -13 -12 Z";
  const marks =
    c.size > 1
      ? `<path d="M-6 ${-21 + lift} q1 3 0 5 M-1 ${-22 + lift} q1 3 0 5 M4 ${-21 + lift} q1 3 0 5" fill="none" stroke="${c.tailTip}" stroke-width="1.4" stroke-linecap="round"/>`
      : `<ellipse cx="3" cy="${-18 + lift}" rx="5" ry="3" fill="${c.tailTip}"/>`;
  const hx = stretch ? 19 : 15, hy = (stretch ? -20 : -21) + lift; // the head leads, low and forward
  return `<g class="d-cat">
    <ellipse cx="0" cy="0.4" rx="17" ry="1.8" fill="${INK}" opacity="${stretch ? 0.07 : 0.12}"/>
    <path d="M-14 ${-14 + lift} C-22 ${-15 + lift} -27 ${-20 + lift} -30 ${-26 + lift}" fill="none" stroke="${c.fur}" stroke-width="3.4" stroke-linecap="round"/>
    <circle cx="-30" cy="${-26 + lift}" r="1.8" fill="${c.tailTip}"/>
    ${legs}
    <path d="${back}" fill="${c.fur}"/>${marks}
    <path d="M${hx - 3} ${hy - 6} L${hx - 1} ${hy - 6 - c.ears * 0.5} L${hx + 2} ${hy - 6.5} Z M${hx + 2} ${hy - 6.5} L${hx + 4.5} ${hy - 6 - c.ears * 0.45} L${hx + 6} ${hy - 4.5} Z" fill="${c.fur}"/>
    <circle cx="${hx}" cy="${hy}" r="7" fill="${c.fur}"/>
    <ellipse cx="${hx + 5}" cy="${hy + 2}" rx="3" ry="2.3" fill="${c.chest}"/>
    <ellipse cx="${hx + 2.2}" cy="${hy - 1.2}" rx="1.3" ry="1.7" fill="${c.eyes}"/><ellipse cx="${hx + 2.5}" cy="${hy - 1.2}" rx="0.5" ry="1.3" fill="${INK}"/>
    <path d="M${hx + 7.2} ${hy + 0.8} l0.8 0.9 l-1.2 0.3 z" fill="#E59497"/>
  </g>`;
}
// A curled-up cat is drawn small (a loaf 32 wide); this grows it so it matches the cats sitting up.
const CURL = 1.4;
// Curled up asleep: a round back, the tail wrapped around the front, the head resting on it, eyes shut.
// Drawn around its own bottom middle (0, 0), about 32 units wide and 14 tall.
function sleepingCat(c: Cat, x: number, y: number, flip: boolean, delay: number) {
  const r = 14;
  const k = c.size * CURL; // the whole cat, head and all, not only a longer back
  // (transform-box:view-box below: the page's fill-box rule would grow and mirror the cat around its corner, not its feet)
  return `<g class="d-cat" style="transform-box:view-box" transform="translate(${x} ${y}) scale(${flip ? -k : k} ${k})">
    <ellipse cx="0" cy="0.2" rx="${r + 2}" ry="2" fill="${INK}" opacity="0.13"/>
    <g class="d-breathe" style="animation-delay:${delay}s">
      <ellipse cx="0" cy="-7" rx="${r}" ry="7.2" fill="${c.fur}"/>
      <g clip-path="url(#d-loaf)">${c.sleepBody}<ellipse cx="0" cy="-7" rx="${r}" ry="7.2" fill="url(#d-low)"/></g>
      <ellipse cx="0" cy="-7" rx="${r}" ry="7.2" fill="none" stroke="${INK}" stroke-opacity="0.12" stroke-width="0.8"/>
    </g>
    <path d="M${r - 2} -2.5 C${r - 5} 1.6 -6 1.8 -11 -0.6" fill="none" stroke="${c.fur}" stroke-width="4.2" stroke-linecap="round"/>
    <circle cx="-11" cy="-0.6" r="2.1" fill="${c.tailTip}"/>
    <g class="d-ear" style="animation-delay:${delay * 3}s"><path d="M-13.6 -9 l-1.6 -6.4 l5.4 3 z" fill="${c.fur}"/><path d="M-13.4 -10.4 l-0.8 -3.4 l2.8 1.6 z" fill="#EFB0AE"/></g>
    <path d="M-6.4 -11.6 l0.8 -6.4 l4 4.8 z" fill="${c.fur}"/><path d="M-5.8 -12.6 l0.4 -3.4 l2 2.4 z" fill="#EFB0AE"/>
    <circle cx="-8" cy="-6" r="6.6" fill="${c.fur}" stroke="${INK}" stroke-opacity="0.12" stroke-width="0.8"/>
    ${c.sleepHead}
    <path d="M-11.6 -6.4 q1.3 1.2 2.6 0 M-6.6 -6.6 q1.3 1.2 2.6 0" fill="none" stroke="${INK}" stroke-width="0.7" stroke-linecap="round"/>
    <path d="M-9 -4.4 h1.8 l-0.9 1 z" fill="#E59497"/>
    <text class="d-zz" x="2" y="-16" font-size="6" font-weight="500" fill="${INK}" style="animation-delay:${delay}s${flip ? ";transform:scale(-1,1)" : ""}">z</text>
  </g>`;
}

// Eating with the family, seen from the side: the back end up on its haunches, the front paws at the bowl, the head
// down in the food. It takes a few quick bites, lifts its head to chew, and goes back in; the tail sways behind.
// With the cat food gone the cat sits up next to the empty bowl and looks at us.
// Drawn around its feet (0, 0), facing right; the bowl stands at 19 to 37.
function eatingCat(c: Cat, x: number, y: number, flip: boolean, delay: number, fed: boolean, bowl: string) {
  const k = c.size * 1.1;
  const at = `style="transform-box:view-box" transform="translate(${x} ${y}) scale(${flip ? -k : k} ${k})"`;
  const dish = `<path d="M19.5 -6.4 h17 l-2.6 6.4 h-11.8 z" fill="${bowl}"/><rect x="18.8" y="-7.3" width="18.4" height="2" rx="1" fill="${shade(bowl)}"/>
    <path d="M22.4 -3.6 l0.9 2.2" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="1" stroke-linecap="round"/>`;
  if (!fed) return `${sittingCat(c, x - (flip ? -5 : 5), y, delay, "sad")}<g ${at}><ellipse cx="28" cy="0.3" rx="10" ry="1.4" fill="${INK}" opacity="0.12"/>${dish}</g>`;
  // The head is the same one the cat has when it sits and looks at us (same ears, same markings), bowed over
  // the bowl with its eyes shut: the chin and the muzzle dip behind the rim, and show when it lifts its head to chew.
  // The neck sits behind the body and moves with the head, so the line of the back runs on into the head.
  const headD = "M-11.5 -29 C-11.5 -36 -6 -39.5 0 -39.5 C6 -39.5 11.5 -36 11.5 -29 C11.5 -23.5 6.5 -20.5 0 -20.5 C-6.5 -20.5 -11.5 -23.5 -11.5 -29 Z";
  const ear = (side: 1 | -1) => {
    const tip = -36 - c.ears;
    return `<path d="M${side * 10.5} -31 L${side * 9.4} ${tip + 1} Q${side * 9} ${tip - 0.6} ${side * 7.8} ${tip + 0.4} L${side * 2.5} -38.5 Z" fill="${c.fur}"/>
      <path d="M${side * 8.9} -33.5 L${side * 8.6} ${tip + 3.4} L${side * 4.6} -37.6 Z" fill="#EFB0AE"/>`;
  };
  const clip = `d-chow-${flip ? 1 : 0}`;
  const bodyD = "M-15 -6 C-17 -17 -6 -20.5 2 -17.5 C8 -15.5 12.5 -13 13.5 -9 L13.5 -3 L-10 -2 Z";
  return `<g class="d-cat" ${at}>
    <ellipse cx="7" cy="0.3" rx="27" ry="2.1" fill="${INK}" opacity="0.13"/>
    <g class="d-tail" style="transform-origin:100% 100%"><path d="M-13.5 -10 C-21 -11 -25 -20 -19.5 -27" fill="none" stroke="${c.fur}" stroke-width="3.8" stroke-linecap="round"/><circle cx="-19.5" cy="-27" r="2" fill="${c.tailTip}"/></g>
    <ellipse cx="-8" cy="-8.5" rx="9" ry="8.5" fill="${c.fur}"/>
    <g class="d-nibble" style="animation-delay:${delay}s"><path d="M1 -15 C5 -18.6 11 -20.2 17.2 -18.2 L20 -7 L15 -4.5 L4 -9 Z" fill="${c.fur}"/></g>
    <path d="${bodyD}" fill="${c.fur}"/>
    <clipPath id="${clip}"><path d="${bodyD}"/></clipPath>
    <g clip-path="url(#${clip})"><g transform="translate(-3 -4)">${c.sleepBody}</g><path d="${bodyD}" fill="url(#d-low)"/></g>
    <ellipse cx="-6" cy="-1.5" rx="5.6" ry="2.1" fill="${c.chest}"/>
    <rect x="6.2" y="-9.5" width="4.6" height="8.6" rx="2.3" fill="${c.fur}"/>
    <ellipse cx="9.6" cy="-1.4" rx="3.5" ry="1.8" fill="${c.chest}"/><ellipse cx="14.4" cy="-1.3" rx="3.3" ry="1.7" fill="${c.chest}"/>
    <path d="M21.5 -6.6 q6.5 -5.6 13 0 z" fill="#9C6B43"/>${[[25, -7.8], [28, -8.8], [31, -7.6], [28.6, -6.8]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="0.9" fill="#7A5034"/>`).join("")}
    <g class="d-nibble" style="animation-delay:${delay}s">
      <g style="transform-box:view-box" transform="translate(23 -11.6) rotate(10) scale(0.8) translate(0 30)">
      ${ear(-1)}${ear(1)}
      <path d="${headD}" fill="${c.fur}"/>
      ${c.head}
      <path d="${headD}" fill="url(#d-side)" opacity="0.7"/>
      <path d="M-7 -29.4 q2.6 2.6 5.2 0 M1.8 -29.4 q2.6 2.6 5.2 0" fill="none" stroke="${INK}" stroke-width="0.95" stroke-linecap="round"/>
      <ellipse cx="-1.7" cy="-24" rx="2.4" ry="1.8" fill="#F6EFE4"/><ellipse cx="1.7" cy="-24" rx="2.4" ry="1.8" fill="#F6EFE4"/>
      <path d="M-1.5 -26.4 h3 l-1.5 1.7 z" fill="#E59497"/>
    </g></g>
    ${dish}
    <circle class="d-crumb" cx="36" cy="-8" r="0.9" fill="#7A5034" style="animation-delay:${delay}s"/><circle class="d-crumb c2" cx="21" cy="-8" r="0.8" fill="#9C6B43" style="animation-delay:${delay - 1.1}s"/>
  </g>`;
}

// Where the cats are tonight. Ten set-ups, picked by the day, so the evening looks a little different each time.
// They sit on the windowsill or the sideboard (the fishbowl on it goes away), sleep in their bed on the floor
// under the table or curled up on the sideboard, or eat from their bowls on the floor with the family.
// Never asleep on the sill: dad's head would hide them.
type Spot = "sillL" | "sillR" | "board" | "bed" | "bowl";
type Pose = "sit" | "sleep" | "eat";
const SPOTS: Record<Exclude<Spot, "bed" | "bowl">, [number, number]> = { sillL: [51, 120.5], sillR: [104, 120.5], board: [312, 150] };
const SCENES: { poki: [Spot, Pose]; banh: [Spot, Pose] }[] = [
  { poki: ["sillL", "sit"], banh: ["sillR", "sit"] },
  { poki: ["sillL", "sit"], banh: ["bed", "sleep"] },
  { poki: ["bed", "sleep"], banh: ["bed", "sleep"] },
  { poki: ["bed", "sleep"], banh: ["board", "sit"] },
  { poki: ["board", "sit"], banh: ["sillL", "sit"] },
  { poki: ["sillR", "sit"], banh: ["board", "sleep"] },
  { poki: ["board", "sleep"], banh: ["sillR", "sit"] },
  { poki: ["bowl", "eat"], banh: ["bowl", "eat"] },
  { poki: ["sillL", "sit"], banh: ["bowl", "eat"] },
  { poki: ["bowl", "eat"], banh: ["board", "sleep"] },
];
// A round cat bed standing on the floor next to a table leg (the legs touch the floor at y = 274).
// x = its middle; dinnerShot puts it on the side the speech bubble leaves free.
const BED_Y = 282;
function catBed(inside: string, two: boolean, x: number) {
  // A round padded basket seen a little from above: the rim all round, a cushion inside, the cats lying on it,
  // and the front of the rim drawn last so it hides their bellies, like a real bed with sides.
  const y = BED_Y;
  const r = two ? 50 : 32;
  const top = y - 12; // the rim's top edge
  return `<g class="d-bed">
    <ellipse cx="${x}" cy="${y + 4}" rx="${r + 3}" ry="4" fill="${INK}" opacity="0.13"/>
    <ellipse cx="${x}" cy="${top}" rx="${r}" ry="9" fill="#C96F53"/>
    <ellipse cx="${x}" cy="${top}" rx="${r - 7}" ry="5.5" fill="#9E4E3A"/>
    <ellipse cx="${x}" cy="${top + 1}" rx="${r - 9}" ry="4.2" fill="#EDB79C"/>
    ${inside}
    <path d="M${x - r} ${top} V${y - 5} A${r} 9 0 0 0 ${x + r} ${y - 5} V${top} A${r} 9 0 0 1 ${x - r} ${top} Z" fill="#B05A42"/>
    <path d="M${x - r + 3} ${y - 7} A${r - 3} 8.6 0 0 0 ${x + r - 3} ${y - 7}" fill="none" stroke="#F0C3A8" stroke-width="0.8" stroke-dasharray="2 2.6" opacity="0.55"/>
    <path d="M${x - r} ${top} A${r} 9 0 0 0 ${x + r} ${top} L${x + r - 7} ${top} A${r - 7} 5.5 0 0 1 ${x - r + 7} ${top} Z" fill="#D9805F"/>
    <path d="M${x - r + 2} ${top + 1} A${r - 2} 8 0 0 0 ${x + r - 2} ${top + 1}" fill="none" stroke="#F2A585" stroke-width="1.2" opacity="0.6"/>
  </g>`;
}
// Which of the set-ups tonight is. The game counts the ones the family has seen ("cat moments").
// 3 shares no factor with 10, so every set-up comes round once in ten days.
export const CAT_SCENES = SCENES.length;
export const catScene = (day: number) => (day * 3 + 3) % SCENES.length;
// moods = the moods that fit tonight; the cats pick from them, a different one each evening.
// fed = there is cat food at home, so the bowls on the floor are full.
function cats(day: number, fed = true, bedX = 314, moods: CatMood[] = CAT_MOODS, sill: [number, number] = [SPOTS.sillL[0], SPOTS.sillR[0]]) {
  const moodOf = (n: number): CatMood => moods[(day * 3 + n * 2 + 1) % moods.length];
  // With something bought for the sideboard there is no room for a cat on it: that cat goes to the bed on the floor
  // instead, or sits on the windowsill when the other one is at the bowls (bed and bowls share the same spot).
  const move = ([spot, pose]: [Spot, Pose], other: Spot): [Spot, Pose] => (spot !== "board" || !D.board ? [spot, pose] : other === "bowl" ? ["sillR", "sit"] : ["bed", "sleep"]);
  const planned = SCENES[catScene(day)];
  const scene = { poki: move(planned.poki, planned.banh[0]), banh: move(planned.banh, planned.poki[0]) };
  const both = scene.poki[0] === "bed" && scene.banh[0] === "bed";
  const twoBowls = scene.poki[0] === "bowl" && scene.banh[0] === "bowl";
  const bedAt = both ? Math.min(Math.max(bedX, 60), 300) : bedX; // the big bed for two stays inside the picture
  const draw = (c: Cat, [spot, pose]: [Spot, Pose], delay: number, side: -1 | 1) => {
    // Two at the bowls face each other, the bowls side by side in the middle; one alone stands by the table leg.
    // (The pair is nudged off the edge of the picture: Banh Mi on the right is the bigger one.)
    const mid = Math.min(Math.max(bedX > 180 ? bedX - 6 : bedX + 4, 72), 274);
    // When both are there, Poki is a step nearer to us (lower, drawn last, overlapping) and Banh Mi a step further back,
    // so the pair reads in depth instead of standing in one flat line.
    const depth = side > 0 ? -3 : 2;
    if (spot === "bowl") return twoBowls
      ? eatingCat(c, mid + (side > 0 ? 50 : -40), BED_Y - 1 + depth, side > 0, delay, fed, side > 0 ? "#E58FB4" : "#7FAECB")
      : eatingCat(c, bedX + side * 8, BED_Y - 1, side > 0, delay, fed, side > 0 ? "#E58FB4" : "#7FAECB");
    if (spot === "bed") return both ? sleepingCat(c, bedAt + side * (side > 0 ? 20 : 18), BED_Y - 9 + depth, side > 0, delay) : sleepingCat(c, bedAt, BED_Y - 9, false, delay);
    const [x, y] = spot === "sillL" ? [sill[0], SPOTS.sillL[1]] : spot === "sillR" ? [sill[1], SPOTS.sillR[1]] : SPOTS[spot];
    return pose === "sit" ? sittingCat(c, x, y, delay, moodOf(side > 0 ? 1 : 0)) : sleepingCat(c, x + 2, y, true, delay); // turned round: its head on the right, where mum's chair does not hide it
  };
  const poki = draw(pokiCat(), scene.poki, -0.6, -1);
  const banh = draw(banhCat(), scene.banh, -2.4, 1);
  const floor = (spot: Spot) => spot === "bed" || spot === "bowl";
  // Banh Mi first, then Poki on top: Poki is the one in front.
  const inBed = [scene.banh[0] === "bed" ? banh : "", scene.poki[0] === "bed" ? poki : ""].join("");
  const atBowls = [scene.banh[0] === "bowl" ? banh : "", scene.poki[0] === "bowl" ? poki : ""].join("");
  return {
    back: [!floor(scene.poki[0]) ? poki : "", !floor(scene.banh[0]) ? banh : ""].join(""), // on the sill or the sideboard, behind the family
    front: (inBed ? catBed(inBed, both, bedAt) : "") + atBowls, // the bed or the bowls on the floor, by a table leg
    board: scene.poki[0] === "board" || scene.banh[0] === "board",
    // The strip of floor the cats take up (left and right edge), so the speech bubble can keep out of it.
    zone: (twoBowls
      ? [Math.min(Math.max(bedX > 180 ? bedX - 6 : bedX + 4, 72), 274) - 76, Math.min(Math.max(bedX > 180 ? bedX - 6 : bedX + 4, 72), 274) + 84]
      : scene.poki[0] === "bowl" || scene.banh[0] === "bowl"
        ? [bedX - 44, bedX + 46]
        : inBed
          ? [bedAt - (both ? 56 : 38), bedAt + (both ? 56 : 38)]
          : null) as [number, number] | null,
  };
}

function pokiCat(): Cat {
  const T = "#8F8170"; // Poki's grey tabby
  return {
    fur: "#F7F2EA",
    chest: "#FFFFFF",
    eyes: "#B3B04C",
    wide: 0.95,
    ears: 11,
    tailTip: T,
    head: `<path d="M-11.3 -30.5 C-11 -36.5 -6 -39.5 0 -39.5 C6 -39.5 11 -36.5 11.3 -30.5 C9 -33 6.5 -33 5 -31.6 C3 -34.4 1.2 -34.6 0 -31.5 C-1.2 -34.6 -3 -34.4 -5 -31.6 C-6.5 -33 -9 -33 -11.3 -30.5 Z" fill="${T}"/>
      <path d="M-2.4 -38.6 l0.6 3 M0 -39.3 v3.4 M2.4 -38.6 l-0.6 3" stroke="#5F5547" stroke-width="0.8" stroke-linecap="round"/>
      <path d="M6 -38 q3 0.6 5 3.4 l-2.6 0.2 z" fill="#D9A066"/>`,
    body: `<path d="M3 -22 C9 -20 12 -14 11.4 -8 C8 -9 5 -13 3 -22 Z" fill="${T}"/><path d="M8.6 -14 C10.6 -13 11.4 -11 11.3 -9 C9.8 -10 9 -11.5 8.6 -14 Z" fill="#D9A066"/>`,
    size: 1,
    sleepHead: `<path d="M-14.6 -6.4 a6.6 6.6 0 0 1 13.2 0 q-3.2 -1.6 -6.6 0.2 q-3.4 -1.8 -6.6 -0.2 z" fill="${T}"/>`,
    sleepBody: `<ellipse cx="4" cy="-10" rx="5.6" ry="3.6" fill="${T}"/><ellipse cx="6.4" cy="-9" rx="2.4" ry="1.6" fill="#D9A066"/>`,
  };
}
function banhCat(): Cat {
  const S = "#4F3E30"; // Banh Mi's dark stripes
  return {
    fur: "#8E7458",
    chest: "#C9B08E",
    eyes: "#A3C47C",
    wide: 1.18,
    ears: 8,
    tailTip: S,
    head: `<path d="M-3 -38.6 l1 4.2 M0 -39.4 v4.8 M3 -38.6 l-1 4.2 M-1.4 -34 l1.4 1.6 l1.4 -1.6" fill="none" stroke="${S}" stroke-width="1" stroke-linecap="round"/>
      <path d="M-11.3 -30 l3.6 0.8 M-11 -27.2 l3.2 0.3 M11.3 -30 l-3.6 0.8 M11 -27.2 l-3.2 0.3" stroke="${S}" stroke-width="0.9" stroke-linecap="round"/>
      <ellipse cx="-4.4" cy="-30" rx="3.8" ry="3.6" fill="#B79C78"/><ellipse cx="4.4" cy="-30" rx="3.8" ry="3.6" fill="#B79C78"/>
      <ellipse cx="0" cy="-21.8" rx="3" ry="1.4" fill="#F6EFE4"/>`,
    body: `<path d="M-12.6 -10 q3.4 -1 4.6 -4.4 M-13.2 -5 q3.6 -0.6 5.4 -3.6 M12.6 -10 q-3.4 -1 -4.6 -4.4 M13.2 -5 q-3.6 -0.6 -5.4 -3.6 M-9 -19 q2.4 0 3.2 -2.6 M9 -19 q-2.4 0 -3.2 -2.6" fill="none" stroke="${S}" stroke-width="1.3" stroke-linecap="round"/>`,
    size: 1.14,
    sleepHead: `<path d="M-10.2 -11.6 l0.5 2.2 M-8 -12.4 v2.4 M-5.8 -11.6 l-0.5 2.2" stroke="${S}" stroke-width="0.9" stroke-linecap="round"/><ellipse cx="-8.2" cy="-3.6" rx="2.8" ry="1.5" fill="#F6EFE4"/>`,
    sleepBody: `<path d="M-2.2 -14.6 q2.6 3.8 0.4 8.6 q-0.6 -4.6 -1.8 -8.6 z M3.4 -14.4 q2.8 3.8 0.6 8.4 q-0.6 -4.4 -1.9 -8.4 z M8.8 -13.4 q2.6 3.4 0.6 7.4 q-0.5 -3.9 -1.8 -7.4 z" fill="${S}"/>`,
  };
}

function dinnerShot(o: DinnerOpts) {
  D = o.decor ?? {};
  MOVE = !o.reduced;
  // A tumbler: narrower at the bottom than at the rim, with a little shine. Water fills it from two thirds down.
  const glass = (x: number) =>
    `<path d="M${x - 1} 190 H${x + 10} L${x + 8.4} 209 Q${x + 8.2} 210.5 ${x + 6.8} 210.5 H${x + 2.2} Q${x + 0.8} 210.5 ${x + 0.6} 209 Z" fill="#DCEBF6"/>${o.water ? `<path class="d-drink" d="M${x - 0.4} 196.5 H${x + 9.4} L${x + 8.4} 209 Q${x + 8.2} 210.5 ${x + 6.8} 210.5 H${x + 2.2} Q${x + 0.8} 210.5 ${x + 0.6} 209 Z" fill="#3E9BE0"/><ellipse cx="${x + 4.5}" cy="196.6" rx="4.9" ry="0.9" fill="#7FB9EC"/>` : ""}<path d="M${x + 1.2} 192.5 L${x + 2.4} 207" stroke="#FFFFFF" stroke-width="1" stroke-linecap="round" opacity="0.6"/>`;
  // Nothing at all in the kitchen: no dish, no rice or noodles, no special. The table stays bare and nobody smiles.
  const bare = !o.feast && !o.special && !!o.food && !o.food.dishes.some(Boolean) && !o.food.bowls;
  // Steam: two thin, soft wisps that rise, widen and fade, one a little after the other.
  const steam = (x: number) =>
    o.cooked
      ? `<g filter="url(#d-soft)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"><path class="d-steam" d="M${x - 3} 187 c-3 -3 3 -6 0 -9 c-3 -3 3 -6 0 -9"/><path class="d-steam s2" d="M${x + 4} 187 c3 -3 -3 -6 0 -9 c3 -3 -3 -6 0 -9"/></g>`
      : "";
  // What is said tonight. With a special at home it is usually about that; otherwise everyday talk.
  // Day by day through the whole list: the step must share no factor with the length of the list, or only a few
  // lines ever come up (a step of 5 through 15 lines only ever reached 3 of them).
  const pick = <T,>(list: T[]) => {
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    let step = 7;
    while (gcd(step, list.length) !== 1) step += 2;
    return list[(o.day * step + 2) % list.length];
  };
  // How the day went decides the faces: a well stocked kitchen makes nobody sad, a missing thing or two does.
  const missing = o.out ?? [];
  const bad = !o.cooked || !o.water || missing.length >= 2 || !!(o.food && !o.food.dishes.some(Boolean) && !o.food.bowls);
  const good = !bad && missing.length === 0 && !o.hungry;
  const named = (l: Line, name: string): Line => {
    const said = t(l.text); // the name keeps its capital letter only at the start of the sentence
    return { ...l, text: said.replace("{0}", said.startsWith("{0}") ? t(name) : low(t(name))) };
  };
  // A craving that was not there is always worth a word; one that was, on most evenings (a fresh special can win).
  const crav = o.cravings ?? [];
  const sorry = crav.filter((c) => !c.got);
  const glad = crav.filter((c) => c.got);
  const wished = sorry.length ? sorry[o.day % sorry.length] : glad.length && (!o.newSpecial || o.day % 2 === 0) ? glad[o.day % glad.length] : null;
  let line: Line;
  if (o.feast && o.cooked && o.birthday) line = { who: o.birthday.who === "kid" ? "mum" : "kid", text: t("Happy birthday, {0}!").replace("{0}", o.birthday.name), mood: "laugh" };
  else if (o.feast && o.cooked) line = pick(FEAST);
  else if (bare) line = { who: "mum", text: "There is nothing to eat tonight.", mood: "sad" };
  else if (!o.cooked) line = { who: "dad", text: "Cold dinner tonight.", mood: "tired" };
  else if (!o.water) line = { who: "mum", text: "Not even a glass of water.", mood: "sad" };
  else if (o.catsAway) line = { who: "kid", text: "I miss Banh Mi and Poki.", mood: "sad" };
  else if (o.hungry) line = pick(HUNGRY);
  else if (missing.length) {
    line = named(pick(MISSING), missing[o.day % missing.length]);
    if (o.again && line.mood === "meh") line.mood = "cross"; // the second day without it
  }
  else if (wished) line = named({ who: wished.who, ...pick(wished.got ? CRAVE_GOT : CRAVE_MISS) }, wished.name);
  else if (o.special && o.day % 3 !== 0) {
    // They remember: "What a surprise" only on the day it arrived, "not in ages" only if it has really been a week.
    const ages = o.hadAgo === undefined || o.hadAgo >= 7;
    const pool = TREAT.filter((l) => (!GROWN_UP.includes(o.special!) || l.who !== "kid") && (!l.fresh || o.newSpecial) && (!l.ages || ages));
    const l = pick(pool);
    const said = t(l.text); // the name keeps its capital letter only at the start of the sentence
    line = { who: l.who, text: said.replace("{0}", said.startsWith("{0}") ? t(o.special) : low(t(o.special))) };
  } else line = pick(good ? TALK.filter((l) => !l.mood) : TALK); // no grumbling on a good day
  // On a "Guests" day someone joins them: everyone moves up, the table grows and there is a fourth bowl.
  // (Not at a feast: that table is full already.) When nothing is wrong, the guest is the one who speaks.
  // The old man, when he was invited, takes that seat (and thanks them, whatever there is to eat).
  const guest: Guest | null = o.feast ? null : o.visitor ? "visitor" : o.guest ? GUESTS[o.day % GUESTS.length] : null;
  // A guest speaks whenever there is anything at all on the table: in front of company nobody talks about what is missing.
  if (guest && !bare) line = { who: guest, text: GUEST_TALK[guest][o.day % 2].text, mood: "happy" };
  const L = guest
    ? { dad: 54, kid: 130, guest: 208, mum: 300, bowls: [78, 130, 232, 276], plates: [163, 200], glasses: [24, 321], table: [10, 350] }
    : { dad: 88, kid: 180, guest: 0, mum: 272, bowls: [112, 180, 248], plates: [145, 215], glasses: [58, 293], table: [44, 316] };
  const [T0, T1] = L.table;
  const who = line.who;
  const said = t(line.text);
  // The speaker's mood comes with the line; the others follow how the day went, a little different each evening.
  // A feast or a perfect day: all smiles. A good day: smiles and surprises. Something missing: some long faces.
  // One thing missing: mostly fine, somebody mildly put out. Two things missing, no water or a cold dinner: put out,
  // sad or tired. Really cross faces only when the cats went hungry or the same thing is missing a second day.
  const n = (w: Seat) => (w === "dad" ? 0 : w === "mum" ? 1 : w === "kid" ? 2 : 3);
  const from = (w: Seat, list: Mood[]) => list[(o.day * 3 + n(w) * 5 + 1) % list.length];
  const surprise = !!o.special && o.newSpecial; // only something new at the table surprises anyone
  const mood = (w: Seat): Mood => {
    if (w === who) return line.mood ?? (o.feast ? "laugh" : "happy"); // the speaker looks like what they say
    if (o.feast) return "laugh";
    // With a guest at the table everyone shares one mood. The family puts on a good face for company, whatever is
    // missing, and the guest is glad to be there. Only a bare table makes them all sad, the guest too.
    if (guest) return bare ? "sad" : good ? from(w, ["happy", "laugh", "happy"]) : "happy";
    if (bare) return from(w, ["sad", "sad", "meh"]);
    if (!o.cooked) return w === "kid" ? "meh" : "tired";
    if (o.perfect && good) return from(w, ["laugh", "happy", "laugh"]);
    if (good) return from(w, surprise ? ["happy", "surprised", "laugh", "surprised"] : ["happy", "happy", "laugh", "happy"]);
    if (o.hungry) return from(w, ["cross", "sad", "meh"]);
    if (bad) return from(w, o.again ? ["cross", "sad", "tired"] : ["meh", "sad", "tired"]);
    return from(w, o.again ? ["meh", "cross", "sad", "meh"] : ["happy", "meh", "happy", "meh"]);
  };
  const at = who === "dad" ? L.dad : who === "mum" ? L.mum : who === "kid" ? L.kid : L.guest;
  // A first guess of the bubble; fitBubble() then measures the real text and sets it exactly.
  const w = Math.min(336, said.length * 6.9 + 24);
  const bx = who === "dad" ? 12 : who === "mum" ? 348 - w : Math.min(Math.max(at - w / 2, 12), 348 - w);
  const tx = who === "dad" ? bx + 12 : who === "mum" ? bx + w - 12 : bx + w / 2;
  const anchor = who === "dad" ? "start" : who === "mum" ? "end" : "middle";
  // The cat bed stands by the right or the left table leg, on whichever side the speech bubble does not cover.
  const free = (x: number) => bx > x + 70 || bx + w < x - 70; // 70: room for two cats at their bowls
  const bedX = free(314) ? 314 : free(46) ? 46 : who === "dad" ? 314 : 46;
  const catMoods: CatMood[] = o.hungry
    ? ["sad"]
    : o.feast || (o.perfect && good)
      ? ["happy", "crazy", "happy"]
      : good
        ? ["calm", "happy", "crazy"]
        : ["calm", "bored"];
  const wear = outfits(o.day);
  const pets = o.catsAway ? { back: "", front: "", board: false, zone: null } : cats(o.day, !o.hungry, bedX, catMoods, guest ? [88, 112] : undefined);
  // The table shows what the kitchen has: produce on the first plate, the special or eggs, meat or tofu on the second.
  const f = o.food ?? { dishes: ["Greens", "Pork"], bowls: "rice" as const };
  const first = f.dishes[0] ?? null;
  const second = o.special ?? f.dishes[1] ?? null;
  const bowls = f.bowls;
  // A feast: balloons float up against the ceiling, a red tablecloth with a gold border hangs over the table,
  // and the table is piled high: a roast chicken, a whole fish, a hot pot, a tower of oranges and spring rolls,
  // all behind and between the everyday plates and bowls, so it looks heaped.
  // A feast: two red paper lanterns hang still from the ceiling (no swinging: the room stays calm),
  // a red tablecloth with a gold border, and the table piled high.
  const lantern = (x: number, len: number) => `<path d="M${x} 0 V${len}" stroke="${INK}" stroke-width="0.8" opacity="0.5"/>
    <rect x="${x - 5}" y="${len}" width="10" height="3" rx="1" fill="#B8862E"/>
    <ellipse cx="${x}" cy="${len + 14}" rx="13" ry="12" fill="#D9473F"/>
    <path d="M${x - 6} ${len + 3.6} Q${x - 9} ${len + 14} ${x - 6} ${len + 24.4} M${x} ${len + 2} V${len + 26} M${x + 6} ${len + 3.6} Q${x + 9} ${len + 14} ${x + 6} ${len + 24.4}" fill="none" stroke="#B8323A" stroke-width="0.9"/>
    <ellipse cx="${x - 4.5}" cy="${len + 10}" rx="3" ry="5" fill="#FFFFFF" opacity="0.18"/>
    <rect x="${x - 5}" y="${len + 25}" width="10" height="3" rx="1" fill="#B8862E"/>
    <path d="M${x - 2} ${len + 28} v8 M${x} ${len + 28} v10 M${x + 2} ${len + 28} v8" stroke="#E8B04B" stroke-width="1.1" stroke-linecap="round"/>`;
  const decor = o.feast ? `<g class="d-decor">${lantern(140, 10)}${lantern(258, 6)}</g>` : "";
  const scallops = Array.from({ length: 14 }, (_, i) => `q-10 6 -20 0`).join(" ");
  const cloth = o.feast
    ? `<rect x="38" y="206" width="284" height="8" rx="3" fill="#C8322E"/>
       <path d="M38 212 H322 V232 ${scallops} Z" fill="#D33A33"/>
       <rect x="38" y="212" width="284" height="3" fill="${INK}" opacity="0.12"/>
       <path d="M38 228 H322" stroke="#E8B04B" stroke-width="2"/>
       ${Array.from({ length: 14 }, (_, i) => `<path d="M${48 + i * 20} 217.5 l3 3 l-3 3 l-3 -3 z" fill="#E8B04B"/>`).join("")}`
    : "";
  const piled = o.feast
    ? `<g>${[0, 1, 2].map((k) => `<rect x="236" y="${196 - k * 9}" width="28" height="10" rx="2.5" fill="${k % 2 ? "#CFA45C" : "#D9B26A"}"/><path d="M238 ${200 - k * 9} h24" stroke="#B88A45" stroke-width="0.8"/>`).join("")}
       <path d="M234 179 q16 -9 32 0 z" fill="#C49650"/><circle cx="250" cy="173.5" r="2" fill="#B88A45"/></g>
       ${[-26, -10, 6, 22].map((a) => `<g transform="rotate(${a} 112 204)" style="transform-box:view-box"><path d="M106 204 L112 180 L118 204 Z" fill="#E9524B"/><path d="M106 204 L118 204" stroke="#4FAE7B" stroke-width="3"/><circle cx="111" cy="196" r="0.8" fill="${INK}"/><circle cx="113.4" cy="191" r="0.8" fill="${INK}"/></g>`).join("")}
       <rect x="296" y="182" width="9" height="24" rx="3" fill="#D9473F"/><rect x="298" y="176" width="5" height="8" rx="1.5" fill="#D9473F"/><rect x="296" y="190" width="9" height="6" fill="#F7F4EE"/><rect x="297.5" y="174" width="6" height="3" rx="1" fill="#E8B04B"/>
       <ellipse cx="145" cy="206" rx="25" ry="3.2" fill="#FBF9F5"/>
       <path d="M121 198 q20 -13 40 0 q-20 13 -40 0 z" fill="#E08A4B"/><path d="M158 198 l10 -7 v14 z" fill="#C9743B"/>
       <circle cx="127" cy="196.6" r="1.2" fill="${INK}"/><path d="M135 193 v10 M141 192.5 v11 M147 193 v10" stroke="#F2B985" stroke-width="1"/>
       <path d="M130 191 q6 -3 12 0 M138 190 q5 -3 10 1" fill="none" stroke="#4FAE7B" stroke-width="1.4" stroke-linecap="round"/><circle cx="150" cy="191.5" r="1.4" fill="#D9473F"/>
       <rect x="196" y="184" width="38" height="22" rx="7" fill="#8A4A3A"/><rect x="190" y="189" width="8" height="5" rx="2.5" fill="#6E3A2D"/><rect x="232" y="189" width="8" height="5" rx="2.5" fill="#6E3A2D"/>
       <ellipse cx="215" cy="185" rx="18" ry="3.6" fill="#E8A45A"/><circle cx="208" cy="184.6" r="2" fill="#4FAE7B"/><circle cx="217" cy="185.4" r="2.2" fill="#E8705A"/><circle cx="224" cy="184.4" r="1.6" fill="#F6EFE4"/>
       ${o.cooked ? `<g filter="url(#d-soft)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"><path class="d-steam" d="M210 181 c-3 -3 3 -6 0 -9 c-3 -3 3 -6 0 -9"/><path class="d-steam s2" d="M220 181 c3 -3 -3 -6 0 -9 c3 -3 -3 -6 0 -9"/></g>` : ""}
       <ellipse cx="180" cy="207" rx="28" ry="3.4" fill="#FBF9F5"/>
       <path d="M164 199 q-8 -2 -9 -9 M196 199 q8 -2 9 -9" fill="none" stroke="#B5652F" stroke-width="6" stroke-linecap="round"/>
       <circle cx="155" cy="189.6" r="2.4" fill="#F4EEE4"/><circle cx="205" cy="189.6" r="2.4" fill="#F4EEE4"/>
       <ellipse cx="180" cy="196" rx="17" ry="11" fill="#C7773B"/><ellipse cx="175" cy="191" rx="8" ry="4" fill="#E0A060" opacity="0.7"/>
       <path d="M154 205 q4 -6 9 -2 M197 203 q5 -4 9 2" fill="none" stroke="#4FAE7B" stroke-width="2.2" stroke-linecap="round"/>
       <rect x="70" y="205" width="28" height="4" rx="2" fill="#FBF9F5"/>
       ${[[76, 199], [84, 199], [92, 199], [80, 191.5], [88, 191.5], [84, 184]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="#F2A03D"/><circle cx="${x - 1.4}" cy="${y - 1.6}" r="1.2" fill="#FFFFFF" opacity="0.4"/>`).join("")}
       <path d="M84 179.5 q3 -3 6 -1 q-3 2.5 -6 1 z" fill="#4FAE7B"/>
       <rect x="262" y="205" width="28" height="4" rx="2" fill="#FBF9F5"/>
       ${[[266, 199.5], [276, 199.5], [286, 199.5], [271, 194.5], [281, 194.5], [276, 189.5]].map(([x, y]) => `<rect x="${x - 4.8}" y="${y - 2.6}" width="9.6" height="5.2" rx="2.6" fill="#E2A55A"/><path d="M${x - 2} ${y - 2.4} v4.8 M${x + 1.6} ${y - 2.4} v4.8" stroke="#C98542" stroke-width="0.6"/>`).join("")}`
    : "";
  // d-px = everything but the speech bubble: the pixel art look cuts the drawing into squares, never the words.
  return `<g class="d-shot d-table"><g class="d-px">
    ${room(o.day, pets.board, o.feast)}
    ${decor}
    ${pets.back}
    ${person("dad", L.dad, wear.dad, 1, mood("dad"), who === "dad")}
    ${person("mum", L.mum, wear.mum, -1, mood("mum"), who === "mum")}
    ${guest ? person(guest, L.guest, GUEST_WEAR[guest], 1, mood(guest), who === guest) : ""}
    ${person("kid", L.kid, wear.kid, 1, mood("kid"), who === "kid")}
    ${tableShape(T0, T1)}
    ${cloth}
    ${piled}
    ${plate(L.plates[0], first)}${plate(L.plates[1], second)}
    ${L.bowls.map((bx, i) => bowl(bx, i % 2 ? "#F3A47E" : "#7FAECB", bowls)).join("")}
    ${bare ? "" : steam(L.bowls[0]) + steam(L.bowls[L.bowls.length - 1])}
    ${glass(L.glasses[0])}${glass(L.glasses[1])}
    ${pets.front}
    </g>
    <g class="d-say" data-who="${who}" data-at="${at}"${pets.zone ? ` data-c0="${pets.zone[0]}" data-c1="${pets.zone[1]}"` : ""}>
      <rect x="${bx}" y="250" width="${w}" height="30" rx="15" fill="#FBF9F5"/>
      <path d="M${at - 6} 252 l6 -9 l6 9 z" fill="#FBF9F5"/>
      <text x="${tx}" y="270" text-anchor="${anchor}" font-size="13" font-weight="500" fill="${INK}">${said.replace(/[<>&]/g, "")}</text>
    </g>
  </g>`;
}

// Which evenings the stove shows a wok (the rest, a pot of rice). The kitchen sound follows it.
export const cooksInWok = (day: number) => day % 3 === 1;
export function cookShot(day: number) {
  // A close look at the stove: tiles on the wall down to the worktop, a wooden spoon and a slotted spatula on a rail,
  // a string of red chillies and a head of garlic, and the pot of rice or a wok on the gas.
  // The pot stands on the prongs of the grate; the blue flames burn in the gap underneath it.
  const tiles = [70, 110, 150, 190].map((y) => `<line x1="0" y1="${y}" x2="360" y2="${y}"/>`).join("") + [40, 100, 160, 220, 280, 340].map((x) => `<line x1="${x}" y1="30" x2="${x}" y2="206"/>`).join("");
  // Four chillies on a string, turning left and right, each with a green stalk.
  const chillies = [38, 50, 62, 74].map((y, i) => {
    const d = i % 2 ? -1 : 1;
    return `<path d="M300 ${y} c${4 * d} 1 ${7 * d} 6 ${6 * d} 14 c${-2 * d} -3 ${-5 * d} -8 ${-6 * d} -14 z" fill="#D9412F"/><path d="M300 ${y} l${2 * d} -2" stroke="#4FAE7B" stroke-width="2" stroke-linecap="round"/>`;
  }).join("");
  // Gas flames on a steady heat: a blue teardrop with a pale core, each flickering on its own. The ones in the middle hit
  // the bottom of the pan; the outer ones are a little taller and lean out, so they just lick its rim.
  const flame = [132, 144, 156, 168, 180, 192, 204, 216, 228]
    .map((x, i) => {
      const d = (x - 180) / 48, h = 13.5 + 10.8 * Math.abs(d) ** 1.4, w = 5, tx = x + d * 12.6, b = 186;
      const body = `M${x - w} ${b} C${x - w} ${b - h * 0.5} ${tx - 2} ${b - h * 0.75} ${tx} ${b - h} C${tx + 2} ${b - h * 0.7} ${x + w} ${b - h * 0.45} ${x + w} ${b} z`;
      const ch = h * 0.42, cx = x + d * 12.6 * 0.42;
      const core = `M${x - 2.4} ${b} C${x - 2.4} ${b - ch * 0.5} ${cx - 1} ${b - ch * 0.8} ${cx} ${b - ch} C${cx + 1} ${b - ch * 0.75} ${x + 2.4} ${b - ch * 0.45} ${x + 2.4} ${b} z`;
      return `<g class="d-flame f${i % 3}"><path d="${body}" fill="#3E9BE0"/><path d="${core}" fill="#CFE9FF"/></g>`;
    })
    .join("");
  const grate = [120, 152, 204, 236].map((x) => `<rect x="${x}" y="176" width="5" height="10" rx="1.5" fill="#2E2E33"/>`).join("");
  const pan = cooksInWok(day);
  const pot = `<rect x="118" y="110" width="124" height="66" rx="14" fill="#B9B3A8"/><rect x="118" y="148" width="124" height="28" rx="14" fill="#A9A297"/>
    <rect x="124" y="118" width="6" height="40" rx="3" fill="#FFFFFF" opacity="0.25"/>
    <rect x="100" y="124" width="22" height="10" rx="5" fill="#8E887E"/><rect x="238" y="124" width="22" height="10" rx="5" fill="#8E887E"/>
    <g class="d-lid"><rect x="112" y="98" width="136" height="14" rx="7" fill="#8E887E"/><circle cx="180" cy="94" r="7" fill="${INK}"/></g>`;
  // The wok: a dark bowl seen from the side with a wooden handle; what is cooking shows just above the rim as one
  // mound (every piece is cut to it, so nothing hangs past the wok) and a few pieces jump as it is tossed.
  // The handle sits behind the bowl, as on a real wok: a short steel tube comes out of the side just under the rim,
  // and the wooden grip is pushed onto it.
  const wok = `<path d="M244 147 l20 -3" stroke="#55555C" stroke-width="5" stroke-linecap="round"/>
    <path d="M262 144.3 l44 -6.3" stroke="#8A6B48" stroke-width="9" stroke-linecap="round"/>
    <path d="M108 140 h144 q-8 36 -72 36 q-64 0 -72 -36 z" fill="#3A3A40"/>
    <clipPath id="d-mound"><path d="M124 141 q4 -9 16 -7 q8 -7 18 -3 q9 -7 20 -2 q9 -6 19 -1 q10 -5 17 2 q7 0 10 11 z"/></clipPath>
    <g clip-path="url(#d-mound)"><rect x="120" y="120" width="120" height="22" fill="#C98A4B"/>
      <path d="M142 138 q6 -6 12 -3 q-6 6 -12 3 z" fill="#4FAE7B"/><rect x="180" y="133" width="9" height="5" rx="2.5" fill="#E8705A"/><ellipse cx="206" cy="137" rx="5" ry="3" fill="#86C68F"/></g>
    <path d="M108 140 h144" stroke="#55555C" stroke-width="3" stroke-linecap="round"/>
    <path class="d-toss" d="M153 130 q5 -5 10 -3 q-5 5 -10 3 z" fill="#4FAE7B"/>
    <rect class="d-toss t2" x="176" y="122" width="9" height="5" rx="2.5" fill="#E8705A"/>
    <rect class="d-toss t3" x="200" y="126" width="8" height="7" rx="2" fill="#E8A2A6"/>`;
  return `<g class="d-shot d-cook">
    <rect width="360" height="300" fill="#EFE3D0"/>
    <g stroke="#E0D2BB" stroke-width="2">${tiles}</g>
    <rect y="22" width="360" height="8" fill="#8A6B48"/>
    <path d="M50 30 v24" stroke="#8A6B48" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="50" cy="62" rx="7" ry="10" fill="#B08657"/>
    <path d="M82 30 v22" stroke="#55555C" stroke-width="3.5" stroke-linecap="round"/><rect x="74" y="50" width="16" height="24" rx="3" fill="#77777F"/>
    <path d="M78 55 v14 M82 55 v14 M86 55 v14" stroke="#9C9CA3" stroke-width="2" stroke-linecap="round"/>
    <path d="M300 30 v52" stroke="#9A7B52" stroke-width="2"/>${chillies}
    <path d="M326 30 v12" stroke="#9A7B52" stroke-width="2"/><g class="d-obj"><path d="M326 42 q-10 2 -10 12 q0 8 10 8 q10 0 10 -8 q0 -10 -10 -12 z" fill="#FFFFFF"/>
    <path d="M326 44 v16 M321 47 q-2 6 1 12 M331 47 q2 6 -1 12" stroke="#CDBFA6" stroke-width="1.4" fill="none"/></g>
    <rect y="206" width="360" height="94" fill="#CDAF7E"/><rect y="206" width="360" height="8" fill="#B8956A"/>
    <rect x="20" y="170" width="40" height="36" rx="8" fill="#FBF9F5"/><rect x="26" y="164" width="28" height="8" rx="4" fill="#EE6A3F"/>
    <rect x="296" y="176" width="26" height="30" rx="6" fill="#4FAE7B"/><rect x="300" y="170" width="18" height="8" rx="3" fill="${INK}"/>
    <rect x="92" y="190" width="176" height="26" rx="8" fill="${INK}"/>
    <circle cx="112" cy="203" r="5" fill="#8E887E"/><circle cx="248" cy="203" r="5" fill="#8E887E"/>
    <ellipse cx="180" cy="183" rx="62" ry="5" fill="#3E9BE0" opacity="0.25"/>
    ${flame}
    <rect x="130" y="185" width="100" height="5" rx="2.5" fill="#55555C"/>
    ${grate}
    <rect x="112" y="184" width="136" height="3" rx="1.5" fill="#2E2E33"/>
    ${pan ? wok : pot}
    <g filter="url(#d-soft)" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round">
      <path class="d-steam s1" d="M152 ${pan ? 118 : 82} c-6 -6 6 -12 0 -18 c-6 -6 6 -12 0 -18"/>
      <path class="d-steam s2" d="M180 ${pan ? 112 : 76} c6 -6 -6 -12 0 -18 c6 -6 -6 -12 0 -18"/>
      <path class="d-steam s3" d="M208 ${pan ? 118 : 82} c-6 -6 6 -12 0 -18 c-6 -6 6 -12 0 -18"/>
    </g>
  </g>`;
}

// Plays the evening inside `host` and resolves when the circle has closed. A tap skips to the end.
// The bubble is measured after it is drawn: exactly 12 screen pixels between the text and the edge of the bubble
// on every side, and 12 pixels between the bubble and the side of the picture. The picture scales with the
// screen, so this is worked out again whenever the size changes.
const GAP_PX = 12;
function fitBubble(host: HTMLElement) {
  const svg = host.querySelector<SVGSVGElement>(".d-svg");
  const say = host.querySelector<SVGGElement>(".d-say");
  const box = say?.querySelector("rect");
  const text = say?.querySelector("text");
  const scale = svg?.getScreenCTM()?.a; // screen pixels per unit of the drawing
  if (!svg || !say || !box || !text || !scale) return;
  const gap = GAP_PX / scale;
  text.removeAttribute("font-size");
  text.setAttribute("font-size", "13");
  // A long line in a narrow picture gets a slightly smaller font rather than leaving the picture.
  const room = 360 - gap * 4;
  let len = text.getComputedTextLength();
  if (len > room) {
    text.setAttribute("font-size", String(13 * (room / len)));
    len = room;
  }
  const h = text.getBBox().height;
  const w = len + gap * 2;
  const who = say.dataset.who;
  const at = Number(say.dataset.at ?? 180); // the speaker's seat: the bubble of someone in the middle stays over them
  let x = who === "dad" ? gap : who === "mum" ? 360 - gap - w : Math.min(Math.max(at - w / 2, gap), 360 - gap - w);
  let w2 = w;
  // Cats on the floor (in their bed or at their bowls) are never covered: the bubble moves to the free side of them,
  // and a long line is set a little smaller to fit there (never under 10.5, then it may touch a tail).
  const c0 = Number(say.dataset.c0);
  const c1 = Number(say.dataset.c1);
  if (say.dataset.c0 && x < c1 && x + w > c0) {
    const left = c0 - gap * 2; // room from the left edge of the picture to the cats
    const right = 360 - gap * 2 - c1; // room from the cats to the right edge
    const onRight = right >= left;
    const space = Math.max(left, right);
    if (w > space) {
      const size = Math.max(10.5, 13 * ((space - gap * 2) / len));
      text.setAttribute("font-size", String(size));
      len = text.getComputedTextLength();
      w2 = len + gap * 2;
    }
    x = onRight ? Math.min(Math.max(at - w2 / 2, c1 + gap), 360 - gap - w2) : Math.max(Math.min(at - w2 / 2, c0 - gap - w2), gap);
  }
  const y = 266 - h / 2 - gap; // the bubble is centred on its line
  box.setAttribute("x", String(x));
  box.setAttribute("y", String(y));
  box.setAttribute("width", String(w2));
  box.setAttribute("height", String(h + gap * 2));
  box.setAttribute("rx", String((h + gap * 2) / 2));
  text.setAttribute("x", String(who === "dad" ? x + gap : who === "mum" ? x + w2 - gap : x + w2 / 2));
  text.setAttribute("y", "266");
  text.setAttribute("dominant-baseline", "central");
  // The little tail stays under the speaker when it can; otherwise it sits at the end of the bubble nearest to them.
  const tail = Math.min(Math.max(at, x + 16), x + w2 - 16);
  say.querySelector("path")?.setAttribute("transform", `translate(${tail - at} ${y - 250})`);
}

export function playDinner(host: HTMLElement, o: DinnerOpts): Promise<void> {
  const cook = o.cooked && !o.reduced;
  host.innerHTML = ownIds(`<svg class="d-svg" viewBox="0 0 360 300" aria-hidden="true">${SHADING}${dinnerShot(o)}${cook ? cookShot(o.day) : ""}</svg>`);
  pixelScene(host.firstElementChild);
  host.classList.remove("closing", "still");
  host.style.setProperty("--d-wait", `${o.cooked && !o.reduced ? 1300 : 0}ms`);
  host.classList.toggle("still", o.reduced);
  host.classList.add("is-active");
  fitBubble(host);
  const refit = () => fitBubble(host);
  window.addEventListener("resize", refit);
  const cookMs = cook ? 1300 : 0;
  const tableMs = o.reduced ? 1400 : 2900;
  const closeMs = o.reduced ? 0 : 620;
  return new Promise((resolve) => {
    const timers: number[] = [];
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      timers.forEach((t) => clearTimeout(t));
      host.removeEventListener("pointerdown", skip);
      window.removeEventListener("resize", refit);
      resolve();
      // The night is on top by now; the picture underneath can go.
      window.setTimeout(() => {
        host.classList.remove("is-active", "closing");
        host.innerHTML = "";
      }, 400);
    };
    const close = () => {
      host.classList.add("closing");
      timers.push(window.setTimeout(end, closeMs));
    };
    const skip = () => {
      if (host.classList.contains("closing")) return end();
      timers.forEach((t) => clearTimeout(t));
      close();
    };
    host.addEventListener("pointerdown", skip);
    if (cook) timers.push(window.setTimeout(() => host.querySelector(".d-cook")?.classList.add("out"), cookMs));
    timers.push(window.setTimeout(close, cookMs + tableMs));
  });
}

// The end of a kitchen: the family could not go on. No bodies and nothing frightening: the room in the pale morning light, the table
// with empty bowls, and three small ghosts (dad, mum and the girl) that rise gently from their seats and fade.
// Banh Mi and Poki bolt out to the right, to the neighbours. Tap to skip; it ends by itself after a few seconds.
// rewind (hardcore, with the rewind there): once the family has become ghosts, the scene winds back like a tape,
// with no words on it (onRewind starts its sound), and then closes.
export function playFarewell(host: HTMLElement, o: { day: number; reduced: boolean; decor?: Decor; rewind?: boolean; onRewind?: () => void }): Promise<void> {
  D = o.decor ?? {};
  // One ghost: a single soft shape (a round head that widens a little into a wavy hem), two small hands,
  // closed eyes and a faint blush. The three differ only in size, with nothing stuck on top of them.
  const ghost = (x: number, y: number, k: number, delay: number) => {
    const n = (v: number) => +(v * k).toFixed(1);
    const body = `M${x - n(13)} ${y + n(22)} C${x - n(15.5)} ${y + n(6)} ${x - n(14)} ${y - n(17)} ${x} ${y - n(17)} C${x + n(14)} ${y - n(17)} ${x + n(15.5)} ${y + n(6)} ${x + n(13)} ${y + n(22)} q-${n(3.25)} ${n(5)} -${n(6.5)} 0 q-${n(3.25)} -${n(5)} -${n(6.5)} 0 q-${n(3.25)} ${n(5)} -${n(6.5)} 0 q-${n(3.25)} -${n(5)} -${n(6.5)} 0 Z`;
    return `<g class="d-ghost" style="--gd:${delay}s"><g class="d-ghost-sway" opacity="0.95">
      <path d="${body}" fill="#FBF9F5" stroke="#FBF9F5" stroke-width="${n(5)}" stroke-linejoin="round" opacity="0.22"/>
      <ellipse cx="${x - n(14)}" cy="${y + n(9)}" rx="${n(3.6)}" ry="${n(3)}" fill="#FBF9F5"/>
      <ellipse cx="${x + n(14)}" cy="${y + n(9)}" rx="${n(3.6)}" ry="${n(3)}" fill="#FBF9F5"/>
      <path d="${body}" fill="#FBF9F5"/>
      <path d="M${x + n(6)} ${y - n(14)} C${x + n(12.5)} ${y - n(10)} ${x + n(13)} ${y + n(8)} ${x + n(11.5)} ${y + n(21)}" fill="none" stroke="#DDD8EA" stroke-width="${n(2.4)}" stroke-linecap="round" opacity="0.7"/>
      <path d="M${x - n(7)} ${y - n(1)} q${n(2.2)} ${n(2.4)} ${n(4.4)} 0 M${x + n(2.6)} ${y - n(1)} q${n(2.2)} ${n(2.4)} ${n(4.4)} 0" fill="none" stroke="#8F8A9E" stroke-width="${n(1.4)}" stroke-linecap="round"/>
      <ellipse cx="${x}" cy="${y + n(6)}" rx="${n(1.7)}" ry="${n(2.1)}" fill="#8F8A9E" opacity="0.75"/>
      <ellipse cx="${x - n(8.6)}" cy="${y + n(4)}" rx="${n(2.4)}" ry="${n(1.6)}" fill="#E8A2A6" opacity="0.4"/><ellipse cx="${x + n(8.6)}" cy="${y + n(4)}" rx="${n(2.4)}" ry="${n(1.6)}" fill="#E8A2A6" opacity="0.4"/>
    </g></g>`;
  };
  const ghosts = ghost(88, 150, 1.4, 0.3) + ghost(272, 152, 1.28, 0.9) + ghost(180, 166, 0.98, 1.5); // dad, mum and the girl
  // A cat sits, crouches, then turns and bolts off to the right in a gallop (two poses swapping, faster and faster).
  const runner = (c: Cat, x: number, delay: number) =>
    `<g style="--rd:${delay}s"><g class="d-flee-sit">${sittingCat(c, x, BED_Y - 6, 0, "sad")}</g>
      <g class="d-flee-go"><g transform="translate(${x} ${BED_Y - 6}) scale(${1 + (c.size - 1) * 0.4})"><g class="d-flee-a">${runningCat(c, true)}</g><g class="d-flee-b">${runningCat(c, false)}</g></g></g></g>`;
  host.innerHTML = ownIds(`<svg class="d-svg" viewBox="0 0 360 300" aria-hidden="true">${SHADING}<g class="d-shot d-table d-px">
    ${room(o.day, false, false, true)}
    ${tableShape(44, 316)}
    ${[112, 180, 248].map((x, i) => bowl(x, i % 2 ? "#F3A47E" : "#7FAECB", null)).join("")}
    <rect width="360" height="300" fill="#5B6B8C" opacity="0.16"/>
    ${runner(pokiCat(), 214, 0.75)}${runner(banhCat(), 252, 0.45)}
    ${ghosts}
  </g></svg>`);
  pixelScene(host.firstElementChild);
  host.classList.remove("closing", "still", "rewinding");
  host.style.setProperty("--d-wait", "0ms");
  host.classList.toggle("still", o.reduced);
  host.classList.add("is-active");
  return new Promise((resolve) => {
    let over = false;
    let wound = false;
    const timers: number[] = [];
    const end = () => {
      if (over) return;
      over = true;
      timers.forEach((n) => clearTimeout(n));
      host.removeEventListener("pointerdown", skip);
      resolve();
      window.setTimeout(() => {
        host.classList.remove("is-active", "closing", "rewinding");
        host.innerHTML = "";
      }, 400);
    };
    const close = () => {
      host.classList.add("closing");
      timers.push(window.setTimeout(end, o.reduced ? 0 : 620));
    };
    // Everything that moved plays backwards, faster: the ghosts sink back, the cats come back and sit down.
    const windBack = () => {
      wound = true;
      timers.forEach((n) => clearTimeout(n));
      host.classList.add("rewinding");
      o.onRewind?.();
      if (!o.reduced)
        for (const a of host.firstElementChild?.getAnimations({ subtree: true }) ?? []) {
          a.updatePlaybackRate(-2.6);
          a.play();
        }
      timers.push(window.setTimeout(close, o.reduced ? 900 : 2300));
    };
    const skip = () => (o.rewind && !wound ? windBack() : close());
    host.addEventListener("pointerdown", skip);
    timers.push(window.setTimeout(o.rewind ? windBack : close, o.reduced ? 2600 : o.rewind ? 4600 : 7200));
  });
}

// The Smoking skeleton on its own, in the frame of a level (1 bronze, 2 silver, 3 gold): for the hardcore offer.
export function skullPainting(tier: number) {
  return `<svg viewBox="-7 -7 51 43" aria-hidden="true">${ornateFrame(0, 0, 36, 28, 6.4, tier)}
    <clipPath id="hc-skull-${tier}"><rect width="36" height="28"/></clipPath><g clip-path="url(#hc-skull-${tier})">${PICTURES.skull}</g></svg>`;
}

// For trailer-lab.html (a page to compare drawings side by side): the eating cats and the shading they need.
export const labCats = () => ({ poki: pokiCat(), banh: banhCat(), eat: eatingCat, shading: SHADING });
