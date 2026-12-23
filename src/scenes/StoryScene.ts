import type Phaser from "phaser";
import { PARTS, PART_IDS, type PartId } from "../core/parts.ts";
import { WORLD } from "../core/rules.ts";
import { Cutscene } from "./Cutscene.ts";
import { PUP_SIZE, PupView, STAND } from "../view/PupView.ts";
import { drawHulk } from "../view/crash.ts";
import { CRASH_WORLD, worlds } from "../view/library.ts";
import { drawBackdrop, useLook } from "../view/looks.ts";
import { drawFitted, drawPart } from "../view/parts.ts";
import { AT_WINDOW, drawWholeSaucer } from "../view/saucer.ts";
import { sound } from "../view/sound.ts";
import { load, save } from "../view/storage.ts";
import { button, gooTitle, label, setupCamera } from "../view/theme.ts";

type Act = "crash" | "launch";

const { WIDTH, GROUND_Y } = WORLD;
/** Where the ship comes to rest, and how big it is up close. */
const REST = { x: 300, y: 815, scale: 1.9, tilt: 0.16 };
const CREW_SIZE = PUP_SIZE;
/** The sand the crew stands on, just in front of the ship. */
const SAND = GROUND_Y - 90;
const FLOOR = SAND - STAND * CREW_SIZE;
/** Where each of the crew ends up. The last is the smallest. */
const SPOTS = [178, 239, 300, 361, 422] as const;
const TINY = SPOTS.length - 1;

/** The story of the ship, told without words: how it came down in Baja, and how it takes off again. A tap pauses it. */
export class StoryScene extends Cutscene {
  private act: Act = "crash";
  private ship = { x: 0, y: 0, scale: 1, turn: 0, shake: 0, smoke: 0, broken: false, shown: true };
  private fitted = new Set<PartId>();
  private art!: Phaser.GameObjects.Graphics;
  private crew: PupView[] = [];

  constructor() {
    super("StoryScene");
  }

  init(data: { act?: Act }) {
    this.begin();
    this.act = data.act ?? "crash";
    this.ship = { x: -260, y: 300, scale: 1.25, turn: 0, shake: 0, smoke: 0, broken: false, shown: true };
    this.fitted = new Set(PART_IDS);
    this.crew = [];
  }

  create() {
    setupCamera(this);
    useLook(worlds().find(({ id }) => id === CRASH_WORLD)!.look);
    drawBackdrop(this, { wreck: false });
    this.art = this.add.graphics().setDepth(2);
    this.stage();
    if (this.act === "crash") {
      this.first = !load("story", false);
      save("story", true);
      void this.crash();
    } else void this.launch();
  }

  protected draw(time: number) {
    const { x, y, scale, turn, shake, smoke, broken, shown } = this.ship;
    this.art.clear();
    if (shown) {
      this.art.save().translateCanvas(x + Math.sin(time / 23) * shake, y + Math.cos(time / 19) * shake).rotateCanvas(turn).scaleCanvas(scale, scale);
      if (broken) drawHulk(this.art, (id) => this.fitted.has(id));
      else {
        drawFitted(this.art, (id) => this.fitted.has(id));
        drawWholeSaucer(this.art, time, AT_WINDOW);
      }
      this.art.restore();
      // Dug into the sand on the side that hit first
      if (broken) this.art.fillStyle(0x7d4238).fillEllipse(x + 95, y + 74, 300, 62).fillStyle(0x6e3630).fillEllipse(x + 20, y + 88, 460, 64);
    }
    if (smoke && Math.random() < smoke) this.puff({ x: x + (broken ? 120 : -70) * scale * 0.6 + (Math.random() - 0.5) * 30, y: y + (broken ? -10 : 14) }, 0xcbb3c4, 24, 1500, 40);
  }

  /** A piece comes off and sails away over the dunes. */
  private lose(id: PartId, dx: number, dy: number) {
    this.fitted.delete(id);
    const g = this.add.graphics({ x: this.ship.x, y: this.ship.y }).setDepth(3).setScale(this.ship.scale * 0.8);
    drawPart(g, id);
    sound.clink();
    const from = { x: g.x, y: g.y };
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 1500,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        g.setPosition(from.x + dx * t, from.y + dy * t - Math.sin(t * Math.PI) * 170).setRotation(t * 9 * Math.sign(dx)).setScale(this.ship.scale * 0.8 * (1 - t * 0.55));
      },
      onComplete: () => g.destroy(),
    });
  }

  private async crash() {
    const { ship } = this;
    sound.hum(180, 240, 1.6);
    this.tweens.add({ targets: ship, turn: { from: -0.06, to: 0.06 }, duration: 900, yoyo: true, repeat: 2, ease: "Sine.inOut" });
    await this.move(ship, { x: 285, y: 330 }, 2200, "Sine.out");
    this.chorus(1.15);
    await this.wait(1500);

    sound.pop();
    this.tweens.killTweensOf(ship);
    ship.shake = 3;
    ship.smoke = 0.25;
    this.lose("antenna", -420, -60);
    await this.move(ship, { y: 300, turn: 0.22 }, 420, "Back.out");
    this.chorus(0.95);
    await this.wait(1200);
    ship.shake = 6;
    ship.smoke = 0.5;
    this.lose("engine", 460, 260);
    sound.hum(260, 70, 1.3);
    this.chorus(1.3);
    await this.wait(1200);

    // Down it spins, shedding the rest on the way
    const rest = PART_IDS.filter((id) => this.fitted.has(id));
    rest.forEach((id, i) => this.time.delayedCall(120 + i * 180, () => this.lose(id, (i % 2 ? -1 : 1) * (380 + i * 25), 120 - i * 50)));
    sound.hum(620, 90, 1.7);
    this.tweens.add({ targets: ship, x: REST.x, duration: 1750, ease: "Sine.inOut" });
    this.tweens.add({ targets: ship, turn: Math.PI * 4 + REST.tilt, scale: REST.scale, duration: 1750, ease: "Sine.in" });
    await this.move(ship, { y: REST.y }, 1750, "Quad.in");

    sound.thud();
    this.cameras.main.shake(480, 0.012);
    Object.assign(ship, { broken: true, turn: REST.tilt, shake: 0, smoke: 0.12 });
    this.fitted.clear();
    for (let i = 0; i < 80; i++) this.puff({ x: REST.x + (Math.random() - 0.5) * 380, y: REST.y + 50 }, i % 3 ? 0xd9a06a : 0xecc07c, 46, 1500 + Math.random() * 1100, 120 + Math.random() * 320);

    // Everyone bounces out into the soft sand, and sits there with swirls for eyes
    SPOTS.forEach((x, i) => this.time.delayedCall(260 + i * 170, () => this.bounceOut(x, i)));
    await this.wait(3700);

    // One by one the swirls stop, the smallest last of all
    for (const [who, pitch] of [[1, 0.9], [0, 1], [3, 1.05], [2, 0.95], [TINY, 1.25]] as const) {
      this.crew[who]!.comeTo();
      this.crew[who]!.chirp({ pitch, volume: 0.6 });
      await this.wait(520);
    }
    await this.wait(500);

    // They look up at what is left of the ship, can't bear it, and then make up their minds
    this.crew.forEach((pup) => pup.look(-Math.PI / 2));
    await this.wait(900);
    this.crew.forEach((pup) => pup.feel("hide"));
    this.crew[0]!.chirp({ pitch: 0.85, volume: 0.6 });
    await this.wait(1700);
    this.party();
    await this.wait(900);
    this.mission();
  }

  private bounceOut(x: number, i: number) {
    const pup = new PupView(this, { color: i, ...(i === TINY && { specials: ["baby" as const] }) }, CREW_SIZE, false, "none");
    pup.voice = i * 5 + 2;
    this.crew[i] = pup;
    sound.boing();
    const from = { x: REST.x, y: REST.y - 40 };
    pup.setDizzy(true);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 900,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        pup.tilt(t * Math.PI * 2 * (x < REST.x ? -1 : 1));
        pup.moveTo(from.x + (x - from.x) * t, from.y + (FLOOR - from.y) * t - Math.sin(t * Math.PI) * 210);
      },
      onComplete: () => {
        sound.flop();
        for (let n = 0; n < 6; n++) this.puff({ x, y: SAND }, 0xecc07c, 16, 700, 70);
        pup.sitWith({ x, y: FLOOR });
      },
    });
  }

  private party() {
    this.crew.forEach((pup, i) => {
      pup.feel("party", i * 60);
      this.time.delayedCall(i * 90, () => pup.chirp({ pitch: 1.2, volume: 0.4 }));
    });
  }

  /** What to look for, before setting off. */
  private mission() {
    this.endControls();
    const [cx, cy] = [WIDTH / 2, 370];
    const g = this.add.graphics();
    g.fillStyle(0x17103a, 0.94).fillRoundedRect(-250, -190, 500, 380, 22);
    g.lineStyle(3.5, 0xecc07c).strokeRoundedRect(-250, -190, 500, 380, 22);
    const box = this.add.container(cx, cy, [g, label(this, 0, -150, `Find the ${PART_IDS.length} ship parts`, 34, "#ffe27a")]).setDepth(35);
    PART_IDS.forEach((id, i) => {
      const at = { x: ((i % 5) - 2) * 92, y: i < 5 ? -76 : 18 };
      const icon = this.add.graphics(at);
      drawPart(icon, id);
      box.add([icon, label(this, at.x, at.y + 34, PARTS[id].name, 12, "#ffe6cc", false)]);
      this.tweens.add({ targets: icon, scale: { from: 0, to: 1 }, duration: 260, delay: 150 + i * 70, ease: "Back.out" });
    });
    box.add(button(this, 0, 130, 210, 58, this.first ? "Let's go!" : "Done", () => this.leave(), true));
    this.tweens.add({ targets: box, scale: { from: 0.7, to: 1 }, duration: 260, ease: "Back.out" });
  }

  /** Every piece is back on, and the ship flies again. */
  private async launch() {
    const { ship } = this;
    Object.assign(ship, { x: REST.x, y: REST.y, scale: REST.scale, turn: REST.tilt, broken: true });
    this.fitted = new Set(PART_IDS);
    SPOTS.forEach((x, i) => {
      const pup = new PupView(this, { color: i, ...(i === TINY && { specials: ["baby" as const] }) }, CREW_SIZE, false, "none");
      pup.voice = i * 5 + 2;
      this.crew[i] = pup;
      pup.sitWith({ x, y: FLOOR });
      pup.comeTo();
    });
    await this.wait(1100);
    this.party();
    await this.wait(2100);
    this.crew.forEach((pup, i) => this.time.delayedCall(i * 170, () => {
      sound.boing();
      pup.hopTo({ x: REST.x - 12, y: REST.y - 70 }, () => pup.destroy());
    }));
    await this.wait(1250);
    ship.broken = false;
    ship.shake = 2.5;
    sound.hum(70, 260, 2);
    for (let i = 0; i < 40; i++) this.puff({ x: REST.x + (Math.random() - 0.5) * 300, y: REST.y + 60 }, 0xecc07c, 34, 1500, 90 + Math.random() * 220);
    await this.move(ship, { y: 560, turn: 0 }, 1900);
    ship.shake = 0;
    this.chorus(1.25);
    await this.wait(1400);
    sound.hum(240, 900, 1.4);
    await this.move(ship, { x: 760, y: 120, scale: 0.5, turn: -0.35 }, 1500, "Quad.in");
    ship.shown = false;
    this.endControls();
    sound.win();
    gooTitle(this, WIDTH / 2, 360, "Baja blasts off!", 72).setDepth(35);
    label(this, WIDTH / 2, 440, "The whole crew is back in the sky.", 24, "#ffe6cc").setDepth(35);
    button(this, WIDTH / 2, 530, 210, 58, "Levels", () => this.scene.start("MenuScene"), true).setDepth(36);
  }
}
