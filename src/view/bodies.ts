import Phaser from "phaser";
import type { PupKind, Vec } from "../core/types.ts";
import { has } from "../core/rules.ts";
import { mix } from "./tentacle.ts";

type G = Phaser.GameObjects.Graphics;

/** One pour of goo along a line of points: across, down, and half its width there. The middle of the head is 0,0. */
type Limb = ReadonlyArray<readonly [x: number, y: number, r: number]>;

export interface Body {
  name: string;
  /** How far the middle of the head is above whatever it stands on, for a pup of size 1. */
  stand: number;
  /** How wide its head is next to a regular one. */
  wide?: number;
  /** Its tentacles are all alike, so the ones it stands on close up when others are busy. */
  even?: true;
  /** It sits on its body, and can do without any tentacles on the ground. */
  sits?: true;
  /** It looks to the left, with the rest of it behind. Turned to the right, all of it is the other way round. */
  left?: true;
  core: readonly Limb[];
  /** Six at most, from left to right. */
  legs: readonly Limb[];
  /** What it is in the air, if its tentacles don't simply trail. */
  air?: { core: readonly Limb[]; legs: readonly Limb[]; folds?: readonly Limb[] };
  /** Creases between its rolls, each from one end to the other. They thin out at the ends. */
  folds?: readonly Limb[];
  /** Beads that run down the front of it: across, from, to. */
  drips?: ReadonlyArray<readonly [x: number, from: number, to: number]>;
}

/** How wide goo is under the head, so that the two are one piece. */
const NECK = 11.4;
/** How much narrower a noodle is than other pups, head and all. */
const SLIM_NOODLE = 0.8;
const both = (limbs: readonly Limb[]): Limb[] => [-1, 1].flatMap((s) => limbs.map((l) => l.map(([x, y, r]) => [x * s, y, r] as const)));
/** Six tentacles that part at `from`, `wide` from the middle one to the outer one, down to a floor at `stand`. */
const six = (from: number, stand: number, wide = 1) => [-12, -7.2, -2.4, 2.4, 7.2, 12].map((x): Limb => [[x * 0.66 * wide, from - 14, 3.3 * wide], [x * 0.88 * wide, from - 2, 2.5 * wide], [x * 0.96 * wide, from + 4, 1.5 * wide], [x * wide, stand - 1.4, 1.3 * wide]]);
const SIX = six(23.5, 36);
const curl = (x: number, s: number): Limb => [[x * 0.6, 13, 3.8], [x, 25, 2.4 * s], [x + 3.2 * s, 33.4, 1.9 * s], [x + 7 * s, 33.4, 1.5 * s], [x + 8.4 * s, 29.8, 1.2 * s], [x + 6 * s, 28.4, 0.9 * s]];

const INNER: Limb = [[2.8, 13, 3.6], [3.8, 24, 2], [4.2, 34.6, 1.5]];
const mirror = (limb: Limb): Limb => limb.map(([x, y, r]) => [-x, y, r] as const);

/** A roll of fat: rounded at both ends, `half` to each side of its middle before it rounds off. */
const roll = (x: number, y: number, half: number, r: number): Limb => [[x - half - 0.01, y, r], [x + half, y, r]];
/** The three rolls of a heavy pup, each larger than the one above, and the creases under the upper two. */
const FRONT = [roll(0, 12.4, 9, 4.2), roll(0.2, 19.8, 10.9, 4.9), roll(0, 28.2, 10.6, 6.6)];
const CREASES: Limb[] = [[[-12, 15.6, 0.8], [-6, 17.8, 0.8], [0, 18.4, 0.8], [6, 17.8, 0.8], [12, 15.6, 0.8]], [[-14.6, 23.4, 0.8], [-7, 26, 0.9], [0, 26.7, 0.9], [7, 26, 0.9], [13.6, 23.4, 0.8]]];

/** How much of a torso is left: 30% shorter than the shapes below were drawn. */
const TORSO = 0.7;
/** A body with a shorter torso, which runs from `chin` down to `fork`, where the tentacles part. They stay as long as they are. */
function squat<T extends Body>(body: T, fork: number, chin = 8): T {
  const lift = (y: number) => y - (1 - TORSO) * Math.max(0, Math.min(y, fork) - chin);
  const limbs = (all: readonly Limb[]) => all.map((limb): Limb => limb.map(([x, y, r]) => [x, lift(y), r] as const));
  const pose = ({ core, legs, folds }: Shape): Shape => ({ core: limbs(core), legs: limbs(legs), ...(folds && { folds: limbs(folds) }) });
  return { ...body, ...pose(body), stand: lift(body.stand), ...(body.air && { air: pose(body.air) }), ...(body.drips && { drips: body.drips.map(([x, from, to]) => [x, lift(from), lift(to)] as const) }) };
}

const ALL = {
  /** The regular pup: a flat dome that runs out into six tentacles. */
  wader: squat({ name: "Wader", stand: 36, even: true, core: [[[0, 4, NECK], [0, 9, 11.2], [0, 13, 9.4]]], legs: SIX }, 24),
  /** The same with room for two heads. */
  twin: squat({ name: "Splitter", stand: 36, even: true, core: [...both([[[7.6, 4.6, 7.9], [6.4, 8, 7.8]]]), [[0, 8, 7], [0, 13, 9]]], legs: SIX }, 24),
  /** Lanky: six tentacles under a wide hem, with curls at the sides. */
  skirt: squat({ name: "Skirt", stand: 36, core: [[[0, 4, NECK], [0, 8, 11.6], [0, 9, 11.4]]], legs: [mirror(curl(23, 1.1)), mirror(curl(13.6, 0.8)), mirror(INNER), INNER, curl(13.6, 0.8), curl(23, 1.1)] }, 15, 6),
  /** Heavy: a seal in front and an octopus behind, with most of it low down and all of it in rolls. */
  slouch: {
    name: "Slouch", stand: 36, sits: true, left: true,
    core: [[[0, 4, NECK], [0, 11, 11.8], [0.4, 21, 15]], [[0.4, 21, 15], [12, 24.9, 11.1], [20, 28, 8], [25, 31, 5]], ...FRONT, roll(14.4, 19.6, 0, 6.6), roll(22, 25, 0, 5.6)],
    folds: [...CREASES, [[13, 15.4, 0.8], [15.6, 20, 0.75], [14.6, 25, 0.8]], [[20.6, 21, 0.8], [23, 25, 0.7], [22, 29, 0.8]]],
    legs: [[[-9, 22, 4.2], [-17, 27, 2.9], [-19.4, 33.8, 1.8]], ...([[31.5, 18.4], [36.6, 21.4], [40, 25.8], [42, 30.4], [41, 34.7]] as const).map(([x, y]): Limb => [[23, 30.4, 3], [23 + (x - 23) * 0.55, 30.4 + (y - 30.4) * 0.5, 1.7], [x, y, 1]])],
    air: {
      core: [[[0, 4, NECK], [0, 12, 12.4], [0, 21, 14.6], [0, 25, 15]], ...FRONT, roll(0, 35, 8, 5)],
      folds: [...CREASES, [[-12, 32.4, 0.8], [0, 35.4, 0.7], [12, 32.4, 0.8]]],
      legs: [[[-10, 21, 4.2], [-18, 25.4, 2.9], [-20.4, 32, 1.8]], ...[-11, -4, 4, 11].map((x): Limb => [[x * 0.7, 34, 3.6], [x, 41, 2.1], [x * 1.3, 46 - Math.abs(x) * 0.2, 1.1]]), [[10, 21, 4.2], [18, 25.4, 2.9], [20.4, 32, 1.8]]],
    },
  },
  /** Sticky: more goo than pup, in a puddle of its own. */
  meltdown: squat({
    name: "Meltdown", stand: 36, sits: true,
    core: [[[0, 4, NECK], [0, 14, 10.8], [0, 24, 9.8], [0, 30, 11]], [[-23, 34, 2], [-13, 32.8, 3.2], [0, 32, 4], [13, 32.8, 3.2], [25, 34, 2]]],
    legs: [[[-10.6, 8, 3], [-13.6, 15, 2.2], [-14.2, 22, 2.1]], [[10.6, 8, 3], [13.2, 13, 2], [13.6, 17, 2]], [[9, 11, 3], [21, 12.4, 2.1], [24.6, 6, 1.8], [24, -1.6, 1.4]]],
    air: { core: [[[0, 4, NECK], [0, 14, 10.8], [0, 21, 8]]], legs: [...both([[[8, 14, 3.6], [12.6, 23, 2.4], [13.4, 30, 2.4]], [[3.4, 20, 3.8], [4, 29, 2.2], [4.4, 37, 2.6]]]), [[9, 11, 3], [21, 12.4, 2.1], [24.6, 6, 1.8], [24, -1.6, 1.4]]] },
    drips: [[-5, 16, 23], [1, 19, 28], [6.2, 15, 21]],
  }, 24),
  /** Twice as far down and twice as far up: a regular pup with a longer and thinner body. */
  noodle: squat({
    name: "Noodle", stand: 52, even: true,
    core: [[[0, 4, NECK * SLIM_NOODLE], [0, 20, NECK * SLIM_NOODLE], [0, 28, 8.4]]],
    legs: six(39, 52, SLIM_NOODLE), wide: SLIM_NOODLE,
  }, 39.5),
  // Not in the game yet: for pups still to come
  pour: { name: "Pour", stand: 36, core: [[[0, 4, NECK], [0, 12, 12], [0, 17, 10.6]]], legs: both([[[8, 17, 4.6], [13.4, 26, 2.8], [21, 33.4, 1.9], [23.8, 34, 1.6]], [[5, 19, 4], [7.4, 27, 2.4], [12, 34, 1.7], [14, 33.6, 1.5]], [[1.8, 19, 4], [2.4, 27, 2.4], [4.4, 34.2, 1.7], [6.6, 34, 1.5]]]) },
  splash: {
    name: "Splash", stand: 36, core: [[[0, 4, NECK], [0, 14, 10.4], [0, 22, 10], [0, 27, 9]]],
    legs: [...both([[[4, 30, 6], [18, 33, 3], [29, 31.6, 2.3], [33.4, 25, 1.8], [31, 20.6, 1.3], [28, 22.8, 1]]]), [[-5, 28, 5], [-16, 27, 2.8], [-20.6, 19, 2], [-18.6, 12, 1.5], [-21.6, 7.4, 1.1]], [[5, 28, 5], [16, 27, 2.8], [21, 20, 2], [19, 13.6, 1.5], [22.4, 9.6, 1.1]]],
    drips: [[-5, 15, 21], [1, 18, 26], [6.2, 15, 20]],
  },
  candle: {
    name: "Candle", stand: 36, core: [[[0, 4, NECK], [0, 12, 11.4]]],
    legs: [...([[-14.6, 26, 2.6], [-9, 34, 1.8], [-3.2, 29, 2.5], [2.6, 34, 1.8], [8.6, 34, 1.8], [14.4, 22, 2.5]] as const).map(([x, y, end]): Limb => [[x * 0.72, 10, 3.8], [x * 0.95, 10 + (y - 10) * 0.5, 1.9], [x, y, end]]), [[-14.6, 31.4, 0.9], [-14.6, 33.4, 1.7]]],
    drips: [[-8.4, 9, 14], [8.2, 8, 12]],
  },
  slump: {
    name: "Slump", stand: 30, core: [[[0, 4, NECK], [2, 11, 10.8], [7, 17, 8.8]]],
    legs: [[[-1, 18, 5], [-9, 24, 2.6], [-16, 28, 1.8], [-21, 26.6, 1.3], [-20.4, 23, 0.9]], [[2, 18, 4.6], [-2, 25, 2.1], [-7, 28.6, 1.4]], [[7, 19, 4.6], [7.4, 25, 2.1], [6, 28.6, 1.5]], [[11, 18, 4.4], [16, 24.6, 2.1], [21, 28.6, 1.4]], [[13, 14, 4.8], [24, 19, 2.4], [32, 27, 1.9], [39, 28.4, 1.3]], [[12, 10, 5], [26, 12, 2.6], [37, 19, 2], [45, 26, 1.6], [51, 25, 1.1], [50.6, 21.6, 0.9]]],
    drips: [[-3, 14, 20], [3, 15, 22]],
  },
} satisfies Record<string, Body>;
export type BodyId = keyof typeof ALL;
/** Every shape a pup comes in. The head and the face are the same on all of them. */
export const BODIES: Record<BodyId, Body> = ALL;

/** Which body goes with what a pup can do. */
export const bodyOf = (kind: PupKind): BodyId =>
  kind.special === "heavy" ? "slouch" : kind.special === "sticky" ? "meltdown" : kind.special === "noodle" ? "noodle" : has(kind, "long") ? "skirt" : kind.special === "split" ? "twin" : "wader";

/** Points along a limb, close enough together to look like one smooth pour. */
function sample(limb: Limb, each = 4): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  const at = (i: number) => limb[Math.max(0, Math.min(limb.length - 1, i))]!;
  for (let i = 0; i < limb.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < each; k++) {
      const t = k / each;
      const go = (j: 0 | 1 | 2) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([go(0), go(1), Math.max(0.6, go(2))]);
    }
  }
  out.push([...at(limb.length - 1)] as [number, number, number]);
  return out;
}
const SAMPLED = new Map<Limb, Array<[number, number, number]>>();
const sampled = (limb: Limb) => {
  let points = SAMPLED.get(limb);
  if (!points) SAMPLED.set(limb, (points = sample(limb)));
  return points;
};

type Shape = Pick<Body, "core" | "legs" | "folds">;
const TURNED = new Map<Shape, Shape>();
/** The same body the other way round. */
const turned = (pose: Shape) => {
  let other = TURNED.get(pose);
  if (!other) TURNED.set(pose, (other = { core: pose.core.map(mirror), legs: pose.legs.map(mirror).reverse(), folds: pose.folds?.map(mirror) }));
  return other;
};

type Blob = Vec & { r: number; color: number; /** How thick its rim is there, thinner on tentacles so there is air between them. */ rim?: number };
/** Pour several lines of goo as one piece: first all of the rim, then all of the inside, so no seam shows where they meet. */
export function pour(g: G, lines: ReadonlyArray<readonly Blob[]>, rim: number, edge: number) {
  // Which way is sideways at each point, so that both edges of a line are smooth all along
  const sides = lines.map((line) => line.map((_, i) => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const far = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / far, y: (b.x - a.x) / far };
  }));
  for (const under of [true, false]) {
    lines.forEach((line, n) => {
      const wide = (p: Blob) => p.r + (under ? (p.rim ?? 1) * edge : 0);
      line.forEach((p, i) => {
        const w = wide(p);
        g.fillStyle(under ? rim : p.color);
        const last = line[i - 1];
        if (last) {
          const [s, t, v] = [sides[n]![i - 1]!, sides[n]![i]!, wide(last)];
          const [ax, ay, bx, by] = [last.x + s.x * v, last.y + s.y * v, last.x - s.x * v, last.y - s.y * v];
          const [cx, cy, dx, dy] = [p.x + t.x * w, p.y + t.y * w, p.x - t.x * w, p.y - t.y * w];
          g.fillTriangle(ax, ay, bx, by, cx, cy).fillTriangle(bx, by, dx, dy, cx, cy);
        }
        if (i === 0 || i === line.length - 1) g.fillCircle(p.x, p.y, w);
      });
    });
  }
}

/** What some of its tentacles are up to instead of standing. */
export interface Busy {
  /** How many hold on to somebody or something, and are drawn by whoever draws that. */
  held: number;
  /** How many of those go to the left. The rest go to the right. */
  left: number;
  /** The side that all of those go to, if it is only one: -1 left, 1 right. */
  face: number;
  /** How far the free ones are up, from 0 to 1, and which way they sway. */
  up: number;
  sway: number;
  /** Only the one on this side is wanted: -1 left, 1 right, 0 both. */
  side: number;
  /** They are drawn in front of the face instead, over the eyes for one. */
  front: boolean;
  /** How far out they go round the head, for a helmet or a second head. */
  out: number;
}

/**
 * Which tentacles hold on: the outer ones, on the side of whoever they hold. The ones next to those go up, or the
 * outer ones if none hold on, and the inner ones are left to stand on.
 */
export function share(body: Pick<Body, "sits">, count: number, { held, left, up, side }: Pick<Busy, "held" | "left" | "up" | "side">) {
  const all = Array.from({ length: count }, (_, i) => i);
  const taken = new Set([...all.slice(0, left), ...all.slice(count - (held - left))]);
  const free = all.filter((i) => !taken.has(i));
  const spare = up > 0 ? Math.min(side ? 1 : 2, Math.max(0, free.length - (body.sits ? 0 : 2))) : 0;
  const ring = held ? 1 : 0;
  const nearest = (to: number, but?: number) => free.filter((i) => i !== but).sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0]!;
  const one = spare ? nearest(side > 0 ? count - 1 - ring : ring) : -1;
  const raised = spare === 2 ? [one, nearest(count - 1 - ring, one)].sort((a, b) => a - b) : spare ? [one] : [];
  return { free, raised, standing: free.filter((i) => !raised.includes(i)) };
}

/** Whether the tentacles that go up do so in front of the face: those of a pup whose outer ones hold on to others. */
export const inFront = ({ held, front }: Pick<Busy, "held" | "front">) => held > 0 && !front;

/** A tentacle straight up beside the head, from the root to the tip. It is about as long and as thick as when it stands. */
const RAISED: Limb = [[8.5, 12, 2.5], [14, 8.4, 1.9], [15.6, -2, 1.5], [13.4, -16, 0.9]];
/** The same in front of the face, up over the cheeks and clear of the eyes. */
const NEARER: Limb = [[5.4, 12.6, 2.5], [10.8, 8.6, 1.9], [12.6, -2, 1.5], [10.6, -15.8, 0.9]];
const SMOOTH = new Map<Limb, ReturnType<typeof sample>>();
/** A point on the raised tentacle on side `s`, `t` of the way to its tip, from the middle of the head. */
export function overhead(s: number, t: number, busy: Pick<Busy, "sway" | "out" | "held" | "front">, wide = 1): [number, number, number] {
  const limb = inFront(busy) ? NEARER : RAISED;
  const { sway } = busy;
  // In front there is no helmet to go round, only a second head
  const out = inFront(busy) && busy.out > 4 ? 0 : busy.out;
  const points = SMOOTH.get(limb) ?? sample(limb, 10);
  SMOOTH.set(limb, points);
  const [i, k] = [Math.min(points.length - 2, Math.floor(t * (points.length - 1))), t * (points.length - 1)];
  const [a, b] = [points[i]!, points[i + 1]!];
  const go = (j: 0 | 1 | 2) => a[j] + (b[j] - a[j]) * (k - i);
  return [s * (go(0) * (1 - (1 - wide) * (1 - t)) + out * Math.sin(Math.PI * Math.min(1, t * 1.15) * 0.62)) + sway * t * t, go(1) - out * 0.4 * t, go(2)];
}

/** How a pup crawls: where it is in its stride, in radians, and which way it goes, -1 left or 1 right. `pace` is from 0, standing still, to 1. */
export interface Gait {
  phase: number;
  way: number;
  pace?: number;
}

/** How far a tentacle is moved along by each step and how high it is lifted, for a pup of size 1. */
const STEP = { along: 2.1, up: 4.6 };
/**
 * Pups crawl like an octopus, not on two legs: every tentacle on the ground takes its turn, one after the other, so a
 * wave runs through all of them. Each only lags a little behind its neighbour, so they never bunch up into what looks
 * like legs. `n` is the place in the row, and `down` is from 0 at the body to 1 at the tip, which trails behind.
 */
function crawl({ phase, way, pace = 1 }: Gait, n: number, down: number) {
  const a = phase - way * n * (Math.PI / 3) - down * 1.1;
  return { along: -Math.cos(a) * STEP.along * way * pace, up: Math.max(0, Math.sin(a)) * STEP.up * pace };
}

export interface Stance {
  /** How far its head is turned from upright. */
  turn?: number;
  busy: Busy;
  /** The middle of its head, and how large it is. */
  middle: Vec;
  size: number;
  /** Which way is down for it. */
  dx: number;
  dy: number;
  /** How far down the ground is, or null in the air. */
  ground: number | null;
  /** The place on the ground this far to one side of it. */
  foot?: (along: number) => Vec;
  /** It walks along. */
  gait?: Gait;
  /** How far tentacle `i` waves to one side in the air. */
  wave?: (i: number) => number;
  skin: number;
  /** The colour at the tips of its tentacles. */
  tips: number;
  rim: number;
  light: number;
  /** More lines of goo to pour along with it, such as tentacles that reach for something. */
  also?: ReadonlyArray<readonly Blob[]>;
}

/** The body and the tentacles of a pup, in one piece. Draw it before the head. Tentacles that go up in front of the face are on `over`, which comes after the head. */
export function drawBody(g: G, id: BodyId, { turn = 0, middle, size, dx, dy, ground, foot, gait, wave, skin, tips, rim, light, busy, also = [] }: Stance, over?: G) {
  const body = BODIES[id];
  const pose = ground === null && body.air ? body.air : body;
  const { core, legs, folds = [] } = body.left && ground !== null && busy.face > 0 ? turned(pose) : pose;
  const low = ground === null ? body.stand : ground / size;
  /** Down on a surface everything is squeezed or stretched to end there, and in the air it trails. */
  const put = ([x, y, r]: [number, number, number], i: number): Vec => {
    const t = Math.max(0, Math.min(1, (y / body.stand - 0.42) / 0.5));
    const w = t * t * (3 - 2 * t);
    const down = ground === null ? y : Math.min(y > 0 ? (y * low) / body.stand : y, low - r);
    const across = (ground === null ? x * (1 - 0.3 * w) : x) * size + (i >= 0 && ground === null ? (wave?.(i) ?? 0) * w : 0);
    const p = { x: middle.x + dx * down * size + dy * across, y: middle.y + dy * down * size - dx * across };
    if (ground === null || !foot || !w) return p;
    // Feet stay on the ground, whatever its shape and wherever the head goes
    const { along, up } = gait && i >= 0 ? crawl(gait, i, w) : { along: 0, up: 0 };
    const real = foot(across + along * size);
    return { x: p.x + (real.x - middle.x - dx * (ground + up * size) - dy * across) * w, y: p.y + (real.y - middle.y - dy * (ground + up * size) + dx * across) * w };
  };
  const line = (limb: Limb, i: number): Blob[] => {
    const points = limb as Array<[number, number, number]>;
    return points.map((p, k) => {
      const t = i < 0 ? 0 : k / (points.length - 1);
      // Where it leaves the body it looks just like the body
      return { ...put(p, i), r: p[2] * size, color: mix(skin, tips, Math.max(0, t * 1.5 - 0.5)), rim: 1 - 0.4 * Math.min(1, t * 1.5) };
    });
  };
  const { free, raised, standing } = share(body, legs.length, dy < -0.5 ? { ...busy, left: busy.held - busy.left } : busy);
  /** Tentacle `i` where it stands. When some are busy, the others of an even pup spread out over the same width. */
  const stood = (i: number): Limb => {
    if (!body.even || free.length === legs.length && !raised.length) return sampled(legs[i]!);
    const spread = (among: number[]) => (among.length > 1 ? (among.indexOf(i) * (legs.length - 1)) / (among.length - 1) : (legs.length - 1) / 2);
    const before = spread(free);
    const at = raised.includes(i) ? before : before + (spread(standing) - before) * busy.up;
    const low = Math.min(legs.length - 2, Math.floor(at));
    const [a, b] = [sampled(legs[low]!), sampled(legs[low + 1]!)];
    const mid = (j: 0 | 1 | 2, k: number) => a[k]![j] + (b[k]![j] - a[k]![j]) * (at - low);
    const thick = 1 + (legs.length / free.length - 1) * 0.4;
    return a.map((_, k) => [mid(0, k), mid(1, k), mid(2, k) * thick] as const);
  };
  const tentacle = (i: number): Blob[] => {
    const still = line(stood(i), i);
    if (!raised.includes(i)) return still;
    // Twice as many points, since it bends more than one that stands
    const points = still.flatMap((p, k) => {
      const next = still[k + 1];
      return next ? [p, { ...p, x: (p.x + next.x) / 2, y: (p.y + next.y) / 2, r: (p.r + next.r) / 2 }] : [p];
    });
    const s = raised.length === 2 ? (i === raised[0] ? -1 : 1) : busy.side || 1;
    return points.map((p, k) => {
      const t = k / (points.length - 1);
      const [x, y, r] = busy.front ? [s * 4, 11, 2] : overhead(s, t, busy, body.wide);
      // It starts at the side of the body, whichever way that is, and goes up from there
      const root = put([x, y, r], -1);
      const upright = Math.min(1, t * 2);
      const to = { x: root.x + (middle.x + x * size - root.x) * upright, y: root.y + (middle.y + y * size - root.y) * upright };
      return { ...p, x: p.x + (to.x - p.x) * busy.up, y: p.y + (to.y - p.y) * busy.up, r: p.r + (r * size - p.r) * busy.up };
    });
  };
  const ahead = over && inFront(busy) ? raised : [];
  // They come out of the body without a seam
  if (ahead.length) pour(over!, ahead.map((i) => tentacle(i).map((p, k) => ({ ...p, rim: Math.min(p.rim ?? 1, k / 4) }))), rim, size);
  // The head stays the way it is whichever way the body goes, so the chin is part of the pour too
  const chins = core.filter(([top]) => top![1] <= 5).map((l): Blob[] => {
    const [x, y, r] = l[0]!;
    const [cos, sin] = [Math.cos(turn) * size, Math.sin(turn) * size];
    return [{ x: middle.x + x * cos - y * sin, y: middle.y + x * sin + y * cos, r: r * size, color: skin }, line(sampled(l), -1)[1]!];
  });
  pour(g, [...also, ...free.filter((i) => !ahead.includes(i)).map(tentacle), ...chins, ...core.map((l) => line(sampled(l), -1))], rim, size);
  for (const fold of folds) {
    // Dark in the crease, with light on the roll below it
    const crease = line(sampled(fold), -1).map((p, i, { length }) => ({ ...p, r: p.r * Math.sin((Math.PI * i) / (length - 1)) ** 0.7 }));
    for (const [color, alpha, down] of [[light, 0.55, 1.3], [rim, 0.8, 0]] as const) {
      g.fillStyle(color, alpha);
      crease.slice(1).forEach((b, i) => {
        const a = crease[i]!;
        const [ax, ay, bx, by] = [a.x + dx * down * size, a.y + dy * down * size, b.x + dx * down * size, b.y + dy * down * size];
        const far = Math.hypot(bx - ax, by - ay) || 1;
        const [sx, sy] = [-(by - ay) / far, (bx - ax) / far];
        g.fillTriangle(ax + sx * a.r, ay + sy * a.r, ax - sx * a.r, ay - sy * a.r, bx + sx * b.r, by + sy * b.r).fillTriangle(ax - sx * a.r, ay - sy * a.r, bx - sx * b.r, by - sy * b.r, bx + sx * b.r, by + sy * b.r);
      });
    }
  }
  for (const [x, from, to] of body.drips ?? []) {
    const [a, b] = [put([x, from, 1], -1), put([x, to, 1], -1)];
    g.lineStyle(2.6 * size, rim, 0.4).lineBetween(a.x + 0.5 * size, a.y, b.x + 0.5 * size, b.y).fillStyle(rim, 0.4).fillCircle(b.x + 0.5 * size, b.y, 1.3 * size);
    g.lineStyle(2 * size, light, 0.7).lineBetween(a.x, a.y, b.x, b.y).fillStyle(light, 0.7).fillCircle(b.x, b.y, size);
  }
}
