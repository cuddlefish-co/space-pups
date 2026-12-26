import Phaser from "phaser";
import type { PupKind } from "../core/types.ts";
import type { PupType } from "../core/pupTypes.ts";
import type { OutfitId } from "../core/shop.ts";
import { PUP, WORLD } from "../core/rules.ts";
import { PUP_SIZE, PupView, STAND, standOf } from "./PupView.ts";
import { COLORS, label } from "./theme.ts";

export type TypeShown = { type: PupType; kind: PupKind };
const HEIGHT = 54;
const GAP = 8;
/** Under the buttons at the top. */
const Y = 146;

/** A pup standing still as a picture, its middle at x, y. */
export function portrait(scene: Phaser.Scene, kind: PupKind, x: number, y: number, size: number, depth: number, collared: boolean, wearing: OutfitId = "none"): PupView {
  const pup = new PupView(scene, kind, size, collared, wearing);
  // Large ones need more room for their legs, and tall ones start higher up
  y -= ((standOf(kind) - STAND) * size) / 2;
  pup.stand({ type: "platform", x, y: y + Math.max(PUP.RADIUS + PUP.LIFT, standOf(kind) * size) + 10, width: 200, height: 20 });
  pup.moveTo(x, y);
  pup.setDepth(depth);
  return pup;
}

/** The types of pup in a level, how many of each can still go, and which is next. Tapping one puts it next. */
export class Roster {
  private chips: Array<{ id: string; back: Phaser.GameObjects.Graphics; count: Phaser.GameObjects.Text; name: Phaser.GameObjects.Text; pup: PupView; shown: string }> = [];
  private width: number;

  constructor(scene: Phaser.Scene, types: TypeShown[], fresh: Set<string>, collared: (kind: PupKind) => boolean, onPick: (id: string) => void) {
    this.width = Math.min(150, (WORLD.WIDTH - 24 - GAP * (types.length - 1)) / types.length);
    const { width } = this;
    types.forEach(({ type, kind }, i) => {
      const x = WORLD.WIDTH / 2 + (i - (types.length - 1) / 2) * (width + GAP);
      const back = scene.add.graphics({ x, y: Y }).setDepth(30);
      const pup = portrait(scene, kind, x - width / 2 + 25, Y - 4, PUP_SIZE, 31, collared(kind));
      const name = label(scene, x - width / 2 + 47, Y - 12, type.name, 15, "#ffffff", false).setOrigin(0, 0.5).setDepth(31);
      const count = label(scene, x - width / 2 + 47, Y + 10, "", 24).setOrigin(0, 0.5).setDepth(31);
      if (fresh.has(type.id)) {
        const tag = scene.add.graphics().setDepth(31);
        tag.fillStyle(COLORS.GOAL).fillRoundedRect(x + width / 2 - 40, Y - HEIGHT / 2 - 9, 44, 18, 9);
        label(scene, x + width / 2 - 18, Y - HEIGHT / 2, "NEW", 12, "#24140c", false).setDepth(31);
      }
      const zone = scene.add.zone(x, Y, width, HEIGHT).setInteractive({ useHandCursor: true });
      // A pull that happens to end here is not a tap.
      let pressed = false;
      zone.on("pointerdown", () => (pressed = true));
      zone.on("pointerout", () => (pressed = false));
      zone.on("pointerup", () => {
        if (pressed) onPick(type.id);
        pressed = false;
      });
      this.chips.push({ id: type.id, back, count, name, pup, shown: "" });
    });
  }

  /** How many are left of each type, and the type that goes next. */
  update(left: Map<string, number>, next: string | null) {
    const { width } = this;
    for (const chip of this.chips) {
      const n = left.get(chip.id) ?? 0;
      const on = chip.id === next;
      const shown = `${n}:${on}`;
      if (shown === chip.shown) continue;
      chip.shown = shown;
      chip.back.clear().fillStyle(on ? COLORS.ACCENT : 0x23235c, n ? 0.95 : 0.4).fillRoundedRect(-width / 2, -HEIGHT / 2, width, HEIGHT, 12);
      chip.back.lineStyle(on ? 3 : 2, on ? COLORS.CREAM : 0x6666aa, n ? 1 : 0.4).strokeRoundedRect(-width / 2, -HEIGHT / 2, width, HEIGHT, 12);
      chip.count.setText(on ? `x${n} next` : `x${n}`).setColor(on ? "#24140c" : "#ffb27a").setAlpha(n ? 1 : 0.5);
      chip.name.setColor(on ? "#24140c" : "#ffffff").setAlpha(n ? 1 : 0.5);
      chip.pup.setLinked(n > 0);
    }
  }
}
