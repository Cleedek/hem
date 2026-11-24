// Sound effects and music made in code (no audio files), so nothing has to be downloaded.
// The one exception is the street outside (the ambiance): real recordings, loaded only while it is on.
import streetUrl from "./sounds/street.m4a?url";
import roosterUrl from "./sounds/rooster.m4a?url";
import banhbaoUrl from "./sounds/vendor-banhbao.m4a?url";
import banhchungUrl from "./sounds/vendor-banhchung.m4a?url";

let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
}

// How loud the sound effects and the music are, each from 0 (off) to 1.
let sfxVol = 1;
let musicVol = 0.6;
export function setSfxVolume(v: number) {
  sfxVol = Math.max(0, Math.min(1, v));
  muted = sfxVol <= 0;
}
export const sfxVolume = () => sfxVol;
export function setMusicVolume(v: number) {
  musicVol = Math.max(0, Math.min(1, v));
  setMusic(musicVol > 0);
  if (ctx && musicOut && musicVol > 0) musicOut.gain.setTargetAtTime(musicVol * 1.6, ctx.currentTime, 0.1);
}
export const musicVolume = () => musicVol;
export function isMuted() {
  return muted;
}

function context(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}
// Silence everything the moment the game is hidden (scrolled away, another tab, the phone locked), as Reddit asks,
// and carry on where it was when the game comes back. Loops already playing would otherwise keep going.
document.addEventListener("visibilitychange", () => {
  if (!ctx) return;
  if (document.hidden) void ctx.suspend();
  else void ctx.resume();
});

function audio(): AudioContext | null {
  return muted ? null : context();
}

// A volume knob that starts at silence. A new knob starts at full volume, and a sound can begin a fraction
// of a sample before its first scheduled volume applies: one sample at full volume is a sharp click
// in the speaker (it was loudest in the lo-fi drums and vinyl crackle). Starting at 0 removes it.
function quiet(c: BaseAudioContext): GainNode {
  const g = c.createGain();
  g.gain.value = 0;
  return g;
}

// ---------- music ----------
// Music made in code, in eight moods (piano, spa, four beats, lofi, arcade). It has its own switch, separate from the sound effects.

let musicOn = false;
let musicTimer = 0;
let musicOut: GainNode | null = null;
let beat = 0;


function pianoNote(c: AudioContext, out: AudioNode, freq: number, at: number, gain: number, dur: number) {
  // A warm piano: a quick hammer, a few overtones that die away faster than the note itself.
  for (const [mult, share] of [[1, 1], [2, 0.34], [3, 0.12], [4, 0.05]] as const) {
    const osc = c.createOscillator();
    const g = quiet(c);
    osc.frequency.value = freq * mult * (mult === 2 ? 1.0015 : 1);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain * share, at + 0.006);
    g.gain.exponentialRampToValueAtTime(gain * share * 0.45, at + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur / Math.sqrt(mult));
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + dur / Math.sqrt(mult) + 0.05);
  }
}

// The moods to pick from in the menu. Each one schedules a little ahead and says when to come back.
export type MusicStyle = "piano" | "spa" | "beat" | "house" | "twostep" | "boombap" | "lofi" | "arcade";
export const MUSIC_STYLES: MusicStyle[] = ["lofi", "beat", "piano", "spa", "arcade", "house", "twostep", "boombap"];
let style: MusicStyle = "lofi"; // the default
let nextAt = 0; // when the next bar of the beat starts, in audio time
export function setMusicStyle(m: string | null | undefined) {
  const want = MUSIC_STYLES.includes(m as MusicStyle) ? (m as MusicStyle) : "lofi";
  if (want === style) return;
  style = want;
  nextAt = 0;
  if (musicOn) {
    // Let what is ringing fade, then start the new mood straight away.
    clearTimeout(musicTimer);
    if (ctx && musicOut) {
      // Fade the old mood out over a moment instead of cutting it (a cut is a click too).
      const old = musicOut;
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      window.setTimeout(() => old.disconnect(), 400);
      musicOut = null;
    }
    musicStep();
  }
}
export const musicStyle = () => style;

// The piano: a jazz lounge trio feel. A swung walking bass, short chord jabs, a soft ride and brushes, and a relaxed tune
// over a ii-V-I in C (Dm7, G7, Cmaj7, with an A7 to lead back round). Eight bars, then it starts again.
const midi = (m: number) => 440 * 2 ** ((m - 69) / 12);
// Each bar: the chord (played without its root, the way a jazz pianist does), the four walking bass notes, and the tune
// as [eighth it starts on, note, length in eighths].
const JAZZ: { chord: number[]; bass: number[]; tune: [number, number, number][] }[] = [
  { chord: [53, 57, 60, 64], bass: [38, 41, 45, 44], tune: [[0, 69, 1], [1, 72, 1], [2, 76, 2], [4, 74, 1], [5, 72, 1], [6, 69, 2]] },
  { chord: [53, 57, 59, 64], bass: [43, 38, 41, 37], tune: [[0, 71, 3], [3, 74, 1], [4, 77, 1], [5, 76, 1], [6, 74, 2]] },
  { chord: [52, 55, 59, 62], bass: [36, 40, 43, 46], tune: [[0, 76, 6], [6, 79, 1], [7, 76, 1]] },
  { chord: [55, 58, 61, 65], bass: [45, 49, 52, 39], tune: [[0, 73, 2], [2, 76, 1], [3, 79, 1], [4, 77, 2], [6, 76, 2]] },
  { chord: [53, 57, 60, 64], bass: [38, 41, 45, 44], tune: [[0, 74, 1], [1, 77, 1], [2, 81, 3], [5, 79, 1], [6, 77, 2]] },
  { chord: [53, 57, 59, 64], bass: [43, 38, 41, 37], tune: [[0, 76, 1], [1, 74, 1], [2, 71, 2], [4, 67, 2], [6, 69, 1], [7, 71, 1]] },
  { chord: [52, 55, 59, 62], bass: [36, 40, 43, 45], tune: [[0, 72, 2], [2, 76, 2], [4, 79, 2], [6, 83, 2]] },
  { chord: [52, 55, 59, 62], bass: [36, 43, 40, 39], tune: [[0, 81, 4], [4, 79, 4]] },
];
function pianoStep(c: AudioContext, out: AudioNode): number {
  const quarter = 60 / 104; // 104 beats a minute
  const eighth = quarter / 2;
  const swing = eighth / 3; // every second eighth comes a third late: the swing
  const at = (slot: number) => nextAt + slot * eighth + (slot % 2 ? swing : 0);
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const bar = JAZZ[beat % JAZZ.length];
  bar.bass.forEach((m, k) => pianoNote(c, out, midi(m), nextAt + k * quarter, 0.055, quarter * 1.1));
  for (const slot of [0, 3]) for (const m of bar.chord) pianoNote(c, out, midi(m), at(slot) + 0.006, 0.014, 0.35);
  for (const slot of [0, 2, 3, 4, 6, 7]) hat(c, out, at(slot), slot % 2 ? 0.005 : 0.008);
  for (const slot of [2, 6]) brush(c, out, at(slot), 0.012);
  for (const [slot, m, len] of bar.tune) pianoNote(c, out, midi(m), at(slot), 0.045, len * eighth + 0.4);
  nextAt += quarter * 4;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// A plucked zither, like the Vietnamese đàn tranh: a bright quick start and a long ring, and the note slides
// up into its pitch the way a player presses the string. Long notes get a little vibrato.
function zither(c: AudioContext, out: AudioNode, freq: number, at: number, gain: number, dur: number) {
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(3600, at);
  lp.frequency.exponentialRampToValueAtTime(1400, at + dur);
  lp.connect(out);
  for (const [mult, share, type] of [[1, 1, "triangle"], [2, 0.25, "sine"], [3, 0.08, "sine"]] as const) {
    const osc = c.createOscillator();
    const g = quiet(c);
    osc.type = type;
    const f = freq * mult;
    osc.frequency.setValueAtTime(f * 0.972, at); // half a step under, then up into the note
    osc.frequency.exponentialRampToValueAtTime(f, at + 0.07);
    if (dur > 1) {
      const lfo = c.createOscillator();
      const depth = quiet(c);
      lfo.frequency.value = 5.2;
      depth.gain.setValueAtTime(0, at);
      depth.gain.linearRampToValueAtTime(f * 0.006, at + 0.5);
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(at);
      lfo.stop(at + dur + 0.05);
    }
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain * share, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur / mult);
    osc.connect(g).connect(lp);
    osc.start(at);
    osc.stop(at + dur / mult + 0.05);
  }
}
// The spa: a bamboo garden in A minor's five-note scale (A C D E G). A low kalimba pattern, soft wood clicks,
// a low zither string, and a zither tune answering on top.
const KALIMBA_A = [57, 64, 60, 64, 57, 64, 62, 64];
const KALIMBA_G = [55, 62, 60, 62, 55, 62, 64, 62];
const SPA_BARS: { kalimba: number[]; root: number; tune: [number, number, number][] }[] = [
  { kalimba: KALIMBA_A, root: 45, tune: [[0, 76, 2], [2, 74, 1], [3, 72, 1], [4, 69, 4]] },
  { kalimba: KALIMBA_A, root: 45, tune: [[2, 72, 2], [4, 74, 2], [6, 76, 2]] },
  { kalimba: KALIMBA_G, root: 43, tune: [[0, 79, 2], [2, 76, 2], [4, 74, 4]] },
  { kalimba: KALIMBA_G, root: 43, tune: [[0, 72, 2], [2, 74, 2], [4, 69, 4]] },
];
// A short pure tone that fades out: the base of the kalimba and the wood block.
function ping(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, type: OscillatorType = "sine") {
  const osc = c.createOscillator();
  const g = quiet(c);
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}
// A kalimba (thumb piano): a soft round note with a quick metallic tick on top.
function kalimba(c: AudioContext, out: AudioNode, freq: number, at: number, gain: number, dur: number) {
  ping(c, out, freq, at, dur, gain);
  ping(c, out, freq * 5.4, at, 0.09, gain * 0.25);
  ping(c, out, freq * 2, at, dur * 0.3, gain * 0.12);
}
function woodblock(c: AudioContext, out: AudioNode, at: number, gain: number) {
  ping(c, out, 1150, at, 0.05, gain, "triangle");
  ping(c, out, 2415, at, 0.02, gain * 0.3);
}
function spaStep(c: AudioContext, out: AudioNode): number {
  const eighth = 60 / 92 / 2; // 92 beats a minute
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const bar = SPA_BARS[beat % SPA_BARS.length];
  bar.kalimba.forEach((m, i) => kalimba(c, out, midi(m), nextAt + i * eighth, i % 4 === 0 ? 0.03 : 0.02, 0.7));
  for (const i of [3, 6]) woodblock(c, out, nextAt + i * eighth, 0.012);
  zither(c, out, midi(bar.root), nextAt, 0.04, eighth * 7);
  for (const [i, m, len] of bar.tune) zither(c, out, midi(m), nextAt + i * eighth, 0.032, Math.max(0.4, len * eighth * 1.5));
  nextAt += eighth * 8;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// The beat: a kick on every quarter, ticks in between, a rolling bass and a short pluck line.
let noise: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noise || noise.sampleRate !== c.sampleRate) {
    noise = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate); // long enough for an open hat or a clap
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noise;
}
function hat(c: AudioContext, out: AudioNode, at: number, gain: number) {
  noiseBuffer(c);
  const src = c.createBufferSource();
  const hp = c.createBiquadFilter();
  const g = quiet(c);
  src.buffer = noise;
  hp.type = "highpass";
  hp.frequency.value = 7000;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  src.connect(hp).connect(g).connect(out);
  src.start(at);
  src.stop(at + 0.06);
}
function kick(c: AudioContext, out: AudioNode, at: number, gain = 0.12) {
  const osc = c.createOscillator();
  const g = quiet(c);
  osc.frequency.setValueAtTime(140, at);
  osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + 0.32);
}
function synth(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, bright: number) {
  const osc = c.createOscillator();
  const lp = c.createBiquadFilter();
  const g = quiet(c);
  osc.type = "sawtooth";
  osc.frequency.value = freq;
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(bright, at);
  lp.frequency.exponentialRampToValueAtTime(Math.max(120, bright / 4), at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(lp).connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}
const BEAT_ROOTS = [55, 55, 43.65, 49]; // A, A, F, G: one per bar
const PLUCK = [440, 523.25, 659.25, 587.33, 523.25, 440, 392, 329.63];
function beatStep(c: AudioContext, out: AudioNode): number {
  const sixteenth = 60 / 122 / 4; // 122 beats a minute
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const bar = beat % BEAT_ROOTS.length;
  const root = BEAT_ROOTS[bar];
  // Every fourth bar the kick rests for a moment, so it breathes.
  const quiet = beat % 8 === 7;
  for (let i = 0; i < 16; i++) {
    const at = nextAt + i * sixteenth;
    if (i % 4 === 0 && !(quiet && i >= 8)) kick(c, out, at);
    if (i % 4 === 2) hat(c, out, at, 0.016); // one soft tick between the kicks, not a fast metronome
    if (i % 4 === 2) synth(c, out, root * 2, at, sixteenth * 1.6, 0.05, 900);
    if (i % 4 === 3) synth(c, out, root * 2, at, sixteenth * 0.9, 0.03, 700);
    if (beat % 2 === 1 && i % 3 === 0) synth(c, out, PLUCK[(i / 3 + bar) % PLUCK.length], at, 0.18, 0.018, 2600);
  }
  nextAt += sixteenth * 16;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// House: a steady deep-house groove in A minor. Kick on every beat, an open hat on the off-beat, a clap, chord stabs.
const HOUSE: { chord: number[]; root: number }[] = [
  { chord: [57, 60, 64, 67], root: 45 }, // A minor 7
  { chord: [57, 60, 64, 67], root: 45 },
  { chord: [57, 60, 62, 65], root: 38 }, // D minor 7
  { chord: [55, 59, 62, 64], root: 40 }, // E minor 7
];
function houseStep(c: AudioContext, out: AudioNode): number {
  const sixteenth = 60 / 122 / 4; // 122 beats a minute
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const bar = HOUSE[beat % HOUSE.length];
  for (let i = 0; i < 16; i++) {
    const at = nextAt + i * sixteenth;
    if (i % 4 === 0) kick(c, out, at, 0.11);
    if (i % 4 === 2) {
      openHat(c, out, at, 0.016);
      synth(c, out, midi(bar.root), at, sixteenth * 1.8, 0.05, 500);
    } else hat(c, out, at, 0.004);
    if (i === 4 || i === 12) clap(c, out, at, 0.03);
  }
  for (const i of beat % 2 ? [3, 6, 10] : [3, 10]) for (const m of bar.chord) synth(c, out, midi(m), nextAt + i * sixteenth, 0.22, 0.009, 2200);
  nextAt += sixteenth * 16;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// Two-step: a skippy UK garage shuffle in E flat, a bass that wobbles in time and short chords.
const TWOSTEP: { chord: number[]; root: number }[] = [
  { chord: [55, 58, 62, 63], root: 39 }, // E flat major 7
  { chord: [55, 58, 60, 63], root: 36 }, // C minor 7
  { chord: [56, 60, 63, 65], root: 41 }, // F minor 7
  { chord: [56, 58, 62, 65], root: 34 }, // B flat 7
];
// A saw bass whose filter opens and closes in time with the music.
function wobble(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, rate: number) {
  const osc = c.createOscillator();
  const lp = c.createBiquadFilter();
  const g = quiet(c);
  const lfo = c.createOscillator();
  const depth = c.createGain();
  osc.type = "sawtooth";
  osc.frequency.value = freq;
  lp.type = "lowpass";
  lp.frequency.value = 420;
  lp.Q.value = 6;
  lfo.frequency.value = rate;
  depth.gain.value = 300;
  lfo.connect(depth).connect(lp.frequency);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.01);
  g.gain.setValueAtTime(gain, at + dur * 0.8);
  g.gain.linearRampToValueAtTime(0, at + dur);
  osc.connect(lp).connect(g).connect(out);
  osc.start(at);
  lfo.start(at);
  osc.stop(at + dur + 0.02);
  lfo.stop(at + dur + 0.02);
}
function twostepStep(c: AudioContext, out: AudioNode): number {
  const sixteenth = 60 / 132 / 4; // 132 beats a minute
  const at = (i: number) => nextAt + i * sixteenth + (i % 2 ? sixteenth * 0.33 : 0); // the shuffle
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const bar = TWOSTEP[beat % TWOSTEP.length];
  for (let i = 0; i < 16; i++) {
    if (i === 0 || i === 10 || (i === 7 && beat % 2)) kick(c, out, at(i), 0.11);
    if (i === 4 || i === 12) snare(c, out, at(i), 0.04, 0.1, 2000);
    if (i % 4 === 2) hat(c, out, at(i), 0.014);
    else if (i % 2) hat(c, out, at(i), 0.006);
  }
  wobble(c, out, midi(bar.root), at(0), sixteenth * 7, 0.035, 132 / 60);
  wobble(c, out, midi(bar.root + 12), at(10), sixteenth * 5, 0.025, 132 / 30);
  for (const i of [3, 9]) for (const m of bar.chord) keys(c, out, midi(m), at(i), sixteenth * 2.5, 0.012);
  nextAt += sixteenth * 16;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// Boom bap: a laid-back hip-hop beat in C minor, dusty piano chords, a deep bass and a little riff every other bar.
const BOOMBAP: { chord: number[]; root: number }[] = [
  { chord: [55, 58, 60, 63], root: 36 }, // C minor 7
  { chord: [55, 56, 60, 63], root: 32 }, // A flat major 7
  { chord: [53, 56, 60, 63], root: 41 }, // F minor 7
  { chord: [53, 55, 59, 62], root: 43 }, // G 7
];
const BOOMBAP_RIFFS: [number, number, number][][] = [
  [[0, 75, 2], [3, 74, 2], [6, 72, 3], [10, 67, 4]],
  [[0, 72, 2], [3, 75, 2], [6, 79, 2], [10, 77, 3], [13, 74, 2]],
];
function boombapStep(c: AudioContext, out: AudioNode): number {
  const sixteenth = 60 / 90 / 4; // 90 beats a minute
  const at = (i: number) => nextAt + i * sixteenth + (i % 2 ? sixteenth * 0.25 : 0); // a lazy swing
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const bar = BOOMBAP[beat % BOOMBAP.length];
  for (let i = 0; i < 16; i++) {
    if (i === 0 || i === 7 || i === 10) kick(c, out, at(i));
    if (i === 4 || i === 12) snare(c, out, at(i), 0.045, 0.12);
    if (i % 2 === 0) hat(c, out, at(i), i % 4 ? 0.008 : 0.013);
  }
  synth(c, out, midi(bar.root), at(0), sixteenth * 5, 0.055, 380);
  synth(c, out, midi(bar.root), at(7), sixteenth * 2, 0.04, 380);
  synth(c, out, midi(bar.root), at(10), sixteenth * 4, 0.05, 380);
  bar.chord.forEach((m, k) => {
    keys(c, out, midi(m), at(0) + k * 0.015, sixteenth * 7, 0.016);
    keys(c, out, midi(m), at(6) + k * 0.015, sixteenth * 3, 0.01);
  });
  if (beat % 2) for (const [i, m, len] of BOOMBAP_RIFFS[Math.floor(beat / 2) % 2]) pianoNote(c, out, midi(m), at(i), 0.028, len * sixteenth + 0.3);
  nextAt += sixteenth * 16;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// Lo-fi: a slow, lazy groove. Soft kick and snare with a swing, warm electric piano chords, a little vinyl hiss.
const LOFI_CHORDS = [
  [220, 261.63, 329.63, 392], // A minor 7
  [174.61, 220, 261.63, 329.63], // F major 7
  [196, 246.94, 293.66, 349.23], // G 7
  [164.81, 207.65, 246.94, 293.66], // E 7
];
function keys(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number) {
  // A rounded electric piano: a sine with a gentle wobble and a soft bell on top.
  for (const [mult, share] of [[1, 1], [2, 0.18]] as const) {
    const osc = c.createOscillator();
    const g = quiet(c);
    const lfo = c.createOscillator();
    const depth = c.createGain();
    osc.frequency.value = freq * mult;
    lfo.frequency.value = 4.5;
    depth.gain.value = freq * mult * 0.004;
    lfo.connect(depth).connect(osc.frequency);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain * share, at + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(out);
    osc.start(at);
    lfo.start(at);
    osc.stop(at + dur + 0.05);
    lfo.stop(at + dur + 0.05);
  }
}
function snare(c: AudioContext, out: AudioNode, at: number, gain: number, decay = 0.09, freq = 1800) {
  noiseHit(c, out, at, "bandpass", freq, 1, gain, 0.002, decay);
}
// A short burst of filtered noise: the base of the hats, snares, claps and brushes.
function noiseHit(c: AudioContext, out: AudioNode, at: number, type: BiquadFilterType, freq: number, q: number, gain: number, attack: number, decay: number) {
  const src = c.createBufferSource();
  const f = c.createBiquadFilter();
  const g = quiet(c);
  src.buffer = noiseBuffer(c);
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  src.connect(f).connect(g).connect(out);
  src.start(at);
  src.stop(at + attack + decay + 0.03);
}
const openHat = (c: AudioContext, out: AudioNode, at: number, gain: number) => noiseHit(c, out, at, "highpass", 8000, 1, gain, 0.002, 0.18);
const brush = (c: AudioContext, out: AudioNode, at: number, gain: number) => noiseHit(c, out, at, "bandpass", 4000, 0.6, gain, 0.01, 0.09);
function clap(c: AudioContext, out: AudioNode, at: number, gain: number) {
  // Three quick bursts, the last one rings: hands that do not quite clap together.
  for (let k = 0; k < 3; k++) noiseHit(c, out, at + k * 0.011, "bandpass", 1500, 1.2, gain * (k === 2 ? 1 : 0.6), 0.002, k === 2 ? 0.13 : 0.01);
}
function lofiStep(c: AudioContext, out: AudioNode): number {
  const eighth = 60 / 78 / 2; // 78 beats a minute
  const swing = eighth * 0.18; // every second eighth comes a little late
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const chord = LOFI_CHORDS[beat % LOFI_CHORDS.length];
  for (let i = 0; i < 8; i++) {
    const at = nextAt + i * eighth + (i % 2 ? swing : 0);
    if (i === 0 || i === 5) kick(c, out, at);
    if (i === 2 || i === 6) snare(c, out, at, 0.035);
    hat(c, out, at, i % 2 ? 0.008 : 0.014);
  }
  // The chord, slightly rolled like a lazy hand, and once more softly in the second half.
  chord.forEach((f, k) => keys(c, out, f, nextAt + k * 0.025, eighth * 7, 0.022));
  chord.slice(1).forEach((f, k) => keys(c, out, f * 2, nextAt + eighth * 5 + swing + k * 0.02, eighth * 2.5, 0.009));
  synth(c, out, chord[0] / 2, nextAt, eighth * 3, 0.04, 300);
  synth(c, out, chord[0] / 2, nextAt + eighth * 4, eighth * 2.5, 0.03, 300);
  // Vinyl: a few random clicks.
  for (let k = 0; k < 3; k++) hat(c, out, nextAt + Math.random() * eighth * 8, 0.006);
  nextAt += eighth * 8;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// Arcade: "ninja dash", a fast, sneaky tune in the Japanese hirajoshi scale (E F# G B C) on a thin pulse wave,
// like an old console, over a driving bass.
let pulse12: { ctx: BaseAudioContext; wave: PeriodicWave } | null = null;
function pulseWave(c: AudioContext): PeriodicWave {
  // A square wave that is "on" only an eighth of the time: thinner and more nasal than a plain square.
  if (pulse12?.ctx !== c) {
    const n = 48;
    const real = new Float32Array(n);
    for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(Math.PI * k * 0.125);
    pulse12 = { ctx: c, wave: c.createPeriodicWave(real, new Float32Array(n)) };
  }
  return pulse12.wave;
}
function chip(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, type: OscillatorType | "pulse" = "square") {
  const osc = c.createOscillator();
  const g = quiet(c);
  if (type === "pulse") osc.setPeriodicWave(pulseWave(c));
  else osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.003);
  g.gain.setValueAtTime(gain, at + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}
// One bar per row, eight eighths each, 0 = rest. The last bar climbs up before it starts again.
const NINJA_TUNE = [
  [76, 0, 79, 78, 76, 71, 72, 71],
  [76, 0, 79, 83, 84, 83, 79, 78],
  [79, 78, 76, 72, 71, 72, 76, 0],
  [71, 72, 71, 67, 66, 67, 64, 0],
  [76, 0, 79, 78, 76, 71, 72, 71],
  [76, 0, 79, 83, 84, 83, 79, 78],
  [79, 78, 76, 72, 71, 72, 76, 0],
  [76, 78, 79, 83, 84, 0, 88, 0],
];
const NINJA_BASS = [28, 28, 24, 23]; // E, E, C, B
function arcadeStep(c: AudioContext, out: AudioNode): number {
  const eighth = 60 / 156 / 2; // 156 beats a minute
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const tune = NINJA_TUNE[beat % NINJA_TUNE.length];
  const root = NINJA_BASS[beat % NINJA_BASS.length];
  for (let i = 0; i < 8; i++) {
    const at = nextAt + i * eighth;
    if (tune[i]) chip(c, out, midi(tune[i]), at, eighth * 0.8, 0.012, "pulse");
    chip(c, out, midi(root + (i % 2 ? 12 : 0)), at, eighth * 0.6, 0.035, "triangle"); // the bass jumps an octave
    if (i === 0 || i === 4) kick(c, out, at, 0.08);
    if (i === 2 || i === 6) snare(c, out, at, 0.025, 0.05, 3200);
    else hat(c, out, at, 0.007);
  }
  nextAt += eighth * 8;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

function musicStep() {
  if (!musicOn) return;
  const c = context();
  let wait = 1500;
  // Nothing is queued while the page is hidden or sound is not allowed yet, so notes never pile up.
  if (c && c.state === "running" && !document.hidden) {
    if (!musicOut) {
      musicOut = quiet(c);
      musicOut.connect(c.destination);
    }
    musicOut.gain.setTargetAtTime(musicVol * 1.6, c.currentTime, 0.4);
    const steps = { piano: pianoStep, spa: spaStep, beat: beatStep, house: houseStep, twostep: twostepStep, boombap: boombapStep, lofi: lofiStep, arcade: arcadeStep };
    wait = steps[style](c, musicOut);
  } else nextAt = 0;
  musicTimer = window.setTimeout(musicStep, wait);
}

export function setMusic(on: boolean) {
  if (on === musicOn) return;
  musicOn = on;
  clearTimeout(musicTimer);
  if (on) musicStep();
  else if (ctx && musicOut) musicOut.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
}
export function isMusic() {
  return musicOn;
}

interface ToneOpts {
  type?: OscillatorType;
  dur?: number;
  gain?: number;
  at?: number;
  slideTo?: number;
}

function tone(freq: number, { type = "sine", dur = 0.2, gain = 0.2, at = 0, slideTo }: ToneOpts = {}) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + at;
  const osc = c.createOscillator();
  const g = quiet(c);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * sfxVol), t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// ---------- the street outside ----------
// The Vietnam ambiance: real street recordings from Hanoi and Saigon, looped so they play forever (credits in sounds/CREDITS.md).
// It has its own switch and plays under any music, or alone. Now and then a rooster crows, and some days a street vendor
// rolls past with a loudspeaker. Nothing plays and no time counts while the page is hidden.
const VENDORS = { banhbao: banhbaoUrl, banhchung: banhchungUrl } as const;
export type Vendor = keyof typeof VENDORS;
export const VENDOR_IDS = Object.keys(VENDORS) as Vendor[];

let ambOn = false;
let ambTimer = 0;
let ambOut: GainNode | null = null;
let ambBed: AudioBufferSourceNode | null = null;
let heard = 0; // seconds of street heard so far: the rooster and the vendors are timed by it
let lastTick = 0;
let nextRooster = 0;
let nextVendor = Infinity;
let vendorsToday: Vendor[] = []; // who may come by: one vendor on some days of the daily game, any of them in solo
let solo = false;
const between = (a: number, b: number) => a + Math.random() * (b - a);

// Each recording is loaded once, the first time it is needed.
const loaded = new Map<string, Promise<AudioBuffer | null>>();
function load(c: AudioContext, url: string): Promise<AudioBuffer | null> {
  let p = loaded.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((b) => c.decodeAudioData(b))
      .catch(() => {
        loaded.delete(url); // try again later
        return null;
      });
    loaded.set(url, p);
  }
  return p;
}

// Which vendors may come and how often. The game says so whenever the day or the mode changes.
// Solo: any vendor, every few minutes. The daily game: only on the days the game picks, the first one soon after you arrive.
export function setStreetVendors(vendors: Vendor[], isSolo: boolean) {
  if (isSolo === solo && vendors.join() === vendorsToday.join()) return;
  vendorsToday = vendors;
  solo = isSolo;
  nextVendor = vendors.length ? heard + (solo ? between(60, 180) : between(20, 60)) : Infinity;
}

// How loud the street is, from 0 (off) to 1. 0.6 is the loudness it was recorded for, like the music's default.
let ambVol = 0.6;
const ambGain = () => ambVol / 0.6;
export function setAmbienceVolume(v: number) {
  ambVol = Math.max(0, Math.min(1, v));
  if (ctx && ambOut) ambOut.gain.setTargetAtTime(ambGain(), ctx.currentTime, 0.1);
  setAmbience(ambVol > 0);
}
export const ambienceVolume = () => ambVol;

function setAmbience(on: boolean) {
  if (on === ambOn) return;
  ambOn = on;
  clearTimeout(ambTimer);
  if (on) {
    nextRooster = heard + between(40, 150);
    ambStep();
  } else stopStreet();
}
export const isAmbience = () => ambOn;

function stopStreet() {
  if (ctx && ambOut) {
    const old = ambOut;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.15); // a fade, never a cut (a cut clicks)
    window.setTimeout(() => old.disconnect(), 1200);
  }
  ambBed?.stop((ctx?.currentTime ?? 0) + 1);
  ambOut = null;
  ambBed = null;
}

function ambStep() {
  if (!ambOn) return;
  const c = context();
  if (c && c.state === "running" && !document.hidden) {
    if (!ambOut) {
      ambOut = quiet(c);
      ambOut.connect(c.destination);
      ambOut.gain.setTargetAtTime(ambGain(), c.currentTime, 0.8);
      lastTick = c.currentTime;
      void load(c, streetUrl).then((buf) => {
        if (!buf || !ambOut || ambBed) return;
        ambBed = c.createBufferSource();
        ambBed.buffer = buf;
        ambBed.loop = true;
        const g = quiet(c);
        g.gain.setTargetAtTime(0.25, c.currentTime, 0.8);
        ambBed.connect(g).connect(ambOut);
        ambBed.start();
      });
    }
    heard += Math.min(2, c.currentTime - lastTick); // a long gap means the page was asleep: that time does not count
    lastTick = c.currentTime;
    if (heard >= nextRooster) {
      nextRooster = heard + between(240, 420); // about every five minutes
      void load(c, roosterUrl).then((buf) => buf && ambOut && rooster(c, ambOut, buf));
    }
    if (heard >= nextVendor) {
      const v = vendorsToday[Math.floor(Math.random() * vendorsToday.length)];
      const dur = between(50, 70);
      nextVendor = heard + dur + (solo ? between(180, 360) : between(240, 480));
      void load(c, VENDORS[v]).then((buf) => buf && ambOut && vendorPasses(c, ambOut, buf, dur));
    }
  } else if (ambOut) stopStreet();
  ambTimer = window.setTimeout(ambStep, 1000);
}

// A rooster somewhere behind the houses: not too near, a little to one side.
function rooster(c: AudioContext, out: AudioNode, buf: AudioBuffer) {
  const src = c.createBufferSource();
  const lp = c.createBiquadFilter();
  const pan = c.createStereoPanner();
  const g = quiet(c);
  src.buffer = buf;
  lp.type = "lowpass";
  lp.frequency.value = between(3500, 6000);
  pan.pan.value = between(-0.7, 0.7);
  g.gain.setTargetAtTime(between(0.12, 0.2), c.currentTime, 0.01);
  src.connect(lp).connect(pan).connect(g).connect(out);
  src.start();
}

// A vendor's loudspeaker going by on a scooter: it comes from one end of the street, is loudest and clearest
// as it passes the door, and fades away at the other end. The call repeats the whole way, like the real ones.
function vendorPasses(c: AudioContext, out: AudioNode, buf: AudioBuffer, dur: number) {
  const t = c.currentTime + 0.1;
  const end = t + dur;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(900, t);
  lp.frequency.exponentialRampToValueAtTime(7000, t + dur * 0.5);
  lp.frequency.exponentialRampToValueAtTime(900, end);
  const pan = c.createStereoPanner();
  const side = Math.random() < 0.5 ? 1 : -1;
  pan.pan.setValueAtTime(-0.6 * side, t);
  pan.pan.linearRampToValueAtTime(0.6 * side, end);
  const g = quiet(c);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.08, t + dur * 0.2);
  g.gain.linearRampToValueAtTime(0.45, t + dur * 0.5);
  g.gain.linearRampToValueAtTime(0.08, t + dur * 0.8);
  g.gain.linearRampToValueAtTime(0, end);
  src.connect(lp).connect(pan).connect(g).connect(out);
  src.start(t, Math.random() * buf.duration); // starts somewhere in the call, like a cart already on its way
  src.stop(end + 0.05);
}

// ---------- cooking ----------
// Under the evening picture of the stove: a wok sizzles and crackles, a pot of rice bubbles softly.
// It fades in, plays for dur seconds and fades out. Gives a function that fades it out early (a skipped dinner).
let hiss: AudioBuffer | null = null;
export function cooking(kind: "fry" | "boil", dur: number): () => void {
  const c = audio();
  if (!c) return () => {};
  if (!hiss || hiss.sampleRate !== c.sampleRate) {
    hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = c.currentTime + 0.02;
  const end = t0 + dur;
  const out = quiet(c);
  out.connect(c.destination);
  out.gain.setValueAtTime(0, t0);
  out.gain.linearRampToValueAtTime(sfxVol, t0 + 0.25);
  out.gain.setValueAtTime(sfxVol, end - 0.6);
  out.gain.linearRampToValueAtTime(0, end);
  // A bed of noise that runs the whole time: bright and hissing for the wok, a low murmur for the pot.
  const bed = c.createBufferSource();
  bed.buffer = hiss;
  bed.loop = true;
  const filter = c.createBiquadFilter();
  const level = quiet(c);
  if (kind === "fry") {
    filter.type = "highpass";
    filter.frequency.value = 2600;
    // The sizzle swells and settles as the food is tossed.
    for (let at = t0; at < end; at += 0.12) level.gain.setTargetAtTime(0.035 + Math.random() * 0.035, at, 0.05);
  } else {
    filter.type = "lowpass";
    filter.frequency.value = 450;
    level.gain.setValueAtTime(0.08, t0);
  }
  bed.connect(filter).connect(level).connect(out);
  bed.start(t0);
  bed.stop(end + 0.05);
  // On top: little events. Crackles of fat for the wok, round bubbles popping for the pot.
  const count = Math.round(dur * (kind === "fry" ? 16 : 7));
  for (let k = 0; k < count; k++) {
    const at = t0 + 0.1 + Math.random() * (dur - 0.3);
    const g = quiet(c);
    if (kind === "fry") {
      const pop = c.createBufferSource();
      const bp = c.createBiquadFilter();
      pop.buffer = hiss;
      bp.type = "bandpass";
      bp.frequency.value = 2500 + Math.random() * 3000;
      const len = 0.008 + Math.random() * 0.02;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.06 + Math.random() * 0.08, at + 0.002); // 2 ms: a crackle, not a sharp click
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      pop.connect(bp).connect(g).connect(out);
      pop.start(at, Math.random() * 1.5);
      pop.stop(at + len + 0.01);
    } else {
      const osc = c.createOscillator();
      const f = 170 + Math.random() * 230;
      const len = 0.05 + Math.random() * 0.05;
      osc.frequency.setValueAtTime(f, at);
      osc.frequency.exponentialRampToValueAtTime(f * 1.8, at + len);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.04, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      osc.connect(g).connect(out);
      osc.start(at);
      osc.stop(at + len + 0.02);
    }
  }
  return () => {
    const now = c.currentTime;
    if (now >= end) return;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(0, now + 0.15);
  };
}

// A soft mallet note: a body plus a short bright tap on top.
function mallet(freq: number, at = 0, gain = 0.22) {
  tone(freq, { dur: 0.42, gain, at });
  tone(freq * 4, { dur: 0.07, gain: gain * 0.25, at });
}

// Each item placed in a row plays the next note of a pentatonic scale (G A B D E, from the G above middle C).
// The bright effects (pick, snap, tap, plus, minus, confirm, row, morning) sit a fourth lower than they first did:
// they were a little shrill. The notes are still white keys, so they agree with the music.
// The climb stops at the A an octave above concert pitch: the two notes above it were too high to hear over and over.
const SCALE = [392, 440, 493.88, 587.33, 659.25, 783.99, 880];

export const sfx = {
  pick: () => tone(315, { type: "triangle", dur: 0.06, gain: 0.08, slideTo: 420 }),
  snap: (step: number) => mallet(SCALE[Math.min(step, SCALE.length - 1)]),
  reject: () => tone(170, { dur: 0.16, gain: 0.2, slideTo: 110 }),
  tap: () => tone(525, { dur: 0.05, gain: 0.07 }),
  plus: (n: number) => tone(390 + n * 52, { dur: 0.08, gain: 0.1 }),
  minus: () => tone(285, { dur: 0.08, gain: 0.09, slideTo: 240 }),
  confirm: () => {
    mallet(493.88, 0, 0.16);
    mallet(659.25, 0.09, 0.16);
  },
  night: () => {
    tone(392, { dur: 0.7, gain: 0.12 });
    tone(293.66, { dur: 0.9, gain: 0.12, at: 0.22 });
  },
  // A row of the fridge or the shelf is full: a quick rising chord.
  row: () => [440, 523.25, 659.25, 880].forEach((f, i) => mallet(f, i * 0.055, 0.12)),
  morning: () => [392, 493.88, 587.33].forEach((f, i) => mallet(f, i * 0.1, 0.14)),
  // Hardcore rewind: a tape winding back, quick chirps that climb and speed up, then a soft click as it stops.
  rewind: () => {
    let at = 0;
    for (let i = 0; i < 18; i++) {
      tone(260 + i * 38, { type: "triangle", dur: 0.08, gain: 0.05, at, slideTo: 700 + i * 70 });
      at += Math.max(0.05, 0.13 - i * 0.005);
    }
    tone(1800, { type: "square", dur: 0.03, gain: 0.04, at: at + 0.05 });
  },
  dry: () => {
    tone(330, { dur: 0.35, gain: 0.16, slideTo: 220 });
    tone(247, { dur: 0.5, gain: 0.16, at: 0.28, slideTo: 150 });
  },
  // Game over, played as the family turn into ghosts: the classic "sad trombone", five notes falling a semitone
  // each from C4, the last one long with a growing wobble, then sagging and fading. A full row of harmonics
  // (brass), each note sliding up into pitch like a trombone slide, and a filter opening and closing on every
  // note like a plunger mute ("wah"). The same sound as in the trailer.
  sadTrombone: () => {
    const c = audio();
    if (!c) return;
    const n = 12;
    const real = new Float32Array(n + 1);
    const imag = new Float32Array(n + 1);
    for (let k = 1; k <= n; k++) imag[k] = (1 / k) * Math.exp(-(k - 1) * 0.17);
    const wave = c.createPeriodicWave(real, imag);
    const start = c.currentTime + 0.05;
    const notes: [number, number, number][] = [[0, 0.27, 0], [0.3, 0.27, -1], [0.6, 0.27, -2], [0.9, 0.27, -3], [1.2, 3.2, -4]];
    for (const [at, dur, step] of notes) {
      const t0 = start + at;
      const end = t0 + dur;
      const f = 261.63 * 2 ** (step / 12);
      const last = dur > 1;
      const osc = c.createOscillator();
      osc.setPeriodicWave(wave);
      osc.frequency.setValueAtTime(f * 0.97, t0);
      osc.frequency.setTargetAtTime(f, t0, 0.035);
      const mute = c.createBiquadFilter();
      mute.type = "lowpass";
      mute.Q.value = 2;
      const g = quiet(c);
      const peak = Math.max(0.0002, 0.2 * sfxVol);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + (last ? 0.04 : 0.03));
      if (last) {
        // the slow sag and fade of the long note
        osc.frequency.setValueAtTime(f, t0 + 1.6);
        osc.frequency.linearRampToValueAtTime(f * 0.955, end);
        g.gain.setValueAtTime(peak, t0 + 1.9);
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        // the wobble grows in over 0.6 s and moves pitch and brightness together ("wah-wah")
        const lfo = c.createOscillator();
        lfo.frequency.value = 5.2;
        const pitch = quiet(c);
        pitch.gain.setValueAtTime(0, t0);
        pitch.gain.linearRampToValueAtTime(f * 0.022, t0 + 0.6);
        const bright = quiet(c);
        bright.gain.setValueAtTime(0, t0);
        bright.gain.linearRampToValueAtTime(f * 1.6, t0 + 0.6);
        lfo.connect(pitch).connect(osc.frequency);
        lfo.connect(bright).connect(mute.frequency);
        mute.frequency.setValueAtTime(f * 1.5, t0);
        mute.frequency.linearRampToValueAtTime(f * 4, t0 + 0.12);
        lfo.start(t0);
        lfo.stop(end + 0.05);
      } else {
        // one "wah" per note: dark, open, dark again
        mute.frequency.setValueAtTime(f * 1.5, t0);
        mute.frequency.linearRampToValueAtTime(f * 7, t0 + dur * 0.45);
        mute.frequency.linearRampToValueAtTime(f * 2, end);
        g.gain.setValueAtTime(peak, end - 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, end);
      }
      osc.connect(mute).connect(g).connect(c.destination);
      osc.start(t0);
      osc.stop(end + 0.05);
    }
  },
  // The ghosts leave: a soft, wavering "wooo" like a toy Halloween ghost, starting `at` seconds from now
  // (after the sad trombone). Two sine voices a little apart, with a slow wobble in the pitch. Never a jump scare.
  spooky: (at = 0) => {
    const c = audio();
    if (!c) return;
    const wail = (at: number, notes: number[], dur: number) => {
      const t0 = c.currentTime + at;
      const g = quiet(c);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.13 * sfxVol), t0 + 0.35);
      g.gain.setValueAtTime(Math.max(0.0002, 0.13 * sfxVol), t0 + dur - 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      g.connect(c.destination);
      const wobble = c.createOscillator();
      const depth = c.createGain();
      wobble.frequency.value = 5.2;
      depth.gain.value = 9;
      wobble.connect(depth);
      for (const detune of [0, 7]) {
        const osc = c.createOscillator();
        osc.type = "sine";
        osc.detune.value = detune;
        notes.forEach((f, i) => {
          const when = t0 + (dur * i) / (notes.length - 1);
          if (i === 0) osc.frequency.setValueAtTime(f, when);
          else osc.frequency.exponentialRampToValueAtTime(f, when);
        });
        depth.connect(osc.frequency);
        osc.connect(g);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      }
      wobble.start(t0);
      wobble.stop(t0 + dur + 0.05);
    };
    wail(at, [330, 466, 392, 262], 2.8);
  },
  bubbles: () => {
    for (let i = 0; i < 7; i++) {
      const f = 260 + Math.random() * 380;
      tone(f, { dur: 0.09, gain: 0.1, at: i * 0.085 + Math.random() * 0.04, slideTo: f * 1.7 });
    }
  },
};
