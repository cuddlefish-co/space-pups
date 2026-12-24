import type { LevelData, Surface, Vec } from "./types.ts";
import { TIMING } from "./rules.ts";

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
  /** Whether anything here changes with time. */
  readonly timed: boolean;

  constructor(level: LevelData) {
    this.level = level;
    this.surfaces = level.surfaces.map((s) => ({ ...s }));
    this.timed = Boolean(
      level.gust || level.comets?.length || level.beams?.some((b) => b.blink) || level.surfaces.some((s) => s.move || s.crumble || s.slides),
    );
    this.place();
  }

  clone(): Stage {
    const c = new Stage(this.level);
    c.t = this.t;
    c.frozen = this.frozen;
    c.pressed = new Set(this.pressed);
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
    return this.surfaces.some((s) => s.slides && !s.held && s.slides.some(({ pad }, k) => (s.slid?.[k] ?? 0) !== Number(this.pressed.has(pad))));
  }

  private place() {
    this.surfaces.forEach((s, i) => {
      if (s.slides) this.slide(s, this.level.surfaces[i]!);
      if (!s.move) return;
      const { x, y } = this.level.surfaces[i]!;
      const a = Math.PI * 2 * (this.t / s.move.period + (s.move.phase ?? 0));
      s.x = x + Math.sin(a) * s.move.x;
      s.y = y + (s.move.orbit ? Math.cos(a) : Math.sin(a)) * s.move.y;
    });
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
