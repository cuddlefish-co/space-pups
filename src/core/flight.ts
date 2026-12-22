import type { PupKind, Surface, Vec } from "./types.ts";
import type { Stage } from "./Stage.ts";
import { FLIGHT, LAUNCH, PUP, WORLD, hangs, has } from "./rules.ts";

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
  /** Index of the icy surface the pup is sliding on, if any. */
  sliding: number | null;
  kind: PupKind;
  /** The wormhole mouth it just came out of, until it is clear of it. */
  leaving: Vec | null;
  /** Parasails and steerable helmets: -1 steers left, 1 right. */
  steer: number;
}

export type FlightEvent =
  | { type: "land"; surface: number }
  /** Didn't land anywhere, so it ends up dizzy on the ground; whirled by a black hole if set. */
  | { type: "miss"; whirled?: boolean }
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
 * `room` is how far the pointer can still go down before it leaves the screen. Full power always fits in that.
 */
export function pullBack(angle: number, moved: Vec, room: number = LAUNCH.PULL): { angle: number; pull: number } {
  const { MIN_PULL, MIN_ROOM, PULL, MIN_ANGLE, MAX_ANGLE } = LAUNCH;
  const pulled = Math.hypot(moved.x, moved.y);
  const away = upwards(Math.atan2(-moved.y, -moved.x));
  // Pushing up towards the target is not a pull. A little past level still counts as level.
  if (!pulled || away < MIN_ANGLE - 0.3 || away > MAX_ANGLE + 0.3) return { angle, pull: 0 };
  if (pulled < MIN_PULL) return { angle, pull: pulled };
  const full = Math.max(MIN_ROOM, Math.min(PULL, room));
  return {
    angle: clampAngle(away),
    pull: Math.min(PULL, MIN_PULL + ((pulled - MIN_PULL) * (PULL - MIN_PULL)) / (full - MIN_PULL)),
  };
}

export function startFlight(launcher: Vec, { angle, speed }: Shot, kind: PupKind = { color: 0 }): Flight {
  if (has(kind, "baby")) speed *= FLIGHT.BABY_SPEED;
  return {
    x: launcher.x,
    y: launcher.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    ticks: 0,
    sliding: null,
    kind,
    leaving: null,
    steer: 0,
  };
}

export function stepFlight(f: Flight, stage: Stage): FlightEvent {
  const { surfaces, level } = stage;
  const { gravity, holes = [], wormholes = [], magnets = [] } = level;
  const heavy = has(f.kind, "heavy");
  const baby = has(f.kind, "baby");
  const drag = baby ? FLIGHT.BABY_DRAG : FLIGHT.DRAG;
  f.ticks++;
  if (f.sliding !== null) return slide(f, surfaces[f.sliding]!);

  const burning = has(f.kind, "rocket") && f.ticks <= FLIGHT.ROCKET_BURN;
  if (!burning) {
    f.vx = f.vx * drag + (heavy ? 0 : gravity.x + stage.gust) * FLIGHT.GRAVITY;
    f.vy = f.vy * drag + gravity.y * FLIGHT.GRAVITY * (heavy ? FLIGHT.HEAVY_GRAVITY : 1);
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

  if (level.steerable && !glides) f.vx += f.steer * FLIGHT.HELMET_PUSH;

  let event: FlightEvent = null;
  const n = Math.max(1, Math.ceil(Math.hypot(f.vx, f.vy) / 5));
  for (let i = 0; i < n; i++) {
    f.x += f.vx / n;
    f.y += f.vy / n;
    if (holes.some((h) => Math.hypot(f.x - h.x, f.y - h.y) < h.radius + 6)) {
      return { type: "miss", whirled: true };
    }
    const side = f.x < PUP.RADIUS ? 1 : f.x > WORLD.WIDTH - PUP.RADIUS ? -1 : 0;
    if (side) {
      f.x = side > 0 ? PUP.RADIUS : WORLD.WIDTH - PUP.RADIUS;
      f.vx = side * Math.abs(f.vx) * (baby ? FLIGHT.BABY_BOUNCE : FLIGHT.EDGE_BOUNCE);
      event = { type: "edge" };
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
      const hit = collide(f, surfaces[s]!);
      if (hit === "bounce") event = { type: "bounce", surface: s };
      if (hit !== "land") continue;
      if (!surfaces[s]!.ice || hangs(surfaces[s]!) || has(f.kind, "sticky")) return { type: "land", surface: s };
      f.sliding = s;
      f.y = surfaces[s]!.y - (surfaces[s]!.height ?? 20) / 2 - PUP.RADIUS;
      return { type: "bounce", surface: s };
    }
    if (f.y > WORLD.GROUND_Y - PUP.RADIUS) {
      f.y = WORLD.GROUND_Y - PUP.RADIUS;
      return { type: "miss" };
    }
  }
  if (f.y < -1500 || f.ticks > (glides ? FLIGHT.GLIDE_TICKS : baby ? FLIGHT.BABY_TICKS : FLIGHT.MAX_TICKS)) {
    return { type: "miss" };
  }
  return event;
}

function slide(f: Flight, s: Surface): FlightEvent {
  f.vx *= FLIGHT.ICE_DRAG;
  f.x += f.vx;
  if (Math.abs(f.x - s.x) > (s.width ?? 100) / 2) {
    f.sliding = null;
    f.vy = 0;
    // Clear the corner so the pup drops instead of landing again.
    f.x = s.x + Math.sign(f.x - s.x) * ((s.width ?? 100) / 2 + PUP.RADIUS);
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

function collide(f: Flight, s: Surface): "land" | "bounce" | null {
  if (s.gone || s.open) return null;
  const r = PUP.RADIUS;
  const clings = has(f.kind, "sticky") && !s.bouncy;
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
    if (!s.bouncy) return "land";
    f.y -= deep;
    f.vy = -Math.max(FLIGHT.BOUNCY_MIN, Math.min(FLIGHT.BOUNCY_MAX, f.vy * FLIGHT.BOUNCY_BOOST));
    return "bounce";
  }
  const cx = Math.max(s.x - hw, Math.min(s.x + hw, f.x));
  const cy = Math.max(s.y - hh, Math.min(s.y + hh, f.y));
  const d = Math.hypot(f.x - cx, f.y - cy);
  if (d >= r) return null;

  const nx = d > 0 ? (f.x - cx) / d : 0;
  const ny = d > 0 ? (f.y - cy) / d : -1;
  const into = f.vx * nx + f.vy * ny;
  if (clings) return "land";

  f.x = cx + nx * r;
  f.y = cy + ny * r;
  if (into >= 0) return null;
  const k = 1 + (has(f.kind, "baby") ? FLIGHT.BABY_BOUNCE : FLIGHT.WALL_BOUNCE);
  f.vx -= k * into * nx;
  f.vy -= k * into * ny;
  return "bounce";
}
