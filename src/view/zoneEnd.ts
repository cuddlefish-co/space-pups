import Phaser from "phaser";
import { Round } from "../core/Round.ts";
import { inSpace, readLevel } from "../core/levelFile.ts";
import { type PupType, hasCollar, typesAmong } from "../core/pupTypes.ts";
import { type ItemId, item } from "../core/shop.ts";
import { WORLD } from "../core/rules.ts";
import type { PupKind } from "../core/types.ts";
import { ICONS, drawSpeck } from "./icons.ts";
import { type WorldEntries, lockedBy, typesBefore, worlds } from "./library.ts";
import { portrait } from "./Roster.ts";
import { onScreen } from "./screen.ts";
import { sound } from "./sound.ts";
import { bestDust, bestStars, caught } from "./storage.ts";
import { COLORS, button, gooTitle, label, starShape } from "./theme.ts";

/** Everything the player got out of a zone. */
export interface ZoneSummary {
  stars: { got: number; all: number };
  dust: { got: number; all: number };
  /** Items found in its levels. */
  items: ItemId[];
  /** Types of pup that no zone before it has, and that the player has won a level with. */
  pups: Array<{ type: PupType; kind: PupKind; collared: boolean }>;
}

const roundsOf = ({ entries, look }: WorldEntries) => entries.map(({ file }) => new Round(readLevel(file, inSpace(look))));
const typesIn = ({ queue, level }: Round) => typesAmong(queue, level).map((one) => ({ ...one, collared: hasCollar(one.kind, level) }));

export function zoneSummary(id: string): ZoneSummary {
  const all = worlds();
  const at = all.findIndex((w) => w.id === id);
  const known = typesBefore(all, id);
  const rounds = roundsOf(all[at]!);
  const sum = (n: (round: Round) => number) => rounds.reduce((total, round) => total + n(round), 0);
  const pups: ZoneSummary["pups"] = [];
  for (const one of rounds.filter(({ level }) => bestStars(level.name) > 0).flatMap(typesIn)) {
    if (known.has(one.type.id)) continue;
    known.add(one.type.id);
    pups.push(one);
  }
  return {
    stars: { got: sum(({ level }) => bestStars(level.name)), all: rounds.length * 3 },
    dust: { got: sum(({ level, specks }) => bestDust(level.name, specks.length)), all: sum(({ specks }) => specks.length) },
    items: rounds.flatMap(({ level: { find } }) => (find && caught(find) ? [find] : [])),
    pups,
  };
}

const WIDE = 520;

/** The last screen of a zone's ending: what it brought, and the way to the next zone. */
export function zoneEnd(scene: Phaser.Scene, id: string) {
  const all = worlds();
  const at = all.findIndex((w) => w.id === id);
  const { stars, dust, items, pups } = zoneSummary(id);
  const cx = WORLD.WIDTH / 2;
  [all[at]!.name.toUpperCase(), "SUCCESSFUL"].forEach((words, i) => {
    const line = gooTitle(scene, cx, 165 + i * 84, words, 78).setDepth(35);
    line.setScale(Math.min(1, 560 / line.width));
    scene.tweens.add({ targets: line, scale: { from: line.scale * 0.7, to: line.scale }, duration: 320, delay: i * 120, ease: "Back.out" });
  });

  const top = 312;
  const g = scene.add.graphics().setDepth(35);
  const say = (x: number, y: number, words: string, size: number, color: string, spooky = true) => label(scene, x, y, words, size, color, spooky).setDepth(36);
  /** A box for each, side by side, under a heading. */
  const row = (y: number, tall: number, heading: string, count: number, draw: (i: number, x: number, y: number) => void) => {
    say(cx, y, heading, 25, "#ffe27a");
    if (!count) say(cx, y + 24 + tall / 2, "None yet", 17, "#a99bc0", false);
    const gap = 10, cell = Math.min(150, (WIDE - 36 - gap * (count - 1)) / Math.max(1, count));
    for (let i = 0; i < count; i++) {
      const x = cx + (i - (count - 1) / 2) * (cell + gap);
      g.fillStyle(0x2b2160, 0.95).fillRoundedRect(x - cell / 2, y + 20, cell, tall, 12);
      draw(i, x, y + 20);
    }
  };
  const height = 474;
  g.fillStyle(0x17103a, 0.94).fillRoundedRect(cx - WIDE / 2, top, WIDE, height, 22);
  g.lineStyle(3.5, 0xecc07c).strokeRoundedRect(cx - WIDE / 2, top, WIDE, height, 22);
  // The two counts next to each other
  for (const [side, { got, all: most }, color] of [[-1, stars, "#ffd700"], [1, dust, "#ffe9a8"]] as const) {
    const x = cx + side * 122;
    g.fillStyle(0x2b2160, 0.95).fillRoundedRect(x - 116, top + 18, 232, 104, 12);
    const count = say(x + 22, top + 58, `${got}`, 44, color);
    const of = say(0, top + 63, `/${most}`, 26, "#e6ecff").setOrigin(0, 0.5);
    count.setX(x + 22 - of.width / 2);
    of.setX(count.x + count.width / 2);
    const icon = count.x - count.width / 2 - 26;
    if (side < 0) starShape(g.fillStyle(COLORS.STAR), icon, top + 57, 19);
    else drawSpeck(g, icon, top + 57, 17);
    say(x, top + 102, side < 0 ? "Stars" : "Stardust", 16, "#ffe6cc", false);
  }
  row(top + 150, 100, "New items", items.length, (i, x, y) => {
    ICONS[items[i]!](scene.add.graphics({ x, y: y + 40 }).setScale(1.35).setDepth(36));
    say(x, y + 83, item(items[i]!).name, 15, "#ffe6cc", false);
  });
  row(top + 304, 126, "New pups", pups.length, (i, x, y) => {
    const { type, kind, collared } = pups[i]!;
    scene.time.delayedCall(300 + i * 130, () => {
      sound.pop();
      onScreen(scene, () => portrait(scene, kind, x, y + 45, 1.15, 36, collared)).hello();
    });
    say(x, y + 109, type.name, 15, "#ffe6cc", false);
  });

  // The next zone with any levels, unless it is still shut
  const next = all.slice(at + 1).find(({ entries }) => entries.length);
  button(scene, cx, top + height + 64, 230, 62, "NEXT", () => scene.scene.start("MenuScene", next && !lockedBy(all, next.id) ? { zone: next.id } : { index: true }), true).setDepth(36);
}
