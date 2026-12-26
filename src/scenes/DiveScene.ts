import Phaser from "phaser";
import { type BeatId, PLAIN, ZONES, beatAt, chartY, startOf } from "../core/dive.ts";
import { WORLD } from "../core/rules.ts";
import { EDGE_AT, LAND, SHOTS } from "../view/diveShots.ts";
import { DIVE_WORLD, OPENINGS, worlds } from "../view/library.ts";
import { useLook } from "../view/looks.ts";
import { sound } from "../view/sound.ts";
import { load, save } from "../view/storage.ts";
import { button, label, setupCamera } from "../view/theme.ts";
import { BANGS, DROP } from "../view/trench.ts";
import { Cutscene } from "./Cutscene.ts";

const { WIDTH, HEIGHT } = WORLD;
/** The picture is a little larger than the screen, so that its edges don't show when it shakes. */
const ROOM = 1.02;
/** How the saucer ended up at the bottom of the sea, and floated away without its crew. Told without words, and with only the sounds of the sea. */
export class DiveScene extends Cutscene {
  private art!: Phaser.GameObjects.Graphics;
  /** How hard everything shakes, from 0 to 1. */
  private shaking = { hard: 0 };
  /** Sounds and other things that happen once, in order. */
  private cues: Array<{ at: number; go(): void }> = [];

  constructor() {
    super("DiveScene");
  }

  init() {
    this.begin();
    this.cues = this.script();
    this.shaking = { hard: 0 };
  }

  create() {
    const { seen } = OPENINGS[DIVE_WORLD]!;
    this.first = !load(seen, false);
    save(seen, true);
    setupCamera(this);
    useLook(worlds().find(({ id }) => id === DIVE_WORLD)!.look);
    this.art = this.add.graphics().setDepth(2);
    this.stage();
  }

  protected draw(time: number) {
    const { id, t, u } = beatAt(time / 1000);
    const size = id === "chart" ? 1 : ROOM, { hard } = this.shaking;
    this.art.setScale(size).setPosition((WIDTH / 2) * (1 - size) + Math.sin(time / 17) * 5 * hard, (HEIGHT / 2) * (1 - size) + Math.cos(time / 13) * 9 * hard);
    SHOTS[id](this.art.clear(), t, u);
    while (this.cues.length && this.cues[0]!.at <= time / 1000) this.cues.shift()!.go();
  }

  private jolt(length: number) {
    this.shaking.hard = 1;
    this.tweens.add({ targets: this.shaking, hard: 0, duration: length });
  }

  /** Everything that is heard, and the end. */
  private script() {
    const cues: Array<{ at: number; go(): void }> = [];
    const on = (id: BeatId, after: number, go: () => void) => cues.push({ at: startOf(id) + after, go });
    on("slice", 0, () => sound.hum(520, 170, 1.2));
    on("slice", 0.3, () => this.chorus(1.3));
    on("slice", 1.2, () => {
      sound.splash();
      this.jolt(260);
    });
    on("slice", 1.7, () => sound.bubbles(12));
    on("sunlit", 0, () => sound.deep(4.4, 700, 420));
    for (const s of [0.4, 1.5, 2.7, 3.6]) on("sunlit", s, () => sound.bubbles(6));
    on("seal", 0, () => sound.deep(3.4, 260, 220));
    on("seal", 1.2, () => sound.squelch());
    on("seal", 1.7, () => this.chorus(1.2));
    on("twilight", 0, () => sound.deep(7, 420, 200));
    for (const s of [0.5, 2.3, 4]) on("twilight", s, () => sound.bubbles(4));
    on("twilight", 4.7, () => sound.whale());
    on("whale", 0.2, () => sound.deep(3.8, 180, 120));
    on("whale", 1.5, () => sound.chirp("gurgle", 12, { pitch: 0.85, volume: 0.35 }));
    on("midnight", 0, () => sound.deep(6.6, 200, 110));
    on("midnight", 0.6, () => sound.whale());
    on("midnight", 4.6, () => sound.creak(0.8));

    // Next to nothing is heard while it hangs over the edge
    on("edge", EDGE_AT.touch, () => {
      sound.thump();
      sound.deep(1.4, 500, 120);
      this.jolt(300);
    });
    [0.1, 1.35, 2.6, 3.9].forEach((s, i) => on("edge", EDGE_AT.stop + s, () => sound.creak(1.15 - i * 0.08)));
    on("edge", EDGE_AT.bump, () => sound.tink());
    on("edge", EDGE_AT.bump + 0.55, () => sound.creak(0.9));
    on("edge", EDGE_AT.slide - 0.15, () => sound.creak(0.7));
    on("edge", EDGE_AT.slide + 0.2, () => {
      sound.deep(1.8, 400, 110);
      this.chorus(1.4);
    });

    // Down the canyon, off its walls
    const down = (after: number, go: () => void) => on("trench", after, go);
    down(0, () => sound.deep(10, 170, 80));
    BANGS.forEach(({ at }, i) => down(at, () => {
      sound.thump();
      sound.clang(1 - i * 0.07);
      this.jolt(260);
      this.chorus(1.35 - i * 0.05);
    }));
    down(DROP.brace, () => this.chorus(1.5));
    down(DROP.hit, () => {
      sound.thud();
      this.jolt(420);
    });
    down(DROP.stuck - 0.05, () => {
      sound.thump();
      sound.clang(0.7);
      this.jolt(260);
    });
    down(DROP.try, () => sound.hum(70, 190, 0.7));
    down(DROP.try + 0.7, () => {
      sound.hum(190, 50, 0.7);
      sound.creak(0.8);
    });
    for (let i = 0; i < 5; i++) down(DROP.out + i * DROP.apart, () => {
      sound.flop();
      sound.chirp("gurgle", i * 5 + 2, { pitch: 1 + i * 0.06, volume: 0.4 });
    });
    DROP.heaves.forEach((at, i) => down(at, () => {
      this.chorus(0.8 + i * 0.12);
      sound.creak(0.8 + i * 0.15);
    }));
    down(DROP.free, () => {
      sound.pop();
      sound.boing();
      sound.bubbles(14);
    });
    down(DROP.free + 0.3, () => {
      sound.thud();
      this.jolt(260);
      sound.hum(90, 300, 4.6);
    });
    down(DROP.free + 1.5, () => sound.chirp("gurgle", 12, { pitch: 1.1, volume: 0.4 }));
    down(DROP.free + 3, () => this.chorus(0.75));
    // Small voices in the dark, and then a switch that works the second time
    [[1.5, 22, 1.2], [2.7, 7, 0.9], [3.6, 17, 1.1]].forEach(([after, voice, pitch]) => down(DROP.dark + after!, () => sound.chirp("gurgle", voice!, { pitch, volume: 0.3 })));
    down(DROP.lamp, () => sound.tink());
    down(DROP.lamp + 0.45, () => sound.tink());
    down(DROP.lamp + 0.75, () => this.chorus(1.15));
    down(DROP.lookUp + 0.6, () => sound.chirp("gurgle", 2, { pitch: 1.25, volume: 0.4 }));
    on("chart", 0, () => {
      sound.ping();
      this.name();
    });
    on("chart", 3, () => this.setOff());
    return cues.sort((a, b) => a.at - b.at);
  }

  /** The names of the parts of the sea floor on the left, and of the zones of the water with their depths on the right, from the bottom up. The deepest goes beside the trench, which is too narrow for it. */
  private name() {
    label(this, WIDTH / 2, 78, "Up to the surface", 46, "#ffe27a").setStroke("#0a0a1e", 7).setDepth(35);
    LAND.forEach(([text, x, y]) => this.appear(label(this, x, y, text, 20, "#c9cdf0"), 500));
    ZONES.forEach(([text, to], i) => {
      const from = i ? ZONES[i - 1]![1]! : 0, y = (chartY(from) + chartY(to === 6000 ? PLAIN : (to ?? 7400))) / 2, x = to ? 588 : 502, after = 700 + (ZONES.length - 1 - i) * 420;
      this.appear(label(this, x, y - 9, text, 23, "#e6fbff").setOrigin(1, 0.5), after);
      this.appear(label(this, x, y + 13, to ? `${from.toLocaleString("en")} to ${to.toLocaleString("en")} m` : `Below ${from.toLocaleString("en")} m`, 13, "#bfe3f2").setOrigin(1, 0.5), after);
    });
  }

  private appear(words: Phaser.GameObjects.Text, delay: number) {
    words.setStroke("#0a0a1e", 5).setDepth(35).setAlpha(0);
    this.tweens.add({ targets: words, alpha: 1, duration: 260, delay });
  }

  private setOff() {
    this.endControls();
    const go = button(this, 150, 1020, 210, 58, this.first ? "Let's go!" : "Done", () => this.leave(), true).setDepth(36);
    this.tweens.add({ targets: go, scale: { from: 0.7, to: 1 }, duration: 260, ease: "Back.out" });
  }
}
