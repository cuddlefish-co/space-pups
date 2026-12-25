import { COLORS } from "./theme.ts";
import { drawHelmet } from "./helmet.ts";
import { type Figure, HEAD, type Reach, drawFigure, drawReach, tall } from "./figure.ts";
import { STAND, drawDummy, drawHead, drawSweat } from "./PupView.ts";
import { LIGHTS, STEEL, drawCabin, drawGlass, drawHull } from "./saucer.ts";
import { type G, type P, at, glow, line, poly } from "./sea.ts";

const { sin, cos, PI } = Math;

// The crew of the saucer and the saucer itself, drawn by the clock for the dive

/** The face every pup has, and what it does when things go wrong: a drop of sweat, gritted teeth, a gasp, or eyes screwed shut. */
export type Face = "open" | "back" | "drip" | "teeth" | "gasp" | "brace";
export function drawFace(g: G, face: Face, facing: number, t: number, baby = false) {
  drawHead(g, null, false, face === "drip" ? "open" : face, facing, COLORS.GLORP, { baby });
  if (face === "drip" || face === "teeth") drawSweat(g, t);
}

export interface Pose { x: number; feet: number; size: number; eyes?: Face; /** Seconds, for whatever moves on its face. */ t?: number; /** How far the head is thrown back. */ tip?: number; /** Reaching for a place on the screen. */ hold?: P; /** Tentacles that are busy, and how many more on each side are drawn elsewhere. */ reaches?: readonly Reach[]; away?: Figure["away"]; facing?: number; lean?: number; helmet?: boolean; arms?: "up" | "press" | "hail"; side?: number; baby?: boolean; up?: number; walk?: number; hang?: boolean; tone?: number }

/** The middle of its head, and how large it is next to a pup of size 1. */
export const headOf = ({ x, feet, size, baby, lean = 0 }: Pick<Pose, "x" | "feet" | "size" | "baby" | "lean">) => {
  const k = size * (baby ? 0.74 : 1);
  return { x: x + lean * 20 * k, y: feet - STAND * k, k };
};

export function pup(g: G, { x, feet, size: s0, eyes = "open", facing = 0, lean = 0, helmet = false, arms, side = 1, baby = false, up = 1, walk = 0, hang = false, tone = 0, t = 0, tip = 0, hold, reaches = [], away }: Pose) {
  const { k: size, ...c } = headOf({ x, feet, size: s0, baby, lean }), turn = lean * 0.5 + tip;
  const busy: Reach[] = [...reaches];
  // From under the collar of the helmet, both on the side of what they hold
  if (hold) for (const k of [-1, 1]) busy.push({ to: { x: hold[0], y: hold[1] + k * 3 }, side: hold[0] < c.x ? -1 : 1, root: { x: k * 3, y: 12 }, bend: { x: (c.x + hold[0]) / 2, y: (c.y + hold[1]) / 2 + (12 + k * 5) * size } });
  // Flat against the glass
  if (arms === "press") for (const k of [-1, 1]) busy.push({ to: { x: c.x + k * 20 * size, y: c.y + size }, side: k, bend: { x: c.x + k * 19 * size, y: c.y + 14 * size }, tip: 2.4 });
  drawFigure(g, {
    middle: c, size, turn, reaches: busy, away, tips: COLORS.PUPS[tone % 4]!, feet: { x, y: feet }, afloat: hang,
    stir: hang ? (i) => sin(walk + i) * 5 : walk ? (i) => sin(walk + i * 2.1) * 4 : undefined,
    ...(arms === "up" && { up, sway: sin(walk) * 2 }), ...(arms === "hail" && { up: 1, side, sway: sin(walk * 1.6) * 6 }), out: helmet ? 6 : 0,
  });
  g.save().translateCanvas(c.x, c.y).rotateCanvas(turn).scaleCanvas(size * HEAD, size * HEAD);
  drawFace(g, eyes, facing, t, baby);
  if (baby && eyes !== "back") drawDummy(g, facing * 3.6);
  if (helmet) drawHelmet(g, 0, -4, 26.5);
  g.restore();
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
}

/** The saucer from the game around 0,0, with the crew's faces to choose. */
export function saucer(g: G, t: number, { faces = ["open", "open", "open"], look = 0, hatch = 0, still = false, duck = 0 }: Ship = {}) {
  drawCabin(g);
  [[-26.5, -25, 0], [14.5, -25, 2.1], [-6, -25, 4.2]].forEach(([x, y0, beat], i) => {
    const eyes = faces[i];
    if (!eyes) return;
    const y = y0! + (still ? 0 : sin(t * 1.8 + beat!) * 0.7) + duck * 3.4;
    const crew = { middle: { x: x!, y }, size: 0.37 / HEAD, tips: COLORS.PUPS[i]! };
    drawFigure(g, { ...crew, feet: { x: x!, y: y + tall(crew.size) }, away: duck ? [1, 1] : [0, 0] });
    g.save().translateCanvas(x!, y).rotateCanvas(still ? 0 : sin(t * 0.9 + beat!) * 0.06).scaleCanvas(0.37, 0.37);
    drawFace(g, eyes, look, t + i * 0.7);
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
/** Looking out from behind the crew. Whatever is beyond the glass is already drawn. The ship leans by `turn`, and the crew the other way. */
export function cabin(g: G, t: number, turn: number, crew: readonly Seat[]) {
  at(g, 300, 640, 1, turn, () => {
    g.translateCanvas(-300, -640);
    const [left, right, top, bottom] = [-260, 860, -200, 1360];
    // The frame of the dome around the view
    const arch = (r: number) => Array.from({ length: 41 }, (_, i): P => { const a = PI + (i / 40) * PI; return [300 + cos(a) * (296 - r), 470 + sin(a) * (430 - r)]; });
    const inner = arch(0);
    const [first, last] = [inner[0]![0], inner[40]![0]];
    poly(g, 0x2a1f42, [[left, 830], [first, 830], ...inner.slice(0, 21), [300, top], [left, top]]);
    poly(g, 0x2a1f42, [[right, 830], [last, 830], ...inner.slice(20).reverse(), [300, top], [right, top]]);
    line(g, 13, 0x6a7099, [[first, 830], ...inner, [last, 830]]);
    line(g, 4, 0xd6dcf2, [[first - 3, 830], ...arch(-3), [last + 3, 830]], 0.8);
    line(g, 9, 0xffffff, arch(34).slice(6, 13), 0.35);
    // The desk under the window
    const desk = (color: number, from: number, to: number) => g.fillStyle(color).fillRect(left, from, right - left, to - from);
    desk(0x3b2a55, 812, bottom);
    desk(0xa9b0cf, 790, 824);
    desk(0xd6dcf2, 790, 797);
    for (let i = 0; i < 17; i++) {
      const on = sin(t * 3 + i * 1.9) > 0, color = [0x8dff9a, 0xffe27a, 0xff6a6a][i % 3]!, x = i * 44 - 52;
      if (on) glow(g, x, 811, 13, color, 0.5);
      g.fillStyle(on ? color : 0x4a4a6a).fillCircle(x, 811, 5);
    }
    [112, 300, 488].forEach((x, i) => {
      const y = 1022 + (i === 1 ? 26 : 0);
      if (crew[i]) pup(g, { x, feet: y, size: 4, tone: i, walk: t * 6 + i, t, lean: -turn * 0.9 + sin(t * 1.3 + i) * 0.03, ...crew[i] });
      // Red chairs, like the ones in the big ship
      g.fillStyle(0x7f2230).fillRoundedRect(x - 74, y - 66, 148, 400, 30).fillStyle(0xc23a48).fillRoundedRect(x - 66, y - 66, 132, 400, 26).fillStyle(0xe06270, 0.7).fillRoundedRect(x - 50, y - 56, 100, 9, 4);
    });
  });
}
