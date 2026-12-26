import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { DIVE_WORLD, worlds } from "../view/library.ts";
import { matchPage, useLook } from "../view/looks.ts";
import { closeUp } from "../view/quick.ts";
import { sound } from "../view/sound.ts";
import { AWAY, CRANK, CRY, LIFTED, SPUTTER, SURFACE_SHOTS, type SurfaceBeat, THUMP, TOSS, UP, edgesAt, surfaceAt, surfaceStart } from "../view/surfaceShots.ts";
import { setupCamera } from "../view/theme.ts";
import { zoneEnd } from "../view/zoneEnd.ts";
import { Cutscene } from "./Cutscene.ts";

const { WIDTH, HEIGHT } = WORLD;
/** The picture is a little larger than the screen, so that its edges don't show when it shakes. */
const ROOM = 1.02;

/** How Full Fathom 5000 ends, without words: the crew comes up beside its saucer, bails it out and gets it going. It isn't alone in it. */
export class SurfaceScene extends Cutscene {
  private art!: Phaser.GameObjects.Graphics;
  /** How hard everything shakes, from 0 to 1. */
  private shaking = { hard: 0 };
  /** Sounds and other things that happen once, in order. */
  private cues: Array<{ at: number; go(): void }> = [];

  constructor() {
    super("SurfaceScene");
  }

  init() {
    this.begin();
    this.cues = this.script();
    this.shaking = { hard: 0 };
  }

  create() {
    setupCamera(this);
    useLook(worlds().find(({ id }) => id === DIVE_WORLD)!.look);
    this.art = this.add.graphics().setDepth(2);
    this.events.once("shutdown", () => closeUp(1));
    this.stage();
  }

  protected draw(time: number) {
    const { id, t } = surfaceAt(time / 1000), { hard } = this.shaking;
    this.art.setScale(ROOM).setPosition((WIDTH / 2) * (1 - ROOM) + Math.sin(time / 17) * 5 * hard, (HEIGHT / 2) * (1 - ROOM) + Math.cos(time / 13) * 9 * hard);
    matchPage(this, edgesAt(id, t));
    SURFACE_SHOTS[id](this.art.clear(), t);
    while (this.cues.length && this.cues[0]!.at <= time / 1000) this.cues.shift()!.go();
  }

  private jolt(length: number) {
    this.shaking.hard = 1;
    this.tweens.add({ targets: this.shaking, hard: 0, duration: length });
  }

  /** Everything that is heard, and the end. */
  private script() {
    const cues: Array<{ at: number; go(): void }> = [];
    const on = (id: SurfaceBeat, after: number, go: () => void) => cues.push({ at: surfaceStart(id) + after, go });
    const say = (voice: number, pitch: number, volume = 0.4) => () => sound.chirp("gurgle", voice, { pitch, volume });

    on("surface", 0, () => sound.deep(2.6, 260, 700));
    for (const s of [0.2, 1, 1.8]) on("surface", s, () => sound.bubbles(8));
    UP.pops.forEach((at, i) => {
      const last = i === UP.pops.length - 1;
      on("surface", at, () => (last ? sound.splash() : sound.slosh(0.2)));
      on("surface", at + 0.12, say(i * 5 + 2, last ? 1.4 : 1.1 + i * 0.05));
    });
    on("surface", UP.pops[0] + 0.25, () => sound.gull());
    on("surface", UP.climb + 0.42, () => sound.flop());
    on("surface", UP.open - 0.1, () => sound.creak(1.2));
    on("surface", UP.open + 0.15, () => {
      sound.splash();
      sound.gull();
    });
    for (let i = 1; i < 5; i++) {
      on("surface", UP.board + (i - 1) * UP.apart, () => sound.boing());
      on("surface", UP.board + (i - 1) * UP.apart + 0.85, () => sound.pop());
    }
    TOSS.first.forEach((first, i) => {
      for (let at = first; at <= UP.done - UP.bail; at += TOSS.every) {
        on("surface", UP.bail + at, () => sound.slosh(i === 1 ? 0.08 : 0.15));
        if (i !== 1) on("surface", UP.bail + at - 0.6, () => sound.clink());
      }
    });
    on("surface", UP.bail + TOSS.first[0] + TOSS.every * 2 + 0.3, say(22, 1.35));
    on("surface", UP.done + 0.1, () => this.chorus(1.2));
    on("surface", UP.shut + 0.1, () => sound.creak(1));
    on("surface", UP.closed - 0.03, () => sound.clang(1.3));

    on("crank", CRANK.flip, () => {
      sound.tink();
      sound.crank(8);
    });
    on("crank", CRANK.dead, () => sound.hum(120, 45, 0.5));
    on("crank", CRANK.dead + 0.15, say(12, 0.8));
    on("crank", CRANK.again, () => {
      sound.tink();
      sound.crank(7);
    });
    on("crank", CRANK.squirt, () => {
      sound.slosh(0.34);
      sound.squelch();
    });
    on("crank", CRANK.squirt + 0.4, () => sound.slosh(0.2));
    on("crank", CRANK.dry + 0.3, say(12, 0.7));

    on("sputter", SPUTTER.up, () => {
      sound.crank(9);
      sound.hum(80, 210, 1.1);
      sound.bubbles(12);
    });
    on("sputter", SPUTTER.plop - 0.3, () => sound.hum(210, 60, 0.35));
    on("sputter", SPUTTER.plop, () => {
      sound.splash();
      this.jolt(260);
    });
    on("sputter", SPUTTER.plop + 0.35, () => this.chorus(0.8));

    on("thump", 0.3, say(2, 0.85));
    on("thump", THUMP.hit, () => {
      sound.clang(0.9);
      this.jolt(220);
    });
    on("thump", THUMP.hit + 0.15, () => {
      sound.revive();
      sound.hum(70, 190, 2);
    });
    on("thump", THUMP.hit + 0.6, () => this.chorus(1.3));

    on("lift", 0, () => sound.hum(130, 240, LIFTED.off + 0.4));
    on("lift", 0, () => sound.deep(2.4, 900, 1600));
    on("lift", LIFTED.off, () => {
      sound.splash();
      sound.hum(240, 420, 2.9);
    });

    // Peace and quiet, for a moment
    on("cry", 0, () => sound.hum(210, 230, CRY.out));
    on("cry", 0.3, say(7, 1, 0.3));
    on("cry", CRY.out, () => {
      sound.gull(true);
      this.jolt(500);
    });
    for (const s of [0.1, 0.55]) on("cry", CRY.out + s, () => this.chorus(1.55));
    on("cry", CRY.end + 0.8, say(12, 0.8));

    on("away", 0, () => {
      sound.whirl();
      sound.hum(420, 230, AWAY.calm);
      this.chorus(1.5);
    });
    on("away", 0.7, () => sound.whirl());
    on("away", AWAY.calm, () => sound.hum(240, 1000, AWAY.gone - AWAY.calm));
    on("away", AWAY.calm + 0.5, () => sound.gull());
    on("away", AWAY.gone, () => sound.ping());
    on("away", AWAY.gone + 0.7, () => {
      this.endControls();
      zoneEnd(this, DIVE_WORLD);
      sound.win();
    });
    return cues.sort((a, b) => a.at - b.at);
  }
}
