import { type Out, type Track, hit, play } from "./synth.ts";

/**
 * Themes for the worlds. Each one is written out bar by bar and loops. The
 * ones no world uses are spare: any level can name one as its `music`.
 */

type Tune = ReadonlyArray<readonly [midi: number, beats: number]>;
const song = (bpm: number, beats: number, bars: number, bar: (out: Out, n: number, at: (beat: number) => number, beat: number) => void): Track => (out, start) => {
  const beat = 60 / bpm;
  // As loud as the first theme.
  const quieter = (to: AudioNode) => {
    const gain = out.ctx.createGain();
    gain.gain.value = 0.78;
    gain.connect(to);
    return gain;
  };
  const mix: Out = { ...out, dry: quieter(out.dry), wet: quieter(out.wet) };
  let n = 0;
  return (until) => {
    for (; start + n * beats * beat < until; n++) {
      const from = start + n * beats * beat;
      bar(mix, n % bars, (b) => from + b * beat, beat);
    }
  };
};

/** The notes of a tune that start in one of its bars, as [midi, beat in the bar, beats, note before]. */
function inBar(tune: Tune, bar: number, beats: number) {
  const found: Array<[number, number, number, number | undefined]> = [];
  let at = 0;
  let last: number | undefined;
  for (const [midi, long] of tune) {
    if (midi && at >= bar * beats && at < (bar + 1) * beats) found.push([midi, at - bar * beats, long, last]);
    last = midi || undefined;
    at += long;
  }
  return found;
}

// Instruments

/** Wooden bars: a round note with a knock two octaves up. */
function marimba(out: Out, midi: number, at: number, volume = 0.1) {
  play(out, [out.dry, out.wet], { type: "sine", midi, at, length: 0.01, volume, attack: 0.003, release: 0.42 });
  play(out, [out.dry], { type: "sine", midi: midi + 24, at, length: 0.004, volume: volume * 0.35, attack: 0.002, release: 0.07 });
}

/** Thumb piano: a little buzz and a bright ring. */
function kalimba(out: Out, midi: number, at: number, volume = 0.08) {
  play(out, [out.dry, out.wet], { type: "triangle", midi, at, length: 0.01, volume, attack: 0.002, release: 0.6 });
  play(out, [out.dry], { type: "sine", midi: midi + 28.9, at, length: 0.004, volume: volume * 0.3, attack: 0.001, release: 0.05 });
}

/** A plucked string, dull or twangy. */
function string(out: Out, midi: number, at: number, volume: number, cutoff: number, ring = 0.5, bend = 0) {
  play(out, [out.dry, out.wet], { type: "sawtooth", midi, from: bend ? midi + bend : undefined, at, length: 0.02, volume, attack: 0.003, release: ring, cutoff });
  play(out, [out.dry], { type: "triangle", midi, from: bend ? midi + bend : undefined, at, length: 0.02, volume: volume * 0.8, attack: 0.002, release: ring * 0.8, cutoff: cutoff * 2 });
}

/** A hand drum: a pitch that drops as the skin settles. */
const drum = (out: Out, midi: number, at: number, volume: number, ring = 0.16) =>
  play(out, [out.dry, out.wet], { type: "sine", midi, from: midi + 7, at, length: 0.02, volume, attack: 0.002, release: ring, slide: 0.05 });

/** Something small and wet. */
const plip = (out: Out, midi: number, at: number, volume: number) =>
  play(out, [out.dry, out.wet], { type: "sine", midi: midi + 14, from: midi, at, length: 0.05, volume, attack: 0.004, release: 0.05, slide: 0.07 });

/** One frog: a few throaty pulses. */
function croak(out: Out, midi: number, at: number, volume: number) {
  for (let i = 0; i < 7; i++) {
    play(out, [out.dry, out.wet], { type: "sawtooth", midi: midi + i * 0.5, at: at + i * 0.034, length: 0.008, volume: volume * (0.5 + i / 12), attack: 0.004, release: 0.02, cutoff: 900 });
  }
}

/** A sung or bowed line that slides from note to note. */
function lead(out: Out, type: OscillatorType, notes: ReturnType<typeof inBar>, at: (b: number) => number, beat: number, volume: number, { cutoff = 6000, vibrato = 28, slide = 0.09, attack = 0.05, up = 0 } = {}) {
  for (const [midi, b, long, before] of notes) {
    play(out, [out.dry, out.wet], { type, midi: midi + up, from: before && before + up, slide, at: at(b), length: long * beat - 0.08, volume, attack, release: 0.14, cutoff, vibrato });
  }
}

// Jungle

const SAFARI: Array<[number, number[]]> = [
  [38, [62, 65, 69, 72]], [43, [62, 65, 69, 71]], [38, [62, 65, 69, 72]], [43, [62, 65, 69, 71]],
  [41, [60, 64, 65, 69]], [40, [59, 62, 64, 67]], [34, [58, 62, 65, 69]], [33, [57, 61, 64, 67]],
];
const SAFARI_TUNE: Tune = [
  [69, 1.5], [72, 0.5], [74, 2], [71, 1], [74, 1], [77, 2],
  [76, 0.5], [74, 0.5], [72, 1], [69, 2], [67, 1], [69, 1], [71, 2],
  [72, 1.5], [69, 0.5], [65, 2], [67, 1.5], [71, 0.5], [76, 2],
  [74, 1.5], [72, 0.5], [70, 1], [65, 1], [64, 1], [67, 1], [73, 2],
];
/** Lounge music from a tiki bar: marimba, bongos, birds and a lazy theremin. */
const jungleSafari = song(104, 4, 24, (out, n, at, beat) => {
  const [bass, chord] = SAFARI[n % 8]!;
  [[0, 0], [1.5, 7], [2.5, 12], [3, 7]].forEach(([b, up]) => play(out, [out.dry], { type: "triangle", midi: bass + up!, at: at(b!), length: 0.18, volume: 0.17, attack: 0.008, release: 0.16, cutoff: 800 }));
  [[0, 0], [0.5, 2], [1.5, 1], [2, 3], [3, 2], [3.5, 1]].forEach(([b, i]) => marimba(out, chord[i!]!, at(b!), 0.1));
  for (const b of [0.5, 1, 1.75, 2.5, 3, 3.25]) drum(out, 64, at(b), 0.07, 0.08);
  for (const b of [1.5, 3.5]) drum(out, 57, at(b), 0.12, 0.13);
  for (let b = 0; b < 4; b += 0.5) hit(out, [out.dry], at(b), 0.05, b % 1 ? 0.06 : 0.03, 7000);
  if (n % 4 === 3) [0, 0.18, 0.36].forEach((b, i) => plip(out, 96 + i * 2 - (n % 8), at(2.5 + b), 0.022));
  if (n >= 8 && n < 16) lead(out, "sine", inBar(SAFARI_TUNE, n - 8, 4), at, beat, 0.11, { vibrato: 38, slide: 0.16 });
  // The second time round, the marimba takes the tune.
  if (n >= 16) for (const [midi, b] of inBar(SAFARI_TUNE, n - 16, 4)) for (const up of [0, 12]) marimba(out, midi + up, at(b), 0.12);
});

const CANOPY: Array<[number, number[]]> = [
  [33, [57, 60, 64]], [33, [57, 60, 64]], [36, [55, 60, 64]], [33, [57, 60, 64]],
  [29, [57, 60, 65]], [36, [55, 60, 64]], [29, [57, 60, 65]], [33, [57, 60, 64]],
];
const T = 1 / 3;
const CANOPY_TUNE: Tune = [
  [76, 1], [79, 2 * T], [76, T], [74, 1], [72, 1], [69, 3], [0, 1],
  [72, 1], [74, 2 * T], [76, T], [79, 2], [81, 3], [0, 1],
  [81, 1], [79, 2 * T], [76, T], [79, 1], [74, 1], [76, 3], [0, 1],
  [72, 2 * T], [74, T], [72, 1], [69, 1], [67, 1], [69, 4],
];
/** Hand drums high up in the leaves, a thumb piano, low voices and a wooden flute. */
const jungleCanopy = song(112, 4, 24, (out, n, at, beat) => {
  const [bass, chord] = CANOPY[n % 8]!;
  for (const b of [0, 5 * T, 2, 10 * T]) drum(out, 40, at(b), 0.26, 0.26);
  for (const b of [1, 8 * T, 3]) drum(out, 52, at(b), 0.13, 0.15);
  for (let i = 0; i < 12; i++) {
    if (i % 3 !== 1) drum(out, [69, 0, 65][i % 3]!, at(i * T), i % 6 ? 0.035 : 0.06, 0.06);
    hit(out, [out.dry], at(i * T), 0.04, i % 3 ? 0.025 : 0.055, 6500);
  }
  play(out, [out.dry], { type: "triangle", midi: bass + 12, at: at(0), length: beat * 1.4, volume: 0.12, attack: 0.01, release: 0.3, cutoff: 500 });
  if (n >= 4) [0, 2, 3, 5, 7, 8, 10].forEach((i, k) => kalimba(out, chord[[0, 1, 2, 1, 0, 2, 1][k]!]! + (k % 3 === 2 ? 24 : 12), at(i * T), 0.06));
  if (n >= 4 && n % 2) {
    // The others answer from below: hoo, hoo.
    for (const [b, long] of [[2, 0.5], [3, 0.8]] as const) for (const midi of chord) {
      play(out, [out.dry, out.wet], { type: "triangle", midi: midi - 12, from: midi - 14, at: at(b), length: long * beat, volume: 0.06, attack: 0.05, release: 0.18, cutoff: 700 });
    }
  }
  if (n >= 8 && n < 16) {
    const notes = inBar(CANOPY_TUNE, n - 8, 4);
    lead(out, "triangle", notes, at, beat, 0.1, { cutoff: 2600, vibrato: 18, attack: 0.03, slide: 0.05 });
    for (const [, b] of notes) hit(out, [out.wet], at(b), 0.14, 0.05, 3800);
  }
});

const SWAMP: Array<[number, number[]]> = [
  [36, [60, 63, 67, 70]], [36, [60, 63, 66, 70]], [32, [60, 63, 66, 68]], [31, [59, 62, 65, 67]],
];
const SWAMP_TUNE: Tune = [
  [72, 0.75], [75, 0.25], [74, 0.5], [72, 0.5], [67, 2], [70, 0.75], [72, 0.25], [70, 0.5], [66, 0.5], [67, 2],
  [68, 0.75], [72, 0.25], [75, 1], [78, 1], [75, 1], [74, 1.5], [71, 0.5], [67, 2],
  [79, 0.75], [78, 0.25], [77, 0.5], [75, 0.5], [72, 2], [75, 0.5], [74, 0.5], [72, 0.5], [70, 0.5], [67, 2],
  [68, 1], [72, 1], [75, 1], [72, 1], [71, 1], [74, 1], [77, 1], [0, 1],
];
/** A slow slimy groove after dark: rubber bass, frogs, crickets and a creaky organ. */
const jungleSwamp = song(88, 4, 16, (out, n, at, beat) => {
  const [bass, chord] = SWAMP[n % 4]!;
  [[0, 0], [0.75, 0], [1.5, 3], [2.25, 5], [2.5, 6], [3, 7], [3.75, -2]].forEach(([b, up]) => {
    play(out, [out.dry], { type: "sawtooth", midi: bass + up!, from: bass + up! - 5, at: at(b!), length: 0.1, volume: 0.2, attack: 0.01, release: 0.12, cutoff: 520, slide: 0.06 });
    play(out, [out.dry], { type: "triangle", midi: bass + 12 + up!, from: bass + 7 + up!, at: at(b!), length: 0.08, volume: 0.09, attack: 0.01, release: 0.1, cutoff: 1500, slide: 0.06 });
  });
  for (const b of [0.5, 1.5, 2.5, 3.5]) for (const midi of chord) play(out, [out.dry, out.wet], { type: "square", midi, at: at(b), length: 0.07, volume: 0.02, attack: 0.008, release: 0.07, cutoff: 1500 });
  for (const b of [0, 1.75, 2]) drum(out, 33, at(b), 0.28, 0.16);
  for (const b of [1, 3]) {
    hit(out, [out.dry, out.wet], at(b), 0.11, 0.2, 1500);
    plip(out, 58, at(b), 0.08);
  }
  // Crickets, and two frogs who take turns
  for (const b of [0.25, 2.25]) for (let i = 0; i < 4; i++) play(out, [out.dry], { type: "sine", midi: 105, at: at(b) + i * 0.045, length: 0.012, volume: 0.014, attack: 0.004, release: 0.012, cutoff: 9000 });
  if (n % 2) croak(out, n % 4 === 1 ? 45 : 40, at(3.25), 0.13);
  if (n >= 4 && n < 12) lead(out, "square", inBar(SWAMP_TUNE, n - 4, 4), at, beat, 0.05, { cutoff: 1500, vibrato: 45, attack: 0.02, slide: 0.07 });
});

// Desert

const RIDERS: Array<[number, number[]]> = [
  [40, [59, 64, 67]], [40, [59, 64, 67]], [36, [60, 64, 67]], [38, [57, 62, 66]],
  [40, [59, 64, 67]], [43, [59, 62, 67]], [33, [57, 60, 64]], [35, [57, 63, 66]],
];
const RIDERS_TUNE: Tune = [
  [76, 3], [79, 0.5], [78, 0.5], [76, 1], [71, 3],
  [72, 1.5], [76, 0.5], [79, 2], [78, 1.5], [74, 0.5], [69, 2],
  [71, 1], [76, 1], [79, 1], [83, 1], [86, 1.5], [83, 0.5], [79, 2],
  [84, 1], [83, 0.5], [81, 0.5], [76, 2], [78, 1], [75, 1], [71, 2],
];
/** A space western at a gallop: twangy guitar, clopping hooves and a lonely whistle. */
const desertRiders = song(126, 4, 24, (out, n, at, beat) => {
  const [bass, chord] = RIDERS[n % 8]!;
  for (let b = 0; b < 4; b++) {
    play(out, [out.dry], { type: "triangle", midi: bass + (b % 2 ? 7 : 0), at: at(b), length: 0.14, volume: 0.17, attack: 0.006, release: 0.1, cutoff: 900 });
    for (const part of [0.5, 0.75]) for (const midi of chord.slice(1)) play(out, [out.dry], { type: "sawtooth", midi, at: at(b + part), length: 0.02, volume: 0.03, attack: 0.003, release: 0.07, cutoff: 1500 });
    // Hooves
    [[0, 74], [0.5, 79], [0.75, 77]].forEach(([part, midi]) => drum(out, midi!, at(b + part!), 0.05, 0.03));
    if (b % 2) hit(out, [out.dry, out.wet], at(b), 0.09, 0.09, 2600);
  }
  // Tremolo guitar, low down
  const riff = [[0, 0], [1.5, 7], [2, 12], [3, 7], [3.5, 5]] as const;
  if (n < 8 || n >= 16) for (const [b, up] of riff) string(out, bass + 12 + up, at(b), 0.13, 2300, 0.9, up === 12 ? -2 : 0);
  if (n % 8 === 0) for (const midi of [64, 71, 76, 83.2]) play(out, [out.dry, out.wet], { type: "sine", midi, at: at(0), length: 0.02, volume: 0.05, attack: 0.003, release: 3 });
  if (n >= 8) {
    lead(out, "sine", inBar(RIDERS_TUNE, n % 8, 4), at, beat, n < 16 ? 0.12 : 0.09, { vibrato: 34, slide: 0.07 });
    if (n >= 16) lead(out, "triangle", inBar(RIDERS_TUNE, n % 8, 4), at, beat, 0.06, { up: -12, cutoff: 1800, vibrato: 12 });
  }
});

const MIRAGE_TUNE: Tune = [
  [64, 0.5], [65, 0.5], [68, 1], [69, 0.5], [68, 0.5], [65, 1], [64, 3], [0, 1],
  [68, 0.5], [69, 0.5], [71, 1], [72, 0.5], [71, 0.5], [69, 1], [71, 3], [0, 1],
  [76, 1], [74, 0.5], [72, 0.5], [71, 1], [69, 1], [72, 1], [71, 0.5], [69, 0.5], [68, 2],
  [69, 0.5], [68, 0.5], [65, 1], [68, 0.5], [65, 0.5], [64, 1], [64, 4],
];
const MIRAGE_BASS = [40, 40, 40, 40, 45, 41, 41, 40];
/** Heat haze: a long drone, a plucked lute, a frame drum and notes that shimmer far away. */
const desertMirage = song(92, 4, 24, (out, n, at, beat) => {
  const bass = MIRAGE_BASS[n % 8]!;
  for (const [midi, volume] of [[bass, 0.1], [bass + 7, 0.05], [bass + 12.06, 0.05]] as const) {
    play(out, [out.dry, out.wet], { type: "sawtooth", midi, at: at(0), length: beat * 3.2, volume, attack: 0.5, release: beat * 1.4, cutoff: 420 });
  }
  for (const b of [0, 2]) drum(out, 38, at(b), b ? 0.17 : 0.24, 0.3);
  for (const b of [0.5, 1.5, 3]) hit(out, [out.dry, out.wet], at(b), 0.05, 0.13, 2600);
  for (const b of [1.25, 2.75, 3.5, 3.75]) hit(out, [out.dry], at(b), 0.03, 0.045, 4200);
  // Shimmer
  if (n % 2 === 0) for (const [i, midi] of [88, 89, 92, 95].entries()) {
    play(out, [out.wet], { type: "sine", midi: midi + (n % 8 === 4 ? 1 : 0), at: at(i * 0.5), length: beat * 2, volume: 0.018, attack: beat, release: beat * 2, cutoff: 9000, vibrato: 30 });
  }
  if (n < 4) return;
  const round = Math.floor((n - 4) / 8);
  if (n >= 20) return;
  for (const [midi, b, long, before] of inBar(MIRAGE_TUNE, (n - 4) % 8, 4)) {
    // Quick note above first, the way a lute player decorates
    if (long >= 1) string(out, midi + 1, at(b) - 0.07, 0.06, 1700, 0.08);
    string(out, midi, at(b), 0.13, 2000, 0.45);
    if (long >= 2) for (let i = 1; i < long * 4; i++) string(out, midi, at(b + i / 4), 0.05 * (1 - i / (long * 4)), 1500, 0.12);
    if (round) play(out, [out.wet, out.dry], { type: "triangle", midi: midi + 12, from: before && before + 12, at: at(b), length: long * beat - 0.05, volume: 0.05, attack: 0.09, release: 0.2, cutoff: 2400, vibrato: 30, slide: 0.12 });
  }
});

const MACHINE: Array<[number, number[]]> = [
  [28, [52, 55, 59]], [28, [52, 55, 59]], [36, [52, 55, 60]], [35, [51, 54, 59]],
  [28, [52, 55, 59]], [36, [52, 55, 60]], [39, [51, 55, 58]], [28, [52, 55, 59]],
];
const MACHINE_TUNE: Tune = [
  [71, 3], [70, 2], [67, 4], [0, 1], [72, 3], [71, 2], [66, 5],
  [76, 2], [75, 1], [71, 2], [72, 3], [67, 2], [70, 2], [67, 3], [64, 5],
];
/** Something huge and very old is ticking under the sand, in fives. */
const desertMachine = song(126, 5, 24, (out, n, at, beat) => {
  const [root, chord] = MACHINE[n % 8]!;
  const bass = root < 33 ? root + 12 : root;
  // Pistons
  for (const b of [0, 1.5, 3]) drum(out, 31, at(b), 0.3, 0.3);
  for (const [b, up] of [[0, 0], [1.5, 0], [2, 3], [3, 6], [4, 5]] as const) {
    play(out, [out.dry, out.wet], { type: "sawtooth", midi: bass + up, at: at(b), length: 0.17, volume: 0.13, attack: 0.012, release: 0.12, cutoff: 750 });
    play(out, [out.dry], { type: "square", midi: bass + up + 12.08, at: at(b), length: 0.12, volume: 0.03, attack: 0.012, release: 0.1, cutoff: 1100 });
  }
  // Ticking, and metal struck somewhere below
  for (let b = 0; b < 5; b += 0.5) play(out, [out.dry], { type: "square", midi: b % 1 ? 98 : 103, at: at(b), length: 0.004, volume: 0.02, attack: 0.001, release: 0.018, cutoff: 9000 });
  for (const midi of [67.3, 74.6, 81.9]) play(out, [out.wet, out.dry], { type: "sine", midi, at: at(n % 2 ? 4 : 2), length: 0.01, volume: 0.035, attack: 0.002, release: 0.9 });
  if (n >= 4) for (const midi of chord) play(out, [out.wet, out.dry], { type: "sawtooth", midi: midi + (n % 2 ? 0.05 : -0.05), at: at(0), length: beat * 4, volume: 0.022, attack: beat, release: beat, cutoff: 800 });
  if (n >= 8 && n < 16) lead(out, "sine", inBar(MACHINE_TUNE, n - 8, 5), at, beat, 0.13, { vibrato: 45, slide: 0.28, attack: 0.09 });
  if (n >= 16) lead(out, "sawtooth", inBar(MACHINE_TUNE, n - 16, 5), at, beat, 0.07, { up: -12, cutoff: 1500, vibrato: 14 });
});

// Ocean

const TIDE: Array<[number, number[]]> = [
  [38, [66, 69, 73, 78]], [35, [66, 69, 74, 78]], [31, [67, 71, 74, 78]], [33, [64, 69, 73, 76]],
  [30, [64, 69, 73, 76]], [31, [66, 71, 74, 79]], [28, [67, 71, 74, 79]], [33, [67, 71, 74, 76]],
];
const TIDE_TUNE: Tune = [
  [78, 2], [76, 1], [74, 3], [71, 2], [74, 1], [73, 3],
  [69, 1], [73, 1], [76, 1], [74, 2], [71, 1], [67, 1], [71, 1], [76, 1], [76, 2], [73, 1],
];
/** A slow waltz on glass bells, with waves and something large singing far below. */
const oceanTide = song(96, 3, 24, (out, n, at, beat) => {
  const [bass, chord] = TIDE[n % 8]!;
  play(out, [out.dry, out.wet], { type: "triangle", midi: bass + 12, at: at(0), length: beat * 2, volume: 0.13, attack: 0.05, release: beat, cutoff: 500 });
  [0, 1, 2, 3, 2, 1].forEach((i, k) => play(out, [out.dry, out.wet], { type: "sine", midi: chord[i]! + 12, at: at(k / 2), length: 0.01, volume: 0.055, attack: 0.004, release: 0.9, cutoff: 9000 }));
  for (const midi of chord.slice(0, 3)) play(out, [out.wet], { type: "sawtooth", midi: midi - 12, at: at(0), length: beat * 2, volume: 0.02, attack: beat, release: beat * 1.5, cutoff: 700 });
  if (n % 2 === 0) hit(out, [out.wet, out.dry], at(0), 2.6, 0.05, 700);
  if (n % 4 === 1) play(out, [out.wet, out.dry], { type: "sine", midi: 50, from: 57, at: at(1), length: beat * 2, volume: 0.1, attack: 0.5, release: 1, slide: 1.4, vibrato: 25 });
  if (n % 4 === 2) [0, 0.14, 0.3].forEach((b, i) => plip(out, 74 + i * 3, at(2 + b), 0.035));
  if (n >= 8 && n < 16) lead(out, "sine", inBar(TIDE_TUNE, n - 8, 3), at, beat, 0.12, { vibrato: 20, slide: 0.14, attack: 0.08 });
  if (n >= 16) lead(out, "triangle", inBar(TIDE_TUNE, n - 16, 3), at, beat, 0.09, { up: -12, cutoff: 1500, vibrato: 20, slide: 0.14, attack: 0.1 });
});

export const SONGS = { jungleSafari, jungleCanopy, jungleSwamp, desertRiders, desertMirage, desertMachine, oceanTide } satisfies Record<string, Track>;
