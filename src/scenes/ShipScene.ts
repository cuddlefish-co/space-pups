import type Phaser from "phaser";
import { crewRoles } from "../core/pupTypes.ts";
import { WORLD } from "../core/rules.ts";
import type { Vec } from "../core/types.ts";
import { Cutscene } from "./Cutscene.ts";
import { PUP_SIZE, PupView, goOutside } from "../view/PupView.ts";
import { BUTTON, COCKPIT, ESCAPE, HATCHES, NOSE, OUTLINE, drawBigShip, drawFire, drawMoon, drawRoadster, drawWheel, drawWreck } from "../view/bigShip.ts";
import { OPENINGS, CREW_WORLD, shipCrew, worlds } from "../view/library.ts";
import { useLook } from "../view/looks.ts";
import { portrait } from "../view/Roster.ts";
import { drawWholeSaucer } from "../view/saucer.ts";
import { sound } from "../view/sound.ts";
import { load, save } from "../view/storage.ts";
import { COLORS, button, label, setupCamera, starShape } from "../view/theme.ts";

const { WIDTH, HEIGHT } = WORLD;
/** How large the ship is drawn: with the pilots in close-up, and with all of it in view. */
const CLOSE = 5.4;
const SCALE = 0.62;
/** How fast the stars go by when all is well. */
const CRUISE = 1500;
/** How fast the ship comes at the car, a second. */
const CLOSING = 1800;
/** The top of the moon once the ship is down, and how large the moon is drawn at first. */
const MOON = 870;
const FAR = 0.2;
const RADIUS = 900;
/** How high up it is when it starts to fall, and how long that takes. */
const HIGH = 235;
const FALL = 10000;
/** Its angle when it touches down, and lying on its side at the end. */
const DIVE = -0.32;
const LYING = 0.13;
/** From the middle of the ship to its bent nose. */
const REACH = 340 * SCALE;
/** How high the moon is at some point across the screen. */
const ground = (x: number) => MOON + RADIUS - Math.sqrt(RADIUS ** 2 - (x - WIDTH / 2) ** 2);
/** Where the ship has to be for a place on it to show in the middle of the screen. */
const focus = ({ x, y }: Vec, scale: number) => ({ x: WIDTH / 2 - x * scale, y: 520 - y * scale, scale });
/** Where the saucers head for. */
const AWAY: Vec[] = [
  { x: 680, y: 700 }, { x: 420, y: -80 }, { x: -80, y: 860 }, { x: 690, y: 240 }, { x: 330, y: 1180 }, { x: 150, y: -80 },
  { x: 690, y: 960 }, { x: 560, y: -80 }, { x: -80, y: 640 }, { x: -80, y: 200 }, { x: 540, y: 1180 }, { x: 300, y: -80 },
];
/** Where the car is when the ship is still on its way to it. */
const ADRIFT: Vec = { x: -340, y: 330 };
/** Which ways the pups with rockets go, in turns from straight up. */
const LEAPS = [-0.55, 0.35, -0.95, 0.75, -0.2, 1.1, -0.75, 0.1, 0.55, -0.4];

/** How the big ship met a car, and its crew ended up all over Deep Space Nyan. Nobody is hurt: everyone gets off in time. */
export class ShipScene extends Cutscene {
  private ship = { x: 0, y: 0, scale: 1, turn: 0, shake: 0, smoke: 0, faces: 3, alarm: false, bent: false, shock: false, cover: 0, duck: 0, reach: 0, press: 0, peek: 0, idle: false, hatch: 0, escape: 0, legs: 0 };
  private car = { x: 0, y: 0, turn: 0, scale: 1, wrecked: false };
  /** What is in the middle of the picture, and how close up. */
  /** How far the picture has closed in on the cockpit, wherever that is, from 0 to 1. */
  private near = { cockpit: 0 };
  private lens = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 };
  /** The wheel that came off it. */
  private wheel = { x: -100, y: 0, turn: 0 };
  private rafts: Array<Vec & { size: number; turn: number; since: number }> = [];
  private leapers: Array<{ pup: PupView; vx: number; vy: number; age: number }> = [];
  private stars: Array<Vec & { far: number }> = [];
  /** How fast the stars go by, and how fast they rise as it falls. */
  private speed = CRUISE;
  private climb = 0;
  private engines = true;
  /** The moon: where its top is, how large it looks, and how fast its ground goes by, in turns of the moon. */
  private globe = { top: 0, scale: FAR, spin: 0 };
  /** Once it is down: where the nose is, and how far the ship is off the ground. */
  private down: { nose: number; lift: number } | null = null;
  private sky!: Phaser.GameObjects.Graphics;
  private art!: Phaser.GameObjects.Graphics;
  private small!: Phaser.GameObjects.Graphics;
  private moon!: Phaser.GameObjects.Graphics;

  constructor() {
    super("ShipScene");
  }

  init() {
    this.begin();
    this.ship = { ...focus(COCKPIT, CLOSE), turn: 0, shake: 0, smoke: 0, faces: 3, alarm: false, bent: false, shock: false, cover: 0, duck: 0, reach: 0, press: 0, peek: 0, idle: false, hatch: 0, escape: 0, legs: 0 };
    this.car = { ...ADRIFT, turn: -0.5, scale: 0.8, wrecked: false };
    this.lens = { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 };
    this.near = { cockpit: 0 };
    this.wheel = { x: -100, y: 0, turn: 0 };
    this.rafts = [];
    this.leapers = [];
    this.speed = CRUISE;
    this.climb = 0;
    this.engines = true;
    this.globe = { top: HEIGHT * 3, scale: FAR, spin: 0.9 };
    this.down = null;
    this.stars = Array.from({ length: 130 }, () => ({ x: Math.random() * WIDTH, y: Math.random() * HEIGHT, far: Math.random() ** 2 }));
  }

  create() {
    useLook(worlds().find(({ id }) => id === CREW_WORLD)!.look);
    setupCamera(this);
    this.sky = this.add.graphics().setDepth(0);
    this.moon = this.add.graphics({ x: WIDTH / 2, y: HEIGHT * 2 }).setDepth(1);
    drawMoon(this.moon);
    this.art = this.add.graphics().setDepth(2);
    this.small = this.add.graphics().setDepth(5);
    this.stage();
    this.first = !load(OPENINGS[CREW_WORLD]!.seen, false);
    save(OPENINGS[CREW_WORLD]!.seen, true);
    void this.play();
  }

  /** Where a place on the ship is on the screen. */
  private spot({ x, y }: Vec): Vec {
    const { ship } = this;
    const [cos, sin] = [Math.cos(ship.turn) * ship.scale, Math.sin(ship.turn) * ship.scale];
    return { x: ship.x + x * cos - y * sin, y: ship.y + x * sin + y * cos };
  }

  /** Where the ship has to be, tilted as it is, for a place on it to show in the middle of the screen. */
  private aim({ x, y }: Vec, scale: number) {
    const [cos, sin] = [Math.cos(this.ship.turn) * scale, Math.sin(this.ship.turn) * scale];
    return { x: WIDTH / 2 - x * cos + y * sin, y: 520 - x * sin - y * cos, scale };
  }

  protected draw(time: number, seconds: number) {
    const { ship, car, sky, art, small, globe, down } = this;
    const k = this.near.cockpit;
    const at = this.spot(COCKPIT);
    const lens = k ? { x: WIDTH / 2 + (at.x - WIDTH / 2) * k, y: HEIGHT / 2 + (at.y - HEIGHT / 2) * k, zoom: 7 ** k } : this.lens;
    const [left, up] = [WIDTH / 2 - lens.x * lens.zoom, HEIGHT / 2 - lens.y * lens.zoom];
    // From far away its ground hardly seems to move
    this.moon.setScale(globe.scale * lens.zoom).setPosition(left + (WIDTH / 2) * lens.zoom, up + (globe.top + RADIUS * globe.scale) * lens.zoom).setRotation(this.moon.rotation + globe.spin * globe.scale ** 2 * seconds);
    if (down) {
      ship.x = down.nose + REACH * Math.cos(ship.turn);
      const touch = this.settle();
      ship.y = touch.y - down.lift;
      // Dust flies up behind wherever it scrapes along
      if (globe.spin > 0.05 && down.lift < 12) for (let i = 0; i < 3; i++) this.puff({ x: touch.x + (Math.random() - 0.3) * 60, y: ground(touch.x) + 6 }, i % 2 ? 0xc3c5d6 : 0xe4e6f2, 16 + globe.spin * 16, 900, 90 + globe.spin * 160, globe.spin * 520);
    }
    sky.clear();
    for (const s of this.stars) {
      s.x = (s.x + this.speed * (0.12 + s.far) * seconds) % (WIDTH + 130);
      s.y = (s.y - this.climb * (0.12 + s.far) * seconds + HEIGHT) % HEIGHT;
      // Fast ones are drawn out into streaks
      const long = Math.max(0, this.speed * s.far * 0.05);
      sky.fillStyle(0xffffff, 0.3 + s.far * 0.6).fillRoundedRect(s.x - 20 - long, s.y, 1.6 + s.far * 1.6 + long, 1.6 + s.far * 1.6, 1);
    }

    for (const g of [art, small]) g.setScale(lens.zoom).setPosition(left, up);
    art.clear().save().translateCanvas(ship.x + Math.sin(time / 23) * ship.shake, ship.y + Math.cos(time / 19) * ship.shake).rotateCanvas(ship.turn).scaleCanvas(ship.scale, ship.scale);
    drawBigShip(art, time, ship);
    art.restore();

    small.clear().save().translateCanvas(car.x, car.y).rotateCanvas(car.turn).scaleCanvas(car.scale, car.scale);
    if (car.wrecked) drawWreck(small);
    else drawRoadster(small);
    small.restore();
    if (car.wrecked) {
      // Flames stand up whichever way it has turned
      // from between the wheels
      const under = 12 * car.scale;
      small.save().translateCanvas(car.x - Math.sin(car.turn) * under, car.y + Math.cos(car.turn) * under);
      drawFire(small, time, 48);
      small.restore();
      if (Math.random() < seconds * 14) this.puff({ x: car.x + (Math.random() - 0.5) * 24, y: car.y - 55 }, 0x5d566e, 11, 1300, 60);
      small.save().translateCanvas(this.wheel.x, this.wheel.y).rotateCanvas(this.wheel.turn).scaleCanvas(car.scale, car.scale);
      drawWheel(small);
      small.restore();
    }
    for (const r of this.rafts) {
      small.save().translateCanvas(r.x, r.y).rotateCanvas(r.turn).scaleCanvas(r.size, r.size);
      drawWholeSaucer(small, time + r.since);
      small.restore();
    }

    // The engines at the back, until they stop
    const close = ship.scale > 1 || lens.zoom !== 1;
    if (this.engines && !close) {
      const back = this.spot({ x: 425, y: (Math.random() - 0.5) * 260 });
      this.puff(back, Math.random() < 0.5 ? 0x9fd8ff : 0xffc58a, 20, 520, 60, 160);
    }
    if (!close && Math.random() < ship.smoke) this.puff(this.spot({ x: NOSE.x + 60 + Math.random() * 50, y: NOSE.y + (Math.random() - 0.5) * 60 }), 0xaaa6c0, 24, 1500, 50, this.speed * 0.8);

    this.leapers = this.leapers.filter((l) => {
      l.age += seconds;
      const push = 1 + l.age * 1.5;
      const [x, y] = [l.pup.x + l.vx * push * seconds, l.pup.y + l.vy * push * seconds];
      l.pup.fly({ x: l.vx, y: l.vy });
      l.pup.moveTo(x, y);
      // Tiny next to the ship, and larger as they come our way
      l.pup.setSize(Math.min(0.4, 0.12 + l.age * 0.16));
      if (Math.floor(l.age * 18) !== Math.floor((l.age - seconds) * 18)) l.pup.burn(true);
      const here = x > -60 && x < WIDTH + 60 && y > -60;
      if (!here) l.pup.destroy();
      return here;
    });
  }

  /** Where the middle of the ship has to be for it to rest on the moon, and where it touches. */
  private settle() {
    const { ship } = this;
    const [cos, sin] = [Math.cos(ship.turn) * SCALE, Math.sin(ship.turn) * SCALE];
    let best = { x: ship.x, y: Infinity };
    for (const p of OUTLINE) {
      const x = ship.x + p.x * cos - p.y * sin;
      const y = ground(x) - (p.x * sin + p.y * cos);
      if (y < best.y) best = { x, y };
    }
    // Dug in a little
    return { x: best.x, y: best.y + 12 };
  }

  /** A saucer comes out of one of the open hatches, towards us, and flies off. */
  private launchRaft(i: number) {
    const raft = { ...this.spot(HATCHES[i % 2]!), size: 0.15, turn: 0, since: i * 700 };
    this.rafts.push(raft);
    sound.pop();
    sound.hum(240 + i * 27, 520 + i * 40, 0.8);
    const to = AWAY[i]!;
    this.tweens.add({ targets: raft, size: 0.27, duration: 1300, ease: "Sine.inOut" });
    this.tweens.add({
      targets: raft, x: to.x, y: to.y, turn: (to.x < raft.x ? -1 : 1) * 0.25, delay: 420, duration: 2300, ease: "Quad.in",
      onComplete: () => (this.rafts = this.rafts.filter((r) => r !== raft)),
    });
  }

  /** A pup in a helmet leaves by the little door behind the cockpit, on two small rockets. */
  private leap(i: number) {
    const pup = new PupView(this, { color: i, special: "rocket" }, PUP_SIZE * 0.2, false, "none");
    pup.voice = i * 5 + 2;
    pup.setHelmet(true);
    const from = this.spot(ESCAPE);
    pup.moveTo(from.x, from.y);
    const way = LEAPS[i % LEAPS.length]! * 1.2 - Math.PI / 2;
    this.leapers.push({ pup, vx: Math.cos(way) * 150, vy: Math.sin(way) * 150, age: 0 });
    sound.hum(300, 700, 0.35);
    if (i % 2) pup.chirp({ pitch: 1.25, volume: 0.45 });
  }

  private async play() {
    const { ship, car } = this;
    // The three pilots at their controls, and then how much ship there is around them
    sound.hum(80, 95, 4);
    this.time.delayedCall(900, () => this.chorus(1.15));
    await this.move(ship, focus({ x: COCKPIT.x + 6, y: COCKPIT.y }, CLOSE * 0.9), 3400, "Linear");
    sound.hum(95, 125, 4.6);
    await this.move(ship, { x: 345, y: 440, scale: SCALE }, 4800, "Cubic.inOut");
    this.tweens.add({ targets: ship, y: 455, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    await this.wait(3800);

    // Nobody expects a car out here. First a good look at it, all alone
    const { lens } = this;
    this.tweens.add({ targets: car, turn: 0.05, duration: 4400, ease: "Linear" });
    this.tweens.add({ targets: this, speed: 40, duration: 1500 });
    await this.move(lens, { ...ADRIFT, zoom: 3.3 }, 1500, "Cubic.inOut");
    await this.wait(1700);
    // Nothing on the screen gives away that all of it moves to where they will meet, with the ship still a long way off
    this.tweens.killTweensOf(ship);
    Object.assign(ship, { x: 405, y: 440 });
    const nose = this.spot(NOSE);
    Object.assign(car, { x: nose.x - 52, y: nose.y - 4 });
    Object.assign(lens, { x: car.x, y: car.y });
    ship.x = 405 + CLOSING * 1.05;
    this.time.delayedCall(250, () => this.chorus(1.4));
    sound.hum(110, 420, 1.05);
    this.tweens.add({ targets: lens, x: WIDTH / 2, y: HEIGHT / 2, zoom: 1, duration: 700, ease: "Cubic.inOut" });
    // It comes out of nowhere: the two share the screen for about a quarter of a second
    await this.move(ship, { x: 405 }, 1050, "Linear");

    sound.thud();
    sound.clink();
    this.time.delayedCall(160, () => sound.honk());
    this.cameras.main.shake(420, 0.012);
    this.tweens.killTweensOf(ship);
    Object.assign(ship, { bent: true, shock: true, shake: 4, smoke: 0.3 });
    this.bang(nose);
    // It comes off much the worse
    car.wrecked = true;
    Object.assign(this.wheel, { x: car.x, y: car.y });
    this.tweens.add({ targets: this.wheel, x: -120, y: 700, turn: -10, duration: 1200 });
    this.tweens.add({ targets: car, x: -190, y: 90, turn: -7, duration: 1100, ease: "Sine.out" });
    this.tweens.add({ targets: this, speed: 1000, duration: 250 });
    await this.move(ship, { x: 412, y: 420, turn: 0.1 }, 450, "Back.out");
    ship.alarm = true;
    const siren = this.time.addEvent({ delay: 1500, startAt: 1450, loop: true, callback: () => sound.alarm() });
    await this.wait(500);
    await this.move(ship, this.aim({ x: COCKPIT.x + 2, y: COCKPIT.y }, CLOSE * 1.05), 1100);
    this.chorus(1.35);
    await this.wait(500);
    // One of them can't look, for a moment
    await this.move(ship, { cover: 1 }, 260, "Quad.out");
    await this.wait(1200);
    await this.move(ship, { cover: 0 }, 420);
    await this.wait(500);
    // The one at the back hits the button to abandon ship, seen from close by
    await this.move(ship, this.aim({ x: BUTTON.x + 9, y: BUTTON.y - 3 }, CLOSE * 2.9), 750, "Cubic.inOut");
    await this.wait(250);
    await this.move(ship, { reach: 1 }, 420, "Back.out");
    await this.wait(380);
    await this.move(ship, { press: 1 }, 110, "Quad.in");
    sound.thump();
    sound.clink();
    // A moment to take that in, and then all of the ship at once
    await this.wait(1800);
    await this.move(ship, { x: 350, y: 420, scale: SCALE }, 480, "Cubic.inOut");
    Object.assign(ship, { reach: 0, press: 0 });

    sound.door();
    await this.move(ship, { hatch: 1 }, 800);
    AWAY.forEach((_, i) => this.time.delayedCall(i * 470, () => this.launchRaft(i)));
    await this.wait(7600);

    // The engines give out a long way above the moon, but nothing slows it down
    this.engines = false;
    ship.shake = 4;
    ship.smoke = 0.6;
    sound.hum(260, 180, 2.6);
    await this.wait(1200);
    this.tweens.add({ targets: this, speed: 1700, climb: 200, duration: 3000 });
    this.globe.top = HEIGHT + 60;
    this.tweens.add({ targets: this.globe, top: HEIGHT - 150, duration: 3000, ease: "Sine.out" });
    await this.move(ship, { x: 330, y: HIGH, turn: -0.12 }, 3000);

    // The ground comes up faster and faster, and more of the crew get off. The pilots stay
    sound.door();
    this.tweens.add({ targets: ship, escape: 1, duration: 400 });
    sound.hum(420, 60, FALL / 1000);
    this.tweens.add({ targets: this, climb: 800, duration: FALL });
    this.tweens.add({ targets: this.globe, top: MOON, scale: 1, duration: FALL, ease: "Quad.in" });
    LEAPS.forEach((_, i) => this.time.delayedCall(600 + (i * (FALL - 4800)) / LEAPS.length, () => this.leap(i)));
    this.time.delayedCall(FALL - 2500, () => void this.brace());
    const from = { x: ship.x, y: ship.y, turn: ship.turn };
    Object.assign(ship, { x: 330, turn: DIVE });
    const { y } = this.settle();
    Object.assign(ship, from);
    this.tweens.add({ targets: ship, x: 330, turn: DIVE, duration: FALL });
    await this.move(ship, { y }, FALL, "Quad.in");

    // It hits the ground at full speed, skips once, and skids along on its nose
    const { globe } = this;
    const down = (this.down = { nose: 330 - REACH * Math.cos(DIVE), lift: 0 });
    const land = (force: number) => {
      sound.thud();
      this.cameras.main.shake(300 + force * 350, 0.018 * force);
      for (let i = 0; i < 50 * force; i++) this.puff({ x: down.nose + Math.random() * 240, y: MOON + 10 }, i % 3 ? 0xc3c5d6 : 0xe4e6f2, 38, 1100 + Math.random() * 900, 120 + Math.random() * 300, globe.spin * 300);
    };
    siren.remove();
    ship.alarm = false;
    ship.smoke = 0.25;
    globe.spin = 1.25;
    this.tweens.add({ targets: this, speed: 300, climb: 0, duration: 250 });
    land(1);
    await this.move(down, { lift: 62 }, 380, "Quad.out");
    await this.move(down, { lift: 0 }, 340, "Quad.in");
    land(0.8);
    sound.hum(120, 55, 3);
    this.tweens.add({ targets: this, speed: 0, duration: 4400 });
    this.tweens.add({ targets: globe, spin: 0.55, duration: 2600, ease: "Linear" });
    await this.move(ship, { turn: -0.5 }, 2600, "Sine.in");

    // The nose digs in, and the rest of it goes up until it all but stands on its point
    this.time.delayedCall(200, () => sound.hum(150, 420, 1.5));
    this.tweens.add({ targets: globe, spin: 0, duration: 1500, ease: "Quad.out" });
    await this.move(ship, { turn: -1.4, shake: 0 }, 1700, "Sine.out");
    await this.move(ship, { turn: -1.36 }, 600);

    // Then it rolls back onto its side in a cloud of dust, without a sound
    ship.smoke = 0;
    const dust = this.time.addEvent({ delay: 45, loop: true, callback: () => {
      const { x } = this.settle();
      for (const way of [-1, 1]) this.puff({ x: x + (Math.random() - 0.5) * 150, y: ground(x) + 8 }, way > 0 ? 0xc3c5d6 : 0xe4e6f2, 30, 1700, 110, way * 130);
      if (Math.random() < 0.4) this.puff(this.spot({ x: NOSE.x + 70, y: 0 }), 0x8d88a6, 26, 1900, 60);
    } });
    this.tweens.add({ targets: down, nose: 60, duration: 2400, ease: "Sine.inOut" });
    await this.move(ship, { turn: LYING }, 2400, "Sine.inOut");
    dust.remove();
    for (let i = 0; i < 46; i++) this.puff({ x: 40 + Math.random() * 520, y: MOON + 14 }, i % 3 ? 0xc3c5d6 : 0xe4e6f2, 40, 1500 + Math.random() * 900, 60 + Math.random() * 130, (Math.random() - 0.5) * 260);
    await this.wait(2100);
    // Closer: nobody to be seen, and then one head after another comes up for a careful look, and stays there
    await this.move(lens, { ...this.spot(COCKPIT), zoom: 5 }, 1300);
    await this.wait(600);
    ship.shock = false;
    await this.move(ship, { peek: 1 }, 5200, "Linear");
    await this.wait(1300);
    await this.move(lens, { x: WIDTH / 2, y: HEIGHT / 2, zoom: 1 }, 1300);
    await this.wait(300);

    // Now that it is far too late, it puts its landing legs down
    // slowly, with the beeping of a truck in reverse
    const beeps = this.time.addEvent({ delay: 900, startAt: 899, loop: true, callback: () => sound.reversing() });
    await this.move(ship, { legs: 1 }, 10000, "Linear");
    beeps.remove();
    await this.wait(1000);

    // The car turns up again, on its back, and its wheel rolls in after it
    Object.assign(car, { x: 445, y: -90, turn: Math.PI * 2.6, scale: 0.95 });
    this.tweens.add({ targets: car, turn: Math.PI + 0.1, duration: 950, ease: "Linear" });
    await this.move(car, { y: MOON + 122 }, 950, "Quad.in");
    sound.thump();
    for (let i = 0; i < 16; i++) this.puff({ x: car.x + (Math.random() - 0.5) * 130, y: MOON + 150 }, i % 3 ? 0xc3c5d6 : 0xe4e6f2, 16, 900, 70);
    await this.wait(700);
    Object.assign(this.wheel, { x: -30, y: MOON + 160, turn: 0 });
    await this.move(this.wheel, { x: 318, turn: 30 }, 1900, "Sine.out");
    sound.clink();
    await this.wait(500);
    this.mission();
  }

  /** Moments before they hit the ground, the pilots let go of everything and hide. */
  private async brace() {
    const { ship, near } = this;
    // So close up, the shaking would hide what they do
    this.tweens.add({ targets: ship, shake: 0.15, duration: 400 });
    await this.move(near, { cockpit: 1 }, 550, "Cubic.inOut");
    ship.idle = true;
    this.chorus(1.5);
    await this.move(ship, { duck: 1 }, 650, "Linear");
    await this.wait(650);
    this.tweens.add({ targets: ship, shake: 4, duration: 500 });
    await this.move(near, { cockpit: 0 }, 500, "Cubic.inOut");
  }

  /** Stars fly out of where they met. */
  private bang({ x, y }: Vec) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const star = this.add.graphics({ x, y }).setDepth(7).fillStyle(i % 2 ? COLORS.STAR : 0xffffff);
      starShape(star, 0, 0, 11);
      this.tweens.add({ targets: star, x: x + Math.cos(a) * 150, y: y + Math.sin(a) * 150, angle: 200, alpha: 0, duration: 900, ease: "Cubic.out", onComplete: () => star.destroy() });
    }
  }

  /** Who to look for, before setting off: everyone but the pilots, sorted by what they do. */
  private mission() {
    this.endControls();
    goOutside(this, true);
    const [w, h, top] = [570, 816, 30];
    const g = this.add.graphics();
    g.fillStyle(0x17103a, 0.94).fillRoundedRect(-w / 2, 0, w, h, 22);
    g.lineStyle(3.5, COLORS.SLIME).strokeRoundedRect(-w / 2, 0, w, h, 22);
    const box = this.add.container(WIDTH / 2, top, [g, label(this, 0, 36, "Recover the Ship's Crew", 38, "#a6ee6c")]).setDepth(35);
    // Heavy pups are the widest
    const rows = [[0], [1, 3], [5, 4], [2]];
    const roles = crewRoles(shipCrew().all);
    let order = 0;
    rows.forEach((row, r) => {
      let left = -275;
      for (const i of row) {
        const { name, kinds, collared } = roles[i]!;
        const cell = row.length > 1 ? 272.5 : 550;
        // The regular ones stand in two rows, and take twice the room
        const tall = i ? 125 : 255;
        const [x, y] = [left + cell / 2, 66 + (i ? (r + 1) * 130 : 0)];
        left += cell + 5;
        g.fillStyle(0x2b2160, 0.9).fillRoundedRect(x - cell / 2, y, cell, tall, 14);
        // Those with nothing special about them need no name
        if (i) box.add(label(this, x, y + 110, name, 17, "#ffe6cc", false));
        const first = i ? kinds.length : Math.ceil(kinds.length / 2);
        const gap = Math.min(92, (cell - 6) / first);
        const size = PUP_SIZE * 2.55 * Math.min(1, Math.max(0.8, gap / 78));
        kinds.forEach((kind, n) => {
          const [at, of, line] = n < first ? [n, first, 0] : [n - first, kinds.length - first, 1];
          const [px, py] = [WIDTH / 2 + x + (at - (of - 1) / 2) * gap, top + y + (i ? 40 : 52 + line * 122)];
          this.time.delayedCall(260 + order++ * 45, () => portrait(this, kind, px, py, size, 36, collared).hello());
        });
      }
    });
    box.add(button(this, 0, h - 51, 210, 52, this.first ? "Let's go!" : "Done", () => this.leave(), true));
    this.tweens.add({ targets: box, scale: { from: 0.85, to: 1 }, duration: 220, ease: "Back.out" });
  }
}
