// Languages. Every text in the game is written in English in the code and looked up here by that English text.
// A missing translation simply shows the English, so nothing ever breaks.
//
//   t("Order for tomorrow")              a plain text
//   t`Sold for ${price}`                 a text with values: the dictionaries call them {0}, {1}...
//   plural(3, "day")                     "3 days", "3 dny", "3 ngày"...
//
// The dictionaries are in src/shared/lang, one file per language. `npm run i18n` lists what is missing.

import cs from "./lang/cs";
import de from "./lang/de";
import es from "./lang/es";
import fr from "./lang/fr";
import it from "./lang/it";
import nl from "./lang/nl";
import pt from "./lang/pt";
import ro from "./lang/ro";
import vi from "./lang/vi";

export type Lang = "en" | "cs" | "vi" | "es" | "de" | "fr" | "pt" | "it" | "ro" | "nl";
export type Dict = Record<string, string | string[]>;

// Shown in the language menu, each in its own language.
export const LANGS: { id: Lang; name: string }[] = [
  { id: "en", name: "English" },
  { id: "cs", name: "Čeština" },
  { id: "vi", name: "Tiếng Việt" },
  { id: "es", name: "Español" },
  { id: "de", name: "Deutsch" },
  { id: "fr", name: "Français" },
  { id: "pt", name: "Português" },
  { id: "it", name: "Italiano" },
  { id: "ro", name: "Română" },
  { id: "nl", name: "Nederlands" },
];

// English is the key itself; only a name that is shown differently from its key in the code is listed here.
const DICTS: Record<Lang, Dict> = { en: { Greens: "Veggie mix" }, cs, vi, es, de, fr, pt, it, ro, nl };

// Words that change with a number. English: one, many. The other languages list theirs under "#word".
const EN_FORMS: Record<string, string[]> = { day: ["day", "days"], badge: ["badge", "badges"], point: ["point", "points"], piece: ["piece", "pieces"], portion: ["portion", "portions"], night: ["night", "nights"], streak: ["day streak", "day streak"] };

// Which form of a word goes with a number.
const RULES: Record<Lang, (n: number) => number> = {
  en: (n) => (n === 1 ? 0 : 1),
  de: (n) => (n === 1 ? 0 : 1),
  es: (n) => (n === 1 ? 0 : 1),
  it: (n) => (n === 1 ? 0 : 1),
  pt: (n) => (n === 1 ? 0 : 1),
  fr: (n) => (n <= 1 ? 0 : 1),
  cs: (n) => (n === 1 ? 0 : n >= 2 && n <= 4 ? 1 : 2),
  vi: () => 0,
  nl: (n) => (n === 1 ? 0 : 1),
  ro: (n) => (n === 1 ? 0 : n === 0 || (n % 100 >= 1 && n % 100 <= 19) ? 1 : 2),
};

let lang: Lang = "en";

export function setLang(l: string | null | undefined) {
  lang = LANGS.some((x) => x.id === l) ? (l as Lang) : "en";
}
export const getLang = () => lang;

// The language of the device, if the game speaks it.
export function deviceLang(): Lang {
  const wanted = typeof navigator === "undefined" ? [] : [...(navigator.languages ?? []), navigator.language];
  for (const w of wanted) {
    const short = (w ?? "").slice(0, 2).toLowerCase();
    if (LANGS.some((x) => x.id === short)) return short as Lang;
  }
  return "en";
}

export function t(text: TemplateStringsArray | string, ...values: unknown[]): string {
  const key = typeof text === "string" ? text : text.reduce((all, part, i) => `${all}{${i - 1}}${part}`);
  const found = DICTS[lang][key];
  const out = typeof found === "string" ? found : key;
  return values.length ? out.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)] ?? "")) : out;
}

// Only the word in the right form, without the number.
export function form(n: number, word: string): string {
  const forms = lang === "en" ? EN_FORMS[word] : DICTS[lang][`#${word}`];
  if (!Array.isArray(forms)) return (EN_FORMS[word] ?? [word, word])[n === 1 ? 0 : 1];
  return forms[Math.min(forms.length - 1, RULES[lang](n))];
}
export const plural = (n: number, word: string) => `${n} ${form(n, word)}`;

// A name inside a sentence: "rice", not "Rice". German keeps its capital letters.
export const low = (s: string) => (lang === "de" ? s : s.charAt(0).toLowerCase() + s.slice(1));

// A list in a sentence: "rice, eggs and coffee".
export function listOf(items: string[]): string {
  if (items.length < 2) return items[0] ?? "";
  return t`${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
