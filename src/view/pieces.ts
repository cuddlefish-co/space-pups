import Phaser from "phaser";
import type { LevelData, SurfaceDef, Vec } from "../core/types.ts";
import { COLORS } from "./theme.ts";

/** Pads that go by weight have a colour each. Those for magnets have the colour of the magnet. */
const SCALES = [0xffa04a, 0x7df0a8, 0xf2e05a];

function colorOf({ surfaces }: LevelData, id: number): number {
  const pad = surfaces.find((s) => s.pad?.id === id)?.pad;
  if (pad?.by === "blue" || pad?.by === "red") return COLORS.MAGNETS[pad.by === "blue" ? 0 : 1]!;
  return SCALES[(id - 1) % SCALES.length]!;
}

const sizeOf = (s: SurfaceDef) => ({ w: s.width ?? 100, h: s.height ?? 20 });

/** Whether there are too few heavy pups to work all the scales at once, so that what one does hardly ever adds to what another does. */
const inTurn = ({ surfaces, specials }: LevelData) => surfaces.filter(({ pad }) => pad?.by === "heavy").length > (specials ?? []).filter((s) => s === "heavy").length;

/** Where each piece of a puzzle goes: a dotted line in the colour of the pad that moves it, and its outline at the end. With more than one pad, each line goes on from the last, or starts from the piece if they work in turn. */
export function drawSlides(g: Phaser.GameObjects.Graphics, level: LevelData) {
  const lines = new Set<string>();
  const boxes = new Set<string>();
  const apart = inTurn(level);
  for (const s of level.surfaces) {
    let from: Vec = s;
    for (const [i, { pad, x, y }] of (s.slides ?? []).entries()) {
      const color = colorOf(level, pad);
      const to = { x: from.x + x, y: from.y + y };
      const { w, h } = sizeOf(s);
      const box = `${to.x}:${to.y}:${apart ? pad : ""}`;
      // Side by side where they go to the same place
      const beside = apart ? i : 0;
      const wider = beside * 3;
      if (!boxes.has(box)) g.lineStyle(1.5, color, apart ? 0.6 : 0.4).strokeRoundedRect(to.x - w / 2 - wider, to.y - h / 2 - wider, w + wider * 2, h + wider * 2, 4);
      boxes.add(box);
      // Pieces that move together need only one line
      const key = `${pad}:${x}:${y}`;
      if (!lines.has(key)) {
        const long = Math.hypot(x, y);
        const [c, n] = [x / long, y / long];
        const aside = beside * 11 - (apart ? (s.slides!.length - 1) * 5.5 : 0);
        g.fillStyle(color, 0.7);
        for (let d = 6; d < long - 8; d += 9) g.fillCircle(from.x + c * d - n * aside, from.y + n * d + c * aside, 1.6);
        const tip = (along: number, across: number) => new Phaser.Math.Vector2(to.x + c * along - n * (across + aside), to.y + n * along + c * (across + aside));
        g.fillPoints([tip(2, 0), tip(-8, 5), tip(-8, -5)], true);
      }
      lines.add(key);
      if (!apart) from = to;
    }
  }
}

/** Where the dots of a pad that goes by weight are, from its middle. */
function dotsOf(s: SurfaceDef): Vec[] {
  const n = s.pad!.need ?? 1;
  const y = sizeOf(s).h / 2 + 12;
  if (n === 1) return [{ x: 0, y }];
  return Array.from({ length: n }, (_, i) => ({ x: Math.sin((i / n) * Math.PI * 2) * 5.6, y: y - Math.cos((i / n) * Math.PI * 2) * 5.6 }));
}

/** Lights up the dots of a pad that goes by weight. `lit` is how many, and dots on their way in or out are part of one. With all of them lit, they glow. */
export function lightDots(g: Phaser.GameObjects.Graphics, s: SurfaceDef, level: LevelData, lit: number, time: number) {
  const color = colorOf(level, s.pad!.id);
  const dots = dotsOf(s);
  const full = lit >= dots.length;
  if (full) g.lineStyle(3, color, 0.35 + 0.3 * Math.sin(time / 170)).strokeCircle(s.x, s.y + sizeOf(s).h / 2 + 12, 14);
  dots.forEach((at, i) => {
    const on = Math.max(0, Math.min(1, lit - i));
    if (!on) return;
    // It swells past its size as it comes on
    const r = 2.9 * on + Math.sin(on * Math.PI) * 3;
    g.fillStyle(color, 0.35).fillCircle(s.x + at.x, s.y + at.y, r + 1.8);
    g.fillStyle(on < 1 || full ? 0xffffff : color).fillCircle(s.x + at.x, s.y + at.y, r);
  });
}

/** Marks a pad with what works it, and a piece with the colours of the pads that move it. Drawn around 0,0. */
export function markPiece(g: Phaser.GameObjects.Graphics, s: SurfaceDef, level: LevelData) {
  const { w, h } = sizeOf(s);
  (s.slides ?? []).forEach(({ pad }, i) => g.lineStyle(2, colorOf(level, pad), 0.95).strokeRoundedRect(-w / 2 - 1 - i * 3, -h / 2 - 1 - i * 3, w + 2 + i * 6, h + 2 + i * 6, 5));
  if (s.rail) {
    // A band of its colour, with a horseshoe in the middle
    const color = COLORS.MAGNETS[s.rail.color]!;
    g.fillStyle(color, 0.9).fillRoundedRect(-w / 2, -h / 2, w, h, 4);
    g.fillStyle(0xffffff, 0.3).fillRoundedRect(-w / 2 + 2, -h / 2 + 1.5, w - 4, 2, 1);
    const y = s.type === "wall" ? 0 : h / 2 + 9;
    g.fillStyle(0x17174a).fillCircle(0, y, 9).lineStyle(1.5, color).strokeCircle(0, y, 9);
    horseshoe(g, y - 0.5, color, 0.8);
  }
  if (!s.pad) return;
  const color = colorOf(level, s.pad.id);
  g.fillStyle(0x23235c).fillRoundedRect(-w / 2, -h / 2, w, h, 4);
  g.fillStyle(color).fillRoundedRect(-w / 2 + 2, -h / 2 - 2, w - 4, 5, 2.5);
  // Its sign hangs underneath, clear of whoever sits on it
  const y = h / 2 + 12;
  g.fillStyle(0x17174a, 0.95).fillCircle(0, y, 12).lineStyle(2, color).strokeCircle(0, y, 12);
  if (s.pad.by === "weight") {
    // One dot for each pup it takes, which light up as they come
    for (const at of dotsOf(s)) g.lineStyle(1.3, color, 0.75).strokeCircle(at.x, at.y, 2.6);
  } else if (s.pad.by === "heavy") {
    g.lineStyle(2, color).strokeCircle(0, y - 5, 2.6);
    g.fillStyle(color).fillPoints([[-4, -3], [4, -3], [7, 6], [-7, 6]].map(([a, b]) => new Phaser.Math.Vector2(a!, y + b!)), true);
  } else {
    // Only a button of this colour, not a magnet
    g.fillStyle(color).fillCircle(0, y, 6.5).fillStyle(0xffffff, 0.45).fillCircle(-2, y - 2.2, 1.9);
  }
}

function horseshoe(g: Phaser.GameObjects.Graphics, y: number, color: number, k: number) {
  g.lineStyle(4 * k, color).beginPath().arc(0, y - k, 5 * k, Math.PI, 0).strokePath();
  for (const side of [-1, 1]) {
    g.fillStyle(color).fillRect((side * 5 - 2) * k, y - k, 4 * k, 4 * k);
    g.fillStyle(0xe8edfa).fillRect((side * 5 - 2) * k, y + 3 * k, 4 * k, 3 * k);
  }
}

/** The rail each magnetic piece is loose on, with a stop at both ends. */
export function drawRails(g: Phaser.GameObjects.Graphics, level: LevelData) {
  const seen = new Set<string>();
  for (const { x, y, rail } of level.surfaces) {
    if (!rail || seen.has(`${rail.x}:${rail.y}:${rail.color}:${Math.round((x + y) / 90)}`)) continue;
    seen.add(`${rail.x}:${rail.y}:${rail.color}:${Math.round((x + y) / 90)}`);
    const color = COLORS.MAGNETS[rail.color]!;
    const long = Math.hypot(rail.x, rail.y);
    const [c, n] = [rail.x / long, rail.y / long];
    for (const side of [-2.5, 2.5]) g.lineStyle(1.2, color, 0.55).lineBetween(x - n * side, y + c * side, x + rail.x - n * side, y + rail.y + c * side);
    for (let d = 0; d <= long; d += 10) g.lineStyle(1, color, 0.35).lineBetween(x + c * d - n * 2.5, y + n * d + c * 2.5, x + c * d + n * 2.5, y + n * d - c * 2.5);
    for (const d of [0, long]) g.lineStyle(3, color, 0.9).lineBetween(x + c * d - n * 6, y + n * d + c * 6, x + c * d + n * 6, y + n * d - c * 6);
  }
}

/** Arrows that run from a piece to the pup that pulls it, or the other way from one that pushes. */
export function drawPulls(g: Phaser.GameObjects.Graphics, piece: Vec, { from, way }: { from: Vec & { color: number }; way: number }, time: number) {
  const long = Math.hypot(from.x - piece.x, from.y - piece.y);
  const [c, n] = [((from.x - piece.x) / long) * way, ((from.y - piece.y) / long) * way];
  const start = way > 0 ? piece : from;
  for (let d = 16 + ((time / 45) % 12); d < long - 14; d += 12) {
    const [x, y] = [start.x + c * d, start.y + n * d];
    const fade = Math.sin((d / long) * Math.PI) * 0.8;
    for (const side of [-1, 1]) g.lineStyle(1.8, COLORS.MAGNETS[from.color]!, fade).lineBetween(x, y, x - c * 4 - n * 4 * side, y - n * 4 + c * 4 * side);
  }
}
