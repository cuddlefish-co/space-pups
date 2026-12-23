import Phaser from "phaser";
import { ITEMS, OUTFITS, PERKS } from "../core/shop.ts";
import { WORLD } from "../core/rules.ts";
import { itemCard, dustLabel } from "../view/ItemCard.ts";
import { PupView } from "../view/PupView.ts";
import { sound } from "../view/sound.ts";
import { buy, dust, outfit, owned, perkOn, setOutfit, setPerk, totalStars, unlocked } from "../view/storage.ts";
import { drawBackdrop, useLook } from "../view/looks.ts";
import { COLORS, button, gooTitle, label, setupCamera, starShape } from "../view/theme.ts";

const TABS = ["Items", "Upgrades", "Outfits"] as const;
type Tab = (typeof TABS)[number];

/** Stardust buys one-time items. Stars unlock everything that lasts. */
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

    button(this, 66, 40, 104, 46, "Levels", () => this.scene.start("MenuScene"));
    const purse = dustLabel(this, WORLD.WIDTH - 180, 41, `${dust()}`, 26);
    this.star(WORLD.WIDTH - 86, 40, 12);
    label(this, WORLD.WIDTH - 66, 41, `${totalStars()}`, 26, "#ffd700").setOrigin(0, 0.5);
    gooTitle(this, cx, 125, "Pup Shop", 74);
    TABS.forEach((t, i) => button(this, cx + (i - 1) * 184, 225, 172, 52, t, () => this.show(t), t === this.tab));

    if (this.tab === "Items") this.items(purse);
    else if (this.tab === "Upgrades") this.upgrades();
    else this.outfits();
  }

  private show(tab: Tab = this.tab) {
    this.scene.restart({ tab });
  }

  private about(text: string) {
    label(this, WORLD.WIDTH / 2, 290, text, 20, "#d6dcff").setWordWrapWidth(530);
  }

  private items(purse: Phaser.GameObjects.Container) {
    this.about("Buy with stardust. Pups pick it up as they fly, and you keep it when you win.");
    ITEMS.forEach((it, i) => {
      const y = 366 + i * 72;
      itemCard(this, WORLD.WIDTH / 2, y, it, { tag: `${it.price}`, price: true, dim: dust() < it.price }, () => {
        if (buy(it.id)) {
          sound.buy();
          this.show();
          return;
        }
        sound.squelch();
        this.tweens.add({ targets: purse, scale: 1.25, yoyo: true, duration: 120 });
      });
      label(this, WORLD.WIDTH / 2 + 190, y - 14, `You have ${owned(it.id)}`, 15, "#a6ee6c").setOrigin(1, 0.5);
    });
  }

  private upgrades() {
    this.about("These last for good. Win stars to unlock them.");
    PERKS.forEach((p, i) => {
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

  private outfits() {
    this.about("Just for looks. All your pups wear the one you pick.");
    OUTFITS.forEach((o, i) => {
      const x = WORLD.WIDTH / 2 + ((i % 2) - 0.5) * 270 + (i === OUTFITS.length - 1 ? 135 : 0);
      const y = 460 + Math.floor(i / 2) * 200;
      const open = totalStars() >= o.stars;
      const worn = outfit() === o.id;
      const pup = new PupView(this, { color: i }, 1.3, false, o.id);
      pup.stand({ type: "platform", x, y: y + 60, width: 150, height: 20 });
      pup.moveTo(x, y + 5);
      if (open) {
        button(this, x, y + 90, 176, 48, worn ? "Wearing" : o.name, () => (setOutfit(o.id), sound.grab(), this.show()), worn);
      } else {
        pup.setLinked(false);
        label(this, x, y + 72, o.name, 22, "#a3a3d0");
        this.needs(x - 14, y + 104, o.stars);
      }
    });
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
