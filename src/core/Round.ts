import type { LevelData, PupKind, Special, Surface, SurfaceDef, Vec } from "./types.ts";
import { BABY_REACH, FLIGHT, HUG_STRETCH, LONG_REACH, MEGA_REACH, PUP, REACH, TIMING, WORLD, hangs, has } from "./rules.ts";
import { Stage, toSegment } from "./Stage.ts";
import { DUST_REACH, specksFor } from "./dust.ts";

export interface PupNode extends Vec {
  id: number;
  surface: number;
  /** The player dragged it here, so it stays until dragged or tapped again. */
  placed?: boolean;
  kind: PupKind;
  /** Was in the level from the start, and sleeps until a pup links to it. */
  stray?: boolean;
  asleep?: boolean;
  /** The second half of a pup that split. */
  twin?: boolean;
}

/** Something a walking pup must stay in reach of. */
interface Hold {
  at: Vec;
  reach: number;
}

/** What a tick changed that the player should see. */
export interface Changes {
  /** Pups whose platform crumbled. They drop to the ground, dizzy. */
  fell: number[];
  /** Those of them that now sit with the dizzy pups. The rest just wander home. */
  dizzy: number[];
  /** Some pup found a better place to stand. */
  walked: boolean;
  /** The sleeping pup had to blow a new bubble. */
  newBubble: boolean;
}

/** Ids of the front of the lineup and the first sleeping pup to rescue; more of those count down from there. Pups count up from 1. */
export const ORIGIN = -1;
export const GOAL = -2;
export const isGoal = (id: number) => id <= GOAL;

export type Link = [number, number];

const BRIDGE = { width: 90, height: 16 };

/** Pups on the same surface keep at least this far apart as they walk. */
const SPACING = 32;

/**
 * Rules for one attempt at a level, with no rendering.
 *
 * Every pup links to its nearest neighbours: other pups, the front of the
 * lineup (ORIGIN) or the sleeping pups to rescue (GOAL and below), which never
 * link to each other. A landed pup that isn't in reach of a
 * neighbour walks over if its surface lets it, and linked pups walk to stretch
 * their group towards the end it is missing, without letting go. The player
 * can also drag a pup along its surface. Pups on sticky surfaces never move.
 * The level is won when links join the lineup to every sleeping pup.
 *
 * Pups that miss lose their helmet and sit dizzy next to the lineup. They are
 * safe and counted, and can be revived (see the cardinal rule in rules.ts).
 */
export class Round {
  readonly level: LevelData;
  stage: Stage;
  pups: PupNode[] = [];
  links: Link[] = [];
  /** Pups with a helmet waiting to be launched, front first. */
  queue: PupKind[];
  /** Pups that missed and are sitting next to the lineup. */
  dizzy: PupKind[] = [];
  /** Stardust in this level, and which specks have been picked up. */
  readonly specks: Vec[];
  dust = new Set<number>();
  /** Ticks left of a big hug. */
  hug = 0;
  used = 0;
  /** Ticks left in the sleeping pup's bubble, and how many new ones it has needed. */
  bubble: number;
  newBubbles = 0;
  status: "playing" | "won" = "playing";
  /** The player is holding a pup, so don't win or rearrange until they let go. */
  private held = false;
  private nextId = 1;
  /** Which surface each sleeping pup to rescue is on, or -1. */
  private beds: number[];

  constructor(level: LevelData) {
    this.level = level;
    this.stage = new Stage(level);
    this.specks = specksFor(level);
    const { colors, specials } = level;
    this.queue = Array.from({ length: level.helmets }, (_, i) => ({
      color: colors ? colors[i % colors.length]! : i,
      special: specials?.[i % specials.length] ?? undefined,
    }));
    this.bubble = level.bubble ?? 0;
    this.beds = level.goals.map((g) => level.surfaces.findIndex((s) => s.type !== "home" && dist(restingPoint(s, g.x, g.y - 1), g) < 3));
    for (const { x, y, surface } of level.sleepers ?? []) {
      const id = this.nextId++;
      this.pups.push({ id, surface, kind: { color: id + 3 }, stray: true, asleep: true, ...restingPoint(this.surfaces[surface]!, x, y) });
    }
    this.links = this.nearestLinks();
  }

  clone(): Round {
    const c: Round = Object.create(Round.prototype);
    Object.assign(c, this, {
      stage: this.stage.clone(),
      pups: this.pups.map((p) => ({ ...p })),
      links: [...this.links],
      queue: [...this.queue],
      dizzy: [...this.dizzy],
      dust: new Set(this.dust),
    });
    return c;
  }

  get surfaces(): Surface[] {
    return this.stage.surfaces;
  }

  get remaining(): number {
    return this.queue.length;
  }

  get stars(): number {
    if (this.status !== "won") return 0;
    const over = this.used - this.level.par;
    return Math.max(1, (over <= 0 ? 3 : over <= 2 ? 2 : 1) - this.newBubbles);
  }

  at(id: number): Vec {
    if (id === ORIGIN) return this.level.origin;
    if (isGoal(id)) return this.level.goals[GOAL - id]!;
    return this.pup(id);
  }

  launch(): PupKind {
    this.used++;
    return this.queue.shift()!;
  }

  /** No helmets left. The player may still win by dragging. */
  get out(): boolean {
    return this.status === "playing" && this.remaining <= 0;
  }

  /** A pup landed back at the lineup, so it can be launched again. */
  rejoin(kind: PupKind) {
    this.queue.push(kind);
    this.used--;
  }

  /** A pup didn't land anywhere, so it sits down dizzy. */
  miss(kind: PupKind = { color: 0 }) {
    this.dizzy.push(kind);
  }

  /** Give the next pup an item to wear, or take it off again. */
  wear(boost?: Special) {
    this.queue[0] = { ...this.queue[0]!, boost };
  }

  /** Pick-me-up: every dizzy pup gets a new helmet and rejoins the lineup. */
  revive(): PupKind[] {
    const better = this.dizzy.map((kind) => ({ ...kind, boost: undefined }));
    this.dizzy = [];
    this.queue.push(...better);
    return better;
  }

  /** Whether there is anything here for a time freeze to stop. */
  get moves(): boolean {
    return this.stage.timed || this.level.bubble !== undefined;
  }

  freeze() {
    this.stage.frozen = TIMING.FREEZE;
  }

  /** Big hug: every link stretches further for a while, which may be enough to win. */
  bigHug() {
    this.hug = TIMING.HUG;
    this.settle();
  }

  /** Whether a star bridge fits here: clear of everything, and on screen. */
  bridgeFits({ x, y }: Vec): boolean {
    const [hw, hh] = [BRIDGE.width / 2, BRIDGE.height / 2];
    const gap = (at: Vec, w: number, h: number) => Math.max(Math.abs(x - at.x) - hw - w, Math.abs(y - at.y) - hh - h);
    const { holes = [], wormholes = [], launcher, goals } = this.level;
    return x > hw + 10 && x < WORLD.WIDTH - hw - 10 && y > 190 && y < WORLD.GROUND_Y - 110
      && gap(launcher, 60, 45) > 0 && goals.every((g) => gap(g, 34, 34) > 0)
      && this.surfaces.every((s) => (s.type === "asteroid" ? gap(s, s.radius ?? 40, s.radius ?? 40) : gap(s, (s.width ?? 100) / 2, (s.height ?? 20) / 2)) > 8)
      && this.pups.every((p) => gap(p, 20, 34) > 0)
      && holes.every((h) => gap(h, h.radius + 10, h.radius + 10) > 0)
      && wormholes.flat().every((m) => gap(m, FLIGHT.WORMHOLE_RADIUS, FLIGHT.WORMHOLE_RADIUS) > 0);
  }

  bridge({ x, y }: Vec): Surface {
    const s: Surface = { type: "platform", x, y, ...BRIDGE, bridge: true };
    this.surfaces.push(s);
    return s;
  }

  /** Pick up the stardust a flying pup passed on this tick. */
  gather(from: Vec, to: Vec): number[] {
    const found = this.specks.flatMap((s, i) => (!this.dust.has(i) && toSegment(s, from, to) < DUST_REACH ? [i] : []));
    for (const i of found) this.dust.add(i);
    return found;
  }

  land(x: number, y: number, surface: number, kind: PupKind = { color: 0 }): number {
    const id = this.nextId++;
    const s = this.surfaces[surface]!;
    const at = restingPoint(s, x, y);
    // Shuffle off a sleeping pup rather than sit on it.
    this.beds.forEach((bed, i) => {
      const goal = this.level.goals[i]!;
      if (bed !== surface || s.type === "asteroid" || dist(at, goal) >= SPACING) return;
      const side = (hangs(s) ? at.y < goal.y : at.x < goal.x) ? -1 : 1;
      const [one, other] = [side, -side].map((d) => (hangs(s) ? restingPoint(s, s.x, goal.y + d * SPACING) : restingPoint(s, goal.x + d * SPACING, y - 1))) as [Vec, Vec];
      Object.assign(at, dist(other, goal) > dist(one, goal) + 1 ? other : one);
    });
    this.pups.push({ id, surface, kind, ...at });
    if (has(kind, "split")) {
      const twin: PupNode = { id: this.nextId++, surface, kind, twin: true, ...at };
      this.pups.push(twin);
      // Step apart, to whichever side has room.
      const beside = s.type === "asteroid"
        ? [0.6, -0.6].map((turn) => {
          const a = Math.atan2(at.y - s.y, at.x - s.x) + turn;
          return restingPoint(s, s.x + Math.cos(a) * 100, s.y + Math.sin(a) * 100);
        })
        : [SPACING, -SPACING].map((d) => (hangs(s) ? restingPoint(s, at.x, at.y + d) : restingPoint(s, at.x + d, at.y)));
      Object.assign(twin, beside.reduce((a, b) => (dist(b, at) > dist(a, at) + 1 ? b : a)));
    }
    if (s.crumble && s.timer === undefined) s.timer = TIMING.CRUMBLE;
    this.settle();
    return id;
  }

  /** What would happen if the next pup landed here, this many ticks from now. */
  forecast(x: number, y: number, surface: number, ticks = 0): { id: number; after: Round } {
    const after = this.clone();
    const kind = after.queue[0] ?? { color: 0 };
    after.launch();
    after.advance(ticks);
    return { id: after.land(x, y, surface, kind), after };
  }

  /** Move time on by one tick. Nothing changes once the level is won. */
  tick(relink = true): Changes {
    const changes: Changes = { fell: [], dizzy: [], walked: false, newBubble: false };
    if (this.status === "won") return changes;
    if (this.hug > 0 && --this.hug === 0) {
      this.settle();
      changes.walked = true;
      if (this.joined) return changes;
    }
    if (this.stage.frozen) {
      this.stage.tick();
      return changes;
    }
    if (this.level.bubble && this.used > 0 && --this.bubble <= 0) {
      this.bubble = this.level.bubble;
      this.newBubbles++;
      changes.newBubble = true;
    }
    if (!this.stage.timed) {
      this.stage.tick();
      return changes;
    }

    const before = this.surfaces.map(({ x, y }) => ({ x, y }));
    this.stage.tick();
    for (const p of this.pups) {
      const s = this.surfaceOf(p);
      p.x += s.x - before[p.surface]!.x;
      p.y += s.y - before[p.surface]!.y;
      if (s.gone) changes.fell.push(p.id);
    }
    if (changes.fell.length) {
      // Twins count as one pup, so only one of them is added.
      const counted = this.pups.filter((p) => changes.fell.includes(p.id) && !p.twin && !p.stray);
      changes.dizzy = counted.map((p) => p.id);
      this.dizzy.push(...counted.map((p) => p.kind));
      this.pups = this.pups.filter((p) => !changes.fell.includes(p.id));
      relink = true;
    }
    if (!this.held && this.stage.t % TIMING.RETHINK === 0) {
      const stood = this.pups.map((p) => p.x + p.y);
      this.settle();
      changes.walked = this.pups.some((p, i) => Math.abs(p.x + p.y - stood[i]!) > 0.5);
    } else if (relink) {
      this.relink();
      if (!this.held && this.joined) this.status = "won";
    }
    return changes;
  }

  /** Many ticks at once, checking links only now and then. */
  advance(ticks: number) {
    for (let i = 1; i <= ticks; i++) this.tick(i % 10 === 0 || i === ticks);
  }

  canDrag(id: number): boolean {
    const p = this.pup(id);
    return !this.surfaceOf(p).sticky && !p.asleep && !has(p.kind, "sticky");
  }

  /** Slide a pup along its surface to the point nearest the pointer. */
  drag(id: number, to: Vec) {
    const p = this.pup(id);
    if (!this.canDrag(id)) return;
    walkTowards(p, this.surfaceOf(p), to, [], this.crowd(p));
    p.placed = true;
    this.held = true;
    this.relink();
  }

  drop() {
    this.held = false;
    this.settle();
  }

  /** Let a pup the player placed go back to moving by itself. */
  release(id: number) {
    this.pup(id).placed = false;
    this.settle();
  }

  pup(id: number): PupNode {
    return this.pups.find((p) => p.id === id)!;
  }

  /** How far this one can stretch a tentacle. */
  reachOf(id: number): number {
    const kind = id > 0 ? this.pup(id).kind : null;
    const reach = !kind ? REACH : has(kind, "mega") ? MEGA_REACH : has(kind, "baby") ? BABY_REACH : has(kind, "long") ? LONG_REACH : REACH;
    return this.hug > 0 ? reach * HUG_STRETCH : reach;
  }

  /** How far apart two can be and still link. The longer arms decide, except with a baby, who has to be close. */
  private span(a: number, b: number): number {
    const [short, long] = [this.reachOf(a), this.reachOf(b)].sort((p, q) => p - q) as [number, number];
    return short < REACH ? short : long;
  }

  private canLink(a: Vec, b: Vec, reach: number): boolean {
    return dist(a, b) <= reach && !this.stage.blocked(a, b);
  }

  private surfaceOf(p: PupNode): Surface {
    return this.surfaces[p.surface]!;
  }

  private walks(p: PupNode): boolean {
    return !p.placed && this.canDrag(p.id);
  }

  private crowd(p: PupNode): Vec[] {
    return [...this.pups.filter((q) => q !== p && q.surface === p.surface), ...this.level.goals.filter((_, i) => this.beds[i] === p.surface)];
  }

  private near(p: PupNode): Hold[] {
    return this.neighbours(p.id).map((id) => ({ at: this.at(id), reach: this.span(p.id, id) }));
  }

  /** Bring links and doors up to date, and wake any sleeper that got a link. */
  private relink() {
    for (let woke = true; woke;) {
      woke = false;
      this.links = this.nearestLinks();
      for (const p of this.pups) {
        if (!p.asleep || !this.neighbours(p.id).length) continue;
        p.asleep = false;
        woke = true;
      }
    }
    for (const s of this.surfaces) {
      if (s.door) s.open = this.pups.some((p) => !p.asleep && this.surfaceOf(p).button === s.door);
    }
  }

  /** Link, walk over and stretch until nothing changes. */
  private settle() {
    this.relink();
    for (let i = 0; i < 12 && !this.joined; i++) {
      const before = this.links.length;
      for (let n = 0; n < 20 && this.walkOver(); n++) this.relink();
      if (this.joined) break;
      this.stretch();
      this.relink();
      if (this.links.length === before && i > 0) break;
    }
    if (this.joined) this.status = "won";
  }

  /** Bring the closest two unlinked groups together, if walking can do it. */
  private walkOver(): boolean {
    const roam = (id: number) => {
      const p = this.pups.find((q) => q.id === id);
      if (!p || !this.walks(p)) return 0;
      const s = this.surfaceOf(p);
      return s.type === "asteroid" ? 2 * ((s.radius ?? 40) + PUP.RADIUS + PUP.LIFT) : hangs(s) ? s.height ?? 100 : s.width ?? 100;
    };
    const pairs: Array<{ a: number; b: number; d: number }> = [];
    const ids = this.ids();
    const groups = new Map(ids.map((id) => [id, this.group(id)]));
    ids.forEach((a, i) => {
      for (const b of ids.slice(i + 1)) {
        if (groups.get(a)!.has(b)) continue;
        if (!this.mayLink(a, b)) continue;
        const d = dist(this.at(a), this.at(b));
        if (d <= this.span(a, b) + roam(a) + roam(b)) pairs.push({ a, b, d });
      }
    });
    pairs.sort((p, q) => p.d - q.d);
    return pairs.some(({ a, b }) => this.approach(a, b));
  }

  /** Sleeping pups only link to a pup that is awake, so never to each other. */
  private mayLink(a: number, b: number): boolean {
    const asleep = (id: number) => isGoal(id) || (id > 0 && this.pup(id).asleep);
    return (!asleep(a) || (b > 0 && !asleep(b))) && (!asleep(b) || (a > 0 && !asleep(a)));
  }

  /** Walk two pups towards each other until they can link; undo if they can't. */
  private approach(a: number, b: number): boolean {
    const reach = this.span(a, b) - 0.5;
    const pair = [[a, b], [b, a]] as const;
    const movers = pair.flatMap(([id, other]) => {
      const p = this.pups.find((q) => q.id === id);
      return p && this.walks(p) ? [{
        p, s: this.surfaceOf(p), to: this.at(other), near: this.near(p), crowd: this.crowd(p), x: p.x, y: p.y,
      }] : [];
    });
    for (let i = 0; i < 160; i++) {
      let moved = false;
      for (const { p, s, to, near, crowd } of movers) {
        const { x, y } = p;
        walkTowards(p, s, stepTowards(p, s, to, 5), near, crowd);
        if (Math.hypot(p.x - x, p.y - y) > 0.05) moved = true;
        if (this.canLink(p, to, reach)) return true;
      }
      if (!moved) break;
    }
    for (const m of movers) Object.assign(m.p, { x: m.x, y: m.y });
    return false;
  }

  neighbours(id: number): number[] {
    return this.links.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
  }

  /** Everything linked to this one, itself included. */
  group(id: number): Set<number> {
    const seen = new Set([id]);
    for (const at of seen) for (const n of this.neighbours(at)) seen.add(n);
    return seen;
  }

  /** Whether every sleeping pup is linked to the lineup. */
  get joined(): boolean {
    const group = this.group(ORIGIN);
    return this.goalIds.every((id) => group.has(id));
  }

  /** Ids from the lineup to each sleeping pup that is joined to it. */
  paths(): number[][] {
    const cameFrom = new Map<number, number>([[ORIGIN, ORIGIN]]);
    for (const [id] of cameFrom) {
      for (const n of this.neighbours(id)) if (!cameFrom.has(n)) cameFrom.set(n, id);
    }
    return this.goalIds.filter((id) => cameFrom.has(id)).map((id) => {
      const path = [id];
      while (path[0] !== ORIGIN) path.unshift(cameFrom.get(path[0]!)!);
      return path;
    });
  }

  /** Total distance still to bridge to reach everyone, using any pups on the way. */
  gap(): number {
    const ids = this.ids();
    const joined = new Set([ORIGIN]);
    const missing = new Set(this.goalIds);
    let total = 0;
    // Branch out from what is joined so far to the nearest sleeping pup, until none is left.
    while (missing.size) {
      const cost = new Map(ids.map((id) => [id, joined.has(id) ? 0 : Infinity]));
      const from = new Map<number, number>();
      const open = new Set(ids);
      let found = GOAL;
      while (open.size) {
        const id = [...open].reduce((a, b) => (cost.get(b)! < cost.get(a)! ? b : a));
        if (missing.has(id)) {
          found = id;
          break;
        }
        open.delete(id);
        for (const n of open) {
          const [a, b] = [this.at(id), this.at(n)];
          const via = cost.get(id)! + Math.max(0, dist(a, b) - this.span(id, n))
            + (this.stage.blocked(a, b) ? REACH * 1.5 : 0) + (isGoal(n) && id < 0 ? REACH / 2 : 0);
          if (via < cost.get(n)!) {
            cost.set(n, via);
            from.set(n, id);
          }
        }
      }
      total += cost.get(found)!;
      missing.delete(found);
      for (let id: number | undefined = found; id !== undefined; id = from.get(id)) joined.add(id);
    }
    return total;
  }

  get goalIds(): number[] {
    return this.level.goals.map((_, i) => GOAL - i);
  }

  private ids(): number[] {
    return [ORIGIN, ...this.goalIds, ...this.pups.map((p) => p.id)];
  }

  /** Shortest links first, skipping any that would only close a loop. */
  private nearestLinks(): Link[] {
    const ids = this.ids();
    const pairs: Array<{ link: Link; length: number }> = [];
    ids.forEach((a, i) => {
      for (const b of ids.slice(i + 1)) {
        const [p, q] = [this.at(a), this.at(b)];
        const length = dist(p, q);
        const reach = this.span(a, b);
        if (length <= reach && this.mayLink(a, b) && !this.stage.blocked(p, q)) pairs.push({ link: [a, b], length });
      }
    });
    pairs.sort((p, q) => p.length - q.length);

    const group = new Map(ids.map((id) => [id, id]));
    const links: Link[] = [];
    for (const { link } of pairs) {
      const [a, b] = [group.get(link[0])!, group.get(link[1])!];
      if (a === b) continue;
      for (const [id, g] of group) if (g === b) group.set(id, a);
      links.push(link);
    }
    return links;
  }

  /**
   * Pups at the end of a group head for the nearest sleeping pup it is missing,
   * or for the lineup if it hasn't got that; pups in the middle even out between their neighbours. One pup moves at a
   * time and never out of reach of a neighbour, so no link can break.
   */
  private stretch() {
    const fromOrigin = this.group(ORIGIN);
    const missing = this.goalIds.filter((id) => !fromOrigin.has(id));
    const fromGoal = new Set(missing.flatMap((id) => [...this.group(id)]));
    const line = this.pups.flatMap((p) => {
      const nearest = missing.map((id) => this.at(id)).reduce<Vec | null>((a, b) => (a && dist(a, p) <= dist(b, p) ? a : b), null);
      const target = fromOrigin.has(p.id) ? nearest : fromGoal.has(p.id) ? this.level.origin : null;
      return target && this.walks(p) ? [{ p, target, near: this.near(p), crowd: this.crowd(p) }] : [];
    });
    for (let pass = 0; pass < 24; pass++) {
      let moved = 0;
      for (const { p, target, near, crowd } of line) {
        const { x, y } = p;
        const aim = near.length === 1 ? target : {
          x: near.reduce((sum, n) => sum + n.at.x, 0) / near.length,
          y: near.reduce((sum, n) => sum + n.at.y, 0) / near.length,
        };
        walkTowards(p, this.surfaceOf(p), aim, near, crowd);
        moved = Math.max(moved, Math.abs(p.x - x) + Math.abs(p.y - y));
      }
      if (moved < 0.2) break;
    }
  }
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Where a pup that touched a surface ends up once it is on its legs. */
export function restingPoint(s: SurfaceDef, x: number, y: number): Vec {
  if (s.type === "asteroid") {
    const a = Math.atan2(y - s.y, x - s.x);
    const r = (s.radius ?? 40) + PUP.RADIUS + PUP.LIFT;
    return { x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r };
  }
  if (hangs(s)) {
    const room = Math.max(0, (s.height ?? 100) / 2 - PUP.RADIUS);
    return { x: s.x, y: Math.max(s.y - room, Math.min(s.y + room, y)) };
  }
  const hw = (s.width ?? 100) / 2;
  const hh = (s.height ?? 20) / 2;
  const off = PUP.RADIUS + PUP.LIFT;
  // Only clinging pups end up on a side or underneath.
  if (y > s.y - hh && Math.abs(x - s.x) > hw) return { x: s.x + Math.sign(x - s.x) * (hw + off), y: Math.min(s.y + hh, y) };
  const inside = Math.max(0, hw - PUP.RADIUS);
  return {
    x: Math.max(s.x - inside, Math.min(s.x + inside, x)),
    y: y > s.y + hh ? s.y + hh + off : s.y - hh - off,
  };
}

/** A point a few pixels along the surface in the direction of `to`. */
function stepTowards(p: Vec, s: SurfaceDef, to: Vec, step: number): Vec {
  if (hangs(s)) return { x: p.x, y: p.y + Math.max(-step, Math.min(step, to.y - p.y)) };
  if (s.type !== "asteroid") {
    return { x: p.x + Math.max(-step, Math.min(step, to.x - p.x)), y: p.y };
  }
  const from = Math.atan2(p.y - s.y, p.x - s.x);
  const turn = angleDiff(from, Math.atan2(to.y - s.y, to.x - s.x));
  const most = step / dist(p, s);
  const a = from + Math.max(-most, Math.min(most, turn));
  return { x: s.x + Math.cos(a) * 100, y: s.y + Math.sin(a) * 100 };
}

function walkTowards(p: PupNode, s: SurfaceDef, aim: Vec, holds: Hold[], crowd: Vec[]) {
  if (s.type === "asteroid") {
    const start = Math.atan2(p.y - s.y, p.x - s.x);
    const turn = angleDiff(start, Math.atan2(aim.y - s.y, aim.x - s.x));
    const steps = Math.ceil(Math.abs(turn) / 0.02);
    for (let i = 1; i <= steps; i++) {
      const a = start + (turn * i) / steps;
      const to = restingPoint(s, s.x + Math.cos(a), s.y + Math.sin(a));
      if (holds.some((n) => dist(n.at, to) > n.reach)) return;
      if (crowd.some((c) => dist(c, to) < SPACING && dist(c, to) < dist(c, p))) return;
      p.x = to.x;
      p.y = to.y;
    }
    return;
  }

  // Along the top of a platform, or up and down a vine or rope.
  const [along, across] = hangs(s) ? ["y", "x"] as const : ["x", "y"] as const;
  const half = (hangs(s) ? s.height ?? 100 : s.width ?? 100) / 2 - PUP.RADIUS;
  let lo = s[along] - half;
  let hi = s[along] + half;
  for (const { at, reach } of holds) {
    const d = Math.sqrt(Math.max(0, reach ** 2 - (at[across] - p[across]) ** 2)) - 0.01;
    lo = Math.max(lo, at[along] - d);
    hi = Math.min(hi, at[along] + d);
  }
  for (const c of crowd) {
    if (c[along] >= p[along]) hi = Math.min(hi, Math.max(p[along], c[along] - SPACING));
    else lo = Math.max(lo, Math.min(p[along], c[along] + SPACING));
  }
  if (lo <= hi) p[along] = Math.max(lo, Math.min(hi, aim[along]));
}

export function angleDiff(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
