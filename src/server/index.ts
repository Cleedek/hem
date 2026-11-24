// Runs on Reddit's servers. The game in the post talks to it through /api/...
// Reddit itself calls the /internal/... addresses listed in devvit.json.

import { serve } from "@hono/node-server";
import { context, createServer, getServerPort, reddit, redis } from "@devvit/web/server";
import type { PaymentHandlerRequest, PaymentHandlerResponse, TriggerResponse, UiResponse } from "@devvit/web/shared";
import { Hono } from "hono";
import { SUPPORTER_FLAIR, TIPS } from "../shared/api";
import type { AlleyKind, AlleyRequest, AlleyResponse, DayRequest, DayResponse, DoorRequest, DoorResponse, ErrorResponse, FeatsRequest, FeatsResponse, InitResponse, SaveRequest, SaveResponse, ShareRequest, ShareResponse } from "../shared/api";
import { ACHIEVEMENTS, tierKey } from "../shared/achievements";
import { CONFIG } from "../shared/config";
import { ALLEY_KINDS, SCORE_LABELS, calOf, eventFor, shareText, specialFor } from "../shared/rules";

const MAX_SAVE_CHARS = 40_000; // a real save is a few thousand characters

const saveKey = (userId: string) => `save:${userId}`;

const NAMES_KEY = "names"; // user id -> user name, for the list of streaks
const STREAKS_KEY = "lb:streak"; // user id -> current water streak
const SUPPORTERS_KEY = "supporters"; // user id -> how many tips with Reddit Gold

// The post of the day, e.g. "Hẻm #12 · Heat · Mango at the market".
const postTitle = (cal: number) => `Hẻm #${cal} · ${CONFIG.events[eventFor(cal)].name} · ${specialFor(cal).name} at the market`;
const createPost = async () => {
  const post = await reddit.submitCustomPost({ title: postTitle(calOf(Date.now())) });
  // The pinned comment the shared results go under. A missing one is made later, at the first share.
  await scoresThread(post.id).catch((error) => console.error(`Could not pin the scores comment: ${error}`));
  return post;
};

// Every post has one pinned comment from the app, and the results players share go under it as replies.
// That keeps the repeated result cards folded away and the top of the comments for real talk (Reddit's rule for game scores).
const THREADS_KEY = "scores-thread"; // post id -> id of its pinned comment, "lock:<post id>" while it is being made
const THREAD_TEXT = "**Today's results**\n\nTap \"Share as a comment\" at the end of your day and your result lands here as a reply. Want to say more about your day? Write a comment of your own.";

async function scoresThread(postId: string): Promise<string> {
  const known = await redis.hGet(THREADS_KEY, postId);
  if (known) return known;
  if ((await redis.hSetNX(THREADS_KEY, `lock:${postId}`, "1")) !== 1) {
    // Someone else is making it right now: wait for it a moment.
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 300));
      const id = await redis.hGet(THREADS_KEY, postId);
      if (id) return id;
    }
    throw new Error("The scores comment is not ready yet.");
  }
  try {
    const comment = await reddit.submitComment({ id: postId as `t3_${string}`, text: THREAD_TEXT, runAs: "APP" });
    await comment.distinguish(true); // distinguished and stuck to the top
    await redis.hSet(THREADS_KEY, { [postId]: comment.id });
    return comment.id;
  } finally {
    await redis.hDel(THREADS_KEY, [`lock:${postId}`]);
  }
}

const app = new Hono();

// One line per request in the Reddit logs, so it is visible what the game asked for and whether it worked.
app.use("*", async (c, next) => {
  const started = Date.now();
  try {
    await next();
  } catch (error) {
    console.error(`${c.req.method} ${c.req.path} failed: ${error}`);
    throw error;
  }
  console.log(`${c.req.method} ${c.req.path} ${c.res.status} ${Date.now() - started}ms`);
});

// Who is playing and their saved game.
app.get("/api/init", async (c) => {
  const { userId } = context;
  const [username, save] = await Promise.all([reddit.getCurrentUsername(), userId ? redis.get(saveKey(userId)) : undefined]);
  if (userId && username) await redis.hSet(NAMES_KEY, { [userId]: username });
  const tips = userId ? Number(await redis.hGet(SUPPORTERS_KEY, userId)) || 0 : 0;
  return c.json<InitResponse>({ type: "init", username: username ?? null, signedIn: !!userId, save: save ?? null, now: Date.now(), supporter: tips > 0 });
});

// Keep the player's game.
app.post("/api/save", async (c) => {
  const { userId } = context;
  if (!userId) return c.json<ErrorResponse>({ type: "error", message: "Log in to keep your game." }, 401);
  const body = await c.req.json<SaveRequest>();
  if (typeof body.save !== "string" || body.save.length > MAX_SAVE_CHARS) {
    return c.json<ErrorResponse>({ type: "error", message: "Save is not valid." }, 400);
  }
  let streak = 0;
  try {
    const parsed = JSON.parse(body.save) as { daily?: { streak?: unknown } };
    streak = Number(parsed?.daily?.streak);
  } catch {
    return c.json<ErrorResponse>({ type: "error", message: "Save is not valid." }, 400);
  }
  await redis.set(saveKey(userId), body.save);
  // The list of streaks reads the number straight from the save.
  if (Number.isInteger(streak) && streak >= 0 && streak < 100_000) await redis.zAdd(STREAKS_KEY, { member: userId, score: streak });
  return c.json<SaveResponse>({ type: "saved" });
});

// ---------- the shared alley ----------
// One storage for the whole subreddit. During the day people give and vote; these are only counted.
// The night is worked out the first time anybody shows up on a new calendar day.

const A = CONFIG.alley;
const KEEP_SECONDS = 40 * 86_400; // old days are forgotten after 40 days
const STATE_KEY = "alley:state";
const dayKey = (cal: number) => `alley:day:${cal}`;
const userKey = (cal: number, userId: string) => `alley:day:${cal}:u:${userId}`;

type AlleyState = { cal: number; stock: Record<AlleyKind, number>; held: number; weeks: number; lastWinner: AlleyKind | null; weekHeldOn: number };

const num = (rec: Record<string, string>, field: string) => Number(rec[field] ?? 0) || 0;
const clamp = (n: number) => Math.max(0, Math.min(A.cap, n));

// What today's gifts (minus borrowed water) are worth so far.
function giftsOf(day: Record<string, string>, k: AlleyKind): number {
  const players = Math.max(A.minPlayers, num(day, "players"));
  const net = num(day, `gave_${k}`) - (k === "water" ? num(day, "rescued") : 0);
  return Math.round((net / players) * A.giftScale);
}

// The stored alley, moved forward to today if days have passed.
async function alleyState(today: number): Promise<AlleyState> {
  const raw = await redis.hGetAll(STATE_KEY);
  const st: AlleyState = raw.cal
    ? {
        cal: num(raw, "cal"),
        stock: { water: num(raw, "water"), rice: num(raw, "rice"), gas: num(raw, "gas") },
        held: num(raw, "held"),
        weeks: num(raw, "weeks"),
        lastWinner: (ALLEY_KINDS as string[]).includes(raw.lastWinner ?? "") ? (raw.lastWinner as AlleyKind) : null,
        weekHeldOn: num(raw, "weekHeldOn"),
      }
    : { cal: today, stock: { ...A.start }, held: 0, weeks: 0, lastWinner: null, weekHeldOn: 0 };
  const before = st.cal;
  if (today - st.cal > 30) st.cal = today - 30; // a very long break: only the last month is replayed

  while (st.cal < today) {
    const day = await redis.hGetAll(dayKey(st.cal));
    st.cal++;
    if (num(day, "players") === 0) continue; // nobody was home, nothing was used
    // The vote: most votes wins, a tie goes to whatever the alley has least of.
    const winner = [...ALLEY_KINDS].sort((a, b) => num(day, `vote_${b}`) - num(day, `vote_${a}`) || st.stock[a] - st.stock[b])[0];
    for (const k of ALLEY_KINDS) st.stock[k] = clamp(st.stock[k] + giftsOf(day, k) - A.dailyUse + (k === winner ? A.voteAdds : 0));
    st.lastWinner = winner;
    st.held = ALLEY_KINDS.every((k) => st.stock[k] > 0) ? st.held + 1 : 0;
    if (st.held >= A.weekGoal) {
      st.held = 0;
      st.weeks++;
      st.weekHeldOn = st.cal;
    }
  }

  // Two people arriving at the same moment work out the same numbers, so writing twice does no harm.
  if (!raw.cal || before !== st.cal) {
    await redis.hSet(STATE_KEY, {
      cal: String(st.cal),
      water: String(st.stock.water),
      rice: String(st.stock.rice),
      gas: String(st.stock.gas),
      held: String(st.held),
      weeks: String(st.weeks),
      lastWinner: st.lastWinner ?? "",
      weekHeldOn: String(st.weekHeldOn),
    });
  }
  return st;
}

async function alleyView(userId: string | undefined): Promise<AlleyResponse> {
  const today = calOf(Date.now());
  const st = await alleyState(today);
  const [day, mine] = await Promise.all([redis.hGetAll(dayKey(today)), userId ? redis.hGetAll(userKey(today, userId)) : Promise.resolve({} as Record<string, string>)]);
  const kind = (v: string | undefined) => ((ALLEY_KINDS as string[]).includes(v ?? "") ? (v as AlleyKind) : null);
  const per = (f: (k: AlleyKind) => number) => ({ water: f("water"), rice: f("rice"), gas: f("gas") });
  return {
    type: "alley",
    cal: today,
    stock: per((k) => clamp(st.stock[k] + giftsOf(day, k))),
    players: num(day, "players"),
    tallies: per((k) => Math.max(0, num(day, `vote_${k}`))),
    held: st.held,
    weeks: st.weeks,
    lastWinner: st.lastWinner,
    weekHeldOn: st.weekHeldOn,
    gave: kind(mine.gave),
    vote: kind(mine.vote),
    ...(await leaders(userId)),
  };
}

// The five longest streaks, and where you stand.
async function leaders(userId: string | undefined): Promise<Pick<AlleyResponse, "leaders" | "rank">> {
  const top = (await redis.zRange(STREAKS_KEY, 0, 4, { by: "rank", reverse: true })).filter((t) => t.score > 0);
  const names = await Promise.all(top.map((t) => redis.hGet(NAMES_KEY, t.member)));
  let rank: number | null = null;
  if (userId) {
    const [asc, total, mine] = await Promise.all([redis.zRank(STREAKS_KEY, userId), redis.zCard(STREAKS_KEY), redis.zScore(STREAKS_KEY, userId)]);
    if (asc !== undefined && mine) rank = total - asc;
  }
  return { leaders: top.map((t, i) => ({ name: names[i] ?? "someone", streak: t.score })), rank };
}

// The first thing a player does in the alley each day counts them as one of today's players.
async function countPlayer(today: number, userId: string) {
  if ((await redis.hSetNX(userKey(today, userId), "seen", "1")) === 1) {
    await redis.hIncrBy(dayKey(today), "players", 1);
    await Promise.all([redis.expire(userKey(today, userId), KEEP_SECONDS), redis.expire(dayKey(today), KEEP_SECONDS)]);
  }
}

app.get("/api/alley", async (c) => c.json<AlleyResponse>(await alleyView(context.userId)));

// give = one day of your own supply, once a day. vote = one vote, final. rescue = borrow water.
app.post("/api/alley/:action", async (c) => {
  const { userId } = context;
  if (!userId) return c.json<ErrorResponse>({ type: "error", message: "Log in to join the alley." }, 401);
  const action = c.req.param("action");
  const today = calOf(Date.now());
  await alleyState(today); // make sure last night is settled before today's counting starts

  if (action === "rescue") {
    await countPlayer(today, userId);
    if ((await redis.hSetNX(userKey(today, userId), "rescued", "1")) === 1) await redis.hIncrBy(dayKey(today), "rescued", 1);
    return c.json<AlleyResponse>(await alleyView(userId));
  }

  const body = await c.req.json<AlleyRequest>().catch(() => null);
  const kind = body?.kind;
  if (!kind || !ALLEY_KINDS.includes(kind)) return c.json<ErrorResponse>({ type: "error", message: "Unknown supply." }, 400);

  if (action === "give") {
    await countPlayer(today, userId);
    if ((await redis.hSetNX(userKey(today, userId), "gave", kind)) === 1) await redis.hIncrBy(dayKey(today), `gave_${kind}`, 1);
  } else if (action === "vote") {
    await countPlayer(today, userId);
    // One vote a day and it cannot be changed (voting with the majority pays a bonus).
    if ((await redis.hSetNX(userKey(today, userId), "vote", kind)) === 1) await redis.hIncrBy(dayKey(today), `vote_${kind}`, 1);
  } else {
    return c.json<ErrorResponse>({ type: "error", message: "Unknown action." }, 404);
  }
  return c.json<AlleyResponse>(await alleyView(userId));
});

// ---------- the old man at the door ----------
// He knocks on the same days for everyone. Each player's answer is counted once a day, so the game can say
// how many people in the alley let him in. (Not counted as one of the alley's players: that would thin out the gifts.)
app.post("/api/door", async (c) => {
  const { userId } = context;
  if (!userId) return c.json<ErrorResponse>({ type: "error", message: "Log in to answer the door." }, 401);
  const body = await c.req.json<DoorRequest>().catch(() => null);
  const answer = body?.answer;
  if (answer !== "in" && answer !== "no") return c.json<ErrorResponse>({ type: "error", message: "Unknown answer." }, 400);
  const today = calOf(Date.now());
  if ((await redis.hSetNX(userKey(today, userId), "door", answer)) === 1) {
    await Promise.all([redis.hIncrBy(dayKey(today), "door_answered", 1), answer === "in" ? redis.hIncrBy(dayKey(today), "door_in", 1) : Promise.resolve(0)]);
    await Promise.all([redis.expire(userKey(today, userId), KEEP_SECONDS), redis.expire(dayKey(today), KEEP_SECONDS)]);
  }
  const day = await redis.hGetAll(dayKey(today));
  return c.json<DoorResponse>({ type: "door", invited: num(day, "door_in"), answered: num(day, "door_answered") });
});

// ---------- how the alley did today ----------
// Each player's score is counted once a day, when they finish the day. The card of the day then says how the
// whole alley did: the average score and how many had a perfect day.
async function dayView(today: number): Promise<DayResponse> {
  const day = await redis.hGetAll(dayKey(today));
  const players = num(day, "done");
  return { type: "day", players, average: players ? Math.round(num(day, "score_sum") / players) : 0, perfect: players ? Math.round((num(day, "score_100") / players) * 100) : 0 };
}
app.get("/api/day", async (c) => c.json<DayResponse>(await dayView(calOf(Date.now()))));
app.post("/api/day", async (c) => {
  const { userId } = context;
  if (!userId) return c.json<ErrorResponse>({ type: "error", message: "Log in to count your day." }, 401);
  const body = await c.req.json<DayRequest>().catch(() => null);
  const score = body?.score;
  if (typeof score !== "number" || !Number.isInteger(score) || score < 0 || score > 100) return c.json<ErrorResponse>({ type: "error", message: "Score is not valid." }, 400);
  const today = calOf(Date.now());
  if ((await redis.hSetNX(userKey(today, userId), "score", String(score))) === 1) {
    await Promise.all([redis.hIncrBy(dayKey(today), "done", 1), redis.hIncrBy(dayKey(today), "score_sum", score), score >= 100 ? redis.hIncrBy(dayKey(today), "score_100", 1) : Promise.resolve(0)]);
    await Promise.all([redis.expire(userKey(today, userId), KEEP_SECONDS), redis.expire(dayKey(today), KEEP_SECONDS)]);
  }
  return c.json<DayResponse>(await dayView(today));
});

// ---------- achievements ----------
// How many players have each level of each achievement, so the game can say how rare one is.
// A player sends every level they hold; each is counted once per player, however often it is sent.
const FEATS_KEY = "feats"; // "perfect:2" -> how many players have it; "players" -> how many players sent theirs
const featsOf = (userId: string) => `feats:${userId}`;
const FEAT_KEYS = new Set(ACHIEVEMENTS.flatMap((a) => a.goals.map((_, i) => tierKey(a.id, i + 1))));
app.post("/api/feats", async (c) => {
  const { userId } = context;
  if (!userId) return c.json<ErrorResponse>({ type: "error", message: "Log in to see the achievements of the alley." }, 401);
  const body = await c.req.json<FeatsRequest>().catch(() => null);
  if (!body || !Array.isArray(body.held) || body.held.length > FEAT_KEYS.size) return c.json<ErrorResponse>({ type: "error", message: "Achievements are not valid." }, 400);
  const held = [...new Set(body.held)].filter((k) => typeof k === "string" && FEAT_KEYS.has(k));
  for (const key of ["players", ...held]) {
    if ((await redis.hSetNX(featsOf(userId), key, "1")) === 1) await redis.hIncrBy(FEATS_KEY, key, 1);
  }
  const all = await redis.hGetAll(FEATS_KEY);
  const counts: Record<string, number> = {};
  for (const k of FEAT_KEYS) if (all[k]) counts[k] = Number(all[k]) || 0;
  return c.json<FeatsResponse>({ type: "feats", players: Number(all.players) || 0, counts });
});

// ---------- sharing ----------

// Posts the card of the day as a reply to the pinned scores comment, from the player's own account.
// Only when the player taps "Share as a comment", and at most once a day.
app.post("/api/share", async (c) => {
  const { userId, postId } = context;
  if (!userId || !postId) return c.json<ErrorResponse>({ type: "error", message: "Open the game in a post to share." }, 401);
  const b = await c.req.json<ShareRequest>().catch(() => null);
  const ok = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
  if (!b || !ok(b.day, 100_000) || !ok(b.score, 100) || !ok(b.streak, 100_000) || !Array.isArray(b.parts) || b.parts.length > SCORE_LABELS.length) {
    return c.json<ErrorResponse>({ type: "error", message: "Result is not valid." }, 400);
  }
  const today = calOf(Date.now());
  if ((await redis.hSetNX(userKey(today, userId), "shared", "1")) !== 1) return c.json<ShareResponse>({ type: "shared", already: true });
  // The text is put together here, so the game can only ever post a result, never free text.
  // The kitchen picture: at most 12 rows of 6 known colour codes, anything else is dropped.
  const grid = Array.isArray(b.grid) && b.grid.length <= 12 ? b.grid.filter((r) => Array.isArray(r) && r.length <= 6 && r.every((c) => ok(c, 7))) : [];
  const text = shareText(today, b.day, b.score, b.parts.map(Boolean), b.streak, "  \n", grid);
  try {
    await reddit.submitComment({ id: (await scoresThread(postId)) as `t1_${string}`, text, runAs: "USER" });
  } catch (error) {
    console.error(`Error sharing: ${error}`);
    await redis.hDel(userKey(today, userId), ["shared"]); // let them try again
    return c.json<ErrorResponse>({ type: "error", message: "Could not post the comment." }, 500);
  }
  return c.json<ShareResponse>({ type: "shared", already: false });
});

// ---------- the tip jar ----------

// A player left a tip with Reddit Gold (products.json). Reddit calls this once the Gold is paid.
// The thank-you is a flair in this subreddit. The tip is already paid by now, so a flair that cannot be set
// is only logged: the order still counts, and the player is remembered as a supporter.
const isTip = (order: PaymentHandlerRequest) => order.products.some((p) => TIPS.some((tip) => tip.sku === p.sku));

app.post("/internal/payments/fulfill", async (c) => {
  const order = await c.req.json<PaymentHandlerRequest>();
  if (!isTip(order)) return c.json<PaymentHandlerResponse>({ success: false, reason: "Unknown product" });
  const { userId, subredditName } = context;
  if (userId) await redis.hIncrBy(SUPPORTERS_KEY, userId, 1);
  try {
    const username = await reddit.getCurrentUsername();
    if (username && subredditName) await reddit.setUserFlair({ subredditName, username, text: SUPPORTER_FLAIR, backgroundColor: "#E0433F", textColor: "light" });
    else console.error(`Tip ${order.id}: no user or subreddit for the flair`);
  } catch (error) {
    console.error(`Tip ${order.id}: could not set the flair: ${error}`);
  }
  return c.json<PaymentHandlerResponse>({ success: true });
});

// Reddit gave the Gold back (a dispute or a refund). The last tip taken back also takes the flair back.
app.post("/internal/payments/refund", async (c) => {
  const order = await c.req.json<PaymentHandlerRequest>();
  if (!isTip(order)) return c.json<PaymentHandlerResponse>({ success: true });
  const { userId, subredditName } = context;
  if (!userId || (await redis.hIncrBy(SUPPORTERS_KEY, userId, -1)) > 0) return c.json<PaymentHandlerResponse>({ success: true });
  await redis.hDel(SUPPORTERS_KEY, [userId]);
  try {
    const username = await reddit.getCurrentUsername();
    if (username && subredditName) await reddit.removeUserFlair(subredditName, username);
  } catch (error) {
    console.error(`Refund ${order.id}: could not remove the flair: ${error}`);
  }
  return c.json<PaymentHandlerResponse>({ success: true });
});

// Every morning of the game's calendar: one new post for the day. Listed under "scheduler" in devvit.json.
app.post("/internal/scheduler/daily-post", async (c) => {
  const today = calOf(Date.now());
  try {
    if ((await redis.hSetNX("posts", String(today), "1")) === 1) await createPost();
    return c.json({ status: "success" });
  } catch (error) {
    console.error(`Error creating the daily post: ${error}`);
    await redis.hDel("posts", [String(today)]);
    return c.json({ status: "error" }, 400);
  }
});

// A moderator picks "Create a new Hẻm post" in the subreddit menu.
app.post("/internal/menu/post-create", async (c) => {
  try {
    const post = await createPost();
    return c.json<UiResponse>({ navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}` });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: "Failed to create post" }, 400);
  }
});

// The app was just installed in a subreddit: make the first post.
app.post("/internal/triggers/on-app-install", async (c) => {
  try {
    const post = await createPost();
    return c.json<TriggerResponse>({ status: "success", message: `Post created in r/${context.subredditName} with id ${post.id}` });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>({ status: "error", message: "Failed to create post" }, 400);
  }
});

serve({ fetch: app.fetch, createServer, port: getServerPort() });
