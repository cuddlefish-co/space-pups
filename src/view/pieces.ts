import Phaser from "phaser";
import type { LevelData, SurfaceDef, Vec } from "../core/types.ts";
import { COLORS } from "./theme.ts";

/** Pads for heavy pups have a colour each. Those for magnets have the colour of the magnet. */
const SCALES = [0xffa04a, 0x7df0a8, 0xf2e05a];

function colorOf({ surfaces }: LevelData, id: number): number {
  const pad = surfaces.find((s) => s.pad?.id === id)?.pad;
  if (pad?.by === "blue" || pad?.by === "red") return COLORS.MAGNETS[pad.by === "blue" ? 0 : 1]!;
  return SCALES[(id - 1) % SCALES.length]!;
}

const sizeOf = (s: SurfaceDef) => ({ w: s.width ?? 100, h: s.height ?? 20 });

/** Where each piece of a puzzle goes: a dotted line in the colour of the pad that moves it, and its outline at the end. */
export function drawSlides(g: Phaser.GameObjects.Graphics, level: LevelData) {
  const lines = new Set<string>();
  const boxes = new Set<string>();
  for (const s of level.surfaces) {
    let from: Vec = s;
    for (const { pad, x, y } of s.slides ?? []) {
      const color = colorOf(level, pad);
      const to = { x: from.x + x, y: from.y + y };
      const { w, h } = sizeOf(s);
      const box = `${to.x}:${to.y}`;
      if (!boxes.has(box)) g.lineStyle(1.5, color, 0.4).strokeRoundedRect(to.x - w / 2, to.y - h / 2, w, h, 4);
      boxes.add(box);
      // Pieces that move together need only one line
      const key = `${pad}:${x}:${y}`;
      if (!lines.has(key)) {
        const long = Math.hypot(x, y);
        g.fillStyle(color, 0.7);
        for (let d = 6; d < long - 8; d += 9) g.fillCircle(from.x + (x * d) / long, from.y + (y * d) / long, 1.6);
        const [c, n] = [x / long, y / long];
        const tip = (along: number, across: number) => new Phaser.Math.Vector2(to.x + c * along - n * across, to.y + n * along + c * across);
        g.fillPoints([tip(2, 0), tip(-8, 5), tip(-8, -5)], true);
      }
      lines.add(key);
      from = to;
    }
  }
}

/** Marks a pad with what works it, and a piece with the colours of the pads that move it. Drawn around 0,0. */
export function markPiece(g: Phaser.GameObjects.Graphics, s: SurfaceDef, level: LevelData) {
  const { w, h } = sizeOf(s);
  (s.slides ?? []).forEach(({ pad }, i) => g.lineStyle(2, colorOf(level, pad), 0.95).strokeRoundedRect(-w / 2 - 1 - i * 3, -h / 2 - 1 - i * 3, w + 2 + i * 6, h + 2 + i * 6, 5));
  if (!s.pad) return;
  const color = colorOf(level, s.pad.id);
  g.fillStyle(0x23235c).fillRoundedRect(-w / 2, -h / 2, w, h, 4);
  g.fillStyle(color).fillRoundedRect(-w / 2 + 2, -h / 2 - 2, w - 4, 5, 2.5);
  // Its sign hangs underneath, clear of whoever sits on it
  const y = h / 2 + 12;
  g.fillStyle(0x17174a, 0.95).fillCircle(0, y, 12).lineStyle(2, color).strokeCircle(0, y, 12);
  if (s.pad.by === "heavy") {
    g.lineStyle(2, color).strokeCircle(0, y - 5, 2.6);
    g.fillStyle(color).fillPoints([[-4, -3], [4, -3], [7, 6], [-7, 6]].map(([a, b]) => new Phaser.Math.Vector2(a!, y + b!)), true);
  } else {
    g.lineStyle(4, color).beginPath().arc(0, y - 1, 5, Math.PI, 0).strokePath();
    for (const side of [-1, 1]) {
      g.fillStyle(color).fillRect(side * 5 - 2, y - 1, 4, 4);
      g.fillStyle(0xe8edfa).fillRect(side * 5 - 2, y + 3, 4, 3);
    }
  }
}
