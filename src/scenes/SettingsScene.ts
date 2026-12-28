import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { drawBackdrop, useLook } from "../view/looks.ts";
import { drawCog } from "../view/icons.ts";
import { sound } from "../view/sound.ts";
import { resetProgress, setTracing, tracing } from "../view/storage.ts";
import { playMusic } from "../view/music.ts";
import { BAJA_SONGS, DEV_SWITCH, TESTING, devMode, setDevMode } from "../view/testing.ts";
import { COLORS, button, gooTitle, label, setupCamera, toggle } from "../view/theme.ts";

const { WIDTH, HEIGHT } = WORLD;

/** The sound, the landing trace, and starting all over. It opens from the menu, or over a level, which then waits underneath. */
export class SettingsScene extends Phaser.Scene {
  /** The scene waiting underneath, if any. */
  private over: string | null = null;

  constructor() {
    super("SettingsScene");
  }

  init({ over }: { over?: string }) {
    this.over = over ?? null;
  }

  create() {
    setupCamera(this);
    // A level underneath keeps the look of its zone
    if (!this.over) useLook();
    drawBackdrop(this, { plain: true });
    button(this, 58, 40, 92, 46, "Back", () => {
      if (!this.over) return this.scene.start("MenuScene", {});
      this.scene.resume(this.over);
      this.scene.stop();
    });
    const title = gooTitle(this, WIDTH / 2 + 38, 150, "Settings", 74);
    drawCog(this.add.graphics(), title.x - title.width / 2 - 38, 152, 32, 0x8fd64a, COLORS.SPACE);

    this.row(300, "Sound", "Music, chirps and everything else");
    toggle(this, 482, 300, () => !sound.muted, () => sound.toggle());

    this.row(430, "Landing trace", "Shows where the next pup will land");
    toggle(this, 482, 430, tracing, () => setTracing(!tracing()));

    this.row(560, "Reset game", "Deletes all of your progress");
    button(this, 470, 560, 130, 54, "Reset", () => this.askReset());

    if (!DEV_SWITCH) return;
    this.row(690, "Dev mode", "Opens every level, shows difficulty");
    toggle(this, 482, 690, devMode, () => setDevMode(!devMode()));
    // Not over a level, which has music of its own
    if (TESTING && !this.over) this.songs(820);
  }

  /** Songs for Baja Blastoff and the part to come before it. Tapping one only plays it. */
  private songs(y: number) {
    this.row(y, "Baja songs", "Calabaceado is the one in Zone 2 for now", 88);
    let row: Phaser.GameObjects.Container[] = [];
    const show = (now?: string) => {
      for (const b of row) b.destroy();
      row = BAJA_SONGS.map(([name, text], i) => button(this, 103 + i * 131.5, y + 72, 122, 50, text, () => {
        playMusic(name);
        show(name);
      }, name === now));
    };
    show();
  }

  private row(y: number, name: string, about: string, more = 0) {
    const g = this.add.graphics().fillStyle(0x17174a, 0.9).fillRoundedRect(30, y - 54, WIDTH - 60, 108 + more, 16);
    g.lineStyle(2, 0x6666aa, 0.6).strokeRoundedRect(30, y - 54, WIDTH - 60, 108 + more, 16);
    label(this, 58, y - 14, name, 30, "#ffe6cc").setOrigin(0, 0.5);
    label(this, 58, y + 20, about, 17, "#c6cffa", false).setOrigin(0, 0.5);
  }

  /** Deleting everything needs a second tap, on a button away from the first. */
  private askReset() {
    const [cx, top, w, h] = [WIDTH / 2, 380, 500, 330];
    const cover = this.add.zone(cx, HEIGHT / 2, WIDTH * 2, HEIGHT * 2).setInteractive();
    const g = this.add.graphics().fillStyle(0x05051a, 0.7).fillRect(-WIDTH, -HEIGHT, WIDTH * 3, HEIGHT * 3);
    g.fillStyle(0x17174a, 0.98).fillRoundedRect(cx - w / 2, top, w, h, 20).lineStyle(4, COLORS.SLIME).strokeRoundedRect(cx - w / 2, top, w, h, 20);
    const box = this.add.container(0, 0, [
      cover, g,
      label(this, cx, top + 52, "Start all over?", 42, "#a6ee6c"),
      label(this, cx, top + 145, "This deletes your stars, stardust, items, upgrades, outfits and ship parts, and locks the later zones again. It can't be undone.", 20, "#e6ecff", false).setWordWrapWidth(w - 60),
    ]).setDepth(80);
    box.add([
      button(this, cx - 118, top + h - 58, 210, 54, "Keep playing", () => box.destroy(), true),
      button(this, cx + 118, top + h - 58, 210, 54, "Delete it all", () => {
        resetProgress();
        if (this.over) this.scene.stop(this.over);
        this.scene.start("MenuScene", { splash: true, cleared: true });
      }),
    ]);
  }
}
