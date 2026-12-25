import type Phaser from "phaser";

type G = Phaser.GameObjects.Graphics;

/** What an item is hidden in. */
export interface Box {
  /** For the gallery. */
  name: string;
  /** What the game calls it: "Some levels hide one in a …". */
  called: string;
  /** Around 0,0 and about 34 wide and 40 tall. A soft glow is drawn behind it for you. */
  draw(g: G): void;
}

/**
 * Every kind of item box. To add one, draw it here, then name it as the `box` of a zone's look in looks.ts.
 * They all show up in the gallery by themselves.
 */
export const BOXES = {
  capsule: {
    name: "Space capsule",
    called: "silver capsule",
    draw: (g) => {
      // Fins and an engine bell, then a steel body with a lit window
      g.fillStyle(0x7d8499).fillTriangle(-12, 6, -19, 19, -9, 15).fillTriangle(12, 6, 19, 19, 9, 15);
      g.fillStyle(0x5d6378).fillRoundedRect(-7, 14, 14, 6, 2);
      g.fillStyle(0xc9cfde).fillRoundedRect(-13, -21, 26, 37, { tl: 13, tr: 13, bl: 6, br: 6 });
      g.fillStyle(0xf2f5fb).fillRoundedRect(-10, -17, 6, 30, 3);
      g.fillStyle(0x9aa1b6).fillRoundedRect(7, -14, 5, 28, 2.5);
      g.fillStyle(0x4f8fe6).fillRect(-13, 7, 26, 4);
      g.fillStyle(0x7d8499).fillCircle(0, -5, 8).fillStyle(0x12305c).fillCircle(0, -5, 6.2).fillStyle(0x7ff0ff).fillCircle(0, -5, 3.6);
      g.fillStyle(0xffffff, 0.9).fillCircle(-1.6, -7, 1.3);
      g.fillStyle(0x9aa1b6).fillRect(-0.9, -26, 1.8, 6).fillStyle(0xff5a4d).fillCircle(0, -26.5, 2);
    },
  },
  crate: {
    name: "Desert crate",
    called: "wooden crate",
    draw: (g) => {
      g.fillStyle(0x8a5a30).fillRoundedRect(-17, -15, 34, 31, 3);
      for (const y of [-12.5, -3, 6.5]) g.fillStyle(0xc98d4e).fillRoundedRect(-14.5, y, 29, 7.5, 1.5);
      g.lineStyle(4, 0xa8703a).lineBetween(-13, 12, 13, -11);
      for (const [x, y] of [[-14, -12], [14, -12], [-14, 13], [14, 13]] as const) g.fillStyle(0x5b3a1e).fillCircle(x, y, 1.6);
      g.fillStyle(0xf0dcae).fillRect(-2, -15, 4, 31).fillEllipse(-5, -17, 9, 5).fillEllipse(5, -17, 9, 5);
    },
  },
  chest: {
    name: "Sunken chest",
    called: "sunken chest",
    draw: (g) => {
      g.fillStyle(0x6d4327).fillRoundedRect(-18, -2, 36, 18, 3);
      g.fillStyle(0x8d5a34).fillRoundedRect(-18, -16, 36, 16, { tl: 11, tr: 11, bl: 2, br: 2 });
      g.fillStyle(0xe8c25a).fillRect(-18, -2.5, 36, 4).fillRect(-12, -15, 4, 31).fillRect(8, -15, 4, 31);
      g.fillStyle(0xfff0a8).fillRoundedRect(-4, -5, 8, 10, 2).fillStyle(0x5a3a12).fillCircle(0, -1, 1.7).fillRect(-0.8, -1, 1.6, 4);
      g.fillStyle(0xff8fa8).fillCircle(-15, 15, 3).fillCircle(-11, 16.5, 2.4).fillStyle(0x6fe0c0).fillCircle(14, 15.5, 2.8);
    },
  },
  bundle: {
    name: "Leaf bundle",
    called: "leaf bundle",
    draw: (g) => {
      g.fillStyle(0x2f7a35).fillEllipse(0, 3, 36, 30).fillStyle(0x55a845).fillEllipse(-5, 2, 24, 27).fillStyle(0x78c95a).fillEllipse(-8, 0, 12, 20);
      g.lineStyle(1.6, 0x2a6a30).lineBetween(-9, -9, -8, 13).lineBetween(7, -8, 8, 13);
      g.lineStyle(3, 0xb98a52).lineBetween(-17, 5, 17, 3).lineBetween(1, -12, 0, 17);
      g.fillStyle(0x55a845).fillTriangle(0, -10, -13, -21, -3, -21).fillStyle(0x78c95a).fillTriangle(0, -10, 12, -22, 3, -21);
      g.fillStyle(0xff7fb0).fillCircle(-3, -12, 3).fillCircle(3, -12, 3).fillCircle(0, -15, 3).fillStyle(0xffe27a).fillCircle(0, -12.5, 2);
    },
  },
  cube: {
    name: "Arcade cube",
    called: "mystery cube",
    draw: (g) => {
      g.fillStyle(0x2a1458).fillRect(-17, -17, 34, 34).fillStyle(0xff4fc3).fillRect(-14, -14, 28, 28).fillStyle(0x6b2bd0).fillRect(-11, -11, 22, 22);
      // A question mark in big pixels
      for (const [x, y] of [[-1, -3], [0, -3], [1, -2], [1, -1], [0, 0], [0, 2]] as const) g.fillStyle(0x7dfcff).fillRect(x * 4 - 2, y * 4 - 0.5, 4, 4);
    },
  },
  gift: {
    name: "Gift box",
    called: "parcel",
    draw: (g) => {
      g.fillStyle(0xb9703a).fillRoundedRect(-14, -8, 28, 21, 3).fillStyle(0xe39a5c).fillRoundedRect(-16, -11, 32, 8, 2.5);
      g.fillStyle(0x9ff06a).fillRect(-3, -11, 6, 24);
      for (const side of [-1, 1]) g.fillStyle(0x9ff06a).fillEllipse(side * 6, -14.5, 11, 6.5).fillStyle(0x4c9a34).fillEllipse(side * 6, -14.5, 5, 2.6);
      g.fillStyle(0xd2ffb0).fillCircle(0, -13.5, 2.8);
    },
  },
} satisfies Record<string, Box>;
export type BoxId = keyof typeof BOXES;

/** A box as it floats in a level, with its glow. Around 0,0. */
export function drawBox(g: G, id: BoxId) {
  g.fillStyle(0xffe2b0, 0.13).fillCircle(0, 0, 32).fillStyle(0xffe2b0, 0.12).fillCircle(0, 0, 25);
  BOXES[id].draw(g);
}
