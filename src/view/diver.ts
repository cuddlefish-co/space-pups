import { COLORS } from "./theme.ts";
import { drawHelmet } from "./helmet.ts";
import { type Figure, HEAD, type Reach, drawFigure, drawReach, tall } from "./figure.ts";
import { STAND, drawDummy, drawHead, drawSweat, eyePlace } from "./PupView.ts";
import { LIGHTS, STEEL, drawCabin, drawGlass, drawHull } from "./saucer.ts";
import { drawPart } from "./parts.ts";
import { type G, type P, at, glow, line, poly } from "./sea.ts";

const { sin, cos, PI } = Math;

// The crew of the saucer and the saucer itself, drawn by the clock for the dive

/** The face every pup has, and what it does when things go wrong: a drop of sweat, gritted teeth, a gasp, or eyes screwed shut. */
export type Face = "open" | "back" | "drip" | "teeth" | "gasp" | "brace";
export function drawFace(g: G, face: Face, facing: number, t: number, baby = false, dry = false) {
  drawHead(g, null, false, face === "drip" ? "open" : face, facing, COLORS.GLORP, { baby });
  if (!dry && (face === "drip" || face === "teeth")) drawSweat(g, t);
}

export interface Pose { x: number; feet: number; size: number; eyes?: Face; /** Seconds, for whatever moves on its face. */ t?: number; /** How far the head is thrown back. */ tip?: number; /** Reaching for a place on the screen. */ hold?: P; /** Tentacles that are busy, and how many more on each side are drawn elsewhere. */ reaches?: readonly Reach[]; away?: Figure["away"]; /** What shape it is, if it isn't a regular pup. */ body?: Figure["body"]; facing?: number; lean?: number; helmet?: boolean; arms?: "up" | "press" | "hail"; side?: number; baby?: boolean; up?: number; walk?: number; hang?: boolean; tone?: number; /** No drop of sweat, however hard it tries. */ dry?: boolean; /** Draws what it has on its head, in the scale of `drawHead`. */ hat?: (g: G) => void }

/** The middle of its head, and how large it is next to a pup of size 1. */
export const headOf = ({ x, feet, size, baby, lean = 0 }: Pick<Pose, "x" | "feet" | "size" | "baby" | "lean">) => {
  const k = size * (baby ? 0.74 : 1);
  return { x: x + lean * 20 * k, y: feet - STAND * k, k };
};

export function pup(g: G, { x, feet, size: s0, eyes = "open", facing = 0, lean = 0, helmet = false, arms, side = 1, baby = false, up = 1, walk = 0, hang = false, tone = 0, t = 0, tip = 0, hold, reaches = [], away, body, dry, hat }: Pose) {
  const { k: size, ...c } = headOf({ x, feet, size: s0, baby, lean }), turn = lean * 0.5 + tip;
  const busy: Reach[] = [...reaches];
  // From under the collar of the helmet, both on the side of what they hold
  if (hold) for (const k of [-1, 1]) busy.push({ to: { x: hold[0], y: hold[1] + k * 3 }, side: hold[0] < c.x ? -1 : 1, root: { x: k * 3, y: 12 }, bend: { x: (c.x + hold[0]) / 2, y: (c.y + hold[1]) / 2 + (12 + k * 5) * size } });
  // Flat against the glass
  if (arms === "press") for (const k of [-1, 1]) busy.push({ to: { x: c.x + k * 20 * size, y: c.y + size }, side: k, bend: { x: c.x + k * 19 * size, y: c.y + 14 * size }, tip: 2.4 });
  drawFigure(g, {
    middle: c, size, turn, body, reaches: busy, away, tips: COLORS.PUPS[tone % 4]!, feet: { x, y: feet }, afloat: hang,
    ...(hang ? { stir: (i) => sin(walk + i) * 5 } : walk && { gait: { phase: walk, way: facing < 0 ? -1 : 1 } }),
    ...(arms === "up" && { up, sway: sin(walk) * 2 }), ...(arms === "hail" && { up: 1, side, sway: sin(walk * 1.6) * 6 }), out: helmet ? 6 : 0,
  });
  g.save().translateCanvas(c.x, c.y).rotateCanvas(turn).scaleCanvas(size * HEAD, size * HEAD);
  drawFace(g, eyes, facing, t, baby, dry);
  hat?.(g);
  if (baby && eyes !== "back") drawDummy(g, facing * 3.6);
  if (helmet) drawHelmet(g, 0, -4, 26.5);
  g.restore();
}

/** Draws on the head of a pup, in the scale of `drawHead`. */
const onHead = (g: G, pose: Pose, draw: () => void) => {
  const { x, y, k } = headOf(pose);
  at(g, x, y, k * HEAD, (pose.lean ?? 0) * 0.5 + (pose.tip ?? 0), draw);
};

/** All that can be seen of a pup in the dark. `open` is how far its eyes are, from 0 to 1. */
export function eyeshine(g: G, pose: Pose, open: number) {
  if (open < 0.05) return;
  const { facing = 0 } = pose;
  onHead(g, pose, () => {
    for (const s of [-1, 1]) {
      const { x, y, wide, tall } = eyePlace(s, facing);
      g.fillStyle(0xd9f2c4).fillEllipse(x, y, wide, tall * open).fillStyle(0x0a150a).fillEllipse(x + facing * 1.2, y, 2.6, 3 * open);
    }
  });
}

/** A lamp on a strap around the helmet. Gives the place of its light. */
export function headlamp(g: G, pose: Pose): { x: number; y: number } {
  const { facing = 0, lean = 0, tip = 0 } = pose, { x, y, k } = headOf(pose), turn = lean * 0.5 + tip;
  const [lx, ly] = [facing * 17, -22];
  onHead(g, pose, () => {
    const strap = Array.from({ length: 13 }, (_, i): P => { const s = i / 6 - 1; return [s * 21.5, -19.5 - 3.4 * (1 - s * s)]; });
    line(g, 5, 0x7f2230, strap);
    line(g, 3.2, 0xe2574f, strap);
    g.fillStyle(0x474a5e).fillCircle(lx, ly, 6.4).fillStyle(0xd5dcf2).fillCircle(lx, ly, 5.2).fillStyle(0xfff3c0).fillCircle(lx, ly, 3.9);
  });
  const s = k * HEAD;
  return { x: x + (cos(turn) * lx - sin(turn) * ly) * s, y: y + (sin(turn) * lx + cos(turn) * ly) * s };
}

export interface Ship {
  /** Left, right, and the one in the middle. */
  faces?: ReadonlyArray<Face | null>;
  look?: number;
  hatch?: number;
  /** From 0 to 1, how far the crew ducks with its arms over its heads. */
  duck?: number;
  /** Nobody and nothing on board moves. */
  still?: boolean;
  /** Gritted teeth don't come with a drop of sweat. */
  dry?: boolean;
}

/** The saucer from the game around 0,0, with the crew's faces to choose. */
export function saucer(g: G, t: number, { faces = ["open", "open", "open"], look = 0, hatch = 0, still = false, duck = 0, dry = false }: Ship = {}) {
  drawCabin(g);
  [[-26.5, -25, 0], [14.5, -25, 2.1], [-6, -25, 4.2]].forEach(([x, y0, beat], i) => {
    const eyes = faces[i];
    if (!eyes) return;
    const y = y0! + (still ? 0 : sin(t * 1.8 + beat!) * 0.7) + duck * 3.4;
    const crew = { middle: { x: x!, y }, size: 0.37 / HEAD, tips: COLORS.PUPS[i]! };
    drawFigure(g, { ...crew, feet: { x: x!, y: y + tall(crew.size) }, away: duck ? [1, 1] : [0, 0] });
    g.save().translateCanvas(x!, y).rotateCanvas(still ? 0 : sin(t * 0.9 + beat!) * 0.06).scaleCanvas(0.37, 0.37);
    drawFace(g, eyes, look, t + i * 0.7, false, dry && eyes === "teeth");
    g.restore();
    // Over its head
    if (duck) for (const s of [-1, 1]) drawReach(g, crew, { to: { x: x! + s * (26 - duck * 21) * 0.37, y: y + (8 - duck * 27) * 0.37 }, side: s, bend: { x: x! + s * 29 * 0.37, y: y + (8 - duck * 12) * 0.37 }, tip: 1.9 });
  });
  drawGlass(g, 0.12);
  drawHull(g);
  g.lineStyle(1.3, STEEL.dark, 0.9).strokeRoundedRect(-52, -4, 25, 13, 3);
  if (hatch) g.fillStyle(0xffe9a8).fillRoundedRect(-52, -4, 25 * hatch, 13, 3);
  LIGHTS.forEach((x, i) => {
    const lit = still || sin(t * 2 + i * 1.6) > -0.2;
    if (lit) glow(g, x, 4, 11, 0x8dff9a, 0.4);
    g.fillStyle(lit ? 0xc9ffcf : 0x3f5a55).fillCircle(x, 4, 3);
  });
}

/** The light it shines downwards, in the saucer's own scale. */
export function beam(g: G, long: number, wide: number, alpha = 0.13, color = 0xfff3c0) {
  for (let i = 0; i < 4; i++) poly(g, color, [[-22 + i * 4, 18], [22 - i * 4, 18], [wide * (1 - i * 0.2), long], [-wide * (1 - i * 0.2), long]], alpha / 3);
}

export interface Seat {
  eyes?: Face;
  facing?: number;
  arms?: "press";
}
/** Where they sit in a saucer that is near enough to see all of it: left, middle, right. */
export const SEATS = [146, 300, 454] as const;
/** The glass over them, as low and wide as it is from outside: half as high as it is wide, down to `base`. */
const DOME = { x: 300, r: 296 };
const arch = (base: number, off = 0) => Array.from({ length: 49 }, (_, i): P => { const a = PI + (i / 48) * PI; return [DOME.x + cos(a) * (DOME.r - off), base + sin(a) * (DOME.r - off)]; });

/** The air inside of the dome, with whatever is beyond it still showing through. */
export function domeAir(g: G, base: number, bottom: number, alpha: number) {
  poly(g, 0x3b2a55, [[4, bottom], ...arch(base), [596, bottom]], alpha);
}
/** The dome itself, over everything in it. */
export function domeGlass(g: G, base: number, bottom: number) {
  line(g, 13, 0x6a7099, [[4, bottom], ...arch(base), [596, bottom]]);
  line(g, 4, 0xd6dcf2, [[1, bottom], ...arch(base, -3), [599, bottom]], 0.8);
  line(g, 9, 0xffffff, arch(base, 24).slice(8, 14), 0.4);
}

/** A red chair, the same one as among the parts of the ship in Baja. `y` is its top. It fits inside of the dome. */
export function chair(g: G, x: number, y: number, long: number) {
  g.fillStyle(0x8f2438).fillRoundedRect(x - 64, y, 128, long, 30).fillStyle(0xe2445c).fillRoundedRect(x - 57, y, 114, long, 26).fillStyle(0xff8a9a, 0.6).fillRoundedRect(x - 42, y + 10, 84, 9, 4);
  for (const k of [-19, 19]) line(g, 5, 0x8f2438, [[x + k, y + 30], [x + k, y + long - 20]], 0.6);
}

/** The levers of the two on the sides, from the middle of the desk. */
export const LEVER = 214;
/** The switch beside the wheel, from the middle of the desk. */
export const SWITCH = 84;
/**
 * The controls, which are the same in every saucer: a wheel in the middle, the one from the parts of the ship in Baja, a lever for
 * each of the two others, a switch, and a row of lights. `y` is the top of the desk. From behind, everything is the other way round.
 */
export function controls(g: G, t: number, y: number, { behind = false, flipped = false, dead = false }: { behind?: boolean; flipped?: boolean; /** None of its lights are on. */ dead?: boolean } = {}) {
  at(g, 300, y, 1, 0, () => {
    g.fillStyle(0xa9b0cf).fillRect(-296, 0, 592, 34).fillStyle(0xd6dcf2).fillRect(-296, 0, 592, 7);
    for (let i = -6; i <= 6; i++) {
      const on = !dead && sin(t * 3 + i * 1.9) > 0, color = [0x8dff9a, 0xffe27a, 0xff6a6a][(i + 6) % 3]!;
      if (on) glow(g, i * 44, 21, 13, color, 0.5);
      g.fillStyle(on ? color : 0x4a4a6a).fillCircle(i * 44, 21, 5);
    }
    for (const x of [-LEVER, LEVER]) {
      line(g, 10, 0x3b2a55, [[x, 2], [x, -30]]);
      g.fillStyle(0xe2445c).fillCircle(x, -34, 11).fillStyle(0xff9aa8).fillCircle(x - 3.6, -38, 3.4).fillStyle(0x3b2a55).fillRoundedRect(x - 17, -4, 34, 9, 4);
    }
    g.fillStyle(0x3b2a55).fillRoundedRect(-SWITCH - 13, -8, 26, 13, 4);
    line(g, 6, 0xd6dcf2, [[-SWITCH, -4], [-SWITCH + (flipped ? 9 : -9), -21]]);
    g.fillStyle(flipped ? 0x8dff9a : 0xff6a5a).fillCircle(-SWITCH + (flipped ? 9 : -9), -23, 5.5);
    line(g, 13, 0x6a7099, [[0, 4], [0, -26]]);
    at(g, 0, -34, 2.5, 0.03 * sin(t * 1.7), () => drawPart(g, "wheel"));
  }, behind);
}

/** Close behind the crew, looking out ahead through the dome. Whatever is beyond the glass is already drawn, and shows around the dome too. The ship leans by `turn`, and the crew the other way. */
export function cabin(g: G, t: number, turn: number, crew: readonly Seat[]) {
  const [base, bottom, desk] = [806, 1360, 800];
  at(g, 300, 640, 1, turn, () => {
    g.translateCanvas(-300, -640);
    domeAir(g, base, bottom, 0.16);
    g.fillStyle(0x3b2a55).fillRect(4, desk + 20, 592, bottom - desk);
    controls(g, t, desk, { behind: true });
    SEATS.forEach((x, i) => {
      const y = 1022 + (i === 1 ? 26 : 0);
      if (crew[i]) pup(g, { x, feet: y, size: 4, tone: i, walk: t * 6 + i, t, lean: -turn * 0.9 + sin(t * 1.3 + i) * 0.03, ...crew[i] });
      chair(g, x, y - 66, 400);
    });
    domeGlass(g, base, bottom);
  });
}
