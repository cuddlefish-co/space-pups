import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { HINT_PRICE } from "../core/shop.ts";
import { goop } from "./goo.ts";
import { dustLabel } from "./ItemCard.ts";
import { COLORS, button, label } from "./theme.ts";

const [WIDTH, HEIGHT] = [460, 270];

/** Asks whether to spend stardust on a hint, over a level that waits. */
export function offerHint(scene: Phaser.Scene, dust: number, onClose: (buy: boolean) => void) {
  const enough = dust >= HINT_PRICE;
  const close = (buy: boolean) => {
    box.destroy();
    onClose(buy);
  };
  const cover = scene.add.zone(0, 0, WORLD.WIDTH * 2, WORLD.HEIGHT * 2).setInteractive();
  const g = scene.add.graphics();
  g.fillStyle(0x05051a, 0.6).fillRect(-WORLD.WIDTH, -WORLD.HEIGHT, WORLD.WIDTH * 2, WORLD.HEIGHT * 2);
  goop(g, { x: 12 - WIDTH / 2, y: HEIGHT / 2 - 3, length: WIDTH - 24, color: COLORS.SLIME, longest: 36, seed: 9, gap: 34 });
  g.fillStyle(0x17174a, 0.98).fillRoundedRect(-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT, 20);
  g.lineStyle(4, COLORS.SLIME).strokeRoundedRect(-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT, 20);
  const purse = dustLabel(scene, 0, -28, `You have ${dust}`, 24);
  purse.x = -(purse.getData("text") as Phaser.GameObjects.Text).width / 2;
  const box = scene.add.container(WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - 60, [
    cover, g,
    label(scene, 0, -86, "Need a hint?", 40, "#a6ee6c"),
    purse,
    label(scene, 0, 14, enough ? `It costs ${HINT_PRICE} stardust, and is yours to keep.` : `A hint costs ${HINT_PRICE} stardust. Win levels to get more.`, 18, "#e6ecff", false),
    ...(enough
      ? [button(scene, -105, 82, 190, 54, "No thanks", () => close(false)), button(scene, 105, 82, 190, 54, "Buy hint", () => close(true), true)]
      : [button(scene, 0, 82, 160, 54, "Close", () => close(false), true)]),
  ]).setDepth(62);
}
