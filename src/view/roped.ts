import { type Pose, headOf, headlamp, pup, saucer } from "./diver.ts";
import { type G, type P, at, bubble, clamp, glow, lerp, line, poly, rays, waves } from "./sea.ts";
import { ANIMALS, gull } from "./seaLife.ts";
import { mix } from "./tentacle.ts";

// The crew of the saucer on the page of Full Fathom 5000: on one rope, up the wall to the level that is next. The
// saucer waits for them at the top.

const { sin, cos, PI } = Math;

const ROPE = 0xff8a5a, ROPE_DARK = 0x7f2230;
const SIZE = 1.05;
/** The smallest of the five, at the end of the rope. */
const TINY = 4;
/** How far apart they are on the wall, and in the water. */
const APART = 64, STROKE = { x: 33, y: 46 };
/** For this many levels before the last there is no wall next to the levels any more, so they swim. */
const SWIMS = 6;

export interface Climb {
  /** The level that is next, counting from 0, and how many there are. It is as many as there are once all are won. */
  next: number;
  count: number;
  /** Where the card of the next level is on the page, and the surface. */
  card: number;
  sea: number;
  /** How far the wall comes in at some height on the page. */
  wall(y: number): number;
}

/** The light of the headlamp, fainter further away. */
function shine(g: G, x: number, y: number, a: number, alpha: number) {
  const long = 430, n = 16;
  for (const w of [0.24, 0.17, 0.1]) for (let i = 0; i < n; i++) {
    const [from, to] = [(i / n) * long, ((i + 1) / n) * long];
    const edge = (r: number, side: number): P => [x + cos(a + side * w) * r, y + sin(a + side * w) * r];
    poly(g, 0xfff3c0, [edge(from, -1), edge(to, -1), edge(to, 1), edge(from, 1)], alpha * (1 - i / n));
  }
}

const cord = (g: G, points: readonly P[], more = 0) => {
  line(g, 5 - more, ROPE_DARK, points);
  line(g, 3 - more, ROPE, points);
};
/** Where the rope goes around one of them. */
const waist = (pose: Pose): P => {
  const { x, y, k } = headOf(pose);
  return [x, y + 17 * k];
};

/** Everyone on the rope, the one with the headlamp first. */
function crew({ next, card, wall }: Climb, top: number, t: number, swim: boolean): Pose[] {
  // The first of them is just under the card, where the fog starts. There is less room under the first few levels, which are at the very bottom
  const lowest = card + (swim ? 273 : Math.min(322, 98 * next - 87));
  const spots = Array.from({ length: TINY }, (_, i) => {
    const y = lowest - (TINY - 1 - i) * (swim ? STROKE.y : APART);
    return swim ? { x: 425 - i * STROKE.x + sin(t + i) * 5, y: y + sin(t * 1.3 + i) * 5 } : { x: wall(y) + 23, y: y + sin(t * 1.6 + i * 1.7) * 2.5 };
  });
  const last = spots[TINY - 1]!;
  spots.push(swim ? { x: last.x - STROKE.x, y: last.y + STROKE.y } : { x: last.x + 34 + sin(t * 1.4) * 12, y: last.y + 62 });
  return spots.map(({ x, y }, i): Pose => ({
    x, feet: top + y, size: SIZE, helmet: true, baby: i === TINY, tone: i, t: t + i, walk: t * 3 + i, hang: true,
    // The smallest just swings
    tip: swim ? 0.35 : i === TINY ? sin(t * 1.4) * 0.25 : -0.12,
    facing: i === 0 ? -0.2 : -0.5,
    eyes: swim || i === TINY ? "open" : (["open", "teeth", "drip", "teeth"] as const)[i],
  }));
}

/** The rope from each one to the next, hanging down by so much, and out from the wall by a part of that. */
export function tie(g: G, poses: readonly Pose[], sag: (i: number) => number, out = 0) {
  poses.slice(1).forEach((pose, i) => {
    const [x0, y0] = waist(poses[i]!), [x1, y1] = waist(pose);
    cord(g, Array.from({ length: 13 }, (_, k): P => {
      const u = k / 12, slack = sag(i + 1) * u * (1 - u);
      return [lerp(x0, x1, u) + slack * out, lerp(y0, y1, u) + slack];
    }));
  });
}

/** One of them, with the rope around it. */
export function roper(g: G, pose: Pose) {
  pup(g, pose);
  const [x, y] = waist(pose);
  cord(g, [[x - 9, y], [x + 9, y]], 0.4);
}

/** The picture on the card of the zone, 600 wide with its words over the right half: all five on their way up out of the dark. */
export function drawRopedCard(g: G) {
  for (let y = 0; y < 230; y += 6) g.fillStyle(mix(0x0f5b86, 0x06203f, Math.min(1, y / 190))).fillRect(0, y, 600, 7);
  rays(g, 2, 0.05, -40);
  const slope = (x: number) => 205 - x * 0.36 + sin(x / 17) * 3 + sin(x / 41) * 4;
  const rock = (d: number): P[] => [...Array.from({ length: 41 }, (_, i): P => [i * 16 - 20, slope(i * 16 - 20) + d]), [640, 260], [-20, 260]];
  poly(g, 0x6a6d92, rock(0));
  poly(g, 0x2b2e4e, rock(6));
  poly(g, 0x363a60, [...rock(40).slice(0, 41), ...rock(58).slice(0, 41).reverse()]);
  at(g, 62, 52, 0.62, -0.1, () => ANIMALS.atolla(g, 1));
  at(g, 392, 40, 0.6, 0, () => ANIMALS.dumbo(g, 1));
  const poses = Array.from({ length: TINY + 1 }, (_, i): Pose => {
    const x = 262 - i * 55;
    return { x, feet: slope(x) + 5, size: i === TINY ? 1.15 : 1.2, helmet: true, baby: i === TINY, tone: i, t: i, walk: i * 1.3, tip: 0.1, facing: 0.5, eyes: (["open", "teeth", "open", "drip", "open"] as const)[i] };
  });
  const [lead] = poses as [Pose];
  const { x, y } = headOf(lead);
  shine(g, x + 6, y - 16, -0.3, 0.1);
  tie(g, poses, () => 34);
  for (const pose of [...poses].reverse()) roper(g, pose);
  const lamp = headlamp(g, lead);
  glow(g, lamp.x, lamp.y, 17, 0xfff3c0, 0.9);
  for (const [bx, by, r] of [[24, 26, 4], [136, 34, 3], [150, 18, 5], [226, 24, 3], [330, 92, 4]] as const) bubble(g, bx, by, r, 0.6);
}

/** `top` is where on the screen the page begins. */
export function drawRoped(g: G, t: number, top: number, climb: Climb) {
  const { next, count, sea } = climb;
  const swim = next >= count - SWIMS;
  if (next < count) {
    const poses = crew(climb, top, t, swim);
    const [lead] = poses as [Pose];
    // It is dark further down
    const dark = clamp(1 - next / (count * 0.7));
    if (dark > 0) {
      const { x, y } = headOf(lead);
      shine(g, x + 4, y - 20, -PI / 2 + 0.28 + sin(t * 0.6) * 0.1, 0.07 * (0.4 + dark));
      glow(g, x, y, 90, 0xffe9a8, 0.2 * dark);
    }
    tie(g, poses, (i) => (i === TINY && !swim ? 0 : 10), swim ? 0 : 2.4);
    for (let i = TINY; i >= 0; i--) {
      const pose = poses[i]!;
      const hold: P | undefined = swim || i === TINY ? undefined : [pose.x - 23, pose.feet - 42 + (i % 2) * 8];
      roper(g, { ...pose, hold, arms: swim && i === 0 ? "up" : undefined });
    }
    const lamp = headlamp(g, lead);
    glow(g, lamp.x, lamp.y, 17, 0xfff3c0, 0.9);
  }

  // Empty until all of the levels are won
  const y = top + sea, here = next < count ? null : "open";
  at(g, 455, y - 12 + sin(t * 1.5) * 3, 0.95, sin(t * 1.15) * 0.04, () => {
    saucer(g, t, { faces: [here, here, here] });
    gull(g, -4, -56, -1);
  });
  waves(g, t, y + 4, 0x4cc4cc, 3, y + 15);
}
