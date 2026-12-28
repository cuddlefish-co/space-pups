/** How the first cutscene of the ocean zone is timed, and which animals the saucer passes at which depth. */

/** Where each animal really lives, in metres below the surface: from, to, and who says so. */
export const LIFE = {
  sardine: [0, 200, "near the surface"],
  turtle: [0, 200, "near the surface"],
  seal: [0, 200, "harbor seal, near the surface"],
  manta: [0, 200, "near the surface"],
  swordfish: [0, 550, "fishbase.org/summary/226"],
  squid: [180, 400, "Humboldt squid by day, sciencedaily.com, 2007"],
  lanternfish: [300, 1500, "by day, en.wikipedia.org/wiki/Lanternfish"],
  whale: [0, 1000, "sperm whale, often down to 600, NOAA"],
  siphonophore: [600, 1800, "woolly siphonophore, MBARI"],
  gulper: [500, 3000, "gulper eel, MBARI"],
  atolla: [1000, 4000, "twilightzone.whoi.edu, Atolla jellyfish"],
  tripod: [878, 4720, "tripod fish Bathypterois grallator, FishBase"],
  seaPig: [1000, 6000, "MBARI"],
  shrimp: [4534, 7571, "Benthesicymus crenatus, PMC12976738"],
  dumbo: [1000, 6957, "dumbo octopus, the deepest one filmed"],
  comb: [4534, 9136, "comb jellies in trenches, PMC12976738"],
  crossota: [5110, 6023, "PMC12976738"],
  jelly: [5110, 9773, "trachymedusae in trenches, PMC12976738"],
  snailfish: [6023, 8336, "PMC12976738, and the Natural History Museum for the deepest"],
  amphipod: [6937, 9773, "PMC12976738"],
} as const satisfies Record<string, readonly [number, number, string]>;
export type Animal = keyof typeof LIFE;
/** What each is called on the screen. */
export const NAMES: Record<Animal, string> = {
  sardine: "Sardines", turtle: "Green turtle", seal: "Harbor seal", manta: "Manta ray", swordfish: "Swordfish", squid: "Humboldt squid", lanternfish: "Lanternfish", whale: "Sperm whale",
  siphonophore: "Siphonophore", gulper: "Gulper eel", atolla: "Atolla jellyfish", tripod: "Tripod fish", seaPig: "Sea pig", shrimp: "Deep-sea shrimp", dumbo: "Dumbo octopus",
  comb: "Comb jelly", crossota: "Crossota jellyfish", jelly: "Trench jellyfish", snailfish: "Snailfish", amphipod: "Amphipods",
};

/** The parts of the story in order: how long each lasts, and the depth at its start and end. */
export const BEATS = [
  { id: "slice", secs: 2.8, from: 0, to: 12 },
  { id: "sunlit", secs: 4.4, from: 12, to: 28 },
  /** From inside: a seal looks in. */
  { id: "seal", secs: 3.4, from: 28, to: 34 },
  { id: "twilight", secs: 7, from: 34, to: 600 },
  /** From inside: the eye of a whale. */
  { id: "whale", secs: 4, from: 600, to: 620 },
  { id: "midnight", secs: 6.6, from: 620, to: 4400 },
  /** Teetering on the edge of the trench. */
  { id: "edge", secs: 11.6, from: 4700, to: 4700 },
  /** Down the canyon, off one wall and then the other. */
  { id: "trench", secs: 10, from: 4900, to: 7400 },
  /** The same view goes on: the landing, the rock, the light going up without them, and a long dark until one of them finds its headlamp. */
  { id: "floor", secs: 23.4, from: 7400, to: 7400 },
  { id: "chart", secs: 4, from: 0, to: 7400 },
] as const;
export type BeatId = (typeof BEATS)[number]["id"];

/** An animal the saucer sinks past: where on the screen it is when the saucer reaches its depth, and how large. */
export interface Sighting {
  what: Animal;
  depth: number;
  x: number;
  y: number;
  size: number;
  turn?: number;
  /** Facing left. */
  flip?: boolean;
  /** Its own speed to the side, in pixels a second. */
  swim?: number;
  /** Things further away go by more slowly. */
  near?: number;
}

export const SIGHTINGS: Partial<Record<BeatId, readonly Sighting[]>> = {
  sunlit: [
    { what: "sardine", depth: 17, x: 330, y: 620, size: 1, near: 0.8 },
    { what: "turtle", depth: 21, x: 130, y: 690, size: 1.15, turn: -0.2, swim: 20 },
    { what: "seal", depth: 28, x: 470, y: 330, size: 1.05, turn: 0.25, flip: true },
  ],
  twilight: [
    { what: "manta", depth: 70, x: 150, y: 640, size: 1.15, turn: -0.1, swim: 26, near: 0.7 },
    { what: "swordfish", depth: 190, x: 420, y: 830, size: 0.95, turn: -0.1, flip: true, swim: -60 },
    { what: "squid", depth: 290, x: 130, y: 720, size: 1, turn: -0.55 },
    { what: "squid", depth: 330, x: 565, y: 640, size: 0.72, turn: -0.7, near: 0.75 },
    { what: "lanternfish", depth: 430, x: 170, y: 820, size: 1, swim: 18 },
    { what: "lanternfish", depth: 520, x: 480, y: 800, size: 0.8, flip: true, swim: -14, near: 0.8 },
  ],
  midnight: [
    { what: "siphonophore", depth: 1300, x: 520, y: 780, size: 1, turn: -0.15, swim: 12 },
    { what: "gulper", depth: 2050, x: 170, y: 850, size: 1, turn: -0.1, swim: 24 },
    { what: "atolla", depth: 2600, x: 455, y: 800, size: 1.15, turn: 0.15 },
    { what: "atolla", depth: 3150, x: 120, y: 860, size: 0.75, turn: -0.2, near: 0.8 },
    { what: "dumbo", depth: 3700, x: 440, y: 830, size: 0.85 },
  ],
  trench: [
    { what: "comb", depth: 5180, x: 210, y: 640, size: 0.95, turn: 0.15 },
    { what: "crossota", depth: 5480, x: 440, y: 640, size: 1, turn: -0.1 },
    { what: "dumbo", depth: 5830, x: 170, y: 700, size: 0.95 },
    { what: "jelly", depth: 6150, x: 440, y: 640, size: 0.9 },
    { what: "comb", depth: 6480, x: 190, y: 690, size: 0.75, turn: -0.2 },
    { what: "jelly", depth: 6780, x: 425, y: 640, size: 0.75, turn: 0.1 },
    { what: "snailfish", depth: 6960, x: 165, y: 800, size: 0.95 },
    { what: "snailfish", depth: 7120, x: 470, y: 745, size: 0.8, flip: true },
  ],
};

/** Who is around where the saucer stops, or in a view that is not falling past them. */
export const AROUND: Partial<Record<BeatId, readonly Animal[]>> = {
  seal: ["seal", "sardine"],
  whale: ["whale"],
  edge: ["tripod", "seaPig", "dumbo", "shrimp"],
  floor: ["snailfish", "amphipod", "jelly"],
};

/** How deep the map of the sea is at a height on the screen. The zones are the ones in en.wikipedia.org/wiki/Abyssal_plain. */
export const SEA_LEVEL = 240;
const CHART: ReadonlyArray<readonly [y: number, metres: number]> = [[SEA_LEVEL, 0], [378, 200], [520, 1000], [680, 3000], [820, 6000], [1100, 8000]];
const between = (rows: typeof CHART, [from, to]: [0, 1] | [1, 0], v: number) => {
  let i = 1;
  while (i < rows.length - 1 && v > rows[i]![from]) i++;
  const [a, b] = [rows[i - 1]!, rows[i]!];
  return a[to] + (b[to] - a[to]) * Math.max(0, Math.min(1, (v - a[from]) / (b[from] - a[from])));
};
export const chartDepth = (y: number) => between(CHART, [0, 1], y);
export const chartY = (metres: number) => between(CHART, [1, 0], metres);
/** The layers of the water, by how deep each one ends. */
export const ZONES = [["Sunlight zone", 200], ["Twilight zone", 1000], ["Midnight zone", 3000], ["Abyssal zone", 6000], ["Hadal zone", null]] as const;
/** How deep the plain is on the map. */
export const PLAIN = 4700;
export const ON_CHART: ReadonlyArray<{ what: Animal; x: number; y: number; size: number; turn?: number; flip?: boolean }> = [
  { what: "turtle", x: 172, y: 290, size: 0.42, turn: -0.1 },
  { what: "seal", x: 278, y: 306, size: 0.4, flip: true },
  { what: "manta", x: 384, y: 330, size: 0.44 },
  { what: "squid", x: 238, y: 406, size: 0.4, turn: -0.4 },
  { what: "whale", x: 350, y: 462, size: 0.18 },
  { what: "atolla", x: 334, y: 562, size: 0.44 },
  { what: "gulper", x: 396, y: 600, size: 0.26 },
  { what: "dumbo", x: 396, y: 651, size: 0.3 },
  { what: "snailfish", x: 550, y: 900, size: 0.34, flip: true },
];

/** Which part of the story it is, and how far into it, from the seconds since it began. The last one goes on for good. */
export function beatAt(time: number) {
  let at = 0;
  for (const beat of BEATS) {
    if (time < at + beat.secs || beat === BEATS.at(-1)) return { ...beat, t: time - at, u: Math.min(1, (time - at) / beat.secs) };
    at += beat.secs;
  }
  throw new Error("There is always a last part");
}
/** When a part starts, in seconds. */
export const startOf = (id: BeatId) => BEATS.slice(0, BEATS.findIndex((b) => b.id === id)).reduce((sum, { secs }) => sum + secs, 0);

/**
 * The levels of the zone climb the map back up: the first is at the bottom of the trench, where the saucer left them,
 * and the last just under the surface. Each layer of the water gets as many levels as it has room on the map.
 */
export const CLIMB = { from: 7400, to: 12 };
const [LOW, HIGH] = [chartY(CLIMB.from), chartY(CLIMB.to)];
/** How deep it is some way up the climb: 0 is the first level and 1 the last. A little further than that is allowed. */
export const depthAlong = (up: number) => chartDepth(LOW + (HIGH - LOW) * up);
/** The other way round: how far up the climb a depth is. */
export const alongAt = (metres: number) => (chartY(metres) - LOW) / (HIGH - LOW);
/** Where a level is along the climb, counting from 0. */
export const levelAlong = (at: number, count: number) => (count > 1 ? at / (count - 1) : 0);
export const levelDepth = (at: number, count: number) => depthAlong(levelAlong(at, count));

/** Who lives on the page of the zone, each at its own depth. The water is on the right of the page, and `x` is on the screen. */
export const ON_CLIMB: ReadonlyArray<{ what: Animal; depth: number; x: number; size: number; turn?: number; flip?: boolean }> = [
  { what: "sardine", depth: 40, x: 440, size: 0.42 },
  { what: "seal", depth: 82, x: 465, size: 0.75, turn: 0.1, flip: true },
  { what: "turtle", depth: 122, x: 505, size: 0.85, turn: -0.15 },
  { what: "manta", depth: 165, x: 490, size: 0.85, turn: -0.1 },
  { what: "squid", depth: 330, x: 440, size: 0.8, turn: -0.5 },
  { what: "swordfish", depth: 470, x: 480, size: 0.75, flip: true },
  { what: "whale", depth: 760, x: 545, size: 0.34 },
  { what: "lanternfish", depth: 900, x: 420, size: 0.8 },
  { what: "siphonophore", depth: 1330, x: 540, size: 0.7, turn: -0.15 },
  { what: "gulper", depth: 1720, x: 480, size: 0.75, turn: -0.1 },
  { what: "atolla", depth: 2150, x: 440, size: 0.95, turn: 0.12 },
  { what: "atolla", depth: 2600, x: 520, size: 0.7, turn: -0.15 },
  { what: "dumbo", depth: 3500, x: 440, size: 0.8 },
  { what: "tripod", depth: PLAIN, x: 566, size: 0.36, flip: true },
  { what: "seaPig", depth: PLAIN, x: 318, size: 0.5 },
  { what: "comb", depth: 5150, x: 400, size: 0.75, turn: 0.1 },
  { what: "crossota", depth: 5560, x: 480, size: 0.75, turn: -0.1 },
  { what: "dumbo", depth: 6300, x: 455, size: 0.65 },
  { what: "jelly", depth: 6480, x: 470, size: 0.75 },
  { what: "snailfish", depth: 6700, x: 465, size: 0.7 },
  { what: "amphipod", depth: 7150, x: 490, size: 0.9 },
];

const STANDS: ReadonlySet<Animal> = new Set(["tripod", "seaPig"]);
/** Who is far off behind a level at this depth: up to three who swim, and one who stands on the slope or the plain. `turn` is a number that differs from one level to the next, so that neighbours do too. The shelf is too shallow for a sperm whale. */
export function company(metres: number, turn: number): { swim: Animal[]; stand?: Animal } {
  const here = (Object.keys(LIFE) as Animal[]).filter((a) => metres >= LIFE[a][0] && metres <= LIFE[a][1] && !(a === "whale" && metres < 200));
  const [swim, stand] = [here.filter((a) => !STANDS.has(a)), here.filter((a) => STANDS.has(a))];
  return { swim: swim.map((_, i) => swim[(turn * 2 + i) % swim.length]!).slice(0, 3), stand: metres <= PLAIN ? stand[turn % stand.length] : undefined };
}
