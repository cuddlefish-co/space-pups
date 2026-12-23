import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import type { Item } from "../core/shop.ts";
import { goop } from "./goo.ts";
import { ICONS } from "./icons.ts";
import { COLORS, button, label } from "./theme.ts";

const [WIDTH, HEIGHT] = [460, 400];

/** Shows an item the player has just come by, over a level that waits. It stays until it is closed, or tapped to see the item in the kit. */
export function showFound(scene: Phaser.Scene, { id, name, about }: Item, title: string, onClose: (toKit: boolean) => void) {
  const [cx, cy] = [WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - 60];
  // A finger that was already down, steering a pup, doesn't count when it lifts
  let ready = false;
  const press = () => (ready = true);
  scene.input.on("pointerdown", press);
  const close = (toKit: boolean) => {
    if (!ready) return;
    scene.input.off("pointerdown", press);
    box.destroy();
    onClose(toKit);
  };
  const cover = scene.add.zone(0, 0, WORLD.WIDTH * 2, WORLD.HEIGHT * 2).setInteractive();
  const card = scene.add.zone(0, 0, WIDTH, HEIGHT).setInteractive({ useHandCursor: true });
  card.on("pointerup", () => close(true));
  const g = scene.add.graphics();
  g.fillStyle(0x05051a, 0.6).fillRect(-WORLD.WIDTH, -WORLD.HEIGHT, WORLD.WIDTH * 2, WORLD.HEIGHT * 2);
  goop(g, { x: 12 - WIDTH / 2, y: HEIGHT / 2 - 3, length: WIDTH - 24, color: COLORS.SLIME, longest: 36, seed: 17, gap: 34 });
  g.fillStyle(0x17174a, 0.98).fillRoundedRect(-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT, 20);
  g.lineStyle(4, COLORS.SLIME).strokeRoundedRect(-WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT, 20);
  g.fillStyle(0xffb27a, 0.1).fillCircle(0, -66, 66).fillStyle(0xffb27a, 0.12).fillCircle(0, -66, 50);
  const icon = scene.add.graphics({ x: 0, y: -66 });
  ICONS[id](icon);
  const box = scene.add.container(cx, cy, [
    cover, g, card,
    label(scene, 0, -160, title, 40, "#a6ee6c"),
    icon,
    label(scene, 0, 30, name, 32, "#ffb27a"),
    label(scene, 0, 66, about, 19, "#e6ecff", false).setWordWrapWidth(WIDTH - 50),
    label(scene, 0, 102, "Tap to see it in your kit", 17, "#c6cffa", false),
    button(scene, 0, 150, 160, 50, "Close", () => close(false), true),
  ]).setDepth(62);
  scene.tweens.add({ targets: icon, scale: { from: 0.6, to: 2.5 }, duration: 380, ease: "Back.out" });
}
