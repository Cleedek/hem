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

// A volume knob that starts at silence. A new knob starts at full volume, and a sound can begin a fraction
// of a sample before its first scheduled volume applies: one sample at full volume is a sharp click
// in the speaker (it was loudest in the lo-fi drums and vinyl crackle). Starting at 0 removes it.
function quiet(c: BaseAudioContext): GainNode {
  const g = c.createGain();
  g.gain.value = 0;
  return g;
}

// ---------- music ----------
// Music made in code, in five moods (piano, spa, beat, lofi, arcade). It has its own switch, separate from the sound effects.

let musicOn = false;
let musicTimer = 0;
let musicOut: GainNode | null = null;
let last = 2;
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

// Three moods to pick from in the menu. Each one schedules a little ahead and says when to come back.
export type MusicStyle = "piano" | "spa" | "beat" | "lofi" | "arcade";
export const MUSIC_STYLES: MusicStyle[] = ["lofi", "beat", "arcade", "piano", "spa"];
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

// The piano: a cheerful little tune in C major at a walking pace, played low and warm. The left hand bounces (low note, chord,
// low note, chord), the right hand plays a short melody. The melody is made up fresh, but it repeats in the
// shape of a song (A A B A over sixteen bars), so it sounds like a tune and not like notes picked at random.
const midi = (m: number) => 440 * 2 ** ((m - 69) / 12);
const PIANO_BPM = 116;
// Each chord: the low note, and the three notes of the chord just below the middle of the keyboard (a deep, warm piano).
const CHORD = {
  C: { low: 36, notes: [52, 55, 60] },
  F: { low: 41, notes: [53, 57, 60] },
  G: { low: 43, notes: [50, 55, 59] },
  Am: { low: 45, notes: [52, 57, 60] },
  Dm: { low: 38, notes: [50, 53, 57] },
};
type ChordName = keyof typeof CHORD;
const PIANO_A: ChordName[] = ["C", "F", "G", "C"];
const PIANO_B: ChordName[] = ["Am", "F", "Dm", "G"];
const PIANO_FORM = ["A", "A", "B", "A"];
// Where the melody notes fall in a bar of eight eighths (1 = a note starts there).
const PIANO_RHYTHMS = [
  [1, 0, 1, 1, 0, 1, 1, 0],
  [1, 1, 1, 0, 1, 0, 1, 0],
  [1, 0, 0, 1, 1, 1, 1, 0],
  [1, 0, 1, 0, 1, 1, 0, 1],
  [0, 1, 1, 1, 0, 1, 1, 0],
];
const C_MAJOR = [55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76]; // G3 up to E5
type PianoNoteAt = { slot: number; m: number; len: number };
let pianoTunes: Record<string, PianoNoteAt[][]> = {};
// Four bars of melody over the chords: each bar starts on a note of its chord, then mostly steps along the scale,
// climbing in the first half and coming home in the last bar, which ends on a long chord note.
function pianoPhrase(chords: ChordName[]): PianoNoteAt[][] {
  let at = C_MAJOR.indexOf(64);
  return chords.map((name, bar) => {
    const rhythm = PIANO_RHYTHMS[Math.floor(Math.random() * PIANO_RHYTHMS.length)];
    const tones = CHORD[name].notes.map((n) => n % 12);
    const slots = rhythm.flatMap((on, i) => (on ? [i] : []));
    const last = bar === chords.length - 1;
    const notes: PianoNoteAt[] = [];
    slots.forEach((slot, k) => {
      if (k === 0 || (last && k === slots.length - 1)) {
        // land on the chord note nearest to where the tune is
        const fits = (j: number) => j >= 0 && j < C_MAJOR.length && tones.includes(C_MAJOR[j] % 12);
        for (let d = 0; d < C_MAJOR.length; d++) {
          const j = [at + d, at - d].find(fits);
          if (j !== undefined) {
            at = j;
            break;
          }
        }
      } else {
        const up = bar < 2 ? [1, 1, 2, -1] : [-1, -1, 1, -2];
        at = Math.max(0, Math.min(C_MAJOR.length - 1, at + up[Math.floor(Math.random() * up.length)]));
      }
      const next = slots[k + 1] ?? 8;
      notes.push({ slot, m: C_MAJOR[at], len: last && k === slots.length - 1 ? 1.8 : (next - slot) * 0.32 });
    });
    return notes;
  });
}
function pianoStep(c: AudioContext, out: AudioNode): number {
  const eighth = 60 / PIANO_BPM / 2;
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const bar = beat % 16;
  if (bar === 0 || !pianoTunes.A) pianoTunes = { A: pianoPhrase(PIANO_A), B: pianoPhrase(PIANO_B) }; // a new tune every sixteen bars
  const part = PIANO_FORM[Math.floor(bar / 4)];
  const chord = CHORD[(part === "A" ? PIANO_A : PIANO_B)[bar % 4]];
  const t = nextAt;
  // Left hand: oom-pah.
  pianoNote(c, out, midi(chord.low), t, 0.06, 1.3);
  pianoNote(c, out, midi(chord.low + 7), t + eighth * 4, 0.05, 1.2);
  for (const slot of [2, 6]) for (const n of chord.notes) pianoNote(c, out, midi(n), t + eighth * slot + 0.008, 0.018, 0.5);
  // Right hand: the tune, a little swung, and a bright extra octave on the last note of each half.
  for (const n of pianoTunes[part][bar % 4]) {
    const at = t + eighth * n.slot + (n.slot % 2 ? eighth * 0.12 : 0);
    pianoNote(c, out, midi(n.m), at, 0.05, n.len + 0.6);
    if (bar % 8 === 7 && n.len > 1) pianoNote(c, out, midi(n.m + 12), at + 0.01, 0.02, n.len);
  }
  nextAt += eighth * 8;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// A singing bowl: two sines a hair apart, so the sound slowly breathes, with a very long fade.
function bowl(c: AudioContext, out: AudioNode, freq: number, at: number, gain: number, dur: number) {
  for (const [f, share] of [[freq, 1], [freq * 1.004, 0.7], [freq * 2.76, 0.12]] as const) {
    const osc = c.createOscillator();
    const g = quiet(c);
    osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain * share, at + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }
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
// G major five-note scale (G A B D E), bright and open, the sound of a lot of East Asian folk music.
const SPA = [293.66, 329.63, 392, 440, 493.88, 587.33, 659.25, 783.99, 880];
const SPA_BASS = [98, 82.41, 65.41, 73.42]; // G, E, C, D: one bar each, a warm, hopeful turn
// Where the melody notes fall in a bar of eight eighths. Some bars are busy, some leave room to breathe.
const SPA_RHYTHMS = [
  [0, 2, 3, 4, 6],
  [0, 1, 2, 4, 6, 7],
  [0, 3, 4, 6],
  [0, 2, 4, 5, 6],
  [0, 4, 6, 7],
];

// The spa: an unhurried, melodic tune on a plucked zither over a soft low string, with a bowl now and then.
function spaStep(c: AudioContext, out: AudioNode): number {
  const eighth = 60 / 92 / 2; // 92 beats a minute: easy, not sleepy
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const bar = beat % SPA_BASS.length;
  const root = SPA_BASS[bar];
  // A low string on the first beat and its fifth halfway, so the tune has something to stand on.
  zither(c, out, root, nextAt, 0.05, eighth * 7);
  zither(c, out, root * 1.5, nextAt + eighth * 4, 0.03, eighth * 4);
  // The melody walks the scale in small steps; the last note of every fourth bar rests on the home note.
  const rhythm = SPA_RHYTHMS[(beat * 3 + Math.floor(beat / 4)) % SPA_RHYTHMS.length];
  rhythm.forEach((pos, k) => {
    const lastOfPhrase = bar === 3 && k === rhythm.length - 1;
    last = lastOfPhrase ? 2 : Math.max(0, Math.min(SPA.length - 1, last + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
    const next = rhythm[k + 1] ?? 8;
    const len = Math.max(0.35, (next - pos) * eighth * 1.6);
    zither(c, out, SPA[last], nextAt + pos * eighth, 0.035, lastOfPhrase ? eighth * 6 : len);
  });
  // A bowl rings in softly at the start of every fourth bar, a little of the old calm.
  if (bar === 0) bowl(c, out, SPA[5] * 2, nextAt, 0.008, eighth * 10);
  nextAt += eighth * 8;
  beat++;
  return Math.max(50, (nextAt - c.currentTime - 0.25) * 1000);
}

// The beat: a kick on every quarter, ticks in between, a rolling bass and a short pluck line.
let noise: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noise || noise.sampleRate !== c.sampleRate) {
    noise = c.createBuffer(1, c.sampleRate * 0.1, c.sampleRate);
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
function kick(c: AudioContext, out: AudioNode, at: number) {
  const osc = c.createOscillator();
  const g = quiet(c);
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
function snare(c: AudioContext, out: AudioNode, at: number, gain: number) {
  noiseBuffer(c);
  const src = c.createBufferSource();
  const bp = c.createBiquadFilter();
  const g = quiet(c);
  src.buffer = noise;
  bp.type = "bandpass";
  bp.frequency.value = 1800;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
  src.connect(bp).connect(g).connect(out);
  src.start(at);
  src.stop(at + 0.1);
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

// Arcade: a quick, cheerful tune in square waves, like an old handheld console.
function chip(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, type: OscillatorType = "square") {
  const osc = c.createOscillator();
  const g = quiet(c);
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, at);
  g.gain.setValueAtTime(gain, at + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}
// Two bars of tune each round, picked from four phrases. 0 = rest. C major, a bright five-note scale.
const ARCADE_TUNES = [
  [523.25, 659.25, 783.99, 659.25, 880, 783.99, 659.25, 587.33],
  [523.25, 0, 523.25, 587.33, 659.25, 0, 783.99, 0],
  [880, 783.99, 659.25, 783.99, 659.25, 587.33, 523.25, 0],
  [587.33, 659.25, 587.33, 523.25, 440, 523.25, 587.33, 0],
];
const ARCADE_BASS = [130.81, 110, 87.31, 98]; // C, A, F, G
function arcadeStep(c: AudioContext, out: AudioNode): number {
  const eighth = 60 / 140 / 2; // 140 beats a minute
  if (nextAt < c.currentTime + 0.05) nextAt = c.currentTime + 0.1;
  const tune = ARCADE_TUNES[(beat + Math.floor(beat / 4)) % ARCADE_TUNES.length];
  const root = ARCADE_BASS[beat % ARCADE_BASS.length];
  for (let i = 0; i < 8; i++) {
    const at = nextAt + i * eighth;
    if (tune[i]) chip(c, out, tune[i], at, eighth * 0.85, 0.014);
    chip(c, out, i % 2 ? root * 2 : root, at, eighth * 0.6, 0.03, "triangle"); // a jumping bass
    if (i % 2 === 1) hat(c, out, at, 0.012);
  }
  // A sparkle at the end of every fourth round.
  if (beat % 4 === 3) [1046.5, 1318.51, 1567.98].forEach((f, k) => chip(c, out, f, nextAt + eighth * 6 + k * 0.05, 0.08, 0.008));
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
    const steps = { piano: pianoStep, spa: spaStep, beat: beatStep, lofi: lofiStep, arcade: arcadeStep };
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
  // A row of the fridge or the shelf is full: a quick rising chord.
  row: () => [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => mallet(f, i * 0.055, 0.12)),
  morning: () => [523.25, 659.25, 783.99].forEach((f, i) => mallet(f, i * 0.1, 0.14)),
  dry: () => {
    tone(330, { dur: 0.35, gain: 0.16, slideTo: 220 });
    tone(247, { dur: 0.5, gain: 0.16, at: 0.28, slideTo: 150 });
  },
  // The ghosts leave: a soft, wavering "wooo" like a toy Halloween ghost, twice, the second one lower.
  // Two sine voices a little apart, with a slow wobble in the pitch. Quiet, never a jump scare.
  spooky: () => {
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
    wail(0.5, [392, 587, 494, 370], 2.4);
    wail(2.7, [330, 466, 392, 262], 2.8);
  },
  bubbles: () => {
    for (let i = 0; i < 7; i++) {
      const f = 260 + Math.random() * 380;
      tone(f, { dur: 0.09, gain: 0.1, at: i * 0.085 + Math.random() * 0.04, slideTo: f * 1.7 });
    }
  },
};
