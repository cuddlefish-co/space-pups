import Phaser from "phaser";
import { COLORS } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;

/** A glass bowl on a metal collar. Steerable ones have a little fan on each side. */
export function drawHelmet(g: G, x: number, y: number, r: number, steerable = false, empty = false) {
  if (steerable) {
    for (const s of [-1, 1]) {
      g.fillStyle(COLORS.ACCENT).fillRoundedRect(x + s * r * 1.08 - r * 0.13, y - r * 0.34, r * 0.26, r * 0.68, r * 0.12);
      g.fillStyle(COLORS.CREAM).fillCircle(x + s * r * 1.08, y, r * 0.1);
    }
  }
  g.fillStyle(0xbfe6ff, empty ? 0.3 : 0.12).fillCircle(x, y, r);
  g.lineStyle(r * 0.075, 0xe6f6ff, 0.85).strokeCircle(x, y, r);
  g.lineStyle(r * 0.12, 0xffffff, 0.85).beginPath().arc(x, y, r * 0.78, Math.PI * 1.12, Math.PI * 1.38).strokePath();
  g.fillStyle(0x7f8bb5).fillRoundedRect(x - r * 0.7, y + r * 0.72, r * 1.4, r * 0.34, r * 0.15);
  g.fillStyle(0xd5dcf2).fillRoundedRect(x - r * 0.7, y + r * 0.72, r * 1.4, r * 0.13, r * 0.06);
}
