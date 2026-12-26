import type { PupKind, Surface, Vec } from "./types.ts";
import type { Stage } from "./Stage.ts";
import { FLIGHT, LAUNCH, PUP, STEADY, WORLD, hangs, has, sidesOf } from "./rules.ts";

/**
 * Pup flight on a fixed 60 Hz tick. The game, the aim preview and the level
 * checker all run this same code, so the preview is exact and a shot behaves
 * the same on a 60 Hz and a 120 Hz screen.
 */
export interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ticks: number;
  /** The highest it has been, as a `y`. */
  top: number;
  /** Index of the icy surface the pup is sliding on, if any. */
  sliding: number | null;
  kind: PupKind;
  /** The wormhole mouth it just came out of, until it is clear of it. */
  leaving: Vec | null;
  /** The wall it hit last, or a side of the screen, and how many bounces in a row it has had. */
  wall: Surface | "left" | "right" | null;
  bounces: number;
  /** When it last bounced. */
  bounced: number;
  /** Ticks spent lying on top of a wall. */
  rested: number;
  /** Parasails: -1 steers left, 1 right. */
  steer: number;
}

export type FlightEvent =
  | { type: "land"; surface: number }
  /** Didn't land anywhere, so it ends up on the ground: dizzy, or on its feet if it never got high (`soft`). Whirled by a black hole if set. */
  | { type: "miss"; whirled?: boolean; soft?: boolean }
  | { type: "bounce"; surface: number }
  /** Sprang off the cushions at the side of the screen. */
  | { type: "edge" }
  | { type: "warp" }
  | null;

export interface Shot {
  angle: number;
  speed: number;
}

/** The same angle, counted so that everything around straight up is in one piece. */
const upwards = (a: number) => (a > Math.PI / 2 ? a - Math.PI * 2 : a);
const clampAngle = (a: number) => Math.max(LAUNCH.MIN_ANGLE, Math.min(LAUNCH.MAX_ANGLE, a));

/** The slingshot points at the pointer. Null when the pointer is too close or behind it. */
export function pointAt(launcher: Vec, pointer: Vec): number | null {
  const dx = pointer.x - launcher.x;
  const dy = pointer.y - launcher.y;
  if (Math.hypot(dx, dy) < LAUNCH.NEAR) return null;
  const a = upwards(Math.atan2(dy, dx));
  return a < LAUNCH.MIN_ANGLE - 0.3 || a > LAUNCH.MAX_ANGLE + 0.3 ? null : clampAngle(a);
}

/**
 * Pulling the slingshot, from wherever the press began. The pup goes exactly the opposite way: pull
 * straight down and it flies straight up. `angle` is the aim to keep until there is a real pull.
 * `travel` is how far to pull for full power, and `room` how far the pointer can go from there before it leaves
 * the screen. Full power always fits in that.
 */
export function pullBack(angle: number, moved: Vec, travel: number = LAUNCH.PULL, room?: Room): { angle: number; pull: number } {
  const { MIN_PULL, MIN_ROOM, PULL, MIN_ANGLE, MAX_ANGLE } = LAUNCH;
  const pulled = Math.hypot(moved.x, moved.y);
  const away = upwards(Math.atan2(-moved.y, -moved.x));
  // Pushing up towards the target is not a pull. A little past level still counts as level.
  if (!pulled || away < MIN_ANGLE - 0.3 || away > MAX_ANGLE + 0.3) return { angle, pull: 0 };
  if (pulled < MIN_PULL) return { angle, pull: pulled };
  const fits = room ? Math.min(room.down / Math.max(1e-6, moved.y / pulled), (moved.x < 0 ? room.left : room.right) / Math.max(1e-6, Math.abs(moved.x) / pulled)) : Infinity;
  const full = Math.max(MIN_ROOM, Math.min(travel, fits));
  return {
    angle: clampAngle(away),
    pull: Math.min(PULL, MIN_PULL + ((pulled - MIN_PULL) * (PULL - MIN_PULL)) / (full - MIN_PULL)),
  };
}

/** How far a pointer can go each way. */
export interface Room {
  left: number;
  right: number;
  down: number;
}

/**
 * Follows a pointer without its shaking: a hand that is nearly still is averaged out, and one that moves fast is
 * followed closely (a "one euro filter"). It always ends up exactly where the pointer stays.
 */
export class Steady {
  at: Vec;
  private last: Vec;
  private speed: Vec = { x: 0, y: 0 };

  constructor(at: Vec) {
    this.at = this.last = at;
  }

  /** The pointer is at `to`, `ms` after the last time. `scale` is how many pixels of the screen one of its steps is. */
  follow(to: Vec, ms: number, scale = 1): Vec {
    if (ms <= 0) return this.at;
    const s = ms / 1000;
    const share = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz * s);
    const { last, speed, at } = this;
    const k = share(STEADY.NOTICE);
    this.speed = { x: speed.x + ((to.x - last.x) / s - speed.x) * k, y: speed.y + ((to.y - last.y) / s - speed.y) * k };
    this.last = to;
    const near = share(STEADY.CALM + STEADY.QUICK * scale * Math.hypot(this.speed.x, this.speed.y));
    this.at = { x: at.x + (to.x - at.x) * near, y: at.y + (to.y - at.y) * near };
    return this.at;
  }
}

/** How fast a pull sends a pup off. It grows slowly at first and faster and faster towards full power. */
export function speedOf(pull: number): number {
  const { MIN_PULL, PULL, CURVE, MIN_SPEED, MAX_SPEED } = LAUNCH;
  const power = Math.max(0, Math.min(1, (pull - MIN_PULL) / (PULL - MIN_PULL)));
  return MIN_SPEED + ((MAX_SPEED - MIN_SPEED) * Math.expm1(CURVE * power)) / Math.expm1(CURVE);
}

/** The pull that gives this speed. */
export function pullFor(speed: number): number {
  const { MIN_PULL, PULL, CURVE, MIN_SPEED, MAX_SPEED } = LAUNCH;
  return MIN_PULL + ((PULL - MIN_PULL) * Math.log1p((Math.expm1(CURVE) * (speed - MIN_SPEED)) / (MAX_SPEED - MIN_SPEED))) / CURVE;
}

export function startFlight(launcher: Vec, { angle, speed }: Shot, kind: PupKind = { color: 0 }): Flight {
  if (has(kind, "baby")) speed *= FLIGHT.BABY_SPEED;
  return {
    x: launcher.x,
    y: launcher.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    ticks: 0,
    top: launcher.y,
    sliding: null,
    kind,
    leaving: null,
    wall: null,
    bounces: 0,
    bounced: 0,
    rested: 0,
    steer: 0,
  };
}

/** Whether a hit is fast enough to bounce. It takes more each time in a row, so pups never skip along a wall. */
function springs(f: Flight, wall: NonNullable<Flight["wall"]>, speed: number): boolean {
  if (f.wall !== wall && f.ticks - f.bounced > FLIGHT.BOUNCE_SOON) f.bounces = 0;
  f.wall = wall;
  if (speed < FLIGHT.BOUNCE_MIN * (f.bounces + 1)) return false;
  f.bounces++;
  f.bounced = f.ticks;
  return true;
}

export function stepFlight(f: Flight, stage: Stage): FlightEvent {
  const event = step(f, stage);
  f.top = Math.min(f.top, f.y);
  if (event?.type === "miss" && !event.whirled) event.soft = WORLD.GROUND_Y - f.top <= FLIGHT.SOFT_FALL;
  return event;
}

function step(f: Flight, stage: Stage): FlightEvent {
  const { surfaces, level } = stage;
  const { gravity, holes = [], wormholes = [], magnets = [] } = level;
  const heavy = has(f.kind, "heavy");
  const baby = has(f.kind, "baby");
  const drag = baby ? FLIGHT.BABY_DRAG : FLIGHT.DRAG;
  f.ticks++;
  if (f.sliding !== null) return slide(f, surfaces[f.sliding]!, stage);

  const burning = has(f.kind, "rocket") && f.ticks <= FLIGHT.ROCKET_BURN;
  if (!burning) {
    f.vx = f.vx * drag + (heavy ? 0 : gravity.x + stage.gust) * FLIGHT.GRAVITY;
    // On the moon pups go up as usual and float back down
    const floats = level.space && f.vy > 0 ? FLIGHT.MOON_FALL ** 2 : 1;
    f.vy = f.vy * drag + gravity.y * FLIGHT.GRAVITY * (heavy ? FLIGHT.HEAVY_GRAVITY : 1) * floats;
    if (!heavy) {
      for (const s of surfaces) if (s.pull) attract(f, s, s.pull);
      for (const h of holes) attract(f, h, h.pull);
      for (const m of magnets) attract(f, m, m.color === f.kind.color ? m.pull : -m.pull);
    }
  }

  const glides = has(f.kind, "glide");
  if (glides && f.vy > 0) {
    f.vy = Math.min(f.vy, FLIGHT.GLIDE_FALL);
    if (f.steer) f.vx += (f.steer * FLIGHT.GLIDE_SPEED - f.vx) * FLIGHT.GLIDE_TURN;
  }

  const [left, right] = sidesOf(level);
  let event: FlightEvent = null;
  const n = Math.max(1, Math.ceil(Math.hypot(f.vx, f.vy) / 5));
  for (let i = 0; i < n; i++) {
    f.x += f.vx / n;
    f.y += f.vy / n;
    if (holes.some((h) => Math.hypot(f.x - h.x, f.y - h.y) < h.radius + 6)) {
      return { type: "miss", whirled: true };
    }
    const side = f.x < left + PUP.RADIUS ? 1 : f.x > right - PUP.RADIUS ? -1 : 0;
    if (side) {
      f.x = side > 0 ? left + PUP.RADIUS : right - PUP.RADIUS;
      const speed = -side * f.vx;
      if (speed > 0) {
        const bounces = springs(f, side > 0 ? "left" : "right", speed);
        f.vx = bounces ? side * speed * (baby ? FLIGHT.BABY_BOUNCE : FLIGHT.EDGE_BOUNCE) : 0;
        if (bounces) event = { type: "edge" };
      }
    }
    if (f.leaving && Math.hypot(f.x - f.leaving.x, f.y - f.leaving.y) > FLIGHT.WORMHOLE_RADIUS + 4) f.leaving = null;
    for (const [a, b] of wormholes) {
      const into = [a, b].find((m) => m !== f.leaving && Math.hypot(f.x - m.x, f.y - m.y) < FLIGHT.WORMHOLE_RADIUS);
      if (!into) continue;
      f.leaving = into === a ? b : a;
      f.x = f.leaving.x;
      f.y = f.leaving.y;
      event = { type: "warp" };
      break;
    }
    for (let s = 0; s < surfaces.length; s++) {
      const hit = collide(f, surfaces[s]!, surfaces);
      if (hit === "bounce") event = { type: "bounce", surface: s };
      if (hit !== "land") continue;
      if (!surfaces[s]!.ice || hangs(surfaces[s]!) || has(f.kind, "sticky") || has(f.kind, "goo")) return { type: "land", surface: s };
      f.sliding = s;
      f.y = surfaces[s]!.y - (surfaces[s]!.height ?? 20) / 2 - PUP.RADIUS;
      return { type: "bounce", surface: s };
    }
    if (f.y > WORLD.GROUND_Y - PUP.RADIUS) {
      f.y = WORLD.GROUND_Y - PUP.RADIUS;
      return { type: "miss" };
    }
  }
  if (f.rested > FLIGHT.BOUNCE_REST || f.y < -1500 || f.ticks > (glides ? FLIGHT.GLIDE_TICKS : baby ? FLIGHT.BABY_TICKS : FLIGHT.MAX_TICKS)) {
    return { type: "miss" };
  }
  return event;
}

function slide(f: Flight, s: Surface, stage: Stage): FlightEvent {
  f.vx *= FLIGHT.ICE_DRAG;
  const next = f.x + f.vx;
  const off = Math.abs(next - s.x) > (s.width ?? 100) / 2;
  // Clear the corner so the pup drops instead of landing again.
  const x = off ? s.x + Math.sign(next - s.x) * ((s.width ?? 100) / 2 + PUP.RADIUS) : next;
  if (stage.walled(f, { x, y: f.y }, PUP.RADIUS - 1)) {
    f.vx *= -1;
    return Math.abs(f.vx) < 0.25 ? { type: "land", surface: f.sliding! } : null;
  }
  f.x = x;
  if (off) {
    f.sliding = null;
    f.vy = 0;
    return null;
  }
  return Math.abs(f.vx) < 0.25 ? { type: "land", surface: f.sliding! } : null;
}

/** Pull grows from nothing at the edge of the range to full strength. */
function attract(f: Flight, to: Vec, pull: number) {
  const dx = to.x - f.x;
  const dy = to.y - f.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  if (d > FLIGHT.PULL_RANGE) return;
  const a = pull * (1 - d / FLIGHT.PULL_RANGE);
  f.vx += (dx / d) * a;
  f.vy += (dy / d) * a;
}

/**
 * How far the flat face of a wall goes on, up and down (`down`) or left and right, from its middle. Walls in line with openings
 * too narrow for a pup between them are one flat face to it, or it would hit their corners and fly off anywhere.
 */
function face(s: Surface, down: boolean, walls: Surface[]): [number, number] {
  const mid = (w: Surface) => (down ? w.y : w.x);
  const half = (w: Surface) => (down ? (w.height ?? 20) : (w.width ?? 100)) / 2;
  const across = (w: Surface) => (down ? w.x : w.y);
  const thick = (w: Surface) => (down ? (w.width ?? 100) : (w.height ?? 20));
  let [from, to] = [mid(s) - half(s), mid(s) + half(s)];
  // One that is joined on can lead to the next
  for (let more = true; more; ) {
    more = false;
    for (const w of walls) {
      if (w.type !== "wall" || w.gone || w.open || Math.abs(across(w) - across(s)) > 0.5 || Math.abs(thick(w) - thick(s)) > 0.5) continue;
      const [a, b] = [mid(w) - half(w), mid(w) + half(w)];
      if (a - to >= PUP.RADIUS * 2 || from - b >= PUP.RADIUS * 2 || (a >= from && b <= to)) continue;
      [from, to, more] = [Math.min(from, a), Math.max(to, b), true];
    }
  }
  return [from, to];
}

function collide(f: Flight, s: Surface, surfaces: Surface[]): "land" | "bounce" | null {
  if (s.gone || s.open) return null;
  const r = PUP.RADIUS;
  const grips = has(f.kind, "sticky") || has(f.kind, "goo");
  const clings = grips && !s.bouncy && !s.taken && !s.full;
  if (s.type === "asteroid") {
    return Math.hypot(f.x - s.x, f.y - s.y) < (s.radius ?? 40) + r ? "land" : null;
  }

  const hw = (s.width ?? 100) / 2;
  const hh = (s.height ?? 20) / 2;
  if (hangs(s)) return Math.abs(f.x - s.x) < r && Math.abs(f.y - s.y) < hh ? "land" : null;
  if (s.type !== "wall" && !(clings && s.type === "platform")) {
    // Only the top is solid. Steps are at most 5 pixels, and platforms can drift towards the pup.
    const deep = f.y + r - (s.y - hh);
    if (f.vy <= 0 || deep < 0 || deep > 10 || Math.abs(f.x - s.x) > hw + 6) return null;
    if (!s.bouncy && !s.taken && !s.full) return "land";
    f.y -= deep;
    if (s.taken || s.full) {
      // Off to the side, clear of whoever sits there
      f.vy = -Math.max(1.5, f.vy * 0.45);
      f.vx = f.vx * 0.5 + (f.x < s.x ? -1 : 1);
      return "bounce";
    }
    f.vy = -Math.max(FLIGHT.BOUNCY_MIN, Math.min(FLIGHT.BOUNCY_MAX, f.vy * FLIGHT.BOUNCY_BOOST));
    return "bounce";
  }
  const [offX, offY] = [Math.abs(f.x - s.x) - hw, Math.abs(f.y - s.y) - hh];
  if (Math.max(offX, offY) >= r * 3) return null;
  let [left, right, top, bottom] = [s.x - hw, s.x + hw, s.y - hh, s.y + hh];
  // Past an end of it, the next one in line may carry on. Not for those who can hold on there
  if (!grips && s.type === "wall") {
    if (offY > 0 && offX < r) [top, bottom] = face(s, true, surfaces);
    if (offX > 0 && offY < r) [left, right] = face(s, false, surfaces);
  }
  const cx = Math.max(left, Math.min(right, f.x));
  const cy = Math.max(top, Math.min(bottom, f.y));
  const d = Math.hypot(f.x - cx, f.y - cy);
  if (d >= r) return null;

  const nx = d > 0 ? (f.x - cx) / d : 0;
  const ny = d > 0 ? (f.y - cy) / d : -1;
  const into = f.vx * nx + f.vy * ny;
  if (clings) return "land";

  f.x = cx + nx * r;
  f.y = cy + ny * r;
  if (into >= 0) return null;
  if (!springs(f, s, -into)) {
    f.vx -= into * nx;
    f.vy -= into * ny;
    if (ny < -0.7) f.rested++;
    return null;
  }
  const k = 1 + (has(f.kind, "baby") ? FLIGHT.BABY_BOUNCE : FLIGHT.WALL_BOUNCE);
  f.vx -= k * into * nx;
  f.vy -= k * into * ny;
  return "bounce";
}
