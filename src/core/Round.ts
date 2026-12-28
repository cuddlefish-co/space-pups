import type { LevelData, PupKind, Special, Surface, SurfaceDef, Vec } from "./types.ts";
import { BABY_REACH, FLIGHT, HUG_STRETCH, LONG_REACH, PART_REACH, PUP, REACH, TIMING, WORLD, hangs, has, isThing, sidesOf, under } from "./rules.ts";
import { Stage, toSegment } from "./Stage.ts";
import { typeOf } from "./pupTypes.ts";
import type { Move } from "./moves.ts";
import { finish } from "./finish.ts";
import { DUST_REACH, dustReach, parcelFor, specksFor } from "./dust.ts";

export interface PupNode extends Vec {
  id: number;
  surface: number;
  /** The player dragged it here, so it stays until dragged or tapped again, or until a walk would win the level. */
  placed?: boolean;
  kind: PupKind;
  /** Was in the level from the start. */
  stray?: boolean;
  /** Waits for a pup to link to it: fast asleep, or lost out in space, where it can walk over. */
  asleep?: boolean;
  /** Puzzles: hanging over the edge of its surface, from the arms of the pup with this id. */
  dangles?: number;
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
/** What goo sets into: how wide and thick a ledge or step is, and how long a rope. */
const GOO = { WIDE: 44, THICK: 10, ROPE: 64 };

/** A rope that was launched: how long, how short it may get, how far above and beside the ledge it hooks on to it hangs, and half the room it needs. */
const LINE = { LONG: 190, SHORT: 50, ABOVE: 22, OUT: 9, ROOM: 4 };

/** Half as thick as an arm, which has to fit through an opening. */
const ARM = 2;
/** Pups on the same surface keep at least this far apart as they walk. */
export const SPACING = 32;

/** The pups a level gives out, in the order they wait. */
export const pupsFor = ({ helmets, colors, specials }: Pick<LevelData, "helmets" | "colors" | "specials">): PupKind[] =>
  Array.from({ length: helmets }, (_, i) => ({ color: colors ? colors[i % colors.length]! : i, special: specials?.[i % specials.length] ?? undefined }));

/**
 * Rules for one attempt at a level, with no rendering.
 *
 * Every pup links to its nearest neighbours: other pups, the front of the
 * lineup (ORIGIN) or the pups to rescue (GOAL and below), which never
 * link to each other. Those sleep where they are, except in space: there they
 * are lost and awake, and are among `pups` because they walk like the rest. A landed pup that isn't in reach of a
 * neighbour walks over if its surface lets it, and linked pups walk to stretch
 * their group towards the end it is missing, without letting go. The player
 * can also drag a pup along its surface, and there it stays unless walking on
 * would win the level. Pups on sticky surfaces never move.
 * The level is won when links join the lineup to every sleeping pup.
 *
 * Pups that miss walk back to the lineup if they never got high. From higher
 * up they lose their helmet and sit dizzy next to the lineup. They are
 * safe and counted, and can be revived (see the cardinal rule in rules.ts).
 */
export class Round {
  readonly level: LevelData;
  stage: Stage;
  pups: PupNode[] = [];
  links: Link[] = [];
  /** Pups with a helmet waiting to be launched, front first. */
  queue: PupKind[];
  /** Pups that missed from high up and are sitting next to the lineup. */
  dizzy: PupKind[] = [];
  /** Stardust in this level, and which specks have been picked up. */
  readonly specks: Vec[];
  dust = new Set<number>();
  /** Puzzles: where the pups that were launched were last, to see what they pass as they get about. */
  private trail = new Map<number, Vec>();
  /** Where the item hidden here floats, until it is caught. */
  parcel: Vec | null;
  /** Whether there has been a big hug, which lasts for the rest of the level. */
  hug = false;
  used = 0;
  /** Ticks left in the sleeping pup's bubble, and how many new ones it has needed. */
  bubble: number;
  newBubbles = 0;
  status: "playing" | "won" = "playing";
  /** The player is holding a pup, so don't win or rearrange until they let go. */
  private held = false;
  private nextId = 1;
  /** How everything was when it last looked for a walk that wins and found none. */
  private looked = "";
  /** Which surface each pup to rescue is on, or -1. */
  private beds: number[];

  constructor(level: LevelData) {
    this.level = level;
    this.stage = new Stage(level);
    this.specks = specksFor(level);
    this.parcel = parcelFor(level);
    this.queue = pupsFor(level);
    this.bubble = level.bubble ?? 0;
    this.beds = level.goals.map((g) => level.surfaces.findIndex((s) => s.type !== "home" && dist(restingPoint(s, g.x, g.y - 1), g) < 3));
    for (const { x, y, surface } of level.sleepers ?? []) {
      const id = this.nextId++;
      this.pups.push({ id, surface, kind: { color: id + 3 }, stray: true, asleep: true, ...restingPoint(this.surfaces[surface]!, x, y) });
    }
    if (level.space) {
      level.goals.forEach((g, i) => {
        const surface = this.beds[i]!;
        const s = this.surfaces[surface];
        if (g.part || !s || s.crumble) return;
        this.pups.push({ id: GOAL - i, surface, kind: { color: i }, stray: true, ...restingPoint(s, g.x + s.x - level.surfaces[surface]!.x, g.y + s.y - level.surfaces[surface]!.y - 1) });
      });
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
      trail: new Map(this.trail),
    });
    return c;
  }

  get surfaces(): Surface[] {
    return this.stage.surfaces;
  }

  get remaining(): number {
    return this.queue.length;
  }

  /** Nothing is left to pick up. */
  get gathered(): boolean {
    return this.dust.size === this.specks.length && !this.parcel;
  }

  /** One for winning, one for picking up everything, and one for the fewest pups. */
  get stars(): number {
    if (this.status !== "won") return 0;
    return Math.max(1, 1 + Number(this.gathered) + Number(this.used <= this.level.par) - this.newBubbles);
  }

  at(id: number): Vec {
    if (id === ORIGIN) return this.level.ladder?.[0] ?? this.level.origin;
    return this.pups.find((p) => p.id === id) ?? this.level.goals[GOAL - id]!;
  }

  /** Where two that link hold each other. On a ladder that is the closest place to the other one that it can get its arms to. */
  ends(a: number, b: number): [Vec, Vec] {
    if (this.level.ladder && a === ORIGIN) return [this.rung(this.at(b)), this.at(b)];
    if (this.level.ladder && b === ORIGIN) return [this.at(a), this.rung(this.at(a))];
    return [this.at(a), this.at(b)];
  }

  /** The place on the ladder somebody here would hold on to. */
  rung(from: Vec): Vec {
    const { ladder } = this.level;
    if (!ladder) return this.level.origin;
    const closest = onLadder(ladder, from);
    if (dist(closest, from) > LONG_REACH * HUG_STRETCH || !this.apart(from, closest)) return closest;
    const others = ladder.slice(1).flatMap((b, i) => {
      const a = ladder[i]!;
      const n = Math.ceil(dist(a, b) / 6);
      return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
    }).filter((p) => dist(p, from) <= LONG_REACH * HUG_STRETCH).sort((p, q) => dist(p, from) - dist(q, from));
    return others.find((p) => !this.apart(from, p)) ?? closest;
  }

  launch(): PupKind {
    this.used++;
    return this.queue.shift()!;
  }

  /** No helmets left. The player may still win by dragging. */
  get out(): boolean {
    return this.status === "playing" && this.remaining <= 0;
  }

  /** The player wants this one of the queue to go next. The rest keep their order. */
  pick(i: number) {
    this.queue.unshift(...this.queue.splice(i, 1));
  }

  /** A pup is back at the lineup, so it can be launched again. That launch only counts if it was good for something, such as stardust. */
  rejoin(kind: PupKind, counts = false) {
    this.queue.push(kind);
    if (!counts) this.used--;
  }

  /** A pup didn't land anywhere and came down from high up, so it sits down dizzy. */
  miss(kind: PupKind = { color: 0 }) {
    if (isThing(kind)) return;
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

  /** Big hug: every link stretches further from now on, which may be enough to win. */
  bigHug() {
    this.hug = true;
    this.settle();
  }

  /** Whether a star bridge fits here: clear of everything, and on screen. */
  bridgeFits({ x, y }: Vec): boolean {
    const [hw, hh] = [BRIDGE.width / 2, BRIDGE.height / 2];
    const gap = (at: Vec, w: number, h: number) => Math.max(Math.abs(x - at.x) - hw - w, Math.abs(y - at.y) - hh - h);
    const { holes = [], wormholes = [], launcher, goals } = this.level;
    const [left, right] = sidesOf(this.level);
    return x > left + hw + 10 && x < right - hw - 10 && y > under(this.level, 190) && y < WORLD.GROUND_Y - 110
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

  /**
   * Goo hit a surface here. On a side it sets as a ledge, under a ceiling it runs down into a rope,
   * and on top it is a step. It goes along with whatever it is stuck to.
   */
  splat(x: number, y: number, surface: number): Surface {
    const on = this.surfaces[surface]!;
    const [hw, hh] = on.type === "asteroid" ? [on.radius ?? 40, on.radius ?? 40] : [hangs(on) ? 5 : (on.width ?? 100) / 2, (on.height ?? 20) / 2];
    const beside = Math.abs(x - on.x) - hw;
    const side = on.type === "asteroid" ? Math.abs(x - on.x) > Math.abs(y - on.y) : hangs(on) || (beside > 0 && y > on.y - hh);
    const { WIDE, THICK, ROPE } = GOO;
    const across = Math.max(-hw + 8, Math.min(hw - 8, x - on.x));
    const made: SurfaceDef = side
      ? { type: "platform", x: on.x + (x < on.x ? -1 : 1) * (hw + WIDE / 2 - 1), y: Math.max(on.y - hh + THICK / 2, Math.min(on.y + hh - THICK / 2, y)), width: WIDE, height: THICK }
      : y > on.y
      ? { type: "rope", x: on.x + across, y: on.y + hh + ROPE / 2, width: 10, height: ROPE }
      : { type: "platform", x: on.x + across, y: on.y - hh - THICK / 2, width: WIDE, height: THICK };
    const s: Surface = { ...made, stuck: { to: surface, x: made.x - on.x, y: made.y - on.y, side: side ? Math.sign(on.x - made.x) : 0 } };
    this.surfaces.push(s);
    return s;
  }

  /**
   * A rope that was launched hooks on to the ledge it landed on. It hangs down past the end that is closer, as far as it
   * goes or until there is something underneath, and it goes along with the ledge. Null if there is no room for it on that side.
   */
  hook(x: number, surface: number): Surface | null {
    const on = this.surfaces[surface]!;
    if (on.type !== "platform" || on.taken) return null;
    const side = x < on.x ? -1 : 1;
    const top = on.y - (on.height ?? 20) / 2 - LINE.ABOVE;
    const at = on.x + side * ((on.width ?? 100) / 2 + LINE.OUT);
    let long = 0;
    while (long < LINE.LONG && !this.stage.walled({ x: at, y: top }, { x: at, y: top + long + 6 }, LINE.ROOM)
      && !this.surfaces.some((s, i) => i !== surface && s.type === "platform" && Math.abs(s.x - at) < (s.width ?? 100) / 2 + LINE.ROOM && Math.abs(top + long + 6 - s.y) < (s.height ?? 20) / 2 + 4)) long += 6;
    if (long < LINE.SHORT) return null;
    const made = { type: "rope" as const, x: at, y: top + long / 2, width: 10, height: long };
    const s: Surface = { ...made, stuck: { to: surface, x: made.x - on.x, y: made.y - on.y, side: -side, line: true } };
    this.surfaces.push(s);
    return s;
  }

  /** What was launched and isn't a pup sets where it landed: goo, or a rope. */
  set(kind: PupKind, x: number, y: number, surface: number): Surface | null {
    return has(kind, "line") ? this.hook(x, surface) : this.splat(x, y, surface);
  }

  /** Where a pup fits in as close to here as it can, next to whoever is there already. Null if there is no room. */
  spotFor(id: number | null, surface: number, at: Vec): Vec | null {
    return this.freeSpot(id, surface, at) ?? this.squash(id, surface, at)?.get(id) ?? null;
  }

  private freeSpot(id: number | null, surface: number, at: Vec): Vec | null {
    const s = this.surfaces[surface]!;
    const others: Vec[] = [...this.pups.filter((q) => q.id !== id && q.surface === surface && q.dangles === undefined), ...this.level.goals.filter((_, i) => this.beds[i] === surface && !this.pup(GOAL - i))];
    const spots = [at, ...others.flatMap((q) => [-SPACING, SPACING].map((d) => (hangs(s) ? { x: at.x, y: q.y + d } : { x: q.x + d, y: at.y })))].map((v) => (hangs(s) ? restingPoint(s, s.x, v.y) : restingPoint(s, v.x, s.y - (s.height ?? 20) / 2 - 1)));
    const free = spots.filter((v) => others.every((q) => dist(q, v) > SPACING - 4));
    return free.sort((a, b) => dist(a, at) - dist(b, at))[0] ?? null;
  }

  /** Where everyone on a ledge ends up if they move over for one more, or null if it is too short for that. */
  private squash(id: number | null, surface: number, at: Vec): Map<number | null, Vec> | null {
    const s = this.surfaces[surface]!;
    const half = (s.width ?? 0) / 2 - PUP.RADIUS;
    const others = this.pups.filter((q) => q.id !== id && q.surface === surface && q.dangles === undefined);
    const need = (SPACING - 4) * others.length;
    if (s.type !== "platform" || need > half * 2 || this.beds.includes(surface) || others.some((q) => q.stray || !this.canDrag(q.id))) return null;
    const row = [...others, { id, x: at.x }].sort((a, b) => a.x - b.x);
    const step = Math.min(SPACING, others.length ? (half * 2) / others.length : 0);
    const long = step * others.length;
    const middle = Math.max(s.x - half + long / 2, Math.min(s.x + half - long / 2, row.reduce((sum, { x }) => sum + x, 0) / row.length));
    return new Map(row.map((q, i) => [q.id, restingPoint(s, middle - long / 2 + i * step, s.y - (s.height ?? 20) / 2 - 1)]));
  }

  /** The spot for one more on a ledge, once the others have moved over if they had to. */
  private makeRoom(id: number | null, surface: number, at: Vec): Vec {
    const free = this.freeSpot(id, surface, at);
    const row = free ? null : this.squash(id, surface, at);
    if (row) for (const q of this.pups) if (q.id !== id && row.has(q.id)) Object.assign(q, row.get(q.id));
    return free ?? row?.get(id) ?? at;
  }

  /** A pup gets to another surface. See moves.ts for what is allowed. */
  go(id: number, { kind, surface, at, friend, path }: Move) {
    if (this.level.puzzle) {
      path.slice(1).forEach((to, i) => this.gather(path[i]!, to));
      this.trail.set(id, path.at(-1)!);
    }
    if (friend) Object.assign(this.pup(friend.id), friend.at);
    const hangs = kind === "hang";
    Object.assign(this.pup(id), hangs ? at : this.makeRoom(id, surface, at), { surface, placed: false, dangles: hangs ? friend!.id : undefined });
    const s = this.surfaces[surface]!;
    if (s.crumble && s.timer === undefined) s.timer = TIMING.CRUMBLE;
    this.held = false;
    this.settle();
  }

  /** Pups that were launched into a puzzle also pick up what they pass on foot or on a lift. */
  private sweep() {
    if (!this.level.puzzle || !this.specks.length) return;
    for (const { id, x, y, stray } of this.pups) {
      if (id < 0 || stray) continue;
      const was = this.trail.get(id);
      if (was && (was.x !== x || was.y !== y)) this.gather(was, { x, y });
      this.trail.set(id, { x, y });
    }
  }

  /** Pick up the stardust a pup passed on this tick. */
  gather(from: Vec, to: Vec): number[] {
    const reach = dustReach(this.level);
    const found = this.specks.flatMap((s, i) => (!this.dust.has(i) && toSegment(s, from, to) < reach ? [i] : []));
    for (const i of found) this.dust.add(i);
    return found;
  }

  /** Whether a flying pup caught the item on this tick. */
  catches(from: Vec, to: Vec): boolean {
    if (!this.parcel || toSegment(this.parcel, from, to) >= DUST_REACH) return false;
    this.parcel = null;
    return true;
  }

  land(x: number, y: number, surface: number, kind: PupKind = { color: 0 }): number {
    const id = this.nextId++;
    const s = this.surfaces[surface]!;
    const at = restingPoint(s, x, y);
    // Shuffle off a pup to rescue rather than sit on it.
    this.beds.forEach((bed, i) => {
      const goal = this.at(GOAL - i);
      if (bed !== surface || s.type === "asteroid" || dist(at, goal) >= SPACING) return;
      const side = (hangs(s) ? at.y < goal.y : at.x < goal.x) ? -1 : 1;
      const [one, other] = [side, -side].map((d) => (hangs(s) ? restingPoint(s, s.x, goal.y + d * SPACING) : restingPoint(s, goal.x + d * SPACING, y - 1))) as [Vec, Vec];
      Object.assign(at, dist(other, goal) > dist(one, goal) + 1 ? other : one);
    });
    // In puzzles it matters who is where, so nobody hides behind anybody else
    if (this.level.puzzle && (s.type === "platform" || hangs(s))) Object.assign(at, y < s.y || hangs(s) ? this.makeRoom(null, surface, at) : null);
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

  /** Move time on by one tick. Nothing changes once the level is won. */
  tick(relink = true): Changes {
    const changes: Changes = { fell: [], dizzy: [], walked: false, newBubble: false };
    if (this.status === "won") return changes;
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
    if (this.level.puzzle && this.level.magnets) this.stage.collars = this.pups.filter((p) => p.id > 0 && !p.stray && !p.kind.special).map((p) => ({ x: p.x, y: p.y, color: p.kind.color % 2, surface: p.dangles === undefined ? p.surface : -1 }));
    this.stage.tick();
    for (const p of this.pups) {
      const s = this.surfaceOf(p);
      p.x += s.x - before[p.surface]!.x;
      p.y += s.y - before[p.surface]!.y;
      if (s.gone || (p.dangles !== undefined && !this.pup(p.dangles))) changes.fell.push(p.id);
    }
    this.sweep();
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
      this.settle(this.stage.sliding);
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
    return !this.surfaceOf(p).sticky && !this.holding(id) && (!p.asleep || this.level.space === true) && !has(p.kind, "sticky");
  }

  /** Who hangs from this one, if anybody. It can't go anywhere until they are down or back up. */
  holding(id: number): PupNode | undefined {
    return this.pups.find((p) => p.dangles === id);
  }

  /** Slide a pup along its surface to the point nearest the pointer. */
  drag(id: number, to: Vec) {
    const p = this.pup(id);
    if (!this.canDrag(id) || p.dangles !== undefined) return;
    walkTowards(p, this.surfaceOf(p), to, [], this.crowd(p));
    p.placed = true;
    this.held = true;
    this.sweep();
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
    const reach = !kind ? (isGoal(id) && this.level.goals[GOAL - id]!.part && !this.level.puzzle ? PART_REACH : REACH) : has(kind, "baby") ? BABY_REACH : has(kind, "long") ? LONG_REACH : REACH;
    return this.hug ? reach * HUG_STRETCH : reach;
  }

  /** How far apart two can be and still link. The longer arms decide, except with a baby or a piece of the ship, which have to be close. */
  span(a: number, b: number): number {
    const [short, long] = [this.reachOf(a), this.reachOf(b)].sort((p, q) => p - q) as [number, number];
    return short < REACH ? short : long;
  }

  private canLink(a: Vec, b: Vec, reach: number): boolean {
    return dist(a, b) <= reach && !this.apart(a, b);
  }

  /** Whether something is in the way of an arm. It takes an opening to reach through a wall. */
  apart(a: Vec, b: Vec): boolean {
    return this.stage.blocked(a, b) || this.stage.walled(a, b, ARM);
  }

  private surfaceOf(p: PupNode): Surface {
    return this.surfaces[p.surface]!;
  }

  private walks(p: PupNode): boolean {
    return !p.placed && p.dangles === undefined && this.canDrag(p.id);
  }

  /** How far along its ledge or rope a pup can walk without getting past those who are only there to be rescued: from and to. */
  room(p: PupNode): [number, number] {
    const s = this.surfaceOf(p);
    const along = hangs(s) ? "y" : "x";
    const half = Math.max(0, (hangs(s) ? s.height ?? 100 : s.width ?? 100) / 2 - PUP.RADIUS);
    let [lo, hi] = [s[along] - half, s[along] + half];
    for (const c of this.level.goals.filter((_, i) => this.beds[i] === p.surface && !this.pup(GOAL - i))) {
      if (c[along] >= p[along]) hi = Math.min(hi, Math.max(p[along], c[along] - SPACING));
      else lo = Math.max(lo, Math.min(p[along], c[along] + SPACING));
    }
    return [lo, hi];
  }

  private crowd(p: PupNode): Vec[] {
    return [...this.pups.filter((q) => q !== p && q.surface === p.surface && q.dangles === undefined), ...this.level.goals.filter((_, i) => this.beds[i] === p.surface && !this.pup(GOAL - i))];
  }

  private near(p: PupNode): Hold[] {
    return this.neighbours(p.id).map((id) => ({ at: this.ends(p.id, id)[1], reach: this.span(p.id, id) }));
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
      if (s.door) s.open = this.pups.some((p) => p.id > 0 && !p.asleep && this.surfaceOf(p).button === s.door);
    }
    if (this.level.puzzle) this.press();
  }

  /** How many pups that were launched are on a surface. Heavy ones count as two. */
  weightOn(surface: number): number {
    return this.pups.filter((p) => p.surface === surface && p.id > 0 && !p.stray && p.dangles === undefined).reduce((sum, { kind }) => sum + (has(kind, "heavy") ? 2 : 1), 0);
  }

  /** Puzzles: work out which pads have the right pup on them, and what sticky pups hold still. */
  private press() {
    const { pressed } = this.stage;
    pressed.clear();
    this.surfaces.forEach((s, i) => {
      if (s.pad?.by === "weight") s.load = this.weightOn(i);
      const on = this.pups.filter((p) => p.surface === i && p.id > 0 && !p.stray && p.dangles === undefined);
      if (s.pad && (s.pad.by === "weight" ? s.load! >= (s.pad.need ?? 1) : on.some(({ kind }) => typeOf(kind, this.level).id === s.pad!.by))) pressed.add(s.pad.id);
      s.full = on.length > 0 && s.type === "platform" && !this.spotFor(null, i, { x: s.x, y: s.y - 1 });
      if (s.slides || s.rail) s.held = on.some(({ kind }) => has(kind, "sticky"));
    });
  }

  /**
   * Link and walk about until nothing changes. Pups stay where the player put them, unless a walk is all it takes to win.
   * While something is `passing` nobody looks for that, or being in reach for a moment would solve a puzzle by itself.
   */
  private settle(passing = false) {
    this.arrange();
    const places = this.joined || passing ? null : this.lastWalk();
    if (places) {
      for (const [id, at] of places) Object.assign(this.pup(id), at, { placed: false });
      this.relink();
    }
    this.sweep();
    if (this.joined) this.status = "won";
  }

  /** Where to walk to win, if that is all it takes. It only looks again once something has changed. */
  private lastWalk(): Map<number, Vec> | null {
    const now = JSON.stringify([this.hug, this.stage.t * Number(Boolean(this.level.beams || this.level.comets)), this.surfaces.map(({ x, y, gone, open }) => [x, y, gone, open]), this.pups.map(({ id, surface, x, y, dangles, asleep }) => [id, surface, x, y, dangles, asleep])]);
    if (now === this.looked) return null;
    this.looked = now;
    return finish(this);
  }

  /** Link, walk over and stretch until nothing changes. */
  private arrange() {
    this.relink();
    for (let i = 0; i < 12 && !this.joined; i++) {
      const before = this.links.length;
      for (let n = 0; n < 20 && this.walkOver(); n++) this.relink();
      if (this.joined) break;
      this.stretch();
      this.relink();
      if (this.links.length === before && i > 0) break;
    }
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
        const d = dist(...this.ends(a, b));
        if (d <= this.span(a, b) + roam(a) + roam(b)) pairs.push({ a, b, d });
      }
    });
    pairs.sort((p, q) => p.d - q.d);
    return pairs.some(({ a, b }) => this.approach(a, b));
  }

  /** Pups that are asleep or lost only link to one that isn't, so never to each other. */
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
        p, s: this.surfaceOf(p), to: this.ends(id, other)[1], near: this.near(p), crowd: this.crowd(p), x: p.x, y: p.y,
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

  /** Who is still up there once the level is won, the ones with the longest way home first, and whose arms each of them climbs along to get to the way down. Those who aren't linked to it have none. */
  homeward(): Array<{ id: number; along: number[]; linked: boolean }> {
    const from = new Map<number, number>([[ORIGIN, ORIGIN]]);
    for (const [id] of from) for (const n of this.neighbours(id)) if (!from.has(n)) from.set(n, id);
    return this.ids().filter((id) => id !== ORIGIN).map((id) => {
      const along: number[] = [];
      for (let n = from.get(id); n !== undefined && n !== ORIGIN; n = from.get(n)) along.push(n);
      return { id, along, linked: from.has(id) };
    }).sort((a, b) => Number(b.linked) - Number(a.linked) || b.along.length - a.along.length);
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
          const [a, b] = this.ends(id, n);
          const via = cost.get(id)! + Math.max(0, dist(a, b) - this.span(id, n))
            + (this.apart(a, b) ? REACH * 1.5 : 0) + (isGoal(n) && id < 0 ? REACH / 2 : 0);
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
    return [ORIGIN, ...this.goalIds, ...this.pups.map((p) => p.id).filter((id) => !isGoal(id))];
  }

  /** Shortest links first, skipping any that would only close a loop. */
  private nearestLinks(): Link[] {
    const ids = this.ids();
    const pairs: Array<{ link: Link; length: number }> = [];
    ids.forEach((a, i) => {
      for (const b of ids.slice(i + 1)) {
        const [p, q] = this.ends(a, b);
        const length = dist(p, q);
        const reach = this.span(a, b);
        if (length <= reach && this.mayLink(a, b) && !this.apart(p, q)) pairs.push({ link: [a, b], length });
      }
    });
    pairs.sort((p, q) => p.length - q.length);
    // Nobody lets go of a friend who is hanging from them
    for (const { id, dangles } of this.pups) if (dangles !== undefined) pairs.unshift({ link: [dangles, id], length: 0 });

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
      const near = this.near(p);
      // Someone lost stays put until there is a pup to go to.
      return target && near.length && this.walks(p) ? [{ p, target, near, crowd: this.crowd(p) }] : [];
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

/** The place on a ladder that is closest to a point. */
export function onLadder(ladder: Vec[], p: Vec): Vec {
  return ladder.slice(1).map((b, i) => {
    const a = ladder[i]!;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / Math.max(1, dist(a, b) ** 2)));
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }).reduce((best, q) => (dist(q, p) < dist(best, p) ? q : best));
}

/** From somewhere on a ladder down to the ground: every bend that is left, and its foot. */
export function downLadder(ladder: Vec[], from: Vec): Vec[] {
  const near = ladder.slice(1).map((b, i) => dist(onLadder([ladder[i]!, b], from), from));
  return ladder.slice(near.indexOf(Math.min(...near)) + 1);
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
