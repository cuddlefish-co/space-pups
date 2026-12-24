import type { ItemId } from "./shop.ts";
import type { PartId } from "./parts.ts";

export interface Vec {
  x: number;
  y: number;
}

/** What a level is about reaching: a sleeping pup, or a piece of the ship if `part` is set. */
export interface Goal extends Vec {
  part?: PartId;
  /** What sort of pup it is, if it isn't a regular one: a special, or the colour of its magnet collar. Once found, the next level should have some. */
  crew?: Special | "blue" | "red";
}

/**
 * home:     the net under the sling; a pup that drops in here rejoins the line
 * platform: pups land on top, and pass through from below
 * asteroid: pups hold on anywhere
 * wall:     pups bounce off
 * vine, rope: hang down. Pups grab on anywhere along the `height` and climb up and down
 */
export interface SurfaceDef {
  type: "home" | "platform" | "asteroid" | "wall" | "vine" | "rope";
  x: number;
  y: number;
  width?: number;
  height?: number;
  radius?: number;
  /** Pups are stuck where they land: they can't walk or be dragged. */
  sticky?: boolean;
  /** Pups slide after landing, and can slide off the end. */
  ice?: boolean;
  /** Asteroids only: gravity that bends the flight of passing pups. */
  pull?: number;
  /** Drifts up to this far each way, or circles if `orbit` is set. */
  move?: { x: number; y: number; period: number; phase?: number; orbit?: boolean };
  /** Gives way a while after a pup lands, then grows back. */
  crumble?: boolean;
  /** A trampoline: pups bounce and never land. */
  bouncy?: boolean;
  /** A pup sitting here holds open every door with the same number. */
  button?: number;
  /** Walls only: gone while a pup sits on the matching button. */
  door?: number;
  /** Puzzles only: a plate that works while the right sort of pup sits on it. */
  pad?: { id: number; by: Special | "blue" | "red" };
  /** Puzzles only: slides this far while the pad with this number works. Several add up. A sticky pup on it holds it where it is. */
  slides?: Array<{ pad: number; x: number; y: number }>;
}

/** A surface as it is right now. */
export interface Surface extends SurfaceDef {
  /** Crumbling: ticks until it gives way, or until it grows back. */
  timer?: number;
  gone?: boolean;
  open?: boolean;
  /** How far along each of its slides it is, from 0 to 1. */
  slid?: number[];
  /** A sticky pup is holding on to it, so it can't slide. */
  held?: boolean;
  /** Put there by the player with a star bridge. */
  bridge?: boolean;
}

/** Bends flight like a heavy asteroid. Pups that touch it are whirled round and sent home. */
export interface BlackHole extends Vec {
  radius: number;
  pull: number;
}

/** Pups that go in one end come out of the other, at the same speed. */
export type Wormhole = [Vec, Vec];

/** Links can't cross it while it shines. It only tickles: pups let go and are fine. */
export interface Beam {
  from: Vec;
  to: Vec;
  /** Ticks on, then off. Always on if missing. */
  blink?: [on: number, off: number];
}

/** Flies past now and then. Pups let go of any link it brushes, then link up again. */
export interface Comet {
  from: Vec;
  to: Vec;
  /** Ticks between passes, and how many of them it is in view. */
  period: number;
  travel: number;
  phase?: number;
}

/** Pulls pups of its own colour and pushes the others away. */
export interface Magnet extends Vec {
  color: number;
  pull: number;
}

/**
 * long:   links from further away
 * heavy:  wind, magnets and gravity wells don't move it
 * sticky: clings to anything it touches, even walls, and stays there
 * split:  becomes two pups when it lands
 * rocket: flies in a straight line at first
 * baby:   flies much farther and hardly slows down when it bounces, but has short arms
 * mega:   links from twice as far (item only)
 * glide:  floats down and can be steered (item only)
 */
export type Special = "long" | "heavy" | "sticky" | "split" | "rocket" | "baby" | "mega" | "glide";

export interface PupKind {
  /** Index into the tentacle colours. */
  color: number;
  special?: Special;
  /** Given by an item, on top of what it already is. */
  boost?: Special;
}

export interface LevelData {
  name: string;
  /** Where its springy sides are, if they are closer together than the screen is wide. It is shown larger to match. */
  sides?: [number, number];
  /** An item hidden here until the player first catches it. */
  find?: ItemId;
  hint?: string;
  gravity: Vec;
  launcher: Vec;
  /** Nobody launches without a helmet, so this is how many pups can go. */
  helmets: number;
  /** Helmets can be nudged left and right in the air. A lasting upgrade. */
  steerable?: boolean;
  /** The fewest helmets that win it with all the stardust and the item. Worked out by tools/perfect.ts, and needed for three stars. */
  par: number;
  origin: Vec;
  /** A puzzle: shots find a grip nearby, launches can be taken back, and there is no stardust. See src/puzzle/. */
  puzzle?: boolean;
  /** Out in space everyone wears a helmet, and pups to find are lost and awake: they walk over to link. Elsewhere they sleep where they are. */
  space?: boolean;
  /** Pups to rescue, or ship parts to collect. All of them must be linked to the lineup at the same time. */
  goals: Goal[];
  surfaces: SurfaceDef[];
  holes?: BlackHole[];
  wormholes?: Wormhole[];
  beams?: Beam[];
  comets?: Comet[];
  magnets?: Magnet[];
  /** Extra sideways wind that comes and goes: ticks of calm, then ticks of wind. */
  gust?: { x: number; calm: number; blow: number };
  /** Pup colours, repeated along the lineup: collars on levels with magnets, otherwise a shade of green. */
  colors?: number[];
  /** Special pups, repeated along the lineup. */
  specials?: Array<Special | null>;
  /** Pups already in the level, asleep (or lost, in space) until a pup links to them. */
  sleepers?: Array<Vec & { surface: number }>;
  /** Background sound: a track name from `src/view/music.ts`. Deep space if missing. */
  music?: string;
  /** Ticks before the sleeping pup has to blow a new bubble, which costs a star. */
  bubble?: number;
}
