# Space Pups

Launch tentacled alien pups from the bottom of the screen and link neighbour to neighbour, from the lineup up to every sleeping pup (or, in Baja Blastoff, every lost piece of the ship), before the helmets run out. The screen is tall and narrow (600 x 1100), made for a phone held upright.

**Design principle: space pups do not die, and there is no violence.** Every pup is always in the lineup, in flight, holding on somewhere or sitting dizzy next to the lineup. A miss lands on the ground, sits there with swirly eyes for a moment and slowly walks over to the other dizzy ones at the end of the lineup, a black hole gives a dizzy bubble ride down to them, and a crumbling platform means the same. `test/rules.test.ts` counts the pups on every level. New mechanics must keep to this. It guides the design and is not shown in the game.

Pups need a helmet to launch, so helmets are what runs out. A crew of pups hauls back a sling that points at the pointer. Press anywhere, pull back and let go: the pup flies the opposite way to the pull, and a longer pull flies further. Let go without pulling to cancel. A pull that starts low on the screen reaches full power sooner, so there is always room for it. One pup waits in the lineup for each helmet left, next to the one that holds the first link. Every pup links to neighbours inside its circle. Sleeping pups link only to rescuers, never to each other, and all of them must be linked at once. Platforms can be passed from below. Anything pink is springy: walls and the cushions down the sides of the screen bounce pups back.

Landed pups walk along whatever they landed on until they can link. On vines and ropes they grab hold wherever they touch one, and climb up or down. Drag one to put it somewhere yourself (a pin shows it will stay), and tap it to let it move on its own again. Goo holds pups still, ice makes them slide, heavy rocks and black holes bend their flight.

Also in the levels: drifting and crumbling platforms, trampolines, wormholes, tickle beams and comets that make links let go, buttons and doors, gusts, magnets that pull pups with a matching collar, special pups (long-armed, heavy, sticky, splitting, rocket, and babies, which fly far and bounce a lot but have short arms), helpers to wake on the way (their Zs are blue, and those of the pups to rescue are pink), and a bubble timer that only ever costs a star.

Stardust floats in every level. Flying pups pick it up, and winning banks it. It buys one-time items in the shop or straight from the bag (B): strap-on rocket, mega pup, goo boots, parasail, rewind, pick-me-up (revives every dizzy pup), time freeze, star bridge and big hug. Everyone starts with one of each, and running out of helmets three times on a level earns a present. Stars unlock what lasts: the landing trace after level 10, steerable helmets, a spare helmet and outfits. Every level can be won without any of it.

Levels are grouped into worlds, each with its own look, colours, theme and background sound: space, jungle, desert, ocean and retro (no levels yet). The theme plays on the world's page of the menu, and the quiet background sound during its levels.

Every pup has its own voice, a short wet chirp. It chirps when it launches, lands, misses or is picked up, and the pup it links to answers.

Tap anything in a level, such as ice, a wall or a wormhole, and a card says what it is. The words are in `src/core/explain.ts`.

The Trace button (or T) shows or hides exactly where a pup will land and whether it will link.

    npm install
    npm run dev           # play at http://localhost:5173
    npm test              # rules, level files and saving from the builder
    npm run check-levels  # proves every level can be won; run after editing levels
    node tools/check-levels.ts --upgraded  # the same with a spare helmet
    npm run build         # static site in dist/

- `src/core/`: rules, flight and levels, with no rendering. Tuning is in `rules.ts`.
- `levels/`: every level and world, as JSON (see below).
- `src/builder/`: the level builder.
- `src/core/shop.ts`: items, prices, star unlocks and presents. `src/core/dust.ts`: where stardust floats, worked out from launches that land.
- `src/scenes/`, `src/view/`: Phaser screens, art, sound and saved progress.
- `src/view/goo.ts`: dripping slime. The lettering is Creepster (open licence, bundled), used from 19 px up; smaller text is plain.
- `src/view/music.ts`: the theme and ambience, made up as they play. `src/view/songs.ts` has the themes of the other worlds, and `src/view/synth.ts` the instruments. Each look has one `theme` and one background track. To give one level its own, add a track there and put its name in the level's `music`.
- `src/view/chirp.ts`: the pups' voices. Most pups gurgle, babies squish, and every miss gets a sad gurgle. `droplet` and `gulp` are kept for kinds of pup still to come: give one to a kind in `chirpOf`.
- `src/view/nyan.ts`: the rainbow-ringed planet, the slowly turning cat with a toast body and the saucer behind Deep Space Nyan. A look's `fade` dims them behind levels, and on the menu the saucer and the planet keep to the left of the level list.
- `src/view/saucer.ts`: the flying saucer itself, whole with pups inside, and the parts of it that the crashed one shares.
- `src/view/crash.ts`: the crashed flying saucer in the desert, and the pups repairing it.
- `src/core/parts.ts`, `src/view/parts.ts`: the pieces of the ship to collect in Baja Blastoff, and how they are drawn. Found ones go back on the wreck. A goal in a level file with a `part`, such as `{ "x": 300, "y": 417, "part": "engine" }`, is one of these and not a sleeping pup.
- `src/scenes/StoryScene.ts`: the crash cutscene, shown before the first level played in Baja Blastoff, and the take-off once every part is found. Both are told without words, and a tap pauses them.
- `src/view/looks.ts`: what each world looks like. Add an entry to `LOOKS` for a new kind of place, and the builder offers it.
- To lock levels until the one before is won, set `ALL_OPEN` to false in `src/scenes/MenuScene.ts`.
- `tools/winning-shots.ts`: prints launches (tick, aim, pull) that win a level.
- `prototype-march-2026/`: the original one-level prototype, for reference.

## Making levels

Press Level builder at the bottom of the menu. Pick something to add and tap where it goes, drag things to move them, and drag the white dots to resize or aim them. Everything about the selected thing and the level itself is in the panel. Play it tries the level straight away, and "Can it be won?" has the computer look for a way to win and suggests how many helmets to give.

- **Save** keeps a level in that browser, where it shows in the menu marked "mine". It never changes the game for anyone else.
- **Save to project files** shows only with `npm run dev`. It writes `levels/<world>/<level>.json` and puts the level in `levels/worlds.json`, so it is in the next build.
- **JSON** copies a level out, or loads one that is pasted in.

`levels/worlds.json` lists the worlds in order, each with its `id`, `name`, `look` and the order of its `levels`. A level is one file:

    {
      "name": "First Steps",
      "helmets": 8,          // how many can launch
      "par": 4,              // helmets for three stars
      "goals": [{ "x": 300, "y": 417 }],
      "surfaces": [{ "type": "platform", "x": 300, "y": 460, "width": 150, "height": 20 }]
    }

(Real files have no comments.) Everything else is optional: `hint`, `gravity`, `gust`, `bubble`, `specials`, `colors`, `holes`, `wormholes`, `beams`, `comets`, `magnets`, `sleepers`, `music`. The full list with notes is `LevelData` in `src/core/types.ts`, and `src/core/levelFile.ts` checks files. The launcher is the same on every level, so files leave it out. A `vine` or `rope` surface has a `height` and no `width`; `x` and `y` are its middle. Levels saved before the launcher was shortened still open: `modernise` in `levelFile.ts` moves them down to match.

`dist/` is static, uses relative paths and takes touch input, so an iOS app can wrap it in a web view later (Capacitor, for example).

## iPhone app

The iPhone app is the same game wrapped with [Capacitor](https://capacitorjs.com), with the bundle ID `com.cuddlefish.spacepups`. Its Xcode project is in `ios/`, and its settings are in `capacitor.config.ts`.

- `npm run ios` builds the game, copies it into the app and opens Xcode. Do this after every change, because the app holds its own copy of the game.
- Progress is saved in the app's own settings as well as the web view's (`src/view/native.ts`), since iOS may clear the latter.
- `python3 tools/icon/draw.py` draws the icon and the launch picture.
- `src/view/quick.ts` swaps Phaser's slow way of filling circles and rounded boxes for a quick one. Without it, a level takes four or five times as long to draw.
