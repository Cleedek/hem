// The small line icons in the corner of every item.
// They come from two open icon sets that share one look (24 px grid, round line ends):
// Tabler Icons (MIT licence) and, for mango and peanuts, Lucide (ISC licence).
// The files are copied into the game when it is built, nothing is downloaded while playing.
// To change an icon: pick another file name from node_modules/@tabler/icons/icons/outline and swap it here.

import avocado from "@tabler/icons/outline/avocado.svg?raw";
import cheese from "@tabler/icons/outline/cheese.svg?raw";
import bread from "@tabler/icons/outline/bread.svg?raw";
import ham from "@tabler/icons/outline/sausage.svg?raw";
import donut from "@tabler/icons/outline/lifebuoy.svg?raw";
import cake from "@tabler/icons/outline/cake.svg?raw";
import vinyl from "@tabler/icons/outline/vinyl.svg?raw";
import banana from "@tabler/icons/outline/banana.svg?raw";
import beer from "@tabler/icons/outline/beer.svg?raw";
import rainSvg from "@tabler/icons/outline/cloud-rain.svg?raw";
import boltSvg from "@tabler/icons/outline/bolt.svg?raw";
import guestsSvg from "@tabler/icons/outline/users.svg?raw";
import tagSvg from "@tabler/icons/outline/tag.svg?raw";
import antsSvg from "@tabler/icons/outline/bug.svg?raw";
import leakSvg from "@tabler/icons/outline/droplet-off.svg?raw";
import giftSvg from "@tabler/icons/outline/gift.svg?raw";
import cashSvg from "@tabler/icons/outline/cash.svg?raw";
import trashSvg from "@tabler/icons/outline/trash.svg?raw";
import alertSvg from "@tabler/icons/outline/alert-triangle.svg?raw";
import shipSvg from "@tabler/icons/outline/ship.svg?raw";
import dinnerSvg from "@tabler/icons/outline/tools-kitchen-2.svg?raw";
import truckSvg from "@tabler/icons/outline/truck-delivery.svg?raw";
import musicSvg from "@tabler/icons/outline/music.svg?raw";
import musicOffSvg from "@tabler/icons/outline/music-off.svg?raw";
import mopedSvg from "@tabler/icons/outline/moped.svg?raw";
import calmSvg from "@tabler/icons/outline/home.svg?raw";
import bottle from "@tabler/icons/outline/bottle.svg?raw";
import rice from "@tabler/icons/outline/bowl-chopsticks.svg?raw";
import carrot from "@tabler/icons/outline/carrot.svg?raw";
import basket from "@tabler/icons/outline/basket.svg?raw";
import grab from "@tabler/icons/outline/hand-grab.svg?raw";
import handshake from "@tabler/icons/outline/heart-handshake.svg?raw";
import next from "@tabler/icons/outline/player-track-next.svg?raw";
import volume from "@tabler/icons/outline/volume.svg?raw";
import volumeOff from "@tabler/icons/outline/volume-3.svg?raw";
import info from "@tabler/icons/outline/info-circle.svg?raw";
import trophy from "@tabler/icons/outline/trophy.svg?raw";
import medal from "@tabler/icons/outline/medal.svg?raw";
import sun from "@tabler/icons/outline/sun.svg?raw";
import moon from "@tabler/icons/outline/moon.svg?raw";
import coin from "@tabler/icons/outline/coins.svg?raw";
import coffee from "@tabler/icons/outline/coffee.svg?raw";
import cube from "@tabler/icons/outline/cube.svg?raw";
import droplet from "@tabler/icons/outline/droplet.svg?raw";
import eggs from "@tabler/icons/outline/eggs.svg?raw";
import fish from "@tabler/icons/outline/fish.svg?raw";
import flame from "@tabler/icons/outline/flame.svg?raw";
import leaf from "@tabler/icons/outline/leaf.svg?raw";
import lemonWhole from "@tabler/icons/outline/lemon-2.svg?raw";
import lemon from "@tabler/icons/outline/lemon.svg?raw";
import meat from "@tabler/icons/outline/meat.svg?raw";
import melon from "@tabler/icons/outline/melon.svg?raw";
import milk from "@tabler/icons/outline/milk.svg?raw";
import pepper from "@tabler/icons/outline/pepper.svg?raw";
import herbs from "@tabler/icons/outline/plant-2.svg?raw";
import seedling from "@tabler/icons/outline/seedling.svg?raw";
import soup from "@tabler/icons/outline/soup.svg?raw";
import paw from "@tabler/icons/outline/paw.svg?raw";
import fishBone from "@tabler/icons/outline/fish-bone.svg?raw";
import confetti from "@tabler/icons/outline/confetti.svg?raw";
import heart from "@tabler/icons/outline/heart.svg?raw";
import candy from "@tabler/icons/outline/candy.svg?raw";
import mango from "lucide-static/icons/mango.svg?raw";
import nut from "lucide-static/icons/nut.svg?raw";
import wine from "lucide-static/icons/wine.svg?raw";
import popcorn from "lucide-static/icons/popcorn.svg?raw";
import citrus from "lucide-static/icons/citrus.svg?raw";
import cupSoda from "lucide-static/icons/cup-soda.svg?raw";
import cookie from "@tabler/icons/outline/cookie.svg?raw";
import grape from "@tabler/icons/outline/grape.svg?raw";
import lychee from "@tabler/icons/outline/cherry.svg?raw";
import bubbletea from "@tabler/icons/outline/milkshake.svg?raw";
import chocolate from "@tabler/icons/outline/chocolate.svg?raw";
import mushroom from "@tabler/icons/outline/mushroom.svg?raw";
import icecream from "@tabler/icons/outline/ice-cream.svg?raw";
import swissroll from "@tabler/icons/outline/cake-roll.svg?raw";
import shrimp from "lucide-static/icons/shrimp.svg?raw";
import clams from "lucide-static/icons/shell.svg?raw";
import chicken from "lucide-static/icons/drumstick.svg?raw";
import popsicle from "lucide-static/icons/popsicle.svg?raw";
import croissant from "lucide-static/icons/croissant.svg?raw";

// The name on the left is what config.ts calls the icon ("art").
const ICONS: Record<string, string> = {
  rain: rainSvg,
  bolt: boltSvg,
  guests: guestsSvg,
  tag: tagSvg,
  ants: antsSvg,
  leak: leakSvg,
  gift: giftSvg,
  cash: cashSvg,
  trash: trashSvg,
  alert: alertSvg,
  ship: shipSvg,
  dinner: dinnerSvg,
  truck: truckSvg,
  music: musicSvg,
  musicOff: musicOffSvg,
  // The street outside: a scooter, the sound of every Vietnamese street. Off is the same scooter, struck through.
  street: mopedSvg,
  streetOff: mopedSvg.replace("</svg>", '<path d="M3 3l18 18" /></svg>'),
  calm: calmSvg,
  volume,
  volumeOff,
  info,
  trophy,
  medal,
  sun,
  moon,
  basket,
  grab,
  handshake,
  paw,
  kibble: paw,
  catfood: fishBone,
  treats: candy,
  confetti,
  heart,
  next,
  coin,
  water: droplet,
  gas: flame,
  rice,
  noodles: soup,
  sauce: bottle,
  coffee,
  eggs,
  pork: meat,
  tofu: cube,
  lime: lemon,
  greens: leaf,
  herbs,
  banana,
  chili: pepper,
  lemongrass: seedling,
  watermelon: melon,
  carrots: carrot,
  mango,
  passion: lemonWhole,
  fish,
  milk,
  avocado,
  peanuts: nut,
  beer,
  wine,
  chips: popcorn,
  crackers: cookie,
  dragonfruit: citrus,
  coconut: cupSoda,
  grapes: grape,
  cheese,
  bread,
  ham,
  donut, // the icon set has no donut: a ring with a hole reads as one at this size
  cookie,
  cake,
  lychee, // the icon set has no lychee: a pair of cherries on a stalk is close
  bubbletea,
  shrimp,
  clams,
  chicken,
  mushroom,
  icecream,
  popsicle,
  chocolate,
  croissant,
  swissroll,
  vinyl,
};

// A plain filled house with a door cut out of the bottom (the icon sets only have outlines): "at home" in the order list.
const HOUSE = '<svg class="ico house" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5 L3.5 11 V20.5 H8.5 V15 H15.5 V20.5 H20.5 V11 Z"/></svg>';

// The icon as ready-to-use <svg>, without the fixed size and colour the icon sets put on it.
export function icon(key: string): string {
  if (key === "house") return HOUSE;
  const raw = ICONS[key] ?? "";
  const start = raw.indexOf("<svg");
  if (start < 0) return "";
  return raw
    .slice(start)
    .replace(/<svg[^>]*>/, '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">')
    .replace(/<path stroke="none"[^>]*\/>/g, "");
}
