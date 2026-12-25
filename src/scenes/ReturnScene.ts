import Phaser from "phaser";
import { crewRoles } from "../core/pupTypes.ts";
import { PUP, WORLD } from "../core/rules.ts";
import type { SurfaceDef, Vec } from "../core/types.ts";
import { Cutscene } from "./Cutscene.ts";
import { PUP_SIZE, PupView, goOutside } from "../view/PupView.ts";
import { COCKPIT, ESCAPE, MONITOR, NOSE, OUTLINE, drawBigShip } from "../view/bigShip.ts";
import { FLASH, SAUCERS, drawEarth } from "../view/earth.ts";
import { CREW_WORLD, shipCrew, worlds } from "../view/library.ts";
import { useLook } from "../view/looks.ts";
import { closeUp } from "../view/quick.ts";
import { lookAt, onScreen } from "../view/screen.ts";
import { STEEL } from "../view/saucer.ts";
import { sound } from "../view/sound.ts";
import { RES, button, gooTitle, label, setupCamera } from "../view/theme.ts";

const { WIDTH, HEIGHT } = WORLD;
/** At this scale the pilots are as large as the crew outside. */
const SCALE = 1.48;
/** How it was left lying when it crashed. */
const LYING = 0.13;
/** The horizon in the middle, and the line where the crew stands, a little nearer to us. */
const LAND = 900;
const FEET = LAND + 52;
const ground = (x: number) => LAND + x ** 2 / 40000;
/** From one pup in the line to the next. */
const GAP = 38;
/** Pixels a second on the ladder. */
const CLIMB = 190;
/** A crew larger than this gets a move on, so that the ending doesn't take longer with more of them. */
const CALM = 22;

const [COS, SIN] = [Math.cos(LYING) * SCALE, Math.sin(LYING) * SCALE];
/** The middle of the ship, resting on the ground and dug in a little. */
const SHIP: Vec = { x: 0, y: Math.min(...OUTLINE.map(({ x, y }) => ground(x * COS - y * SIN) - (x * SIN + y * COS))) + 26 };
const spot = ({ x, y }: Vec): Vec => ({ x: SHIP.x + x * COS - y * SIN, y: SHIP.y + x * SIN + y * COS });
/** The middle of the open hatch, and the ladder that hangs straight down from it. */
const DOOR = spot({ x: ESCAPE.x + 3, y: ESCAPE.y + 11 });
const FLOOR: SurfaceDef = { type: "platform", x: 0, y: FEET + 10, width: 6000, height: 20 };
const STANDING = FEET - PUP.RADIUS - PUP.LIFT;

/** How Deep Space Nyan ends: the crew is all there, climbs back into the ship, and sees where the first of its saucers went. */
export class ReturnScene extends Cutscene {
  private lens = { x: 0, y: 0, zoom: 1 };
  private ship = { bent: true, idle: true, duck: 1, peek: 1, escape: 1, hatch: 1, legs: 1 };
  /** How much of the ladder hangs out, from 0 to 1. */
  private ladder = { out: 1 };
  private map = { lit: 0, since: 0, turn: 0 };
  private crew: PupView[] = [];
  private art!: Phaser.GameObjects.Graphics;
  private steps!: Phaser.GameObjects.Graphics;
  private stars!: Phaser.GameObjects.Graphics;

  constructor() {
    super("ReturnScene");
  }

  init() {
    this.begin();
    this.ship = { bent: true, idle: true, duck: 1, peek: 1, escape: 1, hatch: 1, legs: 1 };
    this.ladder = { out: 1 };
    this.map = { lit: 0, since: 0, turn: 0 };
    this.crew = [];
  }

  create() {
    useLook(worlds().find(({ id }) => id === CREW_WORLD)!.look);
    setupCamera(this);
    lookAt(this, [0, WIDTH]);
    goOutside(this, true);
    this.scenery();
    this.art = this.add.graphics().setDepth(2);
    this.steps = this.add.graphics().setDepth(3);
    this.events.once("shutdown", () => closeUp(1));
    this.stage();
    this.lineUp();
    this.lens = { x: this.crew.at(-1)!.x + 60, y: FEET - 62, zoom: 3 };
    void this.play();
  }

  /** The sky with home in it, and the moon. */
  private scenery() {
    const rng = new Phaser.Math.RandomDataGenerator(["return"]);
    const sky = (this.stars = this.add.graphics().setDepth(0));
    for (let i = 0; i < 520; i++) sky.fillStyle(0xffffff, rng.realInRange(0.3, 0.9)).fillCircle(rng.between(-1500, 1500), rng.between(-1500, LAND), rng.realInRange(0.7, 2.6));
    drawEarth(this.add.graphics({ x: -430, y: -270 }).setScale(4.6).setDepth(0));
    const g = this.add.graphics().setDepth(1);
    const from = (down: number) => [...Array.from({ length: 81 }, (_, i) => new Phaser.Math.Vector2(i * 50 - 2000, ground(i * 50 - 2000) + down)), new Phaser.Math.Vector2(2000, 3200), new Phaser.Math.Vector2(-2000, 3200)];
    g.fillStyle(0xdcdee9).fillPoints(from(0), true).fillStyle(0xb9bbcd).fillPoints(from(4), true);
    // Larger and rounder the nearer they are
    for (let i = 0; i < 90; i++) {
      const far = (i / 90) ** 2;
      const x = rng.between(-1500, 1500);
      const y = ground(x) + 18 + far * 1500;
      const w = rng.between(40, 90) * (1 + far * 4);
      const tall = w * (0.15 + far * 0.2);
      g.fillStyle(0xd3d5e2).fillEllipse(x - 1, y + 2, w, tall).fillStyle(0x9497ae).fillEllipse(x, y, w * 0.93, tall * 0.88).fillStyle(0xa9abc0).fillEllipse(x - w * 0.05, y + tall * 0.12, w * 0.77, tall * 0.6);
    }
    g.fillStyle(0x7b7e96, 0.7).fillEllipse(SHIP.x + 20, LAND + 16, 1180, 40);
  }

  /** Everyone who was lost, in one line from the foot of the ladder, with the different jobs well mixed. */
  private lineUp() {
    const roles = crewRoles(shipCrew().all || CALM).flatMap(({ kinds, collared }) => kinds.map((kind) => ({ kind, collared })));
    // Every fifth one, round and round, reaches all of them once
    const step = [5, 7, 11, 13].find((n) => roles.length % n) ?? 1;
    roles.forEach((_, i) => {
      const { kind, collared } = roles[(i * step) % roles.length]!;
      const pup = new PupView(this, kind, PUP_SIZE, collared, "none");
      pup.voice = i * 5 + 2;
      pup.stand(FLOOR);
      pup.moveTo(DOOR.x - 46 - i * GAP, STANDING);
      this.crew.push(pup);
    });
  }

  protected draw(time: number) {
    const { lens, art, steps, ship, ladder } = this;
    this.cameras.main.setZoom(RES * lens.zoom).setScroll(lens.x - WIDTH / 2 / lens.zoom, lens.y - HEIGHT / 2 / lens.zoom);
    // Very close up, the ones outside the window would be larger than the screen in it
    this.stars.setAlpha(Phaser.Math.Clamp((26 - lens.zoom) / 10, 0, 1));
    closeUp(lens.zoom * SCALE);
    art.clear().save().translateCanvas(SHIP.x, SHIP.y).rotateCanvas(LYING).scaleCanvas(SCALE, SCALE);
    drawBigShip(art, time, { ...ship, map: this.map });
    art.restore();
    if (Math.random() < 0.12) this.puff({ ...spot({ x: NOSE.x + 75, y: -20 }) }, 0x8d88a6, 26, 2200, 40);

    steps.clear();
    if (!ladder.out) return;
    const end = DOOR.y + (FEET - DOOR.y) * ladder.out;
    for (let y = DOOR.y + 8; y < end - 4; y += 15) steps.fillStyle(0x59628f).fillRect(DOOR.x - 12, y, 24, 5).fillStyle(0xf2f5ff).fillRect(DOOR.x - 12, y, 24, 3);
    for (const s of [-1, 1]) steps.fillStyle(0x59628f).fillRoundedRect(DOOR.x + s * 13 - 3, DOOR.y - 4, 6, end - DOOR.y + 4, 3).fillStyle(STEEL.light).fillRect(DOOR.x + s * 13 - 1.6, DOOR.y - 2, 2, end - DOOR.y);
  }

  /** Moves in on a place on the ship at an even pace, however near it goes. */
  private closeIn(to: Vec, zoom: number, duration: number) {
    const { lens } = this;
    const [from, end, at] = [{ ...lens }, spot(to), { t: 0 }];
    return new Promise<void>((done) => this.tweens.add({
      targets: at, t: 1, duration, ease: "Sine.inOut",
      onUpdate: () => {
        lens.zoom = from.zoom * (zoom / from.zoom) ** at.t;
        const gone = (1 / from.zoom - 1 / lens.zoom) / (1 / from.zoom - 1 / zoom);
        lens.x = from.x + (end.x - from.x) * gone;
        lens.y = from.y + (end.y - from.y) * gone;
      },
      onComplete: () => done(),
    }));
  }

  private get hurry() {
    return Math.max(1, this.crew.length / CALM);
  }

  /** Up to the front of the line, up the ladder and in. */
  private async board(pup: PupView, i: number) {
    pup.calm();
    await this.wait(pup.walkTo({ x: DOOR.x, y: STANDING }, FLOOR, this.hurry));
    pup.stand({ type: "rope", x: DOOR.x, y: (DOOR.y + FEET) / 2, height: FEET - DOOR.y });
    pup.setDepth(6 + i * 0.01);
    if (i % 3 === 0) pup.chirp({ pitch: 1.15, volume: 0.35 });
    const at = { y: STANDING, size: PUP_SIZE };
    await new Promise<void>((done) => this.tweens.add({
      targets: at, y: DOOR.y, duration: ((STANDING - DOOR.y) / CLIMB / this.hurry) * 1000, ease: "Linear",
      onUpdate: () => pup.dragTo({ x: DOOR.x, y: at.y }), onComplete: () => done(),
    }));
    // Into the dark of the doorway
    sound.pop();
    await new Promise<void>((done) => this.tweens.add({
      targets: at, size: 0.02, duration: 200,
      onUpdate: () => {
        pup.setSize(at.size);
        pup.moveTo(DOOR.x, DOOR.y);
      },
      onComplete: () => done(),
    }));
    pup.destroy();
  }

  private async play() {
    const { lens, crew, ship, map } = this;
    // Along the line from its far end, and some of them notice
    const each = 500 / this.hurry;
    crew.forEach((pup, i) => this.time.delayedCall(700 + (crew.length - 1 - i) * each, () => {
      if (i % 3 === 0) {
        pup.feel("wave");
        pup.chirp({ pitch: 1.1, volume: 0.45 });
      } else if (i % 3 === 1 && crew[i + 1]) {
        // The next in line is on its left
        pup.highFive(-1, GAP, 0);
        crew[i + 1]!.highFive(1, GAP, 0);
        this.time.delayedCall(280, () => sound.pop());
      }
    }));
    await this.wait(900);
    await this.move(lens, { x: DOOR.x - 72 }, crew.length * each, "Sine.inOut");
    await this.wait(500);

    // All of the ladder, with the first of them on the way up
    const boarding = crew.map(async (pup, i) => {
      await this.wait(500);
      await this.board(pup, i);
    });
    await this.move(lens, { x: DOOR.x - 70, y: (DOOR.y + FEET) / 2 - 20, zoom: 1.15 }, 1900, "Cubic.inOut");
    await this.wait(5200);
    // And all of the ship, with its nose still bent
    await this.move(lens, { x: 25, y: LAND - 560, zoom: 0.44 }, 2600, "Cubic.inOut");
    await Promise.all(boarding);
    await this.wait(400);
    sound.hum(180, 320, 0.9);
    await this.move(this.ladder, { out: 0 }, 900);
    sound.door();
    await this.move(ship, { escape: 0 }, 600);
    await this.wait(500);

    // The pilots get back in their seats, and everything comes on again
    await this.move(lens, { ...spot(COCKPIT), zoom: 4.1 }, 2300, "Cubic.inOut");
    this.chorus(1.1);
    await this.move(ship, { duck: 0 }, 900);
    ship.idle = false;
    sound.hum(90, 180, 1.2);
    await this.wait(1300);
    // In through the window to the one at the back, whose screen changes to a map
    await this.closeIn({ x: MONITOR.x + 6.5, y: MONITOR.y + 1 }, 18, 1700);
    await this.wait(400);
    sound.hum(300, 620, 0.6);
    await this.move(map, { lit: 1 }, 500);
    await this.wait(500);
    // A red dot flashes where the first of the saucers came down
    this.tweens.add({ targets: map, since: FLASH * 600, duration: FLASH * 600 });
    for (let i = 0; i < 7; i++) this.time.delayedCall(i * FLASH, () => sound.ping());
    await this.wait(FLASH * 1.5);
    // And on to the screen itself, coming round to its front
    this.tweens.add({ targets: map, turn: 1, duration: 2600, ease: "Sine.inOut" });
    await this.closeIn(MONITOR, 88, 2600);
    this.chorus(1.3);
    await this.wait(2600);
    this.endControls();
    onScreen(this, () => {
      gooTitle(this, WIDTH / 2, 74, "Crew recovered!", 62).setDepth(35);
      label(this, WIDTH / 2, 134, `${SAUCERS} saucers still to find`, 26, "#ffe6cc", false).setDepth(35);
      button(this, WIDTH / 2, 1050, 210, 58, "Zones", () => this.scene.start("MenuScene", { index: true }), true).setDepth(36);
    });
    sound.win();
  }
}
