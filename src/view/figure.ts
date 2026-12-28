import Phaser from "phaser";
import type { Vec } from "../core/types.ts";
import { BODIES, type BodyId, type Gait, drawBody, pour } from "./bodies.ts";
import { curved, mix } from "./tentacle.ts";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

// The regular pup for pictures that are drawn by the clock, like the cutscenes. Its body and tentacles are those of the pups in play, so it changes along with them.

/** How large the head is drawn, for a pup of size 1. */
export const HEAD = 0.78;

/** A tentacle that is busy with something. It is one of the six, so it is not there to stand on. */
export interface Reach {
  to: Vec;
  /** The side of the body it comes from: -1 left, 1 right. */
  side: number;
  /** What it bends towards on the way. */
  bend: Vec | readonly [Vec, Vec];
  /** Where it leaves the body, from the middle of the head of a pup of size 1. */
  root?: Vec;
  /** Half its width at the end, for a pup of size 1. */
  tip?: number;
}

export interface Figure {
  /** The middle of its head, and how large it is. */
  middle: Vec;
  size: number;
  /** What shape it is, if it isn't a regular pup. */
  body?: BodyId;
  /** The middle of its feet. */
  feet: Vec;
  /** It floats, with its tentacles trailing. */
  afloat?: boolean;
  /** How far its head is turned from upright. */
  turn?: number;
  reaches?: readonly Reach[];
  /** How many more tentacles are busy on the left and on the right, drawn by whoever draws what they do. */
  away?: readonly [left: number, right: number];
  /** How far two of the others are up beside the head, or one on `side`, how they sway, and how much room they leave for a helmet. */
  up?: number;
  side?: number;
  sway?: number;
  out?: number;
  /** How far tentacle `i` waves to one side when afloat, for a pup of size 1. */
  stir?: (i: number) => number;
  /** It walks, on all the tentacles that aren't busy. */
  gait?: Gait;
  /** The colour of the ends of its tentacles. */
  tips?: number;
}

const line = ({ middle, size, tips = COLORS.GLORP }: Pick<Figure, "middle" | "size" | "tips">, { to, side, bend, root = { x: side * 6, y: 11 }, tip = 1.3 }: Reach) => {
  const path = curved({ x: middle.x + root.x * size, y: middle.y + root.y * size }, bend, to, 24);
  return path.map((p, i) => {
    const t = i / (path.length - 1);
    return { ...p, r: (2.6 + (tip - 2.6) * t) * size, color: mix(COLORS.GLORP, tips, t), rim: 0.7 };
  });
};

/** The body of a regular pup with all six of its tentacles. Draw the head after it. */
export function drawFigure(g: G, figure: Figure) {
  const { middle, size, body = "wader", feet, afloat = false, turn, reaches = [], away = [0, 0], up = 0, side = 0, sway = 0, out = 0, stir, gait, tips = COLORS.GLORP } = figure;
  const left = away[0] + reaches.filter((r) => r.side < 0).length;
  const right = away[1] + reaches.length - reaches.filter((r) => r.side < 0).length;
  const far = Math.hypot(feet.x - middle.x, feet.y - middle.y) || 1;
  drawBody(g, body, {
    middle, size, turn, tips,
    busy: { held: left + right, left, face: 0, up, sway, side, front: false, out },
    ...(afloat ? { dx: (feet.x - middle.x) / far, dy: (feet.y - middle.y) / far, ground: null, wave: stir && ((i: number) => stir(i) * size) } : { dx: 0, dy: 1, ground: feet.y - middle.y, foot: (along: number) => ({ x: feet.x + along, y: feet.y }), gait }),
    skin: COLORS.GLORP, rim: COLORS.GLORP_DARK, light: COLORS.GLORP_LIGHT,
    also: reaches.map((r) => line(figure, r)),
  });
}

/** One of its tentacles in front of its face or of something else. Count it in `away`. */
export function drawReach(g: G, figure: Pick<Figure, "middle" | "size" | "tips">, reach: Reach) {
  // No rim where it comes out of the body
  pour(g, [line(figure, reach).map((p, i) => ({ ...p, rim: Math.min(p.rim, i / 4) }))], COLORS.GLORP_DARK, figure.size);
}

/** A pup of this size standing up straight has its feet this far under the middle of its head. */
export const tall = (size: number) => BODIES.wader.stand * size;
