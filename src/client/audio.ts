// Sound effects made in code (no audio files), so nothing has to be downloaded.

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
function audio(): AudioContext | null {
  return muted ? null : context();
}

// ---------- music ----------
// Music made in code, in three moods (piano, spa, beat). It has its own switch, separate from the sound effects.

let musicOn = false;
let musicTimer = 0;
let musicOut: GainNode | null = null;
let last = 2;
let beat = 0;

const MELODY = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25]; // C D E G A, a little over an octave
const BASS = [130.81, 110, 87.31, 98]; // C, A, F, G: one for every eight beats

function pianoNote(c: AudioContext, out: AudioNode, freq: number, at: number, gain: number, dur: number) {
  // A sine with two quieter overtones, a quick soft start and a long fade, reads as a felt piano.
  for (const [mult, share] of [[1, 1], [2, 0.22], [3, 0.06]] as const) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.frequency.value = freq * mult;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain * share, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur / mult);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + dur / mult + 0.05);
  }
}

// Three moods to pick from in the menu. Each one schedules a little ahead and says when to come back.
export type MusicStyle = "piano" | "spa" | "beat";
export const MUSIC_STYLES: MusicStyle[] = ["piano", "spa", "beat"];
let style: MusicStyle = "piano";
let nextAt = 0; // when the next bar of the beat starts, in audio time
export function setMusicStyle(m: string | null | undefined) {
  const want = MUSIC_STYLES.includes(m as MusicStyle) ? (m as MusicStyle) : "piano";
  if (want === style) return;
  style = want;
  nextAt = 0;
  if (musicOn) {
    // Let what is ringing fade, then start the new mood straight away.
    clearTimeout(musicTimer);
    if (ctx && musicOut) {
      musicOut.disconnect();
      musicOut = null;
    }
    musicStep();
  }
}
export const musicStyle = () => style;

// The slow piano: single notes from a five-note scale over a soft low note.
function pianoStep(c: AudioContext, out: AudioNode): number {
  const t = c.currentTime + 0.05;
  if (beat % 8 === 0) pianoNote(c, out, BASS[(beat / 8) % BASS.length], t, 0.05, 6);
  // Mostly a small step up or down, sometimes a rest.
  if (Math.random() > 0.28) {
    last = Math.max(0, Math.min(MELODY.length - 1, last + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
    pianoNote(c, out, MELODY[last], t + Math.random() * 0.06, 0.045, 3.2);
    if (Math.random() > 0.8) pianoNote(c, out, MELODY[Math.max(0, last - 2)], t + 0.42, 0.03, 2.8);
  }
  beat++;
  return 1500 + Math.random() * 500;
}

// A singing bowl: two sines a hair apart, so the sound slowly breathes, with a very long fade.
function bowl(c: AudioContext, out: AudioNode, freq: number, at: number, gain: number, dur: number) {
  for (const [f, share] of [[freq, 1], [freq * 1.004, 0.7], [freq * 2.76, 0.12]] as const) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain * share, at + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }
}
const SPA = [293.66, 349.23, 392, 440, 523.25, 587.33]; // D F G A C D: a calm minor five-note scale
const SPA_LOW = [73.42, 87.31, 65.41]; // D, F, C, very low

// The spa: a soft low hum, a bowl now and then, and a few drops of water.
function spaStep(c: AudioContext, out: AudioNode): number {
  const t = c.currentTime + 0.05;
  if (beat % 4 === 0) bowl(c, out, SPA_LOW[(beat / 4) % SPA_LOW.length], t, 0.035, 12);
  if (Math.random() > 0.35) {
    last = Math.max(0, Math.min(SPA.length - 1, last + [-1, -1, 1, 1, 2, -2][Math.floor(Math.random() * 6)]));
    bowl(c, out, SPA[last], t + Math.random() * 0.3, 0.03, 7);
  }
  // A drop: a short high note that slides up.
  if (Math.random() > 0.6) {
    const at = t + 0.8 + Math.random() * 1.5;
    const osc = c.createOscillator();
    const g = c.createGain();
    const f = 900 + Math.random() * 500;
    osc.frequency.setValueAtTime(f, at);
    osc.frequency.exponentialRampToValueAtTime(f * 1.9, at + 0.08);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.018, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + 0.2);
  }
  beat++;
  return 3200 + Math.random() * 900;
}

// The beat: a kick on every quarter, ticks in between, a rolling bass and a short pluck line.
let noise: AudioBuffer | null = null;
function hat(c: AudioContext, out: AudioNode, at: number, gain: number) {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate * 0.1, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  const hp = c.createBiquadFilter();
  const g = c.createGain();
  src.buffer = noise;
  hp.type = "highpass";
  hp.frequency.value = 7000;
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  src.connect(hp).connect(g).connect(out);
  src.start(at);
  src.stop(at + 0.06);
}
function kick(c: AudioContext, out: AudioNode, at: number) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.frequency.setValueAtTime(140, at);
  osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.12, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + 0.32);
}
function synth(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, bright: number) {
  const osc = c.createOscillator();
  const lp = c.createBiquadFilter();
  const g = c.createGain();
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
    if (i % 2 === 1) hat(c, out, at, i % 4 === 2 ? 0.035 : 0.02);
    if (i % 4 === 2) synth(c, out, root * 2, at, sixteenth * 1.6, 0.05, 900);
    if (i % 4 === 3) synth(c, out, root * 2, at, sixteenth * 0.9, 0.03, 700);
    if (beat % 2 === 1 && i % 3 === 0) synth(c, out, PLUCK[(i / 3 + bar) % PLUCK.length], at, 0.18, 0.018, 2600);
  }
  nextAt += sixteenth * 16;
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
      musicOut = c.createGain();
      musicOut.connect(c.destination);
    }
    musicOut.gain.setTargetAtTime(musicVol * 1.6, c.currentTime, 0.4);
    wait = style === "spa" ? spaStep(c, musicOut) : style === "beat" ? beatStep(c, musicOut) : pianoStep(c, musicOut);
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
  const g = c.createGain();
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

// A soft mallet note: a body plus a short bright tap on top.
function mallet(freq: number, at = 0, gain = 0.22) {
  tone(freq, { dur: 0.42, gain, at });
  tone(freq * 4, { dur: 0.07, gain: gain * 0.25, at });
}

// Each item placed in a row plays the next note of a pentatonic scale.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];

export const sfx = {
  pick: () => tone(420, { type: "triangle", dur: 0.06, gain: 0.08, slideTo: 560 }),
  snap: (step: number) => mallet(SCALE[Math.min(step, SCALE.length - 1)]),
  reject: () => tone(170, { dur: 0.16, gain: 0.2, slideTo: 110 }),
  tap: () => tone(700, { dur: 0.05, gain: 0.07 }),
  plus: (n: number) => tone(520 + n * 70, { dur: 0.08, gain: 0.1 }),
  minus: () => tone(380, { dur: 0.08, gain: 0.09, slideTo: 320 }),
  confirm: () => {
    mallet(659.25, 0, 0.16);
    mallet(880, 0.09, 0.16);
  },
  night: () => {
    tone(392, { dur: 0.7, gain: 0.12 });
    tone(293.66, { dur: 0.9, gain: 0.12, at: 0.22 });
  },
  morning: () => [523.25, 659.25, 783.99].forEach((f, i) => mallet(f, i * 0.1, 0.14)),
  dry: () => {
    tone(330, { dur: 0.35, gain: 0.16, slideTo: 220 });
    tone(247, { dur: 0.5, gain: 0.16, at: 0.28, slideTo: 150 });
  },
  bubbles: () => {
    for (let i = 0; i < 7; i++) {
      const f = 260 + Math.random() * 380;
      tone(f, { dur: 0.09, gain: 0.1, at: i * 0.085 + Math.random() * 0.04, slideTo: f * 1.7 });
    }
  },
};
