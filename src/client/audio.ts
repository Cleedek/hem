// Sound effects made in code (no audio files), so nothing has to be downloaded.

let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
}
export function isMuted() {
  return muted;
}

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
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
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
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
