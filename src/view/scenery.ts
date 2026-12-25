import Phaser from "phaser";
import type { Stage } from "../core/Stage.ts";
import type { BlackHole, Magnet, Surface, Vec } from "../core/types.ts";
import { FLIGHT, TIMING, WORLD, hangs, sidesOf } from "../core/rules.ts";
import { goop } from "./goo.ts";
import { drawPulls, drawRails, drawSlides, lightDots, markPiece } from "./pieces.ts";
import { drawLadder } from "./ladder.ts";
import { look } from "./looks.ts";
import { onScreen } from "./screen.ts";
import { COLORS, label, starShape } from "./theme.ts";

const WORMHOLES = [0x5fd0ff, 0xffb35f];

/** Whatever springs back is this colour, in every world. */
const SPRINGY = { pad: 0xff6fa8, light: 0xffc2da, dark: 0xb83a72, coil: 0xc3cbe6 };
/** The cushions down the sides of the screen. */
const CUSHION = { tall: 58, deep: 9 };

/** Everything in a level that isn't a pup, kept in step with the Stage. */
export class Scenery {
  private scene: Phaser.Scene;
  private stage: Stage;
  private surfaces: Phaser.GameObjects.Graphics[];
  /** Beams, comets and crumbling timers, redrawn every frame. */
  private live: Phaser.GameObjects.Graphics;
  private streaks: Phaser.GameObjects.Rectangle[] = [];
  /** How hard each vine or rope was last shaken, fading away. */
  private shaken: number[] = [];
  /** How many of the dots on each pad that goes by weight are lit, which takes a moment to catch up. */
  private lit: number[] = [];
  private sides: Phaser.GameObjects.Graphics[][];
  private base: Phaser.GameObjects.Graphics;
  private forecast: Phaser.GameObjects.Text | null = null;

  /** With `bare`, only what is in the level and not the world around it. */
  constructor(scene: Phaser.Scene, stage: Stage, bare = false) {
    this.scene = scene;
    this.stage = stage;
    const { level } = stage;
    const g = scene.add.graphics().setDepth(1);
    this.base = g;
    const { ground } = look();
    if (bare) g.setDepth(1);
    else if (ground) ground(g);
    else {
      g.fillStyle(COLORS.GROUND).fillRect(-100, WORLD.GROUND_Y, WORLD.WIDTH + 200, 60);
      g.fillStyle(COLORS.SLIME).fillRect(-100, WORLD.GROUND_Y, WORLD.WIDTH + 200, 4);
      goop(g, { x: -10, y: WORLD.GROUND_Y + 3, length: WORLD.WIDTH + 20, color: COLORS.SLIME, longest: 18, seed: 14, gap: 30 });
    }

    for (const h of level.holes ?? []) drawHole(scene, h);
    for (const m of level.magnets ?? []) drawMagnet(scene, m);
    for (const pair of level.wormholes ?? []) pair.forEach((at, i) => drawWormhole(scene, at, WORMHOLES[i]!));
    if (level.ladder) drawLadder(g, level.ladder);
    const rng = new Phaser.Math.RandomDataGenerator([level.name]);
    this.surfaces = stage.surfaces.map((s) => {
      if (s.pull) drawPull(scene, s, 0xffa26b);
      if (s.move) drawTrack(g, s, level.surfaces[stage.surfaces.indexOf(s)]!);
      const own = scene.add.graphics({ x: s.x, y: s.y }).setDepth(1.1);
      drawSurface(own, s, rng, level.puzzle && !s.bouncy);
      if (level.puzzle) markPiece(own, s, level);
      return own;
    });
    if (level.puzzle) {
      drawSlides(g, level);
      drawRails(g, level);
    }
    this.sides = bare ? [] : sidesOf(level).map((x, i) => drawCushions(scene, x, i ? -1 : 1));
    this.live = scene.add.graphics().setDepth(5.5);
    this.addWind();
    this.update(0);
  }

  /** Show a surface the player just added to the stage. */
  add(s: Surface) {
    const own = this.scene.add.graphics({ x: s.x, y: s.y }).setDepth(1.1);
    drawSurface(own, s, new Phaser.Math.RandomDataGenerator(["bridge"]));
    this.surfaces.push(own);
    return own;
  }

  /** Take it all down again. Only for bare ones. */
  destroy() {
    for (const g of [this.base, this.live, ...this.surfaces]) g.destroy();
  }

  update(time: number) {
    const { stage, live } = this;
    live.clear();
    stage.surfaces.forEach((s, i) => {
      const g = this.surfaces[i]!;
      const giving = s.timer !== undefined && !s.gone;
      const shake = giving && s.timer! < 180 ? Math.sin(time / 18) * 1.6 : 0;
      if (this.shaken[i]) this.shaken[i] = this.shaken[i]! < 0.05 ? 0 : this.shaken[i]! * 0.95;
      const swing = (this.shaken[i] ?? 0) * Math.sin(time / 38) * 3.5;
      g.setPosition(s.x + shake + swing, s.y).setAlpha(s.gone || s.open ? 0.14 : 1);
      if (s.pad?.by === "weight") {
        const [was, now] = [this.lit[i] ?? 0, Math.min(s.load ?? 0, s.pad.need ?? 1)];
        this.lit[i] = now > was ? Math.min(now, was + 0.05) : Math.max(now, was - 0.08);
        lightDots(live, s, stage.level, this.lit[i]!, time);
      }
      for (const pull of stage.pulls(i)) drawPulls(live, s, pull, time);
      if (giving) {
        const w = (s.width ?? 100) * (s.timer! / TIMING.CRUMBLE);
        live.fillStyle(s.timer! < 180 ? 0xff8a5f : COLORS.STAR).fillRect(s.x - w / 2, s.y + 14, w, 4);
      }
    });
    this.drawBeams(time);
    this.drawComets(time);
    const { gust } = stage.level;
    if (gust) {
      const at = stage.t % (gust.calm + gust.blow);
      const blowing = at >= gust.calm;
      for (const s of this.streaks) s.setAlpha(Phaser.Math.Linear(s.alpha, blowing ? 0.55 : 0.04, 0.12));
      const left = Math.ceil(((blowing ? gust.calm + gust.blow : gust.calm) - at) / 60);
      this.forecast!.setText(blowing ? `Gust! ${left}` : `Calm ${left}`).setColor(blowing ? "#ffb27a" : "#b8c4ff");
    }
  }

  /** A pup just bounced off this, or grabbed hold of it. */
  bump(i: number, at: Vec) {
    const s = this.stage.surfaces[i];
    if (!s) return;
    if (hangs(s)) this.shaken[i] = 1;
    if (!s.bouncy && s.type !== "wall") return;
    const g = this.surfaces[i]!;
    const tall = (s.height ?? 20) > (s.width ?? 100);
    this.scene.tweens.killTweensOf(g);
    g.setScale(1);
    this.scene.tweens.add({ targets: g, [tall ? "scaleX" : "scaleY"]: { from: s.bouncy ? 0.4 : 0.6, to: 1 }, duration: 420, ease: "Elastic.out" });
    if (s.type === "wall") this.burst(at);
  }

  /** A pup just bounced off the side of the screen. */
  bumpSide(at: Vec) {
    const pad = this.sides[at.x < (this.sides[0]![0]!.x + this.sides[1]![0]!.x) / 2 ? 0 : 1]!.reduce((a, b) => (Math.abs(b.y - at.y) < Math.abs(a.y - at.y) ? b : a));
    this.scene.tweens.killTweensOf(pad);
    this.scene.tweens.add({ targets: pad, scaleX: { from: 0.2, to: 1 }, duration: 520, ease: "Elastic.out" });
    this.burst(at);
  }

  /** Rings where a pup sprang back. */
  private burst({ x, y }: Vec) {
    for (const [i, color] of [SPRINGY.light, SPRINGY.pad].entries()) {
      const ring = this.scene.add.graphics({ x, y }).setDepth(5.45).setScale(0.3);
      ring.lineStyle(3.5, color).strokeCircle(0, 0, 25);
      this.scene.tweens.add({ targets: ring, scale: 1.25, alpha: 0, duration: 360, delay: i * 70, onComplete: () => ring.destroy() });
    }
  }

  /** Streaks show which way steady wind and gusts push. */
  private addWind() {
    const { gravity, gust } = this.stage.level;
    const wind = gravity.x || gust?.x;
    if (!wind) return;
    for (let i = 0; i < 16; i++) {
      const streak = this.scene.add.rectangle(0, 190 + ((i * 137) % 640), 60, 2, 0xb8c4ff, 0.3).setDepth(0);
      if (gust) this.streaks.push(streak);
      const [from, to] = wind < 0 ? [WORLD.WIDTH + 60, -60] : [-60, WORLD.WIDTH + 60];
      this.scene.tweens.add({
        targets: streak, x: { from, to }, duration: (gust ? 1100 : 2600) + ((i * 431) % 1600) * (gust ? 0.5 : 1), delay: i * (gust ? 70 : 210), repeat: -1,
      });
    }
    if (gust) this.forecast = onScreen(this.scene, () => label(this.scene, WORLD.WIDTH / 2, 205, "", 24).setDepth(30));
  }

  private drawBeams(time: number) {
    const g = this.live;
    (this.stage.level.beams ?? []).forEach(({ from, to }, i) => {
      const on = this.stage.shining(i);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
      if (on) {
        // A soft wiggly ribbon rather than anything sharp.
        for (const [color, alpha, width, swing] of [[0xff9ecb, 0.25, 14, 0], [0xff9ecb, 0.9, 3, 5], [0xfff0b8, 0.9, 2.5, -5]] as const) {
          g.lineStyle(width, color, alpha).beginPath().moveTo(from.x, from.y);
          for (let d = 6; d <= length; d += 6) {
            const w = Math.sin(d / 13 - time / 130) * swing;
            g.lineTo(from.x + ux * d - uy * w, from.y + uy * d + ux * w);
          }
          g.strokePath();
        }
      } else {
        g.fillStyle(0xff9ecb, 0.35);
        for (let d = 0; d <= length; d += 16) g.fillCircle(from.x + ux * d, from.y + uy * d, 1.6);
      }
      for (const p of [from, to]) {
        g.fillStyle(0x4a3a78).fillCircle(p.x, p.y, 11);
        g.fillStyle(on ? 0xff9ecb : 0x8a7ab0).fillCircle(p.x, p.y, 6.5);
      }
    });
  }

  private drawComets(time: number) {
    const g = this.live;
    (this.stage.level.comets ?? []).forEach((c, i) => {
      // A faint path, so it is clear where the next one will pass.
      g.fillStyle(0x9fd8ff, 0.2);
      const length = Math.hypot(c.to.x - c.from.x, c.to.y - c.from.y);
      const [ux, uy] = [(c.to.x - c.from.x) / length, (c.to.y - c.from.y) / length];
      for (let d = 0; d < length; d += 22) g.fillCircle(c.from.x + ux * d, c.from.y + uy * d, 1.4);
      const at = this.stage.comet(i);
      if (!at) return;
      for (let k = 14; k > 0; k--) {
        const w = Math.sin(k + time / 90) * k * 0.35;
        g.fillStyle(k % 2 ? 0x9fd8ff : 0xd9c7ff, 0.5 - k * 0.032).fillCircle(at.x - ux * k * 8 - uy * w, at.y - uy * k * 8 + ux * w, 13 - k * 0.7);
      }
      g.fillStyle(0xeaf7ff).fillCircle(at.x, at.y, 12);
      // It has a friendly face: comets only want to say hello.
      g.fillStyle(COLORS.EYE).fillCircle(at.x - 4, at.y - 1, 1.8).fillCircle(at.x + 4, at.y - 1, 1.8);
      g.lineStyle(1.5, COLORS.EYE).beginPath().arc(at.x, at.y + 2, 3.4, 0.2, Math.PI - 0.2).strokePath();
    });
  }
}

/** Draws a surface around 0,0 so it can move. */
function drawSurface(g: Phaser.GameObjects.Graphics, s: Surface, rng: Phaser.Math.RandomDataGenerator, soft = false) {
  if (s.type === "asteroid") {
    const r = s.radius ?? 40;
    g.fillStyle(s.pull ? COLORS.HEAVY : COLORS.ASTEROID).fillCircle(0, 0, r);
    drawRock(g, r, s.pull ? COLORS.HEAVY_DARK : COLORS.ASTEROID_DARK, rng);
    g.lineStyle(2, 0xffffff, 0.25).strokeCircle(0, 0, r);
    // Its underside is melting a little.
    goop(g, { x: -r * 0.55, y: r * 0.8, length: r * 1.1, color: s.pull ? COLORS.HEAVY : COLORS.ASTEROID, longest: 17, seed: rng.between(1, 999), gap: 16 });
    return;
  }
  const w = s.width ?? 100;
  const h = s.height ?? 20;
  const left = -w / 2;
  const top = -h / 2;
  const right = w / 2;
  const melt = (color: number) => goop(g, { x: left + 4, y: top + h - 1, length: w - 8, color, longest: 15, seed: rng.between(1, 999), gap: 21 });
  if (s.type === "home") {
    // The mat under the sling is drawn with it.
    return;
  }
  if (s.stuck?.line) return drawHook(g, s, rng);
  if (s.stuck) return drawGoo(g, s);
  if (hangs(s)) {
    drawHanging(g, s.type === "vine", top, h, rng);
    if (s.sticky) for (let y = top + 16; y < top + h - 6; y += 22) g.fillStyle(COLORS.GOO).fillEllipse(0, y, 13, 10).fillRoundedRect(-3, y, 6, rng.between(9, 16), 3);
  } else if (s.type === "wall") {
    drawSpringy(g, w, h, s.door !== undefined, soft);
  } else if (s.bridge) {
    g.fillStyle(0xb58a2a).fillRoundedRect(left, top, w, h, 5);
    g.fillStyle(0xffe27a).fillRoundedRect(left, top, w, 6, 3);
    for (const x of [-28, 0, 28]) {
      g.fillStyle(COLORS.CREAM);
      starShape(g, x, top + 11, 4.5);
    }
  } else if (s.sticky) {
    g.fillStyle(COLORS.GOO_DARK).fillRoundedRect(left, top, w, h, 5);
    g.fillStyle(COLORS.GOO).fillRoundedRect(left - 3, top - 3, w + 6, 10, 5);
    for (let x = left + 10; x < right - 6; x += 17) {
      g.fillStyle(COLORS.GOO).fillRoundedRect(x - 3.5, top + 2, 7, rng.between(8, 24), 3.5);
      g.fillStyle(0xffffff, 0.5).fillCircle(x + 3, top, 1.6);
    }
  } else if (s.ice) {
    g.fillStyle(COLORS.ICE, 0.75).fillRoundedRect(left, top, w, h, 4);
    g.fillStyle(COLORS.ICE_TOP).fillRoundedRect(left, top, w, 5, 2);
    for (let x = left + 12; x < right - 8; x += 24) {
      g.fillStyle(COLORS.ICE, 0.75).fillTriangle(x - 5, top + h, x + 5, top + h, x, top + h + rng.between(8, 18));
      g.lineStyle(2, 0xffffff, 0.6).lineBetween(x, top + 14, x + 8, top + 8);
    }
  } else if (s.bouncy) {
    g.lineStyle(3, 0x8c98c0);
    for (let x = left + 12; x <= right - 10; x += 22) {
      for (let k = 0; k < 3; k++) g.lineBetween(x + (k % 2 ? 5 : -5), top + 8 + k * 7, x + (k % 2 ? -5 : 5), top + 15 + k * 7);
    }
    g.fillStyle(SPRINGY.pad).fillRoundedRect(left, top, w, 8, 4);
    g.fillStyle(SPRINGY.light).fillRoundedRect(left + 4, top + 1, w - 8, 3, 1.5);
  } else if (s.crumble) {
    melt(0x9a7b5a);
    g.fillStyle(0x9a7b5a).fillRoundedRect(left, top, w, h, 5);
    g.fillStyle(0xc9a87f).fillRoundedRect(left, top, w, 6, 3);
    g.lineStyle(2, 0x4d3a28);
    for (let x = left + 14; x < right - 8; x += 26) {
      const mid = rng.between(-5, 5);
      g.lineBetween(x, top, x + mid, 0).lineBetween(x + mid, 0, x - mid, top + h);
    }
  } else {
    melt(COLORS.PLATFORM);
    g.fillStyle(COLORS.PLATFORM).fillRoundedRect(left, top, w, h, 5);
    g.fillStyle(s.move ? 0x8fd6c8 : COLORS.PLATFORM_TOP).fillRoundedRect(left, top, w, 6, 3);
    drawTop(g, left, right, top, rng);
    if (s.button) {
      g.fillStyle(0x7a5a1e).fillRoundedRect(-22, top - 4, 44, 6, 3);
      g.fillStyle(COLORS.STAR).fillRoundedRect(-17, top - 9, 34, 7, 3);
    }
  }
}

/** Goo from the sling: a ledge on the side of something, a step on top of it, or a rope underneath. */
function drawGoo(g: Phaser.GameObjects.Graphics, s: Surface) {
  const [w, h] = [s.width ?? 44, s.height ?? 10];
  const shine = (x: number, y: number, rx: number, ry: number) => g.fillStyle(0xffffff, 0.6).fillEllipse(x, y, rx, ry);
  if (hangs(s)) {
    // Splashed against what it hangs from, and thinner and thicker on the way down
    g.fillStyle(COLORS.GOO_DARK).fillEllipse(0, -h / 2 + 2, 34, 11).fillRoundedRect(-4.5, -h / 2, 9, h, 4.5);
    g.fillStyle(COLORS.GOO).fillEllipse(0, -h / 2 + 1, 31, 9).fillTriangle(-10, -h / 2 + 3, 10, -h / 2 + 3, 0, -h / 2 + 18).fillRoundedRect(-3.2, -h / 2, 6.4, h, 3.2);
    for (const [at, r] of [[0.42, 4.6], [0.68, 4], [0.97, 6.2]] as const) g.fillCircle(0, -h / 2 + h * at, r);
    shine(-8, -h / 2, 8, 2.6);
    return shine(-2, h / 2 - 4, 2.4, 4);
  }
  const { side } = s.stuck!;
  if (side) {
    g.fillStyle(COLORS.GOO_DARK).fillEllipse((side * w) / 2, 3, 11, 35);
    g.fillStyle(COLORS.GOO).fillEllipse((side * w) / 2, 2, 9, 31).fillTriangle((side * w) / 2, 17, (side * w) / 2, -2, -side * w * 0.2, 2);
  }
  goop(g, { x: -w / 2 + 2, y: h / 2 - 2, length: w - 4, color: COLORS.GOO, longest: 13, seed: 7, gap: 10 });
  g.fillStyle(COLORS.GOO_DARK).fillRoundedRect(-w / 2, -h / 2, w, h, 5);
  g.fillStyle(COLORS.GOO).fillRoundedRect(-w / 2, -h / 2, w, h - 2, 4);
  shine(-side * 4, -h / 2 + 2.6, w * 0.5, 2.6);
}

/** A rope from the sling: a hook over the end of a ledge, and the rope down past it. */
function drawHook(g: Phaser.GameObjects.Graphics, s: Surface, rng: Phaser.Math.RandomDataGenerator) {
  const top = -(s.height ?? 100) / 2;
  const { side } = s.stuck!;
  drawHanging(g, false, top, s.height ?? 100, rng);
  // From the ring, up and over the edge of the ledge
  for (const [wide, color] of [[5.6, 0x596390], [3, 0xaab6d6]] as const) {
    g.lineStyle(wide, color).beginPath().arc(side * 9, top + 1, 10, side > 0 ? Math.PI : 0, side > 0 ? Math.PI * 2.1 : -Math.PI * 1.1, side < 0).strokePath();
    g.fillStyle(color).fillCircle(side * 18.5, top + 5, wide / 2);
  }
}

/** A wall is a trampoline on both sides: two pads with springs between them. In puzzles the ones that goo and sticky pups hold on to are `soft`, and look it. */
function drawSpringy(g: Phaser.GameObjects.Graphics, w: number, h: number, door: boolean, soft = false) {
  const upright = h > w;
  const [long, thick] = upright ? [h, w] : [w, h];
  const pad = Math.min(8, thick * 0.32);
  /** A box given along the wall and across it. */
  const box = (color: number, along: number, across: number, l: number, t: number, r: number) =>
    g.fillStyle(color).fillRoundedRect(upright ? across : along, upright ? along : across, upright ? t : l, upright ? l : t, r);
  const [a, b] = [-long / 2, -thick / 2];
  box(door ? 0x5a4214 : COLORS.WALL, a + 2, b + 2, long - 4, thick - 4, 5);
  // Springs
  const [near, far] = [b + pad, -b - pad];
  const point = (along: number, across: number) => (upright ? new Phaser.Math.Vector2(across, along) : new Phaser.Math.Vector2(along, across));
  g.lineStyle(2.4, door ? COLORS.STAR : SPRINGY.coil);
  const turns = Math.max(2, Math.round((long - 16) / 9));
  g.strokePoints(Array.from({ length: turns + 1 }, (_, i) => point(a + 8 + ((long - 16) * i) / turns, i % 2 ? near : far)));
  const pads = door ? { dark: 0x9a7420, pad: COLORS.STAR, light: 0xfff0b0 } : soft ? { dark: 0x3d7f8a, pad: 0x7fd6dc, light: 0xd6fbff } : SPRINGY;
  for (const side of [-1, 1]) {
    const edge = side < 0 ? b : -b - pad;
    box(pads.dark, a, edge, long, pad, pad / 2);
    box(pads.pad, a, side < 0 ? edge : edge + 1.5, long, pad - 1.5, pad / 2 - 0.75);
    box(pads.light, a + 5, side < 0 ? edge + 1 : edge + pad - 3, long - 10, 2, 1);
  }
}

/** Soft pads down one side of the screen, each its own piece so it can give when a pup hits it. */
function drawCushions(scene: Phaser.Scene, x: number, way: number): Phaser.GameObjects.Graphics[] {
  const { tall, deep } = CUSHION;
  return Array.from({ length: Math.floor(WORLD.GROUND_Y / tall) }, (_, i) => {
    const g = scene.add.graphics({ x, y: WORLD.GROUND_Y - (i + 0.5) * tall }).setDepth(-4);
    // Rounded towards the game, and out of sight on the other side
    const slab = (color: number, inset: number, out: number) => g.fillStyle(color).fillRoundedRect(way > 0 ? -20 : -out, -tall / 2 + inset, out + 20, tall - inset * 2, 7);
    slab(SPRINGY.dark, 1.5, deep);
    slab(SPRINGY.pad, 2.5, deep - 2);
    g.fillStyle(SPRINGY.light).fillRoundedRect(way * (deep - 4.5) - 1, -tall / 2 + 10, 2, tall - 20, 1);
    return g;
  });
}

/** A vine or a rope around 0,0, from what it is tied to down to its loose end. */
function drawHanging(g: Phaser.GameObjects.Graphics, vine: boolean, top: number, h: number, rng: Phaser.Math.RandomDataGenerator) {
  const at = (y: number, side = 1) => side * Math.sin((y - top) / (vine ? 13 : 7)) * (vine ? 2.6 : 1.8);
  const strand = (color: number, wide: number, side: number) => {
    g.lineStyle(wide, color).beginPath().moveTo(at(top, side), top);
    for (let y = top; y <= top + h; y += 3) g.lineTo(at(y, side), y);
    g.strokePath();
  };
  if (vine) {
    strand(0x2c6a2c, 6, 1);
    strand(0x4f9c3a, 3.4, -1);
    strand(0x8ed35c, 1.6, 1);
    for (let y = top + 14, side = 1; y < top + h - 4; y += rng.between(15, 24), side = -side) {
      const [x, out] = [at(y), rng.between(11, 15)];
      g.fillStyle(rng.pick([0x5fae42, 0x78c24e])).fillPoints([[0, 0], [out * 0.5, -5], [out, 2], [out * 0.45, 5]].map(([a, b]) => new Phaser.Math.Vector2(x + side * a!, y + b!)), true);
      g.lineStyle(1, 0x2c6a2c, 0.7).lineBetween(x, y, x + side * out * 0.8, y + 1.4);
    }
    // A leafy knot at the top and a curl at the end
    for (const [x, y, r] of [[-8, 1, 7], [8, 1, 7], [0, -4, 8.5]] as const) g.fillStyle(0x3f8a38).fillCircle(x, top + y, r);
    g.fillStyle(0x78c24e).fillCircle(-2, top - 6, 3.4).fillCircle(7, top - 1, 2.6);
    g.lineStyle(3.4, 0x4f9c3a).beginPath().arc(4, top + h, 4, Math.PI, Math.PI * 0.1, true).strokePath();
    return;
  }
  strand(0x8a6a38, 6, 1);
  strand(0xe6cf9f, 3.4, 1);
  strand(0xb8955a, 1.8, -1);
  // The ring it is tied to, a knot, and a frayed end
  g.fillStyle(0x596390).fillCircle(0, top - 5, 8).fillStyle(0xaab6d6).fillCircle(0, top - 6, 6).fillStyle(0x596390).fillCircle(0, top - 6, 2.6);
  g.fillStyle(0x8a6a38).fillRoundedRect(-6, top + 1, 12, 8, 4).fillStyle(0xe6cf9f).fillRoundedRect(-5, top + 1.5, 10, 5, 2.5);
  g.fillStyle(0x8a6a38).fillRoundedRect(-5, top + h - 10, 10, 7, 3.5);
  for (const x of [-4, 0, 4]) g.lineStyle(1.8, 0xe6cf9f).lineBetween(x * 0.4, top + h - 4, x, top + h + 5);
}

/** Markings on a rock, in the style of the world. */
function drawRock(g: Phaser.GameObjects.Graphics, r: number, dark: number, rng: Phaser.Math.RandomDataGenerator) {
  const { rocks } = look();
  g.fillStyle(dark, 0.8);
  if (rocks === "stripes") {
    // Layers of sandstone
    for (const at of [-0.55, -0.15, 0.25, 0.62]) {
      const y = r * (at + rng.realInRange(-0.06, 0.06));
      const half = Math.sqrt(r * r - y * y) - 2;
      g.fillEllipse(0, y, half * 2, r * 0.13);
    }
    return;
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + rng.realInRange(0, 0.8);
    const d = r * rng.realInRange(0.2, 0.62);
    g.fillCircle(Math.cos(a) * d, Math.sin(a) * d, r * rng.realInRange(0.1, 0.22));
  }
  if (rocks === "moss") {
    g.fillStyle(COLORS.PLATFORM_TOP, 0.85).slice(0, 0, r, Math.PI * 1.12, Math.PI * 1.88).fillPath();
    for (let a = 1.16; a < 1.86; a += 0.14) g.fillCircle(Math.cos(a * Math.PI) * r * 0.86, Math.sin(a * Math.PI) * r * 0.72, r * 0.15);
  }
  if (rocks === "coral") {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + rng.realInRange(0, 0.4);
      g.lineStyle(2, COLORS.PLATFORM_TOP, 0.75).strokeCircle(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, r * 0.09);
    }
  }
}

/** Little things growing on a platform, all too low to matter. */
function drawTop(g: Phaser.GameObjects.Graphics, left: number, right: number, top: number, rng: Phaser.Math.RandomDataGenerator) {
  const { rocks } = look();
  if (rocks === "craters" || rocks === "stripes") return;
  for (let x = left + 9; x < right - 6; x += rng.between(9, 17)) {
    const h = rng.between(4, 8);
    if (rocks === "moss") g.fillStyle(COLORS.PLATFORM_TOP).fillTriangle(x - 2.5, top + 1, x + 2.5, top + 1, x + rng.between(-3, 3), top - h);
    else g.fillStyle(rng.pick([COLORS.PLATFORM_TOP, 0xffc27a, 0xc58cf0])).fillRoundedRect(x - 1.5, top - h, 3, h + 2, 1.5).fillCircle(x, top - h, 2.2);
  }
}

/** Dots along the path a drifting surface follows. */
function drawTrack(g: Phaser.GameObjects.Graphics, s: Surface, base: Vec) {
  const { x, y, orbit } = s.move!;
  g.fillStyle(0x8fd6c8, 0.35);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.fillCircle(base.x + Math.sin(a) * x, base.y + (orbit ? Math.cos(a) : Math.sin(a)) * y, 1.8);
  }
}

/** Rings that shrink inwards across the area where gravity is felt. */
function drawPull(scene: Phaser.Scene, at: Vec, color: number) {
  const area = scene.add.graphics().setDepth(0);
  area.fillStyle(color, 0.05).fillCircle(at.x, at.y, FLIGHT.PULL_RANGE);
  for (let i = 0; i < 3; i++) {
    const ring = scene.add.graphics({ x: at.x, y: at.y }).setDepth(0);
    ring.lineStyle(2, color, 0.4).strokeCircle(0, 0, FLIGHT.PULL_RANGE);
    scene.tweens.add({ targets: ring, scale: { from: 1, to: 0.15 }, alpha: { from: 0, to: 1 }, duration: 3000, delay: i * 1000, repeat: -1 });
  }
}

function drawSwirl(scene: Phaser.Scene, at: Vec, radius: number, colors: [number, number]) {
  const swirl = scene.add.graphics({ x: at.x, y: at.y }).setDepth(1);
  for (let i = 0; i < 4; i++) {
    swirl.lineStyle(4, colors[i % 2]!, 0.75);
    swirl.beginPath().arc(0, 0, radius + 5 + i * 4, i * 1.6, i * 1.6 + 2.4).strokePath();
  }
  scene.tweens.add({ targets: swirl, angle: -360, duration: 2600, repeat: -1 });
}

function drawHole(scene: Phaser.Scene, h: BlackHole) {
  drawPull(scene, h, 0xb98cff);
  drawSwirl(scene, h, h.radius, [0xb98cff, 0xff9ecb]);
  scene.add.graphics().setDepth(1).fillStyle(0x000000).fillCircle(h.x, h.y, h.radius);
}

function drawWormhole(scene: Phaser.Scene, at: Vec, color: number) {
  drawSwirl(scene, at, 12, [color, 0xffffff]);
  scene.add.graphics().setDepth(0.9).fillStyle(color, 0.35).fillCircle(at.x, at.y, FLIGHT.WORMHOLE_RADIUS);
}

function drawMagnet(scene: Phaser.Scene, m: Magnet) {
  const color = COLORS.MAGNETS[m.color]!;
  drawPull(scene, m, color);
  const g = scene.add.graphics().setDepth(1);
  g.lineStyle(13, color).beginPath().arc(m.x, m.y, 17, Math.PI, 0).strokePath();
  for (const s of [-1, 1]) {
    g.fillStyle(color).fillRect(m.x + s * 17 - 6.5, m.y, 13, 9);
    g.fillStyle(0xe8edfa).fillRect(m.x + s * 17 - 6.5, m.y + 9, 13, 9);
  }
}
