import Phaser from "phaser";
import { WORLD, isThing } from "../core/rules.ts";
import type { PupKind } from "../core/types.ts";
import { goop } from "./goo.ts";
import { PUP_SIZE, type PupView } from "./PupView.ts";
import { type TypeShown, portrait } from "./Roster.ts";
import { COLORS, button, label } from "./theme.ts";

const WIDTH = 500;

/** Introduces types of pup the player hasn't met, over a level that waits until it is closed. */
export function meetPups(scene: Phaser.Scene, types: TypeShown[], collared: (kind: PupKind) => boolean, choice: boolean, onClose: () => void) {
  const alone = types.length === 1;
  const row = alone ? 190 : 88;
  const height = 96 + row * types.length + (choice ? 60 : 10) + 84;
  const [cx, top] = [WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - 60 - height / 2];
  const cover = scene.add.zone(cx, WORLD.HEIGHT / 2, WORLD.WIDTH * 2, WORLD.HEIGHT * 2).setInteractive();
  const g = scene.add.graphics();
  g.fillStyle(0x05051a, 0.6).fillRect(-WORLD.WIDTH, -WORLD.HEIGHT, WORLD.WIDTH * 3, WORLD.HEIGHT * 3);
  goop(g, { x: cx - WIDTH / 2 + 12, y: top + height - 3, length: WIDTH - 24, color: COLORS.SLIME, longest: 36, seed: 21, gap: 34 });
  g.fillStyle(0x17174a, 0.98).fillRoundedRect(cx - WIDTH / 2, top, WIDTH, height, 20);
  g.lineStyle(4, COLORS.SLIME).strokeRoundedRect(cx - WIDTH / 2, top, WIDTH, height, 20);
  const box = scene.add.container(0, 0, [cover, g, label(scene, cx, top + 48, types.some(({ kind }) => isThing(kind)) ? "New!" : alone ? "New pup!" : "New pups!", 42, "#a6ee6c")]).setDepth(62);
  const pups: PupView[] = types.map(({ type, kind }, i) => {
    const y = top + 92 + row * i;
    if (alone) {
      box.add([label(scene, cx, y + 128, type.name, 32, "#ffb27a"), label(scene, cx, y + 160, type.about, 19, "#e6ecff", false).setWordWrapWidth(WIDTH - 50)]);
      // Noodles are so tall that they would stand on their name
      const [down, size] = kind.special === "noodle" ? [34, 3.1] : [42, 3.8];
      return portrait(scene, kind, cx, y + down, PUP_SIZE * size, 63, collared(kind));
    }
    const left = cx - WIDTH / 2;
    g.fillStyle(0x23235c, 0.8).fillRoundedRect(left + 18, y, WIDTH - 36, row - 10, 12);
    box.add([
      label(scene, left + 116, y + 23, type.name, 26, "#ffb27a").setOrigin(0, 0.5),
      label(scene, left + 116, y + 53, type.about, 16, "#e6ecff", false).setOrigin(0, 0.5),
    ]);
    return portrait(scene, kind, left + 66, y + 32, PUP_SIZE * 2, 63, collared(kind));
  });
  // They say hello one after another.
  const hello = pups.map((pup, i) => scene.time.delayedCall(350 + i * 350, () => {
    pup.feel("wave");
    pup.chirp({ volume: 0.5 });
  }));
  if (choice) box.add(label(scene, cx, top + height - 112, "Tap a pup at the top, or one waiting in line,\nto choose who goes next.", 17, "#c6cffa", false));
  box.add(button(scene, cx, top + height - 48, 180, 54, "Got it", () => {
    for (const h of hello) h.remove();
    for (const p of pups) p.destroy();
    box.destroy();
    onClose();
  }, true));
}
