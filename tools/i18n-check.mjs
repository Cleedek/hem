// Lists every text of the game and says which ones a language does not have yet.
//   npm run i18n          what is missing, per language
//   npm run i18n -- keys  every English text, as JSON
import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const keys = new Set();
const unq = (s) => JSON.parse(`"${s}"`);

for (const file of ["src/client/game.ts", "src/client/dinner.ts", "src/client/splash.ts", "src/shared/rules.ts", "src/shared/i18n.ts"]) {
  const src = read(file);
  for (const m of src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"\)/g)) keys.add(unq(m[1]));
  // t`...`: every ${...} becomes {0}, {1}...
  for (let i = src.indexOf("t`"); i >= 0; i = src.indexOf("t`", i + 1)) {
    if (/[\w$.]/.test(src[i - 1] ?? "")) continue;
    let key = "", n = 0, j = i + 2;
    for (; j < src.length && src[j] !== "`"; j++) {
      if (src[j] === "$" && src[j + 1] === "{") {
        let depth = 1, tick = false;
        for (j += 2; depth > 0; j++) {
          if (src[j] === "`") tick = !tick;
          if (src[j] === "{") depth++;
          if (src[j] === "}") depth--;
        }
        j--;
        key += `{${n++}}`;
      } else key += src[j];
    }
    keys.add(key);
  }
}
// Names and sentences that live in lists and are translated when shown.
for (const file of ["src/shared/config.ts", "src/shared/achievements.ts", "src/client/dinner.ts", "src/client/game.ts"]) {
  for (const m of read(file).matchAll(/\b(?:name|short|text|title|hint): "((?:[^"\\]|\\.)*)"/g)) keys.add(unq(m[1]));
}
for (const m of read("src/shared/config.ts").matchAll(/text: "((?:[^"\\]|\\.)*)", weight/g)) {
  keys.add(unq(m[1]).replace(/today|tonight/g, (w) => (w === "today" ? "that day" : "that night")));
}
for (const file of ["src/client/game.html", "src/client/splash.html"]) {
  const body = read(file).replace(/<!--[\s\S]*?-->/g, "").split("<body>")[1] ?? "";
  for (const m of body.matchAll(/>([^<>]+)</g)) if (m[1].trim() && /[A-Za-z]{2}/.test(m[1])) keys.add(m[1].trim());
  for (const m of body.matchAll(/aria-label="([^"]+)"/g)) keys.add(m[1]);
}
for (const k of ["Something special", "The box is empty", "#day", "#badge", "#point", "#piece", "#portion", "#night", "#streak", "Water", "Gas", "Rice"]) keys.add(k);
for (const k of ["Hẻm", "{money}", "", "Hummus", "day streak"]) keys.delete(k);

const all = [...keys].sort();
if (process.argv[2] === "keys") {
  console.log(JSON.stringify(all, null, 1));
} else {
  let bad = 0;
  for (const f of readdirSync(new URL("../src/shared/lang", import.meta.url))) {
    const src = read(`src/shared/lang/${f}`);
    const dict = new Function(`return ${src.slice(src.indexOf("= {") + 2, src.lastIndexOf("}") + 1)}`)();
    const missing = all.filter((k) => !(k in dict));
    const extra = Object.keys(dict).filter((k) => !keys.has(k));
    const holes = all.filter((k) => typeof dict[k] === "string" && (k.match(/\{\d\}/g) ?? []).some((p) => !dict[k].includes(p)));
    bad += missing.length + holes.length;
    console.log(`${f.replace(".ts", "")}: ${all.length - missing.length}/${all.length}${missing.length ? `\n  missing: ${missing.map((k) => JSON.stringify(k)).join("\n           ")}` : ""}${holes.length ? `\n  lost a value: ${holes.join(" | ")}` : ""}${extra.length ? `\n  not used any more: ${extra.join(" | ")}` : ""}`);
  }
  process.exitCode = bad ? 1 : 0;
}
