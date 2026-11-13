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
}

const INK = "#26262B";

// Seven evenings, all at dusk or after dark. sky = top of the window, low = the glow near the horizon,
// lamp = colour of the shade, thing = what stands on the sideboard.
const ROOMS = [
  { sky: "#6B6299", low: "#F3A47E", lamp: "#EE6A3F", thing: "plant", night: false },
  { sky: "#4A5687", low: "#E8A2A6", lamp: "#F2CB3D", thing: "tv", night: false },
  { sky: "#262F4D", low: "#2F3A5C", lamp: "#4FAE7B", thing: "lava", night: true },
  { sky: "#57548A", low: "#EE6A3F", lamp: "#3E9BE0", thing: "radio", night: false },
  { sky: "#3A446E", low: "#7C6FA8", lamp: "#EE6A3F", thing: "fish", night: true },
  { sky: "#262F4D", low: "#3A446E", lamp: "#E8A2A6", thing: "tv", night: true },
  { sky: "#4A5687", low: "#F3A47E", lamp: "#F2CB3D", thing: "lava", night: false },
] as const;

type Who = "dad" | "mum" | "kid";
type Mood = "happy" | "meh";
interface Line { who: Who; text: string; mood?: Mood }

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
];

// When today's special is at home. {0} is its name. A drink for grown-ups is never the child's line.
const TREAT: Line[] = [
  { who: "kid", text: "{0} today! Wow." },
  { who: "dad", text: "{0}! What is the occasion?" },
  { who: "mum", text: "I found {0} at the market." },
  { who: "kid", text: "We have not had {0} in ages!" },
  { who: "dad", text: "Is that {0}? Amazing." },
  { who: "kid", text: "{0} is my favourite!" },
  { who: "mum", text: "Leave some {0} for me." },
  { who: "dad", text: "{0}. Today is a good day." },
  { who: "kid", text: "Can we have {0} every day?" },
  { who: "mum", text: "{0}, just this once." },
  { who: "dad", text: "Nothing beats {0}." },
  { who: "kid", text: "Yes! {0}!" },
];
const GROWN_UP = ["Cold beer"];

const shade = (hex: string) => `color-mix(in srgb, ${hex} 78%, #26262B)`;

function face(cx: number, cy: number, r: number, who: Who, mood: Mood) {
  const e = r * 0.4;
  const meh = mood === "meh";
  const brows = meh
    ? `M${cx - e - 3} ${cy - r * 0.42} l6 2.2 M${cx + e + 3} ${cy - r * 0.42} l-6 2.2`
    : `M${cx - e - 3} ${cy - r * 0.3} q3 -2.4 6 0 M${cx + e - 3} ${cy - r * 0.3} q3 -2.4 6 0`;
  const mouth = meh
    ? `M${cx - r * 0.24} ${cy + r * 0.62} q${r * 0.24} -${r * 0.22} ${r * 0.48} 0`
    : `M${cx - r * 0.28} ${cy + r * 0.52} q${r * 0.28} ${r * 0.3} ${r * 0.56} 0`;
  const glasses =
    who === "dad"
      ? `<g fill="none" stroke="${INK}" stroke-width="1.4"><circle cx="${cx - e}" cy="${cy}" r="${r * 0.3}"/><circle cx="${cx + e}" cy="${cy}" r="${r * 0.3}"/><path d="M${cx - e + r * 0.3} ${cy} h${2 * e - r * 0.6} M${cx - e - r * 0.3} ${cy} l-${r * 0.3} -1.5 M${cx + e + r * 0.3} ${cy} l${r * 0.3} -1.5"/></g>`
      : "";
  return `<g class="d-face d-${who}">
    ${meh ? "" : `<circle cx="${cx - r * 0.6}" cy="${cy + r * 0.34}" r="${r * 0.2}" fill="#E58F86" opacity="0.45"/><circle cx="${cx + r * 0.6}" cy="${cy + r * 0.34}" r="${r * 0.2}" fill="#E58F86" opacity="0.45"/>`}
    <path d="${brows}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
    <circle class="d-eye" cx="${cx - e}" cy="${cy}" r="${r * 0.125}" fill="${INK}"/>
    <circle class="d-eye" cx="${cx + e}" cy="${cy}" r="${r * 0.125}" fill="${INK}"/>
    ${glasses}
    <path d="M${cx - 0.5} ${cy + r * 0.1} q${r * 0.16} ${r * 0.2} -${r * 0.02} ${r * 0.27}" fill="none" stroke="#B9805C" stroke-width="1.4" stroke-linecap="round"/>
    <path class="${meh ? "" : "d-mouth"}" d="${mouth}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
  </g>`;
}

// Dad is fair, freshly shaved on top, with a short beard and glasses. Mum has dark hair. Their girl is about six.
const SKINS: Record<Who, string> = { dad: "#F3CFB8", mum: "#E3AE86", kid: "#EDC09E" };

// One person sitting behind the table (its top is at y = 210). dir = which side the eating hand is on: 1 right, -1 left.
function person(who: Who, x: number, color: string, dir: 1 | -1, mood: Mood = "happy") {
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
  const chair = kid
    ? ""
    : `<rect x="${x - sh - 7}" y="${top - 12}" width="6" height="96" rx="3" fill="#8A6B48"/><rect x="${x + sh + 1}" y="${top - 12}" width="6" height="96" rx="3" fill="#8A6B48"/><rect x="${x - sh - 7}" y="${top - 12}" width="${2 * sh + 14}" height="9" rx="4.5" fill="#8A6B48"/>`;
  return `${chair}<g class="d-person d-p-${who}">
    ${back}
    <path d="M${x - sh} 226 V${top + 16} a16 16 0 0 1 16 -16 h${2 * sh - 32} a16 16 0 0 1 16 16 V226 z" fill="${color}"/>
    <rect x="${x - 5.5}" y="${cy + r - 4}" width="11" height="${top - cy - r + 9}" rx="5" fill="${neck}"/>
    <path d="M${x - 9} ${top} q9 9 18 0 z" fill="${neck}"/>
    <circle cx="${x - r + 0.5}" cy="${cy + 3}" r="${r * 0.24}" fill="${SKIN}"/><circle cx="${x + r - 0.5}" cy="${cy + 3}" r="${r * 0.24}" fill="${SKIN}"/>
    <ellipse cx="${x}" cy="${cy}" rx="${r}" ry="${r * 1.06}" fill="${SKIN}"/>
    ${hair}
    ${face(x, cy + 3, r, who, mood)}
    ${arm(-dir as 1 | -1, false)}
    ${arm(dir, true)}
  </g>`;
}

function thing(kind: string) {
  // Stands on the sideboard on the right (its top is at y = 150).
  if (kind === "plant")
    return `<rect x="300" y="132" width="20" height="18" rx="5" fill="#B8703A"/><path d="M310 132 q-16 -14 -10 -32 q12 8 10 32 q-2 -24 12 -30 q6 18 -12 30" fill="#4FAE7B"/>`;
  if (kind === "tv")
    return `<rect x="286" y="112" width="48" height="36" rx="7" fill="${INK}"/><rect x="291" y="117" width="38" height="26" rx="4" fill="#7FAECB"/><circle class="d-toon" cx="300" cy="134" r="5" fill="#F2CB3D"/><rect x="291" y="139" width="38" height="4" fill="#4FAE7B"/>`;
  if (kind === "lava")
    return `<path d="M300 150 l5 -44 h10 l5 44 z" fill="#7C6FA8"/><circle class="d-blob" cx="310" cy="138" r="5" fill="#F3A47E"/><circle class="d-blob b2" cx="309" cy="122" r="3.5" fill="#F3A47E"/><rect x="298" y="146" width="24" height="5" rx="2" fill="${INK}"/><path d="M304 107 l2 -9 h8 l2 9 z" fill="${INK}"/>`;
  if (kind === "radio")
    return `<rect x="288" y="124" width="44" height="26" rx="6" fill="#EE6A3F"/><circle cx="301" cy="137" r="7" fill="#F7F4EE"/><rect x="314" y="131" width="12" height="3" rx="1.5" fill="#F7F4EE"/><rect x="314" y="138" width="12" height="3" rx="1.5" fill="#F7F4EE"/><line x1="324" y1="124" x2="334" y2="108" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`;
  return `<circle cx="310" cy="130" r="20" fill="#DCEBF6"/><path d="M291 133 a20 20 0 0 0 38 0 z" fill="#7FAECB"/><path class="d-fish" d="M303 138 l8 -4 l-8 -4 z M311 134 a5 4 0 1 0 0.1 0" fill="#EE6A3F"/>`;
}

function room(i: number) {
  const r = ROOMS[i % ROOMS.length];
  return `
    <rect width="360" height="300" fill="#E9D8C0"/>
    <circle class="d-glow" cx="180" cy="126" r="128" fill="#F6E9CE"/>
    <rect y="236" width="360" height="64" fill="#D2BB97"/>
    <rect y="231" width="360" height="5" fill="#DDC9A8"/>
    <ellipse cx="180" cy="274" rx="128" ry="7" fill="#C2AA85"/>
    <rect x="30" y="42" width="92" height="80" rx="12" fill="${r.sky}"/>
    <rect x="30" y="92" width="92" height="30" fill="${r.low}"/>
    <rect x="30" y="110" width="92" height="12" rx="6" fill="${r.low}"/>
    ${r.night ? `<circle cx="96" cy="64" r="9" fill="#F7F4EE"/><circle cx="100" cy="61" r="8" fill="${r.sky}"/><circle cx="52" cy="58" r="1.5" fill="#F7F4EE"/><circle cx="70" cy="80" r="1.5" fill="#F7F4EE"/><circle cx="44" cy="96" r="1.2" fill="#F7F4EE"/>` : `<path d="M82 116 a14 14 0 0 1 28 0 z" fill="#FBE0A8"/><circle cx="50" cy="56" r="1.3" fill="#F7F4EE" opacity="0.8"/>`}
    <path d="M30 122 v-10 h14 v-8 h10 v8 h16 v-14 h12 v14 h18 v-6 h12 v16 z" fill="#262F4D" opacity="0.55"/>
    <rect x="74" y="42" width="4" height="80" fill="#F6EDDD"/>
    <rect x="30" y="80" width="92" height="4" fill="#F6EDDD"/>
    <rect x="22" y="36" width="14" height="88" rx="7" fill="#D9A58C"/><rect x="116" y="36" width="14" height="88" rx="7" fill="#D9A58C"/><rect x="18" y="33" width="116" height="5" rx="2.5" fill="#8A6B48"/>
    <rect x="24" y="120" width="104" height="7" rx="3.5" fill="#CDAF7E"/>
    <rect x="278" y="150" width="64" height="86" rx="8" fill="#CDAF7E"/>
    <rect x="286" y="164" width="48" height="4" rx="2" fill="#B8956A"/><rect x="286" y="196" width="48" height="4" rx="2" fill="#B8956A"/>
    ${thing(r.thing)}
    <rect x="216" y="50" width="34" height="40" rx="6" fill="#FBF9F5"/><circle cx="233" cy="66" r="7" fill="#E8A2A6"/><rect x="222" y="78" width="22" height="5" rx="2.5" fill="#4FAE7B"/>
    <line x1="180" y1="0" x2="180" y2="46" stroke="${INK}" stroke-width="1.6"/>
    <path d="M152 70 a28 28 0 0 1 56 0 z" fill="${r.lamp}"/>
    <circle cx="180" cy="73" r="5.5" fill="#FBE9A6"/>`;
}

// A rice bowl seen from the side, with a mound of rice in it.
function bowl(x: number, color: string) {
  return `<path d="M${x - 11} 197 a11 7 0 0 1 22 0 z" fill="#FFFFFF"/><path d="M${x - 14} 197 h28 a14 13 0 0 1 -28 0 z" fill="${color}"/><rect x="${x - 6}" y="208" width="12" height="3" rx="1.5" fill="${shade(color)}"/>`;
}
// A low plate that everyone shares.
function plate(x: number, food: string) {
  return `<path d="M${x - 13} 205 a13 9 0 0 1 26 0 z" fill="${food}"/><rect x="${x - 18}" y="204" width="36" height="6" rx="3" fill="#FBF9F5"/>`;
}

function dinnerShot(o: DinnerOpts) {
  const glass = (x: number) =>
    `<rect x="${x}" y="191" width="9" height="19" rx="3" fill="#DCEBF6"/>${o.water ? `<rect class="d-drink" x="${x}" y="197" width="9" height="13" rx="3" fill="#3E9BE0"/>` : ""}`;
  const steam = (x: number) => (o.cooked ? `<path class="d-steam" d="M${x - 4} 186 q-4 -7 0 -13 M${x + 5} 186 q4 -7 0 -13" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>` : "");
  // What is said tonight. With a special at home it is usually about that; otherwise everyday talk.
  const pick = <T,>(list: T[]) => list[(o.day * 5 + 2) % list.length];
  let line: Line;
  if (!o.cooked) line = { who: "dad", text: "Cold dinner tonight." };
  else if (o.special && o.day % 3 !== 0) {
    const pool = GROWN_UP.includes(o.special) ? TREAT.filter((l) => l.who !== "kid") : TREAT;
    const l = pick(pool);
    const said = t(l.text); // the name keeps its capital letter only at the start of the sentence
    line = { who: l.who, text: said.replace("{0}", said.startsWith("{0}") ? t(o.special) : low(t(o.special))) };
  } else line = pick(TALK);
  const who = line.who;
  const said = t(line.text);
  const mood = (w: Who): Mood => (w === who && line.mood ? line.mood : "happy");
  const at = who === "dad" ? 88 : who === "mum" ? 272 : 180;
  // Dad's bubble starts at the left edge, mum's ends at the right one, the child's sits in the middle.
  const w = Math.min(336, said.length * 6.9 + 24);
  const bx = who === "dad" ? 14 : who === "mum" ? 346 - w : 180 - w / 2;
  const tx = who === "dad" ? bx + 12 : who === "mum" ? bx + w - 12 : 180;
  const anchor = who === "dad" ? "start" : who === "mum" ? "end" : "middle";
  return `<g class="d-shot d-table">
    ${room(o.day)}
    ${person("dad", 88, "#3E9BE0", 1, mood("dad"))}
    ${person("mum", 272, "#E8A2A6", -1, mood("mum"))}
    ${person("kid", 180, "#F2CB3D", 1, mood("kid"))}
    <rect x="44" y="210" width="272" height="15" rx="7.5" fill="#B8956A"/>
    <rect x="52" y="223" width="256" height="6" rx="3" fill="#A5825A"/>
    <rect x="70" y="229" width="11" height="44" rx="5.5" fill="#8A6B48"/><rect x="279" y="229" width="11" height="44" rx="5.5" fill="#8A6B48"/>
    ${plate(145, "#4FAE7B")}${plate(215, o.special ? "#F2CB3D" : "#E8A2A6")}
    ${bowl(112, "#7FAECB")}${bowl(180, "#F3A47E")}${bowl(248, "#7FAECB")}
    ${steam(112)}${steam(248)}
    ${glass(58)}${glass(293)}
    <g class="d-say">
      <rect x="${bx}" y="250" width="${w}" height="30" rx="15" fill="#FBF9F5"/>
      <path d="M${at - 6} 252 l6 -9 l6 9 z" fill="#FBF9F5"/>
      <text x="${tx}" y="270" text-anchor="${anchor}" font-size="13" font-weight="500" fill="${INK}">${said.replace(/[<>&]/g, "")}</text>
    </g>
  </g>`;
}

function cookShot(day: number) {
  // A close look at the stove: tiles on the wall, tools on a rail, and the pot of rice or a pan on the blue flame.
  const tiles = [70, 110, 150].map((y) => `<line x1="0" y1="${y}" x2="360" y2="${y}"/>`).join("") + [40, 100, 160, 220, 280, 340].map((x) => `<line x1="${x}" y1="30" x2="${x}" y2="190"/>`).join("");
  const flame = [146, 160, 174, 188, 202].map((x) => `<path d="M${x} 190 q6 -15 12 0 z"/>`).join("");
  const pan = day % 3 === 1;
  const pot = `<rect x="118" y="112" width="124" height="66" rx="14" fill="#B9B3A8"/><rect x="118" y="150" width="124" height="28" rx="14" fill="#A9A297"/>
    <rect x="100" y="126" width="22" height="10" rx="5" fill="#8E887E"/><rect x="238" y="126" width="22" height="10" rx="5" fill="#8E887E"/>
    <g class="d-lid"><rect x="112" y="100" width="136" height="14" rx="7" fill="#8E887E"/><circle cx="180" cy="96" r="7" fill="${INK}"/></g>`;
  const wok = `<path d="M110 146 h140 q-8 34 -70 34 q-62 0 -70 -34 z" fill="#3A3A40"/><rect x="246" y="143" width="62" height="10" rx="5" fill="#8A6B48"/>
    <path d="M122 146 h116 q-6 12 -58 12 q-52 0 -58 -12 z" fill="#4FAE7B"/>
    <circle class="d-toss" cx="150" cy="140" r="5" fill="#EE6A3F"/><circle class="d-toss t2" cx="180" cy="136" r="5" fill="#F2CB3D"/><circle class="d-toss t3" cx="208" cy="140" r="5" fill="#E8A2A6"/>`;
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
    <rect x="130" y="186" width="100" height="5" rx="2.5" fill="#55555C"/>
    <g class="d-flame" fill="#3E9BE0">${flame}</g>
    ${pan ? wok : pot}
    <path class="d-steam s1" d="M150 84 q-8 -12 0 -24 q8 -12 0 -24" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
    <path class="d-steam s2" d="M180 78 q-8 -12 0 -24 q8 -12 0 -24" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
    <path class="d-steam s3" d="M210 84 q-8 -12 0 -24 q8 -12 0 -24" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
  </g>`;
}

// Plays the evening inside `host` and resolves when the circle has closed. A tap skips to the end.
export function playDinner(host: HTMLElement, o: DinnerOpts): Promise<void> {
  const cook = o.cooked && !o.reduced;
  host.innerHTML = `<svg class="d-svg" viewBox="0 0 360 300" aria-hidden="true">${dinnerShot(o)}${cook ? cookShot(o.day) : ""}</svg>`;
  host.classList.remove("closing", "still");
  host.style.setProperty("--d-wait", `${o.cooked && !o.reduced ? 1300 : 0}ms`);
  host.classList.toggle("still", o.reduced);
  host.classList.add("is-active");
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
