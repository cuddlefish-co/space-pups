import Phaser from "phaser";
import { WORLD } from "../core/rules.ts";
import { el, press } from "../builder/Panel.ts";
import css from "../builder/builder.css?inline";
import { LOOKS, drawBackdrop, look, useLook } from "../view/looks.ts";
import { sound } from "../view/sound.ts";
import { load, save } from "../view/storage.ts";
import { label, setupCamera } from "../view/theme.ts";
import { type Cell, type Exhibit, PAGES, type Page, forgetTrack, runPieces } from "./exhibits.ts";

/** The address of the page, so a reload comes back to it: http://localhost:5173/#gallery */
export const HASH = "#gallery";
/** The part of the screen the cells fill. The floor of the bottom row is the ground of the game. */
const GRID = { left: 14, right: WORLD.WIDTH - 14, top: 76, bottom: WORLD.GROUND_Y + 25 };
/** The room for a name under each exhibit. */
const NAME = 25;

/** For making the game: every asset, sound and animation there is, and how to use each one in a level. */
export class GalleryScene extends Phaser.Scene {
  private page!: Page;
  private lookId = "space";
  private updates: Array<(time: number) => void> = [];
  private chosen: Exhibit | null = null;
  private frame!: Phaser.GameObjects.Graphics;
  private root!: HTMLElement;

  constructor() {
    super("GalleryScene");
  }

  create() {
    const last = load("gallery", { page: PAGES[0]!.id, look: "space" });
    this.page = PAGES.find(({ id }) => id === last.page) ?? PAGES[0]!;
    this.lookId = last.look in LOOKS ? last.look : "space";
    this.updates = [];
    this.chosen = null;
    setupCamera(this);
    useLook(this.lookId);
    history.replaceState(null, "", HASH);

    const style = el("style", { textContent: css });
    this.root = el("aside", { id: "builder", ariaLabel: "Gallery" });
    document.head.append(style);
    document.body.append(this.root);
    document.body.classList.add("building");
    this.fit();
    this.events.once("shutdown", () => {
      this.root.remove();
      style.remove();
      document.body.classList.remove("building");
      this.fit();
    });

    if (this.page.whole) this.updates.push(this.page.whole(this));
    else {
      drawBackdrop(this, { plain: true });
      label(this, WORLD.WIDTH / 2, 40, this.page.name, 40);
      this.hang(this.page.exhibits());
    }
    this.show();
  }

  update(time: number) {
    for (const f of this.updates) f(time);
  }

  /** Put the exhibits up in rows. */
  private hang(all: Exhibit[]) {
    const { columns } = this.page;
    const width = (GRID.right - GRID.left) / columns;
    const height = (GRID.bottom - GRID.top) / Math.ceil(all.length / columns);
    this.frame = this.add.graphics().setDepth(20);
    const floors = this.add.graphics().setDepth(0.5);
    all.forEach((exhibit, i) => {
      const x = GRID.left + width * ((i % columns) + 0.5);
      const top = GRID.top + height * Math.floor(i / columns);
      const cell: Cell = { x, y: top + (height - NAME) / 2 + 4, floor: top + height - NAME, width, height };
      floors.fillStyle(0xffffff, 0.055).fillRoundedRect(x - width / 2 + 3, top + 3, width - 6, height - 6, 8);
      const name = label(this, x, top + height - 14, exhibit.name, 13).setDepth(21).setStroke("#0a0a1e", 4);
      name.setScale(Math.min(1, (width - 12) / name.width));
      const { play, every, update } = exhibit.show(this, cell) ?? {};
      if (update) this.updates.push(update);
      if (play && every) {
        this.time.addEvent({ delay: every, loop: true, callback: play });
        play();
      }
      this.add.zone(x, top + height / 2, width, height).setDepth(30).setInteractive({ useHandCursor: true }).on("pointerup", () => {
        this.chosen = exhibit;
        this.frame.clear().lineStyle(2.5, 0xa6ee6c).strokeRoundedRect(x - width / 2 + 3, top + 3, width - 6, height - 6, 8);
        play?.();
        this.show();
      });
    });
    const run = runPieces(this);
    if (run) this.updates.push(run);
  }

  private go(change: { page?: string; look?: string }) {
    save("gallery", { page: this.page.id, look: this.lookId, ...change });
    this.scene.restart();
  }

  /** The panel beside the exhibits. */
  private show() {
    const { chosen, page } = this;
    const looks = el("select", { id: "f-look" }, ...Object.entries(LOOKS).map(([id, { name }]) => el("option", { value: id, textContent: name, selected: id === this.lookId })));
    looks.onchange = () => this.go({ look: looks.value });
    const copy = press("Copy", () => void navigator.clipboard.writeText(chosen!.use).then(() => (copy.textContent = "Copied")));
    const whole = page.whole && { name: look().name, use: `look: "${this.lookId}"\nsling: "${look().sling}"\ntheme: "${look().theme}"\nmusic: "${look().music}"\nAll in src/view/looks.ts` };
    const about = chosen ?? whole;
    this.root.replaceChildren(
      el("header", {}, el("div", { className: "row" },
        press("Menu", () => this.leave("MenuScene")),
        press(sound.muted ? "Sound: off" : "Sound: on", () => {
          sound.toggle();
          this.show();
        }, { ariaPressed: String(!sound.muted) }))),
      el("section", {}, el("h2", { textContent: "Gallery" }),
        el("div", { className: "tools" }, ...PAGES.map(({ id, name }) => press(name, () => this.go({ page: id }), { ariaPressed: String(id === page.id) }))),
        el("p", { className: "note", textContent: page.about })),
      el("section", {}, el("h2", { textContent: "Look" }), el("label", { htmlFor: "f-look" }, "Colours and scenery of", looks)),
      el("section", {}, el("h2", { textContent: about?.name ?? "How to use it" }),
        about
          ? el("textarea", { readOnly: true, rows: about.use.split("\n").length + 3, value: about.use, ariaLabel: "How to use it" })
          : el("p", { className: "quiet", textContent: "Tap anything to see how to use it." }),
        chosen && el("div", { className: "row" }, copy)),
      el("section", {}, el("h2", { textContent: "Cutscenes" }),
        el("div", { className: "tools" }, press("The big ship", () => this.leave("ShipScene")), press("The crew returns", () => this.leave("ReturnScene")), press("The crash", () => this.leave("StoryScene")), press("The repairs", () => this.leave("RepairScene")), press("The long drop", () => this.leave("DiveScene")), press("Back on the surface", () => this.leave("SurfaceScene")), press("The quiet sinking", () => this.leave("JungleScene")))),
    );
  }

  private leave(to: string, data?: object) {
    forgetTrack();
    history.replaceState(null, "", location.pathname + location.search);
    useLook();
    this.scene.start(to, data);
  }

  private fit() {
    this.scale.getParentBounds();
    this.scale.refresh();
  }
}
