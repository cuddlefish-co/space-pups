# Space Pups

Launch tentacled alien pups from the bottom of the screen and link neighbour to neighbour, from the lineup up to every lost or sleeping pup (or, in Baja Blastoff, every lost piece of the ship), before the helmets run out. The screen is tall and narrow (600 x 1100), made for a phone held upright.

**Design principle: space pups do not die, and there is no violence.** Every pup is always in the lineup, in flight, holding on somewhere or sitting dizzy next to the lineup. A miss lands on the ground, sits there with swirly eyes for a moment and slowly walks over to the other dizzy ones at the end of the lineup, a black hole gives a dizzy bubble ride down to them, and a crumbling platform means the same. `test/rules.test.ts` counts the pups on every level. New mechanics must keep to this. It guides the design and is not shown in the game.

**One new thing at a time.** A level brings in at most one new type of pup, which a test checks. A level that introduces something shows one of it, on its own, with an easy way past. Later levels can add more of it and mix it with the rest.

**Use the whole height.** The highest goal of a level sits about 70% of the way up the screen, just under the buttons and the hint. Narrower `sides` bring a level closer.

Pups need a helmet to launch, so helmets are what runs out. A crew of pups works a launcher that points at the pointer. It looks different in each world: a magnetic rail with a capsule in Deep Space Nyan, a wooden sling with vines in the Goo Jungle, two cactuses bent over by a rope in Baja, coral and kelp in the Slimy Sea and neon in Retro (`src/view/slings.ts`; a look in `looks.ts` names its `sling`). Press anywhere, pull back and let go: the pup flies the opposite way to the pull, and a longer pull flies further. Let go without pulling to cancel. A pull that starts low on the screen reaches full power sooner, so there is always room for it. One pup waits in the lineup for each helmet left, next to the one that holds the first link. Every pup links to neighbours inside its circle, up to 66 from body to body, so no tentacle gets much longer than the ones a pup stands on (`REACH` in `src/core/rules.ts`). Pieces of the ship can't reach out, so a pup has to get closer to those. In Deep Space Nyan the pups to rescue are lost: awake, in helmets, and able to walk over to link or be dragged like any other (`space` in `LevelData`, on for worlds with the space look). Everyone there wears a helmet all the time, with any hat on top. In the other worlds they sleep where they are. Pups to rescue link only to rescuers, never to each other, and all of them must be linked at once. Platforms can be passed from below. Anything pink is springy: walls and the cushions down the sides of the screen bounce pups back.

Landed pups walk along whatever they landed on until they can link. On vines and ropes they grab hold wherever they touch one, and climb up or down. Drag one to put it somewhere yourself (a pin shows it will stay), and tap it to let it move on its own again. Goo holds pups still, ice makes them slide, heavy rocks and black holes bend their flight.

A level with more than one type of pup counts what is left of each at the top. Tapping one there, or one waiting in line, puts it next. A type nobody has met yet is introduced on a card first (`src/core/pupTypes.ts`, `src/view/Roster.ts`, `src/view/NewPups.ts`).

Also in the levels: drifting and crumbling platforms, trampolines, wormholes, tickle beams and comets that make links let go, buttons and doors, gusts, magnets that pull pups of the same colour, special pups (long-armed, heavy, sticky, splitting, rocket, and babies, which fly far and bounce a lot but have short arms), helpers to wake on the way (their Zs are blue, and those of the pups to rescue are pink), and a bubble timer that only ever costs a star.

Stardust floats in every level. Flying pups pick it up, and winning banks it. It buys one-time items in the shop or straight from the kit (K): strap-on rocket, mega pup, goo boots, parasail, rewind, pick-me-up (revives every dizzy pup), time freeze, star bridge and big hug (links stretch further for the rest of the level). The kit is empty to begin with. Each item is hidden in a parcel in one level of the first act (`find` in its file), and can only be bought once it has been found. A new one is shown in a popup that stays until it is closed, or tapped to open the kit (`src/view/FoundItem.ts`). The kit has a tab for single-use items and one for permanent upgrades. Running out of helmets three times on a level earns a present. Stars unlock what lasts: the landing trace after the first act, steerable helmets, and a spare helmet. They also bring outfits into the shop, which cost stardust. The shop leaves out items and outfits that haven't turned up yet. Every level can be won without any of it.

Winning is worth one star, picking up all the stardust and the item another, and using the fewest pups the third. That number is `par` in the level's file. `npm run perfect` works it out for every level and keeps a way to do it in `levels/perfect.json`, which the tests play through. Run it after changing a level. The win panel shows the stars but never says what cost one: that is for the player to work out.

In space pups come down at half the usual speed (`MOON_FALL` in `src/core/rules.ts`), because the first act is on the moon. After changing it, run `npm run perfect`.

Every face a pup can make is in `FACES` in `src/view/faces.ts`, in families, with what it means and where it is seen. The gallery has a page of them.

How pups take something badly is in `REACTIONS` in `src/view/reactions.ts`: covering their faces, and swirly eyes, each with a note on what it stands for. When nobody is left to launch, the pups on the ground do one or the other.

What items are hidden in depends on the act: `BOXES` in `src/view/boxes.ts` lists every kind, and an act's look names the one it uses.

In Deep Space Nyan each lost pup has a job (`crew` on a goal). The first time a sort of pup is found, the next level has to have some in its `specials`, or magnets, and the tests check that.

Levels are grouped into worlds, which the player sees as Acts and plays in order, a level opening once the one before it is won. Each has its own look, colours, theme and background sound: space, desert, ocean, retro (no levels yet) and jungle. The game opens on a list of the worlds. They open in order: two thirds of a world's levels have to be won before the next one opens (`OPEN_AFTER` in `src/view/library.ts`), worlds without levels are passed over, and a world someone has already played stays open. The theme plays on the world's page of the menu, and the quiet background sound during its levels.

Every pup has its own voice, a short wet chirp. It chirps when it launches, lands, misses or is picked up, and the pup it links to answers.

Tap anything in a level, such as ice, a wall or a wormhole, and a card says what it is. The words are in `src/core/explain.ts`.

The landing trace, switched on and off in the kit (or with T), shows exactly where a pup will land and whether it will link.

    npm install
    npm run dev           # play at http://localhost:5173
    npm test              # rules, level files and saving from the builder
    npm run check-levels  # proves every level can be won; run after editing levels
    node tools/check-levels.ts --upgraded  # the same with a spare helmet
    npm run build         # static site in dist/, for players: what the App Store gets
    npm run build:site    # everything npm run dev has, for the website
    npm run build:test    # the same with every level open, for testing

- `src/core/`: rules, flight and levels, with no rendering. Tuning is in `rules.ts`.
- `levels/`: every level and world, as JSON (see below).
- `src/builder/`: the level builder.
- `src/gallery/`: a page with every asset, sound and animation.
- `src/core/shop.ts`: items, prices, star unlocks and presents. `src/core/dust.ts`: where stardust floats, worked out from launches that land.
- `src/scenes/`, `src/view/`: Phaser screens, art, sound and saved progress.
- `src/view/goo.ts`: dripping slime. The lettering is Creepster (open licence, bundled), used from 19 px up; smaller text is plain.
- `src/view/music.ts`: the theme and ambience, made up as they play. `src/view/songs.ts` has the themes of the other worlds, and `src/view/synth.ts` the instruments. Each look has one `theme` and one background track. Baja Blastoff has three songs from the west and northwest of Mexico (`desertNorteno`, `desertBanda` and `desertMariachi`) next to its first one, `desertMachine`. `desertCalabaceado`, `desertNocturne` and `desertProcession` are slower and darker, for a prequel to come, and for now the calabaceado is the one it uses; test versions can play them in the settings (`BAJA_SONGS` in `src/view/testing.ts`). Every new song has a theremin in it (`theremin` in `songs.ts`). To give one level its own, add a track there and put its name in the level's `music`.
- `src/view/chirp.ts`: the pups' voices. Most pups gurgle, babies squish, and every miss gets a sad gurgle. `droplet` and `gulp` are kept for kinds of pup still to come: give one to a kind in `chirpOf`.
- `src/view/nyan.ts`: the rainbow-ringed planet and the slowly turning cat with a toast body, far behind the big ship on the title screen (`drawFlight` in `MenuScene`). Behind levels there is just sky, plus whatever a look draws in `behind` (in Deep Space Nyan the smoking car in a corner, in Baja the crashed ship and its crew, faded and low down).
- `src/view/gear.ts`: the Vulpine Headset, the DB-9000 and the F.O.R.G.E., outfits that are worn under a helmet. The pilots of the big ship wear them too.
- `src/view/stranded.ts`: the big ship's pilots on the moon, for the card and the page of Deep Space Nyan. `COVER` picks which of the `COVERS` the card shows.
- `src/view/saucer.ts`: the flying saucer itself, whole with pups inside, and the parts of it that the crashed one shares.
- `src/view/crash.ts`: the crashed flying saucer in the desert, and the pups repairing it.
- `src/core/parts.ts`, `src/view/parts.ts`: the pieces of the ship to collect in Baja Blastoff, and how they are drawn. Found ones go back on the wreck. A goal in a level file with a `part`, such as `{ "x": 300, "y": 417, "part": "engine" }`, is one of these and not a sleeping pup.
- `src/scenes/Cutscene.ts`: what every cutscene shares. They are told without words or music, and a tap pauses them. `OPENINGS` in `src/view/library.ts` says which one plays the first time a world is opened.
- `src/scenes/ShipScene.ts`: how the big ship hit a car, shown the first time Deep Space Nyan is opened. The lost pups in that world are its crew, counted on the world's page.
- `src/scenes/ReturnScene.ts`: how Deep Space Nyan ends, shown when the last of the crew is found: they climb back into the ship, and a map on the small screen in front of one of the pilots shows where the first saucer came down, near La Paz. `src/view/earth.ts` draws the map.
- `src/scenes/StoryScene.ts`: the crash cutscene, shown before the first level played in Baja Blastoff, from the fall to Earth (`src/view/reentry.ts`) to the faces of the crew.
- `src/scenes/RepairScene.ts`: how Baja Blastoff ends once every part is found: the pieces come back, and the crew repairs the ship by day, by lamplight and under a tarp, until it flies off into the sun. `src/view/repairs.ts` draws the desert at any hour, the workers and their camp.
- `src/scenes/DiveScene.ts`: how the saucer sank to the bottom of a trench and floated away without its crew, shown the first time the Slimy Sea is opened. `src/core/dive.ts` has its timing, which animals it passes and how deep each of them really lives, with sources; a test checks that none is shown at the wrong depth. `src/view/diveShots.ts` draws its pictures, and `src/view/trench.ts` the fall down the trench and what happens at the bottom, with the animals of `src/view/seaLife.ts`, the crew and saucer of `src/view/diver.ts` and the water of `src/view/sea.ts`.
- `src/view/bigShip.ts`: the interstellar ship, the roadster (whole and wrecked), fire and the moon.
- `src/view/looks.ts`: what each world looks like. Add an entry to `LOOKS` for a new kind of place, and the builder offers it.
- `tools/winning-shots.ts`: prints launches (tick, aim, pull) that win a level.
- `prototype-march-2026/`: the original one-level prototype, for reference.

## Making levels

With `npm run dev`, on the website and in what `npm run build:test` makes, every act and level can be played without winning the ones before. "Play any level" in the settings switches that off, to see the game as players do. `npm run build`, for the App Store, has neither (`src/view/testing.ts`). The website is made with `npm run build:site`, and has everything `npm run dev` has.

The builder is for making the game, so it is there only with `npm run dev` and on the website, never in the iPhone app. Press Level builder under the list of worlds. Pick something to add and tap where it goes, drag things to move them, and drag the white dots to resize or aim them. Everything about the selected thing and the level itself is in the panel. Play it tries the level straight away, and "Can it be won?" has the computer look for a way to win and suggests how many helmets to give.

The gallery is there only with `npm run dev` and on the website too: press Gallery under the list of worlds, or open http://localhost:5173/#gallery. It shows every kind of pup, animation, level piece, launcher, picture, sound and piece of music, and tapping one shows the code or the level JSON that uses it. New pups, moods, items, ship parts, level pieces, sounds, tracks and looks turn up by themselves; anything else is added in `src/gallery/exhibits.ts`. Animations the game no longer uses, such as the old celebration, are kept there for later.

- **Save** keeps a level in that browser, where it shows in the menu marked "mine". It never changes the game for anyone else.
- **Save to project files** writes `levels/<world>/<level>.json` and puts the level in `levels/worlds.json`, so it is in the next build. Only with `npm run dev`: on the website, levels are saved in the browser.
- **JSON** copies a level out, or loads one that is pasted in.

`levels/worlds.json` lists the worlds in order, each with its `id`, `name`, `look` and the order of its `levels`. A level is one file:

    {
      "name": "First Steps",
      "helmets": 8,          // how many can launch
      "par": 4,              // fewest pups that win it with everything picked up (npm run perfect)
      "goals": [{ "x": 300, "y": 417 }],
      "surfaces": [{ "type": "platform", "x": 300, "y": 460, "width": 150, "height": 14 }]
    }

(Real files have no comments.) Everything else is optional: `hint`, `gravity`, `gust`, `bubble`, `specials`, `colors`, `holes`, `wormholes`, `beams`, `comets`, `magnets`, `sleepers`, `music`, `find`, `sides`. The full list with notes is `LevelData` in `src/core/types.ts`, and `src/core/levelFile.ts` checks files. The launcher is the same on every level, so files leave it out. `sides` such as `[60, 520]` brings the springy sides closer together, and the level is then shown larger to fill the screen (`src/view/screen.ts`). A `vine` or `rope` surface has a `height` and no `width`; `x` and `y` are its middle. Levels saved before the launcher was shortened still open: `modernise` in `levelFile.ts` moves them down to match.

`dist/` is static, uses relative paths and takes touch input, so an iOS app can wrap it in a web view later (Capacitor, for example).

## Puzzle tests

An experiment with planning instead of aiming, behind "Puzzle tests" under the list of acts, with `npm run dev`, on the website and in what `npm run build:test` makes, never in the App Store version. The levels are in `src/puzzle/puzzles.ts` and not in `levels/`, so no act, star or crew count includes them.

- A `pad` works while the right sort of pup sits on it, and moves every piece whose `slides` name its number. A sticky pup on a piece holds it still (`press` in `Round.ts`, `slide` in `Stage.ts`).
- A shot that would miss becomes the closest one that lands (`src/core/assist.ts`), the path always shows, and Undo takes back any number of launches. There is no stardust, kit or stars.
- `node tools/check-puzzles.ts 3` tries every order of pups and every place they can land in the third puzzle, and prints each way that solves it. That takes a few minutes. Run it after changing one.

## iPhone app

The iPhone app is the same game wrapped with [Capacitor](https://capacitorjs.com), with the bundle ID `com.cuddlefish.spacepups`. Its Xcode project is in `ios/`, and its settings are in `capacitor.config.ts`.

- `npm run ios` builds the test version of the game, copies it into the app and opens Xcode. `npm run ios:release` does the same with the version for players: use it for the App Store. Do this after every change, because the app holds its own copy of the game.
- Progress is saved in the app's own settings as well as the web view's (`src/view/native.ts`), since iOS may clear the latter.
- `python3 tools/icon/draw.py` draws the icon and the launch picture.
- `src/view/quick.ts` swaps Phaser's slow way of filling circles and rounded boxes for a quick one. Without it, a level takes four or five times as long to draw.
