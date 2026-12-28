import Phaser from "phaser";
import type { ItemId } from "../core/shop.ts";
import { drawTentacle } from "./tentacle.ts";
import { COLORS, starShape } from "./theme.ts";

type G = Phaser.GameObjects.Graphics;
export const DUST = 0xffe9a8;

/** A four-pointed twinkle. */
export function drawSpeck(g: G, x: number, y: number, r: number, alpha = 1) {
  g.fillStyle(DUST, alpha * 0.18).fillCircle(x, y, r * 1.5);
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 ? r * 0.3 : r;
    pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * d, y + Math.sin(a) * d));
  }
  g.fillStyle(DUST, alpha).fillPoints(pts, true);
}

/** The cog that stands for the settings. */
export function drawCog(g: G, x: number, y: number, r: number, color = 0xe6ecff, hole = 0x23235c) {
  g.fillStyle(color);
  for (let i = 0; i < 8; i++) {
    const [cos, sin] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    // Each tooth is a little narrower at its tip
    const at = (out: number, side: number) => new Phaser.Math.Vector2(x + cos * out * r - sin * side * r, y + sin * out * r + cos * side * r);
    g.fillPoints([at(0.6, -0.24), at(1, -0.16), at(1, 0.16), at(0.6, 0.24)], true);
  }
  g.fillCircle(x, y, r * 0.75).fillStyle(hole).fillCircle(x, y, r * 0.32);
}

/** Pictures of the items, about 40 across and centred on 0,0. */
export const ICONS: Record<ItemId, (g: G) => void> = {
  rocket: (g) => {
    g.fillStyle(0xff9a4f).fillTriangle(-6, 11, 6, 11, 0, 22).fillStyle(0xffe27a).fillTriangle(-3, 11, 3, 11, 0, 17);
    g.fillStyle(0xe2445c).fillTriangle(-9, -7, 9, -7, 0, -21).fillTriangle(-8, 4, -8, 13, -15, 13).fillTriangle(8, 4, 8, 13, 15, 13);
    g.fillStyle(0xe8edfa).fillRoundedRect(-9, -8, 18, 20, 3).fillStyle(0x4488aa).fillCircle(0, 0, 4);
  },
  goo: (g) => {
    for (const x of [-10, 8]) {
      g.fillStyle(COLORS.GOO).fillRoundedRect(x - 6, -15, 11, 24, 4).fillRoundedRect(x - 6, 1, 17, 10, 4);
      g.fillStyle(COLORS.GOO_DARK).fillRoundedRect(x - 7, 9, 19, 5, 2);
    }
  },
  parasail: (g) => {
    g.lineStyle(1.5, 0xe8edfa, 0.9).lineBetween(-19, -4, 0, 17).lineBetween(19, -4, 0, 17).lineBetween(0, -4, 0, 17);
    g.fillStyle(0xff7f6b).slice(0, -3, 20, Math.PI, 0).fillPath();
    g.fillStyle(0xffe6cc).fillEllipse(0, -11, 11, 17);
    g.fillStyle(COLORS.GLORP).fillCircle(0, 17, 5);
  },
  rewind: (g) => {
    g.lineStyle(4.5, 0x8fd3ff).beginPath().arc(0, 1, 13, -Math.PI * 0.75, Math.PI * 0.8).strokePath();
    g.fillStyle(0x8fd3ff).fillTriangle(-18, -13, -3, -15, -11, -1);
  },
  revive: (g) => {
    // A fizzy bottle
    g.fillStyle(0xbfe6ff, 0.35).fillRoundedRect(-11, -6, 22, 26, 7).fillRect(-5, -15, 10, 11);
    g.fillStyle(COLORS.SLIME).fillRoundedRect(-9, 3, 18, 15, 5);
    g.fillStyle(0xe8edfa).fillRoundedRect(-7, -19, 14, 5, 2);
    g.fillStyle(0xffffff, 0.9).fillCircle(-3, 8, 2).fillCircle(4, 5, 1.5).fillCircle(1, 13, 1.7).fillCircle(9, -14, 2).fillCircle(14, -20, 1.5);
    g.lineStyle(1.5, 0xe6f6ff, 0.8).strokeRoundedRect(-11, -6, 22, 26, 7);
  },
  freeze: (g) => {
    g.lineStyle(3, COLORS.ICE);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      const at = (d: number, turn = 0) => [Math.cos(a + turn) * d, Math.sin(a + turn) * d] as const;
      g.lineBetween(0, 0, ...at(19)).lineBetween(...at(11), ...at(17, 0.4)).lineBetween(...at(11), ...at(17, -0.4));
    }
  },
  bridge: (g) => {
    g.fillStyle(COLORS.STAR);
    starShape(g, 0, -9, 10);
    g.fillStyle(0xb58a2a).fillRoundedRect(-20, 5, 40, 10, 4).fillStyle(0xffe27a).fillRoundedRect(-20, 5, 40, 4, 2);
  },
  hug: (g) => {
    g.fillStyle(COLORS.GOAL).fillCircle(-5, -4, 6.5).fillCircle(5, -4, 6.5).fillTriangle(-11, -1, 11, -1, 0, 12);
    drawTentacle(g, { x: -16, y: 14 }, { x: -27, y: -14 }, { x: -7, y: -17 }, COLORS.GLORP, 7, 3);
    drawTentacle(g, { x: 16, y: 14 }, { x: 27, y: -14 }, { x: 7, y: -17 }, COLORS.GLORP, 7, 3);
  },
};

/** On a zone that isn't open yet. */
export function padlock(g: Phaser.GameObjects.Graphics) {
  g.lineStyle(7, 0xc4c4e4).beginPath().arc(0, -10, 14, Math.PI, 0).strokePath().lineBetween(-14, -10, -14, 4).lineBetween(14, -10, 14, 4);
  g.fillStyle(0xe6e6fa).fillRoundedRect(-23, 0, 46, 34, 7);
  g.fillStyle(0x23235c).fillCircle(0, 14, 5).fillRect(-2, 14, 4, 11);
}
