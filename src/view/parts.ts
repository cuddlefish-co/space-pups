import Phaser from "phaser";
import type { PartId } from "../core/parts.ts";
import { STEEL } from "./saucer.ts";

type G = Phaser.GameObjects.Graphics;

const RED = 0xe2445c;
const RED_DARK = 0x8f2438;
const GOLD = 0xd9a441;
const GOO = 0x8fe04a;

const poly = (g: G, points: Array<[number, number]>) => g.fillPoints(points.map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);

/** Each piece of the ship, around 0,0 and about 44 across, standing on y = 20. */
const DRAW: Record<PartId, (g: G) => void> = {
  antenna: (g) => {
    g.fillStyle(STEEL.dark).fillRoundedRect(-11, 13, 22, 7, 3).fillStyle(STEEL.mid).fillRoundedRect(-7, 9, 14, 6, 2);
    g.lineStyle(3.4, STEEL.light).lineBetween(0, 10, 0, -14);
    g.lineStyle(2.4, STEEL.mid).lineBetween(-11, -2, 11, -2).lineBetween(-7, 4, 7, 4);
    g.fillStyle(RED).fillCircle(0, -17, 5).fillStyle(0xffffff, 0.7).fillCircle(-1.6, -18.6, 1.5);
  },
  fin: (g) => {
    g.fillStyle(RED_DARK);
    poly(g, [[-19, 20], [-13, -14], [2, -20], [21, 20]]);
    g.fillStyle(RED);
    poly(g, [[-15, 16], [-10, -11], [0, -15], [14, 16]]);
    g.fillStyle(0xffe27a);
    poly(g, [[-13.5, 6], [-12.2, -1], [6, -1], [9.5, 6]]);
    g.fillStyle(STEEL.dark).fillRoundedRect(-21, 15, 43, 5, 2);
  },
  seat: (g) => {
    g.fillStyle(STEEL.dark).fillRect(-3, 10, 6, 8).fillRoundedRect(-12, 16, 24, 4, 2);
    g.fillStyle(RED_DARK).fillRoundedRect(-15, -20, 30, 28, 9);
    g.fillStyle(RED).fillRoundedRect(-12, -17, 24, 22, 7);
    g.lineStyle(1.3, RED_DARK, 0.8).lineBetween(-4, -15, -4, 2).lineBetween(4, -15, 4, 2);
    g.fillStyle(RED).fillRoundedRect(-18, 2, 36, 11, 5).fillStyle(0xff8a9a, 0.6).fillRoundedRect(-14, 3.5, 28, 3, 1.5);
  },
  wheel: (g) => {
    g.lineStyle(7, 0x3b2a55).strokeCircle(0, 1, 16);
    g.lineStyle(4, 0x6a55a0).strokeCircle(0, 1, 16);
    g.lineStyle(4.5, STEEL.mid).lineBetween(0, 1, 0, 14).lineBetween(0, 1, -12, -6).lineBetween(0, 1, 12, -6);
    g.fillStyle(STEEL.light).fillCircle(0, 1, 6.5).fillStyle(GOO).fillCircle(0, 1, 3.6);
  },
  light: (g) => {
    g.fillStyle(0xfff3b0, 0.22);
    poly(g, [[7, -9], [27, -19], [27, 17], [7, 7]]);
    g.fillStyle(STEEL.dark).fillRect(-6, 8, 6, 10).fillRoundedRect(-14, 16, 22, 4, 2);
    g.fillStyle(STEEL.mid);
    poly(g, [[-19, -6], [6, -14], [6, 12], [-19, 5]]);
    g.fillStyle(STEEL.light).fillEllipse(7, -1, 11, 28).fillStyle(0xffe27a).fillEllipse(8, -1, 7.5, 22).fillStyle(0xffffff, 0.8).fillEllipse(8, -5, 3, 7);
  },
  tank: (g) => {
    g.fillStyle(STEEL.dark).fillRoundedRect(-15, -15, 30, 35, 7).fillStyle(STEEL.mid).fillRoundedRect(-13, -15, 26, 33, 6);
    g.fillStyle(0x22402a).fillRoundedRect(-8, -9, 16, 22, 5).fillStyle(GOO).fillRoundedRect(-8, -2, 16, 15, 5);
    g.fillStyle(0xe0ffc0, 0.8).fillCircle(-3, 5, 2).fillCircle(3, 1, 1.4).fillCircle(2, 8, 1.1);
    g.fillStyle(GOLD).fillRoundedRect(-6, -20, 12, 6, 2);
  },
  battery: (g) => {
    g.fillStyle(STEEL.dark).fillRect(-12, -17, 7, 6).fillStyle(RED).fillRect(5, -17, 7, 6);
    g.fillStyle(0x2f3f78).fillRoundedRect(-19, -12, 38, 32, 4).fillStyle(0x4c66b8).fillRoundedRect(-19, -12, 38, 9, 4);
    g.fillStyle(0xffe27a);
    poly(g, [[3, -5], [-8, 8], [-1, 8], [-4, 18], [8, 5], [1, 5]]);
  },
  dome: (g) => {
    g.fillStyle(0x9fe6e0, 0.42).slice(0, 14, 22, Math.PI, 0).fillPath();
    g.lineStyle(2.4, 0xd8fffb, 0.95).beginPath().arc(0, 14, 22, Math.PI, 0).strokePath();
    g.lineStyle(3, 0xffffff, 0.7).beginPath().arc(0, 14, 15, Math.PI * 1.12, Math.PI * 1.4).strokePath();
    g.fillStyle(STEEL.dark).fillRoundedRect(-24, 13, 48, 7, 3).fillStyle(STEEL.light).fillRoundedRect(-22, 13, 44, 3, 1.5);
  },
  leg: (g) => {
    g.fillStyle(GOLD).fillRoundedRect(-10, -20, 20, 8, 3);
    g.lineStyle(7, STEEL.dark).lineBetween(0, -13, 0, 2).lineStyle(4.5, STEEL.light).lineBetween(0, 0, 0, 15);
    g.lineStyle(2.4, STEEL.mid);
    for (let y = -8; y < 6; y += 4) g.lineBetween(-6, y, 6, y + 3);
    g.fillStyle(STEEL.dark).fillEllipse(0, 17, 32, 7).fillStyle(STEEL.mid).fillEllipse(0, 15.5, 28, 5);
  },
  engine: (g) => {
    g.fillStyle(0x5fd0ff, 0.3).fillEllipse(0, 17, 30, 9);
    g.fillStyle(0x3b3558);
    poly(g, [[-9, 5], [9, 5], [16, 18], [-16, 18]]);
    g.fillStyle(0x9fe9ff).fillEllipse(0, 17, 22, 5);
    g.fillStyle(STEEL.dark).fillRoundedRect(-17, -18, 34, 25, 8).fillStyle(STEEL.mid).fillRoundedRect(-15, -18, 28, 23, 7);
    g.fillStyle(RED).fillRect(-16, -8, 31, 5);
    g.fillStyle(GOLD);
    for (const x of [-11, 0, 11]) g.fillCircle(x, 1, 1.7);
    g.lineStyle(2.4, GOLD).beginPath().arc(17, -6, 6, -Math.PI / 2, Math.PI / 2).strokePath();
  },
};

export function drawPart(g: G, id: PartId) {
  DRAW[id](g);
}

/** Where each piece goes on a saucer drawn around 0,0. The rest are stowed inside. */
export const FITTED: Partial<Record<PartId, { x: number; y: number; scale: number; turn?: number }>> = {
  fin: { x: -66, y: -24, scale: 0.85 },
  leg: { x: 34, y: 34, scale: 0.7 },
  engine: { x: 0, y: 33, scale: 0.75 },
  light: { x: 92, y: 0, scale: 0.55 },
  antenna: { x: 21, y: -47, scale: 0.6, turn: 0.42 },
};

/** The pieces that show from outside. Draw this before the saucer, so they join on behind its rim. */
export function drawFitted(g: G, has: (id: PartId) => boolean) {
  for (const id of Object.keys(FITTED) as PartId[]) {
    if (!has(id)) continue;
    const { x, y, scale, turn = 0 } = FITTED[id]!;
    for (const side of id === "leg" ? [-1, 1] : [1]) {
      g.save().translateCanvas(x * side, y).rotateCanvas(turn).scaleCanvas(scale, scale);
      drawPart(g, id);
      g.restore();
    }
  }
}
