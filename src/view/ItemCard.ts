import Phaser from "phaser";
import type { Item } from "../core/shop.ts";
import { ICONS, drawSpeck } from "./icons.ts";
import { COLORS, label } from "./theme.ts";

export const CARD = { width: 548, height: 64 };

export interface CardLook {
  /** On the right: a count, a price or a short word. */
  tag: string;
  /** Show a speck next to the tag, because it is a price. */
  price?: boolean;
  dim?: boolean;
  bright?: boolean;
}

/** One item with its picture, for the bag and the shop. */
export function itemCard(scene: Phaser.Scene, x: number, y: number, { id, name, about }: Item, look: CardLook, onTap: () => void) {
  const { width: w, height: h } = CARD;
  const bg = scene.add.graphics();
  const paint = (hover: boolean) => {
    bg.clear().fillStyle(look.bright ? 0x3a3a86 : 0x23235c, hover ? 1 : 0.85).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    bg.lineStyle(2, look.bright ? COLORS.STAR : 0x6666aa, hover ? 1 : 0.55).strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
  };
  paint(false);
  const icon = scene.add.graphics({ x: -w / 2 + 38, y: 0 }).setScale(1.1);
  ICONS[id](icon);
  const title = label(scene, -w / 2 + 76, -13, name, 21).setOrigin(0, 0.5);
  const text = label(scene, -w / 2 + 76, 15, about, 16, "#c6cffa").setOrigin(0, 0.5);
  const tag = label(scene, w / 2 - 16, 0, look.tag, 21, look.price ? "#ffe9a8" : "#a6ee6c").setOrigin(1, 0.5);
  const parts: Phaser.GameObjects.GameObject[] = [bg, icon, title, text, tag];
  if (look.price) {
    const speck = scene.add.graphics();
    drawSpeck(speck, w / 2 - 26 - tag.width, 0, 8);
    parts.push(speck);
  }
  if (look.dim) for (const p of [icon, title, text]) p.setAlpha(0.45);
  const zone = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  zone.on("pointerover", () => paint(true));
  zone.on("pointerout", () => paint(false));
  zone.on("pointerup", onTap);
  return scene.add.container(x, y, [...parts, zone]);
}

/** Total stardust with a speck in front. */
export function dustLabel(scene: Phaser.Scene, x: number, y: number, text: string, size = 22) {
  const speck = scene.add.graphics();
  drawSpeck(speck, 0, 0, size * 0.5);
  const words = label(scene, size * 0.95, 0, text, size, "#ffe9a8").setOrigin(0, 0.5);
  return scene.add.container(x, y, [speck, words]).setData("text", words);
}
