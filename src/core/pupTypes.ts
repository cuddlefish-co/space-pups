import type { Goal, LevelData, PupKind, Special } from "./types.ts";

/** A sort of pup the player can tell apart: one of the specials, a collar colour on levels with magnets, or a regular pup. */
export interface PupType {
  id: Special | "regular" | "blue" | "red";
  name: string;
  about: string;
}

export const TYPES: Record<PupType["id"], PupType> = Object.fromEntries(([
  ["regular", "Regular", "Nothing special about it, and just as good at linking."],
  ["blue", "Blue magnet", "Pulled in by blue magnets, pushed by red."],
  ["red", "Red magnet", "Pulled in by red magnets, pushed by blue."],
  ["long", "Lanky", "Links from further away."],
  ["heavy", "Heavy", "Works scales, but is too heavy to lift."],
  ["sticky", "Sticky", "Clings to anything, even walls."],
  ["split", "Splitter", "Lands as two pups."],
  ["noodle", "Noodle", "Drops down and climbs up twice as far."],
  ["rocket", "Rocket", "Flies in a straight line at first."],
  ["baby", "Baby", "Flies far and bounces a lot, but has short arms."],
  ["mega", "Mega", "Links from twice as far."],
  ["glide", "Parasail", "Once it falls, hold left or right of the pup to steer."],
  ["goo", "Goo", "A ledge on a wall, a rope under a ceiling."],
  ["line", "Rope", "Hooks on to a ledge. Pups climb up and down it."],
] as const).map(([id, name, about]) => [id, { id, name, about }])) as Record<PupType["id"], PupType>;

/** A crew of some size sorted into its jobs: two magnets, a few for each of the other jobs, and the rest regular pups, who come first. */
export function crewRoles(all: number): Array<{ name: string; kinds: PupKind[]; collared: boolean }> {
  const each = Math.max(2, Math.round(all / 10));
  const special = (["heavy", "baby", "long", "noodle"] as const).map((id) => ({ name: TYPES[id].name, kinds: Array.from({ length: each }, () => ({ color: 0, special: id })), collared: false }));
  const magnets = { name: "Magnet", kinds: [0, 1].map((color) => ({ color })), collared: true };
  const regular = Math.max(0, all - 2 - special.length * each);
  return [{ name: TYPES.regular.name, kinds: Array.from({ length: regular }, () => ({ color: 0 })), collared: false }, magnets, ...special];
}

/** The job of a lost pup, as the crew list calls it. */
export const jobOf = ({ crew }: Pick<Goal, "crew">): string => (crew === "blue" || crew === "red" ? "Magnet" : TYPES[crew ?? "regular"].name);

/** What an item adds doesn't change which type a pup is. */
export const typeOf = ({ color, special }: PupKind, { magnets, puzzle, surfaces }: Pick<LevelData, "magnets"> & Partial<Pick<LevelData, "puzzle" | "surfaces">>): PupType => {
  if (special || !magnets) return TYPES[special ?? "regular"];
  const id = color ? "red" : "blue";
  if (!puzzle) return TYPES[id];
  // In puzzles a collar works buttons or moves pieces on rails
  const name = color ? "Red" : "Blue";
  return surfaces?.some((s) => s.rail)
    ? { id, name: TYPES[id].name, about: `Pulls ${id} pieces, pushes ${color ? "blue" : "red"} ones.` }
    : { id, name, about: `Works ${id} buttons.` };
};

/** Whether a pup wears a coloured collar. In puzzles only those with nothing else to do can move magnets and press coloured buttons. */
export const hasCollar = ({ special }: PupKind, { magnets, puzzle }: Pick<LevelData, "magnets" | "puzzle">): boolean => magnets !== undefined && !(puzzle && special);

/** Every type among these pups, regular ones first, with one pup of each to draw. */
export function typesAmong(kinds: PupKind[], level: Parameters<typeof typeOf>[1]): Array<{ type: PupType; kind: PupKind }> {
  const found = new Map<string, { type: PupType; kind: PupKind }>();
  for (const kind of kinds) {
    const type = typeOf(kind, level);
    if (!found.has(type.id)) found.set(type.id, { type, kind: { color: kind.color, special: kind.special } });
  }
  return [...found.values()].sort((a, b) => Number(b.type.id === "regular") - Number(a.type.id === "regular"));
}
