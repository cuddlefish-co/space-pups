import { COLORS } from "./theme.ts";
import { drawHelmet } from "./helmet.ts";
import { STAND, coverEyes, drawHead, drawTrunkUnder } from "./PupView.ts";
import { LIGHTS, STEEL, drawCabin, drawGlass, drawHull } from "./saucer.ts";
import { type G, type P, at, glow, line, poly } from "./sea.ts";
import { drawTentacle } from "./tentacle.ts";

const { sin, cos, PI, abs, min } = Math;

// The crew of the saucer and the saucer itself, drawn by the clock for the dive

/** The face every pup has, and what it does when things go wrong: a drop of sweat, gritted teeth, a gasp, or eyes screwed shut. */
export type Face = "open" | "back" | "drip" | "teeth" | "gasp" | "brace";
export function drawFace(g: G, face: Face, facing: number, t: number) {
  drawHead(g, null, false, face === "back" ? "back" : face === "brace" ? "none" : "open", facing);
  if (face === "back") return;
  g.save().translateCanvas(facing * 3.6, 0);
  if (face === "brace") for (const s of [-1, 1]) line(g, 1.9, 0x10240f, [[s * 11.6, -3.6], [s * 5, -0.4], [s * 11.2, 2.4]]);
  else for (const s of [-1, 1]) g.fillStyle(0xffffff, 0.95).fillCircle(s * 6.7 + 0.4, -0.3, 0.65);
  if (face === "teeth" || face === "brace") {
    g.fillStyle(0x2f3a1c).fillRoundedRect(-6.8, 7, 13.6, 5.4, 2.2).fillStyle(0xffffff).fillRoundedRect(-5.9, 7.9, 11.8, 3.6, 1.3).lineStyle(0.8, 0x4a4a4a).lineBetween(-5.9, 9.7, 5.9, 9.7);
    for (const x of [-3, 0, 3]) g.lineBetween(x, 7.9, x, 11.5);
  }
  if (face === "gasp") g.fillStyle(0x2f4a24).fillEllipse(0, 9.6, 7.4, 6.4);
  g.restore();
  if (face === "drip" || face === "teeth") {
    // One drop runs down the side of the head, and then the next
    const k = (t * 0.45) % 1, y = -11 + k * 15;
    g.fillStyle(0xdff6ff, min(1, (1 - k) * 4)).fillCircle(-12.6 - k * 1.5, y, 2.3).fillTriangle(-14.7 - k * 1.5, y - 0.9, -10.5 - k * 1.5, y - 0.9, -12.6 - k * 1.5, y - 5.4);
  }
}

export interface Pose { x: number; feet: number; size: number; eyes?: Face; /** Seconds, for whatever moves on its face. */ t?: number; /** How far the head is thrown back. */ tip?: number; /** Reaching for a place on the screen. */ hold?: P; facing?: number; lean?: number; helmet?: boolean; arms?: "up" | "cover" | "point" | "press" | "hail"; side?: number; baby?: boolean; up?: number; walk?: number; aim?: number; hang?: boolean; tone?: number }

export function pup(g: G, { x, feet, size: s0, eyes = "open", facing = 0, lean = 0, helmet = false, arms, side = 1, baby = false, up = 1, walk = 0, aim = -0.6, hang = false, tone = 0, t = 0, tip = 0, hold }: Pose) {
  const size = s0 * (baby ? 0.74 : 1), scale = size * 0.78, color = COLORS.PUPS[tone % 4]!;
  const c = { x: x + lean * 20 * size, y: feet - STAND * size };
  drawTrunkUnder(g, c, scale);
  [-1, 1, -0.6, 0.6, -0.2, 0.2].forEach((k, i) => {
    const root = { x: c.x + k * 6 * size, y: c.y + (10 - abs(k) * 2) * size };
    const step = walk ? sin(walk + i * 2.1) * 4 * size : 0;
    const foot = hang ? { x: c.x + k * 12 * size + sin(walk + i) * 5 * size, y: feet + 2 * size + cos(walk + i * 1.7) * 3 * size } : { x: x + k * 10 * size + step, y: feet };
    drawTentacle(g, root, { x: (root.x + foot.x) / 2 + k * 4 * size, y: (root.y + foot.y) / 2 }, foot, color, 5.4 * size, 2.4 * size, false, COLORS.GLORP);
  });
  g.save().translateCanvas(c.x, c.y).rotateCanvas(lean * 0.5 + tip).scaleCanvas(scale, scale);
  drawFace(g, eyes, facing, t);
  if (baby) {
    g.fillStyle(0xff9ec4).fillEllipse(facing * 3.6, 9, 13, 8).fillStyle(0xffffff, 0.55).fillEllipse(-2.5 + facing * 3.6, 7.4, 4.5, 1.8).lineStyle(2, 0x7fd4ff).strokeCircle(facing * 3.6, 13, 4);
    drawTentacle(g, { x: 0, y: -15 }, { x: 6, y: -24 }, { x: -3, y: -22 }, color, 3.4, 1.6);
  }
  if (arms === "cover") coverEyes(g, up, color);
  if (arms === "up") for (const s of [-1, 1]) drawTentacle(g, { x: s * 6, y: 14 }, { x: s * 34, y: 6 }, { x: s * (27 + sin(walk) * 2), y: 14 - up * 40 }, color, 6.5, 3, false, COLORS.GLORP);
  if (arms === "hail") drawTentacle(g, { x: side * 6, y: 14 }, { x: side * 34, y: 8 }, { x: side * (29 + sin(walk * 1.6) * 7), y: -26 }, color, 6.5, 3, false, COLORS.GLORP);
  if (arms === "press") for (const s of [-1, 1]) drawTentacle(g, { x: s * 6, y: 14 }, { x: s * 24, y: 18 }, { x: s * 26, y: 1 }, color, 6.5, 6.5, false, COLORS.GLORP);
  if (arms === "point") drawTentacle(g, { x: side * 6, y: 14 }, { x: side * 20, y: 16 }, { x: side * (6 + cos(aim) * 34), y: 12 + sin(aim) * 34 }, color, 6.5, 3, false, COLORS.GLORP);
  if (helmet) drawHelmet(g, 0, -4, 26.5);
  g.restore();
  if (hold) for (const k of [-1, 1]) drawTentacle(g, { x: c.x + k * 3 * size, y: c.y + 9 * size }, { x: (c.x + hold[0]) / 2, y: (c.y + hold[1]) / 2 + (12 + k * 5) * size }, { x: hold[0], y: hold[1] + k * 3 }, color, 5 * size, 3 * size, false, COLORS.GLORP);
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
    drawTrunkUnder(g, { x: x!, y }, 0.37);
    g.save().translateCanvas(x!, y).rotateCanvas(still ? 0 : sin(t * 0.9 + beat!) * 0.06).scaleCanvas(0.37, 0.37);
    drawFace(g, eyes, look, t + i * 0.7);
    if (duck) for (const s of [-1, 1]) drawTentacle(g, { x: s * 8, y: 15 }, { x: s * 29, y: 8 - duck * 12 }, { x: s * (26 - duck * 21), y: 8 - duck * 27 }, COLORS.PUPS[i]!, 7.5, 5, true, COLORS.GLORP);
    g.restore();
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
