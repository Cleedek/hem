// ============================================================
//  ALL THE NUMBERS OF THE GAME LIVE HERE.
//  Change a value, save the file, and the browser reloads itself.
//  Prices are in Vietnamese dong.
// ============================================================

export type GridId = "fridge" | "shelf";
export type ItemKind = "rice" | "noodles" | "sauce" | "coffee" | "eggs" | "meat" | "tofu" | "kibble" | "catfood" | "treats" | "beer" | "wine" | "chips" | "crackers" | "veg" | "special";
export type SupplyId = "water" | "gas" | ItemKind;

export const CONFIG = {
  // The calendar of the game. Day #1 for everyone is the date in "epoch".
  // A new day starts at newDayUtcHour o'clock UTC (0 = midnight UTC = 7:00 in Vietnam).
  calendar: {
    epoch: "2026-11-12",
    newDayUtcHour: 0,
  },

  // Size of the two storage grids (columns x rows).
  grids: {
    fridge: { cols: 4, rows: 4 },
    shelf: { cols: 4, rows: 2 }, // 2 rows: the first delivery fills them exactly (rice, fish sauce, coffee, dry cat food)
  },

  // The kitchen starts small and grows: the fridge and the shelf can be made taller, one row at a time, for money.
  // prices = what the first, second... extra row costs. max = how many extra rows each can get.
  // daily: true = the daily kitchen can grow too, false = only the solo kitchen.
  // The more rows, the smaller everything is drawn on a small phone.
  // wide = the last step, once both are as tall as they get: one more column for the fridge AND the shelf, bought
  // together so the two stay the same width. Expensive on purpose: something to save for in a long game.
  expand: { prices: [100_000, 200_000, 500_000], max: { fridge: 2, shelf: 1 }, daily: true, wide: { price: 1_200_000, cols: 1 } },
  // A row of the fridge or the shelf filled from wall to wall pays this, once per row per day (no money from re-stacking).
  rowBonus: 1_000,
  // A family feast: possible after `streak` stocked days in a row, once every `every` days. Something to save money for.
  feast: { price: 180_000, streak: 5, every: 5 },
  // How happy the family is, 0 to `max` for each of dad, mum, the kid and the cats. Everyone starts at `start`.
  // A special at home and getting what they crave each make the people happier, a craving not met or anything
  // missing makes them sadder, fed cats purr.
  // A feast makes everyone fully happy. Every night the whole family is fully happy, the kitchen gets `bonus`.
  joy: { start: 3, max: 5, bonus: 50_000 },
  // How long the family can go without. Water: mornings with an empty barrel in a row; the first one warns,
  // the second is the last warning, the third is the end. Food: nights with nothing to eat in a row; warned from
  // the second, the end at the fourth (unless food arrived that morning). Cats with no food for `catsLeave` mornings
  // go to live with the neighbours, and come back once there is cat food again.
  danger: { dryWarn: 1, dryEnd: 3, hungerWarn: 2, hungerEnd: 4, catsLeave: 3 },
  // Hardcore, for a solo kitchen from fromDay on (after the pixel art look opens on day 50): every barrel of water lasts
  // heatDays less, the first morning without water ends it, one rewind that comes back rewindEvery days after it was
  // used, and the Smoking skeleton for every skullEvery days survived (bronze, silver, gold frame).
  hardcore: { fromDay: 51, heatDays: 1, rewindEvery: 30, skullEvery: 30 },
  // An old man from the end of the alley sometimes knocks and asks to eat with the family. Never in the first
  // `fromDay` days, about one day in `every`, the same days for everyone. Invited, he eats one more bowl of rice
  // (or noodles) and leaves one of `gifts` under his bowl, and everyone at home is a little happier.
  visitor: { fromDay: 4, every: 9, gifts: [10_000, 20_000, 30_000] },
  // Keepsakes: a gift for the living room when the water streak reaches `days` for the first time. They cannot be
  // bought and change nothing in the game. Once earned they stay, also in a new kitchen. The drawings are in dinner.ts.
  keepsakes: [
    { id: "clock", name: "Wall clock", days: 3 },
    { id: "rug", name: "Woven rug", days: 7 },
    { id: "lights", name: "String lights", days: 14 },
    { id: "bird", name: "Songbird", days: 30 },
    // The long ones, each a clear step up: silk, then bronze, then gold.
    { id: "lantern", name: "Silk lantern", days: 50 },
    { id: "drum", name: "Bronze drum", days: 75 },
    { id: "goldcat", name: "Golden cat", days: 100 },
  ],

  budget: {
    perDay: 150_000, // money you get every morning (under 40k of it feeds the two cats, see kibble and catfood)
    start: 300_000, // money on day 1: enough to stock an empty kitchen once
    carryOver: true, // true = unspent money is kept for later (needed to afford gas)
  },

  // Water and gas are not in the grids, they are gauges on the left.
  tanks: {
    // size + unit are only for the label under the gauge (20 L barrel, 12 kg canister).
    // big = the bigger one from Upgrades: cost = what the upgrade costs once, then every refill has this size, lasts this long
    // and costs this price (cheaper per day than the small one: water 5k a day instead of 6k, gas 5.7k instead of 6.4k).
    water: { name: "Water barrel", short: "Water", price: 30_000, lastsDays: 5, startDays: 1, size: 20, unit: "L", big: { cost: 150_000, size: 32, lastsDays: 8, price: 40_000 } },
    gas: { name: "Gas canister", short: "Gas", price: 90_000, lastsDays: 14, startDays: 6, size: 12, unit: "kg", big: { cost: 200_000, size: 18, lastsDays: 21, price: 120_000 } },
  },

  // The living room, where the family has dinner. It starts bare; every thing here is bought in Upgrades.
  // One thing of each kind is in the room at a time. A variant you bought stays yours: switching back is free.
  // They change nothing in the game, they only make the room nicer. The drawings are in src/client/dinner.ts.
  decor: {
    plant: { name: "Plant", options: { bamboo: { name: "Bamboo", price: 80_000 }, monstera: { name: "Monstera", price: 150_000 }, kumquat: { name: "Kumquat", price: 200_000 } } },
    // "meme" and "dog" are the old keys of the Mona Lisa and The Scream, kept so the pictures players bought stay theirs.
    picture: { name: "Picture", options: { saigon: { name: "Saigon", price: 60_000 }, prague: { name: "Prague", price: 70_000 }, meme: { name: "Mona Lisa", price: 80_000 } } },
    // A second, smaller frame that hangs below the first one, to its left. Ninh Binh was sold here once and is not any more.
    // The Smoking skeleton (after Van Gogh) cannot be bought: it is earned in hardcore (earned: true, see CONFIG.hardcore).
    picture2: { name: "Second picture", options: { dog: { name: "The Scream", price: 80_000 }, starry: { name: "The Starry Night", price: 85_000 }, reddit: { name: "Reddit", price: 90_000 }, skull: { name: "Smoking skeleton", price: 0, earned: true } } },
    board: { name: "On the sideboard", options: { fish: { name: "Goldfish", price: 120_000 }, radio: { name: "Radio", price: 150_000 }, tv: { name: "TV", price: 250_000 } } },
    lamp: { name: "Lampshade", options: { enamel: { name: "Enamel", price: 70_000 }, paper: { name: "Paper", price: 90_000 }, rattan: { name: "Rattan", price: 110_000 } } },
    curtains: { name: "Curtains", options: { peach: { name: "Peach", price: 60_000 }, indigo: { name: "Indigo", price: 70_000 }, stripes: { name: "Stripes", price: 80_000 } } },
    wall: { name: "Wallpaper", options: { stripes: { name: "Stripes", price: 150_000 }, sage: { name: "Sage", price: 160_000 }, blossom: { name: "Blossom", price: 180_000 } } },
    table: { name: "Table and chairs", options: { dark: { name: "Dark wood", price: 250_000 }, white: { name: "White", price: 280_000 }, bamboo: { name: "Bamboo", price: 320_000 } } },
  },

  // Things that go into the grids.
  // lastsDays = how many days one package lasts (one use per day).
  // w, h = size in grid cells. home = where it is allowed to go.
  // art = which small icon it gets in its corner (the icons are listed in src/client/icons.ts).
  items: {
    rice: { name: "Rice", price: 40_000, lastsDays: 6, w: 2, h: 2, home: "shelf", color: "#CDAF7E", dark: false, art: "rice" },
    eggs: { name: "Eggs", price: 25_000, lastsDays: 4, w: 2, h: 1, home: "fridge", color: "#F3A47E", dark: false, art: "eggs" },
    coffee: { name: "Coffee", price: 35_000, lastsDays: 7, w: 1, h: 1, home: "shelf", color: "#6A4A3C", dark: true, art: "coffee" },
    meat: { name: "Pork", price: 30_000, lastsDays: 3, w: 2, h: 1, home: "fridge", color: "#E8A2A6", dark: false, art: "pork" },
    tofu: { name: "Tofu", price: 12_000, lastsDays: 2, w: 1, h: 2, home: "fridge", color: "#EBD796", dark: false, art: "tofu" },
    noodles: { name: "Noodles", price: 20_000, lastsDays: 4, w: 2, h: 1, home: "shelf", color: "#E3B26A", dark: false, art: "noodles" },
    sauce: { name: "Fish sauce", price: 45_000, lastsDays: 9, w: 1, h: 2, home: "shelf", color: "#B8703A", dark: true, art: "sauce" },
    // Food for Banh Mi and Poki: a bag of dry food (about 17k a day) and a pack of wet food pouches (20k a day).
    // The wet food used to last two days: the cats then felt like they ate all the time, so a pack lasts three.
    // openCold: true = sealed, it keeps on the shelf or in the fridge. Once opened (after its first night of use)
    // it belongs in the fridge: left on the shelf for a whole day, it goes off that night.
    kibble: { name: "Dry cat food", price: 70_000, lastsDays: 4, w: 1, h: 1, home: "shelf", color: "#7E6BB0", dark: true, art: "kibble" },
    catfood: { name: "Wet cat food", price: 60_000, lastsDays: 3, w: 1, h: 1, home: "fridge", openCold: true, color: "#5FB3B3", dark: false, art: "catfood" },
    // A pack of lickable cat treats: not needed (running out does not count), but cats with treats at home get happier faster.
    treats: { name: "Cat treats", price: 35_000, lastsDays: 4, w: 1, h: 1, home: "shelf", color: "#E58FB4", dark: false, art: "treats" },
    // Drinks and snacks: never needed (running out does not count), but someone may crave one (see CRAVINGS in rules.ts).
    // A few cans of local beer, a bottle of Da Lat red wine, a bag of chips, a bag of prawn crackers (banh phong tom).
    beer: { name: "Beer", price: 60_000, lastsDays: 3, w: 2, h: 1, home: "fridge", color: "#E9B949", dark: false, art: "beer" },
    wine: { name: "Wine", price: 90_000, lastsDays: 5, w: 1, h: 2, home: "shelf", openCold: true, color: "#8E3B54", dark: true, art: "wine" },
    chips: { name: "Chips", price: 15_000, lastsDays: 3, w: 1, h: 1, home: "shelf", color: "#F2B84B", dark: false, art: "chips" },
    crackers: { name: "Prawn crackers", price: 20_000, lastsDays: 4, w: 1, h: 1, home: "shelf", color: "#F3C9A8", dark: false, art: "crackers" },
  },

  // Market produce. One square of a piece is one portion: a lime feeds one, a watermelon four.
  // The family eats perDay portions every evening (one each), from whatever would spoil first, so a big piece
  // shrinks a square at a time. A piece spoils after its freshDays nights, eaten or not.
  // Prices are roughly what it costs at a Vietnamese wet market. Per portion they sit between 5k and 10k:
  // what spoils fast is cheap, what keeps long or is small and handy costs a little more.
  // dark: true = a deep colour, so its icon and label are drawn white (they would be too faint dark).
  // cells = which squares the piece covers, as [column, row], listed so that eating from the end keeps it in one piece.
  veg: {
    name: "Fruit and veg",
    perDay: 3,
    home: "fridge",
    shapes: [
      { name: "Greens", group: "veg", art: "greens", color: "#4FAE7B", price: 10_000, freshDays: 2, cells: [[0, 0], [0, 1]] }, // 5k a portion, gone in 2 days
      { name: "Herbs", group: "veg", art: "herbs", color: "#86C68F", price: 5_000, freshDays: 2, cells: [[0, 0]] }, // 5k, gone in 2 days
      { name: "Chili", group: "veg", art: "chili", color: "#E8705A", price: 7_000, freshDays: 4, cells: [[0, 0]] }, // 7k, small and keeps
      { name: "Lemongrass", group: "veg", art: "lemongrass", color: "#CBD689", price: 12_000, freshDays: 4, cells: [[0, 0], [0, 1]] }, // 6k
      { name: "Carrots", group: "veg", art: "carrots", color: "#F0A24A", price: 25_000, freshDays: 6, cells: [[0, 0], [1, 0], [2, 0]] }, // 8.3k, keeps longest
      { name: "Lime", group: "fruit", art: "lime", color: "#B9D24B", price: 9_000, freshDays: 5, cells: [[0, 0]] }, // 9k, small and keeps
      { name: "Banana", group: "fruit", art: "banana", color: "#F2CB3D", price: 21_000, freshDays: 4, cells: [[0, 0], [0, 1], [1, 1]] }, // 7k
      { name: "Watermelon", group: "fruit", art: "watermelon", color: "#EE7A8B", price: 32_000, freshDays: 5, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] }, // 8k, big
      // Dragon fruit, a drinking coconut and a bag of Ninh Thuan grapes.
      { name: "Dragon fruit", group: "fruit", dark: true, art: "dragonfruit", color: "#E0559A", price: 15_000, freshDays: 4, cells: [[0, 0], [0, 1]] }, // 7.5k
      { name: "Coconut", group: "fruit", art: "coconut", color: "#9BBF6A", price: 10_000, freshDays: 6, cells: [[0, 0]] }, // 10k, keeps longest
      { name: "Grapes", group: "fruit", dark: true, art: "grapes", color: "#8C6BC8", price: 24_000, freshDays: 3, cells: [[0, 0], [1, 0], [0, 1]] }, // 8k, a treat that spoils soon
    ],
  },

  // Specials: every day the market offers ONE of these (the same one for every player).
  // They are a treat, not a need: having one in the kitchen is worth points on the card of the day.
  // freshDays = how many days it stays in the kitchen before it is finished.
  specials: [
    { name: "Mango", art: "mango", price: 16_000, freshDays: 2, home: "fridge", shrinks: true, color: "#F6B84B", dark: false, cells: [[0, 0], [1, 0]] },
    { name: "Passion fruit", art: "passion", price: 14_000, freshDays: 2, home: "fridge", color: "#7D4E8C", dark: true, cells: [[0, 0]] },
    { name: "Lychee", art: "lychee", price: 18_000, freshDays: 2, home: "fridge", color: "#D6455A", dark: true, cells: [[0, 0]] },
    { name: "Fresh fish", art: "fish", price: 18_000, freshDays: 2, home: "fridge", shrinks: true, color: "#7FAECB", dark: false, cells: [[0, 0], [1, 0], [2, 0]] },
    { name: "Prawns", art: "shrimp", price: 30_000, freshDays: 2, home: "fridge", shrinks: true, color: "#F08A5D", dark: false, cells: [[0, 0], [1, 0]] },
    { name: "Clams", art: "clams", price: 24_000, freshDays: 2, home: "fridge", shrinks: true, color: "#8FB3A8", dark: false, cells: [[0, 0], [1, 0]] },
    { name: "Condensed milk", art: "milk", price: 26_000, freshDays: 5, home: "shelf", any: true, color: "#5B8FCF", dark: true, cells: [[0, 0]] },
    { name: "Avocado", art: "avocado", price: 20_000, freshDays: 3, home: "fridge", shrinks: true, color: "#9DB86A", dark: false, cells: [[0, 0], [0, 1]] },
    { name: "Mushrooms", art: "mushroom", price: 16_000, freshDays: 3, home: "fridge", color: "#D8C8B0", dark: false, cells: [[0, 0]] },
    { name: "Peanuts", art: "peanuts", price: 20_000, freshDays: 4, home: "shelf", any: true, color: "#C89F6B", dark: false, cells: [[0, 0], [1, 0]] },
    // From the stalls at the mouth of the alley: a cup of milk tea with pearls, chicken off the grill.
    { name: "Bubble tea", art: "bubbletea", price: 22_000, freshDays: 2, home: "fridge", color: "#C9A27E", dark: false, cells: [[0, 0], [0, 1]] },
    { name: "Grilled chicken", art: "chicken", price: 32_000, freshDays: 2, home: "fridge", shrinks: true, color: "#C8672F", dark: true, cells: [[0, 0], [0, 1], [1, 1]] },
    // rare: true = it sits out every second round of the specials, so it does not come back so often.
    { name: "Cold beer", art: "beer", price: 28_000, freshDays: 4, home: "fridge", shrinks: true, rare: true, color: "#E9B949", dark: false, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
    // From the freezer of the corner shop.
    { name: "Ice cream", art: "icecream", price: 20_000, freshDays: 2, home: "fridge", color: "#9ED8C4", dark: false, cells: [[0, 0]] },
    { name: "Popsicle", art: "popsicle", price: 10_000, freshDays: 2, home: "fridge", color: "#F27FA0", dark: false, cells: [[0, 0], [0, 1]] },
    // Imported food from the shop with the foreign shelf: a wedge of cheese, a loaf of sliced bread, a pack of ham, a bar of chocolate.
    { name: "Cheese", art: "cheese", price: 32_000, freshDays: 4, home: "fridge", shrinks: true, color: "#F2C94C", dark: false, cells: [[0, 0], [1, 0], [0, 1]] },
    { name: "Toast bread", art: "bread", price: 22_000, freshDays: 3, home: "shelf", any: true, shrinks: true, color: "#D9A066", dark: false, cells: [[0, 0], [1, 0], [2, 0]] },
    { name: "Ham", art: "ham", price: 28_000, freshDays: 3, home: "fridge", shrinks: true, color: "#E58C8A", dark: false, cells: [[0, 0], [1, 0], [1, 1]] },
    { name: "Chocolate", art: "chocolate", price: 24_000, freshDays: 5, home: "shelf", any: true, color: "#6B3E26", dark: true, cells: [[0, 0], [1, 0]] },
    // Sweets from the bakery on the corner: a donut, a pack of cookies, a small cake, a croissant, a swiss roll.
    { name: "Donut", art: "donut", price: 12_000, freshDays: 2, home: "shelf", any: true, color: "#E58FB4", dark: false, cells: [[0, 0]] },
    { name: "Cookies", art: "cookie", price: 15_000, freshDays: 4, home: "shelf", any: true, color: "#B98A5A", dark: true, cells: [[0, 0], [0, 1]] },
    { name: "Little cake", art: "cake", price: 34_000, freshDays: 2, home: "fridge", shrinks: true, color: "#F3C9D4", dark: false, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
    { name: "Croissant", art: "croissant", price: 14_000, freshDays: 2, home: "shelf", any: true, shrinks: true, color: "#E3A857", dark: false, cells: [[0, 0], [1, 0]] },
    { name: "Swiss roll", art: "swissroll", price: 26_000, freshDays: 3, home: "shelf", any: true, shrinks: true, color: "#F2D27A", dark: false, cells: [[0, 0], [1, 0], [2, 0]] },
  ],

  // Daily events. weight = how often it comes up (bigger = more often).
  // A player's own first day is always a quiet day. What each event does is written in src/shared/rules.ts.
  // The card of the event shows it in a glance: tone = good news (green), bad news (red) or plain;
  // short = what it touches; big = the figure on the right (days = a number of days instead, written "+1 day").
  events: {
    calm: { name: "Quiet day", text: "Nothing special today.", weight: 30, color: "#B9B3A8", tone: "plain", short: "Nothing special" },
    heat: { name: "Heat", text: "Water drains twice as fast tonight.", weight: 18, color: "#EE6A3F", tone: "bad", short: "Water drains twice as fast", big: "×2" },
    rain: { name: "Downpour", text: "Water and gas ordered today arrive a day late.", weight: 14, color: "#3E9BE0", tone: "bad", short: "Water and gas arrive a day late", days: 1 },
    power: { name: "Power cut", text: "Produce loses an extra day of freshness tonight.", weight: 12, color: "#6A4A3C", tone: "bad", short: "Fruit and veg lose a day of freshness", days: -1 },
    guests: { name: "Guests", text: "Rice, eggs and coffee go twice as fast tonight.", weight: 14, color: "#F3A47E", tone: "plain", short: "Rice, eggs and coffee go twice as fast", big: "×2" },
    sale: { name: "Market sale", text: "Produce is half price today.", weight: 12, color: "#4FAE7B", tone: "good", short: "Fruit and veg at half price", big: "−50%" },
    // gasPrice = what gas costs today, times the normal price.
    strait: { name: "Hummus Strait", text: "A tanker is stuck in the Strait of Hummus. Gas costs half as much again today.", weight: 7, color: "#C9A227", gasPrice: 1.5, tone: "bad", short: "Gas costs 50% more", big: "+50%", story: true },
  },

  // Night surprises: things nobody announced, that you only find out about in the morning.
  // They make a long solo game harder: the further you are, the more often one comes.
  // What each one does is written in src/shared/rules.ts (search for "surprise").
  surprises: {
    // The daily game has them too, the same one for everyone on the same day. Good luck (money, a gift) can come any
    // night, with the chance `good`. Bad luck (ants, a blackout, a leak) at most once in every `badEvery` days of the
    // calendar, and only with the chance `bad`: some stretches have none at all. on: false = no surprises in the daily game.
    daily: { on: true, good: 0.2, badEvery: 10, bad: 0.6 },
    firstDay: 3, // no surprise before this day of your kitchen
    chance: 0.2, // how likely one is on firstDay (0.2 = one night in five)
    chancePerDay: 0.015, // added to the chance every further day
    maxChance: 0.4, // never more often than this
    // weight = how often it comes up compared with the others. days = how much it takes.
    kinds: {
      ants: { name: "Ants on the shelf", weight: 24, days: 2, color: "#6A4A3C" },
      blackout: { name: "The power went out overnight", weight: 18, days: 1, color: "#26262B" },
      leak: { name: "The barrel leaked", weight: 20, days: 1, color: "#3E9BE0" },
      gift: { name: "A neighbour left something at the door", weight: 20, days: 0, color: "#4FAE7B" },
      // Good luck. money = how much you find in the morning.
      auntie: { name: "Auntie came by", weight: 10, days: 0, color: "#E8A2A6", money: 200_000, text: "She left an envelope on the table." },
      pocket: { name: "Laundry day", weight: 14, days: 0, color: "#3E9BE0", money: 50_000, text: "It turned up in an old pair of trousers." },
      lottery: { name: "A lucky ticket", weight: 8, days: 0, color: "#F2CB3D", money: 100_000, text: "The lottery ticket from the corner stall was a winner." },
      refund: { name: "Bottle deposit", weight: 10, days: 0, color: "#4FAE7B", money: 30_000, text: "The shop paid it back for the empty bottles." },
    },
  },

  // The shared storage of the whole alley. Numbers are "days of supply".
  alley: {
    cap: 10, // a full gauge
    start: { water: 6, rice: 5, gas: 4 },
    dailyUse: 2, // every supply drops by this each night
    neighboursAdd: 2, // neighbours add 0 to this much of every supply each night
    voteAdds: 3, // the supply that wins the vote gets this much
    voteBonus: 10_000, // money for voting with the majority, paid the next morning
    giveAdds: 1, // your gift adds this much and costs you one day of that supply
    weekGoal: 7, // nights in a row with nothing empty = a badge
    rescueGives: 2, // days of water you get when the alley saves you
    rescueEveryDays: 7, // how often you may be saved
    // On Reddit the alley is real and shared by everyone. Gifts count by the share of players who gave:
    // if every player of the day gives water, the alley gets giftScale days of water.
    giftScale: 6,
    minPlayers: 3, // a tiny alley is counted as at least this many players, so one person cannot fill it alone
  },

  // Selling to a neighbour: drag an item to the bottom of the kitchen.
  // You get this share of its price, less for what is already used up. Rounded down to whole thousands.
  sell: { share: 0.5 },

  // true = an item turns pale from the top as it is used up, like a glass being drunk.
  // false = items keep their full colour and only the "3 days" text says how long they last.
  // The water barrel and the gas canister always show their level.
  itemLevels: false,

  // Solo game only: a clock runs through the day, from the morning report to the last button of the alley
  // (it stands still in the menu, in Upgrades and while the app is in the background).
  // steps = [finished in under this many seconds, money for it]. The first one that fits is paid. Slower, or with things left in the box: nothing, no penalty.
  // The pixel art look can be switched on in Settings once any kitchen (daily or solo) has reached this day.
  pixel: { day: 50 },
  speed: { steps: [[30, 30_000], [45, 15_000], [60, 10_000], [75, 5_000]] },

  // What the family is called where a name reads better than "Dad" (a birthday).
  family: { dad: "Filip", mum: "Uyên", kid: "Zôe" },
  // Solo only: three birthdays in every `cycle` days of the kitchen, on `days` (the kid's, mum's, dad's), so they
  // are rare and never closer than a month. Each is announced `notice` days ahead, so there is time to save for
  // the feast. Feasting that night brings `gift`.
  birthday: { cycle: 100, days: [22, 55, 91], notice: 7, gift: 60_000 },

  // A present from next door (the night surprise "gift"): a wrapped parcel in the box, opened when it is put away.
  // every = at least this many days between two of them. inside = what it can be (a special by name, or a treat).
  // notes = the card that comes with it, shown while the parcel is held.
  gift: {
    every: 20,
    inside: ["Mango", "Passion fruit", "Avocado", "Peanuts", "Condensed milk", "Cold beer", "Cheese", "Donut", "Cookies", "Little cake", "Lychee", "Chocolate", "Swiss roll", "wine", "beer", "crackers"],
    // sweet: true = this card only comes with something sweet (listed in `sweets`); the others fit anything.
    sweets: ["Mango", "Passion fruit", "Condensed milk", "Donut", "Cookies", "Little cake", "Lychee", "Chocolate", "Swiss roll"],
    notes: [{ text: "Something sweet for you all.", sweet: true }, { text: "Happy name day!" }, { text: "Thank you for the other day." }, { text: "We had too much. Enjoy!" }],
    // Now and then the parcel is a vinyl record: it does not go in the fridge, it opens one of the locked soundtracks
    // (CONFIG.music.records). chance = how often a present is a record while there is still one to find.
    record: { chance: 0.5, name: "Vinyl record", text: "For your evenings." },
  },
  // Music. `records` = the soundtracks that are not there from the start: each comes as a record from next door,
  // in this order. The other styles are open from the first day. The tunes themselves are in src/client/audio.ts.
  music: { records: ["arcade", "house", "twostep", "boombap"] },

  // An exact order: the morning after, everyone finds what they crave, nothing ran out, nothing spoiled, nothing stayed
  // in the box, nothing was sold, and no staple was bought early (one package at most, arriving when at most `early`
  // days of the old are left: early 1 = ordered with two days or less to go). Pays `bonus`.
  exact: { bonus: 10_000, early: 1 },

  // Points on the card of the day (five parts).
  scorePerPart: 20,

  // The most packages of one kind you can order in one day.
  maxPerOrder: 4,
  // Today's special: at most this many in one order.
  specialMax: 2,

  // What is waiting in the box on day 1. No noodles: with them the shelf's two rows would not hold it all.
  // They are ordered on the first day like anything else; nothing counts as missing before the next morning's delivery.
  firstDelivery: { rice: 1, sauce: 1, coffee: 1, eggs: 1, meat: 1, tofu: 1, kibble: 1, catfood: 1, special: 1 },
  // and the produce in it, by name
  firstProduce: ["Greens", "Herbs", "Lime", "Chili"], // 5 portions: not quite two evenings, and one free square in the fridge
} as const;

export const SUPPLY_ORDER: SupplyId[] = ["water", "gas", "rice", "noodles", "sauce", "coffee", "eggs", "meat", "tofu", "kibble", "catfood", "treats", "beer", "wine", "chips", "crackers", "veg", "special"];
export const GRID_IDS: GridId[] = ["fridge", "shelf"];
