import Phaser from "phaser";
import type { Explained } from "../core/explain.ts";
import { WORLD } from "../core/rules.ts";
import { onScreen, toScreen, viewOf } from "./screen.ts";
import { COLORS, label } from "./theme.ts";

const WIDTH = 300;
const EDGE = 14;
/** Keeps clear of the buttons at the top. */
const TOP = 122;
const SHOWN_FOR = 7000;

/** A small card next to something in the level that says what it is, with a line round the thing itself. */
export class InfoCard {
  private box: Phaser.GameObjects.Container;
  private ring: Phaser.GameObjects.Graphics;
  private scene: Phaser.Scene;
  private about: Explained;
  private height: number;
  private until: number;

  constructor(scene: Phaser.Scene, about: Explained) {
    this.scene = scene;
    this.about = about;
    this.until = scene.time.now + SHOWN_FOR;
    this.ring = scene.add.graphics().setDepth(35);
    this.height = 0;
    this.box = onScreen(scene, () => this.write(scene, about));
    this.update(scene.time.now);
  }

  private write(scene: Phaser.Scene, about: Explained) {
    const name = label(scene, 16 - WIDTH / 2, 12, about.name, 24, "#a6ee6c").setOrigin(0);
    const text = label(scene, 16 - WIDTH / 2, 14 + name.height, about.about, 17, "#e6ecff", false).setOrigin(0).setAlign("left").setWordWrapWidth(WIDTH - 32);
    this.height = text.y + text.height + 12;
    const back = scene.add.graphics();
    back.fillStyle(0x17174a, 0.96).fillRoundedRect(-WIDTH / 2, 0, WIDTH, this.height, 14);
    back.lineStyle(2.5, COLORS.SLIME).strokeRoundedRect(-WIDTH / 2, 0, WIDTH, this.height, 14);
    return scene.add.container(0, 0, [back, name, text]).setDepth(36);
  }

  /** Stay next to the thing as it moves. False once it has been up long enough. */
  update(now: number): boolean {
    const { at, size } = this.about;
    const half = (!size ? 14 : "r" in size ? size.r : size.h / 2) * viewOf(this.scene).zoom;
    const { x: midX, y: midY } = toScreen(this.scene, at);
    const above = midY - half - 18 - this.height;
    const below = midY + half + 18;
    // Next to something tall there may be no room on either side of it, so it goes over the middle.
    const y = above > TOP ? above : below + this.height < WORLD.HEIGHT - EDGE ? below : midY - this.height / 2;
    this.box.setPosition(Phaser.Math.Clamp(midX, WIDTH / 2 + EDGE, WORLD.WIDTH - WIDTH / 2 - EDGE), Phaser.Math.Clamp(y, TOP, WORLD.HEIGHT - EDGE - this.height));
    this.ring.clear().lineStyle(3, 0xffffff, 0.7 + Math.sin(now / 200) * 0.25);
    if (size && "r" in size) this.ring.strokeCircle(at.x, at.y, size.r + 6);
    else if (size) this.ring.strokeRoundedRect(at.x - size.w / 2 - 6, at.y - size.h / 2 - 6, size.w + 12, size.h + 12, 8);
    return now < this.until;
  }

  destroy() {
    this.box.destroy();
    this.ring.destroy();
  }
}
