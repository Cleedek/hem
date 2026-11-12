// The small start screen shown inside the Reddit feed. Tapping the button opens the game full size.

import "@fontsource/be-vietnam-pro/300.css";
import "@fontsource/be-vietnam-pro/500.css";
import "./style.css";

import { requestExpandedMode } from "@devvit/web/client";

import { CONFIG } from "../shared/config";
import { calOf, eventFor, specialFor } from "../shared/rules";

try {
  if (localStorage.getItem("hem-theme") === "dark") document.documentElement.dataset.theme = "dark";
} catch {
  /* ignore */
}

// What today brings, the same for every player: the event and the special at the market.
const cal = calOf(Date.now());
const ev = CONFIG.events[eventFor(cal)];
const sp = specialFor(cal);
const today = document.querySelector("#today");
if (today) today.innerHTML = `<span><b>Day #${cal}</b></span><span><i style="--d:${ev.color}"></i>${ev.name}</span><span><i style="--d:${sp.color}"></i>${sp.name} at the market</span>`;

document.querySelector("#start")?.addEventListener("click", (e) => {
  try {
    requestExpandedMode(e as MouseEvent, "game");
  } catch {
    window.location.href = "game.html"; // plain browser, outside Reddit
  }
});
