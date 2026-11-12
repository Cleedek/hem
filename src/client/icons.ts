// The small line icons in the corner of every item.
// They come from two open icon sets that share one look (24 px grid, round line ends):
// Tabler Icons (MIT licence) and, for mango and peanuts, Lucide (ISC licence).
// The files are copied into the game when it is built, nothing is downloaded while playing.
// To change an icon: pick another file name from node_modules/@tabler/icons/icons/outline and swap it here.

import avocado from "@tabler/icons/outline/avocado.svg?raw";
import banana from "@tabler/icons/outline/banana.svg?raw";
import beer from "@tabler/icons/outline/beer.svg?raw";
import bottle from "@tabler/icons/outline/bottle.svg?raw";
import rice from "@tabler/icons/outline/bowl-chopsticks.svg?raw";
import carrot from "@tabler/icons/outline/carrot.svg?raw";
import basket from "@tabler/icons/outline/basket.svg?raw";
import grab from "@tabler/icons/outline/hand-grab.svg?raw";
import handshake from "@tabler/icons/outline/heart-handshake.svg?raw";
import next from "@tabler/icons/outline/player-track-next.svg?raw";
import volume from "@tabler/icons/outline/volume.svg?raw";
import volumeOff from "@tabler/icons/outline/volume-3.svg?raw";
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
import mango from "lucide-static/icons/mango.svg?raw";
import nut from "lucide-static/icons/nut.svg?raw";

// The name on the left is what config.ts calls the icon ("art").
const ICONS: Record<string, string> = {
  volume,
  volumeOff,
  sun,
  moon,
  basket,
  grab,
  handshake,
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
};

// The icon as ready-to-use <svg>, without the fixed size and colour the icon sets put on it.
export function icon(key: string): string {
  const raw = ICONS[key] ?? "";
  const start = raw.indexOf("<svg");
  if (start < 0) return "";
  return raw
    .slice(start)
    .replace(/<svg[^>]*>/, '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">')
    .replace(/<path stroke="none"[^>]*\/>/g, "");
}
