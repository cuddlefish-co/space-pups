import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { difficultyOf } from "../core/difficulty.ts";
import { crewRoles } from "../core/pupTypes.ts";
import { PUP_SIZE, type PupView, goOutside } from "../view/PupView.ts";
import { portrait } from "../view/Roster.ts";
import { drawLogo } from "../view/logo.ts";
import { drawBigShip } from "../view/bigShip.ts";
import { drawPlanet } from "../view/nyan.ts";
import { playMusic } from "../view/music.ts";
import { sound } from "../view/sound.ts";
import { bestStars, dust, load, totalStars } from "../view/storage.ts";
import { dustLabel } from "../view/ItemCard.ts";
import { PARTS, PART_IDS } from "../core/parts.ts";
import { TOOLS, devMode } from "../view/testing.ts";
import { CRASH_WORLD, CREW_WORLD, DIVE_WORLD, SINK_WORLD, OPENINGS, type WorldEntries, entries, lockedBy, shipCrew, shipParts, worlds } from "../view/library.ts";
import { drawPart, partName } from "../view/parts.ts";
import { drawBackdrop, drawCard, look, matchPage, plainColor, useLook } from "../view/looks.ts";
import type { Trek } from "../view/trek.ts";
import { drawFog } from "../view/fog.ts";
import { padlock } from "../view/icons.ts";
import { COLORS, button, label, setupCamera, starShape } from "../view/theme.ts";

/** The levels are one column down the right side, so the world shows on the left. */
const LIST = { x: 456, width: 262, card: 60, gap: 98, top: 156, bottom: 1084 };
/** From back to front, all behind the buttons and the words: the levels, and the top of the page that they slide out from under. */
const DEPTH = { list: -3, head: -2 };
/** How much further up than its last level the climb goes, to the saucer on the water and the beach behind it. */
const SURFACE = 400;
/** The colour of the top of a zone's page. */
const HEAD = 0x17173f;
/** A place on the map of the zones: its picture, with a strip for the words under it. */
const PLACE = { width: 256, picture: 142, words: 54 };
/** The whole picture of a zone, of which only the left part shows, from `up` below its top. */
const PICTURE = { width: 530, height: 166, up: 10 };
/** Where each zone is on the map. One without a place here gets a small button under it. */
const MAP: Record<string, { x: number; y: number }> = { space: { x: 300, y: 304 }, desert: { x: 154, y: 570 }, ocean: { x: 446, y: 570 }, jungle: { x: 300, y: 850 } };
/** The paths between them. All the saucers left the big ship at the same moment, so each has its own path from there, and none leads on to another. Each leaves from one side of the first zone and comes in at a side of the second, bending on the way. */
type Side = "left" | "right" | "top" | "bottom";
const PATHS: Array<[from: string, out: Side, to: string, into: Side]> = [
  ["space", "left", "desert", "top"], ["space", "right", "ocean", "top"], ["space", "bottom", "jungle", "top"],
];
/** How many levels after the last one that opened are on the list already, without their names. */
const AHEAD = 2;
/** How far a press can move and still be a tap. */
const TAP = 12;
/** Where the player left each world's list. */
const scrolled = new Map<string, number>();
/** Browsers only allow sound after a tap, so the game opens on a title screen. */
let started = false;
/** The world whose levels are showing, or null for the list of worlds. */
let showing: string | null = null;

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  /** Comes back to the world last shown, unless it is asked for the list of worlds, for one of them, or for the title screen. */
  create({ index = false, splash = false, cleared = false, zone }: { index?: boolean; splash?: boolean; cleared?: boolean; zone?: string } = {}) {
    setupCamera(this);
    if (splash) started = false;
    if (index || splash) showing = null;
    if (zone) return this.open(zone);
    // A zone with no levels yet isn't listed
    const all = worlds().filter(({ entries }) => entries.length);
    const world = started ? all.find(({ id }) => id === showing) : undefined;
    useLook(world?.look);
    // Most worlds bring a page that moves along with their levels, which go up it or down it
    const lost = world ? world.entries.findIndex(({ file }) => !bestStars(file.name)) : -1;
    const levels = world && { gap: LIST.gap, count: world.entries.length, next: lost < 0 ? world.entries.length : lost };
    const climb = levels && look().climb?.(this, (levels.count - 1) * LIST.gap, levels.count, levels.next);
    const trek = levels && look().trek?.(this, levels);
    const moves = climb || !!trek;
    // How many levels the player has got through, up to the last one that is won. In dev mode nothing is a secret
    const past = !world ? 0 : devMode() ? world.entries.length : world.entries.reduce((far, { file }, i) => (bestStars(file.name) ? i + 1 : far), 0);
    const secret = !!world && past < world.entries.length;
    // What is next to a level only shows once that level is won
    const fog = levels && moves && secret ? drawFog(this, (climb ? levels.count - 1 - past : past) * LIST.gap + (climb ? LIST.gap : -LIST.gap) / 2, !!climb) : undefined;
    const match = (top: number, colors: [number, number]) => matchPage(this, fog?.(top, colors) ?? colors, HEAD);
    if (!moves) drawBackdrop(this, { plain: !world });
    if (world && !moves) matchPage(this, look().sky, HEAD);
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
      label(this, cx, WORLD.HEIGHT - 28, `v${import.meta.env.VERSION}`, 18, "#e6ecff", false).setAlpha(0.8);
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
    this.drawTop();
    if (!world) {
      drawLogo(this, cx, 142, 470, { lines: ["SPACE PUPS"] });
      return this.drawWorlds(all);
    }
    playMusic(look().theme);
    const head = this.add.graphics().setDepth(DEPTH.head).fillStyle(0x000000, 0.22).fillRect(0, LIST.top, WORLD.WIDTH, 7);
    head.fillStyle(HEAD).fillRect(0, 0, WORLD.WIDTH, LIST.top).fillStyle(COLORS.SLIME).fillRect(0, LIST.top - 4, WORLD.WIDTH, 4);
    label(this, cx, 98, world.name, 36, "#ffe6cc").setStroke("#0a0a1e", 6);
    const total = world.entries.reduce((sum, { file }) => sum + bestStars(file.name), 0);
    label(this, cx, 131, `Zone ${all.indexOf(world) + 1}:  ${total} of ${world.entries.length * 3} stars`, 16, "#e6ecff").setStroke("#0a0a1e", 4);

    const first = entries().findIndex((e) => e.world === world.id);
    // One after the other: a level opens once the one before it has been won, with any number of stars
    const won = (i: number) => bestStars(world.entries[i]!.file.name) > 0;
    const open = (i: number) => i === 0 || won(i - 1) || won(i) || devMode();
    const next = world.entries.findIndex((_, i) => !won(i));
    const play = (index: number) => this.scene.start("GameScene", { index });
    // There the levels are on the left, over the land, with the sea beside them
    const listX = climb ? WORLD.WIDTH - LIST.x : LIST.x;
    if (world.id === DIVE_WORLD || world.id === SINK_WORLD) button(this, climb ? (listX + LIST.width / 2 + WORLD.WIDTH) / 2 : (LIST.x - LIST.width / 2) / 2, 1048, 210, 46, "Watch Opening", () => this.scene.start(OPENINGS[world.id]!.scene));
    if (climb && (world.entries.every((_, i) => won(i)) || devMode())) button(this, (listX + LIST.width / 2 + WORLD.WIDTH) / 2, 992, 210, 46, "Watch Ending", () => this.scene.start("SurfaceScene"));
    /** How many levels are on the list. */
    const listed = Math.min(world.entries.length, past + 1 + AHEAD);
    const list = this.add.container(listX, 0).setDepth(DEPTH.list);
    /** How many cards are above a level's. */
    const rowOf = (i: number) => (climb ? world.entries.length - 1 - i : i);
    // Once all are won, a page that moves opens where its way ends, and any other at the top
    const here = next >= 0 ? rowOf(next) : trek ? Infinity : 0;
    /** The list of what was found, and its buttons. */
    let side: { move(top: number): void } | undefined;
    // A page that moves always opens at the level that is next, also after some were won in a row
    const slide = this.listScroll(moves ? `${world.id} ${next}` : world.id, climb ? [rowOf(listed - 1), world.entries.length] : [0, listed], here, climb && !secret ? SURFACE : 0, secret ? 0 : trek?.below ?? 0, (y) => {
      list.y = LIST.top + LIST.gap / 2 - y;
      if (climb) match(list.y, climb(list.y));
      if (trek) {
        match(list.y, trek.move(list.y));
        side?.move(list.y);
      }
      // Cards out of sight can't be tapped either. They go in under the top of the page, and off the end of the screen
      (list.list as Phaser.GameObjects.Container[]).forEach((c) => c.setVisible(list.y + c.y > LIST.top - LIST.card && list.y + c.y < WORLD.HEIGHT + LIST.card));
    });
    world.entries.slice(0, listed).forEach(({ file: level, draft }, i) => {
      const { width, card } = LIST;
      const dark = i === next;
      const row = open(i)
        ? button(this, 0, rowOf(i) * LIST.gap, width, card, `${i + 1}`, () => slide.tapped() && play(first + i), dark)
        : this.add.container(0, rowOf(i) * LIST.gap, [this.add.graphics().fillStyle(0x17173f, 0.92).fillRoundedRect(-width / 2, -card / 2, width, card, 12), label(this, 0, 0, `${i + 1}`, 28, "#7777aa")]);
      const number = (row.getData("caption") ?? row.list[1]) as Phaser.GameObjects.Text;
      number.setFontSize(32).setX(33 - width / 2);
      const name = label(this, 64 - width / 2, -11, open(i) ? level.name : "???", 18, dark ? "#24140c" : open(i) ? "#ffffff" : "#b4b4d6", false).setOrigin(0, 0.5);
      row.add(name.setScale(Math.min(1, (width - 76) / name.width)));
      const stars = bestStars(level.name);
      const g = this.add.graphics();
      for (let s = 0; s < 3; s++) {
        g.fillStyle(s < stars ? COLORS.STAR : 0x000000, s < stars ? 1 : 0.28);
        starShape(g, 74 - width / 2 + s * 23, 13, 9);
      }
      row.add(g);
      const note = [...(draft ? ["mine"] : []), ...(devMode() ? [difficultyOf(level)] : []), ...(open(i) ? [] : ["Locked"])].join("  ");
      if (note) row.add(label(this, width / 2 - 14, 14, note, 13, dark ? "#24140c" : "#a6ee6c").setOrigin(1, 0.5));
      list.add(row);
    });
    if (world.id === CREW_WORLD) side = this.drawCrew(slide.tapped, trek);
    if (world.id === CRASH_WORLD) side = this.drawParts(slide.tapped, trek);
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

  /** A map with each world that is open, and in a single colour the next one once it is near. Nothing gives away that there are more: a path only shows when both its ends do. */
  private drawWorlds(every: WorldEntries[]) {
    playMusic("theme");
    const all = every.filter(({ id }) => lockedBy(every, id)?.shown ?? true);
    this.drawPaths((id) => (all.some((w) => w.id === id) ? (lockedBy(every, id) ? "near" : "open") : null));
    const { width, picture, words } = PLACE;
    const tall = picture + words;
    const others = all.filter(({ id }) => !MAP[id]);
    all.forEach((world) => {
      const lock = lockedBy(every, world.id);
      const number = every.indexOf(world) + 1;
      const spot = MAP[world.id];
      if (!spot) {
        const row = button(this, (WORLD.WIDTH * (others.indexOf(world) + 0.5)) / others.length, 1014, Math.min(200, WORLD.WIDTH / others.length - 12), 38, world.name, () => lock || this.open(world.id));
        return row.setAlpha(lock ? 0.5 : 1);
      }
      const { x, y } = spot;
      const [left, top] = [x - width / 2, y - tall / 2];
      useLook(world.look);
      if (lock) this.add.graphics().fillStyle(plainColor()).fillRoundedRect(left, top, width, tall, 24);
      else {
        // The left half of the picture is the half with something in it
        const mask = this.make.graphics({}, false).fillStyle(0xffffff).fillRoundedRect(left, top, width, tall, 24).createGeometryMask();
        this.add.graphics().fillStyle(0x17173f).fillRect(left, top, width, tall).setMask(mask);
        drawCard(this, left + PICTURE.width / 2, top + PICTURE.height / 2 - PICTURE.up, PICTURE.width, PICTURE.height).setMask(mask);
        this.add.graphics().fillStyle(0x17173f).fillRect(left, top + picture, width, words).fillRect(left + width, top - 20, PICTURE.width, tall + 40).setMask(mask);
      }
      this.add.graphics().lineStyle(4, lock ? 0xc4c4e4 : COLORS.SLIME, lock ? 0.5 : 1).strokeRoundedRect(left, top, width, tall, 24);
      const won = world.entries.reduce((sum, { file }) => sum + bestStars(file.name), 0);
      const name = label(this, x, top + picture + 18, world.name, 24, lock ? "#e6e6fa" : "#ffe6cc");
      name.setScale(Math.min(1, (width - 24) / name.width));
      const note = lock ? `Win ${lock.more} more ${lock.more === 1 ? "star" : "stars"} to open` : `Zone ${number}:  ${won} of ${world.entries.length * 3} stars`;
      label(this, x, top + picture + 40, note, 14, lock ? "#e6e6fa" : "#a6ee6c", false);
      if (lock) return padlock(this.add.graphics({ x, y: top + picture / 2 }));
      this.add.zone(x, y, width, tall).setInteractive({ useHandCursor: true }).on("pointerup", () => this.open(world.id));
    });
    useLook();
    if (TOOLS) {
      button(this, WORLD.WIDTH / 2 - 192, 1068, 180, 48, "Level builder", () => this.scene.start("BuilderScene"));
      button(this, WORLD.WIDTH / 2 + 192, 1068, 180, 48, "Gallery", () => this.scene.start("GalleryScene"));
    }
  }

  /** Drops of slime along each path whose ends both show, faint towards a zone that isn't open yet. */
  private drawPaths(state: (id: string) => "open" | "near" | null) {
    const g = this.add.graphics();
    const [w, h] = [PLACE.width / 2, (PLACE.picture + PLACE.words) / 2];
    const away: Record<Side, [number, number]> = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
    for (const [from, out, to, into] of PATHS) {
      const ends = [state(from), state(to)];
      if (ends.includes(null)) continue;
      const [a, b] = ([[from, out], [to, into]] as const).map(([id, side]) => {
        const [dx, dy] = away[side];
        const at = { x: MAP[id]!.x + dx * w, y: MAP[id]!.y + dy * h };
        return { at, bend: new Phaser.Math.Vector2(at.x + dx * 78, at.y + dy * 78) };
      }) as [{ at: { x: number; y: number }; bend: Phaser.Math.Vector2 }, { at: { x: number; y: number }; bend: Phaser.Math.Vector2 }];
      const path = new Phaser.Curves.CubicBezier(new Phaser.Math.Vector2(a.at.x, a.at.y), a.bend, b.bend, new Phaser.Math.Vector2(b.at.x, b.at.y));
      const near = ends.includes("near");
      const drops = path.getSpacedPoints(Math.round(path.getLength() / 17)).slice(1, -1);
      drops.forEach(({ x, y }, i) => g.fillStyle(near ? 0xc4c4e4 : COLORS.SLIME, near ? 0.45 : 1).fillCircle(x, y, near ? 3 : i % 2 ? 3.5 : 5.5));
    }
  }

  /** Lets the list be dragged, flicked and scrolled with a wheel, from the first of its `rows` up to the second, and `above` and `below` that. `show` is told how far down it is. */
  private listScroll(world: string, [first, end]: [number, number], next: number, above: number, below: number, show: (y: number) => void) {
    const { top, bottom, gap } = LIST;
    const tall = bottom - top;
    const most = Math.max(0, end * gap - tall + below);
    const least = Math.min(first * gap - above, most);
    const bar = this.add.graphics();
    let y = 0;
    let speed = 0;
    let press: { from: number; y: number; moved: boolean } | null = null;
    let tap = true;
    const move = (to: number) => {
      y = Phaser.Math.Clamp(to, least, most);
      scrolled.set(world, y);
      show(y);
      bar.clear();
      if (most <= least) return;
      const long = (tall * tall) / (tall + most - least);
      bar.fillStyle(0xffffff, 0.14).fillRoundedRect(WORLD.WIDTH - 9, top, 4, tall, 2);
      bar.fillStyle(COLORS.SLIME).fillRoundedRect(WORLD.WIDTH - 10, top + ((tall - long) * (y - least)) / (most - least), 6, long, 3);
    };
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      speed = 0;
      tap = p.worldY >= top;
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

  /** The list of what was found in a world, and the buttons for its two stories. It moves with the page if that has a place for it, and otherwise it stays on the screen. */
  private sideOf(tapped: () => boolean, page: Pick<Trek, "panel" | "opening" | "ending">, moves: boolean, scenes: { opening: string; ending: string | false }, fill: (x: number, from: number, add: <T extends Phaser.GameObjects.GameObject>(one: T) => T, pups: PupView[]) => void) {
    const cx = (LIST.x - LIST.width / 2) / 2;
    const all = this.add.container(0, 0).setDepth(DEPTH.list);
    const pups: PupView[] = [];
    const add = <T extends Phaser.GameObjects.GameObject>(one: T) => {
      all.add(one);
      return one;
    };
    fill(cx, page.panel, add, pups);
    const go = (x: number, y: number, text: string, scene: string) => add(button(this, x, y, 210, 46, text, () => (!moves || tapped()) && this.scene.start(scene)));
    go(cx, page.opening, "Watch Opening", scenes.opening);
    if (scenes.ending) go(page.ending.x, page.ending.y, "Watch Ending", scenes.ending);
    let was = 0;
    return {
      move: (top: number) => {
        all.setY(top);
        const on = top + page.panel > -400 && top + page.panel < WORLD.HEIGHT + 60;
        for (const pup of pups) {
          pup.setVisible(on);
          if (on) pup.carry(top - was);
        }
        if (on) was = top;
      },
    };
  }

  /** The pieces of the ship: the ones brought back, and faint shapes for the ones still out there. */
  private drawParts(tapped: () => boolean, trek?: Trek) {
    const { found, all, of } = shipParts();
    const whole = found >= all;
    const place = trek ?? { panel: LIST.top + 10, opening: LIST.top + 440, ending: { x: (LIST.x - LIST.width / 2) / 2, y: LIST.top + 500 } };
    return this.sideOf(tapped, place, !!trek, { opening: "StoryScene", ending: (whole || devMode()) && "RepairScene" }, (cx, top, add) => {
      const back = add(this.add.graphics()).fillStyle(0x17103a, trek ? 0.8 : 0.55).fillRoundedRect(cx - 138, top, 276, 390, 18);
      back.lineStyle(2, 0xecc07c, 0.45).strokeRoundedRect(cx - 138, top, 276, 390, 18);
      add(label(this, cx, top + 26, whole ? "Ship repaired!" : `Ship parts: ${found} of ${all}`, 25, "#ffe27a").setStroke("#0a0a1e", 5));
      // Three to a row, with the last one in the middle.
      PART_IDS.forEach((id, i) => {
        const x = cx + (i === PART_IDS.length - 1 ? 0 : (i % 3) - 1) * 88;
        const y = top + 86 + Math.floor(i / 3) * 83;
        const here = of(id);
        const has = here.found > 0;
        drawPart(add(this.add.graphics({ x, y }).setAlpha(has ? 1 : 0.2)), id);
        add(partName(this, x, y + 23, here.all > 1 ? `${PARTS[id].name} ${here.found}/${here.all}` : PARTS[id].name, i === PART_IDS.length - 1 ? 250 : 84, has ? "#ffe6cc" : "#a99bc0"));
      });
    });
  }

  /** Everyone from the big ship: the ones found, and faint faces for the ones still out there. */
  private drawCrew(tapped: () => boolean, trek?: Trek) {
    const { found, all, back } = shipCrew();
    const roles = crewRoles(all);
    const [wide, tall] = [70, 92];
    const height = 48 + 2 * tall;
    const place = trek ?? { panel: LIST.top + 20, opening: 1048, ending: { x: (LIST.x - LIST.width / 2) / 2, y: LIST.top + 60 + height } };
    return this.sideOf(tapped, place, !!trek, { opening: "ShipScene", ending: ((all > 0 && found >= all) || devMode()) && "ReturnScene" }, (cx, from, add, pups) => {
      const box = add(this.add.graphics()).fillStyle(0x17103a, trek ? 0.8 : 0.55).fillRoundedRect(cx - 147, from, 294, height, 18);
      box.lineStyle(2, COLORS.SLIME, 0.45).strokeRoundedRect(cx - 147, from, 294, height, 18);
      add(label(this, cx, from + 24, found >= all ? "Whole crew found!" : `Crew found: ${found} of ${all}`, 25, "#a6ee6c").setStroke("#0a0a1e", 5));
      goOutside(this, true);
      // One of each kind of pup on board, bright once the first of them is back
      roles.forEach(({ name, kinds, collared }, i) => {
        const [x, y] = [cx + ((i % 4) - 1.5) * wide, from + 44 + Math.floor(i / 4) * tall];
        const here = back(name);
        box.fillStyle(0x2b2160, 0.9).fillRoundedRect(x - wide / 2 + 2, y, wide - 4, tall - 4, 10);
        const pup = portrait(this, kinds[0]!, x, y + 26, PUP_SIZE * 1.45, DEPTH.list + 0.1, collared);
        pup.setLinked(here > 0);
        pups.push(pup);
        add(label(this, x, y + 62, name, 12, here ? "#ffe6cc" : "#a99bc0", false));
        add(label(this, x, y + 77, `${here}/${kinds.length}`, 15, here >= kinds.length ? "#a6ee6c" : "#ffffff", false));
      });
    });
  }

  /** The big ship on its way, too large to fit until the view draws back to show its tail, with a planet far behind it. */
  private drawFlight() {
    const { WIDTH, HEIGHT } = WORLD;
    const stars = Array.from({ length: 45 }, () => ({ x: Math.random(), y: Math.random() * HEIGHT, far: Math.random() ** 2 }));
    const sky = this.add.graphics();
    // It is drawn at its own place in the sky, so this moves it to 112, 868
    drawPlanet(this.add.graphics({ x: 112 - 150 * 0.62, y: 868 - 905 * 0.62 }).setScale(0.62).setAlpha(0.85));
    const ship = this.add.graphics();
    const from = this.time.now;
    const fly = (time: number) => {
      const s = (time - from) / 1000;
      sky.clear();
      for (const { x, y, far } of stars) {
        const long = 1.6 + far * 9;
        sky.fillStyle(0xffffff, 0.25 + far * 0.5).fillRoundedRect(((x + s * (0.02 + far * 0.16)) % 1) * (WIDTH + 30) - 20, y, long, 1.5 + far, 0.7);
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
