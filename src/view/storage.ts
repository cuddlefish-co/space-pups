import { LEVELS } from "../core/levels.ts";
import { GIFTS, GIFT_AFTER, ITEMS, OUTFITS, PERKS, type ItemId, type OutfitId, type PerkId, item } from "../core/shop.ts";

export const PREFIX = "space-pups:";

/** Somewhere else that progress is written to as well. */
let copy: ((key: string, value: string) => void) | null = null;
export const alsoSave = (to: typeof copy) => { copy = to; };

/** Used for the rest of the visit when the browser blocks storage. */
const memory = new Map<string, unknown>();

/** Saved progress. Falls back to defaults if there is none. */
export function load<T>(key: string, fallback: T): T {
  if (memory.has(key)) return memory.get(key) as T;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  copy?.(PREFIX + key, JSON.stringify(value));
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
}

/** What some levels were called before they moved to another world, so stars won back then still count. */
const ONCE: Record<string, string> = {
  "Mushroom Hop": "Boing", "Drifting Logs": "Drifters", Headwind: "Solar Wind", "Shifting Sands": "Eggshells", "Dust Devils": "Solar Flares", "Sea Legs": "Moonwalk",
};

/** Best stars by level name, so reordering levels keeps progress. */
export function bestStars(level: string): number {
  const all = load<Record<string, number>>("stars", {});
  return all[level] ?? all[ONCE[level] ?? ""] ?? 0;
}

export function recordStars(level: string, stars: number) {
  const all = { ...load<Record<string, number>>("stars", {}) };
  all[level] = Math.max(bestStars(level), stars);
  save("stars", all);
}

export function totalStars(): number {
  return LEVELS.reduce((sum, l) => sum + bestStars(l.name), 0);
}

export const dust = () => load("dust", 0);
export const addDust = (n: number) => save("dust", dust() + n);

/** Everyone starts with one of each item, to try them out. */
const bag = (): Partial<Record<ItemId, number>> => ({
  ...Object.fromEntries(ITEMS.map(({ id }) => [id, 1])),
  ...load<Partial<Record<ItemId, number>>>("bag", {}),
});
export const owned = (id: ItemId) => bag()[id] ?? 0;
export function give(id: ItemId, n = 1) {
  save("bag", { ...bag(), [id]: Math.max(0, owned(id) + n) });
}

/** Swap stardust for an item. False if there isn't enough. */
export function buy(id: ItemId): boolean {
  const { price } = item(id);
  if (dust() < price) return false;
  addDust(-price);
  give(id);
  return true;
}

export const unlocked = (id: PerkId) => totalStars() >= PERKS.find((p) => p.id === id)!.stars;
/** Unlocked upgrades work until the player switches them off. */
export const perkOn = (id: PerkId) => unlocked(id) && load<Partial<Record<PerkId, boolean>>>("perks", {})[id] !== false;
export function setPerk(id: PerkId, on: boolean) {
  save("perks", { ...load<Partial<Record<PerkId, boolean>>>("perks", {}), [id]: on });
}

export const outfit = () => load<OutfitId>("outfit", "none");
export const setOutfit = (id: OutfitId) => save("outfit", id);

/** Names of what became available between two star totals. */
export function newlyUnlocked(before: number, after: number): string[] {
  return [...PERKS, ...OUTFITS].filter(({ stars }) => stars > before && stars <= after).map(({ name }) => name);
}

/** Count running out of helmets on a level, or start again at none. */
export function countTry(level: string, reset = false) {
  const all = load<Record<string, number>>("tries", {});
  save("tries", { ...all, [level]: reset ? 0 : (all[level] ?? 0) + 1 });
}

/** A present for someone who keeps trying, once every few tries. */
export function claimGift(level: string): ItemId | null {
  if ((load<Record<string, number>>("tries", {})[level] ?? 0) < GIFT_AFTER) return null;
  countTry(level, true);
  const n = load("gifts", 0);
  save("gifts", n + 1);
  const id = GIFTS[n % GIFTS.length]!;
  give(id);
  return id;
}
