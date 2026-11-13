// A robot plays the game for a few weeks and reports how tight money and space are.
// Use it after changing numbers in src/shared/config.ts:   npm run sim
// The robot is simple on purpose: it orders what is about to run out and puts things on the first free spot.
// A person packs better than that, so "did not fit" is the upper bound, not a prediction.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rolldown } from "rolldown";

const out = join(mkdtempSync(join(tmpdir(), "hem-sim-")), "rules.mjs");
const bundle = await rolldown({ input: "src/shared/rules.ts" });
await bundle.write({ file: out, format: "esm" });
const G = await import(out);

const DAYS = 28;
const filled = (s, grid) => s.items.filter((i) => i.where === grid).reduce((n, i) => n + i.cells.length, 0);

function unpack(s) {
  let didNotFit = 0;
  for (const item of s.items.filter((i) => i.where === "box").sort((a, b) => b.cells.length - a.cells.length)) {
    let placed = false;
    for (let y = 0; y < 8 && !placed; y++)
      for (let x = 0; x < 8 && !placed; x++)
        if (G.canPlace(s, item, item.home, x, y)) {
          Object.assign(item, { where: item.home, x, y });
          placed = true;
        }
    if (!placed) didNotFit++;
  }
  return didNotFit;
}

function play(startDay, solo = false) {
  const s = G.newGame(startDay);
  s.solo = solo; // the solo kitchen gets night surprises, more often the longer it runs
  const surprises = {};
  const r = { rows: 0, score: 0, perfect: 0, ranOut: 0, didNotFit: 0, fridge: 0, fridgeMax: 0, shelf: 0, shelfMax: 0 };
  for (let d = 0; d < DAYS; d++) {
    r.didNotFit += unpack(s);
    const f = filled(s, "fridge");
    const h = filled(s, "shelf");
    r.fridge += f;
    r.shelf += h;
    r.fridgeMax = Math.max(r.fridgeMax, f);
    r.shelfMax = Math.max(r.shelfMax, h);
    // The robot grows the kitchen when something did not fit and it can spare the money.
    for (const grid of ["shelf", "fridge"]) {
      const stuck = s.items.some((i) => i.where === "box" && i.home === grid);
      if (stuck && G.canExpand(s, grid) === "yes" && s.money - G.expandPrice(s, grid) >= 60_000) {
        G.expand(s, grid);
        r.rows++;
        unpack(s); // try again with the new row
      }
    }
    const add = (id) => G.canAdd(s, id) && (s.order[id]++, true);
    for (const id of G.SUPPLIES) {
      // Produce: the robot buys the kinds cheapest per portion (square), a different one each time, until two days are covered.
      if (id === "veg") {
        const kinds = [...G.PRODUCE].sort((a, b) => a.price / a.cells.length - b.price / b.cells.length);
        for (let k = 0; G.daysLeft(s, id, true) < 2 && k < 12; k++) {
          const p = kinds[(d + k) % kinds.length];
          if (G.canAddProduce(s, p.name)) G.addProduce(s, p.name);
        }
      }
      // Drinks and snacks: only when someone craves them tomorrow and there are none at home.
      else if (["beer", "wine", "chips", "crackers"].includes(id)) {
        if (G.PEOPLE.some((m) => G.cravingFor(s.cal + 1, m) === id) && G.daysLeft(s, id) <= 1) add(id);
      }
      else if (G.daysLeft(s, id) <= (id === "gas" || id === "special" ? 1 : 2)) add(id);
    }
    for (const k of G.ALLEY_KINDS)
      if (G.canGive(s, k)) {
        G.give(s, k);
        break;
      }
    const total = G.score(s).total;
    r.score += total;
    if (total === 100) r.perfect++;
    const report = G.nextDay(s);
    if (report.out.length) r.ranOut++;
    if (report.surprise) surprises[report.surprise.id] = (surprises[report.surprise.id] ?? 0) + 1;
  }
  return {
    "start day": startDay,
    game: solo ? "solo" : "daily",
    "average score": Math.round(r.score / DAYS),
    "perfect days": r.perfect,
    "days something ran out": r.ranOut,
    "things that did not fit": r.didNotFit,
    "fridge squares used (avg / max)": `${(r.fridge / DAYS).toFixed(1)} / ${r.fridgeMax}`,
    "shelf squares used (avg / max)": `${(r.shelf / DAYS).toFixed(1)} / ${r.shelfMax}`,
    "money at the end": s.money,
    "rows bought": r.rows,
    "night surprises": Object.entries(surprises).map(([k, n]) => `${k} ${n}`).join(", ") || "none",
  };
}

console.log(`${DAYS} days, three different starting days of the calendar:`);
console.table([...[1, 8, 15].map((d) => play(d)), ...[1, 8, 15].map((d) => play(d, true))]);
