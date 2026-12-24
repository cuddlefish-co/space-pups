import { type Out, type Track, hit, hz, play } from "./synth.ts";

/**
 * Themes for the worlds. Each one is written out bar by bar and loops. The
 * ones no world uses are spare: any level can name one as its `music`.
 *
 * Every new song has a theremin in it somewhere: see `theremin` below.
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

/**
 * The theremin: one voice that never lets go of its note. It starts each glide
 * a little early, takes longer over wide ones, goes slightly too far and settles, and its wobble
 * grows while it holds. It is given a whole tune, and plays the phrases (up to a rest) that start in this bar.
 */
function theremin(out: Out, tune: Tune, bar: number, beats: number, at: (b: number) => number, beat: number, volume: number, up = 0) {
  const phrases: Array<{ from: number; notes: Array<[number, number, number]> }> = [];
  let b = 0, resting = true;
  for (const [midi, long] of tune) {
    if (midi && resting) phrases.push({ from: b, notes: [] });
    if (midi) phrases.at(-1)!.notes.push([midi + up, b, long]);
    resting = !midi;
    b += long;
  }
  const { ctx } = out;
  for (const { from, notes } of phrases) {
    if (from < bar * beats || from >= (bar + 1) * beats) continue;
    const time = (x: number) => at(x - bar * beats);
    const [last, lastAt, lastLong] = notes.at(-1)!;
    const start = Math.max(ctx.currentTime, time(from) - 0.12), end = time(lastAt + lastLong);
    const level = ctx.createGain(), wobble = ctx.createGain(), lfo = ctx.createOscillator();
    lfo.frequency.value = 5.1 + (last % 5) * 0.12;
    lfo.connect(wobble);
    // Nearly a pure tone, with a little reed in it so that a phone can play the low notes
    for (const [type, part, cutoff] of [["sine", 1, 9000], ["sawtooth", 0.2, 1500]] as const) {
      const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      osc.type = type;
      filter.type = "lowpass";
      filter.frequency.value = cutoff;
      gain.gain.value = part;
      wobble.connect(osc.detune);
      osc.frequency.setValueAtTime(hz(notes[0]![0] - 4), start);
      notes.forEach(([midi, x], i) => {
        const gap = midi - (i ? notes[i - 1]![0] : midi - 4);
        const go = i ? time(x) - 0.07 : start;
        const over = Math.sign(gap) * Math.min(0.35, Math.abs(gap) * 0.05);
        osc.frequency.setTargetAtTime(hz(midi + over), go, 0.04 + Math.abs(gap) * 0.005);
        osc.frequency.setTargetAtTime(hz(midi), go + 0.24, 0.07);
      });
      osc.connect(filter).connect(gain).connect(level);
      osc.start(start);
      osc.stop(end + 0.7);
    }
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(volume, start + 0.4);
    wobble.gain.setValueAtTime(0, start);
    for (const [, x, long] of notes) {
      const go = time(x), hold = long * beat;
      // The other hand dips the volume on the way to each note
      if (x > from) level.gain.setTargetAtTime(volume * 0.62, go - 0.1, 0.04);
      if (x > from) level.gain.setTargetAtTime(volume, go + 0.03, 0.09);
      wobble.gain.setTargetAtTime(7, go, 0.05);
      if (hold > 0.5) wobble.gain.setTargetAtTime(hold > 1.6 ? 42 : 28, go + 0.25, 0.3);
    }
    level.gain.setTargetAtTime(0, end - 0.1, 0.13);
    level.connect(out.dry);
    level.connect(out.wet);
    lfo.start(start);
    lfo.stop(end + 0.7);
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

// Baja: three kinds of music from the west and northwest of Mexico. The tunes are our own.

/** A second voice under a tune: a note of the chord if the tune is on one, and otherwise a third down the scale. */
function under(midi: number, chord: readonly number[], scale: readonly number[]) {
  const has = (notes: readonly number[], n: number) => notes.some((c) => (c - n) % 12 === 0);
  const from = has(chord, midi) ? chord : scale;
  for (let down = 3; down < 10; down++) if (has(from, midi - down)) return midi - down;
  return midi - 12;
}
const major = (root: number) => [0, 2, 4, 5, 7, 9, 11].map((n) => root + n);

/** Button accordion: reeds a hair apart, so they beat against each other. */
function accordion(out: Out, midi: number, at: number, length: number, volume = 0.045) {
  for (const [apart, part] of [[-0.09, 1], [0.09, 1], [12, 0.35]] as const) {
    play(out, [out.dry, out.wet], { type: apart === 12 ? "square" : "sawtooth", midi: midi + apart, at, length: Math.max(0.05, length - 0.05), volume: volume * part, attack: 0.018, release: 0.05, cutoff: 3000 });
  }
}
/** A wind instrument that scoops up into its longer notes. */
function reed(out: Out, type: OscillatorType, midi: number, at: number, length: number, volume: number, cutoff: number) {
  play(out, [out.dry, out.wet], { type, midi, from: length > 0.35 ? midi - 0.8 : undefined, slide: 0.06, at, length: Math.max(0.05, length - 0.06), volume, attack: 0.025, release: 0.07, cutoff, vibrato: length > 0.45 ? 20 : undefined });
}
/** Trumpets and trombones. */
function brass(out: Out, midi: number, at: number, length: number, volume: number, cutoff = 3600) {
  for (const apart of [-0.06, 0.06]) play(out, [out.dry, out.wet], { type: "sawtooth", midi: midi + apart, at, length: Math.max(0.05, length - 0.06), volume, attack: 0.02, release: 0.06, cutoff, vibrato: length > 0.45 ? 24 : undefined });
}
/** Two violins on one note. */
function violins(out: Out, midi: number, at: number, length: number, volume: number) {
  for (const apart of [-0.08, 0.05]) play(out, [out.dry, out.wet], { type: "sawtooth", midi: midi + apart, at, length: Math.max(0.06, length - 0.05), volume, attack: 0.04, release: 0.09, cutoff: 4200, vibrato: length > 0.3 ? 24 : undefined });
}
/** A plucked or blown bass, with enough an octave up to be heard on a phone. */
function low(out: Out, midi: number, at: number, length: number, volume: number, blown = false) {
  play(out, [out.dry], { type: blown ? "sawtooth" : "triangle", midi, at, length, volume, attack: blown ? 0.02 : 0.005, release: 0.12, cutoff: blown ? 520 : 900 });
  play(out, [out.dry], { type: "triangle", midi: midi + 12, at, length: length * 0.7, volume: volume * 0.5, attack: blown ? 0.02 : 0.004, release: 0.1, cutoff: 1500 });
}
/** One stroke across the strings, a moment apart. */
const strum = (out: Out, chord: readonly number[], at: number, volume: number, up = false) =>
  (up ? [...chord].reverse() : chord).forEach((midi, i) => string(out, midi, at + i * 0.009, volume, 3000, 0.13));
/** A cheer from the back, as a pup would do it. */
const cheer = (out: Out, at: number) => {
  play(out, [out.wet, out.dry], { type: "sine", midi: 88, from: 74, slide: 0.22, at, length: 0.45, volume: 0.035, attack: 0.04, release: 0.1, vibrato: 60 });
  play(out, [out.wet, out.dry], { type: "sine", midi: 77, from: 90, slide: 0.4, at: at + 0.56, length: 0.3, volume: 0.03, attack: 0.03, release: 0.16, vibrato: 60 });
};

const G: [number, number[]] = [43, [59, 62, 67]];
const D7: [number, number[]] = [38, [60, 62, 66, 69]];
const C: [number, number[]] = [36, [60, 64, 67]];
const POLKA = [G, G, G, D7, D7, D7, D7, G, C, C, G, G, D7, D7, G, G];
const POLKA_TUNE: Tune = [
  [74, 0.5], [71, 0.5], [74, 0.5], [79, 0.5], [83, 1], [81, 0.5], [79, 0.5],
  [78, 0.5], [79, 0.5], [76, 0.5], [79, 0.5], [74, 2],
  [71, 0.5], [74, 0.5], [79, 0.5], [83, 0.5], [86, 1], [83, 0.5], [79, 0.5],
  [81, 1.5], [78, 0.5], [74, 2],
  [72, 0.5], [74, 0.5], [78, 0.5], [81, 0.5], [84, 1], [83, 0.5], [81, 0.5],
  [79, 0.5], [78, 0.5], [76, 0.5], [78, 0.5], [74, 2],
  [84, 0.5], [83, 0.5], [81, 0.5], [79, 0.5], [78, 0.5], [76, 0.5], [74, 0.5], [78, 0.5],
  [79, 1], [83, 0.5], [79, 0.5], [79, 1], [0, 1],
  // The second half
  [76, 1.5], [79, 0.5], [84, 2],
  [83, 0.5], [81, 0.5], [79, 0.5], [76, 0.5], [72, 2],
  [74, 1.5], [79, 0.5], [83, 2],
  [81, 0.5], [79, 0.5], [78, 0.5], [76, 0.5], [74, 2],
  [78, 1.5], [81, 0.5], [84, 2],
  [83, 0.5], [84, 0.5], [81, 0.5], [78, 0.5], [74, 1], [76, 0.5], [78, 0.5],
  [79, 1], [83, 1], [86, 1], [83, 1],
  [79, 3], [0, 1],
];
/** A norteño polka, as at a ranch dance in Baja: accordion, twelve-string guitar, plucked bass, snare and a saxophone. */
const desertNorteno = song(124, 4, 32, (out, n, at, beat) => {
  const [bass, chord] = POLKA[n % 16]!;
  const again = n >= 16, second = n % 16 >= 8;
  for (let b = 0; b < 4; b++) {
    low(out, bass + (b % 2 ? (bass > 40 ? -5 : 7) : 0), at(b), 0.14, 0.2);
    strum(out, chord, at(b + 0.5), 0.032);
    hit(out, [out.dry], at(b), 0.04, 0.05, 2400);
    hit(out, [out.dry, out.wet], at(b + 0.5), 0.09, 0.13, 2300);
  }
  // The bass walks and the snare rolls into each new line
  if (n % 4 === 3) {
    for (let i = 0; i < 4; i++) hit(out, [out.dry, out.wet], at(3 + i / 4), 0.06, 0.08 + i * 0.025, 2300);
    if (second) [0, 2, 4].forEach((up, i) => string(out, bass + 12 + up, at(3 + i / 3), 0.09, 1600, 0.2));
  }
  for (const [midi, b, long] of inBar(POLKA_TUNE, n % 16, 4)) {
    const third = under(midi, chord, major(67));
    // They take turns: the accordion has the first half, and the saxophone the second
    if (!second || again) for (const note of [midi, third]) accordion(out, note, at(b), long * beat, again && second ? 0.036 : 0.043);
    if (second || again) reed(out, "sawtooth", midi - 12, at(b), long * beat, second ? 0.085 : 0.045, 1900);
  }
  // Runs on the accordion while the saxophone holds its long notes
  if (second && !again && n % 2 === 0) [0, 1, 2, 1].forEach((i, k) => accordion(out, chord[i]! + 24, at(2 + k / 2), 0.2, 0.026));
  if (n === 15) cheer(out, at(2.5));
});

const Bb: [number, number[]] = [46, [58, 62, 65]];
const Bb7: [number, number[]] = [46, [58, 62, 68]];
const F7: [number, number[]] = [41, [57, 60, 63]];
const Eb: [number, number[]] = [39, [58, 63, 67]];
const Ebm: [number, number[]] = [39, [58, 63, 66]];
const VALS = [Bb, Bb, Bb, F7, F7, F7, F7, Bb, Bb, Bb7, Eb, Eb, Ebm, Bb, F7, Bb];
const VALS_TUNE: Tune = [
  [77, 2], [74, 1], [77, 1], [79, 1], [77, 1], [82, 3], [81, 1], [79, 1], [75, 1],
  [77, 2], [75, 1], [72, 1], [75, 1], [77, 1], [81, 2], [79, 1], [77, 3],
  [82, 2], [81, 1], [80, 1], [82, 1], [80, 1], [79, 3], [75, 1], [79, 1], [82, 1],
  [82, 2], [78, 1], [77, 2], [74, 1], [75, 1], [72, 1], [69, 1], [70, 2], [0, 1],
];
/** A brass band waltz from Sinaloa, across the water from Baja: tuba, big drum, clarinets, trumpets and trombones. */
const desertBanda = song(172, 3, 48, (out, n, at, beat) => {
  const [bass, chord] = VALS[n % 16]!;
  const part = Math.floor(n / 16);
  low(out, n % 2 ? bass - 5 : bass, at(0), beat * 0.6, 0.2, true);
  // The tuba shows off at the end of a line
  if (n % 4 === 3) [[1, 4], [2, 7]].forEach(([b, up]) => low(out, bass + up!, at(b!), beat * 0.4, 0.15, true));
  for (const b of [1, 2]) for (const midi of chord) brass(out, midi, at(b), 0.13, 0.014, 1500);
  drum(out, 36, at(0), 0.26, 0.24);
  for (const b of [1, 2]) hit(out, [out.dry, out.wet], at(b), 0.08, 0.1, 2200);
  if (n % 2 === 0) hit(out, [out.dry, out.wet], at(0), 0.4, 0.06, 6500);
  if (n % 8 === 7) for (let i = 0; i < 6; i++) hit(out, [out.dry, out.wet], at(1 + i / 3), 0.07, 0.07 + i * 0.02, 2000);
  for (const [midi, b, long] of inBar(VALS_TUNE, n % 16, 3)) {
    const third = under(midi, chord, major(70));
    if (part !== 1) for (const note of [midi, third]) {
      // Long notes are trilled
      if (long === 3) for (let i = 0; i < 9; i++) reed(out, "square", note + (i % 2 ? 2 : 0), at(b + i / 4), beat / 4 + 0.05, 0.034, 2600);
      else reed(out, "square", note, at(b), long * beat, 0.036, 2600);
    }
    if (part >= 1) for (const note of [midi, third]) brass(out, note, at(b), long * beat, part === 1 ? 0.036 : 0.024);
    if (part === 2) brass(out, midi - 12, at(b), long * beat, 0.03, 1700);
  }
  // Clarinets answer the trumpets
  if (part === 1 && n % 4 === 2) [0, 1, 2, 1, 2, 0].forEach((i, k) => reed(out, "square", chord[i]! + (k > 2 ? 24 : 12), at(k / 2), beat / 2, 0.03, 2600));
  if (part < 2 && n % 16 === 15) cheer(out, at(0.5));
});

const Dmaj: [number, number[]] = [38, [62, 66, 69]];
const A7: [number, number[]] = [45, [61, 64, 67, 69]];
const Gmaj: [number, number[]] = [43, [59, 62, 67]];
const SON = [[Dmaj, A7], [A7, Dmaj], [Dmaj, A7], [A7, Dmaj], [Gmaj, Dmaj], [A7, Dmaj], [Gmaj, Dmaj], [A7, Dmaj]];
const SON_TUNE: Tune = [
  [78, 2], [76, 1], [74, 3], [76, 2], [79, 2], [81, 2],
  [85, 2], [83, 1], [81, 3], [78, 2], [81, 2], [74, 2],
  [81, 2], [83, 1], [86, 3], [85, 2], [83, 2], [79, 2],
  [76, 1], [78, 1], [79, 1], [81, 3], [78, 2], [76, 2], [74, 2],
  [83, 2], [81, 1], [79, 3], [81, 2], [78, 2], [74, 2],
  [79, 2], [78, 1], [76, 3], [74, 2], [78, 2], [81, 2],
  [86, 1], [85, 1], [83, 1], [79, 3], [81, 2], [86, 2], [81, 2],
  [79, 1], [78, 1], [76, 1], [73, 3], [74, 4], [0, 2],
];
/** A mariachi son from Jalisco. Six quick beats go by as two threes and then as three twos, over and over. */
const desertMariachi = song(348, 12, 24, (out, n, at, beat) => {
  const part = Math.floor(n / 8);
  const chords = SON[n % 8]!;
  const chordAt = (b: number) => chords[b < 6 ? 0 : 1]!;
  for (const b of [0, 3, 6, 8, 10]) {
    const [bass] = chordAt(b);
    low(out, bass + (b === 3 || b === 8 ? 7 : 0) - (bass > 42 && (b === 3 || b === 8) ? 12 : 0), at(b), 0.15, 0.2);
  }
  // Strong strokes with the bass, and light ones back up in between
  for (const [b, volume] of [[0, 0.036], [2, 0.018], [3, 0.032], [5, 0.02], [6, 0.038], [7, 0.016], [8, 0.034], [9, 0.016], [10, 0.034], [11, 0.018]] as const) {
    strum(out, chordAt(b)[1], at(b), volume, volume < 0.03);
  }
  for (const [midi, b, long] of inBar(SON_TUNE, n % 8, 12)) {
    const notes = [midi, under(midi, chordAt(b)[1], major(62))];
    if (part !== 1) for (const note of notes) violins(out, note, at(b), long * beat, 0.036);
    // The trumpets have the middle to themselves, and at the end only every other line
    if (part === 1 || (part === 2 && n % 4 >= 2)) for (const note of notes) brass(out, note, at(b), long * beat, part === 1 ? 0.042 : 0.03);
  }
  // Violins hold the chord behind the trumpets
  if (part === 1) for (const half of [0, 6]) for (const midi of chordAt(half)[1].slice(0, 3)) violins(out, midi, at(half), beat * 6, 0.011);
  if (n === 7 || n === 15) cheer(out, at(7));
});

// The part of Baja that comes before the crash is fixed: slower and darker, all with a theremin. The tunes are our own.

const harmonicMinor = (root: number) => [0, 2, 3, 5, 7, 8, 11].map((n) => root + n);
/** A piano: a soft hammer, and strings that ring on. */
function piano(out: Out, midi: number, at: number, volume: number, ring = 1.6) {
  play(out, [out.dry, out.wet], { type: "triangle", midi, at, length: 0.02, volume, attack: 0.004, release: ring, cutoff: 1500 });
  play(out, [out.dry, out.wet], { type: "sine", midi: midi + 12.03, at, length: 0.01, volume: volume * 0.3, attack: 0.003, release: ring * 0.45 });
  play(out, [out.dry], { type: "sawtooth", midi, at, length: 0.01, volume: volume * 0.35, attack: 0.002, release: 0.16, cutoff: 1900 });
}
/** Boot heels on boards. */
const heel = (out: Out, at: number, volume: number) => {
  drum(out, 47, at, volume, 0.05);
  hit(out, [out.dry, out.wet], at, 0.045, volume * 0.8, 1300);
};

const Dm: [number, number[]] = [38, [57, 62, 65]];
const Gm: [number, number[]] = [43, [58, 62, 67]];
const BbLow: [number, number[]] = [34, [58, 62, 65]];
const EbLow: [number, number[]] = [39, [58, 63, 67]];
const ALow: [number, number[]] = [33, [57, 61, 64, 67]];
const NIGHT = [Dm, Dm, Gm, Dm, BbLow, EbLow, ALow, Dm];
const NIGHT_TUNE: Tune = [
  [69, 6], [74, 4], [72, 2],
  [70, 3], [69, 3], [65, 6],
  [67, 3], [70, 3], [74, 6],
  [72, 2], [70, 2], [69, 6], [0, 2],
  [74, 6], [77, 4], [76, 2],
  [75, 6], [70, 3], [67, 3],
  [69, 3], [73, 3], [76, 4], [79, 2],
  [74, 8], [0, 4],
];
/** What the theremin has far above while the accordion has the tune. */
const NIGHT_FAR: Tune = [[81, 10], [82, 12], [79, 14], [77, 8], [0, 4], [82, 12], [79, 12], [81, 6], [85, 6], [86, 8], [0, 4]];
/** A calabaceado, the cowboy dance of Baja, at a walk and in the dark. It keeps the huapango's six against three, boot heels and all. */
const desertCalabaceado = song(176, 12, 24, (out, n, at, beat) => {
  const [bass, chord] = NIGHT[n % 8]!;
  const part = Math.floor(n / 8);
  for (const [b, up] of [[0, 0], [3, 7], [6, 0], [8, 7], [10, 0]] as const) low(out, bass + up, at(b), beat * 1.4, b ? 0.13 : 0.18);
  // A baritone twelve-string, let ring
  for (const [b, i] of [[1, 0], [2, 1], [4, 2], [5, 1], [7, 0], [9, 2], [11, 1]] as const) string(out, chord[i]!, at(b), 0.07, 1500, 0.9);
  for (const [b, volume] of [[0, 0.13], [3, 0.07], [6, 0.11], [8, 0.06], [10, 0.09], [10.5, 0.05]] as const) heel(out, at(b), volume);
  if (n % 4 === 3) for (let i = 0; i < 5; i++) heel(out, at(9 + i / 2), 0.05 + i * 0.012);
  // The accordion breathes in and out below
  for (const midi of chord.slice(0, 3)) for (const apart of [-0.07, 0.07]) play(out, [out.dry, out.wet], { type: "sawtooth", midi: midi + apart, at: at(0), length: beat * 7, volume: 0.011, attack: beat * 3, release: beat * 4, cutoff: 1300 });
  if (n === 3) theremin(out, [[69, 5], [74, 4], [73, 9], [0, 1]], 0, 12, at, beat, 0.05, 12);
  if (part === 1) theremin(out, NIGHT_TUNE, n - 8, 12, at, beat, 0.115);
  if (part === 2) {
    for (const [midi, b, long] of inBar(NIGHT_TUNE, n - 16, 12)) for (const note of [midi, under(midi, chord, harmonicMinor(62))]) accordion(out, note - 12, at(b), long * beat, 0.034);
    theremin(out, NIGHT_FAR, n - 16, 12, at, beat, 0.055);
  }
});

// Each bass, and the notes its chord is spread over
const NOCTURNE: Array<[number, number[]]> = [
  [36, [51, 55, 60, 63]], [35, [50, 55, 59, 62]], [34, [51, 55, 60, 63]], [33, [53, 57, 60, 65]],
  [44, [51, 56, 60, 63]], [41, [53, 56, 60, 65]], [43, [53, 59, 62, 65]], [31, [53, 56, 59, 62]],
  [39, [55, 58, 63, 67]], [38, [53, 58, 62, 65]], [36, [51, 55, 60, 63]], [44, [51, 56, 60, 63]],
  [41, [53, 56, 60, 65]], [37, [53, 56, 61, 65]], [43, [53, 55, 59, 62]], [36, [51, 55, 60, 63]],
];
const NOCTURNE_TUNE: Tune = [
  [79, 1.5], [77, 0.5], [75, 1], [74, 1], [74, 2], [71, 1], [67, 1],
  [72, 1.5], [74, 0.5], [75, 1], [79, 1], [81, 2], [77, 1], [0, 1],
  [80, 1.5], [79, 0.5], [75, 1], [72, 1], [77, 2], [72, 1], [68, 1],
  [71, 1], [74, 1], [77, 1], [80, 1], [79, 3], [0, 1],
  [82, 1.5], [79, 0.5], [75, 1], [79, 1], [77, 2], [74, 1], [70, 1],
  [75, 1.5], [74, 0.5], [72, 1], [75, 1], [80, 3], [0, 1],
  [80, 1], [79, 1], [77, 1], [72, 1], [77, 2], [73, 1], [68, 1],
  [67, 1], [71, 1], [74, 1.5], [71, 0.5], [72, 3], [0, 1],
];
/** A sad song at the piano, after the romantic ones of Manuel Ponce. The piano has it first, and then the theremin sings it. */
const desertNocturne = song(63, 4, 32, (out, n, at, beat) => {
  const [bass, notes] = NOCTURNE[n % 16]!;
  const sung = n >= 16;
  piano(out, bass, at(0), 0.15, 2.8);
  piano(out, bass + 12, at(0), 0.06, 2.2);
  [0, 1, 2, 3, 2, 1, 2].forEach((i, k) => piano(out, notes[i]!, at((k + 1) / 2) + (k % 2) * 0.012, k === 3 ? 0.062 : 0.05, 1.5));
  for (const [midi, b, long] of inBar(NOCTURNE_TUNE, n % 16, 4)) {
    // A little late, as a singer would be
    if (!sung) piano(out, midi, at(b) + 0.03, 0.15, Math.min(2.4, long * beat + 0.6));
    else if (b === 0) piano(out, midi + 12, at(b), 0.03, 1.8);
  }
  if (sung) {
    theremin(out, NOCTURNE_TUNE, n - 16, 4, at, beat, 0.12);
    for (const midi of notes.slice(1)) violins(out, midi, at(0), beat * 4, 0.008);
  } else if (n % 8 === 7) {
    theremin(out, [[80, 1], [79, 1.6]], 0, 4, (b) => at(b + 1.4), beat, 0.06, 0);
  }
});

const MARCH: Array<[number, number[]]> = [
  [41, [56, 60, 65]], [41, [56, 60, 65]], [37, [56, 61, 65]], [36, [55, 58, 64]],
  [41, [56, 60, 65]], [34, [58, 61, 65]], [36, [55, 58, 64]], [41, [56, 60, 65]],
];
const MARCH_TUNE: Tune = [
  [72, 2], [68, 1], [72, 1], [77, 3], [75, 1], [73, 2], [77, 1], [80, 1], [79, 3], [0, 1],
  [80, 1.5], [79, 0.5], [77, 1], [72, 1], [73, 2], [77, 1], [73, 1], [72, 1], [76, 1], [79, 1], [82, 1], [77, 3], [0, 1],
];
/** A village brass band on a slow walk at night: big drum, tuba, trombones, a bell, and clarinets at the end. */
const desertProcession = song(60, 4, 24, (out, n, at, beat) => {
  const [bass, chord] = MARCH[n % 8]!;
  const part = Math.floor(n / 8);
  for (const b of [0, 2]) {
    low(out, bass + (b ? (bass > 40 ? -5 : 7) : 0), at(b), beat * 0.9, 0.17, true);
    drum(out, 34, at(b), b ? 0.18 : 0.27, 0.5);
  }
  // A loose snare drags behind
  for (const [b, volume] of [[1, 0.06], [2.75, 0.03], [3, 0.07], [3.5, 0.035], [3.75, 0.045]] as const) hit(out, [out.dry, out.wet], at(b), 0.16, volume, 1500);
  if (n % 4 === 0) for (const [midi, volume] of [[65, 0.05], [77.4, 0.03], [84.2, 0.02]] as const) play(out, [out.wet, out.dry], { type: "sine", midi, at: at(0), length: 0.02, volume, attack: 0.003, release: 3.4 });
  for (const midi of chord) brass(out, midi - (midi > 60 ? 12 : 0), at(1), beat * 2.6, 0.013, 900);
  const notes = inBar(MARCH_TUNE, n % 8, 4);
  if (part !== 1) for (const [midi, b, long] of notes) brass(out, midi - 12, at(b), long * beat, part ? 0.03 : 0.045, 1500);
  if (part === 2) for (const [midi, b, long] of notes) for (const note of [midi, under(midi, chord, harmonicMinor(65))]) reed(out, "square", note, at(b), long * beat, 0.016, 2000);
  if (part) theremin(out, MARCH_TUNE, n % 8, 4, at, beat, part === 1 ? 0.12 : 0.075, part === 1 ? 0 : 12);
  else if (n % 4 === 3) theremin(out, [[84, 1], [79, 1.6]], 0, 4, (b) => at(b + 1.3), beat, 0.05, 0);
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

export const SONGS = { jungleSafari, jungleCanopy, jungleSwamp, desertRiders, desertMirage, desertMachine, desertNorteno, desertBanda, desertMariachi, desertCalabaceado, desertNocturne, desertProcession, oceanTide } satisfies Record<string, Track>;
