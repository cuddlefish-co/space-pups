import Phaser from "phaser";
import { ITEMS, OUTFITS, PERKS } from "../core/shop.ts";
import { WORLD } from "../core/rules.ts";
import { itemCard, dustLabel } from "../view/ItemCard.ts";
import { PupView } from "../view/PupView.ts";
import { drawSpeck } from "../view/icons.ts";
import { sound } from "../view/sound.ts";
import { buy, buyOutfit, discovered, dust, hasOutfit, outfit, owned, perkOn, setOutfit, setPerk, totalStars, unlocked } from "../view/storage.ts";
import { drawBackdrop, useLook } from "../view/looks.ts";
import { devMode } from "../view/testing.ts";
import { COLORS, button, gooTitle, label, setupCamera, starShape } from "../view/theme.ts";

const TABS = ["Items", "Upgrades", "Outfits"] as const;
type Tab = (typeof TABS)[number];

/** Stardust buys one-time items and outfits. Stars unlock upgrades. Nothing is shown that the player hasn't unlocked, except in dev mode, which shows it all. */
export class ShopScene extends Phaser.Scene {
  private tab: Tab = "Items";

  constructor() {
    super("ShopScene");
  }

  init(data: { tab?: Tab }) {
    this.tab = data.tab ?? "Items";
  }

  create() {
    setupCamera(this);
    useLook();
    drawBackdrop(this, { plain: true });
    const cx = WORLD.WIDTH / 2;

    button(this, 58, 40, 92, 46, "Back", () => this.scene.start("MenuScene"));
    const purse = dustLabel(this, WORLD.WIDTH - 180, 41, `${dust()}`, 26);
    this.star(WORLD.WIDTH - 86, 40, 12);
    label(this, WORLD.WIDTH - 66, 41, `${totalStars()}`, 26, "#ffd700").setOrigin(0, 0.5);
    gooTitle(this, cx, 125, "Pup Shop", 74);
    TABS.forEach((t, i) => button(this, cx + (i - 1) * 184, 225, 172, 52, t, () => this.show(t), t === this.tab));

    if (this.tab === "Items") this.items(purse);
    else if (this.tab === "Upgrades") this.upgrades();
    else this.outfits(purse);
  }

  private show(tab: Tab = this.tab) {
    this.scene.restart({ tab });
  }

  private about(text: string) {
    label(this, WORLD.WIDTH / 2, 290, text, 20, "#d6dcff").setWordWrapWidth(530);
  }

  private items(purse: Phaser.GameObjects.Container) {
    this.about("Buy with stardust. Pups pick it up as they fly, and you keep it when you win.");
    const known = ITEMS.filter(({ id }) => discovered(id) || devMode());
    if (!known.length) label(this, WORLD.WIDTH / 2, 420, "Nothing for sale yet.\nItems you catch in the levels turn up here.", 21, "#c6cffa", false);
    known.forEach((it, i) => {
      const y = 366 + i * 72;
      itemCard(this, WORLD.WIDTH / 2, y, it, { tag: `${it.price}`, price: true, dim: dust() < it.price }, () => {
        if (buy(it.id)) {
          sound.buy();
          this.show();
          return;
        }
        this.tooDear(purse);
      });
      label(this, WORLD.WIDTH / 2 + 190, y - 14, `You have ${owned(it.id)}`, 15, "#a6ee6c").setOrigin(1, 0.5);
    });
  }

  private upgrades() {
    this.about("These last for good. Win stars to unlock them.");
    const shown = PERKS.filter(({ id }) => unlocked(id) || devMode());
    if (!shown.length) label(this, WORLD.WIDTH / 2, 420, "No upgrades yet.\nThey turn up here as you win stars.", 21, "#c6cffa", false);
    shown.forEach((p, i) => {
      const [x, y] = [WORLD.WIDTH / 2, 372 + i * 100];
      const open = unlocked(p.id);
      const on = perkOn(p.id);
      const g = this.add.graphics();
      g.fillStyle(0x23235c, open ? 0.85 : 0.4).fillRoundedRect(x - 274, y - 42, 548, 84, 14);
      g.lineStyle(2, 0x6666aa, 0.55).strokeRoundedRect(x - 274, y - 42, 548, 84, 14);
      label(this, x - 252, y - 16, p.name, 25, open ? "#ffffff" : "#a3a3d0").setOrigin(0, 0.5);
      label(this, x - 252, y + 18, p.about, 17, "#c6cffa").setOrigin(0, 0.5);
      if (open) button(this, x + 214, y, 84, 48, on ? "On" : "Off", () => (setPerk(p.id, !on), this.show()), on);
      else this.needs(x + 196, y, p.stars);
    });
  }

  private outfits(purse: Phaser.GameObjects.Container) {
    this.about("Just for looks. All your pups wear the one you pick, and more turn up as you win stars.");
    const shown = OUTFITS.filter((o) => totalStars() >= o.stars || hasOutfit(o.id) || devMode());
    shown.forEach((o, i) => {
      // Three to a row, with a short last row in the middle
      const row = Math.floor(i / 3);
      const across = Math.min(3, shown.length - row * 3);
      const x = WORLD.WIDTH / 2 + ((i % 3) - (across - 1) / 2) * 194;
      const y = 440 + row * 210;
      const pup = new PupView(this, { color: i }, 1.3, false, o.id);
      pup.stand({ type: "platform", x, y: y + 60, width: 150, height: 20 });
      pup.moveTo(x, y + 5);
      label(this, x, y + 66, o.name, 21);
      if (hasOutfit(o.id)) {
        const worn = outfit() === o.id;
        button(this, x, y + 104, 130, 42, worn ? "Wearing" : "Wear", () => (setOutfit(o.id), sound.grab(), this.show()), worn);
        return;
      }
      const price = button(this, x, y + 104, 130, 42, `Buy ${o.price}`, () => {
        if (buyOutfit(o.id)) {
          sound.buy();
          this.show();
          return;
        }
        this.tooDear(purse);
      });
      const speck = this.add.graphics();
      const words = price.getData("caption") as Phaser.GameObjects.Text;
      words.setX(-9);
      drawSpeck(speck, words.width / 2 + 5, 0, 8);
      price.addAt(speck, 1);
      if (dust() < o.price) price.setAlpha(0.6);
    });
  }

  /** Points at how much stardust there is. */
  private tooDear(purse: Phaser.GameObjects.Container) {
    sound.squelch();
    this.tweens.add({ targets: purse, scale: 1.25, yoyo: true, duration: 120 });
  }

  private star(x: number, y: number, r: number) {
    const g = this.add.graphics().fillStyle(COLORS.STAR);
    starShape(g, x, y, r);
  }

  private needs(x: number, y: number, stars: number) {
    this.star(x, y, 12);
    label(this, x + 18, y + 1, `${stars}`, 23, "#ffd700").setOrigin(0, 0.5);
  }
}
