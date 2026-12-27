import { blowOut } from "./blownOut.ts";
import { context, onMute, sound } from "./sound.ts";
import { type Out, type Track, hit, play } from "./synth.ts";
import { SONGS } from "./songs.ts";

/** Original music, synthesised as it plays, so there are no audio files. */

const BEAT = 60 / 108;
/** One chord a bar, as a bass note and the notes above it. */
const CHORDS: Array<[number, number[]]> = [
  [40, [64, 67, 71]], [36, [64, 67, 72]], [45, [64, 69, 72]], [35, [63, 66, 69]],
  [40, [64, 67, 71]], [43, [62, 67, 71]], [41, [65, 69, 72]], [35, [63, 66, 69]],
];
/** The tune over those bars: [note, beats], with 0 for a rest. */
const TUNE = [
  [76, 1.5], [79, 0.5], [83, 2],
  [84, 1], [83, 1], [79, 2],
  [81, 1.5], [79, 0.5], [76, 1], [72, 1],
  [75, 3], [0, 1],
  [76, 1.5], [79, 0.5], [83, 1], [86, 1],
  [83, 1.5], [79, 1.5], [74, 1],
  [77, 1], [81, 1], [84, 2],
  [83, 1], [81, 0.5], [78, 0.5], [75, 2],
] as const;

/** The opening theme: a bouncy bass, plucked chords and a wobbly alien lead. */
const theme: Track = (out, start) => {
  const { dry, wet } = out;
  let bar = 0;
  return (until) => {
    for (; start + bar * 4 * BEAT < until; bar++) {
      const at = start + bar * 4 * BEAT;
      const [bass, chord] = CHORDS[bar % 8]!;
      // Sixteen bars: four to settle in, eight of tune, four to breathe.
      const part = bar % 16;
      [0, 1.5, 2, 3, 3.5].forEach((beat, i) => play(out, [dry], {
        type: "triangle", midi: bass + [0, 0, 7, 12, 7][i]!, at: at + beat * BEAT, length: 0.16, volume: 0.13, attack: 0.008, release: 0.14, cutoff: 700,
      }));
      for (let i = 0; i < 8; i++) {
        const note = chord[[0, 1, 2, 1, 0, 2, 1, 2][i]!]!;
        play(out, [dry, wet], {
          type: "square", midi: note + (part >= 12 && i % 2 ? 12 : 0), at: at + (i / 2) * BEAT, length: 0.02, volume: 0.045, attack: 0.004, release: 0.2, cutoff: 2600,
        });
      }
      for (const beat of [0, 2]) {
        play(out, [dry], { type: "sine", midi: 31, from: 55, at: at + beat * BEAT, length: 0.05, volume: 0.14, attack: 0.003, release: 0.12 });
      }
      for (const beat of [1, 3]) {
        play(out, [dry, wet], { type: "triangle", midi: 88, from: 100, at: at + beat * BEAT, length: 0.01, volume: 0.03, attack: 0.002, release: 0.05 });
      }
      if (part === 4) {
        let beat = 0;
        let last: number | undefined;
        for (const [midi, beats] of TUNE) {
          if (midi) {
            play(out, [dry, wet], {
              type: "sine", midi, from: last, at: at + beat * BEAT, length: beats * BEAT - 0.08, volume: 0.09, attack: 0.05, release: 0.12, vibrato: 28,
            });
          }
          last = midi || undefined;
          beat += beats;
        }
      }
    }
  };
};

/** Dark and grand, a bar each. The second chord a step above home gives the menace. */
const MARCH: Array<[number, number[]]> = [
  [36, [60, 63, 67]], [36, [60, 63, 67]], [37, [61, 65, 68]], [36, [60, 63, 67]],
  [36, [60, 63, 67]], [32, [60, 63, 68]], [37, [61, 65, 68]], [31, [59, 62, 67]],
  [36, [60, 63, 67]], [39, [58, 63, 67]], [41, [60, 65, 68]], [37, [61, 65, 68]],
  [32, [60, 63, 68]], [34, [58, 62, 65]], [36, [60, 63, 67]], [31, [59, 62, 65]],
];
/** The fanfare, from the fifth bar on. */
const FANFARE = [
  [67, 1.5], [72, 0.5], [75, 1], [74, 1],
  [72, 1.5], [68, 0.5], [72, 2],
  [73, 1], [77, 1], [80, 1.5], [77, 0.5],
  [79, 3], [0, 0.5], [74, 0.5],
  [75, 1], [74, 0.5], [72, 0.5], [79, 2],
  [82, 1.5], [79, 0.5], [75, 1], [70, 1],
  [72, 0.5], [77, 0.5], [80, 1], [84, 2],
  [85, 1.5], [84, 0.5], [80, 1], [77, 1],
  [80, 2], [75, 1], [72, 1],
  [82, 2], [77, 1], [74, 1],
  [84, 3], [79, 1],
  [83, 1], [79, 1], [74, 1], [71, 1],
] as const;

/** A space opera march for brass and drums. */
function march(out: Out) {
  const { dry, wet } = out;
  /** Two saws slightly apart, opening up as they start, pass for brass. */
  const brass = (midi: number, at: number, beats: number, volume: number, cutoff: number) => {
    for (const apart of [-0.07, 0.07]) {
      play(out, [dry, wet], { type: "sawtooth", midi: midi + apart, at, length: beats * BEAT - 0.07, volume, attack: 0.03, release: 0.07, cutoff, vibrato: beats >= 2 ? 14 : undefined });
    }
  };
  MARCH.forEach(([bass, chord], bar) => {
    const at = bar * 4 * BEAT;
    // Galloping low strings
    for (let beat = 0; beat < 4; beat++) {
      for (const part of [0, 0.5, 0.75]) {
        play(out, [dry], { type: "sawtooth", midi: bass + (beat === 3 && part ? 12 : 0), at: at + (beat + part) * BEAT, length: 0.09, volume: 0.13, attack: 0.006, release: 0.07, cutoff: 900 });
      }
    }
    // Brass stabs, held for longer once the tune is in
    for (const midi of chord) {
      if (bar < 4) for (const beat of [0, 1.5, 2.5]) brass(midi, at + beat * BEAT, 0.6, 0.045, 1900);
      else brass(midi - 12, at, 3.8, 0.028, 1300);
    }
    for (const beat of [0, 2, 3.5]) {
      play(out, [dry, wet], { type: "sine", midi: bass, from: bass + 14, at: at + beat * BEAT, length: 0.1, volume: 0.24, attack: 0.003, release: 0.24 });
    }
    // Snare, with a roll into every fourth bar
    const roll = bar % 4 === 3 ? [2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75] : [1, 2.5, 2.75, 3];
    for (const beat of roll) hit(out, [dry, wet], at + beat * BEAT, 0.13, 0.22, 1900);
    if (bar % 4 === 0) hit(out, [dry, wet], at, 1.5, 0.2, 3600);
  });
  let beat = 16;
  for (const [midi, beats] of FANFARE) {
    if (midi) {
      brass(midi, beat * BEAT, beats, 0.085, 3000);
      brass(midi - 12, beat * BEAT, beats, 0.05, 1800);
    }
    beat += beats;
  }
}

/** Average level of the clean march. Its highest peaks stay well below the limit. */
const MARCH_LEVEL = 0.07;

/** The march as one loop, clean or blown out. */
async function marchLoop(rate: number, channels: number, finish: (loops: Array<Float32Array<ArrayBuffer>>) => Array<Float32Array<ArrayBuffer>>): Promise<AudioBuffer> {
  const length = Math.round(MARCH.length * 4 * BEAT * rate);
  const ctx = new OfflineAudioContext(channels, length + 3 * rate, rate);
  march(output(ctx, ctx.destination));
  const raw = await ctx.startRendering();
  const loops = finish(Array.from({ length: channels }, (_, c) => {
    const data = raw.getChannelData(c);
    // The last echoes carry on over the start, so the loop has no seam.
    const loop = data.slice(0, length);
    for (let i = length; i < data.length; i++) loop[i - length]! += data[i]!;
    return loop;
  }));
  const buffer = ctx.createBuffer(channels, length, rate);
  loops.forEach((loop, c) => buffer.copyToChannel(loop, c));
  return buffer;
}

/** Only turned up or down, so nothing in it is cut off. */
function level(loops: Array<Float32Array<ArrayBuffer>>) {
  let sum = 0;
  for (const loop of loops) for (const v of loop) sum += v * v;
  const gain = MARCH_LEVEL / (Math.sqrt(sum / (loops.length * loops[0]!.length)) || 1);
  return loops.map((loop) => loop.map((v) => v * gain));
}

const LOOPS = {
  themeLoud: () => marchLoop(22050, 1, (loops) => loops.map((loop) => new Float32Array(blowOut(loop, 22050)))),
  themeMarch: () => marchLoop(32000, 2, level),
};
const made: Partial<Record<keyof typeof LOOPS, Promise<AudioBuffer>>> = {};
/** Each is worked out once, the first time it is needed. */
const makeLoop = (name: keyof typeof LOOPS) => (made[name] ??= LOOPS[name]());

const looped = (name: keyof typeof LOOPS): Track => ({ ctx, dry, onStop }) => {
  let source: AudioBufferSourceNode | null = null;
  let stopped = false;
  onStop.push((fade) => {
    stopped = true;
    source?.stop(ctx.currentTime + fade);
  });
  void makeLoop(name).then((buffer) => {
    if (stopped) return;
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(dry);
    source.start();
  });
  return () => {};
};

interface Ambience {
  /** Low chords that swell up and die away. */
  swells: number[][];
  /** Soft chords, higher up, heard now and then. */
  pads: number[][];
}

/** No beat and no tune: deep swells with quiet between them, and slow glowing chords. */
const ambience = ({ swells, pads }: Ambience): Track => (out, start) => {
  let swell = start + 0.3;
  let pad = start + 11;
  let nth = 0;
  const between = (a: number, b: number) => a + Math.random() * (b - a);
  return (until) => {
    for (; swell < until; swell += between(7, 10)) {
      const rise = between(1.8, 3);
      swells[Math.floor(Math.random() * swells.length)]!.forEach((midi, i) => {
        // Two slightly mistuned voices beat slowly against each other. The
        // brighter upper one is what small speakers can play.
        const note = { at: swell + i * 0.4, length: rise + 1, attack: rise, release: between(3.5, 5) };
        play(out, [out.dry, out.wet], { ...note, type: "sine", midi, volume: 0.085 });
        play(out, [out.wet], { ...note, type: "sawtooth", midi: midi + 12.07, volume: 0.035, cutoff: 340 });
      });
    }
    for (; pad < until; pad += between(9, 15)) {
      const chord = pads[nth++ % pads.length]!;
      chord.forEach((midi, i) => play(out, [out.dry, out.wet], {
        type: "sine", midi, at: pad + i * 0.15, length: 3.2, volume: 0.02, attack: 3, release: 5.5, vibrato: 5,
      }));
    }
  };
};

export const TRACKS = {
  theme,
  /** The march, far too loud for the speakers it is playing on. */
  themeLoud: looped("themeLoud"),
  /** The same march without the distortion, for the title screen. */
  themeMarch: looped("themeMarch"),
  ...SONGS,
  // Quiet sounds for during a level.
  deepSpace: ambience({
    swells: [[28, 35], [26, 33, 36], [31, 38], [24, 31, 34], [29, 36]],
    pads: [[55, 59, 62, 66], [53, 57, 60, 64], [52, 56, 59, 63], [57, 60, 64, 67]],
  }),
  // The same calm sound in other keys: warm and open, dry and winding, slow and rolling.
  jungle: ambience({
    swells: [[31, 38], [29, 36, 41], [34, 41], [26, 33, 38]],
    pads: [[62, 65, 69, 72], [60, 65, 67, 72], [58, 62, 65, 69], [57, 60, 65, 69]],
  }),
  desert: ambience({
    swells: [[28, 35], [29, 36], [28, 35, 40], [33, 40]],
    pads: [[52, 56, 59, 65], [53, 57, 60, 64], [56, 59, 64, 65], [57, 60, 64, 68]],
  }),
  ocean: ambience({
    swells: [[24, 31, 36], [29, 36], [26, 33], [31, 38]],
    pads: [[60, 64, 67, 71], [57, 60, 64, 67], [55, 59, 62, 69], [53, 57, 60, 67]],
  }),
} satisfies Record<string, Track>;

export type TrackName = keyof typeof TRACKS;

/** A few seconds of fading noise, which makes a room out of a dry sound. */
function echo(ctx: BaseAudioContext): ConvolverNode {
  const length = Math.floor(ctx.sampleRate * 3);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  }
  const node = ctx.createConvolver();
  node.buffer = buffer;
  return node;
}

function output(ctx: BaseAudioContext, to: AudioNode): Out {
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  dry.connect(to);
  wet.connect(echo(ctx)).connect(to);
  return { ctx, dry, wet, onStop: [] };
}

/** How long a track takes to fade out, and how long it stays quiet before the next one starts, in seconds. */
const FADE = 0.6;
const REST = 0.4;
/** The song of the title screen is the loudest, so it takes longer to go and leaves a longer quiet behind it. */
const LONG_FADE = 2.5;
const LONG_REST = 1.8;
const TITLE: TrackName = "themeMarch";
const fadeOf = (name: TrackName) => (name === TITLE ? LONG_FADE : FADE);
/** Falls quickly at first and then ever more gently, which is how a steady fade sounds. */
const FALL = Array.from({ length: 65 }, (_, i) => (1 - i / 64) ** 2);
const AHEAD = 2.5; // seconds; browsers slow timers down in hidden tabs

let playing: { name: TrackName; stop: (fade: number) => void } | null = null;
let wanted: TrackName | null = null;
/** What last stopped, and when it has faded out. */
let last: { name: TrackName; at: number } | null = null;
/** The next track, waiting for the quiet to be over. */
let next: ReturnType<typeof setTimeout> | undefined;

function silence(fade = playing ? fadeOf(playing.name) : 0) {
  if (!playing) return;
  last = { name: playing.name, at: performance.now() + fade * 1000 };
  playing.stop(fade);
  playing = null;
}

/**
 * Fade out whatever is playing and, after some quiet, start a track. Does nothing if it is already playing.
 * An `abrupt` start comes in at once and at full volume, with no quiet before it, for a cut in a story.
 */
export function playMusic(name: TrackName, { abrupt = false } = {}) {
  wanted = name;
  clearTimeout(next);
  if (playing?.name === name || sound.muted) return;
  silence(abrupt ? 0 : undefined);
  const quiet = abrupt || !last ? 0 : last.at + (last.name === TITLE && name !== TITLE ? LONG_REST : REST) * 1000 - performance.now();
  if (quiet > 0) {
    next = setTimeout(() => playMusic(name), quiet);
    return;
  }
  const ctx = context();
  if (!ctx) return;
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(abrupt ? 1 : 0, ctx.currentTime);
  if (!abrupt) bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.4);
  bus.connect(ctx.destination);
  const out = output(ctx, bus);
  const schedule = TRACKS[name](out, ctx.currentTime + 0.05);
  const tick = () => schedule(ctx.currentTime + AHEAD);
  tick();
  const timer = setInterval(tick, 500);
  playing = {
    name,
    stop: (fade) => {
      clearInterval(timer);
      for (const stop of out.onStop) stop(fade);
      const from = bus.gain.value;
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setValueCurveAtTime(FALL.map((v) => v * from), ctx.currentTime, fade);
      setTimeout(() => bus.disconnect(), fade * 1000 + 100);
    },
  };
}

/** Fades out to silence, until some music is asked for again. A story can ask for a slower fade, in seconds. */
export function stopMusic(fade?: number) {
  wanted = null;
  clearTimeout(next);
  silence(fade);
}

onMute((muted) => {
  if (muted) {
    clearTimeout(next);
    silence(FADE);
  } else if (wanted) {
    playMusic(wanted);
  }
});

/** Render a track without playing it, to check how it sounds. */
export async function renderTrack(name: TrackName, seconds: number): Promise<AudioBuffer> {
  if (name in LOOPS) await makeLoop(name as keyof typeof LOOPS);
  const ctx = new OfflineAudioContext(1, seconds * 24000, 24000);
  TRACKS[name](output(ctx, ctx.destination), 0.05)(seconds);
  await Promise.resolve();
  return ctx.startRendering();
}
