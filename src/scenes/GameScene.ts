import Phaser from "phaser";
import { PARTS } from "../core/parts.ts";
import type { LevelData, PupKind, Vec } from "../core/types.ts";
import { type LevelFile, inSpace, readLevel } from "../core/levelFile.ts";
import { HINT_PRICE, ITEMS, PUZZLE_DUST, type Item, type ItemId, type PerkId, equip, item } from "../core/shop.ts";
import { FLIGHT, LAUNCH, PUP, WORLD, hangs, has, isThing, sidesOf, under } from "../core/rules.ts";
import { JUMP, grippers, leapOf, lengthOf, placeOn, waysHome } from "../core/home.ts";
import { ORIGIN, type Link, Round, dist, isGoal } from "../core/Round.ts";
import { reachOfLadder } from "../view/ladder.ts";
import { MOVES, type Move, allMoves, fall, moveNear, overEdge, teeters, whyStays } from "../core/moves.ts";
import { explain } from "../core/explain.ts";
import { hasCollar, jobOf, typeOf, typesAmong } from "../core/pupTypes.ts";
import { type Flight, type Shot, startFlight, stepFlight } from "../core/flight.ts";
import { type GoalView, showGoal } from "../view/GoalView.ts";
import { goop } from "../view/goo.ts";
import { drawHelmet } from "../view/helmet.ts";
import { Launcher } from "../view/Launcher.ts";
import { Catchers } from "../view/Catchers.ts";
import { FLOOR, GROUND, Lineup } from "../view/Lineup.ts";
import { PupView, goOutside } from "../view/PupView.ts";
import { Grips, LINK_GROW, drawHold, drawLink } from "../view/link.ts";
import { Scenery } from "../view/scenery.ts";
import { sound } from "../view/sound.ts";
import { type TrackName, playMusic } from "../view/music.ts";
import { type Unlock, addDust, bestStars, buyHint, caught, claimGift, countTry, discovered, dust, give, hasHint, keepFind, meet, met, newlyUnlocked, owned, perkOn, recordDust, recordStars, setTracing, totalStars, tracing } from "../view/storage.ts";
import { Bag } from "../view/Bag.ts";
import { offerHint } from "../view/HintCard.ts";
import { meetPups } from "../view/NewPups.ts";
import { Roster } from "../view/Roster.ts";
import { despair, recover } from "../view/reactions.ts";
import { drawBox } from "../view/boxes.ts";
import { showFound, showUnlocked, showZone } from "../view/FoundItem.ts";
import { lookAt, onScreen, pointerIn, toScreen, viewOf } from "../view/screen.ts";
import { InfoCard } from "../view/InfoCard.ts";
import { dustLabel } from "../view/ItemCard.ts";
import { drawCog, drawSpeck } from "../view/icons.ts";
import { PUZZLE_REACH } from "../core/dust.ts";
import { type WorldEntries, type ZoneNews, CREW_WORLD, DIVE_WORLD, entries, keepParts, shipCrew, shipParts, typesBefore, watchZones, worlds } from "../view/library.ts";
import { drawBackdrop, look, useLook } from "../view/looks.ts";
import { COLORS, button, label, setupCamera, starShape } from "../view/theme.ts";

/** How close a pointer must be to pick a landed pup up. Fingers get more. */
const GRAB = { mouse: 24, touch: 36 };
/** The longest the next pup waits for the others to finish walking, in ms. */
const LAND_PAUSE = 700;
const linkKey = (l: Link) => [...l].sort((a, b) => a - b).join(":");
const LINK_GAP = 260;
/** Stardust a pup picked up on foot is gone after this many ms, even if the pup looks a little further off. */
const LATE = 1200;
const LIGHT_STEP = 260;
/** Where its button is. */
const COG = { x: WORLD.WIDTH - 129, y: 34 };
const KIT = { x: WORLD.WIDTH - 57, y: 34 };
const HINT = { x: 420, y: 88 };
/** Dots round the ladder that show how far away a pup can be and still count as linked to it. The ladder lights up where one is, so they are off. */
const LADDER_REACH: boolean = false;

/** Draws a Round and feeds it the player's shots. The rules live in core/. */
export class GameScene extends Phaser.Scene {
  round!: Round;
  private index = 0;
  /** Trying out a level from the builder. Nothing is won or used up for good. */
  private test: { file: LevelFile; look: string } | null = null;
  private world: WorldEntries | null = null;
  private level!: LevelData;
  private launcher!: Launcher;
  private scenery!: Scenery;
  private lineup!: Lineup;
  /** The player has picked who goes next. That pup is at the front of the queue. */
  private chosen = false;
  /** The type that was launched last. The next one is the same, if there are any left. */
  private last: string | null = null;
  /** The launcher is free for the next pup. */
  private ready = false;
  private timer: Phaser.GameObjects.Text | null = null;
  /** When each walking pup arrives. Links wait for that. */
  private arrives = new Map<number, number>();
  /** When the last walk or link in progress will be done. */
  private quietAt = 0;
  private goals: GoalView[] = [];
  private drag: { id: number; pointer: number; from: Vec; to: Vec; moved: boolean; /** Puzzles: how things were, and what letting go here would do. */ before: Round | null; move: Move | null; /** Where it is making up its mind to go, and since when. */ mind: { to: string; since: number } | null } | null = null;
  /** Puzzles: a pup is on its way to another surface. */
  private going = false;
  /** Puzzles: who is lifting or holding whom while that goes on. */
  private lift: { id: number; by: number[] } | null = null;
  private arrows!: Phaser.GameObjects.Graphics;
  /** Starts the level over. It is there once nobody is left to launch. */
  private reset: Phaser.GameObjects.Container | null = null;
  private views = new Map<number, PupView>();
  /** Pups that missed, in step with `round.dizzy`. */
  private dizzy: PupView[] = [];
  /** `gained` is whether it has picked anything up on the way. */
  private flying: { flight: Flight; view: PupView; from: Vec; gained: boolean } | null = null;
  private leftover = 0;
  private lines!: Phaser.GameObjects.Graphics;
  private reach!: Phaser.GameObjects.Graphics;
  /** Links on screen, with when each one started to grow. */
  private shown = new Map<string, { link: Link; from: number }>();
  /** When the winning light set off along the line. */
  private wonAt: number | null = null;
  /** Pups that have let go of the others and are on their way down, once it is won. */
  private left = new Set<number>();
  /** Links that are let go of on the way home, and whether that has begun. */
  private loose = new Set<string>();
  private released = false;
  /** Who holds on to the ladder for the others once it is won. */
  private grippers: number[] = [];
  /** Dots round the ladder that show how far away it can be reached from. */
  private rim: Vec[] | null = null;
  private tip!: Phaser.GameObjects.Text;
  private offscreen!: Phaser.GameObjects.Triangle;
  private counter!: Phaser.GameObjects.Text;
  private hint: Phaser.GameObjects.Text | null = null;
  /** Sells the hint, or shows it once it is bought. */
  private hintButton: Phaser.GameObjects.Container | null = null;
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
  /** The specks that are gone from the screen, and when the rules had the others picked up: pups that get about take a moment to be there. */
  private taken = new Set<number>();
  private due = new Map<number, number>();
  /** The item hidden in this level, until it is caught. */
  private parcel: { id: ItemId; view: Phaser.GameObjects.Graphics } | null = null;
  private kit: Phaser.GameObjects.Container | null = null;
  private keys: { left: Phaser.Input.Keyboard.Key[]; right: Phaser.Input.Keyboard.Key[] } | null = null;

  constructor() {
    super("GameScene");
  }

  init(data: { index?: number; test?: { file: LevelFile; look: string }; round?: Round; counted?: boolean; past?: Round[]; last?: string | null }) {
    this.index = data.index ?? 0;
    this.test = data.test ?? null;
    const entry = this.test ? null : entries()[this.index]!;
    this.world = entry && worlds().find(({ id }) => id === entry.world)!;
    const perk = (id: PerkId) => !this.test && perkOn(id);
    this.resumed = data.round !== undefined;
    this.counted = data.counted ?? false;
    this.round = data.round ?? new Round(equip(readLevel(this.test?.file ?? entry!.file, inSpace(this.test?.look ?? this.world!.look)), { lineup: perk("lineup") }));
    this.level = this.round.level;
    this.roster = null;
    this.chosen = false;
    this.ready = false;
    this.last = data.last ?? null;
    this.hint = null;
    this.hintButton = null;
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
    this.left = new Set();
    this.loose = new Set();
    this.released = false;
    this.rim = null;
    this.drag = null;
    this.going = false;
    this.lift = null;
    this.reset = null;
    this.card = null;
    this.press = null;
    this.parcel = null;
    this.kit = null;
  }

  create() {
    setupCamera(this);
    lookAt(this, sidesOf(this.level));
    useLook(this.test?.look ?? this.world!.look);
    const place = this.world && { at: this.world.entries.findIndex(({ file }) => file.name === this.level.name), count: this.world.entries.length };
    drawBackdrop(this, { level: true, view: viewOf(this), ...(place && { place }) });
    const space = this.level.space === true;
    goOutside(this, space);
    this.scenery = new Scenery(this, this.round.stage);
    this.reach = this.add.graphics().setDepth(2);
    this.tip = onScreen(this, () => label(this, 0, 0, "", 17).setDepth(34).setStroke("#0a0a1e", 4));
    this.lines = this.add.graphics().setDepth(5);
    this.arrows = this.add.graphics().setDepth(12);
    this.specks = this.add.graphics().setDepth(2.5);
    this.taken = new Set(this.round.dust);
    this.due.clear();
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
      if (!p.stray) view.setHelmet(true);
      view.setLinked(p.asleep === true || this.round.neighbours(p.id).length > 0);
    }
    // Links that were there before a rewind are there at once.
    for (const link of this.round.links) this.shown.set(linkKey(link), { link, from: -1e5 });
    this.offscreen = onScreen(this, () => this.add.triangle(0, 122, 0, 18, 11, 0, 22, 18, COLORS.GLORP).setDepth(20).setVisible(false));
    this.hideParcel();
    this.launcher = new Launcher(this, this.round.stage, (p) => this.pupUnder(p) !== null || this.arrowUnder(p) !== null, (pup, shot, from) => this.launch(pup, shot, from));
    // First, since a press takes down the card that is up, and the others can put up a new one
    this.listenForTaps();
    this.listenForDrags();
    this.listenForBridge();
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
      if (this.wonAt === null && !this.drag && !this.going) {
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
    this.drawReach();
    this.drawMove(time);
    this.drawArrows(time);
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
      v.setLinked(joined.has(p.id) || this.released);
      this.keepWaiting(v, p.asleep === true || (v.waiting && !joined.has(p.id)));
    }
  }

  /** Helpers sleep until someone links to them, or just look about if this is space. */
  private keepWaiting(view: PupView, waiting: boolean) {
    if (this.level.space) view.setLost(waiting);
    else view.setAsleep(waiting);
  }

  /** The bag is open, a bridge is being placed new pups are being introduced or one is changing places, so the game waits. */
  private get busy(): boolean {
    return this.bag.open || this.placing !== null || this.meeting || this.going;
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
    const view = new PupView(this, pup.kind, undefined, hasCollar(pup.kind, this.level));
    view.helper = pup.stray === true;
    view.stand(this.round.surfaces[pup.surface]!);
    view.moveTo(at.x, at.y);
    if (pup.dangles !== undefined) view.dangle(this.round.surfaces[pup.surface]!);
    view.part();
    this.views.set(id, view);
    return view;
  }

  private say(text: string) {
    return onScreen(this, () => label(this, WORLD.WIDTH / 2, this.types.length > 1 ? 190 : 128, text, 20, "#e6ecff", false).setWordWrapWidth(530).setOrigin(0.5, 0).setDepth(30));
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
    this.ready = true;
    if (this.round.out) this.showReset();
    else {
      // Nobody was picked while the last one was still flying, so another one like that goes
      const same = this.chosen ? -1 : this.round.queue.findIndex((k) => typeOf(k, this.level).id === this.last);
      if (same >= 0) {
        this.lineup.toFront(same);
        this.round.pick(same);
        this.chosen = true;
      }
      if (this.chosen) this.board(this.lineup.take());
    }
    this.showRoster();
    this.updateCounter();
  }

  /** Into the launcher. */
  private board(pup: PupView) {
    pup.hopTo(this.level.launcher, () => {
      pup.setHelmet(true);
      this.launcher.load(pup);
      this.updateCounter();
    });
  }

  /** The launcher is empty until the player picks someone. */
  private get choosing(): boolean {
    return this.ready && !this.chosen && !this.busy && this.round.status === "playing" && !this.round.out;
  }

  /** Every type of pup this level gives out, whether or not any are left. */
  private get types() {
    return typesAmong([...this.round.queue, ...this.round.dizzy, ...this.round.pups.filter((p) => !p.stray).map((p) => p.kind)], this.level);
  }

  /** A card for each type of pup nobody has met before. One from an earlier zone is old news, also for someone who skipped that zone in dev mode. */
  private introduce() {
    const { types } = this;
    const unmet = this.test || this.resumed ? [] : types.filter(({ type: { id } }) => id !== "regular" && !met(id));
    const known = unmet.length ? typesBefore(worlds(), this.world!.id) : null;
    const fresh = unmet.filter(({ type: { id } }) => !known!.has(id));
    const collared = (kind: PupKind) => hasCollar(kind, this.level);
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
    const next = this.chosen ? this.round.queue[0] : undefined;
    this.roster?.update(left, next ? typeOf(next, this.level).id : null);
  }

  /** The player picks who goes next. It trades places with the one in the launcher, if there is one. */
  private choose(i: number) {
    const { round, launcher, lineup } = this;
    if (!this.pickable(i) || round.status !== "playing" || this.busy || this.drag || launcher.aiming) return;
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
      if (this.ready) this.board(lineup.take());
    }
    round.pick(i);
    this.chosen = true;
    this.showRoster();
    this.updateCounter();
    sound.grab();
  }

  /** Whether this one of the queue can be picked: anyone at first, and then only another type than the one that goes next. */
  private pickable(i: number): boolean {
    const { queue } = this.round;
    if (!this.chosen || i < 1) return !this.chosen && i >= 0;
    return typeOf(queue[i]!, this.level).id !== typeOf(queue[0]!, this.level).id;
  }

  /** Which of the queue a pointer is on, if it is a pup that can be picked, or -1. */
  private waitingUnder(p: Phaser.Input.Pointer): number {
    const at = this.lineup.at(pointerIn(this, p));
    if (at < 0) return -1;
    const i = at + this.round.queue.length - this.lineup.waiting;
    return this.pickable(i) ? i : -1;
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
    this.last = typeOf(view.kind, this.level).id;
    this.round.launch();
    this.chosen = false;
    this.ready = false;
    this.showRoster();
    this.updateCounter();
    if (this.level.puzzle) this.drawKit();
    this.hint?.destroy();
    this.hint = null;
    sound.sling(shot.speed / LAUNCH.MAX_SPEED);
    if (has(view.kind, "rocket")) sound.rocket();
    view.chirp({ pitch: 1.15 });
    this.lineup.wave();
    this.flying = { flight: startFlight(this.level.launcher, shot, view.kind), view, from, gained: false };
  }

  private fly() {
    if (!this.flying) return;
    const { flight, view } = this.flying;
    flight.steer = has(view.kind, "glide") ? this.steering(flight.x) : 0;
    const was = { x: flight.x, y: flight.y };
    const event = stepFlight(flight, this.round.stage);
    if (event?.type !== "warp") {
      for (const i of this.round.gather(was, flight)) {
        this.flying.gained = true;
        this.collect(i);
      }
      if (this.round.catches(was, flight)) {
        this.flying.gained = true;
        this.catchParcel();
      }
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
      const { gained } = this.flying;
      this.flying = null;
      this.offscreen.setVisible(false);
      view.moveTo(flight.x, flight.y);
      view.settle();
      if (event.type === "land") this.land(view, flight, event.surface);
      else if (event.soft && !isThing(view.kind)) this.comeBack(view, gained);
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
    this.taken.add(i);
    sound.dust(this.taken.size);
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

  /** One after another, once the stars that unlocked them are in. Nothing else can be tapped until then. */
  private showNews([next, ...rest]: Array<ZoneNews | Unlock>, wait = 1100) {
    if (!next) return;
    const cover = onScreen(this, () => this.add.zone(WORLD.WIDTH / 2, WORLD.HEIGHT / 2, WORLD.WIDTH * 2, WORLD.HEIGHT * 2).setInteractive().setDepth(61));
    this.time.delayedCall(wait, () => {
      cover.destroy();
      sound.buy();
      onScreen(this, () => "world" in next ? showZone(this, next, (go) => {
        if (go) this.scene.start("MenuScene", next.more === null ? { zone: next.world.id } : { index: true });
        else this.showNews(rest, 200);
      }) : showUnlocked(this, next, (toShop) => {
        if (toShop) this.scene.start("ShopScene", { tab: "perk" in next ? "Upgrades" : "Outfits" });
        else this.showNews(rest, 200);
      }));
    });
  }

  private showDust() {
    this.dustText.setText(`${this.taken.size}/${this.round.specks.length}`);
  }

  private drawSpecks(time: number) {
    for (const i of this.round.dust) {
      if (this.taken.has(i)) continue;
      if (!this.due.has(i)) this.due.set(i, time);
      const speck = this.round.specks[i]!;
      const here = this.round.pups.some(({ id, stray }) => id > 0 && !stray && dist(this.views.get(id) ?? speck, speck) < PUZZLE_REACH);
      if (here || time > this.due.get(i)! + LATE) this.collect(i);
    }
    this.specks.clear();
    this.round.specks.forEach((s, i) => {
      if (!this.taken.has(i)) drawSpeck(this.specks, s.x, s.y + Math.sin(time / 700 + i * 2) * 3, 9 + Math.sin(time / 260 + i * 1.7) * 2);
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
      if (!this.launcher.loaded) return this.flash(this.chosen ? "Wait until the next pup is ready to launch." : "Pick a pup first.");
      const worn = round.queue[0]!.boost;
      if (worn && !this.trying) return this.flash("This pup is already wearing something.");
      if (round.queue[0]!.special === boost) return this.flash("This pup can already do that.");
      this.trying = worn === boost ? null : id;
      round.wear(this.trying ? boost : undefined);
      this.launcher.dress(round.queue[0]!);
        this.showRoster();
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
      this.scene.restart({ index: this.index, test: this.test ?? undefined, round: this.undo.round, counted: this.counted, last: this.undo.round.used ? this.last : null });
      return;
    }
    if (id === "bridge") return this.startBridge();
    if (id === "revive") {
      const kinds = round.revive();
      if (!kinds.length) return this.flash("Nobody is dizzy right now.");
      sound.revive();
      const wasOut = this.reset !== null;
      if (wasOut) recover([this.lineup.holder, ...this.launcher.crew]);
      this.reset?.destroy();
      this.reset = null;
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
  }

  /** Puzzles: the last pup is back in line, and everything is where it was before. */
  private takeBack() {
    const round = this.wonAt === null ? this.past.pop() : undefined;
    if (!round) return;
    sound.rewind();
    this.scene.restart({ index: this.index, test: this.test ?? undefined, round, past: this.past, last: round.used ? this.last : null });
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
      // Holding steers a parasail, and tapping one that has landed lets it roam.
      const id = this.pupUnder(p);
      const theirs = id !== null && !isGoal(id) && !this.round.pup(id).asleep;
      const steers = this.flying && has(this.flying.view.kind, "glide");
      this.press = over.length || this.busy || this.round.status !== "playing" || theirs || steers || this.arrowUnder(p) !== null ? null : { pointer: p.id, at: pointerIn(this, p) };
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (this.press?.pointer === p.id && dist(this.press.at, pointerIn(this, p)) >= LAUNCH.MIN_PULL) {
        this.press = null;
        if (this.choosing) this.askForPick();
      }
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      const { press } = this;
      this.press = null;
      if (press?.pointer !== p.id || dist(press.at, pointerIn(this, p)) >= LAUNCH.MIN_PULL) return;
      const waiting = this.waitingUnder(p);
      if (waiting >= 0) return this.choose(waiting);
      const about = explain(this.round, press.at, p.wasTouch ? 20 : 10);
      if (about) this.card = new InfoCard(this, about);
    });
  }

  /** The player pulls an empty launcher. */
  private askForPick() {
    this.flash("Pick a pup to launch first.", 2500);
    this.lineup.feel("wave");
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
    if (s.sticky || has(view.kind, "sticky") || has(view.kind, "goo")) sound.squelch();
    else if (hangs(s) || has(view.kind, "line")) sound.grab();
    else sound.land();
    this.scenery.bump(surface, at);
    if (isThing(view.kind)) return this.set(view, at, surface);
    this.time.delayedCall(90, () => view.chirp());
    view.standOn(s);
    view.moveTo(at.x, at.y);
    if (has(view.kind, "heavy") && !hangs(s)) view.dust();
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

  /** Goo sets where it hit, and a rope hooks on to the ledge and unrolls, for pups to use. */
  private set(view: PupView, at: Vec, surface: number) {
    const { kind } = view;
    view.destroy();
    const set = this.round.set(kind, at.x, at.y, surface);
    if (set) {
      const made = this.scenery.add(set);
      if (has(kind, "line")) {
        // Its middle is what the drawing is around, so it goes down as it gets longer
        const roll = { long: 0.12 };
        this.tweens.add({ targets: roll, long: 1, duration: 520, ease: "Bounce.out", onUpdate: () => made.setScale(1, roll.long).setY(set.y - ((set.height ?? 0) / 2) * (1 - roll.long)) });
      } else this.tweens.add({ targets: made, scaleX: { from: 0.3, to: 1 }, scaleY: { from: 0.2, to: 1 }, duration: 480, ease: "Elastic.out" });
    } else sound.miss();
    this.updateCounter();
    this.time.delayedCall(350, () => this.loadNextPup());
  }

  /** Puzzles: the pup the player let go of gets to another surface. */
  private go(id: number, move: Move, before: Round) {
    this.past.push(before);
    this.drawKit();
    this.going = true;
    const { kind, path, friends, friend } = move;
    const view = this.views.get(id)!;
    const long = path.slice(1).reduce((sum, p, i) => sum + dist(p, path[i]!), 0);
    const slumps = kind === "drop" && view.slumps && !hangs(this.round.surfaces[this.round.pup(id).surface]!);
    const pace = slumps ? MOVES.PACE : kind === "fall" || (kind === "drop" && !friend) ? MOVES.FALL_PACE : kind === "climb" || kind === "cross" ? MOVES.CLIMB_PACE : MOVES.PACE;
    const ms = Math.max(520, long * pace);
    this.quietAt = Math.max(this.quietAt, this.time.now + ms);
    if (kind === "boost") {
      sound.boing();
      for (const n of friends) this.views.get(n)!.feel("wave");
    } else sound.grab();
    this.round.go(id, move);
    const by = friend ? [friend.id] : friends;
    if (by.length) this.lift = { id, by };
    if (friend) this.views.get(friend.id)!.walkTo(friend.at, this.round.surfaces[this.round.pup(friend.id).surface]!);
    const points = [...path.slice(1, -1), this.round.at(id)];
    const there = () => {
      this.going = false;
      this.lift = null;
      const { surface, dangles } = this.round.pup(id);
      const s = this.round.surfaces[surface]!;
      if (hangs(s) || dangles !== undefined) sound.grab();
      else sound.land();
      if (dangles !== undefined) view.dangle(s);
      else view.standOn(s);
      view.moveTo(view.x, view.y);
      if (has(view.kind, "heavy") && dangles === undefined && !hangs(s)) view.dust();
      this.catchUp(id);
      if (this.round.status === "playing") this.launcher.pause(false);
    };
    if (slumps) view.slumpTo(points, ms, there);
    else view.travel(points, ms, kind === "hop" ? 14 : 0, there);
  }

  /** The player pressed the arrow under a hanging pup. */
  private letFall(id: number) {
    const move = fall(this.round, id);
    if (!move || move.problem) {
      sound.squelch();
      this.tellWhy(id);
      return this.views.get(id)!.struggle();
    }
    this.launcher.pause(true);
    this.go(id, move, this.round.clone());
  }

  /** A card next to a hanging pup that can't be let go of, with the reason. */
  private tellWhy(id: number) {
    const why = whyStays(this.round, id);
    if (!why) return;
    this.hideCard();
    this.card = new InfoCard(this, { name: "Can't let go here", about: `${why}.`, at: this.views.get(id)!, size: { r: PUP.RADIUS + 8 } });
  }

  /** Walk every pup to where the rules now have it. Returns how long it takes. */
  private catchUp(first: number): number {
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
      const falls = this.arrowUnder(p);
      if (falls !== null && !over.length && !this.launcher.aiming) return this.letFall(falls);
      const id = this.pupUnder(p);
      if (over.length || id === null || this.drag || this.launcher.aiming) return;
      if (!this.round.canDrag(id)) {
        if (!this.round.pup(id).asleep) sound.squelch();
        this.views.get(id)!.struggle();
        return;
      }
      this.drag = { id, pointer: p.id, from: pointerIn(this, p), to: pointerIn(this, p), moved: false, before: this.level.puzzle ? this.round.clone() : null, move: null, mind: null };
      this.launcher.pause(true);
      this.views.get(id)!.setDepth(9);
      this.views.get(id)!.chirp({ pitch: 1.1 });
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!this.drag) {
        if (!p.wasTouch && this.arrowUnder(p) !== null) return void this.input.setDefaultCursor("pointer");
        const under = p.wasTouch ? null : this.pupUnder(p);
        this.input.setDefaultCursor(under === null ? !p.wasTouch && this.waitingUnder(p) > 0 ? "pointer" : "default" : this.round.canDrag(under) ? "grab" : "not-allowed");
        return;
      }
      const { id, pointer, from } = this.drag;
      if (p.id !== pointer) return;
      const to = pointerIn(this, p);
      if (!this.drag.moved && dist(from, to) < 6) return;
      this.drag.moved = true;
      this.drag.to = to;
      this.input.setDefaultCursor("grabbing");
      this.round.drag(id, to);
      const view = this.views.get(id)!;
      if (this.round.pup(id).dangles !== undefined) return;
      view.dragTo(this.round.at(id));
      view.setPlaced(true);
      this.growLinks(id);
    });
    const drop = (p: Phaser.Input.Pointer) => {
      if (this.drag?.pointer !== p.id) return;
      const { id, moved, move, before } = this.drag;
      this.drag = null;
      this.input.setDefaultCursor("default");
      this.views.get(id)!.setDepth(6);
      this.views.get(id)!.teeter(0);
      if (move && !move.problem) return this.go(id, move, before!);
      if (move) this.views.get(id)!.struggle();
      if (moved) this.round.drop();
      else this.round.release(id);
      if (!moved) this.tellWhy(id);
      this.catchUp(id);
      if (this.round.status === "playing") this.launcher.pause(false);
    };
    this.input.on("pointerup", drop);
    this.input.on("pointerupoutside", drop);
  }

  /** The pup being dragged floated away with its platform. */
  private letGo() {
    this.views.get(this.drag!.id)!.teeter(0);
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

  /** It missed, but never got high: no harm done, it walks back to the lineup to go again. */
  private comeBack(view: PupView, gained: boolean) {
    const next = this.chosen || this.round.queue.some((k) => typeOf(k, this.level).id === this.last);
    this.round.rejoin(view.kind, gained);
    this.lineup.comeBack(view, () => {
      if (!next) this.loadNextPup();
    });
    this.showRoster();
    this.updateCounter();
    // Somebody else can go while it walks. If it is the one to go again, it has to get there first
    if (next) this.time.delayedCall(600, () => this.loadNextPup());
  }

  private miss(view: PupView, whirled: boolean, at: Vec) {
    if (isThing(view.kind)) {
      if (has(view.kind, "goo")) sound.squelch();
      else sound.miss();
      view.destroy();
      this.updateCounter();
      this.time.delayedCall(600, () => this.loadNextPup());
      return;
    }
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
    this.reset?.destroy();
    if (this.bag.open) this.bag.hide();
    const had = totalStars();
    const zones = watchZones();
    const before = shipCrew();
    const pieces = shipParts();
    // Sorts of pup nobody had found until now
    const solved = this.level.puzzle && !this.test && !bestStars(this.level.name);
    const joined = this.test || this.world!.id !== CREW_WORLD ? [] : [...new Set(this.level.goals.filter(({ crew, part }) => crew && !part).map(jobOf))].filter((job) => !before.back(job));
    if (!this.test) {
      recordStars(this.level.name, this.round.stars);
      recordDust(this.level.name, this.round.dust.size);
      countTry(this.level.name, true);
    }
    const fresh = newlyUnlocked(had, totalStars());
    // Only in dev mode can this be the first level won in a zone that is still shut
    const zoneNews = zones().filter(({ world }) => world.id !== this.world?.id);
    const parts = this.level.goals.flatMap(({ part }) => part ?? []);
    if (!this.test) keepParts(parts);
    const now = shipParts();
    const complete = !this.test && parts.length > 0 && now.found >= now.all && pieces.found < now.all;
    const dust = this.test ? 0 : this.round.dust.size + (solved ? PUZZLE_DUST : 0);
    addDust(dust);
    // A light runs along the line to everyone rescued, and each pup starts to cheer as it passes.
    this.wonAt = this.time.now;
    recover([this.lineup.holder, ...this.launcher.crew]);
    this.lineup.feel("party");
    this.launcher.feel("party");
    this.grippers = grippers(this.round);
    if (this.grippers.length) this.time.delayedCall(LINK_GROW, () => sound.grab());
    const paths = this.round.paths();
    const order = new Map(paths.flatMap((path) => path.map((id, i) => [id, i] as const)));
    for (const [id, i] of order) if (!isGoal(id)) this.views.get(id)?.feel("party", i * LIGHT_STEP);
    paths.forEach((path, i) => this.time.delayedCall((path.length - 1) * LIGHT_STEP, () => {
      this.goals[i]!.rescue();
      this.goals[i]!.chirp({ pitch: 1.2 });
    }));
    const arrives = (Math.max(...paths.map((p) => p.length)) - 1) * LIGHT_STEP;
    this.time.delayedCall(arrives, () => sound.win());
    let told = false;
    const tell = () => {
      if (told) return;
      told = true;
      const last = this.world?.entries.at(-1)?.id === entries()[this.index]?.id;
      // What cost a star is for the player to work out
      const note = this.round.stars === 3 && !this.level.puzzle ? ["Everything, with the fewest pups"] : [];
      const found = parts.length > 1 ? `${parts.length} parts found!` : parts.length ? `${PARTS[parts[0]!].name} found!` : "";
      const crew = !this.test && this.world?.id === CREW_WORLD ? shipCrew() : null;
      const reunited = crew && crew.found >= crew.all && before.found < crew.all;
      const lines = [...note, ...(crew ? [`${crew.found} of ${crew.all} of the crew found`] : []), ...(parts.length && !this.test ? [`${now.found} of ${now.all} ship parts`] : []), ...(dust ? [`+${dust} stardust`] : [])];
      onScreen(this, () => this.showPanel(this.test ? "It works!" : found ? found : reunited ? "The whole crew is back!" : last ? `${this.world!.name} rescued!` : crew ? "Crew recovered!" : paths.length > 1 ? "Pups rescued!" : "Pup rescued!", lines.join("\n"), this.round.stars, this.test
        ? ["Keep building", () => this.scene.start("BuilderScene")]
        : complete
        ? ["Take off!", () => this.scene.start("RepairScene")]
        : reunited
        ? ["All aboard!", () => this.scene.start("ReturnScene")]
        : last && this.world!.id === DIVE_WORLD
        ? ["Resurface!", () => this.scene.start("SurfaceScene")]
        : last
        ? ["Zones", () => this.scene.start("MenuScene", { index: true })]
        : ["Next level", () => this.scene.start("GameScene", { index: this.index + 1 })]));
      const news = [...(joined.length ? [`New crew: ${joined.join(" and ")}!${last ? "" : " Ready to help in the next level."}`] : [])];
      if (news.length) onScreen(this, () => label(this, WORLD.WIDTH / 2, 760, news.join("\n"), 22, "#ffd700").setOrigin(0.5, 0).setWordWrapWidth(540).setStroke("#0a0a1e", 5).setDepth(51));
      this.showNews([...zoneNews, ...fresh]);
    };
    this.time.delayedCall(arrives + GLAD, () => {
      this.goHome(() => this.time.delayedCall(500, tell));
      // Nobody has to wait for that
      this.input.once("pointerdown", tell);
    });
  }

  /** Everybody comes back down to the ground: arm in arm to the ladder and down it, or a jump if they aren't linked to it. From high up the crew of the launcher catches them. */
  private goHome(done: () => void) {
    const { round } = this;
    const pieces = round.goalIds.filter((_, i) => !this.goals[i]!.pup);
    const viewOfPup = (id: number) => (isGoal(id) ? this.goals[round.goalIds.indexOf(id)]!.pup! : this.views.get(id)!);
    const ways = waysHome(round, (id) => (pieces.includes(id) ? round.at(id) : where(viewOfPup(id)))).filter(({ id }) => !pieces.includes(id));
    const falling = round.homeward().filter(({ id, linked }) => !linked && !pieces.includes(id));
    const spots = this.lineup.welcome(ways.length + falling.length);
    let away = spots.length;
    // Only those who follow each other hold on
    const train = new Set(ways.map(({ id, after }) => linkKey([id, after])));
    for (const [key, { link }] of this.shown) if (!train.has(key) || link.some((id) => pieces.includes(id))) this.loose.add(key);
    this.released = true;

    const setOff = (id: number, i: number) => {
      const view = viewOfPup(id);
      view.setDepth(6.2 + i * 0.01);
      // What it held on to comes along
      for (const piece of pieces) if (round.neighbours(piece).includes(id)) this.goals[round.goalIds.indexOf(piece)]!.carry?.(view);
      if (i % 2 === 0) view.chirp({ pitch: 1.15, volume: 0.35 });
    };
    const arrive = (view: PupView, i: number) => {
      const spot = spots[i]!;
      view.standOn(GROUND);
      view.moveTo(view.x, FLOOR);
      sound.land();
      const walk = Math.max(200, Math.abs(spot.x - view.x) * HOME.WALK);
      view.walkTo(spot, GROUND, 1000 / 85 / HOME.WALK);
      this.time.delayedCall(walk, () => {
        view.feel("party");
        finish();
      });
    };
    const finish = () => void (--away || done());

    ways.forEach(({ id, after, path, ladder, wait }, i) => {
      const view = viewOfPup(id);
      const long = lengthOf(path);
      const from = Math.min(ladder, long);
      const stops = path.slice(1).map((_, n) => lengthOf(path.slice(0, n + 2)));
      let on = false;
      this.time.delayedCall(wait * HOME.PACE, () => {
        setOff(id, i);
        view.pulled();
        const at = { far: 0 };
        this.tweens.add({ targets: at, far: long, duration: Math.max(1, long * HOME.PACE), onUpdate: () => {
          const to = placeOn(path, at.far);
          if (at.far < from) {
            // A little jump over every gap
            const n = stops.findIndex((d) => at.far < d);
            const [a, b] = [n ? stops[n - 1]! : 0, stops[n]!];
            return view.moveTo(to.x, to.y - Math.sin(((at.far - a) / (b - a)) * Math.PI) * Math.min(12, (b - a) / 5));
          }
          if (!on) {
            on = true;
            // It takes all its arms to climb
            this.loose.add(linkKey([id, after]));
            this.left.add(id);
            view.landed();
          }
          view.stand({ type: "rope", x: to.x, y: to.y, height: 60 });
          view.dragTo(to);
        }, onComplete: () => {
          this.loose.add(linkKey([id, after]));
          this.left.add(id);
          view.landed();
          arrive(view, i);
        } });
      });
    });

    const leaps = falling.map(({ id }) => leapOf(round, id, where(viewOfPup(id))));
    const low = leaps.filter(({ high }) => !high);
    // From one side to the other, so those who catch them don't go back and forth
    const high = leaps.filter((l) => l.high).sort((a, b) => b.x - a.x);
    const gravity = JUMP.GRAVITY * (this.level.space ? FLIGHT.MOON_FALL : 1);
    low.forEach(({ id, edge, side, x, up }, n) => {
      const view = viewOfPup(id);
      this.time.delayedCall(n * HOME.APART, () => {
        setOff(id, ways.length + n);
        this.time.delayedCall(view.walkTo(edge, round.surfaces[round.pup(id).surface]!, HOME.HURRY), () => {
          view.look(side > 0 ? 0 : Math.PI);
          view.jumpTo({ x, y: FLOOR }, { up, gravity }, () => arrive(view, ways.length + n));
        });
      });
    });
    if (!high.length) return;

    away++;
    for (const { id, edge, side } of high) {
      const view = viewOfPup(id);
      view.calm();
      this.time.delayedCall(view.walkTo(edge, round.surfaces[round.pup(id).surface]!), () => view.dither(side));
    }
    this.launcher.dismiss();
    const crew = new Catchers(this, this.launcher.crew);
    const next = (n: number) => {
      const leap = high[n];
      if (!leap) return crew.disband(() => {
        this.launcher.resume();
        this.launcher.feel("cheer");
        finish();
      });
      const view = viewOfPup(leap.id);
      const i = ways.length + low.length + n;
      crew.goTo(leap.x, () => {
        setOff(leap.id, i);
        view.jumpTo(crew.top, { up: leap.up, gravity }, () => crew.catch(view, () => {
          // Off on the side where the others are, if there is room
          const [left, right] = sidesOf(this.level);
          const way = (spots[i]!.x > view.x ? view.x + HOME.OFF < right - 10 : view.x - HOME.OFF < left + 10) ? 1 : -1;
          view.jumpTo({ x: view.x + way * HOME.OFF, y: FLOOR }, { slump: false, up: 30, gravity }, () => arrive(view, i));
          this.time.delayedCall(600, () => next(n + 1));
        }));
      });
    };
    next(0);
  }

  /** Nobody left to launch, but dragging might still close the gap, so don't end it: a line of text, and a small button to start over. */
  private showReset() {
    if (this.reset) return;
    this.reset = onScreen(this, () => button(this, KIT.x, KIT.y + 54, 90, 44, "Reset", () => this.restart())).setDepth(59);
    this.flash(this.level.puzzle ? "That was the last pup. Drag pups to finish, undo or reset." : "Out of Pups to launch. Drag pups, use your kit or reset.", 6000);
    if (this.movable) return;
    sound.fail();
    if (!this.counted && !this.test) countTry(this.level.name);
    this.counted = true;
    despair([this.lineup.holder, ...this.launcher.crew]);
  }

  /** Puzzles: some pup can still get to another surface, so there may be a way yet. */
  private get movable(): boolean {
    return this.level.puzzle === true && allMoves(this.round).length > 0;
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

    for (let i = 0; i < 3; i++) {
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
    button(this, 56, 34, 92, 44, this.test ? "Builder" : "Back", () => this.scene.start(this.test ? "BuilderScene" : "MenuScene")).setDepth(30);
    const cog = button(this, COG.x, COG.y, 42, 44, "", () => this.openSettings()).setDepth(30);
    const teeth = this.add.graphics();
    drawCog(teeth, 0, 0, 14);
    cog.addAt(teeth, 1);
    label(this, WORLD.WIDTH / 2, 34, this.test ? this.level.name || "New level" : `${this.world!.entries.findIndex(({ id }) => id === entries()[this.index]!.id) + 1}. ${this.level.name}`, 25, "#e8f7cf").setDepth(30);
    drawHelmet(this.add.graphics().setDepth(30), 30, 87, 14, true);
    this.counter = label(this, 52, 88, "", 27, "#ffb27a").setOrigin(0, 0.5).setDepth(30);
    this.updateCounter();
    if (this.level.bubble) this.timer = label(this, toScreen(this, this.level.goals[0]!).x, toScreen(this, this.level.goals[0]!).y - 78, "", 22, "#dff4ff").setDepth(30);
    this.clock = label(this, WORLD.WIDTH / 2, this.types.length > 1 ? 284 : 234, "", 21, "#a9e8ff").setDepth(30);
    this.dustText = dustLabel(this, 222, 88, "", 22).setDepth(30).getData("text") as Phaser.GameObjects.Text;
    this.showDust();
    const had = new Set(ITEMS.flatMap(({ id }) => (discovered(id) ? [id] : [])));
    const gift = this.resumed || this.test || this.level.puzzle ? null : claimGift(this.level.name);
    if (gift && !had.has(gift)) this.present = gift;
    else if (gift) {
      this.flash(`A present for trying again: ${item(gift).name}. It is in your kit.`, 6000);
      sound.buy();
    }
    this.drawHint();
    this.launcher.trace = tracing();
    const flipTrace = () => {
      setTracing(!tracing());
      this.launcher.setTrace(tracing());
    };
    this.bag = new Bag(this, () => (this.trying ? item(this.trying).boost : undefined), (it) => this.use(it), (open) => {
      this.launcher.pause(open || this.placing !== null || this.round.status !== "playing");
      this.drawKit();
    }, flipTrace);
    this.drawKit();
    this.input.keyboard?.on("keydown-K", () => this.openKit());
    this.input.keyboard?.on("keydown-T", flipTrace);
    if (this.input.keyboard) {
      const key = (k: string) => this.input.keyboard!.addKey(k, false);
      this.keys = { left: [key("LEFT"), key("A")], right: [key("RIGHT"), key("D")] };
    }
  }

  /** What the hint still costs. The first level has the only free one, as nobody has stardust yet. */
  private get hintPrice(): number {
    return this.test || this.index === 0 || hasHint(this.level.name) ? 0 : HINT_PRICE;
  }

  private drawHint() {
    this.hintButton?.destroy();
    this.hintButton = null;
    if (!this.level.hint) return;
    const price = this.hintPrice;
    this.hintButton = onScreen(this, () => {
      const made = button(this, HINT.x, HINT.y, 116, 44, price ? `Hint ${price}` : "Hint", () => this.askHint()).setDepth(30);
      if (!price) return made;
      const words = (made.getData("caption") as Phaser.GameObjects.Text).setX(-13);
      const speck = this.add.graphics();
      drawSpeck(speck, words.width / 2 + 4, 0, 8);
      return made.addAt(speck, 1) as Phaser.GameObjects.Container;
    });
  }

  private askHint() {
    if (this.busy || this.round.status !== "playing" || this.drag || this.launcher.aiming) return;
    if (!this.hintPrice) return this.flash(this.level.hint!, 0);
    this.hideCard();
    this.meeting = true;
    this.launcher.pause(true);
    onScreen(this, () => offerHint(this, dust(), (wanted) => {
      this.meeting = false;
      this.launcher.pause(false);
      if (!wanted || !buyHint(this.level.name)) return;
      sound.buy();
      this.drawHint();
      this.flash(this.level.hint!, 0);
    }));
  }

  /** The level waits underneath until the settings are closed. */
  private openSettings() {
    // The trace can be switched there
    this.events.once("resume", () => this.launcher.setTrace(tracing()));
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
  private spot(id: number, other?: number): Vec & { color: number; skin?: number; girth?: number; at: Vec; under: Vec } {
    if (id === ORIGIN && this.level.ladder && other !== undefined) {
      const rung = this.round.rung(this.spot(other).at);
      return { ...rung, at: rung, under: rung, color: COLORS.ORIGIN };
    }
    if (id === ORIGIN) return { ...this.lineup.front, at: this.round.at(id) };
    if (isGoal(id)) {
      const goal = this.goals[this.round.goalIds.indexOf(id)]!;
      return { ...goal.torso, at: this.round.at(id), under: goal.under, girth: goal.pup?.girth };
    }
    const v = this.views.get(id)!;
    return { ...v.torso, at: where(v), under: v.under, color: v.color, skin: v.skin, girth: v.girth };
  }

  /**
   * A circle round every pup and the lineup shows how far it can link: land inside
   * one and you're linked. While aiming, a small ring shows where the pup touches down.
   */
  private drawReach() {
    const g = this.reach;
    g.clear();
    this.tip.setVisible(false);
    if (this.round.status !== "playing") return;

    const fromOrigin = this.round.group(ORIGIN);
    const { goalIds } = this.round;
    const fromGoal = new Set(goalIds.flatMap((id) => [...this.round.group(id)]));
    const { ladder } = this.level;
    if (LADDER_REACH && ladder) for (const { x, y } of (this.rim ??= reachOfLadder(ladder))) g.fillStyle(COLORS.ORIGIN, 0.4).fillCircle(x, y, 1);
    for (const id of new Set([...(ladder ? [] : [ORIGIN]), ...goalIds, ...this.views.keys()])) {
      const p = id === ORIGIN ? this.level.origin : this.spot(id);
      const color = fromOrigin.has(id) ? COLORS.ORIGIN : fromGoal.has(id) ? COLORS.GOAL : 0xb8c4ff;
      const reach = this.round.reachOf(id);
      g.fillStyle(color, 0.05).fillCircle(p.x, p.y, reach);
      g.lineStyle(1.5, color, 0.3).strokeCircle(p.x, p.y, reach);
    }

    // Where the pup in the sling will touch down. What comes of that is for the player to work out
    const { target } = this.launcher;
    if (target) g.lineStyle(2.5, 0xffffff, 0.9).strokeCircle(target.x, target.y, 13);
  }

  /** Puzzles: where the pup being dragged would go, how, and who helps, or why it can't. */
  private drawMove(time: number) {
    const { drag } = this;
    if (!drag?.moved || !drag.before) return;
    drag.move = moveNear(this.round, drag.id, drag.to) ?? overEdge(this.round, drag.id, drag.to);
    const edge = teeters(this.round, drag.id, drag.to);
    // Letting go does what is shown, but only once the pointer is where that ends up
    if (edge) drag.move = drag.move && !drag.move.problem ? edge.move : null;
    const move = edge?.move ?? drag.move;
    // Pulling down on a hanging pup asks for the same as the arrow under it
    const why = move || drag.to.y < this.round.at(drag.id).y + PUP.RADIUS ? null : whyStays(this.round, drag.id);
    if (why) this.showTip(why, this.round.at(drag.id), "#ff8a96");
    if (this.decide(move, edge) || !move) return;
    const { at, path, friends, friend, problem } = move;
    const g = this.reach;
    const color = problem ? 0xff5566 : COLORS.STAR;
    path.slice(1).forEach((b, i) => {
      const a = path[i]!;
      const long = dist(a, b);
      for (let d = (time / 40) % 10; d < long; d += 10) g.fillStyle(color, 0.9).fillCircle(a.x + ((b.x - a.x) * d) / long, a.y + ((b.y - a.y) * d) / long, 1.8);
    });
    g.fillStyle(color, 0.25).fillCircle(at.x, at.y, 13).lineStyle(2.5, color, 0.9).strokeCircle(at.x, at.y, 13);
    // Thin, so that it doesn't look like the ring that fills
    g.lineStyle(1.5, color, 0.6);
    if (!problem) for (const n of [...friends, ...(friend ? [friend.id] : [])]) g.strokeCircle(this.round.at(n).x, this.round.at(n).y, 17);
    if (problem) this.showTip(problem, at, "#ff8a96");
  }

  /**
   * Puzzles: a dragged pup held somewhere it can go makes up its mind, whichever way it gets there: a ring fills round it
   * while it leans over, and then it goes. Pulling it back in time empties the ring. True once it is off.
   */
  private decide(move: Move | null, edge: { side: number; close: number } | null): boolean {
    const drag = this.drag!;
    const { id } = drag;
    const view = this.views.get(id)!;
    if (!move || move.problem) {
      drag.mind = null;
      view.teeter(0);
      return false;
    }
    const side = edge?.side ?? (move.at.x < this.round.at(id).x ? -1 : 1);
    const to = edge ? `edge ${side}` : `${move.kind} ${move.surface}`;
    if (drag.mind?.to !== to) {
      drag.mind = { to, since: this.time.now };
      view.chirp({ pitch: 1.35 });
    }
    // Over an edge it also depends on how far it is pulled
    const full = Math.min(edge?.close ?? 1, (this.time.now - drag.mind.since) / MOVES.DECIDE);
    if (full >= 1) {
      const { before } = drag;
      this.drag = null;
      this.input.setDefaultCursor("default");
      view.setDepth(6);
      view.teeter(0);
      this.go(id, move, before!);
      return true;
    }
    // Only on its feet can it lean
    const { surface, dangles } = this.round.pup(id);
    const stands = dangles === undefined && !hangs(this.round.surfaces[surface]!);
    view.teeter(stands ? side * Math.max(0.15, full) * (edge ? 1 : 0.5) : 0);
    const { x, y } = view.torso;
    const from = -Math.PI / 2;
    this.reach.lineStyle(4, 0x17174a, 0.7).strokeCircle(x, y, 23);
    this.reach.lineStyle(4, COLORS.STAR).beginPath().arc(x, y, 23, from, from + side * full * Math.PI * 2, side < 0).strokePath();
    return false;
  }

  /** Puzzles: an arrow under each hanging pup lets go of it. It is grey if there is nothing to land on. */
  private drawArrows(time: number) {
    const g = this.arrows.clear();
    if (this.round.status !== "playing" || this.going) return;
    // Over everyone who can be picked, while the launcher is empty
    if (this.choosing) this.lineup.spots.forEach(({ x, y }, i) => {
      const tip = y - 20 + Math.sin(time / 200 - i * 0.7) * 3;
      g.fillStyle(COLORS.STAR).fillTriangle(x - 5, tip - 8, x + 5, tip - 8, x, tip);
    });
    for (const { id } of this.hanging()) {
      const { x, y } = this.arrowOf(id);
      const move = fall(this.round, id);
      const ready = move !== null && !move.problem;
      const bob = ready ? Math.sin(time / 180) * 2 : 0;
      g.fillStyle(0x17174a, 0.92).fillCircle(x, y, ARROW).lineStyle(2, ready ? COLORS.STAR : 0x6a70a0).strokeCircle(x, y, ARROW);
      g.fillStyle(ready ? 0xffffff : 0x6a70a0);
      g.fillRect(x - 1.6, y - 6 + bob, 3.2, 6).fillTriangle(x - 5.5, y - 0.5 + bob, x + 5.5, y - 0.5 + bob, x, y + 6.5 + bob);
    }
  }

  private hanging() {
    return this.released ? [] : this.round.pups.filter((p) => p.dangles !== undefined);
  }

  private arrowOf(id: number): Vec {
    const { x, y } = this.views.get(id)!;
    return { x, y: y + 33 };
  }

  /** The hanging pup whose arrow is under a pointer, if any. */
  private arrowUnder(p: Phaser.Input.Pointer): number | null {
    if (this.flying || this.busy || this.drag || this.round.status !== "playing") return null;
    const at = pointerIn(this, p);
    return this.hanging().find(({ id }) => dist(at, this.arrowOf(id)) < Math.min(ARROW + (p.wasTouch ? 8 : 3), dist(at, this.views.get(id)!)))?.id ?? null;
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
    // Lifting and holding takes two tentacles, and the other one's own are busy
    const holds = [...this.hanging().filter(({ id }) => id !== this.lift?.id).map(({ id, dangles }) => ({ id, by: [dangles!] })), ...(this.lift ? [this.lift] : [])];
    const grips = new Grips();
    for (const { id, by } of holds) for (const n of by) {
      drawHold(g, { ...this.spot(n), thick: 3.6 }, { ...this.spot(id), thick: 3.6 }, time, this.round.stage);
      grips.take(n, this.spot(id), 2);
    }
    for (const { link, from } of this.shown.values()) {
      // Being able to get to the ladder is enough, nobody holds on to it. The place where it can lights up
      if (this.level.ladder && link.includes(ORIGIN)) {
        const id = link.find((n) => n !== ORIGIN)!;
        if (now > from && !this.left.has(id)) {
          const { x, y } = this.spot(ORIGIN, id);
          // Only when it is time to go home, and there is a gap that the others need an arm across
          if (this.wonAt !== null && this.grippers.includes(id)) {
            const [pup, rung] = [this.spot(id, ORIGIN), this.spot(ORIGIN, id)];
            drawLink(g, { ...pup, thick: 3.4 }, { ...rung, thick: 3.4 }, { meet: 1, age: now - this.wonAt, time, beat: id * 700, stage: this.released ? undefined : this.round.stage });
            grips.take(id, rung);
          }
          const lit = Math.min(1, (now - from) / LINK_GROW);
          g.fillStyle(COLORS.ORIGIN, 0.16 * lit).fillCircle(x, y, 15).fillStyle(COLORS.ORIGIN, 0.9 * lit).fillCircle(x, y, 3.2);
        }
        continue;
      }
      if (now <= from || this.loose.has(linkKey(link)) || holds.some(({ id, by }) => link.includes(id) && by.some((n) => link.includes(n)))) continue;
      const [a, b] = [this.spot(link[0], link[1]), this.spot(link[1], link[0])];
      const arm = (id: number) => this.goals[this.round.goalIds.indexOf(id)]!.arm;
      const meet = isGoal(link[0]) ? arm(link[0]) : isGoal(link[1]) ? 1 - arm(link[1]) : 0.5;
      drawLink(g, { ...a, thick: isGoal(link[0]) ? 3 : 3.4 }, { ...b, thick: isGoal(link[1]) ? 3 : 3.4 }, { meet, age: now - from, time, beat: link[0] * 700 + link[1] * 1100, stage: this.released ? undefined : this.round.stage });
      if (meet > 0) grips.take(link[0], b);
      if (meet < 1) grips.take(link[1], a);
    }
    for (const [id, view] of this.views) grips.show(id, view);
    this.round.goalIds.forEach((id, i) => {
      const { pup } = this.goals[i]!;
      if (pup) grips.show(id, pup);
    });

    if (this.wonAt === null) return;
    const along = (now - this.wonAt) / LIGHT_STEP;
    const i = Math.floor(along);
    for (const path of this.round.paths()) {
      if (i >= path.length - 1) continue;
      const [a, b] = [this.spot(path[i]!, path[i + 1]), this.spot(path[i + 1]!, path[i])];
      const x = a.x + (b.x - a.x) * (along - i);
      const y = a.y + (b.y - a.y) * (along - i);
      g.fillStyle(0xffffff, 0.35).fillCircle(x, y, 20);
      g.fillStyle(0xffffff).fillCircle(x, y, 9);
    }
  }
}

/** How long everybody is glad before they set off for home, in ms. */
const GLAD = 650;
/** The way home: ms for each pixel to the ladder and down it, between two who jump, and on the ground. How much faster than a walk they go to the edge, and how far next to those who caught them they get off. */
const HOME = { PACE: 9.5, APART: 750, WALK: 6, HURRY: 1.6, OFF: 78 };

/** How big the arrow under a hanging pup is. */
const ARROW = 12;

/** Only the position of something. */
const where = ({ x, y }: Vec): Vec => ({ x, y });

/** A slimy box round 0,0 for messages. */
function panel(g: Phaser.GameObjects.Graphics, w: number, h: number) {
  goop(g, { x: -w / 2 + 12, y: h / 2 - 3, length: w - 24, color: COLORS.SLIME, longest: 34, seed: w, gap: 34 });
  g.fillStyle(0x17174a, 0.97).fillRoundedRect(-w / 2, -h / 2, w, h, 20);
  g.lineStyle(4, COLORS.SLIME).strokeRoundedRect(-w / 2, -h / 2, w, h, 20);
}
