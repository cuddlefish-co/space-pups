import { CHIRP_RATE, type ChirpName, VOICES, chirp } from "./chirp.ts";
import { load, save } from "./storage.ts";

/** Small synthesised sound effects, so there are no audio files to load. */
let ctx: AudioContext | null = null;
let muted = load("muted", false);
const listeners: Array<(muted: boolean) => void> = [];

/** The one shared audio context, or null if the browser won't give us one. */
export function context(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== "running") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Fall silent while the game is in the background. */
document.addEventListener("visibilitychange", () => {
  if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume());
});

export function onMute(listener: (muted: boolean) => void) {
  listeners.push(listener);
}

function tone(from: number, to: number, length: number, delay = 0, type: OscillatorType = "triangle", volume = 0.16) {
  if (muted) return;
  try {
    const ctx = context();
    if (!ctx) return;
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + length);
  } catch {
    // Sound is optional: never let it stop the game.
  }
}

const chirps = new Map<string, AudioBuffer>();
function voiced(ctx: AudioContext, name: ChirpName, voice: number): AudioBuffer {
  const key = `${name} ${voice}`;
  let buffer = chirps.get(key);
  if (!buffer) {
    const samples = chirp(name, voice);
    buffer = ctx.createBuffer(1, samples.length, CHIRP_RATE);
    buffer.copyToChannel(samples, 0);
    chirps.set(key, buffer);
  }
  return buffer;
}

export const sound = {
  /** A pup says something in its own voice. `pitch` lifts it when excited and lowers it when let down. */
  chirp: (name: ChirpName, voice: number, { pitch = 1, volume = 0.55 } = {}) => {
    if (muted) return;
    try {
      const ctx = context();
      if (!ctx) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = voiced(ctx, name, voice % VOICES);
      source.playbackRate.value = pitch;
      gain.gain.value = volume;
      source.connect(gain).connect(ctx.destination);
      source.start();
    } catch {
      // Sound is optional: never let it stop the game.
    }
  },
  sling: (power: number) => {
    tone(150 + power * 120, 620 + power * 300, 0.16, 0, "triangle", 0.2);
    tone(110, 90, 0.35, 0.04, "sine", 0.14);
  },
  rocket: () => {
    tone(90, 420, 0.5, 0.03, "sawtooth", 0.1);
    tone(140, 60, 0.6, 0.05, "square", 0.05);
  },
  stretch: (power: number) => tone(170 + power * 260, 200 + power * 290, 0.06, 0, "sine", 0.12),
  land: () => tone(300, 140, 0.12, 0, "sine", 0.25),
  link: (n: number) => tone(440 * 2 ** (Math.min(n, 12) / 6), 460 * 2 ** (Math.min(n, 12) / 6), 0.25, 0.08),
  grab: () => tone(330, 520, 0.08, 0, "sine", 0.12),
  squelch: () => tone(160, 60, 0.25, 0, "sawtooth", 0.1),
  whirl: () => [0, 1, 2].forEach((i) => tone(500 - i * 80, 760 - i * 80, 0.2, i * 0.2, "sine", 0.14)),
  warp: () => tone(300, 1200, 0.22, 0, "sine", 0.18),
  boing: () => tone(160, 520, 0.28, 0, "sine", 0.24),
  pop: () => tone(700, 1100, 0.07, 0, "sine", 0.2),
  /** Something made of metal gets picked up. */
  clink: () => [1870, 2790, 2350].forEach((f, i) => tone(f, f * 0.98, 0.3, i * 0.07, "sine", 0.09)),
  /** A big soft landing in sand. */
  thud: () => {
    tone(130, 32, 0.7, 0, "sine", 0.42);
    tone(90, 40, 0.5, 0.06, "sawtooth", 0.09);
  },
  hum: (from: number, to: number, length: number) => tone(from, to, length, 0, "triangle", 0.1),
  letGo: () => tone(620, 480, 0.12, 0, "sine", 0.08),
  door: () => tone(200, 300, 0.3, 0, "triangle", 0.18),
  /** Off a wall or the side of the screen. */
  spring: () => {
    tone(240, 640, 0.13, 0, "sine", 0.22);
    tone(620, 420, 0.12, 0.11, "sine", 0.1);
  },
  highFive: () => {
    tone(1300, 500, 0.05, 0.28, "square", 0.05);
    tone(700, 300, 0.06, 0.28, "triangle", 0.14);
  },
  dust: (n: number) => [0, 1].forEach((i) => tone(1100 + n * 130 + i * 420, 1200 + n * 130 + i * 420, 0.16, i * 0.05, "sine", 0.1)),
  buy: () => [660, 880, 1320].forEach((f, i) => tone(f, f, 0.12, i * 0.06, "sine", 0.12)),
  revive: () => [392, 494, 587, 784].forEach((f, i) => tone(f, f * 1.05, 0.18, i * 0.09, "sine", 0.13)),
  freeze: () => [2100, 1700, 1300, 900].forEach((f, i) => tone(f, f * 0.95, 0.3, i * 0.07, "sine", 0.07)),
  hug: () => [330, 415, 494].forEach((f, i) => tone(f, f * 1.12, 0.5, i * 0.05, "sine", 0.1)),
  rewind: () => tone(900, 220, 0.4, 0, "triangle", 0.14),
  flop: () => {
    tone(210, 95, 0.14, 0, "sine", 0.2);
    [0, 1, 2].forEach((i) => tone(620 - i * 60, 760 - i * 60, 0.14, 0.14 + i * 0.13, "sine", 0.06));
  },
  miss: () => tone(420, 260, 0.3),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.35, i * 0.12)),
  fail: () => [392, 330, 262].forEach((f, i) => tone(f, f * 0.97, 0.3, i * 0.18)),
  get muted() {
    return muted;
  },
  toggle() {
    muted = !muted;
    save("muted", muted);
    for (const listener of listeners) listener(muted);
  },
};
