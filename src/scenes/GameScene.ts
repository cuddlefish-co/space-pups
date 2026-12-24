import Phaser from "phaser";
import { PARTS, PART_IDS } from "../core/parts.ts";
import type { LevelData, Vec } from "../core/types.ts";
import { type LevelFile, inSpace, readLevel } from "../core/levelFile.ts";
import { ITEMS, type Item, type ItemId, type PerkId, equip, item } from "../core/shop.ts";
import { FLIGHT, LAUNCH, REACH, WORLD, hangs, has, sidesOf, under } from "../core/rules.ts";
import { ORIGIN, type Link, Round, dist, isGoal, restingPoint } from "../core/Round.ts";
import { explain } from "../core/explain.ts";
import { TYPES, jobOf, typeOf, typesAmong } from "../core/pupTypes.ts";
import { type Flight, type Shot, startFlight, stepFlight } from "../core/flight.ts";
import { type GoalView, showGoal } from "../view/GoalView.ts";
import { goop } from "../view/goo.ts";
import { drawHelmet } from "../view/helmet.ts";
import { Launcher } from "../view/Launcher.ts";
import { Lineup } from "../view/Lineup.ts";
import { PupView, goOutside } from "../view/PupView.ts";
import { LINK_GROW, drawLink } from "../view/link.ts";
import { Scenery } from "../view/scenery.ts";
import { sound } from "../view/sound.ts";
import { type TrackName, playMusic } from "../view/music.ts";
import { addDust, caught, claimGift, countTry, discovered, give, keepFind, load, meet, met, newlyUnlocked, owned, perkOn, recordStars, setPerk, totalStars, unlocked } from "../view/storage.ts";
import { Bag } from "../view/Bag.ts";
import { meetPups } from "../view/NewPups.ts";
import { Roster } from "../view/Roster.ts";
import { despair, recover } from "../view/reactions.ts";
import { drawBox } from "../view/boxes.ts";
import { showFound } from "../view/FoundItem.ts";
import { lookAt, onScreen, pointerIn, toScreen, viewOf } from "../view/screen.ts";
import { InfoCard } from "../view/InfoCard.ts";
import { dustLabel } from "../view/ItemCard.ts";
import { drawCog, drawSpeck } from "../view/icons.ts";
import { type WorldEntries, CREW_WORLD, entries, foundParts, keepParts, openWorlds, shipCrew, worlds } from "../view/library.ts";
import { drawBackdrop, look, useLook } from "../view/looks.ts";
import { COLORS, button, label, setupCamera, starShape } from "../view/theme.ts";

/** How close a pointer must be to pick a landed pup up. Fingers get more. */
const GRAB = { mouse: 24, touch: 36 };
/** The longest the next pup waits for the others to finish walking, in ms. */
const LAND_PAUSE = 700;
const linkKey = (l: Link) => [...l].sort((a, b) => a - b).join(":");
const LINK_GAP = 260;
const LIGHT_STEP = 260;
/** Where its button is. */
const COG = { x: WORLD.WIDTH - 129, y: 34 };
const KIT = { x: WORLD.WIDTH - 57, y: 34 };

/** Draws a Round and feeds it the player's shots. The rules live in core/. */
export class GameScene extends Phaser.Scene {
  round!: Round;
  private index = 0;
  /** Trying out a level from the builder, or the test puzzle with this number. Nothing is won or used up for good. */
  private test: { file: LevelFile; look: string; puzzle?: { n: number; last: boolean } } | null = null;
  private world: WorldEntries | null = null;
  private level!: LevelData;
  private launcher!: Launcher;
  private scenery!: Scenery;
  private lineup!: Lineup;
  private about!: Phaser.GameObjects.Text;
  private timer: Phaser.GameObjects.Text | null = null;
  /** When each walking pup arrives. Links wait for that. */
  private arrives = new Map<number, number>();
  /** When the last walk or link in progress will be done. */
  private quietAt = 0;
  private goals: GoalView[] = [];
  private drag: { id: number; pointer: number; from: Vec; moved: boolean } | null = null;
  /** The forecast for the current aim, kept until the aim or the pups change. */
  private forecast: { key: string; id: number; after: Round } | null = null;
  private banner: Phaser.GameObjects.Container | null = null;
  private views = new Map<number, PupView>();
  /** Pups that missed, in step with `round.dizzy`. */
  private dizzy: PupView[] = [];
  private flying: { flight: Flight; view: PupView; from: Vec } | null = null;
  private leftover = 0;
  private lines!: Phaser.GameObjects.Graphics;
  private reach!: Phaser.GameObjects.Graphics;
  /** Links on screen, with when each one started to grow. */
  private shown = new Map<string, { link: Link; from: number }>();
  /** When the winning light set off along the line. */
  private wonAt: number | null = null;
  private tip!: Phaser.GameObjects.Text;
  private offscreen!: Phaser.GameObjects.Triangle;
  private counter!: Phaser.GameObjects.Text;
  private hint: Phaser.GameObjects.Text | null = null;
  private bag!: Bag;
  /** Shown on levels with more than one type of pup. */
  private roster: Roster | null = null;
  /** New types of pup are being introduced. */
  private meeting = false;
  /** A present of an item the player never had, to be shown once the level is ready. */
  private present: ItemId | null = null;
  /** What the next pup is wearing that hasn't been used up yet. */
  private trying: ItemId | null = null;
  /** The level just before the last launch, and the item that pup wore. */
  private undo: { round: Round; worn: ItemId | null } | null = null;
  /** Puzzles: the level before each launch so far. Any number of them can be taken back. */
  private past: Round[] = [];
  /** Carried on from an earlier moment of this level by a rewind. */
  private resumed = false;
  /** Running out has been counted for this attempt. */
  private counted = false;
  /** Choosing where a star bridge goes. */
  private placing: { at: Vec; ghost: Phaser.GameObjects.Graphics; armed: boolean } | null = null;
  /** Says what was tapped, and the press that may turn out to be a tap. */
  private card: InfoCard | null = null;
  private press: { pointer: number; at: Vec } | null = null;
  private dustText!: Phaser.GameObjects.Text;
  private clock!: Phaser.GameObjects.Text;
  private frost!: Phaser.GameObjects.Rectangle;
  private specks!: Phaser.GameObjects.Graphics;
  /** The item hidden in this level, until it is caught. */
  private parcel: { id: ItemId; view: Phaser.GameObjects.Graphics } | null = null;
  private kit: Phaser.GameObjects.Container | null = null;
  private keys: { left: Phaser.Input.Keyboard.Key[]; right: Phaser.Input.Keyboard.Key[] } | null = null;

  constructor() {
    super("GameScene");
  }

  init(data: { index?: number; test?: { file: LevelFile; look: string; puzzle?: { n: number; last: boolean } }; round?: Round; counted?: boolean; past?: Round[] }) {
    this.index = data.index ?? 0;
    this.test = data.test ?? null;
    const entry = this.test ? null : entries()[this.index]!;
    this.world = entry && worlds().find(({ id }) => id === entry.world)!;
    const perk = (id: PerkId) => !this.test && perkOn(id);
    this.resumed = data.round !== undefined;
    this.counted = data.counted ?? false;
    this.round = data.round ?? new Round(equip(readLevel(this.test?.file ?? entry!.file, inSpace(this.test?.look ?? this.world!.look)), { lineup: perk("lineup"), steer: perk("steer") }));
    this.level = this.round.level;
    this.roster = null;
    this.meeting = false;
    this.present = null;
    this.trying = null;
    this.undo = null;
    this.past = data.past ?? [];
    this.placing = null;
    this.views = new Map();
    this.dizzy = [];
    this.flying = null;
    this.leftover = 0;
    this.shown = new Map();
    this.quietAt = 0;
    this.arrives = new Map();
    this.timer = null;
    this.wonAt = null;
    this.drag = null;
    this.forecast = null;
    this.banner = null;
    this.card = null;
    this.press = null;
    this.parcel = null;
    this.kit = null;
  }

  create() {
    setupCamera(this);
    lookAt(this, sidesOf(this.level));
    useLook(this.test?.look ?? this.world!.look);
    drawBackdrop(this, { level: true, view: viewOf(this) });
    const space = this.level.space === true;
    goOutside(this, space);
    this.scenery = new Scenery(this, this.round.stage);
    this.reach = this.add.graphics().setDepth(2);
    this.tip = onScreen(this, () => label(this, 0, 0, "", 17).setDepth(30));
    this.lines = this.add.graphics().setDepth(5);
    this.specks = this.add.graphics().setDepth(2.5);
    this.frost = this.add.rectangle(0, 0, WORLD.WIDTH, WORLD.HEIGHT, COLORS.ICE, 0.09).setOrigin(0).setDepth(0.5).setVisible(false);
    this.lineup = new Lineup(this, this.level, this.round.queue);
    this.goals = this.level.goals.map((at, i) => showGoal(this, { ...at, ...where(this.round.at(this.round.goalIds[i]!)) }, space ? this.round.surfaces : this.level.surfaces, i, { bubble: this.level.bubble !== undefined, space }));
    this.dizzy = this.round.dizzy.map((kind, i) => {
      const view = new PupView(this, kind);
      view.sitWith(this.lineup.dizzySpot(i));
      return view;
    });
    for (const p of this.round.pups) {
      if (isGoal(p.id)) {
        const { pup } = this.goals[this.round.goalIds.indexOf(p.id)]!;
        pup!.setPlaced(p.placed === true);
        this.views.set(p.id, pup!);
        continue;
      }
      const view = this.addView(p.id, p);
      if (p.asleep) this.keepWaiting(view, true);
      view.setPlaced(p.placed === true);
      if (!p.stray) view.setHelmet(true, this.level.steerable);
      view.setLinked(p.asleep === true || this.round.neighbours(p.id).length > 0);
    }
    // Links that were there before a rewind are there at once.
    for (const link of this.round.links) this.shown.set(linkKey(link), { link, from: -1e5 });
    this.offscreen = onScreen(this, () => this.add.triangle(0, 122, 0, 18, 11, 0, 22, 18, COLORS.GLORP).setDepth(20).setVisible(false));
    this.hideParcel();
    this.launcher = new Launcher(this, this.round.stage, (p) => this.pupUnder(p) !== null, (pup, shot, from) => this.launch(pup, shot, from));
    this.listenForDrags();
    this.listenForBridge();
    this.listenForTaps();
    onScreen(this, () => this.createHud());
    playMusic((this.level.music as TrackName | undefined) ?? look().music);
    // Now and then someone in the line has something to say.
    this.time.addEvent({ delay: 9000, loop: true, callback: () => {
      if (this.round.status === "playing" && !this.bag.open && Math.random() < 0.7) this.lineup.chirp({ volume: 0.2 }, true);
    } });
    this.loadNextPup();
    this.introduce();
  }

  update(time: number, delta: number) {
    this.leftover += Math.min(delta, 100);
    while (this.leftover >= FLIGHT.TICK_MS) {
      this.leftover -= FLIGHT.TICK_MS;
      if (!this.busy) this.tick();
    }
    this.drawSpecks(time);
    this.showClock();
    if (this.round.stage.timed) {
      for (const v of this.views.values()) v.ride();
      this.launcher.refresh();
      // The link that wins the level can form while a platform drifts, so its arms must grow first too.
      if (this.wonAt === null && !this.drag) {
        const wait = this.growLinks(0);
        if (wait) this.quietAt = Math.max(this.quietAt, this.time.now + wait + 200);
      }
    }
    this.showLinked();
    if (this.timer && this.round.status === "won") {
      this.timer.destroy();
      this.timer = null;
    }
    if (this.timer) {
      const { x, y } = toScreen(this, this.goals[0]!.torso);
      if (this.level.space) this.timer.setPosition(x, y - 78 * viewOf(this).zoom);
      for (const s of this.goals) s.setAir(this.round.bubble / this.level.bubble!);
      this.timer.setText(`${Math.ceil(this.round.bubble / 60)}`);
    }
    this.scenery.update(time);
    this.showFlight();
    this.launcher.drawBand();
    this.drawReach(time);
    if (this.card && (this.busy || this.wonAt !== null || !this.card.update(this.time.now))) this.hideCard();
    this.drawLinks(time);
    if (this.round.status === "won" && !this.flying && !this.drag && this.time.now >= this.quietAt) this.win();
  }

  /** Pups brighten, and those who waited for someone are glad, when the arms have met and not before. */
  private showLinked() {
    const grown = [...this.shown.values()].filter(({ from }) => this.time.now >= from + LINK_GROW).map(({ link }) => link);
    const joined = new Set(grown.flat());
    // Someone to rescue is found when a whole line of arms reaches back to the lineup.
    const home = new Set([ORIGIN]);
    for (const at of home) for (const [a, b] of grown) if (a === at || b === at) home.add(a === at ? b : a);
    this.goals.forEach((s, i) => s.setAwake(home.has(this.round.goalIds[i]!)));
    for (const p of this.round.pups) {
      const v = this.views.get(p.id);
      if (!v || isGoal(p.id)) continue;
      v.setLinked(joined.has(p.id));
      this.keepWaiting(v, p.asleep === true || (v.waiting && !joined.has(p.id)));
    }
  }

  /** Helpers sleep until someone links to them, or are lost if this is space. */
  private keepWaiting(view: PupView, waiting: boolean) {
    if (this.level.space) view.setLost(waiting);
    else view.setAsleep(waiting);
  }

  /** The bag is open, a bridge is being placed or new pups are being introduced, so the game waits. */
  private get busy(): boolean {
    return this.bag.open || this.placing !== null || this.meeting;
  }

  private tick() {
    const { fell, dizzy, walked, newBubble } = this.round.tick();
    if (newBubble) {
      sound.pop();
      for (const s of this.goals) s.newBubble();
      this.flash("Pop! A new bubble. One star fewer.");
    }
    for (const id of fell) {
      if (this.drag?.id === id) this.letGo();
      const view = this.views.get(id)!;
      if (dizzy.includes(id)) this.sitOut(view);
      else view.tumble(null);
      this.views.delete(id);
    }
    if (fell.length) {
      sound.miss();
      this.forecast = null;
      this.updateCounter();
    }
    if (walked) this.catchUp(0);
    this.fly();
  }

  /** A pup that missed drops down and goes to sit with the other dizzy ones. */
  private sitOut(view: PupView) {
    view.tumble(this.lineup.dizzySpot(this.dizzy.length));
    this.dizzy.push(view);
  }

  private addView(id: number, at: Vec): PupView {
    const pup = this.round.pup(id);
    const view = new PupView(this, pup.kind, undefined, this.level.magnets !== undefined);
    view.stand(this.round.surfaces[pup.surface]!);
    view.moveTo(at.x, at.y);
    view.part();
    this.views.set(id, view);
    return view;
  }

  private say(text: string) {
    return onScreen(this, () => label(this, WORLD.WIDTH / 2, this.types.length > 1 ? 216 : 150, text, 20, "#e6ecff", false).setWordWrapWidth(530).setOrigin(0.5, 0).setDepth(30));
  }

  /** A short message where the hint goes. It stays if `ms` is 0. */
  private flash(text: string, ms = 3500) {
    this.hint?.destroy();
    this.hint = this.say(text);
    const { hint } = this;
    if (ms) this.time.delayedCall(ms, () => hint.destroy());
  }

  private loadNextPup() {
    if (this.round.status !== "playing") return;
    this.describeNext();
    if (this.round.out) {
      this.showBanner();
      return;
    }
    this.board(this.lineup.take());
    this.updateCounter();
  }

  /** Into the launcher. */
  private board(pup: PupView) {
    pup.hopTo(this.level.launcher, () => {
      pup.setHelmet(true, this.level.steerable);
      this.launcher.load(pup);
      this.updateCounter();
    });
  }

  private describeNext() {
    const next = this.round.queue[0];
    const types = next ? [...(next.boost ? [TYPES[next.boost]] : []), typeOf(next, this.level)] : [];
    this.about.setText(types.filter(({ id }) => id !== "regular").map(({ name, about }) => `${name}: ${about}`).join("\n"));
    this.showRoster();
  }

  /** Every type of pup this level gives out, whether or not any are left. */
  private get types() {
    return typesAmong([...this.round.queue, ...this.round.dizzy, ...this.round.pups.filter((p) => !p.stray).map((p) => p.kind)], this.level);
  }

  /** A card for each type of pup nobody has met before. */
  private introduce() {
    const { types } = this;
    const fresh = this.test || this.resumed ? [] : types.filter(({ type: { id } }) => id !== "regular" && !met(id));
    const collared = this.level.magnets !== undefined;
    if (types.length > 1) {
      this.roster = onScreen(this, () => new Roster(this, types, new Set(fresh.map(({ type }) => type.id)), collared, (id) => this.choose(this.round.queue.findIndex((k) => typeOf(k, this.level).id === id))));
      this.showRoster();
    }
    const present = () => {
      if (this.present) this.showItem(this.present, "A present!");
      this.present = null;
    };
    if (!fresh.length) return present();
    this.meeting = true;
    this.launcher.pause(true);
    onScreen(this, () => meetPups(this, fresh, collared, types.length > 1, () => {
      meet(fresh.map(({ type }) => type.id));
      this.meeting = false;
      this.launcher.pause(false);
      present();
    }));
  }

  private showRoster() {
    const left = new Map<string, number>();
    for (const kind of this.round.queue) {
      const { id } = typeOf(kind, this.level);
      left.set(id, (left.get(id) ?? 0) + 1);
    }
    const next = this.round.queue[0];
    this.roster?.update(left, next ? typeOf(next, this.level).id : null);
  }

  /** The player wants another type of pup to go next. It trades places with the one in the launcher, if there is one. */
  private choose(i: number) {
    const { round, launcher, lineup } = this;
    if (i < 1 || round.status !== "playing" || this.busy || this.drag || launcher.aiming || !this.differs(i)) return;
    // One that is still hopping in has to sit down first.
    const seated = launcher.loaded;
    if (!seated && lineup.waiting < round.queue.length) return;
    if (seated) {
      if (this.trying) {
        // The item goes back in the bag.
        this.trying = null;
        round.wear();
        launcher.dress(round.queue[0]!);
      }
      const back = launcher.unload();
      lineup.toFront(i - 1);
      const view = lineup.take();
      lineup.rejoin(back, 0);
      this.board(view);
    } else {
      lineup.toFront(i);
    }
    round.pick(i);
    this.forecast = null;
    this.describeNext();
    this.updateCounter();
    sound.grab();
  }

  /** Whether this one of the queue is another type than the one that goes next. */
  private differs(i: number): boolean {
    const { queue } = this.round;
    return typeOf(queue[i]!, this.level).id !== typeOf(queue[0]!, this.level).id;
  }

  /** Which of the queue a pointer is on, if it is a pup that could trade places with the next one. */
  private waitingUnder(p: Phaser.Input.Pointer): number {
    const at = this.lineup.at(pointerIn(this, p));
    if (at < 0 || !this.roster) return -1;
    const i = at + this.round.queue.length - this.lineup.waiting;
    return i > 0 && this.differs(i) ? i : -1;
  }

  private launch(view: PupView, shot: Shot, from: Vec) {
    const before = this.round.clone();
    if (this.trying) {
      before.wear();
      if (!this.test) give(this.trying, -1);
    }
    this.undo = { round: before, worn: this.trying };
    this.trying = null;
    this.past.push(before);
    this.round.launch();
    this.showRoster();
    this.updateCounter();
    if (this.level.puzzle) this.drawKit();
    this.hint?.destroy();
    this.hint = null;
    sound.sling(shot.speed / LAUNCH.MAX_SPEED);
    if (has(view.kind, "rocket")) sound.rocket();
    view.chirp({ pitch: 1.15 });
    this.about.setText(has(view.kind, "glide") ? `${TYPES.glide.name}: ${TYPES.glide.about}` : this.level.steerable ? "Hold left or right of the pup to nudge it." : "");
    this.lineup.wave();
    this.flying = { flight: startFlight(this.level.launcher, shot, view.kind), view, from };
  }

  private fly() {
    if (!this.flying) return;
    const { flight, view } = this.flying;
    flight.steer = has(view.kind, "glide") || this.level.steerable ? this.steering(flight.x) : 0;
    const was = { x: flight.x, y: flight.y };
    const event = stepFlight(flight, this.round.stage);
    if (event?.type !== "warp") {
      for (const i of this.round.gather(was, flight)) this.collect(i);
      if (this.round.catches(was, flight)) this.catchParcel();
    }
    if (event?.type === "bounce") {
      const s = this.round.surfaces[event.surface]!;
      if (s.bouncy) sound.boing();
      else if (s.type === "wall") sound.spring();
      this.scenery.bump(event.surface, flight);
    }
    if (event?.type === "warp") sound.warp();
    if (event?.type === "edge") {
      sound.spring();
      this.scenery.bumpSide(flight);
    }
    if (event?.type === "land" || event?.type === "miss") {
      this.flying = null;
      this.about.setText("");
      this.offscreen.setVisible(false);
      view.moveTo(flight.x, flight.y);
      view.settle();
      if (event.type === "land") this.land(view, flight, event.surface);
      else this.miss(view, event.whirled === true, flight);
    }
  }

  private showFlight() {
    if (!this.flying) return;
    const { flight, view, from } = this.flying;
    // It really starts from the launch point, so catch up from where it was drawn back to.
    const lag = Math.max(0, 1 - flight.ticks / 7) ** 2;
    const start = this.level.launcher;
    view.fly({ x: flight.vx, y: flight.vy });
    view.moveTo(flight.x + (from.x - start.x) * lag, flight.y + (from.y - start.y) * lag);
    if (has(view.kind, "rocket")) view.burn(flight.ticks <= FLIGHT.ROCKET_BURN);
    if (has(view.kind, "glide")) view.glide(flight.vy > 0 && flight.sliding === null, flight.steer);
    else if (this.level.steerable) view.tilt(flight.steer * 0.14);
    const seen = toScreen(this, flight);
    this.offscreen.setVisible(seen.y < -10).setX(Phaser.Math.Clamp(seen.x, 20, WORLD.WIDTH - 20));
  }

  /** Which way the player is steering: arrow keys, or holding to one side of the pup. */
  private steering(x: number): number {
    const p = this.input.activePointer;
    if (p.isDown && Math.abs(pointerIn(this, p).x - x) > 14) return Math.sign(pointerIn(this, p).x - x);
    const down = (keys?: Phaser.Input.Keyboard.Key[]) => Number(keys?.some((k) => k.isDown) ?? false);
    return down(this.keys?.right) - down(this.keys?.left);
  }

  /** A speck flies up to the counter. */
  private collect(i: number) {
    const n = this.round.dust.size;
    sound.dust(n);
    const g = onScreen(this, () => this.add.graphics({ ...toScreen(this, this.round.specks[i]!) }).setDepth(31));
    drawSpeck(g, 0, 0, 12);
    this.tweens.add({
      targets: g, x: 222, y: 88, scale: 0.8, duration: 520, ease: "Sine.in",
      onComplete: () => {
        g.destroy();
        this.showDust();
      },
    });
  }

  /** Puts the item this level hides in place, unless the player has caught it before. */
  private hideParcel() {
    const { find } = this.level;
    if (!find || this.test || caught(find)) this.round.parcel = null;
    const at = this.round.parcel;
    if (!find || !at) return;
    const view = this.add.graphics({ ...at }).setDepth(2.6);
    drawBox(view, look().box);
    this.tweens.add({ targets: view, y: at.y - 6, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.tweens.add({ targets: view, rotation: { from: -0.09, to: 0.09 }, duration: 1700, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.parcel = { id: find, view };
  }

  /** It is the player's at once, whether or not the level is won. */
  private catchParcel() {
    const { id, view } = this.parcel!;
    const isNew = !discovered(id);
    this.parcel = null;
    view.destroy();
    keepFind(id);
    sound.buy();
    this.showItem(id, isNew ? "New item!" : "Another one!");
  }

  /** The level waits until this is closed. */
  private showItem(id: ItemId, title: string) {
    this.hideCard();
    this.meeting = true;
    this.launcher.pause(true);
    onScreen(this, () => showFound(this, item(id), title, (toKit) => {
      this.meeting = false;
      this.launcher.pause(false);
      this.drawKit();
      if (toKit) this.bag.show(id);
    }));
  }

  private showDust() {
    this.dustText.setText(`${this.round.dust.size}/${this.round.specks.length}`);
  }

  private drawSpecks(time: number) {
    this.specks.clear();
    this.round.specks.forEach((s, i) => {
      if (!this.round.dust.has(i)) drawSpeck(this.specks, s.x, s.y + Math.sin(time / 700 + i * 2) * 3, 9 + Math.sin(time / 260 + i * 1.7) * 2);
    });
  }

  private showClock() {
    const { hug, stage } = this.round;
    this.clock.setText(this.round.status === "won" ? "" : [...(hug ? ["Big hug: long links"] : []), ...(stage.frozen > 0 ? [`Time freeze: ${Math.ceil(stage.frozen / 60)}`] : [])].join("   "));
    this.frost.setVisible(stage.frozen > 0);
  }

  /** An item picked from the bag. Ones that can't help right now stay in it. */
  private use({ id, boost }: Item) {
    const { round } = this;
    if (round.status !== "playing") return;
    if (boost) {
      if (!this.launcher.loaded) return this.flash("Wait until the next pup is ready to launch.");
      const worn = round.queue[0]!.boost;
      if (worn && !this.trying) return this.flash("This pup is already wearing something.");
      if (round.queue[0]!.special === boost) return this.flash("This pup can already do that.");
      this.trying = worn === boost ? null : id;
      round.wear(this.trying ? boost : undefined);
      this.launcher.dress(round.queue[0]!);
      this.forecast = null;
      this.describeNext();
      sound.grab();
      return;
    }
    if (id === "rewind") {
      if (!this.undo) return this.flash("There is no launch to take back.");
      if (!this.test) {
        give(id, -1);
        if (this.undo.worn) give(this.undo.worn);
      }
      sound.rewind();
      this.scene.restart({ index: this.index, test: this.test ?? undefined, round: this.undo.round, counted: this.counted });
      return;
    }
    if (id === "bridge") return this.startBridge();
    if (id === "revive") {
      const kinds = round.revive();
      if (!kinds.length) return this.flash("Nobody is dizzy right now.");
      sound.revive();
      const wasOut = this.banner !== null;
      if (wasOut) recover([this.lineup.holder, ...this.launcher.crew]);
      this.banner?.destroy();
      this.banner = null;
      this.dizzy.forEach((view, i) => {
        view.dress(kinds[i]!);
        view.setLinked(true);
        this.lineup.rejoin(view);
      });
      this.dizzy = [];
      this.showRoster();
      this.updateCounter();
      if (wasOut) this.time.delayedCall(900, () => this.loadNextPup());
    }
    if (id === "freeze") {
      if (!round.moves) return this.flash("Nothing moves on this level.");
      round.freeze();
      sound.freeze();
    }
    if (id === "hug") {
      if (round.hug) return this.flash("Links already stretch further on this level.");
      round.bigHug();
      sound.hug();
      this.catchUp(0);
    }
    this.spend(id);
  }

  private spend(id: ItemId) {
    if (!this.test) give(id, -1);
    // Rewinding past this would waste it.
    this.undo = null;
    this.forecast = null;
  }

  /** Puzzles: the last pup is back in line, and everything is where it was before. */
  private takeBack() {
    const round = this.wonAt === null ? this.past.pop() : undefined;
    if (!round) return;
    sound.rewind();
    this.scene.restart({ test: this.test, round, past: this.past });
  }

  private startBridge() {
    this.launcher.pause(true);
    const ghost = this.add.graphics().setDepth(8);
    this.placing = { at: { x: WORLD.WIDTH / 2, y: under(this.level, 450) }, ghost, armed: false };
    this.moveBridge(this.placing.at);
    this.flash("Tap where the bridge should go. Press Kit to cancel.", 0);
  }

  private moveBridge(at: Vec) {
    const { placing } = this;
    if (!placing) return;
    placing.at = { x: Math.round(at.x), y: Math.round(at.y) };
    const good = this.round.bridgeFits(placing.at);
    placing.ghost.clear().fillStyle(good ? COLORS.STAR : 0xff5566, 0.55).fillRoundedRect(-45, -8, 90, 16, 5);
    placing.ghost.lineStyle(2, 0xffffff, 0.9).strokeRoundedRect(-45, -8, 90, 16, 5).setPosition(placing.at.x, placing.at.y);
  }

  private endBridge() {
    this.placing?.ghost.destroy();
    this.placing = null;
    this.hint?.destroy();
    this.hint = null;
    this.launcher.pause(false);
  }

  private listenForBridge() {
    const at = (p: Phaser.Input.Pointer) => pointerIn(this, p);
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => this.moveBridge(at(p)));
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (!this.placing || over.length) return;
      this.placing.armed = true;
      this.moveBridge(at(p));
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (!this.placing?.armed) return;
      this.placing.armed = false;
      this.moveBridge(at(p));
      if (!this.round.bridgeFits(this.placing.at)) {
        sound.squelch();
        return;
      }
      const s = this.round.bridge(this.placing.at);
      this.tweens.add({ targets: this.scenery.add(s), scale: { from: 0, to: 1 }, duration: 300, ease: "Back.out" });
      sound.buy();
      this.endBridge();
      this.spend("bridge");
    });
  }

  /** A press that doesn't pull or drag anything explains what is under it. */
  private listenForTaps() {
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: unknown[]) => {
      this.hideCard();
      // Holding steers some pups in the air, and tapping one that has landed lets it roam.
      const id = this.pupUnder(p);
      const theirs = id !== null && !isGoal(id) && !this.round.pup(id).asleep;
      const steers = this.flying && (this.level.steerable || has(this.flying.view.kind, "glide"));
      this.press = over.length || this.busy || this.round.status !== "playing" || theirs || steers ? null : { pointer: p.id, at: pointerIn(this, p) };
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (this.press?.pointer === p.id && dist(this.press.at, pointerIn(this, p)) >= LAUNCH.MIN_PULL) this.press = null;
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      const { press } = this;
      this.press = null;
      if (press?.pointer !== p.id || dist(press.at, pointerIn(this, p)) >= LAUNCH.MIN_PULL) return;
      const waiting = this.waitingUnder(p);
      if (waiting > 0) return this.choose(waiting);
      const about = explain(this.round, press.at, p.wasTouch ? 20 : 10);
      if (about) this.card = new InfoCard(this, about);
    });
  }

  private hideCard() {
    this.card?.destroy();
    this.card = null;
  }

  private land(view: PupView, at: Vec, surface: number) {
    const s = this.round.surfaces[surface]!;
    if (s.type === "home") {
      this.round.rejoin(view.kind);
      this.showRoster();
      this.updateCounter();
      this.lineup.rejoin(view);
      sound.land();
      this.time.delayedCall(300, () => this.loadNextPup());
      return;
    }
    if (s.sticky || has(view.kind, "sticky")) sound.squelch();
    else if (hangs(s)) sound.grab();
    else sound.land();
    this.scenery.bump(surface, at);
    this.time.delayedCall(90, () => view.chirp());
    view.standOn(s);
    view.moveTo(at.x, at.y);
    const doors = this.round.surfaces.filter((d) => d.open).length;
    const id = this.round.land(at.x, at.y, surface, view.kind);
    if (this.round.surfaces.filter((d) => d.open).length > doors) sound.door();
    view.part();
    this.views.set(id, view);
    for (const p of this.round.pups) if (!this.views.has(p.id)) this.addView(p.id, view);
    const wait = this.catchUp(id);
    const [friend] = this.round.neighbours(id);
    const linked = friend !== undefined;
    if (linked) {
      const joined = Math.min(...[...this.shown.values()].filter((l) => l.link.includes(id)).map((l) => l.from + LINK_GROW));
      this.time.delayedCall(Math.max(0, joined - this.time.now), () => {
        this.lineup.highFive();
        sound.highFive();
        // The one it holds on to answers, unless it is still asleep.
        (friend === ORIGIN ? this.lineup : this.views.get(friend!))?.chirp({ pitch: 1.05, volume: 0.4 });
      });
    }
    // Walks can be long, so the next pup gets ready while they finish.
    this.time.delayedCall(Math.min(wait, LAND_PAUSE) + (linked ? 650 : 200), () => this.loadNextPup());
  }

  /** Walk every pup to where the rules now have it. Returns how long it takes. */
  private catchUp(first: number): number {
    this.forecast = null;
    let wait = 0;
    for (const pup of this.round.pups) {
      const v = this.views.get(pup.id)!;
      v.setPlaced(pup.placed === true);
      const walk = v.walkTo(pup, this.round.surfaces[pup.surface]!);
      this.arrives.set(pup.id, this.time.now + walk);
      wait = Math.max(wait, walk);
    }
    wait = Math.max(wait, this.growLinks(first));
    this.quietAt = Math.max(this.quietAt, this.time.now + wait + 200);
    return wait;
  }

  /** The landed pup under a pointer, if any. */
  private pupUnder(p: Phaser.Input.Pointer): number | null {
    if (this.flying || this.busy || this.round.status !== "playing") return null;
    const at = pointerIn(this, p);
    let best: number | null = null;
    let nearest = p.wasTouch ? GRAB.touch : GRAB.mouse;
    for (const [id, view] of this.views) {
      const d = dist(view, at);
      if (d < nearest) [best, nearest] = [id, d];
    }
    return best;
  }

  private listenForDrags() {
    this.input.on("pointerdown", (p: Phaser.Input.Pointer, over: unknown[]) => {
      const id = this.pupUnder(p);
      if (over.length || id === null || this.drag || this.launcher.aiming) return;
      if (!this.round.canDrag(id)) {
        if (!this.round.pup(id).asleep) sound.squelch();
        this.views.get(id)!.struggle();
        return;
      }
      this.drag = { id, pointer: p.id, from: pointerIn(this, p), moved: false };
      this.launcher.pause(true);
      this.views.get(id)!.setDepth(9);
      this.views.get(id)!.chirp({ pitch: 1.1 });
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!this.drag) {
        const under = p.wasTouch ? null : this.pupUnder(p);
        this.input.setDefaultCursor(under === null ? !p.wasTouch && this.waitingUnder(p) > 0 ? "pointer" : "default" : this.round.canDrag(under) ? "grab" : "not-allowed");
        return;
      }
      const { id, pointer, from } = this.drag;
      if (p.id !== pointer) return;
      const to = pointerIn(this, p);
      if (!this.drag.moved && dist(from, to) < 6) return;
      this.drag.moved = true;
      this.input.setDefaultCursor("grabbing");
      this.round.drag(id, to);
      const view = this.views.get(id)!;
      view.dragTo(this.round.at(id));
      view.setPlaced(true);
      this.growLinks(id);
    });
    const drop = (p: Phaser.Input.Pointer) => {
      if (this.drag?.pointer !== p.id) return;
      const { id, moved } = this.drag;
      this.drag = null;
      this.input.setDefaultCursor("default");
      this.views.get(id)!.setDepth(6);
      if (moved) this.round.drop();
      else this.round.release(id);
      this.catchUp(id);
      if (this.round.status === "playing") this.launcher.pause(false);
    };
    this.input.on("pointerup", drop);
    this.input.on("pointerupoutside", drop);
  }

  /** The pup being dragged floated away with its platform. */
  private letGo() {
    this.drag = null;
    this.round.drop();
    this.launcher.pause(false);
    this.input.setDefaultCursor("default");
  }

  /** New links grow one after another, the landed pup's own first. */
  private growLinks(landed: number): number {
    const now = new Map(this.round.links.map((link) => [linkKey(link), link]));
    for (const k of this.shown.keys()) {
      if (now.has(k)) continue;
      this.shown.delete(k);
      sound.letGo();
    }

    const fresh = [...now].filter(([k]) => !this.shown.has(k));
    fresh.sort(([, a], [, b]) => Number(b.includes(landed)) - Number(a.includes(landed)));
    let last = 0;
    fresh.forEach(([k, link], i) => {
      const there = Math.max(...link.map((id) => (this.arrives.get(id) ?? 0) - this.time.now));
      const delay = Math.max(120 + i * LINK_GAP, there);
      last = Math.max(last, delay + LINK_GROW);
      this.shown.set(k, { link, from: this.time.now + delay });
      this.time.delayedCall(delay + LINK_GROW, () => sound.link(this.shown.size));
    });
    return last;
  }

  private miss(view: PupView, whirled: boolean, at: Vec) {
    this.round.miss(view.kind);
    this.lineup.react("coverFace");
    this.updateCounter();
    if (whirled) {
      sound.whirl();
      this.time.delayedCall(500, () => view.sigh());
      const hole = this.level.holes!.reduce((a, b) => (dist(b, at) < dist(a, at) ? b : a));
      view.whirl(hole, this.lineup.dizzySpot(this.dizzy.length));
      this.dizzy.push(view);
    } else {
      view.sigh();
      this.sitOut(view);
    }
    this.time.delayedCall(900, () => this.loadNextPup());
  }

  private win() {
    if (this.wonAt !== null) return;
    this.launcher.pause(true);
    this.banner?.destroy();
    if (this.bag.open) this.bag.hide();
    const had = totalStars();
    const wereOpen = openWorlds();
    const before = shipCrew();
    // Sorts of pup nobody had found until now
    const joined = this.test || this.world!.id !== CREW_WORLD ? [] : [...new Set(this.level.goals.filter(({ crew, part }) => crew && !part).map(jobOf))].filter((job) => !before.back(job));
    if (!this.test) {
      recordStars(this.level.name, this.round.stars);
      countTry(this.level.name, true);
    }
    const fresh = newlyUnlocked(had, totalStars());
    const opened = openWorlds().filter((name) => !wereOpen.includes(name));
    const parts = this.level.goals.flatMap(({ part }) => part ?? []);
    const complete = !this.test && parts.length > 0 && keepParts(parts);
    const dust = this.test ? 0 : this.round.dust.size;
    addDust(dust);
    // A light runs along the line to everyone rescued, and each pup starts to dance as it passes.
    this.wonAt = this.time.now;
    recover([this.lineup.holder, ...this.launcher.crew]);
    this.lineup.feel("party");
    this.launcher.feel("party");
    const paths = this.round.paths();
    const order = new Map(paths.flatMap((path) => path.map((id, i) => [id, i] as const)));
    for (const [id, i] of order) if (!isGoal(id)) this.views.get(id)?.feel("party", i * LIGHT_STEP);
    paths.forEach((path, i) => this.time.delayedCall((path.length - 1) * LIGHT_STEP, () => {
      this.goals[i]!.rescue();
      this.goals[i]!.chirp({ pitch: 1.2 });
    }));
    const arrives = (Math.max(...paths.map((p) => p.length)) - 1) * LIGHT_STEP;
    this.time.delayedCall(arrives, () => sound.win());
    this.time.delayedCall(arrives + 1500, () => {
      const last = this.world?.entries.at(-1)?.id === entries()[this.index]?.id;
      // What cost a star is for the player to work out
      if (this.test?.puzzle !== undefined) {
        const { puzzle } = this.test;
        onScreen(this, () => this.showPanel("Solved!", "You found an order that works.", 0, puzzle.last ? ["Puzzles", () => this.scene.start("PuzzleScene")] : ["Next puzzle", () => this.scene.start("PuzzleScene", { play: puzzle.n + 1 })]));
        return;
      }
      const note = this.round.stars === 3 ? ["Everything, with the fewest pups"] : [];
      const found = parts.length > 1 ? `${parts.length} parts found!` : parts.length ? `${PARTS[parts[0]!].name} found!` : "";
      const crew = !this.test && this.world?.id === CREW_WORLD ? shipCrew() : null;
      const reunited = crew && crew.found >= crew.all && before.found < crew.all;
      const lines = [...note, ...(crew ? [`${crew.found} of ${crew.all} of the crew found`] : []), ...(parts.length && !this.test ? [`${foundParts().size} of ${PART_IDS.length} ship parts`] : []), ...(dust ? [`+${dust} stardust`] : [])];
      onScreen(this, () => this.showPanel(this.test ? "It works!" : found ? found : reunited ? "The whole crew is back!" : last ? `${this.world!.name} rescued!` : crew ? "Crew recovered!" : paths.length > 1 ? "Pups rescued!" : "Pup rescued!", lines.join("\n"), this.round.stars, this.test
        ? ["Keep building", () => this.scene.start("BuilderScene")]
        : complete
        ? ["Take off!", () => this.scene.start("RepairScene")]
        : reunited
        ? ["All aboard!", () => this.scene.start("ReturnScene")]
        : last
        ? ["Acts", () => this.scene.start("MenuScene", { index: true })]
        : ["Next level", () => this.scene.start("GameScene", { index: this.index + 1 })]));
      const news = [...(joined.length ? [`New crew: ${joined.join(" and ")}!${last ? "" : " Ready to help in the next level."}`] : []), ...opened.map((name) => `${name} is open!`), ...(fresh.length ? [`New in the shop: ${fresh.join(", ")}`] : [])];
      if (news.length) onScreen(this, () => label(this, WORLD.WIDTH / 2, 760, news.join("\n"), 22, "#ffd700").setOrigin(0.5, 0).setWordWrapWidth(540).setStroke("#0a0a1e", 5).setDepth(51));
    });
  }

  /** Nobody left to launch, but dragging might still close the gap, so don't end it. */
  private showBanner() {
    if (this.banner) return;
    sound.fail();
    if (!this.counted && !this.test) countTry(this.level.name);
    this.counted = true;
    this.hint?.destroy();
    this.hint = null;
    despair([this.lineup.holder, ...this.launcher.crew]);
    onScreen(this, () => this.addBanner());
  }

  private addBanner() {
    if (this.level.puzzle) {
      const g = this.add.graphics();
      panel(g, 540, 130);
      this.banner = this.add.container(WORLD.WIDTH / 2, 200, [
        g, label(this, 0, -34, "Not this time", 30, "#ffb27a"),
        button(this, -118, 22, 220, 50, "Take one back", () => this.takeBack(), true), button(this, 118, 22, 220, 50, "Start over", () => this.restart()),
      ]).setDepth(40);
      return;
    }
    const more = Math.max(1, Math.ceil(this.round.gap() / REACH));
    const g = this.add.graphics();
    panel(g, 540, 130);
    const title = label(this, -250, -34, "Out of Pups to launch", 30, "#ffb27a").setOrigin(0, 0.5);
    const text = label(this, -250, 18, `About ${more} short. Drag pups, use your kit, or try again.`, 19).setOrigin(0, 0.5).setAlign("left").setWordWrapWidth(320);
    this.banner = this.add
      .container(WORLD.WIDTH / 2, 200, [g, title, text, button(this, 178, 14, 150, 54, "Try again", () => this.restart(), true)])
      .setDepth(40);
  }

  private restart() {
    this.scene.restart({ index: this.index, test: this.test ?? undefined });
  }

  private showPanel(title: string, note: string, stars: number, main: [string, () => void]) {
    const cx = WORLD.WIDTH / 2;
    const cy = WORLD.HEIGHT / 2 - 30;
    const g = this.add.graphics();
    g.fillStyle(0x05051a, 0.6).fillRect(-cx - 200, -cy - 200, WORLD.WIDTH + 400, WORLD.HEIGHT + 400);
    // Taller for a longer note
    const more = Math.max(0, note.split("\n").length - 2) * 13;
    panel(g, 480, 310 + more * 2);
    const box = this.add.container(cx, cy, [g, label(this, 0, -105 - more, title, Math.min(42, 800 / title.length), "#a6ee6c")]).setDepth(50);
    box.add(label(this, 0, 38, note, 19, "#d6dcff").setWordWrapWidth(430));

    for (let i = 0; i < (this.level.puzzle ? 0 : 3); i++) {
      const star = this.add.graphics({ x: (i - 1) * 80, y: -32 - more });
      star.fillStyle(i < stars ? COLORS.STAR : 0x000000, i < stars ? 1 : 0.35);
      starShape(star, 0, 0, 34);
      box.add(star);
      if (i < stars) this.tweens.add({ targets: star, scale: { from: 0, to: 1 }, duration: 320, delay: 150 + i * 160, ease: "Back.out" });
    }
    box.add(button(this, -110, 98 + more, 180, 54, "Play again", () => this.restart()));
    box.add(button(this, 110, 98 + more, 180, 54, main[0], main[1], true));
  }

  private createHud() {
    button(this, 56, 34, 92, 44, this.test && !this.level.puzzle ? "Builder" : "Back", () => this.scene.start(this.level.puzzle ? "PuzzleScene" : this.test ? "BuilderScene" : "MenuScene")).setDepth(30);
    const cog = button(this, COG.x, COG.y, 42, 44, "", () => this.openSettings()).setDepth(30);
    const teeth = this.add.graphics();
    drawCog(teeth, 0, 0, 14);
    cog.addAt(teeth, 1);
    label(this, WORLD.WIDTH / 2, 34, this.test ? this.level.name || "New level" : `${this.world!.entries.findIndex(({ id }) => id === entries()[this.index]!.id) + 1}. ${this.level.name}`, 25, "#e8f7cf").setDepth(30);
    drawHelmet(this.add.graphics().setDepth(30), 30, 87, 14, this.level.steerable, true);
    this.counter = label(this, 52, 88, "", 27, "#ffb27a").setOrigin(0, 0.5).setDepth(30);
    this.updateCounter();
    this.about = label(this, WORLD.WIDTH / 2, this.types.length > 1 ? 194 : 128, "", 18, "#a6ee6c").setDepth(30);
    if (this.level.bubble) this.timer = label(this, toScreen(this, this.level.goals[0]!).x, toScreen(this, this.level.goals[0]!).y - 78, "", 22, "#dff4ff").setDepth(30);
    this.clock = label(this, WORLD.WIDTH / 2, this.types.length > 1 ? 284 : 234, "", 21, "#a9e8ff").setDepth(30);
    this.dustText = dustLabel(this, 222, 88, "", 22).setDepth(30).setVisible(!this.level.puzzle).getData("text") as Phaser.GameObjects.Text;
    this.showDust();
    const had = new Set(ITEMS.flatMap(({ id }) => (discovered(id) ? [id] : [])));
    const gift = this.resumed || this.test ? null : claimGift(this.level.name);
    if (gift && !had.has(gift)) this.present = gift;
    else if (gift) {
      this.flash(`A present for trying again: ${item(gift).name}. It is in your kit.`, 6000);
      sound.buy();
    } else if (this.level.hint && !this.resumed) this.hint = this.say(this.level.hint);
    // Everyone can see where pups will land in the first act
    const free = this.test !== null || this.world!.id === worlds()[0]!.id || unlocked("trace");
    this.launcher.trace = this.level.puzzle === true || free && load("trace", true) && (this.test !== null || this.world!.id === worlds()[0]!.id || perkOn("trace"));
    const setTrace = () => {
      this.launcher.setTrace(!this.launcher.trace);
      setPerk("trace", this.launcher.trace);
    };
    const trace = () => ({ on: this.launcher.trace, free });
    this.bag = new Bag(this, () => (this.trying ? item(this.trying).boost : undefined), (it) => this.use(it), (open) => {
      this.launcher.pause(open || this.placing !== null || this.round.status !== "playing");
      this.drawKit();
    }, trace, setTrace);
    this.drawKit();
    this.input.keyboard?.on("keydown-K", () => this.openKit());
    this.input.keyboard?.on("keydown-T", () => free && !this.level.puzzle && setTrace());
    if (this.input.keyboard) {
      const key = (k: string) => this.input.keyboard!.addKey(k, false);
      this.keys = { left: [key("LEFT"), key("A")], right: [key("RIGHT"), key("D")] };
    }
  }

  /** The level waits underneath until the settings are closed. */
  private openSettings() {
    this.scene.launch("SettingsScene", { over: "GameScene" });
    this.scene.bringToTop("SettingsScene");
    this.scene.pause();
  }

  private openKit() {
    if (this.meeting || this.level.puzzle) return;
    if (this.placing) this.endBridge();
    else if (this.bag.open) this.bag.hide();
    else if (this.round.status === "playing" && !this.drag && !this.launcher.aiming) this.bag.show();
  }

  /** The button for the kit, which stands out when there is something in it. */
  private drawKit() {
    this.kit?.destroy();
    if (this.level.puzzle) {
      // Items would spoil a puzzle, so the way back takes the place of the kit
      this.kit = onScreen(this, () => button(this, KIT.x, KIT.y, 90, 44, "Undo", () => this.takeBack(), this.past.length > 0)).setDepth(59);
      return;
    }
    this.kit = onScreen(this, () => button(this, KIT.x, KIT.y, 90, 44, "Kit", () => this.openKit(), ITEMS.some(({ id }) => owned(id) > 0)).setDepth(59));
  }

  private updateCounter() {
    const { dizzy } = this.round;
    this.counter.setText(`${this.lineup.waiting}${dizzy.length ? `   Dizzy ${dizzy.length}` : ""}`);
  }

  /** Where things are on screen, which lags the rules while pups walk. */
  private spot(id: number): Vec & { color: number; skin?: number; under: Vec } {
    if (id === ORIGIN) return this.lineup.front;
    if (isGoal(id)) {
      const goal = this.goals[this.round.goalIds.indexOf(id)]!;
      return { ...goal.torso, under: goal.under };
    }
    const v = this.views.get(id)!;
    return { ...v.torso, under: v.under, color: v.color, skin: v.skin };
  }

  /**
   * A circle round every pup and the lineup shows how far it can link: land inside
   * one and you're linked. While aiming, dashes show the links you would get.
   */
  private drawReach(time: number) {
    const g = this.reach;
    g.clear();
    this.tip.setVisible(false);
    if (this.round.status !== "playing") return;

    const fromOrigin = this.round.group(ORIGIN);
    const { goalIds } = this.round;
    const fromGoal = new Set(goalIds.flatMap((id) => [...this.round.group(id)]));
    for (const id of new Set([ORIGIN, ...goalIds, ...this.views.keys()])) {
      const p = id === ORIGIN ? this.level.origin : this.spot(id);
      const color = fromOrigin.has(id) ? COLORS.ORIGIN : fromGoal.has(id) ? COLORS.GOAL : 0xb8c4ff;
      const reach = this.round.reachOf(id);
      g.fillStyle(color, 0.05).fillCircle(p.x, p.y, reach);
      g.lineStyle(1.5, color, 0.3).strokeCircle(p.x, p.y, reach);
    }

    const target = this.launcher.target;
    if (!target) return;
    if (this.round.surfaces[target.surface]!.type === "home") {
      this.showTip("Back in line", target, "#ffffff");
      return;
    }
    // While things move, think again a few times a second rather than every frame.
    const beat = this.round.stage.timed && !this.round.stage.frozen ? Math.floor(this.round.stage.t / 10) : 0;
    const key = beat ? `${beat}` : `${target.surface}:${target.x.toFixed(1)}:${target.y.toFixed(1)}`;
    if (this.forecast?.key !== key) this.forecast = { key, ...this.round.forecast(target.x, target.y, target.surface, target.ticks) };
    const { id: next, after } = this.forecast;
    const rest = restingPoint(after.surfaces[target.surface]!, target.x, target.y);
    const end = after.at(next);
    const links = after.neighbours(next);
    const color = links.length ? 0xffffff : 0xff5566;
    const walks = dist(rest, end) > 12;
    const walk = hangs(after.surfaces[target.surface]!) ? "climb" : "walk";

    g.lineStyle(2.5, color, 0.9).strokeCircle(rest.x, rest.y, 13);
    if (walks) g.fillStyle(color, 0.25).fillCircle(end.x, end.y, 13);
    for (const id of links) {
      const p = after.at(id);
      const length = dist(end, p);
      for (let d = 16 + ((time / 40) % 10); d < length - 14; d += 10) {
        const at = (n: number) => [end.x + ((p.x - end.x) * n) / length, end.y + ((p.y - end.y) * n) / length] as const;
        g.lineStyle(3, color, 0.9).lineBetween(...at(d), ...at(Math.min(d + 5, length)));
      }
    }
    const { pad, held } = after.surfaces[target.surface]!;
    // A pad is worth landing on even with nobody in reach
    const works = pad ? after.stage.pressed.has(pad.id) && !this.round.stage.pressed.has(pad.id) : held === true && !this.round.surfaces[target.surface]!.held;
    if (after.status !== "won" && works) return this.showTip(pad ? "This will move things" : "Will hold this still", rest, "#ffffff");
    const text = after.status === "won" ? goalIds.length > 1 ? "Reaches them all!" : `Reaches ${this.goals[0]!.called}!` : !links.length ? "Out of reach" : walks ? `Will ${walk} and link` : "Will link";
    this.showTip(text, rest, links.length ? "#ffffff" : "#ff8a96");
  }

  private showTip(text: string, at: Vec, color: string) {
    const { x, y } = toScreen(this, at);
    this.tip
      .setText(text)
      .setColor(color)
      .setPosition(Phaser.Math.Clamp(x, 90, WORLD.WIDTH - 90), y - 44 * viewOf(this).zoom)
      .setVisible(true);
  }

  private drawLinks(time: number) {
    const g = this.lines;
    g.clear();
    const now = this.time.now;
    for (const { link, from } of this.shown.values()) {
      if (now <= from) continue;
      const [a, b] = [this.spot(link[0]), this.spot(link[1])];
      const arm = (id: number) => this.goals[this.round.goalIds.indexOf(id)]!.arm;
      const meet = isGoal(link[0]) ? arm(link[0]) : isGoal(link[1]) ? 1 - arm(link[1]) : 0.5;
      drawLink(g, { ...a, thick: isGoal(link[0]) ? 3 : 3.4 }, { ...b, thick: isGoal(link[1]) ? 3 : 3.4 }, { meet, age: now - from, time, beat: link[0] * 700 + link[1] * 1100 });
    }

    if (this.wonAt === null) return;
    const along = (now - this.wonAt) / LIGHT_STEP;
    const i = Math.floor(along);
    for (const path of this.round.paths()) {
      if (i >= path.length - 1) continue;
      const [a, b] = [this.spot(path[i]!), this.spot(path[i + 1]!)];
      const x = a.x + (b.x - a.x) * (along - i);
      const y = a.y + (b.y - a.y) * (along - i);
      g.fillStyle(0xffffff, 0.35).fillCircle(x, y, 20);
      g.fillStyle(0xffffff).fillCircle(x, y, 9);
    }
  }
}

/** Only the position of something. */
const where = ({ x, y }: Vec): Vec => ({ x, y });

/** A slimy box round 0,0 for messages. */
function panel(g: Phaser.GameObjects.Graphics, w: number, h: number) {
  goop(g, { x: -w / 2 + 12, y: h / 2 - 3, length: w - 24, color: COLORS.SLIME, longest: 34, seed: w, gap: 34 });
  g.fillStyle(0x17174a, 0.97).fillRoundedRect(-w / 2, -h / 2, w, h, 20);
  g.lineStyle(4, COLORS.SLIME).strokeRoundedRect(-w / 2, -h / 2, w, h, 20);
}
