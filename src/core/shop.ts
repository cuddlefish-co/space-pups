import type { LevelData, Special } from "./types.ts";

/** One-time items. The first four are worn by the next pup; the rest work at once. */
export type ItemId = "rocket" | "mega" | "goo" | "parasail" | "rewind" | "revive" | "freeze" | "bridge" | "hug";

export interface Item {
  id: ItemId;
  name: string;
  about: string;
  /** In stardust. */
  price: number;
  /** What it makes the next pup, for items that are worn. */
  boost?: Special;
}

export const ITEMS: Item[] = [
  { id: "rocket", name: "Strap-on rocket", about: "The next pup starts in a straight line", price: 6, boost: "rocket" },
  { id: "mega", name: "Mega pup", about: "The next pup links from twice as far", price: 8, boost: "mega" },
  { id: "goo", name: "Goo boots", about: "The next pup clings to what it touches", price: 5, boost: "sticky" },
  { id: "parasail", name: "Parasail", about: "Steer the next pup as it floats down", price: 6, boost: "glide" },
  { id: "rewind", name: "Rewind", about: "Take back the last launch", price: 5 },
  { id: "revive", name: "Pick-me-up", about: "Every dizzy pup feels better and gets a helmet", price: 8 },
  { id: "freeze", name: "Time freeze", about: "Moving things stop for ten seconds", price: 5 },
  { id: "bridge", name: "Star bridge", about: "Put a small platform where you like", price: 9 },
  { id: "hug", name: "Big hug", about: "All links stretch further on this level", price: 8 },
];
export const item = (id: ItemId): Item => ITEMS.find((i) => i.id === id)!;

/** Lasting upgrades, unlocked by the total number of stars won. */
export type PerkId = "lineup";
export const PERKS: Array<{ id: PerkId; name: string; about: string; stars: number }> = [
  { id: "lineup", name: "Spare helmet", about: "One more helmet on every level", stars: 45 },
];
export type OutfitId = "none" | "party" | "bow" | "vulpine" | "wool" | "db9000" | "crown" | "forge";
/** Each turns up in the shop once this many stars are won, and is then bought with stardust. */
export const OUTFITS: Array<{ id: OutfitId; name: string; stars: number; price: number }> = [
  { id: "none", name: "Nothing", stars: 0, price: 0 },
  { id: "party", name: "Party hat", stars: 3, price: 10 },
  { id: "bow", name: "Bow tie", stars: 16, price: 15 },
  { id: "vulpine", name: "Vulpine Headset", stars: 24, price: 20 },
  { id: "wool", name: "Wool hat", stars: 32, price: 20 },
  { id: "db9000", name: "DB-9000", stars: 50, price: 30 },
  { id: "crown", name: "Crown", stars: 60, price: 40 },
  { id: "forge", name: "F.O.R.G.E.", stars: 75, price: 50 },
];

/** Running out of helmets this often on one level earns a gift, one of these in turn. */
export const GIFT_AFTER = 3;
export const GIFTS: ItemId[] = ["bridge", "revive", "hug", "rewind"];

/** Stardust for the first time a puzzle is solved, on top of what was picked up in it. */
export const PUZZLE_DUST = 5;

/** What a level's hint costs in stardust: as much as solving a puzzle brings in. */
export const HINT_PRICE = 5;

/** A level as it is with the player's lasting upgrades. They would spoil a puzzle. */
export function equip(level: LevelData, perks: { lineup: boolean }): LevelData {
  if (level.puzzle) return level;
  return { ...level, helmets: level.helmets + (perks.lineup ? 1 : 0) };
}
