import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { crewRoles } from "../core/pupTypes.ts";
import { PUP_SIZE, goOutside } from "../view/PupView.ts";
import { portrait } from "../view/Roster.ts";
import { drawLogo } from "../view/logo.ts";
import { drawBigShip } from "../view/bigShip.ts";
import { drawCatAt, drawPlanet } from "../view/nyan.ts";
import { playMusic } from "../view/music.ts";
import { sound } from "../view/sound.ts";
import { bestStars, dust, load, totalStars } from "../view/storage.ts";
import { dustLabel } from "../view/ItemCard.ts";
import { PARTS, PART_IDS } from "../core/parts.ts";
import { TESTING, anyLevel } from "../view/testing.ts";
import { CRASH_WORLD, CREW_WORLD, DIVE_WORLD, OPENINGS, type WorldEntries, entries, foundParts, lockedBy, shipCrew, worlds } from "../view/library.ts";
import { drawPart } from "../view/parts.ts";
import { drawBackdrop, drawCard, look, useLook } from "../view/looks.ts";
import { COLORS, button, label, setupCamera, starShape } from "../view/theme.ts";

/** The levels are one column down the right side, so the world shows on the left. */
const LIST = { x: 456, width: 262, card: 60, gap: 98, top: 306, bottom: 1084 };
/** The cards of the worlds, one above the other. */
const CARD = { x: 300, width: 560, height: 176, top: 210, bottom: 1084 };
/** How far a press can move and still be a tap. */
const TAP = 12;
/** Where the player left each world's list. */
const scrolled = new Map<string, number>();
/** Browsers only allow sound after a tap, so the game opens on a title screen. */
let started = false;
/** The world whose levels are showing, or null for the list of worlds. */
let showing: string | null = null;

function padlock(g: Phaser.GameObjects.Graphics) {
  g.lineStyle(7, 0xc4c4e4).beginPath().arc(0, -10, 14, Math.PI, 0).strokePath().lineBetween(-14, -10, -14, 4).lineBetween(14, -10, 14, 4);
  g.fillStyle(0xe6e6fa).fillRoundedRect(-23, 0, 46, 34, 7);
  g.fillStyle(0x23235c).fillCircle(0, 14, 5).fillRect(-2, 14, 4, 11);
}

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  /** Comes back to the world last shown, unless it is asked for the list of worlds or for the title screen. */
  create({ index = false, splash = false, cleared = false }: { index?: boolean; splash?: boolean; cleared?: boolean } = {}) {
    setupCamera(this);
    if (splash) started = false;
    if (index || splash) showing = null;
    // An act with no levels yet isn't listed
    const all = worlds().filter(({ entries }) => entries.length);
    const world = started ? all.find(({ id }) => id === showing) : undefined;
    useLook(world?.look);
    drawBackdrop(this, { plain: !world });
    const cx = WORLD.WIDTH / 2;

    if (!started) {
      playMusic("themeMarch");
      this.drawFlight();
      drawLogo(this, cx, 250, 480);
      // Browsers keep it silent until the first tap, so that one starts the song and stays here to hear it
      const words = () => (sound.waiting ? "Tap for sound" : "Tap to start");
      const prompt = label(this, cx, 965, words(), 38);
      this.time.addEvent({ delay: 100, loop: true, callback: () => prompt.setText(words()) });
      this.tweens.add({ targets: prompt, alpha: 0.35, duration: 800, yoyo: true, repeat: -1 });
      if (cleared) label(this, cx, 918, "All progress deleted", 22, "#a6ee6c", false);
      // Only a whole click or tap on this page goes on: no keys, and no press that began somewhere else
      let pressed = false;
      this.input.on("pointerdown", () => (pressed = !sound.waiting));
      this.input.on("pointerup", () => {
        if (!pressed) return;
        started = true;
        this.scene.restart({});
      });
      return;
    }
    drawLogo(this, cx, 142, 470, { lines: ["SPACE PUPS"] });
    this.drawTop();
    if (!world) return this.drawWorlds(all);
    playMusic(look().theme);
    label(this, cx, 240, world.name, 40, "#ffe6cc").setStroke("#0a0a1e", 6);
    const total = world.entries.reduce((sum, { file }) => sum + bestStars(file.name), 0);
    label(this, cx, 277, `Act ${all.indexOf(world) + 1}:  ${total} of ${world.entries.length * 3} stars`, 16, "#e6ecff");

    const first = entries().findIndex((e) => e.world === world.id);
    // One after the other: a level opens once the one before it has been won, with any number of stars
    const won = (i: number) => bestStars(world.entries[i]!.file.name) > 0;
    const open = (i: number) => i === 0 || won(i - 1) || won(i) || anyLevel();
    const next = world.entries.findIndex((_, i) => !won(i));
    const play = (index: number) => this.scene.start("GameScene", { index });
    if (world.id === CREW_WORLD) this.drawCrew();
    if (world.id === CRASH_WORLD) this.drawParts();
    if (world.id === DIVE_WORLD) button(this, (LIST.x - LIST.width / 2) / 2, 1048, 210, 46, "Watch Opening", () => this.scene.start("DiveScene"));
    const list = this.add.container(LIST.x, 0);
    const slide = this.listScroll(world.id, world.entries.length, Math.max(0, next), (y) => {
      list.y = LIST.top + LIST.gap / 2 - y;
      // Cards out of sight can't be tapped either.
      (list.list as Phaser.GameObjects.Container[]).forEach((c) => c.setVisible(list.y + c.y > LIST.top - LIST.card / 2 && list.y + c.y < LIST.bottom + LIST.card / 2));
    });
    world.entries.forEach(({ file: level, draft }, i) => {
      const { width, card } = LIST;
      const dark = i === next;
      const row = open(i)
        ? button(this, 0, i * LIST.gap, width, card, `${i + 1}`, () => slide.tapped() && play(first + i), dark)
        : this.add.container(0, i * LIST.gap, [this.add.graphics().fillStyle(0x17173f, 0.92).fillRoundedRect(-width / 2, -card / 2, width, card, 12), label(this, 0, 0, `${i + 1}`, 28, "#7777aa")]);
      const number = (row.getData("caption") ?? row.list[1]) as Phaser.GameObjects.Text;
      number.setFontSize(32).setX(33 - width / 2);
      const name = label(this, 64 - width / 2, -11, level.name, 18, dark ? "#24140c" : open(i) ? "#ffffff" : "#b4b4d6", false).setOrigin(0, 0.5);
      row.add(name.setScale(Math.min(1, (width - 76) / name.width)));
      const stars = bestStars(level.name);
      const g = this.add.graphics();
      for (let s = 0; s < 3; s++) {
        g.fillStyle(s < stars ? COLORS.STAR : 0x000000, s < stars ? 1 : 0.28);
        starShape(g, 74 - width / 2 + s * 23, 13, 9);
      }
      row.add(g);
      const note = draft ? "mine" : open(i) ? "" : "Locked";
      if (note) row.add(label(this, width / 2 - 14, 14, note, 13, dark ? "#24140c" : "#a6ee6c").setOrigin(1, 0.5));
      list.add(row);
    });
    const hole = this.make.graphics({}, false).fillStyle(0xffffff).fillRect(0, LIST.top, WORLD.WIDTH, LIST.bottom - LIST.top);
    list.setMask(hole.createGeometryMask());
    slide.start();
  }

  private open(id: string | null) {
    showing = id;
    // Its story comes first, the first time
    const story = id === null ? undefined : OPENINGS[id];
    if (story && !load(story.seen, false)) this.scene.start(story.scene, {});
    else this.scene.restart({});
  }

  /** The one way back, what the player has, the shop and the settings. */
  private drawTop() {
    button(this, 58, 40, 92, 46, "Back", () => (showing === null ? this.scene.restart({ splash: true }) : this.open(null)));
    button(this, 385, 40, 106, 46, "Shop", () => this.scene.start("ShopScene"), true);
    dustLabel(this, 138, 41, `${dust()}`, 24);
    const total = this.add.graphics().fillStyle(COLORS.STAR);
    starShape(total, 222, 40, 11);
    label(this, 240, 41, `${totalStars()}`, 24, "#ffd700").setOrigin(0, 0.5);

    button(this, 516, 40, 136, 46, "Settings", () => this.scene.start("SettingsScene"));
  }

  /** One card for each world, in the order they open. */
  private drawWorlds(all: WorldEntries[]) {
    playMusic("theme");
    const { x, width, height, top, bottom } = CARD;
    // There is a button under them while the game is being made.
    const gap = Math.min(height + 18, (bottom - top - (TESTING ? 40 : 0)) / all.length);
    all.forEach((world, i) => {
      const y = top + gap * (i + 0.5);
      const tall = gap - 18;
      const lock = lockedBy(all, world.id);
      const shut = !!lock;
      useLook(world.look);
      this.add.graphics().fillStyle(look().sky[1]).fillRect(x - width / 2, y - tall / 2, width, tall);
      drawCard(this, x, y, width, tall).setAlpha(shut ? 0.3 : 1);
      const frame = this.add.graphics();
      // Darker behind the words
      frame.fillStyle(0x0a0a1e, 0.62).fillRect(x - 8, y - tall / 2, width / 2 + 8, tall);
      frame.lineStyle(4, shut ? 0x6666aa : COLORS.SLIME, shut ? 0.5 : 1).strokeRoundedRect(x - width / 2, y - tall / 2, width, tall, 6);
      const line = (down: number, text: string, size: number, color: string) =>
        label(this, x + 10, y + down, text, size, color, false).setOrigin(0, 0.5).setAlign("left").setWordWrapWidth(width / 2 - 22);
      line(-tall / 2 + 20, `Act ${i + 1}`, 15, shut ? "#a9a9cc" : "#a6ee6c");
      const name = label(this, x + 10, y - 20, world.name, 31, shut ? "#a9a9cc" : "#ffe6cc").setOrigin(0, 0.5);
      name.setScale(Math.min(1, (width / 2 - 22) / name.width));
      const won = world.entries.reduce((sum, { file }) => sum + bestStars(file.name), 0);
      if (lock) line(24, `Win ${lock.more} more ${lock.more === 1 ? "level" : "levels"} in ${lock.world.name} to open`, 16, "#c4c4e4");
      else line(18, `${won} of ${world.entries.length * 3} stars`, 17, "#ffffff");
      if (lock) padlock(this.add.graphics({ x: x - width / 4, y }));
      if (shut) return;
      this.add.zone(x, y, width, tall).setInteractive({ useHandCursor: true }).on("pointerup", () => this.open(world.id));
    });
    useLook();
    if (import.meta.env.DEV) {
      button(this, WORLD.WIDTH / 2 - 192, 1068, 180, 48, "Level builder", () => this.scene.start("BuilderScene"));
      button(this, WORLD.WIDTH / 2 + 192, 1068, 180, 48, "Gallery", () => this.scene.start("GalleryScene"));
    }
    if (TESTING) button(this, WORLD.WIDTH / 2, 1068, 180, 48, "Puzzle tests", () => this.scene.start("PuzzleScene"));
  }

  /** Lets the list be dragged, flicked and scrolled with a wheel. `show` is told how far down it is. */
  private listScroll(world: string, count: number, next: number, show: (y: number) => void) {
    const { top, bottom, gap } = LIST;
    const tall = bottom - top;
    const most = Math.max(0, count * gap - tall);
    const bar = this.add.graphics();
    let y = 0;
    let speed = 0;
    let press: { from: number; y: number; moved: boolean } | null = null;
    let tap = true;
    const move = (to: number) => {
      y = Phaser.Math.Clamp(to, 0, most);
      scrolled.set(world, y);
      show(y);
      bar.clear();
      if (!most) return;
      const long = (tall * tall) / (count * gap);
      bar.fillStyle(0xffffff, 0.14).fillRoundedRect(WORLD.WIDTH - 9, top, 4, tall, 2);
      bar.fillStyle(COLORS.SLIME).fillRoundedRect(WORLD.WIDTH - 10, top + ((tall - long) * y) / most, 6, long, 3);
    };
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      speed = 0;
      tap = p.worldY >= top && p.worldY <= bottom;
      press = tap ? { from: p.worldY, y, moved: false } : null;
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!press || !p.isDown) return;
      const by = press.from - p.worldY;
      if (Math.abs(by) > TAP) press.moved = true;
      if (!press.moved) return;
      tap = false;
      const was = y;
      move(press.y + by);
      speed = speed * 0.4 + (y - was) * 0.6;
    });
    const drop = () => (press = null);
    this.input.on("pointerup", drop);
    this.input.on("pointerupoutside", drop);
    this.input.on("wheel", (_p: unknown, _over: unknown, _dx: number, dy: number) => {
      speed = 0;
      move(y + dy * 0.8);
    });
    const glide = () => {
      if (press || Math.abs(speed) < 0.3) return;
      move(y + speed);
      speed *= 0.94;
    };
    this.events.on("update", glide);
    this.events.once("shutdown", () => this.events.off("update", glide));
    return {
      /** Whether the press that just ended was a tap on the list and not a drag. */
      tapped: () => tap,
      /** Go where the player left it, or to the next level to win. */
      start: () => move(scrolled.get(world) ?? next * gap - tall / 2 + gap),
    };
  }

  /** The pieces of the ship: the ones brought back, and faint shapes for the ones still out there. */
  private drawParts() {
    const cx = (LIST.x - LIST.width / 2) / 2;
    const found = foundParts();
    const whole = found.size >= PART_IDS.length;
    label(this, cx, 330, whole ? "Ship repaired!" : `Ship parts: ${found.size} of ${PART_IDS.length}`, 25, "#ffe27a").setStroke("#0a0a1e", 5);
    const back = this.add.graphics().fillStyle(0x17103a, 0.55).fillRoundedRect(cx - 138, 356, 276, 340, 18);
    back.lineStyle(2, 0xecc07c, 0.45).strokeRoundedRect(cx - 138, 356, 276, 340, 18);
    // Three to a row, with the last one in the middle.
    PART_IDS.forEach((id, i) => {
      const x = cx + (i === PART_IDS.length - 1 ? 0 : (i % 3) - 1) * 88;
      const y = 392 + Math.floor(i / 3) * 83;
      const has = found.has(id);
      drawPart(this.add.graphics({ x, y }).setAlpha(has ? 1 : 0.2), id);
      label(this, x, y + 32, PARTS[id].name, 12, has ? "#ffe6cc" : "#a99bc0", false);
    });
    button(this, cx, 736, 210, 46, "Watch Opening", () => this.scene.start("StoryScene"));
    if (whole || anyLevel()) button(this, cx, 796, 210, 46, "Watch Ending", () => this.scene.start("RepairScene"));
  }

  /** Everyone from the big ship: the ones found, and faint faces for the ones still out there. */
  private drawCrew() {
    const cx = (LIST.x - LIST.width / 2) / 2;
    const { found, all, back } = shipCrew();
    const roles = crewRoles(all);
    const [wide, tall] = [70, 92];
    const height = 48 + 2 * tall;
    const box = this.add.graphics().fillStyle(0x17103a, 0.55).fillRoundedRect(cx - 147, LIST.top, 294, height, 18);
    box.lineStyle(2, COLORS.SLIME, 0.45).strokeRoundedRect(cx - 147, LIST.top, 294, height, 18);
    label(this, cx, LIST.top + 24, found >= all ? "Whole crew found!" : `Crew found: ${found} of ${all}`, 25, "#a6ee6c").setStroke("#0a0a1e", 5);
    goOutside(this, true);
    // One of each kind of pup on board, bright once the first of them is back
    roles.forEach(({ name, kinds, collared }, i) => {
      const [x, y] = [cx + ((i % 4) - 1.5) * wide, LIST.top + 44 + Math.floor(i / 4) * tall];
      const here = back(name);
      box.fillStyle(0x2b2160, 0.9).fillRoundedRect(x - wide / 2 + 2, y, wide - 4, tall - 4, 10);
      portrait(this, kinds[0]!, x, y + 26, PUP_SIZE * 1.45, 1, collared).setLinked(here > 0);
      label(this, x, y + 62, name, 12, here ? "#ffe6cc" : "#a99bc0", false);
      label(this, x, y + 77, `${here}/${kinds.length}`, 15, here >= kinds.length ? "#a6ee6c" : "#ffffff", false);
    });
    button(this, cx, 1048, 210, 46, "Watch Opening", () => this.scene.start("ShipScene"));
    if ((all && found >= all) || anyLevel()) button(this, cx, LIST.top + height + 40, 210, 46, "Watch Ending", () => this.scene.start("ReturnScene"));
  }

  /** The big ship on its way, too large to fit until the view draws back to show its tail, with a planet and now and then a cat far behind it. */
  private drawFlight() {
    const { WIDTH, HEIGHT } = WORLD;
    const stars = Array.from({ length: 45 }, () => ({ x: Math.random(), y: Math.random() * HEIGHT, far: Math.random() ** 2 }));
    const sky = this.add.graphics();
    // It is drawn at its own place in the sky, so this moves it to 112, 868
    drawPlanet(this.add.graphics({ x: 112 - 150 * 0.62, y: 868 - 905 * 0.62 }).setScale(0.62).setAlpha(0.85));
    const cat = this.add.graphics();
    const ship = this.add.graphics();
    const from = this.time.now;
    const fly = (time: number) => {
      const s = (time - from) / 1000;
      sky.clear();
      for (const { x, y, far } of stars) {
        const long = 1.6 + far * 9;
        sky.fillStyle(0xffffff, 0.25 + far * 0.5).fillRoundedRect(((x + s * (0.02 + far * 0.16)) % 1) * (WIDTH + 30) - 20, y, long, 1.5 + far, 0.7);
      }
      // The cat takes 13 seconds to cross and is gone for 7, above the ship one time and below it the next
      cat.clear();
      const turn = s / 20 + 0.27;
      const across = ((turn % 1) * 20 - 7) / 13;
      if (across > 0) {
        const below = Math.floor(turn) % 2;
        const x = -50 + across * (WIDTH + 100);
        drawCatAt(cat, time, { x: below ? WIDTH - x : x, y: (below ? 905 : 458) + Math.sin(s * 0.7) * 16 });
      }
      // Every 14 seconds the view eases back until the whole ship fits, then in again
      const back = (0.5 - 0.5 * Math.cos((s / 14) * Math.PI * 2)) ** 1.4;
      ship.clear().setScale(0.8 - back * 0.19).setPosition(392 - back * 104 + Math.sin(s * 0.45) * 12, 693 + Math.sin(s * 0.9) * 9).setRotation(0.1 + Math.sin(s * 0.45) * 0.02);
      drawBigShip(ship, time);
    };
    fly(from);
    this.events.on("update", fly);
    this.events.once("shutdown", () => this.events.off("update", fly));
  }
}
