import type { LevelData, Surface, Vec } from "./types.ts";
import { MAGNET, TIMING } from "./rules.ts";

/** A landed pup with a collar: 0 blue, 1 red. */
export interface Collar extends Vec {
  color: number;
  surface: number;
}

/**
 * The parts of a level that change by themselves, on the same 60 Hz tick as
 * flight. Everything follows from the tick count and what pups are standing on,
 * so the aim preview can run a copy ahead and be exact.
 */
export class Stage {
  readonly level: LevelData;
  surfaces: Surface[];
  t = 0;
  /** Ticks left of a time freeze. Flying pups keep going. */
  frozen = 0;
  /** Numbers of the pads that have the right sort of pup on them. */
  pressed = new Set<number>();
  /** Every pup with a collar that has landed. */
  collars: Collar[] = [];
  /** Whether anything here changes with time. */
  readonly timed: boolean;

  constructor(level: LevelData) {
    this.level = level;
    this.surfaces = level.surfaces.map((s) => ({ ...s }));
    this.timed = Boolean(
      level.gust || level.comets?.length || level.beams?.some((b) => b.blink) || level.surfaces.some((s) => s.move || s.crumble || s.slides || s.rail),
    );
    this.place();
  }

  clone(): Stage {
    const c = new Stage(this.level);
    c.t = this.t;
    c.frozen = this.frozen;
    c.pressed = new Set(this.pressed);
    c.collars = this.collars;
    c.surfaces = this.surfaces.map((s) => ({ ...s }));
    return c;
  }

  tick() {
    if (this.frozen > 0) {
      this.frozen--;
      return;
    }
    this.t++;
    if (!this.timed) return;
    this.place();
    for (const s of this.surfaces) {
      if (s.timer === undefined || --s.timer > 0) continue;
      s.gone = !s.gone;
      s.timer = s.gone ? TIMING.REGROW : undefined;
    }
  }

  /** Whether something is on its way to where a pad sends it, or back. */
  get sliding(): boolean {
    return this.surfaces.some((s) => s.moving || s.slides && !s.held && s.slides.some(({ pad }, k) => (s.slid?.[k] ?? 0) !== Number(this.pressed.has(pad))));
  }

  private place() {
    this.surfaces.forEach((s, i) => {
      if (s.slides) this.slide(s, this.level.surfaces[i]!);
      if (s.rail) this.roll(s, i, this.level.surfaces[i]!);
      if (!s.move) return;
      const { x, y } = this.level.surfaces[i]!;
      const a = Math.PI * 2 * (this.t / s.move.period + (s.move.phase ?? 0));
      s.x = x + Math.sin(a) * s.move.x;
      s.y = y + (s.move.orbit ? Math.cos(a) : Math.sin(a)) * s.move.y;
    });
    // Goo comes after everything it can be stuck to
    for (const s of this.surfaces) {
      if (!s.stuck) continue;
      const on = this.surfaces[s.stuck.to]!;
      Object.assign(s, { x: on.x + s.stuck.x, y: on.y + s.stuck.y, gone: on.gone });
    }
  }

  /** One step towards where the pads want it. */
  private slide(s: Surface, { x, y }: Vec) {
    if (s.held) return;
    const step = 1 / TIMING.SLIDE;
    const slid = s.slides!.map(({ pad }, k) => Math.max(0, Math.min(1, (s.slid?.[k] ?? 0) + (this.pressed.has(pad) ? step : -step))));
    // Exact at both ends, and gentle in between
    s.slid = slid.map((n) => (n < step / 2 ? 0 : n > 1 - step / 2 ? 1 : n));
    const ease = (n: number) => n * n * (3 - 2 * n);
    s.x = x + s.slides!.reduce((sum, to, k) => sum + to.x * ease(s.slid![k]!), 0);
    s.y = y + s.slides!.reduce((sum, to, k) => sum + to.y * ease(s.slid![k]!), 0);
  }

  /** Which collars pull (1) or push (-1) a piece on a rail right now. Nobody moves what they sit on. */
  pulls(i: number): Array<{ from: Collar; way: number }> {
    const s = this.surfaces[i]!;
    if (!s.rail) return [];
    return this.collars.flatMap((from) => (from.surface === i || Math.hypot(from.x - s.x, from.y - s.y) > MAGNET.REACH ? [] : [{ from, way: from.color === s.rail!.color ? 1 : -1 }]));
  }

  /** One step along its rail. It comes to rest as close to a pup that pulls it as it can get, or out of the way of one that pushes. */
  private roll(s: Surface, i: number, { x, y }: Vec) {
    const rail = s.rail!;
    const long = Math.hypot(rail.x, rail.y);
    const pulls = this.pulls(i);
    const at = s.railed ?? 0;
    /** How hard it is drawn towards the end of the rail from here. */
    const force = (t: number) => pulls.reduce((sum, { from, way }) => {
      const [dx, dy] = [from.x - x - rail.x * t, from.y - y - rail.y * t];
      return sum + (way * (dx * rail.x + dy * rail.y)) / long / Math.max(20, Math.hypot(dx, dy)) ** 3;
    }, 0);
    const now = force(at);
    const next = Math.max(0, Math.min(1, at + (Math.sign(now) * MAGNET.SPEED) / long));
    // Going past the place where it comes to rest would only make it shiver
    const goes = !s.held && Math.abs(now) > 1e-7 && next !== at && force(next) * now > 0;
    s.moving = goes;
    s.railed = goes ? next : at;
    s.x = x + rail.x * s.railed;
    s.y = y + rail.y * s.railed;
  }

  /** Wind blowing right now, on top of the level's gravity. */
  get gust(): number {
    const g = this.level.gust;
    return g && !this.frozen && this.t % (g.calm + g.blow) >= g.calm ? g.x : 0;
  }

  shining(i: number): boolean {
    const blink = this.level.beams![i]!.blink;
    return !blink || this.t % (blink[0] + blink[1]) < blink[0];
  }

  /** Where a comet is, or null between passes. */
  comet(i: number): Vec | null {
    const c = this.level.comets![i]!;
    const u = ((this.t + (c.phase ?? 0) * c.period) % c.period) / c.travel;
    return u > 1 ? null : { x: c.from.x + (c.to.x - c.from.x) * u, y: c.from.y + (c.to.y - c.from.y) * u };
  }

  /** Whether a wall comes within `slack` of a straight line. Asked very often, so it makes nothing new. */
  walled(a: Vec, b: Vec, slack: number): boolean {
    for (const s of this.surfaces) {
      if (s.type !== "wall" || s.open || s.gone) continue;
      const hw = (s.width ?? 100) / 2 + slack;
      const hh = (s.height ?? 20) / 2 + slack;
      const [left, right, top, bottom] = [s.x - hw, s.x + hw, s.y - hh, s.y + hh];
      if ((a.x <= left && b.x <= left) || (a.x >= right && b.x >= right) || (a.y <= top && b.y <= top) || (a.y >= bottom && b.y >= bottom)) continue;
      // The part of the line that is between its sides, and then between its top and bottom
      let from = 0;
      let to = 1;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dx) >= 1e-9) {
        const [one, two] = [(left - a.x) / dx, (right - a.x) / dx];
        from = Math.max(from, Math.min(one, two));
        to = Math.min(to, Math.max(one, two));
      }
      if (Math.abs(dy) >= 1e-9) {
        const [one, two] = [(top - a.y) / dy, (bottom - a.y) / dy];
        from = Math.max(from, Math.min(one, two));
        to = Math.min(to, Math.max(one, two));
      }
      if (from < to) return true;
    }
    return false;
  }

  /** Whether a beam or a comet is in the way of a link. */
  blocked(a: Vec, b: Vec): boolean {
    const { beams = [], comets = [] } = this.level;
    return beams.some((beam, i) => this.shining(i) && crosses(a, b, beam.from, beam.to))
      || comets.some((_, i) => {
        const at = this.comet(i);
        return at !== null && toSegment(at, a, b) < 16;
      });
  }
}

function crosses(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const side = (p: Vec, q: Vec, r: Vec) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

export function toSegment(p: Vec, a: Vec, b: Vec): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(1, dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - dx * u, p.y - a.y - dy * u);
}
