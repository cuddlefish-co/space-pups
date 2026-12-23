import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { PupView } from "../view/PupView.ts";
import { drawTentacle } from "../view/tentacle.ts";
import { sound } from "../view/sound.ts";
import { playMusic } from "../view/music.ts";
import { bestStars, dust, load, save, totalStars } from "../view/storage.ts";
import { dustLabel } from "../view/ItemCard.ts";
import { PARTS, PART_IDS } from "../core/parts.ts";
import { CRASH_WORLD, entries, foundParts, worlds } from "../view/library.ts";
import { drawPart } from "../view/parts.ts";
import { drawBackdrop, look, useLook } from "../view/looks.ts";
import { COLORS, button, gooTitle, label, setupCamera, starShape } from "../view/theme.ts";

const ALL_OPEN = true;
/** The levels are one column down the right side, so the world shows on the left. */
const LIST = { x: 456, width: 262, card: 60, gap: 74, top: 306, bottom: 1034 };
/** How far a press can move and still be a tap. */
const TAP = 12;
/** Where the player left each world's list. */
const scrolled = new Map<string, number>();
/** Browsers only allow sound after a tap, so the game opens on a title screen. */
let started = false;

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  create() {
    setupCamera(this);
    const all = worlds();
    const shown = started ? Math.min(load("world", 0), all.length - 1) : 0;
    const world = all[shown]!;
    useLook(world.look);
    drawBackdrop(this, started ? { fade: false, right: LIST.x - LIST.width / 2 - 6 } : { plain: true });
    const cx = WORLD.WIDTH / 2;

    if (!started) {
      gooTitle(this, cx, 300, "SPACE", 150);
      gooTitle(this, cx, 455, "PUPS", 170);
      this.drawPupLine(cx, 680);
      label(this, cx, 800, "Pups are asleep out there.\nLink tentacles and wake them up.", 27, "#d6dcff");
      const prompt = label(this, cx, 930, "Tap to start", 38);
      this.tweens.add({ targets: prompt, alpha: 0.35, duration: 800, yoyo: true, repeat: -1 });
      const begin = () => {
        started = true;
        this.scene.restart();
      };
      this.input.once("pointerup", begin);
      this.input.keyboard?.once("keydown", begin);
      return;
    }
    gooTitle(this, cx, 142, "SPACE PUPS", 84);
    const go = (by: number) => {
      save("world", (shown + by + all.length) % all.length);
      this.scene.restart();
    };
    label(this, cx, 240, world.name, 40, "#ffe6cc").setStroke("#0a0a1e", 6);
    const won = world.entries.reduce((sum, { file }) => sum + bestStars(file.name), 0);
    label(this, cx, 277, world.entries.length ? `World ${shown + 1} of ${all.length}, ${won} of ${world.entries.length * 3} stars` : "No levels yet. Build the first one.", 16, "#e6ecff");
    if (all.length > 1) {
      button(this, 52, 250, 76, 56, "Back", () => go(-1));
      button(this, WORLD.WIDTH - 52, 250, 76, 56, "Next", () => go(1));
    }
    playMusic(look().theme);

    // While the levels are still changing, all of them can be played. When this
    // is off, a level opens once the one before it has been won.
    const flat = entries();
    const first = flat.findIndex((e) => e.world === world.id);
    const open = (i: number) => ALL_OPEN || i === 0 || bestStars(world.entries[i - 1]!.file.name) > 0;
    const next = world.entries.findIndex(({ file }) => bestStars(file.name) === 0);
    // The story of the crash comes before the first level played there.
    const play = (index: number) =>
      world.id === CRASH_WORLD && !load("story", false) ? this.scene.start("StoryScene", { act: "crash", index }) : this.scene.start("GameScene", { index });
    if (world.id === CRASH_WORLD) this.drawParts();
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
        : this.add.container(0, i * LIST.gap, [this.add.graphics().fillStyle(0x23235c, 0.5).fillRoundedRect(-width / 2, -card / 2, width, card, 12), label(this, 0, 0, `${i + 1}`, 28, "#7777aa")]).setAlpha(0.7);
      const number = (row.getData("caption") ?? row.list[1]) as Phaser.GameObjects.Text;
      number.setFontSize(32).setX(33 - width / 2);
      const name = label(this, 64 - width / 2, -11, level.name, 18, dark ? "#24140c" : "#ffffff", false).setOrigin(0, 0.5);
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

    button(this, cx, 1068, 220, 48, "Level builder", () => this.scene.start("BuilderScene"));
    button(this, 72, 40, 116, 46, "Shop", () => this.scene.start("ShopScene"), true);
    dustLabel(this, 155, 41, `${dust()}`, 24);
    const total = this.add.graphics().fillStyle(COLORS.STAR);
    starShape(total, 232, 40, 11);
    label(this, 250, 41, `${totalStars()}`, 24, "#ffd700").setOrigin(0, 0.5);

    const soundText = () => (sound.muted ? "Sound: off" : "Sound: on");
    const mute = button(this, WORLD.WIDTH - 74, 40, 124, 46, soundText(), () => {
      sound.toggle();
      (mute.getData("caption") as Phaser.GameObjects.Text).setText(soundText());
    });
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
    button(this, cx, 736, 210, 46, "Watch the crash", () => this.scene.start("StoryScene", { act: "crash" }));
    if (whole) button(this, cx, 796, 210, 46, "Watch the take-off", () => this.scene.start("StoryScene", { act: "launch" }));
  }

  private drawPupLine(cx: number, y: number) {
    const pups = [0, 1, 2, 3, 4].map((i) => {
      const pup = new PupView(this, { color: i }, 0.7);
      pup.look(0);
      return pup;
    });
    const arms = this.add.graphics().setDepth(5);
    const place = (time: number) => {
      pups.forEach((p, i) => p.moveTo(cx + (i - 2) * 92, y + Math.sin(time / 420 + i * 0.8) * 9));
      arms.clear();
      for (let i = 0; i < 4; i++) {
        const [a, b] = [pups[i]!, pups[i + 1]!];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 8 };
        drawTentacle(arms, { x: a.x + 7, y: a.y + 4 }, { x: a.x + 26, y: a.y + 18 }, mid, a.color, 7.5, 3, false, COLORS.GLORP);
        drawTentacle(arms, { x: b.x - 7, y: b.y + 4 }, { x: b.x - 26, y: b.y + 18 }, mid, b.color, 7.5, 3, false, COLORS.GLORP);
      }
    };
    place(0);
    const onUpdate = (time: number) => place(time);
    this.events.on("update", onUpdate);
    this.events.once("shutdown", () => this.events.off("update", onUpdate));
  }
}
