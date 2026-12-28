import type Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { GROUNDED, JUNGLE_SHOTS, type JungleBeat, OPENING_AT, SEEN_AT, SINKING, jungleAt, jungleStart } from "../view/jungleShots.ts";
import { OPENINGS, SINK_WORLD, worlds } from "../view/library.ts";
import { useLook } from "../view/looks.ts";
import { closeUp } from "../view/quick.ts";
import { sound } from "../view/sound.ts";
import { load, save } from "../view/storage.ts";
import { button, setupCamera } from "../view/theme.ts";
import { Cutscene } from "./Cutscene.ts";

const { WIDTH } = WORLD;

/** How the crew came to be on foot in Goo Jungle. Told without words, and nobody in it is ever upset. */
export class JungleScene extends Cutscene {
  private art!: Phaser.GameObjects.Graphics;
  /** Sounds and other things that happen once, in order. */
  private cues: Array<{ at: number; go(): void }> = [];

  constructor() {
    super("JungleScene");
  }

  init() {
    this.begin();
    this.cues = this.script();
  }

  create() {
    const { seen } = OPENINGS[SINK_WORLD]!;
    this.first = !load(seen, false);
    save(seen, true);
    setupCamera(this);
    useLook(worlds().find(({ id }) => id === SINK_WORLD)!.look);
    this.art = this.add.graphics().setDepth(2);
    this.events.once("shutdown", () => closeUp(1));
    this.stage();
  }

  protected draw(time: number) {
    const { id, t } = jungleAt(time / 1000);
    closeUp(id === "cockpit" ? 3 : 2);
    JUNGLE_SHOTS[id](this.art.clear(), t);
    while (this.cues.length && this.cues[0]!.at <= time / 1000) this.cues.shift()!.go();
  }

  private script() {
    const cues: Array<{ at: number; go(): void }> = [];
    const on = (id: JungleBeat, after: number, go: () => void) => cues.push({ at: jungleStart(id) + after, go });
    on("entry", 0, () => sound.hum(210, 150, 4.2));
    on("entry", 0.6, () => sound.roar(5));
    // Loud outside, and not a sound from any of them
    on("cockpit", 0, () => sound.deep(3.5, 420, 620));
    on("cockpit", 1.85, () => sound.tink());
    on("blaze", 0, () => sound.roar(2.4));
    on("cruise", 0, () => sound.deep(2.6, 900, 160));
    on("cruise", 0.4, () => sound.hum(150, 165, OPENING_AT));
    on("cruise", OPENING_AT - 0.4, () => sound.chirp("gurgle", 12, { pitch: 0.9, volume: 0.3 }));
    on("cruise", OPENING_AT + 0.6, () => sound.hum(165, 110, 3));
    on("clearing", 0, () => {
      sound.hum(110, 62, GROUNDED.down);
      sound.crickets(14);
    });
    on("clearing", GROUNDED.legs, () => sound.creak(1.2));
    on("clearing", GROUNDED.down, () => sound.land());
    on("clearing", GROUNDED.door, () => sound.door());
    on("clearing", GROUNDED.ramp + 0.65, () => sound.land());
    for (let i = 0; i < 5; i++) on("clearing", GROUNDED.out + i * GROUNDED.apart, () => sound.chirp("gurgle", i * 5 + 2, { pitch: i === 2 ? 1.2 : 0.9, volume: 0.22 }));
    on("clearing", GROUNDED.shut + 0.6, () => sound.door());
    // Only insects while it goes under. Whoever listens closely hears it
    on("look", 0, () => sound.crickets(jungleStart("pov") - jungleStart("look") + SINKING.gone - 0.6));
    on("look", SEEN_AT + 0.4, () => sound.chirp("gurgle", 9, { pitch: 1, volume: 0.25 }));
    on("toucan", 2.6, () => sound.croak());
    on("pov", 3.7, () => sound.croak(0.6));
    for (const after of [0, 0.37, 0.74, 2.95, 3.3]) on("pov", SINKING.fly + after, () => sound.flap(after < 1 ? 1 - after * 0.6 : 0.2));
    on("pov", 1.2, () => sound.bloop(0.7));
    on("pov", SINKING.rim + 1, () => sound.bloop(0.6));
    on("pov", SINKING.gone, () => sound.bloop());
    on("pov", SINKING.bubble + 0.65, () => sound.bloop(1.5));
    on("pov", SINKING.end + 0.6, () => sound.chirp("gurgle", 7, { pitch: 0.75, volume: 0.35 }));
    on("pov", SINKING.end + 2.2, () => this.setOff());
    return cues.sort((a, b) => a.at - b.at);
  }

  private setOff() {
    this.endControls();
    const go = button(this, WIDTH / 2, 210, 210, 58, this.first ? "Let's go!" : "Done", () => this.leave(), true).setDepth(36);
    this.tweens.add({ targets: go, scale: { from: 0.7, to: 1 }, duration: 260, ease: "Back.out" });
  }
}
