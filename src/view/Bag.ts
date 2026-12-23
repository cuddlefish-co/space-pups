import Phaser from "phaser";
import { ITEMS, type Item, type ItemId, PERKS } from "../core/shop.ts";
import { WORLD } from "../core/rules.ts";
import { dustLabel, itemCard } from "./ItemCard.ts";
import { sound } from "./sound.ts";
import { buy, discovered, dust, owned, perkOn, setPerk, totalStars, unlocked } from "./storage.ts";
import { BOXES } from "./boxes.ts";
import { look } from "./looks.ts";
import { goop } from "./goo.ts";
import { onScreen } from "./screen.ts";
import { COLORS, button, label, starShape } from "./theme.ts";

/** The kit, opened over a level: single-use items on one tab, and lasting upgrades with their switches on the other. */
export class Bag {
  private scene: Phaser.Scene;
  private panel: Phaser.GameObjects.Container | null = null;
  private wearing: () => string | undefined;
  private onUse: (item: Item) => void;
  private onToggle: (open: boolean) => void;
  private tab: "single" | "lasting" | null = null;
  /** Whether the trace is on, and whether it can be used on this level. */
  private trace: () => { on: boolean; free: boolean };
  private setTrace: () => void;

  constructor(scene: Phaser.Scene, wearing: () => string | undefined, onUse: (item: Item) => void, onToggle: (open: boolean) => void, trace: () => { on: boolean; free: boolean }, setTrace: () => void) {
    this.scene = scene;
    this.wearing = wearing;
    this.onUse = onUse;
    this.onToggle = onToggle;
    this.trace = trace;
    this.setTrace = setTrace;
  }

  get open(): boolean {
    return this.panel !== null;
  }

  /** Opens on the tab that was last used, or on an item to point out. */
  show(found?: ItemId) {
    if (found) this.tab = "single";
    this.tab ??= ITEMS.some(({ id }) => discovered(id)) ? "single" : "lasting";
    onScreen(this.scene, () => this.build(found));
    this.onToggle(true);
  }

  private build(found?: ItemId) {
    this.panel?.destroy();
    const { scene } = this;
    const [cx, cy] = [WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - 40];
    const known = ITEMS.filter(({ id }) => discovered(id));
    const single = this.tab === "single";
    // As tall as what is in it
    const half = (!single ? 206 + PERKS.length * 78 : known.length ? 216 + known.length * 70 : 330) / 2;
    // Covers everything, so taps outside the cards close the kit and reach nothing else.
    const cover = scene.add.zone(0, 0, WORLD.WIDTH * 2, WORLD.HEIGHT * 2).setInteractive();
    cover.on("pointerup", () => this.hide());
    const g = scene.add.graphics();
    g.fillStyle(0x05051a, 0.55).fillRect(-WORLD.WIDTH, -WORLD.HEIGHT, WORLD.WIDTH * 2, WORLD.HEIGHT * 2);
    goop(g, { x: -270, y: half - 3, length: 540, color: COLORS.SLIME, longest: 40, seed: 12, gap: 34 });
    g.fillStyle(0x17174a, 0.97).fillRoundedRect(-288, -half, 576, half * 2, 20);
    g.lineStyle(4, COLORS.SLIME).strokeRoundedRect(-288, -half, 576, half * 2, 20);
    const tab = (x: number, name: string, to: "single" | "lasting") => button(scene, x, 100 - half, 262, 46, name, () => {
      this.tab = to;
      this.show();
    }, this.tab === to);
    this.panel = scene.add.container(cx, cy, [
      cover, g,
      label(scene, -268, 36 - half, "Your kit", 32, "#a6ee6c").setOrigin(0, 0.5),
      button(scene, 222, 36 - half, 96, 44, "Close", () => this.hide()),
      tab(-138, "Single-use", "single"),
      tab(138, "Permanent", "lasting"),
    ]).setDepth(60);
    if (single) this.items(known, -half, found);
    else this.perks(-half);
  }

  private items(known: Item[], top: number, found?: ItemId) {
    const { scene } = this;
    this.panel!.add(dustLabel(scene, 60, top + 36, `${dust()}`, 24));
    this.panel!.add(known.length
      ? label(scene, 0, top + 152, "Each item works once. Time stands still while you choose.", 16, "#c6cffa")
      : label(scene, 0, top + 222, `No items yet. Some levels hide one in a ${BOXES[look().box].called}:\nfly a pup through it to catch it.`, 19, "#c6cffa", false));
    known.forEach((it, i) => {
      const n = owned(it.id);
      const worn = it.boost !== undefined && this.wearing() === it.boost;
      const tag = worn ? { tag: "Wearing", bright: true } : n ? { tag: `x${n}`, bright: it.id === found } : { tag: `Buy ${it.price}`, price: true, dim: dust() < it.price };
      this.panel!.add(itemCard(scene, 0, top + 202 + i * 70, it, tag, () => {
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
  }

  private perks(top: number) {
    const { scene } = this;
    const trace = this.trace();
    this.panel!.add(this.stars(60, top + 36, totalStars(), 24));
    PERKS.forEach((p, i) => {
      const y = top + 176 + i * 78;
      const own = unlocked(p.id);
      const open = p.id === "trace" ? trace.free : own;
      const on = p.id === "trace" ? trace.on : perkOn(p.id);
      const g = scene.add.graphics();
      g.fillStyle(0x23235c, open ? 0.85 : 0.4).fillRoundedRect(-274, y - 34, 548, 68, 12);
      g.lineStyle(2, 0x6666aa, 0.55).strokeRoundedRect(-274, y - 34, 548, 68, 12);
      const about = p.id !== "trace" ? p.about : own ? "Shows where the next pup will land" : open ? "Free in Act 1, and in every act with" : "Shows where the next pup will land";
      this.panel!.add([
        g,
        label(scene, -256, y - 13, p.name, 21, open ? "#ffffff" : "#a3a3d0").setOrigin(0, 0.5),
        label(scene, -256, y + 15, about, 16, "#c6cffa").setOrigin(0, 0.5),
        open ? button(scene, 218, y - 2, 84, 44, on ? "On" : "Off", () => {
          if (p.id === "trace") this.setTrace();
          else setPerk(p.id, !on);
          this.show();
        }, on) : this.stars(208, y, p.stars),
      ]);
      if (open && !own) this.panel!.add(this.stars(30, y + 15, p.stars, 17));
    });
    this.panel!.add(label(scene, 0, top + 176 + PERKS.length * 78 - 22, "Helmet changes start with the next level.", 16, "#c6cffa"));
  }

  /** A star and a number. */
  private stars(x: number, y: number, n: number, size = 22) {
    const star = this.scene.add.graphics().fillStyle(COLORS.STAR);
    starShape(star, 0, -1, size * 0.5);
    return this.scene.add.container(x, y, [star, label(this.scene, size * 0.8, 0, `${n}`, size, "#ffd700").setOrigin(0, 0.5)]);
  }

  hide() {
    this.panel?.destroy();
    this.panel = null;
    this.onToggle(false);
  }
}
