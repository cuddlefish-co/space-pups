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
  ["long", "Long arms", "Links from further away."],
  ["heavy", "Heavy", "Wind and pulls can't move it."],
  ["sticky", "Sticky", "Clings to anything, even walls."],
  ["split", "Splitter", "Lands as two pups."],
  ["rocket", "Rocket", "Flies in a straight line at first."],
  ["baby", "Baby", "Flies far and bounces a lot, but has short arms."],
  ["mega", "Mega", "Links from twice as far."],
  ["glide", "Parasail", "Once it falls, hold left or right of the pup to steer."],
] as const).map(([id, name, about]) => [id, { id, name, about }])) as Record<PupType["id"], PupType>;

/** A crew of some size sorted into its jobs. The first two are regular pups and those with magnet collars, two of each colour. */
export function crewRoles(all: number): Array<{ name: string; kinds: PupKind[]; collared: boolean }> {
  const special = (["long", "heavy", "sticky", "split", "rocket", "baby"] as const).map((id) => ({ name: TYPES[id].name, kinds: [0, 1].map(() => ({ color: 0, special: id })), collared: false }));
  const magnets = { name: "Magnet", kinds: [0, 0, 1, 1].map((color) => ({ color })), collared: true };
  const regular = Math.max(0, all - 4 - special.length * 2);
  return [{ name: TYPES.regular.name, kinds: Array.from({ length: regular }, () => ({ color: 0 })), collared: false }, magnets, ...special];
}

/** The job of a lost pup, as the crew list calls it. */
export const jobOf = ({ crew }: Pick<Goal, "crew">): string => (crew === "blue" || crew === "red" ? "Magnet" : TYPES[crew ?? "regular"].name);

/** What an item adds doesn't change which type a pup is. */
export const typeOf = ({ color, special }: PupKind, { magnets }: Pick<LevelData, "magnets">): PupType =>
  TYPES[special ?? (magnets ? (color ? "red" : "blue") : "regular")];

/** Every type among these pups, regular ones first, with one pup of each to draw. */
export function typesAmong(kinds: PupKind[], level: Pick<LevelData, "magnets">): Array<{ type: PupType; kind: PupKind }> {
  const found = new Map<string, { type: PupType; kind: PupKind }>();
  for (const kind of kinds) {
    const type = typeOf(kind, level);
    if (!found.has(type.id)) found.set(type.id, { type, kind: { color: kind.color, special: kind.special } });
  }
  return [...found.values()].sort((a, b) => Number(b.type.id === "regular") - Number(a.type.id === "regular"));
}
