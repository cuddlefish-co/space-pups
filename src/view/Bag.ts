import Phaser from "phaser";
import { ITEMS, type Item } from "../core/shop.ts";
import { WORLD } from "../core/rules.ts";
import { dustLabel, itemCard } from "./ItemCard.ts";
import { sound } from "./sound.ts";
import { buy, dust, owned } from "./storage.ts";
import { goop } from "./goo.ts";
import { COLORS, button, label } from "./theme.ts";

/** The items the player can use, opened over a level. */
export class Bag {
  private scene: Phaser.Scene;
  private panel: Phaser.GameObjects.Container | null = null;
  private wearing: () => string | undefined;
  private onUse: (item: Item) => void;
  private onToggle: (open: boolean) => void;

  constructor(scene: Phaser.Scene, wearing: () => string | undefined, onUse: (item: Item) => void, onToggle: (open: boolean) => void) {
    this.scene = scene;
    this.wearing = wearing;
    this.onUse = onUse;
    this.onToggle = onToggle;
  }

  get open(): boolean {
    return this.panel !== null;
  }

  show() {
    this.panel?.destroy();
    const { scene } = this;
    const [cx, cy] = [WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - 40];
    // Covers everything, so taps outside the cards close the bag and reach nothing else.
    const cover = scene.add.zone(0, 0, WORLD.WIDTH * 2, WORLD.HEIGHT * 2).setInteractive();
    cover.on("pointerup", () => this.hide());
    const g = scene.add.graphics();
    g.fillStyle(0x05051a, 0.55).fillRect(-WORLD.WIDTH, -WORLD.HEIGHT, WORLD.WIDTH * 2, WORLD.HEIGHT * 2);
    goop(g, { x: -270, y: 361, length: 540, color: COLORS.SLIME, longest: 40, seed: 12, gap: 34 });
    g.fillStyle(0x17174a, 0.97).fillRoundedRect(-288, -364, 576, 728, 20);
    g.lineStyle(4, COLORS.SLIME).strokeRoundedRect(-288, -364, 576, 728, 20);
    this.panel = scene.add.container(cx, cy, [
      cover, g,
      label(scene, -268, -328, "Your bag", 32, "#a6ee6c").setOrigin(0, 0.5),
      dustLabel(scene, 60, -328, `${dust()}`, 24),
      button(scene, 222, -328, 96, 44, "Close", () => this.hide()),
      label(scene, 0, -287, "Each one works once. Time stands still while you choose.", 16, "#c6cffa"),
    ]).setDepth(60);
    ITEMS.forEach((it, i) => {
      const n = owned(it.id);
      const worn = it.boost !== undefined && this.wearing() === it.boost;
      const look = worn ? { tag: "Wearing", bright: true } : n ? { tag: `x${n}` } : { tag: `Buy ${it.price}`, price: true, dim: dust() < it.price };
      this.panel!.add(itemCard(scene, 0, -236 + i * 70, it, look, () => {
        if (n || worn) {
          this.hide();
          this.onUse(it);
        } else if (buy(it.id)) {
          sound.buy();
          this.show();
        } else {
          sound.squelch();
        }
      }));
    });
    this.onToggle(true);
  }

  hide() {
    this.panel?.destroy();
    this.panel = null;
    this.onToggle(false);
  }
}
