import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import type { Item } from "../core/shop.ts";
import { drawHelmet } from "./helmet.ts";
import { goop } from "./goo.ts";
import { ICONS, padlock } from "./icons.ts";
import type { ZoneNews } from "./library.ts";
import { drawCard, plainColor, withLook } from "./looks.ts";
import { PUP_SIZE } from "./PupView.ts";
import { portrait } from "./Roster.ts";
import { type Unlock, hasOutfit } from "./storage.ts";
import { COLORS, RES, button, label } from "./theme.ts";

const WIDTH = 460;

/** Shows an item the player has just come by, over a level that waits. It stays until it is closed, or tapped to see the item in the kit. */
export function showFound(scene: Phaser.Scene, { id, name, about }: Item, title: string, onClose: (toKit: boolean) => void) {
  showCard(scene, { title, name, about, more: "Tap to see it in your kit", picture: popped(scene, ICONS[id]) }, onClose);
}

/** Shows what the player's stars have just unlocked: an outfit on a pup that wears it, or a picture of an upgrade. It stays until it is closed, or tapped to see it in the shop. */
export function showUnlocked(scene: Phaser.Scene, it: Unlock, onClose: (toShop: boolean) => void) {
  const more = "Tap to see it in the shop";
  if ("perk" in it) {
    showCard(scene, { title: "Unlocked!", name: it.perk.name, about: it.perk.about, more, picture: popped(scene, (g) => drawHelmet(g, 0, 0, 20, true)) }, onClose);
    return;
  }
  const { id, name, price } = it.outfit;
  showCard(scene, {
    title: "Unlocked!", name, more, about: hasOutfit(id) ? "Your pups already have it" : `Yours for ${price} stardust`,
    room: 120,
    picture: (x, y) => {
      const pup = portrait(scene, { color: 0 }, x, y + 30, PUP_SIZE * 5.6, 63, false, id);
      const hello = scene.time.delayedCall(350, () => {
        pup.feel("wave");
        pup.chirp({ volume: 0.5 });
      });
      return () => {
        hello.remove();
        pup.destroy();
      };
    },
  }, onClose);
}

/** Announces a zone. One that only just shows gives away no more than its name and its colour, as on the map, and one that opens shows its picture. A tap goes to the map, or to the zone. */
export function showZone(scene: Phaser.Scene, { world, number, more }: ZoneNews, onClose: (go: boolean) => void) {
  const [wide, tall] = [256, 142];
  showCard(scene, {
    title: more === null ? "Zone unlocked!" : "Zone spotted!",
    name: world.name,
    about: more === null ? `Zone ${number} is open` : `Win ${more} more ${more === 1 ? "star" : "stars"} to open it`,
    more: more === null ? "Tap to go there" : "Tap to see it on the map",
    room: 44,
    picture: (x, y) => withLook(world.look, () => {
      const [left, top] = [x - wide / 2, y - tall / 2];
      const made: Phaser.GameObjects.GameObject[] = [];
      if (more === null) {
        // The left part of the picture is the part with something in it
        const [w, h, up] = [530, 166, 10];
        made.push(drawCard(scene, left + w / 2, top + h / 2 - up, w, h).setCrop(0, up * RES, wide * RES, tall * RES).setDepth(63));
      } else {
        made.push(scene.add.graphics().setDepth(63).fillStyle(plainColor()).fillRoundedRect(left, top, wide, tall, 8));
        const lock = scene.add.graphics({ x, y }).setDepth(64);
        padlock(lock);
        made.push(lock);
      }
      made.push(scene.add.graphics().setDepth(64).lineStyle(4, more === null ? COLORS.SLIME : 0xc4c4e4).strokeRoundedRect(left, top, wide, tall, 8));
      return () => made.forEach((one) => one.destroy());
    }),
  }, onClose);
}

/** A drawing about 40 across that pops up. */
const popped = (scene: Phaser.Scene, draw: (g: Phaser.GameObjects.Graphics) => void) => (x: number, y: number) => {
  const icon = scene.add.graphics({ x, y }).setDepth(63);
  draw(icon);
  scene.tweens.add({ targets: icon, scale: { from: 0.6, to: 2.5 }, duration: 380, ease: "Back.out" });
  return () => icon.destroy();
};

interface Card {
  title: string;
  name: string;
  about: string;
  /** What a tap on the card does. */
  more: string;
  /** Draws it over the card, around x, y. Returns how to take it away again. */
  picture: (x: number, y: number) => () => void;
  /** How much taller than usual the picture is. */
  room?: number;
}

function showCard(scene: Phaser.Scene, { title, name, about, more, picture, room = 0 }: Card, onClose: (tapped: boolean) => void) {
  const [cx, cy] = [WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - 60];
  const height = 400 + room;
  // The words under the picture move down by half the extra room, and the title up
  const low = room / 2;
  // A finger that was already down, steering a pup, doesn't count when it lifts
  let ready = false;
  const press = () => (ready = true);
  scene.input.on("pointerdown", press);
  const close = (tapped: boolean) => {
    if (!ready) return;
    scene.input.off("pointerdown", press);
    box.destroy();
    remove();
    onClose(tapped);
  };
  const cover = scene.add.zone(0, 0, WORLD.WIDTH * 2, WORLD.HEIGHT * 2).setInteractive();
  const card = scene.add.zone(0, 0, WIDTH, height).setInteractive({ useHandCursor: true });
  card.on("pointerup", () => close(true));
  const g = scene.add.graphics();
  g.fillStyle(0x05051a, 0.6).fillRect(-WORLD.WIDTH, -WORLD.HEIGHT, WORLD.WIDTH * 2, WORLD.HEIGHT * 2);
  goop(g, { x: 12 - WIDTH / 2, y: height / 2 - 3, length: WIDTH - 24, color: COLORS.SLIME, longest: 36, seed: 17, gap: 34 });
  g.fillStyle(0x17174a, 0.98).fillRoundedRect(-WIDTH / 2, -height / 2, WIDTH, height, 20);
  g.lineStyle(4, COLORS.SLIME).strokeRoundedRect(-WIDTH / 2, -height / 2, WIDTH, height, 20);
  g.fillStyle(0xffb27a, 0.1).fillCircle(0, -66, 66 + low).fillStyle(0xffb27a, 0.12).fillCircle(0, -66, 50 + low);
  const box = scene.add.container(cx, cy, [
    cover, g, card,
    label(scene, 0, -160 - low, title, 40, "#a6ee6c"),
    label(scene, 0, 30 + low, name, 32, "#ffb27a"),
    label(scene, 0, 66 + low, about, 19, "#e6ecff", false).setWordWrapWidth(WIDTH - 50),
    label(scene, 0, 102 + low, more, 17, "#c6cffa", false),
    button(scene, 0, 150 + low, 160, 50, "Close", () => close(false), true),
  ]).setDepth(62);
  const remove = picture(cx, cy - 66);
}
