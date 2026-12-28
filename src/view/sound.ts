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

// An iPhone's silent switch mutes sound made this way unless the page says that sound is what it is for.
const session = (navigator as { audioSession?: { type: string } }).audioSession;
if (session) {
  session.type = "playback";
  // That also lists the game among what is playing, by its address if it has no name.
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: "Space Pups" });
}

/** Phones only let sound start during a touch, and a call can stop it, so every touch makes sure it is going. */
for (const type of ["touchend", "mouseup", "keydown"]) {
  document.addEventListener(type, () => void (muted || context()), { capture: true, passive: true });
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

/** Noise through a filter that moves from one pitch to another, loudest at `peak` of the way. */
function rush(length: number, from: number, to: number, peak: number, volume: number) {
  if (muted) return;
  try {
    const ctx = context();
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const [source, low, gain, at] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain(), ctx.currentTime];
    source.buffer = buffer;
    low.type = "lowpass";
    low.frequency.setValueAtTime(from, at);
    low.frequency.exponentialRampToValueAtTime(to, at + length * 0.85);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + length * peak);
    gain.gain.linearRampToValueAtTime(0.0001, at + length);
    source.connect(low).connect(gain).connect(ctx.destination);
    source.start(at);
  } catch {
    // Sound is optional: never let it stop the game.
  }
}

/** "Ah-OO-gah": a short low bark, a swoop up that is held, and a drop, all with a rattle in it. */
export function klaxon(ctx: BaseAudioContext) {
  const at = ctx.currentTime + 0.01;
  const out = ctx.createGain();
  const loud: Array<[number, number]> = [[0, 0.0001], [0.03, 0.7], [0.13, 0.6], [0.17, 0.25], [0.26, 1], [0.86, 1], [1.12, 0.6], [1.3, 0.0001]];
  loud.forEach(([t, v], i) => (i ? out.gain.linearRampToValueAtTime(v * 0.2, at + t) : out.gain.setValueAtTime(v * 0.2, at + t)));
  // The horn it comes out of, and the teeth of the wheel that make the rattle
  const horn = ctx.createBiquadFilter();
  horn.type = "peaking";
  horn.frequency.value = 1100;
  horn.Q.value = 1.1;
  horn.gain.value = 9;
  const top = ctx.createBiquadFilter();
  top.type = "lowpass";
  top.frequency.value = 2900;
  const rattle = ctx.createGain();
  rattle.gain.value = 0.65;
  const teeth = ctx.createOscillator();
  const depth = ctx.createGain();
  teeth.type = "square";
  teeth.frequency.setValueAtTime(26, at);
  teeth.frequency.linearRampToValueAtTime(44, at + 0.45);
  teeth.frequency.linearRampToValueAtTime(22, at + 1.3);
  depth.gain.value = 0.3;
  teeth.connect(depth).connect(rattle.gain);
  const pitch: Array<[number, number]> = [[0, 170], [0.1, 215], [0.17, 190], [0.42, 465], [0.84, 490], [1.3, 150]];
  for (const [ratio, volume] of [[1, 0.5], [1.012, 0.4], [0.5, 0.3]] as const) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    gain.gain.value = volume;
    pitch.forEach(([t, f], i) => (i ? osc.frequency.exponentialRampToValueAtTime(f * ratio, at + t) : osc.frequency.setValueAtTime(f * ratio, at + t)));
    osc.connect(gain).connect(rattle);
    osc.start(at);
    osc.stop(at + 1.32);
  }
  rattle.connect(horn).connect(top).connect(out).connect(ctx.destination);
  teeth.start(at);
  teeth.stop(at + 1.32);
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
  /** Air tearing past something that falls very fast. */
  roar: (length: number) => rush(length, 160, 1100, 0.7, 0.22),
  /** Something wide goes into the sea. */
  splash: () => {
    rush(1.5, 3200, 240, 0.06, 0.4);
    tone(150, 38, 0.6, 0, "sine", 0.3);
  },
  /** Water going by outside a hull. The deeper it is, the lower. */
  deep: (length: number, from: number, to: number) => rush(length, from, to, 0.35, 0.3),
  /** A bucket of it goes over the side. */
  slosh: (volume = 0.16) => rush(0.45, 2400, 320, 0.15, volume),
  /** An engine that turns over a few times, slower each time, and dies. */
  crank: (turns: number) => {
    for (let i = 0; i < turns; i++) {
      const slow = i / turns, at = i * 0.13 + slow * slow * 0.35;
      tone(96 - slow * 34, 58 - slow * 18, 0.12, at, "sawtooth", 0.11);
      tone(210 - slow * 70, 120, 0.07, at + 0.02, "square", 0.03);
    }
  },
  /** A gull. The loud one is much too close. */
  gull: (loud = false) => {
    const volume = loud ? 0.2 : 0.045, calls = loud ? [[0, 1.25, 1]] : [[0, 0.2, 0.95], [0.27, 0.2, 0.9]];
    for (const [at, long, pitch] of calls) {
      for (const [ratio, type, share] of [[1, "sawtooth", 0.5], [1.5, "triangle", 0.6], [2.01, "sine", 0.35]] as const) {
        tone(820 * pitch! * ratio, 1480 * pitch! * ratio, 0.16, at, type, volume * share);
        tone(1480 * pitch! * ratio, 880 * pitch! * ratio, long!, at! + 0.13, type, volume * share);
      }
    }
    if (loud) rush(1.2, 5200, 1800, 0.12, 0.08);
  },
  bubbles: (n: number) => {
    for (let i = 0; i < n; i++) {
      const low = 260 + Math.random() * 380;
      tone(low, low * 1.9, 0.07 + Math.random() * 0.06, i * 0.09 + Math.random() * 0.06, "sine", 0.05);
    }
  },
  /** Insects in the trees, for about this many seconds. */
  crickets: (length: number) => {
    for (let s = 0; s < length; s += 0.62 + Math.random() * 0.3) for (let i = 0; i < 4; i++) tone(4300 + (i % 2) * 160, 4250, 0.035, s + i * 0.055, "sine", 0.014);
  },
  /** A toucan says something, twice. */
  croak: (near = 1) => {
    for (const at of [0, 0.28]) for (let i = 0; i < 3; i++) tone(640 - i * 40, 470 - i * 40, 0.06, at + i * 0.05, "sawtooth", 0.045 * near);
  },
  /** One beat of a bird's wings. */
  flap: (near = 1) => rush(0.2, 900, 200, 0.3, 0.16 * near),
  /** One thick bubble comes up out of something soft. */
  bloop: (low = 1) => tone(90 * low, 260 * low, 0.2, 0, "sine", 0.2),
  /** Metal that is not quite in balance. */
  creak: (low = 1) => {
    tone(128 * low, 96 * low, 0.5, 0, "sawtooth", 0.05);
    tone(262 * low, 205 * low, 0.42, 0.05, "triangle", 0.05);
  },
  /** The hull hits rock. */
  clang: (low = 1) => [196, 311, 523, 741].forEach((f, i) => tone(f * low, f * low * 0.97, 0.9 - i * 0.15, 0, i ? "sine" : "triangle", 0.12 - i * 0.02)),
  /** Glass gives way a little more. */
  crackle: (n: number) => {
    for (let i = 0; i < n; i++) {
      const high = 2600 + Math.random() * 2600;
      tone(high, high * 0.7, 0.04 + Math.random() * 0.04, i * 0.05 + Math.random() * 0.03, "square", 0.035);
    }
  },
  /** All of the glass at once, and the bits of it that come down afterwards. */
  shatter: () => {
    rush(0.7, 9000, 2600, 0.03, 0.4);
    for (let i = 0; i < 22; i++) {
      const high = 2100 + Math.random() * 3800;
      tone(high, high * 0.98, 0.12 + Math.random() * 0.3, Math.random() ** 1.6 * 0.9, "sine", 0.06);
    }
  },
  /** One small tap on the hull. */
  tink: () => [2350, 3520].forEach((f) => tone(f, f * 0.985, 0.5, 0, "sine", 0.12)),
  /** A very large animal, far away and then not so far. */
  whale: () => {
    tone(98, 176, 1.5, 0, "sine", 0.26);
    tone(196, 350, 1.5, 0.02, "sine", 0.07);
    tone(172, 82, 1.7, 1.35, "sine", 0.24);
    tone(344, 165, 1.7, 1.37, "sine", 0.06);
  },
  /** A big soft landing in sand. */
  thud: () => {
    tone(130, 32, 0.7, 0, "sine", 0.42);
    tone(90, 40, 0.5, 0.06, "sawtooth", 0.09);
  },
  /** Something heavy comes down once, and stays there. */
  thump: () => {
    tone(78, 36, 0.26, 0, "sine", 0.6);
    tone(130, 45, 0.09, 0, "triangle", 0.16);
  },
  /** A car horn, twice. */
  honk: () => [0, 0.2].forEach((d) => [392, 494].forEach((f) => tone(f, f * 0.98, 0.15, d, "square", 0.05))),
  hum: (from: number, to: number, length: number) => tone(from, to, length, 0, "triangle", 0.1),
  /** Something is badly wrong: an old submarine klaxon, about 1.3 seconds long. */
  alarm: () => {
    if (muted) return;
    try {
      const ctx = context();
      if (ctx) klaxon(ctx);
    } catch {
      // Sound is optional: never let it stop the game.
    }
  },
  /** One beep of a truck in reverse. */
  reversing: () => {
    // Held at one loudness and cut off, so it doesn't sound like a bell
    for (let i = 0; i < 4; i++) tone(1240, 1240, 0.42 - i * 0.1, i * 0.1, "square", 0.022);
  },
  /** A signal turns up on a screen. */
  ping: () => tone(1320, 1310, 0.55, 0, "sine", 0.1),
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
  /** Someone lands on something soft that gives way. */
  cushion: (heavy: boolean) => {
    rush(0.4, 1500, 180, 0.08, heavy ? 0.34 : 0.2);
    tone(heavy ? 120 : 190, heavy ? 48 : 90, 0.32, 0, "sine", heavy ? 0.4 : 0.24);
  },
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
  /** The browser is keeping it quiet until the player taps something. */
  get waiting() {
    return !muted && ctx !== null && ctx.state !== "running";
  },
  toggle() {
    muted = !muted;
    save("muted", muted);
    for (const listener of listeners) listener(muted);
  },
};
