import Phaser from "phaser";
import { PARTS, PART_IDS, type PartId } from "../core/parts.ts";
import { PUP, WORLD } from "../core/rules.ts";
import { Cutscene } from "./Cutscene.ts";
import { PUP_SIZE, PupView, STAND } from "../view/PupView.ts";
import { drawHulk } from "../view/crash.ts";
import { DOME, PIECES, drawPiece } from "../view/glass.ts";
import { CRASH_WORLD, shipParts, worlds } from "../view/library.ts";
import { drawBackdrop, useLook } from "../view/looks.ts";
import { drawFitted, drawPart, partName } from "../view/parts.ts";
import { drawGlobe, drawHeat, drawLookBack } from "../view/reentry.ts";
import { AT_WINDOW, drawAboard, drawWholeSaucer } from "../view/saucer.ts";
import { lookAt } from "../view/screen.ts";
import { sound } from "../view/sound.ts";
import { load, save } from "../view/storage.ts";
import { RES, button, label, setupCamera } from "../view/theme.ts";

const { WIDTH, HEIGHT, GROUND_Y } = WORLD;
/** Where the ship comes to rest, and how big it is up close. */
const REST = { x: 300, y: 815, scale: 1.9, tilt: 0.16 };
const CREW_SIZE = PUP_SIZE;
/** The sand the crew stands on, just in front of the ship. */
const SAND = GROUND_Y - 90;
const FLOOR = SAND - STAND * CREW_SIZE;
/** Where each of the crew ends up. The last is the smallest. */
const SPOTS = [178, 239, 300, 361, 422] as const;
const TINY = SPOTS.length - 1;
/** Where in the dome each of them comes out. */
const THROWN = [-44, -20, 0, 22, 34] as const;
/** The middle of a piece of the dome. */
const middleOf = (i: number) => {
  const all = PIECES[i]!;
  return { x: all.reduce((n, p) => n + p.x, 0) / all.length, y: all.reduce((n, p) => n + p.y, 0) / all.length };
};
/** Who lands head first. */
const HEAD_FIRST = [1, 3];
/** The crew from the ship's side: where each stands, how it takes the news, and how large all of them are from there. */
const CLOSE = 2.7;
const FACES: ReadonlyArray<{ x: number; y: number; how: "teeth" | "hide" | "sad" }> = [
  { x: 490, y: 905, how: "teeth" }, { x: 398, y: 765, how: "sad" }, { x: 300, y: 915, how: "hide" }, { x: 202, y: 765, how: "teeth" }, { x: 112, y: 905, how: "sad" },
];

/** A bit of the dome on its way through the air: one of its four pieces, or a splinter as wide as `size`. */
interface Shard { x: number; y: number; vx: number; vy: number; turn: number; spin: number; piece: number | null; size: number; /** Where it comes down, and whether it has. */ floor: number; down: boolean }

/** The start of the story, told without words: how the ship came down in Baja. RepairScene has the end. */
export class StoryScene extends Cutscene {
  private ship = { x: 0, y: 0, scale: 1, turn: 0, shake: 0, smoke: 0, broken: false, shown: true, heat: 0, way: 0, /** How far its dome has cracked. */ cracks: 0 };
  private shards: Shard[] = [];
  private glass!: Phaser.GameObjects.Graphics;
  /** Earth from above while the ship is still in space: its middle, its size, and how much of the view is glare. */
  private space = { on: false, x: 0, y: 0, r: 0, glare: 0 };
  /** How much closer than usual the camera is, with the ground always at the bottom. */
  private lens = { zoom: 1 };
  private globe!: Phaser.GameObjects.Graphics;
  private glare!: Phaser.GameObjects.Graphics;
  private fitted = new Set<PartId>();
  private art!: Phaser.GameObjects.Graphics;
  private crew: PupView[] = [];
  /** Sand around the heads that are stuck in it. */
  private heaps: Phaser.GameObjects.Graphics[] = [];

  constructor() {
    super("StoryScene");
  }

  init() {
    this.begin();
    this.ship = { x: -260, y: 300, scale: 1.25, turn: 0, shake: 0, smoke: 0, broken: false, shown: true, heat: 0, way: 0, cracks: 0 };
    this.shards = [];
    this.lens = { zoom: 1 };
    this.space = { on: false, x: 330, y: 660, r: 150, glare: 0 };
    this.fitted = new Set(PART_IDS);
    this.crew = [];
    this.heaps = [];
  }

  create() {
    setupCamera(this);
    lookAt(this, [0, WIDTH]);
    useLook(worlds().find(({ id }) => id === CRASH_WORLD)!.look);
    drawBackdrop(this, { wreck: false });
    this.globe = this.add.graphics().setDepth(1);
    this.glare = this.add.graphics().setDepth(20);
    this.art = this.add.graphics().setDepth(2);
    this.glass = this.add.graphics().setDepth(9);
    this.stage();
    this.first = !load("story", false);
    save("story", true);
    void this.crash();
  }

  protected draw(time: number, seconds: number) {
    const { x, y, scale, turn, shake, smoke, broken, shown, heat, way } = this.ship;
    const { zoom } = this.lens;
    this.cameras.main.setZoom(RES * zoom).setScroll((WIDTH - WIDTH / zoom) / 2, HEIGHT - HEIGHT / zoom);
    this.drawSpace();
    this.art.clear();
    if (shown) {
      this.art.save().translateCanvas(x + Math.sin(time / 23) * shake, y + Math.cos(time / 19) * shake).scaleCanvas(scale, scale);
      drawHeat(this.art, time, way, heat);
      this.art.rotateCanvas(turn);
      if (broken) drawHulk(this.art, (id) => this.fitted.has(id), { cracks: this.ship.cracks, inside: () => drawAboard(this.art, time, AT_WINDOW) });
      else {
        drawFitted(this.art, (id) => this.fitted.has(id));
        drawWholeSaucer(this.art, time, AT_WINDOW);
      }
      this.art.restore();
      // Dug into the sand on the side that hit first
      if (broken) this.art.fillStyle(0x7d4238).fillEllipse(x + 95, y + 74, 300, 62).fillStyle(0x6e3630).fillEllipse(x + 20, y + 88, 460, 64);
    }
    this.drawShards(seconds);
    if (smoke && Math.random() < smoke) this.puff({ x: x + (broken ? 120 : -70) * scale * 0.6 + (Math.random() - 0.5) * 30, y: y + (broken ? -10 : 14) }, 0xcbb3c4, 24, 1500, 40);
  }

  /** Splinters stay in the sand where they come down. The four pieces fly on over the dunes. */
  private drawShards(seconds: number) {
    const g = this.glass.clear();
    this.shards = this.shards.filter(({ x }) => x > -120 && x < WIDTH + 120);
    for (const s of this.shards) {
      if (!s.down) {
        s.vy += 900 * seconds;
        s.x += s.vx * seconds;
        s.y += s.vy * seconds;
        s.turn += s.spin * seconds;
        if (s.piece === null && s.y > s.floor) Object.assign(s, { y: s.floor, down: true });
      }
      g.save().translateCanvas(s.x, s.y).rotateCanvas(s.turn);
      if (s.piece === null) g.fillStyle(0xd8fffb, 0.85).fillTriangle(-s.size, s.size * 0.4, s.size * 0.8, s.size * 0.5, s.size * 0.1, -s.size * 0.7);
      else {
        const { x, y } = middleOf(s.piece);
        g.scaleCanvas(s.size, s.size).translateCanvas(-x, -y);
        drawPiece(g, s.piece);
      }
      g.restore();
    }
  }

  /** Stars with Earth among them, and the glare of the fall over everything. */
  private drawSpace() {
    const { on, x, y, r, glare } = this.space;
    this.glare.clear();
    if (glare) this.glare.fillStyle(0xffe2b0, glare).fillRect(0, 0, WIDTH, HEIGHT);
    this.globe.clear();
    if (!on) return;
    this.globe.fillStyle(0x0a0a1e).fillRect(0, 0, WIDTH, HEIGHT);
    const rng = new Phaser.Math.RandomDataGenerator(["fall"]);
    for (let i = 0; i < 130; i++) this.globe.fillStyle(0xffffff, rng.realInRange(0.3, 0.9)).fillCircle(rng.between(0, WIDTH), rng.between(0, HEIGHT), rng.realInRange(0.7, 2));
    drawGlobe(this.globe, x, y, r);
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
    const { ship, space } = this;
    // High over Earth, and already in trouble
    space.on = true;
    Object.assign(ship, { x: -190, y: 150, scale: 1.1, turn: -0.35, shake: 3, smoke: 0.3, way: 0.85 });
    sound.hum(240, 150, 1.8);
    this.tweens.add({ targets: ship, turn: 0.4, duration: 520, yoyo: true, repeat: 1, ease: "Sine.inOut" });
    this.time.delayedCall(700, () => this.chorus(1.2));
    this.time.delayedCall(1150, () => {
      sound.pop();
      this.lose("snacks", -380, -120);
    });
    await this.move(ship, { x: 235, y: 330 }, 2100, "Sine.out");

    // Round and round it goes, as Earth comes up and the air starts to burn
    sound.pop();
    this.lose("engine", 420, -260);
    ship.shake = 6;
    ship.smoke = 0.5;
    sound.roar(4.4);
    this.time.delayedCall(500, () => this.chorus(1.35));
    this.tweens.add({ targets: ship, turn: Math.PI * 6, duration: 4300, ease: "Sine.in" });
    this.tweens.add({ targets: ship, heat: 1, duration: 1700, delay: 300 });
    this.tweens.add({ targets: space, r: 520, duration: 2500, ease: "Quad.in" });
    await this.move(ship, { x: 215, y: 370 }, 2500);

    // Straight down on Baja
    ship.smoke = 0;
    this.tweens.add({ targets: space, r: 3000, x: WIDTH / 2, y: 640, duration: 1800, ease: "Quad.in" });
    this.tweens.add({ targets: ship, scale: 0.07, duration: 1800, ease: "Sine.in" });
    await this.move(ship, { x: WIDTH / 2, y: 640 }, 1800, "Quad.in");
    await this.move(space, { glare: 1 }, 160);
    space.on = false;
    this.clearAir();

    // Out of the evening sky over the desert, shedding the rest on the way
    Object.assign(ship, { x: 60, y: -90, scale: 1.1, turn: 0, shake: 5, smoke: 0.5, heat: 0.9, way: 1.25 });
    this.tweens.add({ targets: space, glare: 0, duration: 420 });
    // All but the dome, which holds until it hits the ground
    const rest = PART_IDS.filter((id) => this.fitted.has(id) && id !== "dome");
    rest.forEach((id, i) => this.time.delayedCall(160 + i * 170, () => this.lose(id, (i % 2 ? -1 : 1) * (380 + i * 25), 120 - i * 50)));
    sound.hum(620, 90, 1.9);
    this.tweens.add({ targets: ship, x: REST.x, duration: 1900, ease: "Sine.inOut" });
    this.tweens.add({ targets: ship, turn: Math.PI * 4 + REST.tilt, scale: REST.scale, heat: 0.45, duration: 1900, ease: "Sine.in" });
    await this.move(ship, { y: REST.y }, 1900, "Quad.in");

    sound.thud();
    this.cameras.main.shake(480, 0.012);
    Object.assign(ship, { broken: true, turn: REST.tilt, shake: 0, smoke: 0.12, heat: 0 });
    this.fitted = new Set(["dome"]);
    // Most of the sand goes off to the sides, so that the dome can be seen
    for (let i = 0; i < 80; i++) {
      const side = i % 2 ? 1 : -1;
      this.puff({ x: REST.x + side * (120 + Math.random() * 110), y: REST.y + 60 }, i % 3 ? 0xd9a06a : 0xecc07c, 40, 1300 + Math.random() * 900, 80 + Math.random() * 200, side * 150);
    }
    void this.move(this.lens, { zoom: 1.55 }, 420, "Cubic.out");

    // The glass takes it for a moment, and then no longer
    await this.wait(260);
    sound.crackle(4);
    await this.move(ship, { cracks: 0.45 }, 200, "Quad.out");
    await this.wait(230);
    sound.crackle(9);
    ship.shake = 2;
    await this.move(ship, { cracks: 1 }, 380, "Quad.in");
    await this.wait(120);
    this.shatter();

    // Everyone is thrown out through it into the soft sand, some of them head first
    SPOTS.forEach((x, i) => this.time.delayedCall(i * 55, () => this.bounceOut(x, i)));
    await this.wait(1500);
    await this.move(this.lens, { zoom: 1.7 }, 900, "Cubic.inOut");
    await this.wait(1200);

    // One by one they get up, and turn to the ship
    for (const [who, pitch] of [[2, 0.9], [1, 1], [0, 0.95], [3, 1.05], [TINY, 1.25]] as const) {
      this.getUp(who);
      this.crew[who]!.chirp({ pitch, volume: 0.5 });
      await this.wait(430);
    }
    await this.wait(1500);
    // As if that were not enough
    sound.clink();
    for (let i = 0; i < 8; i++) this.puff({ x: REST.x + 60, y: REST.y - 30 }, 0x8d7a90, 22, 1100, 90);
    await this.wait(1300);
    await this.lookBack();
    this.mission();
  }

  /** The dome bursts, and there is glass everywhere. */
  private shatter() {
    const { x, y, turn, scale } = this.ship;
    sound.shatter();
    this.cameras.main.shake(260, 0.008);
    Object.assign(this.ship, { shake: 0, cracks: 0 });
    this.fitted.clear();
    /** From the middle of the dome to where that is now. */
    const at = (p: { x: number; y: number }) => {
      const [u, v] = [(p.x + DOME.x) * scale, (p.y + DOME.y) * scale];
      return { x: x + u * Math.cos(turn) - v * Math.sin(turn), y: y + u * Math.sin(turn) + v * Math.cos(turn) };
    };
    PIECES.forEach((_, i) => this.shards.push({ ...at(middleOf(i)), vx: [-430, -270, 290, 450][i]!, vy: [-430, -640, -660, -450][i]!, turn, spin: [-5, -7, 8, 6][i]!, piece: i, size: scale, floor: 0, down: false }));
    for (let i = 0; i < 44; i++) {
      const a = Math.PI * (1 + Math.random()), r = DOME.r * (0.5 + Math.random() * 0.5), fast = 130 + Math.random() * 430;
      this.shards.push({ ...at({ x: Math.cos(a) * r, y: Math.sin(a) * r }), vx: Math.cos(a) * fast, vy: Math.sin(a) * fast - 90, turn: a, spin: (Math.random() - 0.5) * 24, piece: null, size: 3 + Math.random() * 6, floor: SAND - 6 + Math.random() * 90, down: false });
    }
  }

  private bounceOut(x: number, i: number) {
    const pup = new PupView(this, { color: i, ...(i === TINY && { specials: ["baby" as const] }) }, CREW_SIZE, false, "none");
    pup.voice = i * 5 + 2;
    this.crew[i] = pup;
    const under = HEAD_FIRST.includes(i);
    sound.boing();
    const from = { x: REST.x + THROWN[i]!, y: REST.y - 50 };
    const to = under ? SAND - 5 : FLOOR;
    pup.setDizzy(!under);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 1050 + (i % 3) * 90,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        pup.tilt(t * Math.PI * (under ? 3 : 2) * (x < REST.x ? -1 : 1));
        pup.moveTo(from.x + (x - from.x) * t, from.y + (to - from.y) * t - Math.sin(t * Math.PI) * (250 + (i % 3) * 45));
      },
      onComplete: () => {
        sound.flop();
        for (let n = 0; n < 6; n++) this.puff({ x, y: SAND }, 0xecc07c, 16, 700, 70);
        if (!under) return pup.sitWith({ x, y: FLOOR });
        pup.plant({ x, y: to });
        // The sand its head is in
        this.heaps[i] = this.add.graphics().setDepth(7).fillStyle(0x6e3630).fillEllipse(x, SAND + 5, 44, 17).fillStyle(0x935142).fillEllipse(x, SAND - 1, 27, 6);
      },
    });
  }

  /** On to its feet, with its back to us because it looks at the ship. */
  private getUp(i: number) {
    const pup = this.crew[i]!;
    const x = SPOTS[i]!;
    const stand = () => {
      pup.stand({ type: "platform", x, y: SAND + 10, width: 200, height: 20 });
      pup.moveTo(x, SAND - PUP.RADIUS - PUP.LIFT);
      this.time.delayedCall(260, () => pup.make("back"));
    };
    if (!HEAD_FIRST.includes(i)) {
      pup.comeTo(false);
      return stand();
    }
    // Out of the sand with a pop, and the right way up
    sound.pop();
    pup.unplant();
    for (let n = 0; n < 6; n++) this.puff({ x, y: SAND }, 0xecc07c, 14, 600, 80);
    const side = x < REST.x ? 1 : -1;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 420,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        pup.tilt(Math.PI * (1 - t) * side);
        pup.moveTo(x, SAND - 5 + (FLOOR - SAND + 5) * t - Math.sin(t * Math.PI) * 38);
      },
      onComplete: () => {
        this.heaps[i]?.destroy();
        stand();
      },
    });
  }

  /** The other way round: their faces, from where the ship lies. */
  private async lookBack() {
    this.crew.forEach((pup) => pup.destroy());
    this.lens.zoom = 1;
    this.ship.shown = false;
    this.ship.smoke = 0;
    this.shards = [];
    this.clearAir();
    drawLookBack(this.add.graphics().setDepth(1), this.add.graphics().setDepth(7));
    this.crew = FACES.map(({ x, y, how }, i) => {
      const size = CLOSE * (i === TINY ? 0.74 : 1);
      const pup = new PupView(this, { color: i, ...(i === TINY && { specials: ["baby" as const] }) }, CLOSE, false, "none");
      pup.voice = i * 5 + 2;
      pup.stand({ type: "platform", x, y: y + 10, width: 400, height: 20 });
      pup.moveTo(x, y - STAND * size);
      pup.setDepth(4 + y / 1000);
      if (how === "hide") pup.feel("hide", 700, true);
      else {
        pup.make(how);
        // Sad ones hang their heads, and the others are stiff with worry
        const sad = how === "sad";
        this.tweens.addCounter({ from: -1, to: 1, duration: sad ? 1500 : 90, yoyo: true, repeat: -1, ease: "Sine.inOut", onUpdate: (tween) => pup.tilt((tween.getValue() ?? 0) * (sad ? 0.07 : 0.012)) });
      }
      return pup;
    });
    for (const [i, ms] of [[1, 500], [2, 900], [TINY, 700]] as const) {
      await this.wait(ms);
      this.crew[i]!.sigh();
    }
    await this.wait(1900);
  }

  /** What to look for, before setting off. */
  private mission() {
    this.endControls();
    const [cx, cy] = [WIDTH / 2, 370];
    const { all, of } = shipParts();
    const g = this.add.graphics();
    g.fillStyle(0x17103a, 0.94).fillRoundedRect(-250, -190, 500, 380, 22);
    g.lineStyle(3.5, 0xecc07c).strokeRoundedRect(-250, -190, 500, 380, 22);
    const box = this.add.container(cx, cy, [g, label(this, 0, -150, `Find the ${all} ship parts`, 34, "#ffe27a")]).setDepth(35);
    PART_IDS.forEach((id, i) => {
      const at = { x: ((i % 5) - 2) * 92, y: i < 5 ? -76 : 18 };
      const icon = this.add.graphics(at);
      drawPart(icon, id);
      box.add([icon, partName(this, at.x, at.y + 25, of(id).all > 1 ? `${of(id).all}\u00a0x ${PARTS[id].name}` : PARTS[id].name, 86, "#ffe6cc")]);
      this.tweens.add({ targets: icon, scale: { from: 0, to: 1 }, duration: 260, delay: 150 + i * 70, ease: "Back.out" });
    });
    box.add(button(this, 0, 130, 210, 58, this.first ? "Let's go!" : "Done", () => this.leave(), true));
    this.tweens.add({ targets: box, scale: { from: 0.7, to: 1 }, duration: 260, ease: "Back.out" });
  }
}
