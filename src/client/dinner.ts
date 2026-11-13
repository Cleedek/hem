// The family the kitchen is kept for. Every evening, before the night: a quick look at the pot on the gas,
// then dinner at the table, then the picture closes in a circle.
// Everything is drawn in code as flat shapes in the colours of the game. The motion is in style.css (search "dinner").

import { low, t } from "../shared/i18n";


export interface DinnerOpts {
  day: number; // picks the look of the room, so every evening is a little different
  cooked: boolean; // false = the gas is empty, nothing is on the stove
  water: boolean; // false = the barrel is empty, the glasses stay empty
  special: string | null; // name of today's special, if there is one in the kitchen
  reduced: boolean; // no motion: one still picture
  food?: { dishes: (string | null)[]; bowls: "rice" | "noodles" | null }; // what the kitchen really has tonight: two shared dishes (item names) and the bowls
  feast?: boolean; // the family feast: more dishes and lanterns
  out?: string[]; // names of the food that ran out today (not water, gas or cat food): the family notices
  hungry?: boolean; // the cat food ran out: the cats are not amused
  perfect?: boolean; // a 100-point day: nobody at the table has a reason to be sad
  newSpecial?: boolean; // the special arrived this morning (not a leftover from yesterday)
  hadAgo?: number; // how many days ago they last had this special before (undefined = never)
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

type Who = "dad" | "mum" | "kid";
type Mood = "happy" | "meh" | "laugh" | "surprised" | "tired" | "sad";
// fresh = only on the day it arrived; ages = only when they have not had it for a week or more.
interface Line { who: Who; text: string; mood?: Mood; fresh?: boolean; ages?: boolean }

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
  { who: "kid", text: "No {0} today?", mood: "sad" },
  { who: "mum", text: "We ran out of {0}.", mood: "sad" },
  { who: "dad", text: "Who forgot the {0}?", mood: "meh" },
  { who: "kid", text: "I miss the {0}.", mood: "sad" },
];
// When the cat food ran out.
const HUNGRY: Line[] = [
  { who: "kid", text: "The cats look hungry.", mood: "sad" },
  { who: "mum", text: "Who forgot the cat food?", mood: "meh" },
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
  <clipPath id="d-loaf"><ellipse cx="0" cy="-7" rx="14" ry="7.2"/></clipPath>
  <linearGradient id="d-low" x1="0" x2="0" y1="0" y2="1"><stop offset="0.45" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity="0.14"/></linearGradient>
</defs>`;
const shade = (hex: string) => `color-mix(in srgb, ${hex} 78%, #26262B)`;

function face(cx: number, cy: number, r: number, who: Who, mood: Mood) {
  const e = r * 0.4;
  const meh = mood === "meh";
  const brows = meh
    ? `M${cx - e - 3} ${cy - r * 0.42} l6 2.2 M${cx + e + 3} ${cy - r * 0.42} l-6 2.2`
    : mood === "sad"
      ? `M${cx - e - 3} ${cy - r * 0.3} l6 -2.2 M${cx + e + 3} ${cy - r * 0.3} l-6 -2.2`
      : mood === "surprised"
      ? `M${cx - e - 3} ${cy - r * 0.5} q3 -3 6 0 M${cx + e - 3} ${cy - r * 0.5} q3 -3 6 0`
      : mood === "tired"
        ? `M${cx - e - 3} ${cy - r * 0.32} l6 -0.8 M${cx + e - 3} ${cy - r * 0.4} l6 0.8`
        : `M${cx - e - 3} ${cy - r * 0.3} q3 -2.4 6 0 M${cx + e - 3} ${cy - r * 0.3} q3 -2.4 6 0`;
  const mouth = meh || mood === "sad"
    ? `M${cx - r * 0.24} ${cy + r * 0.62} q${r * 0.24} -${r * 0.22} ${r * 0.48} 0`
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
  const mouthShape =
    mood === "laugh"
      ? `<path d="M${cx - r * 0.3} ${cy + r * 0.46} q${r * 0.3} ${r * 0.5} ${r * 0.6} 0 z" fill="#8A3B3B"/>`
      : mood === "surprised"
        ? `<ellipse cx="${cx}" cy="${cy + r * 0.6}" rx="${r * 0.12}" ry="${r * 0.16}" fill="#8A3B3B"/>`
        : `<path class="${meh || mood === "tired" || mood === "sad" ? "" : "d-mouth"}" d="${mouth}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`;
  const glasses =
    who === "dad"
      ? `<g fill="none" stroke="${INK}" stroke-width="1.4"><circle cx="${cx - e}" cy="${cy}" r="${r * 0.3}"/><circle cx="${cx + e}" cy="${cy}" r="${r * 0.3}"/><path d="M${cx - e + r * 0.3} ${cy} h${2 * e - r * 0.6} M${cx - e - r * 0.3} ${cy} l-${r * 0.3} -1.5 M${cx + e + r * 0.3} ${cy} l${r * 0.3} -1.5"/></g>`
      : "";
  return `<g class="d-face d-${who}">
    ${meh || mood === "tired" || mood === "sad" ? "" : `<circle cx="${cx - r * 0.6}" cy="${cy + r * 0.34}" r="${r * 0.2}" fill="#E58F86" opacity="0.45"/><circle cx="${cx + r * 0.6}" cy="${cy + r * 0.34}" r="${r * 0.2}" fill="#E58F86" opacity="0.45"/>`}
    <path d="${brows}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
    ${eyes}
    ${glasses}
    <path d="M${cx - 0.5} ${cy + r * 0.1} q${r * 0.16} ${r * 0.2} -${r * 0.02} ${r * 0.27}" fill="none" stroke="#B9805C" stroke-width="1.4" stroke-linecap="round"/>
    ${mouthShape}
  </g>`;
}

// Dad is fair, freshly shaved on top, with a short beard and glasses. Mum has dark hair. Their girl is about six.
const SKINS: Record<Who, string> = { dad: "#F3CFB8", mum: "#E3AE86", kid: "#EDC09E" };

// One person sitting behind the table (its top is at y = 210). dir = which side the eating hand is on: 1 right, -1 left.
// What they wear tonight. tee = plain t-shirt; shirt = a collar and buttons; stripes and dots = a print;
// cardigan = open over a light top; pinafore = a dress with straps over a light t-shirt.
type Garment = "tee" | "shirt" | "stripes" | "dots" | "cardigan" | "pinafore";
interface Outfit { color: string; kind: Garment }
const WARDROBE: Record<Who, { colors: string[]; kinds: Garment[] }> = {
  dad: { colors: ["#3E9BE0", "#4FAE7B", "#7C6FA8", "#3A446E", "#C96F53", "#8A9A5B"], kinds: ["tee", "shirt", "stripes", "shirt"] },
  mum: { colors: ["#E8A2A6", "#F2CB3D", "#4FAE7B", "#7FAECB", "#C96F53", "#7C6FA8"], kinds: ["tee", "cardigan", "dots", "tee", "stripes"] },
  kid: { colors: ["#F2CB3D", "#EE6A3F", "#E58FB4", "#4FAE7B", "#7FAECB", "#F3A47E"], kinds: ["tee", "pinafore", "stripes", "dots", "pinafore"] },
};
// A different combination every evening: each of them steps through their own colours and clothes at their own pace,
// so the same look comes back only rarely. Nobody wears the same colour as someone else at the table.
function outfits(day: number): Record<Who, Outfit> {
  const used: string[] = [];
  const pick = (who: Who, a: number, b: number): Outfit => {
    const w = WARDROBE[who];
    let i = (day * a + b) % w.colors.length;
    while (used.includes(w.colors[i])) i = (i + 1) % w.colors.length;
    used.push(w.colors[i]);
    return { color: w.colors[i], kind: w.kinds[(day * (a + 2) + b) % w.kinds.length] };
  };
  return { dad: pick("dad", 5, 0), mum: pick("mum", 1, 3), kid: pick("kid", 7, 2) };
}
const LIGHT_TOP = "#F4EEE4";

function person(who: Who, x: number, outfit: Outfit, dir: 1 | -1, mood: Mood = "happy") {
  const kind = outfit.kind;
  const color = kind === "pinafore" ? LIGHT_TOP : outfit.color; // the sleeves and the shirt under the dress
  const kid = who === "kid";
  const SKIN = SKINS[who];
  const neck = `color-mix(in srgb, ${SKIN} 86%, #8A5A3C)`;
  const r = kid ? 14 : 16.5; // head
  const sh = kid ? 20 : 30; // half the width of the shoulders
  const top = kid ? 172 : 148; // where the shoulders start
  const cy = top - r - (kid ? 5 : 7);
  const hairColor = who === "mum" ? "#2B2326" : "#3A2A26";
  const back =
    who === "mum"
      ? `<path d="M${x - r - 4} ${cy + r + 12} v-${r + 12} a${r + 4} ${r + 4} 0 0 1 ${2 * r + 8} 0 v${r + 12} z" fill="${hairColor}"/>`
      : "";
  const hair =
    who === "mum"
      ? `<path d="M${x - r - 1} ${cy} a${r + 1} ${r + 1} 0 0 1 ${2 * r + 2} 0 q-${r * 0.5} -${r * 0.75} -${r + 1} -${r * 0.45} q-${r * 0.6} ${r * 0.1} -${r + 1} ${r * 0.45} z" fill="${hairColor}"/>`
      : who === "dad"
        ? // a shaved head: only a shadow of hair on top, and a short trimmed beard along the jaw
          `<path d="M${x - r * 0.96} ${cy - r * 0.3} a${r} ${r * 1.06} 0 0 1 ${r * 1.92} 0 q-${r * 0.96} -${r * 0.62} -${r * 1.92} 0 z" fill="#8A7466" opacity="0.4"/>
           <path d="M${x - r} ${cy + 2} a${r} ${r * 1.06} 0 0 0 ${2 * r} 0 q-${r * 0.1} ${r * 0.42} -${r * 0.5} ${r * 0.42} q-${r * 0.5} -${r * 0.16} -${r} 0 q-${r * 0.4} 0 -${r * 0.5} -${r * 0.42} z" fill="#A88A76"/>`
        : // a girl: a fringe, and two small pigtails with pink ties
          `<circle cx="${x - r - 3}" cy="${cy + 5}" r="5.5" fill="${hairColor}"/><circle cx="${x + r + 3}" cy="${cy + 5}" r="5.5" fill="${hairColor}"/>
           <circle cx="${x - r}" cy="${cy + 1}" r="2.4" fill="#E8A2A6"/><circle cx="${x + r}" cy="${cy + 1}" r="2.4" fill="#E8A2A6"/>
           <path d="M${x - r - 0.5} ${cy + 1} a${r + 0.5} ${r + 0.5} 0 0 1 ${2 * r + 1} 0 q-${r} -${r * 0.55} -${2 * r + 1} 0 z" fill="${hairColor}"/>`;
  // Arms: the upper arm hangs from the shoulder to the elbow on the table, the forearm lies towards the bowl.
  const arm = (side: 1 | -1, eat: boolean) => {
    const sx = x + side * (sh - 5);
    const ex = x + side * (sh + 7);
    const hx = x + side * (kid ? 9 : 12);
    const sticks = eat ? `<path d="M${hx} 201 l${-side * 13} -17 M${hx + side * 3} 200 l${-side * 10} -19" stroke="#8A5A33" stroke-width="1.6" stroke-linecap="round"/>` : "";
    return `<path d="M${sx} ${top + 12} L${ex} 205" fill="none" stroke="${shade(color)}" stroke-width="${kid ? 10 : 13}" stroke-linecap="round"/>
      <g class="${eat ? "d-eat" : ""}" style="transform-box:view-box;transform-origin:${ex}px 205px;--turn:${side * 44}deg">
        <path d="M${ex} 205 L${hx} 202" fill="none" stroke="${shade(color)}" stroke-width="${kid ? 10 : 13}" stroke-linecap="round"/>
        ${sticks}
        <circle cx="${hx}" cy="202" r="${kid ? 5 : 6}" fill="${SKIN}"/>
      </g>`;
  };
  const torso = `M${x - sh} 226 V${top + 16} a16 16 0 0 1 16 -16 h${2 * sh - 32} a16 16 0 0 1 16 16 V226 z`;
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
  const chair = kid
    ? ""
    : `<rect x="${x - sh - 7}" y="${top - 12}" width="6" height="96" rx="3" fill="#8A6B48"/><rect x="${x + sh + 1}" y="${top - 12}" width="6" height="96" rx="3" fill="#8A6B48"/><rect x="${x - sh - 7}" y="${top - 12}" width="${2 * sh + 14}" height="9" rx="4.5" fill="#8A6B48"/>`;
  return `${chair}<g class="d-person d-p-${who}">
    ${back}
    <path d="${torso}" fill="${color}"/>
    ${clothes}
    <path d="${torso}" fill="url(#d-side)"/>
    <rect x="${x - 5.5}" y="${cy + r - 4}" width="11" height="${top - cy - r + 9}" rx="5" fill="${neck}"/>
    <path d="M${x - 9} ${top} q9 9 18 0 z" fill="${neck}"/>
    <path d="M${x - 11} ${top + 0.5} q11 12 22 0" fill="none" stroke="${shade(color)}" stroke-width="2.2" stroke-linecap="round" opacity="0.7"/>
    <circle cx="${x - r + 0.5}" cy="${cy + 3}" r="${r * 0.24}" fill="${SKIN}"/><circle cx="${x + r - 0.5}" cy="${cy + 3}" r="${r * 0.24}" fill="${SKIN}"/>
    <ellipse cx="${x}" cy="${cy}" rx="${r}" ry="${r * 1.06}" fill="${SKIN}"/>
    <ellipse cx="${x}" cy="${cy}" rx="${r}" ry="${r * 1.06}" fill="url(#d-side)" opacity="0.6"/>
    ${hair}
    ${
      who === "dad"
        ? `<ellipse cx="${x - r * 0.42}" cy="${cy - r * 0.7}" rx="${r * 0.3}" ry="${r * 0.14}" fill="#FFFFFF" opacity="0.35" transform="rotate(-24 ${x - r * 0.42} ${cy - r * 0.7})" style="transform-box:view-box"/>`
        : `<path d="M${x - r * 0.62} ${cy - r * 0.62} q${r * 0.36} -${r * 0.34} ${r * 0.86} -${r * 0.3}" fill="none" stroke="#FFFFFF" stroke-width="${kid ? 1.6 : 2}" stroke-linecap="round" opacity="0.2"/>`
    }
    ${face(x, cy + 3, r, who, mood)}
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

function room(i: number, boardFree = false) {
  const r = ROOMS[i % ROOMS.length];
  // The sun sets in a different spot each evening, and the moon rises in a different spot each night.
  const sx = 46 + ((i * 23) % 54); // 46 to 99, behind the roofs
  const sr = 10 + ((i * 7) % 6); // a bigger or a smaller sun
  const mx = 50 + ((i * 31) % 54); // 50 to 103
  const my = 56 + ((i * 13) % 18); // 56 to 73
  return `
    <rect width="360" height="300" fill="#E9D8C0"/>
    <circle class="d-glow" cx="180" cy="126" r="128" fill="#F6E9CE"/>
    <rect y="236" width="360" height="64" fill="#D2BB97"/>
    <rect y="231" width="360" height="5" fill="#DDC9A8"/>
    <ellipse cx="180" cy="274" rx="128" ry="7" fill="#C2AA85"/>
    <rect x="30" y="42" width="92" height="80" rx="12" fill="${r.sky}"/>
    <rect x="30" y="92" width="92" height="30" fill="${r.low}"/>
    <rect x="30" y="110" width="92" height="12" rx="6" fill="${r.low}"/>
    ${r.night ? `<circle cx="${mx}" cy="${my}" r="9" fill="#F7F4EE"/><circle cx="${mx + 4}" cy="${my - 3}" r="8" fill="${r.sky}"/><circle cx="${mx > 75 ? 52 : 104}" cy="58" r="1.5" fill="#F7F4EE"/><circle cx="${mx > 75 ? 66 : 92}" cy="${my > 64 ? 54 : 80}" r="1.5" fill="#F7F4EE"/><circle cx="44" cy="96" r="1.2" fill="#F7F4EE"/>` : `<path d="M${sx - sr} 116 a${sr} ${sr} 0 0 1 ${sr * 2} 0 z" fill="#FBE0A8"/><circle cx="${sx > 70 ? 50 : 104}" cy="56" r="1.3" fill="#F7F4EE" opacity="0.8"/>`}
    <path d="M30 122 v-10 h14 v-8 h10 v8 h16 v-14 h12 v14 h18 v-6 h12 v16 z" fill="#262F4D" opacity="0.55"/>
    <rect x="74" y="42" width="4" height="80" fill="#F6EDDD"/>
    <rect x="30" y="80" width="92" height="4" fill="#F6EDDD"/>
    <rect x="22" y="36" width="14" height="88" rx="7" fill="#D9A58C"/><rect x="116" y="36" width="14" height="88" rx="7" fill="#D9A58C"/><rect x="18" y="33" width="116" height="5" rx="2.5" fill="#8A6B48"/>
    <rect x="24" y="120" width="104" height="7" rx="3.5" fill="#CDAF7E"/>
    <rect x="278" y="150" width="64" height="86" rx="8" fill="#CDAF7E"/>
    <rect x="286" y="164" width="48" height="4" rx="2" fill="#B8956A"/><rect x="286" y="196" width="48" height="4" rx="2" fill="#B8956A"/>
    ${boardFree ? "" : fishbowl()}
    <rect x="216" y="50" width="34" height="40" rx="6" fill="#FBF9F5"/><circle cx="233" cy="66" r="7" fill="#E8A2A6"/><rect x="222" y="78" width="22" height="5" rx="2.5" fill="#4FAE7B"/>
    <line x1="180" y1="0" x2="180" y2="46" stroke="${INK}" stroke-width="1.6"/>
    <circle cx="180" cy="73" r="5.5" fill="#FBE9A6"/>
    <path d="M152 70 a28 28 0 0 1 56 0 z" fill="${r.lamp}"/>`; // the bulb first: the shade hides its top, only the part under the rim shows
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

// Eating with the family: crouched on the floor over a bowl, the head bobbing as they eat, tail up.
// With the cat food gone the bowl is empty and they just look at it. Drawn around its feet (0, 0), facing right.
function eatingCat(c: Cat, x: number, y: number, flip: boolean, delay: number, fed: boolean, bowl: string) {
  const k = c.size * CURL; // crouched, the same low body as curled up
  const eyes = fed
    ? `<path d="M-11.6 -6.4 q1.3 1.2 2.6 0 M-6.6 -6.6 q1.3 1.2 2.6 0" fill="none" stroke="${INK}" stroke-width="0.7" stroke-linecap="round"/>`
    : `<ellipse cx="-10.3" cy="-6.6" rx="0.9" ry="1.3" fill="${INK}"/><ellipse cx="-5.3" cy="-6.8" rx="0.9" ry="1.3" fill="${INK}"/><path d="M-12 -9.2 l2.6 0.9 M-3.6 -9.4 l-2.6 0.9" stroke="${INK}" stroke-width="0.6" stroke-linecap="round"/>`;
  const food = fed
    ? `<ellipse cx="16" cy="-4" rx="5.2" ry="1.8" fill="#9C6B43"/>${[[13.2, -4.6], [15.8, -5], [18.4, -4.4], [16.6, -3.6]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="0.8" fill="#7A5034"/>`).join("")}`
    : "";
  return `<g class="d-cat" style="transform-box:view-box" transform="translate(${x} ${y}) scale(${flip ? -k : k} ${k})">
    <ellipse cx="3" cy="0.2" rx="19" ry="2" fill="${INK}" opacity="0.13"/>
    <path class="d-tail" d="M-12 -9 C-17 -12 -17 -20 -13 -23" fill="none" stroke="${c.fur}" stroke-width="3.6" stroke-linecap="round"/>
    <circle cx="-13" cy="-23" r="1.9" fill="${c.tailTip}"/>
    <ellipse cx="0" cy="-7" rx="14" ry="7.2" fill="${c.fur}"/>
    <g clip-path="url(#d-loaf)">${c.sleepBody}<ellipse cx="0" cy="-7" rx="14" ry="7.2" fill="url(#d-low)"/></g>
    <ellipse cx="0" cy="-7" rx="14" ry="7.2" fill="none" stroke="${INK}" stroke-opacity="0.12" stroke-width="0.8"/>
    <g class="${fed ? "d-eat" : ""}" style="animation-delay:${delay}s"><g transform="translate(16 ${fed ? -0.5 : -3})">
      <path d="M-13.6 -9 l-1.6 -6.4 l5.4 3 z M-6.4 -11.6 l0.8 -6.4 l4 4.8 z" fill="${c.fur}"/>
      <path d="M-13.4 -10.4 l-0.8 -3.4 l2.8 1.6 z M-5.8 -12.6 l0.4 -3.4 l2 2.4 z" fill="#EFB0AE"/>
      <circle cx="-8" cy="-6" r="6.6" fill="${c.fur}" stroke="${INK}" stroke-opacity="0.12" stroke-width="0.8"/>
      ${c.sleepHead}
      ${eyes}
      <path d="M-9 -4.4 h1.8 l-0.9 1 z" fill="#E59497"/>
    </g></g>
    ${food}
    <path d="M10 -4.2 h12 l-1.8 4.2 h-8.4 z" fill="${bowl}"/>
    <path d="M10 -4.2 h12" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="0.8"/>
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
function cats(day: number, fed = true, bedX = 314, moods: CatMood[] = CAT_MOODS) {
  const moodOf = (n: number): CatMood => moods[(day * 3 + n * 2 + 1) % moods.length];
  const scene = SCENES[catScene(day)];
  const both = scene.poki[0] === "bed" && scene.banh[0] === "bed";
  const twoBowls = scene.poki[0] === "bowl" && scene.banh[0] === "bowl";
  const bedAt = both ? Math.min(Math.max(bedX, 60), 300) : bedX; // the big bed for two stays inside the picture
  const draw = (c: Cat, [spot, pose]: [Spot, Pose], delay: number, side: -1 | 1) => {
    // Two at the bowls face each other, the bowls side by side in the middle; one alone stands by the table leg.
    // (The pair is nudged off the edge of the picture: Banh Mi on the right is the bigger one.)
    const mid = Math.min(Math.max(bedX > 180 ? bedX - 6 : bedX + 4, 56), 276);
    // When both are there, Poki is a step nearer to us (lower, drawn last, overlapping) and Banh Mi a step further back,
    // so the pair reads in depth instead of standing in one flat line.
    const depth = side > 0 ? -3 : 2;
    if (spot === "bowl") return twoBowls
      ? eatingCat(c, mid + (side > 0 ? 38 : -30), BED_Y - 1 + depth, side > 0, delay, fed, side > 0 ? "#E58FB4" : "#7FAECB")
      : eatingCat(c, bedX - side * 6, BED_Y - 1, side > 0, delay, fed, side > 0 ? "#E58FB4" : "#7FAECB");
    if (spot === "bed") return both ? sleepingCat(c, bedAt + side * (side > 0 ? 20 : 18), BED_Y - 9 + depth, side > 0, delay) : sleepingCat(c, bedAt, BED_Y - 9, false, delay);
    const [x, y] = SPOTS[spot];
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
  const glass = (x: number) =>
    `<rect x="${x}" y="191" width="9" height="19" rx="3" fill="#DCEBF6"/>${o.water ? `<rect class="d-drink" x="${x}" y="197" width="9" height="13" rx="3" fill="#3E9BE0"/>` : ""}`;
  // Steam: two thin, soft wisps that rise, widen and fade, one a little after the other.
  const steam = (x: number) =>
    o.cooked
      ? `<g filter="url(#d-soft)" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"><path class="d-steam" d="M${x - 3} 187 c-3 -3 3 -6 0 -9 c-3 -3 3 -6 0 -9"/><path class="d-steam s2" d="M${x + 4} 187 c3 -3 -3 -6 0 -9 c3 -3 -3 -6 0 -9"/></g>`
      : "";
  // What is said tonight. With a special at home it is usually about that; otherwise everyday talk.
  const pick = <T,>(list: T[]) => list[(o.day * 5 + 2) % list.length];
  // How the day went decides the faces: a well stocked kitchen makes nobody sad, a missing thing or two does.
  const missing = o.out ?? [];
  const bad = !o.cooked || !o.water || missing.length >= 2;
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
  if (o.feast && o.cooked) line = pick(FEAST);
  else if (!o.cooked) line = { who: "dad", text: "Cold dinner tonight.", mood: "tired" };
  else if (!o.water) line = { who: "mum", text: "Not even a glass of water.", mood: "sad" };
  else if (o.hungry) line = pick(HUNGRY);
  else if (missing.length) line = named(pick(MISSING), missing[o.day % missing.length]);
  else if (wished) line = named({ who: wished.who, ...pick(wished.got ? CRAVE_GOT : CRAVE_MISS) }, wished.name);
  else if (o.special && o.day % 3 !== 0) {
    // They remember: "What a surprise" only on the day it arrived, "not in ages" only if it has really been a week.
    const ages = o.hadAgo === undefined || o.hadAgo >= 7;
    const pool = TREAT.filter((l) => (!GROWN_UP.includes(o.special!) || l.who !== "kid") && (!l.fresh || o.newSpecial) && (!l.ages || ages));
    const l = pick(pool);
    const said = t(l.text); // the name keeps its capital letter only at the start of the sentence
    line = { who: l.who, text: said.replace("{0}", said.startsWith("{0}") ? t(o.special) : low(t(o.special))) };
  } else line = pick(good ? TALK.filter((l) => !l.mood) : TALK); // no grumbling on a good day
  const who = line.who;
  const said = t(line.text);
  // The speaker's mood comes with the line; the others follow how the day went, a little different each evening.
  // A feast or a perfect day: all smiles. A good day: smiles and surprises. Something missing: some long faces.
  // Two things missing, no water or a cold dinner: grumpy, sad or tired.
  const n = (w: Who) => (w === "dad" ? 0 : w === "mum" ? 1 : 2);
  const from = (w: Who, list: Mood[]) => list[(o.day * 3 + n(w) * 5 + 1) % list.length];
  const surprise = !!o.special && o.newSpecial; // only something new at the table surprises anyone
  const mood = (w: Who): Mood => {
    if (w === who) return line.mood ?? (o.feast ? "laugh" : "happy"); // the speaker looks like what they say
    if (o.feast) return "laugh";
    if (!o.cooked) return w === "kid" ? "meh" : "tired";
    if (o.perfect && good) return from(w, ["laugh", "happy", "laugh"]);
    if (good) return from(w, surprise ? ["happy", "surprised", "laugh", "surprised"] : ["happy", "happy", "laugh", "happy"]);
    if (bad) return from(w, ["meh", "sad", "tired"]);
    return from(w, ["happy", "sad", "tired", "happy"]);
  };
  const at = who === "dad" ? 88 : who === "mum" ? 272 : 180;
  // A first guess of the bubble; fitBubble() then measures the real text and sets it exactly.
  const w = Math.min(336, said.length * 6.9 + 24);
  const bx = who === "dad" ? 12 : who === "mum" ? 348 - w : 180 - w / 2;
  const tx = who === "dad" ? bx + 12 : who === "mum" ? bx + w - 12 : 180;
  const anchor = who === "dad" ? "start" : who === "mum" ? "end" : "middle";
  // The cat bed stands by the right or the left table leg, on whichever side the speech bubble does not cover.
  const free = (x: number) => bx > x + 54 || bx + w < x - 54; // 54: room for two cats at their bowls
  const bedX = free(314) ? 314 : free(46) ? 46 : who === "dad" ? 314 : 46;
  const catMoods: CatMood[] = o.hungry
    ? ["sad"]
    : o.feast || (o.perfect && good)
      ? ["happy", "crazy", "happy"]
      : good
        ? ["calm", "happy", "crazy"]
        : ["calm", "bored"];
  const wear = outfits(o.day);
  const pets = cats(o.day, !o.hungry, bedX, catMoods);
  // The table shows what the kitchen has: produce on the first plate, the special or eggs, meat or tofu on the second.
  const f = o.food ?? { dishes: ["Greens", "Pork"], bowls: "rice" as const };
  const first = f.dishes[0] ?? null;
  const second = o.special ?? f.dishes[1] ?? null;
  const bowls = f.bowls;
  // A feast: two more dishes at the ends of the table and paper lanterns over it.
  const feastDishes = o.feast
    ? `<g class="d-lanterns"><path d="M0 4 Q90 16 172 6 M188 6 Q270 16 360 4" fill="none" stroke="${INK}" stroke-width="0.8" opacity="0.6"/>${[40, 82, 124, 236, 278, 320]
        .map((x, i) => {
          const y = 9 + Math.sin((x / 360) * Math.PI) * 4;
          return `<g class="d-lantern" style="animation-delay:${-i * 0.4}s;transform-origin:${x}px ${y}px"><ellipse cx="${x}" cy="${y + 8}" rx="6" ry="6.5" fill="${i % 2 ? "#E8B04B" : "#D9473F"}"/><rect x="${x - 3}" y="${y + 1}" width="6" height="2" rx="1" fill="${INK}" opacity="0.5"/><path d="M${x} ${y + 14.5} v4" stroke="#E8B04B" stroke-width="1.2"/></g>`;
        })
        .join("")}</g>`
    : "";
  return `<g class="d-shot d-table">
    ${room(o.day, pets.board)}
    ${pets.back}
    ${person("dad", 88, wear.dad, 1, mood("dad"))}
    ${person("mum", 272, wear.mum, -1, mood("mum"))}
    ${person("kid", 180, wear.kid, 1, mood("kid"))}
    <rect x="44" y="210" width="272" height="15" rx="7.5" fill="#B8956A"/>
    <rect x="52" y="223" width="256" height="6" rx="3" fill="#A5825A"/>
    <rect x="70" y="229" width="11" height="44" rx="5.5" fill="#8A6B48"/><rect x="279" y="229" width="11" height="44" rx="5.5" fill="#8A6B48"/>
    ${feastDishes}
    ${plate(145, first)}${plate(215, second)}
    ${bowl(112, "#7FAECB", bowls)}${bowl(180, "#F3A47E", bowls)}${bowl(248, "#7FAECB", bowls)}
    ${steam(112)}${steam(248)}
    ${glass(58)}${glass(293)}
    ${pets.front}
    <g class="d-say" data-who="${who}">
      <rect x="${bx}" y="250" width="${w}" height="30" rx="15" fill="#FBF9F5"/>
      <path d="M${at - 6} 252 l6 -9 l6 9 z" fill="#FBF9F5"/>
      <text x="${tx}" y="270" text-anchor="${anchor}" font-size="13" font-weight="500" fill="${INK}">${said.replace(/[<>&]/g, "")}</text>
    </g>
  </g>`;
}

// Which evenings the stove shows a wok (the rest, a pot of rice). The kitchen sound follows it.
export const cooksInWok = (day: number) => day % 3 === 1;
function cookShot(day: number) {
  // A close look at the stove: tiles on the wall, tools on a rail, and the pot of rice or a wok on the gas.
  // The pot stands on the prongs of the grate; the blue flames burn in the gap underneath it.
  const tiles = [70, 110, 150].map((y) => `<line x1="0" y1="${y}" x2="360" y2="${y}"/>`).join("") + [40, 100, 160, 220, 280, 340].map((x) => `<line x1="${x}" y1="30" x2="${x}" y2="190"/>`).join("");
  // Gas flames: a blue teardrop with a pale core, each flickering on its own.
  const flame = [138, 150, 162, 174, 186, 198, 210, 222]
    .map((x, i) => `<g class="d-flame f${i % 3}"><path d="M${x} 185 q-4.5 -5 0 -12 q4.5 7 0 12 z" fill="#3E9BE0"/><path d="M${x} 185 q-2 -2.5 0 -6 q2 3.5 0 6 z" fill="#CFE9FF"/></g>`)
    .join("");
  const grate = [120, 152, 204, 236].map((x) => `<rect x="${x}" y="176" width="5" height="10" rx="1.5" fill="#2E2E33"/>`).join("");
  const pan = cooksInWok(day);
  const pot = `<rect x="118" y="110" width="124" height="66" rx="14" fill="#B9B3A8"/><rect x="118" y="148" width="124" height="28" rx="14" fill="#A9A297"/>
    <rect x="124" y="118" width="6" height="40" rx="3" fill="#FFFFFF" opacity="0.25"/>
    <rect x="100" y="124" width="22" height="10" rx="5" fill="#8E887E"/><rect x="238" y="124" width="22" height="10" rx="5" fill="#8E887E"/>
    <g class="d-lid"><rect x="112" y="98" width="136" height="14" rx="7" fill="#8E887E"/><circle cx="180" cy="94" r="7" fill="${INK}"/></g>`;
  // The wok: a dark bowl seen from the side with a wooden handle; what is cooking shows just above the rim
  // and a few pieces jump as it is tossed.
  const wok = `<path d="M108 140 h144 q-8 36 -72 36 q-64 0 -72 -36 z" fill="#3A3A40"/><path d="M108 140 h144" stroke="#55555C" stroke-width="3" stroke-linecap="round"/>
    <path d="M248 141 l58 -8" stroke="#8A6B48" stroke-width="9" stroke-linecap="round"/>
    <path d="M130 140 q8 -7 16 -2 q6 -6 14 -1 q8 -6 16 0 q7 -5 15 -1 q8 -6 16 0 q6 -4 13 3 z" fill="#C98A4B"/>
    <path d="M140 139 q6 -6 12 -3 q-6 6 -12 3 z" fill="#4FAE7B"/><rect x="186" y="134" width="9" height="5" rx="2.5" fill="#E8705A"/><ellipse cx="214" cy="137" rx="5" ry="3" fill="#86C68F"/>
    <path class="d-toss" d="M153 130 q5 -5 10 -3 q-5 5 -10 3 z" fill="#4FAE7B"/>
    <rect class="d-toss t2" x="176" y="122" width="9" height="5" rx="2.5" fill="#E8705A"/>
    <rect class="d-toss t3" x="200" y="126" width="8" height="7" rx="2" fill="#E8A2A6"/>`;
  return `<g class="d-shot d-cook">
    <rect width="360" height="300" fill="#EFE3D0"/>
    <g stroke="#E0D2BB" stroke-width="2">${tiles}</g>
    <rect y="22" width="360" height="8" fill="#8A6B48"/>
    <path d="M52 30 v34 M52 64 a8 9 0 1 0 0.1 0 M84 30 v30 h-6 v22 h12 v-22 h-6 M306 30 v26" fill="none" stroke="#8E887E" stroke-width="3" stroke-linecap="round"/>
    <path d="M296 56 h20 l-3 22 h-14 z" fill="#E8A2A6"/>
    <rect y="206" width="360" height="94" fill="#CDAF7E"/><rect y="206" width="360" height="8" fill="#B8956A"/>
    <rect x="20" y="170" width="40" height="36" rx="8" fill="#FBF9F5"/><rect x="26" y="164" width="28" height="8" rx="4" fill="#EE6A3F"/>
    <rect x="296" y="176" width="26" height="30" rx="6" fill="#4FAE7B"/><rect x="300" y="170" width="18" height="8" rx="3" fill="${INK}"/>
    <rect x="92" y="190" width="176" height="26" rx="8" fill="${INK}"/>
    <circle cx="112" cy="203" r="5" fill="#8E887E"/><circle cx="248" cy="203" r="5" fill="#8E887E"/>
    <ellipse cx="180" cy="183" rx="54" ry="4" fill="#3E9BE0" opacity="0.25"/>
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
  const x = who === "dad" ? gap : who === "mum" ? 360 - gap - w : 180 - w / 2;
  const y = 266 - h / 2 - gap; // the bubble is centred on its line
  box.setAttribute("x", String(x));
  box.setAttribute("y", String(y));
  box.setAttribute("width", String(w));
  box.setAttribute("height", String(h + gap * 2));
  box.setAttribute("rx", String((h + gap * 2) / 2));
  text.setAttribute("x", String(who === "dad" ? x + gap : who === "mum" ? x + w - gap : 180));
  text.setAttribute("y", "266");
  text.setAttribute("dominant-baseline", "central");
  say.querySelector("path")?.setAttribute("transform", `translate(0 ${y - 250})`);
}

export function playDinner(host: HTMLElement, o: DinnerOpts): Promise<void> {
  const cook = o.cooked && !o.reduced;
  host.innerHTML = `<svg class="d-svg" viewBox="0 0 360 300" aria-hidden="true">${SHADING}${dinnerShot(o)}${cook ? cookShot(o.day) : ""}</svg>`;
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
