# Space Pups

Launch tentacled alien pups from the bottom of the screen and link neighbour to neighbour, from the ladder up to every lost or sleeping pup (or, in Baja Blastoff, every lost piece of the ship), before the helmets run out. When everybody is linked they all climb down the ladder to the ground. The screen is tall and narrow (600 x 1100), made for a phone held upright.

**Design principle: space pups do not die, and there is no violence.** Every pup is always in the lineup, in flight, holding on somewhere or sitting dizzy next to the lineup. A pup that misses without getting more than 200 above the ground (`SOFT_FALL` in `src/core/rules.ts`) lands on its feet and walks back to the lineup to be launched again. From higher up it sits on the ground with swirly eyes for a moment and slowly walks over to the other dizzy ones at the end of the lineup, a black hole gives a dizzy bubble ride down to them, and a crumbling platform means the same. `test/rules.test.ts` counts the pups on every level. New mechanics must keep to this. It guides the design and is not shown in the game.

**One new thing at a time.** A level brings in at most one new type of pup, which a test checks. A level that introduces something shows one of it, on its own, with an easy way past. Later levels can add more of it and mix it with the rest.

**Use the whole height.** The highest goal of a level sits about 70% of the way up the screen, just under the buttons and the hint. Narrower `sides` bring a level closer.

Pups need a helmet to launch, so helmets are what runs out. A crew of pups works a launcher that points at the pointer. It looks different in each world: a magnetic rail with a capsule in Deep Space Nyan, a wooden sling with vines in the Goo Jungle, two cactuses bent over by a rope in Baja, coral and kelp in Full Fathom 5000 and neon in Retro (`src/view/slings.ts`; a look in `looks.ts` names its `sling`). Press anywhere, pull back and let go: the pup flies the opposite way to the pull, and a longer pull flies further. Let go without pulling to cancel. A pull that starts near an edge of the screen reaches full power sooner, so there is always room for it; higher up there is more room, and the aim is finer (`TRAVEL` in `src/core/rules.ts`). The aim leaves out the shaking of a hand (`STEADY` there). One pup waits in the lineup for each helmet left, next to the one that holds the first link. Every pup links to neighbours inside its circle, up to 66 from body to body, so no tentacle gets much longer than the ones a pup stands on (`REACH` in `src/core/rules.ts`). Pieces of the ship can't reach out, so a pup has to get closer to those. In Deep Space Nyan the pups to rescue are lost: awake, in helmets, and able to walk over to link or be dragged like any other (`space` in `LevelData`, on for worlds with the space look). Everyone there wears a helmet all the time, with any hat on top. In the other worlds they sleep where they are. Pups to rescue link only to rescuers, never to each other, and all of them must be linked at once. Platforms can be passed from below. Anything pink is springy: walls and the cushions down the sides of the screen bounce pups back. The cushions are one flat surface each, and walls in line with openings between them too narrow for a pup are too (`face` in `src/core/flight.ts`).

Landed pups walk along whatever they landed on until they can link. On vines and ropes they grab hold wherever they touch one, and climb up or down. Drag one to put it somewhere yourself (a pin shows it will stay), and tap it to let it move on its own again. Goo holds pups still, ice makes them slide, heavy rocks and black holes bend their flight.

A level with more than one type of pup counts what is left of each at the top. The launcher starts empty: tapping a type there, or a pup waiting in line, sends it to the launcher. After a launch another one of the same type gets in, and the launcher is only empty again when there are none left. Until it is launched it can still trade places with another type. A type nobody has met yet is introduced on a card first, but only in the first zone that has it: later zones take it as known (`src/core/pupTypes.ts`, `src/view/Roster.ts`, `src/view/NewPups.ts`).

Also in the levels: drifting and crumbling platforms, trampolines, wormholes, tickle beams and comets that make links let go, buttons and doors, gusts, magnets that pull pups of the same colour, special pups (lanky, heavy, sticky, splitting, rocket, and babies, which fly far and bounce a lot but have short arms), helpers to wake on the way (their Zs are blue, and those of the pups to rescue are pink), and a bubble timer that only ever costs a star.

Stardust floats in every level. Flying pups pick it up, in puzzles also on foot or on a lift, and winning banks it. It buys one-time items in the shop or straight from the kit (K): strap-on rocket, goo boots, parasail, rewind, pick-me-up (revives every dizzy pup), time freeze, star bridge and big hug (links stretch further for the rest of the level). The kit is empty to begin with. Each item is hidden in a parcel in one level of the first zone (`find` in its file), and can only be bought once it has been found. A new one is shown in a popup that stays until it is closed, or tapped to open the kit (`src/view/FoundItem.ts`). The kit has a tab for single-use items and one for what lasts, such as the landing trace switch. Running out of helmets three times on a level earns a present. Stars unlock a spare helmet, which lasts. They also bring outfits into the shop, which cost stardust. The shop leaves out items, upgrades and outfits that haven't been unlocked yet, except in dev mode, which shows them all. Every level can be won without any of it. When stars unlock an outfit or an upgrade, a card shows it after the win (`showUnlocked` in `src/view/FoundItem.ts`): an outfit on a pup that wears it.

Winning is worth one star, picking up all the stardust and the item another, and using the fewest pups the third. A pup that comes back to the lineup after a low miss doesn't count, unless it picked something up on the way: otherwise low shots would sweep up stardust for free. That number is `par` in the level's file. `npm run perfect` works it out for every level and keeps a way to do it in `levels/perfect.json`, which the tests play through. Run it after changing a level. The win panel shows the stars but never says what cost one: that is for the player to work out.

In space pups come down at half the usual speed (`MOON_FALL` in `src/core/rules.ts`), because the first zone is on the moon. After changing it, run `npm run perfect`.

Every face a pup can make is in `FACES` in `src/view/faces.ts`, in families, with what it means and where it is seen. The gallery has a page of them.

How pups take something badly is in `REACTIONS` in `src/view/reactions.ts`: covering their faces, and swirly eyes, each with a note on what it stands for. When nobody is left to launch, the pups on the ground do one or the other.

What items are hidden in depends on the zone: `BOXES` in `src/view/boxes.ts` lists every kind, and a zone's look names the one it uses.

Zone 1 starts with two levels that are only about aiming, then four about bouncing, before the puzzles. Levels made for a zone but not in the game now are in `levels-later/`, with the ways to win them in `ways.json` there. One of them is the first, easier version of Rope Trick. Five of them are the ice levels that used to be in Full Fathom 5000 (Slip In, Cold Feet, Slide Show, Cold Shoulder and Deep End), kept for a zone of ice: no level in the game has ice now. To use one, move it to a zone's folder, list it in `levels/worlds.json` and add its way to `levels/perfect.json`.

In Deep Space Nyan each lost pup has a job (`crew` on a goal). The first time a sort of pup is found, the next level has to have some in its `specials`, or magnets, and the tests check that. They also check that there are as many of each job as `crewRoles` in `src/core/pupTypes.ts` says for a crew of that size: two magnets and four each of heavy pups, babies, long arms and noodles among 42.

Levels are grouped into worlds, which the player sees as Zones and plays in order, a level opening once the one before it is won. Each has its own look, colours, theme and background sound: space, desert, ocean, retro (no levels yet) and jungle. The game opens on a map of the worlds, joined to the first one by a path each (`MAP` and `PATHS` in `src/scenes/MenuScene.ts`; a new world needs a place there). They open in order, each one at half of all the stars there are in the worlds before it (`OPEN_AFTER` in `src/view/library.ts`). A player starts with only the first on the map and no sign of any others. A third of the way from one opening to the next (`SHOW_AFTER`), the next one shows its name on a card in a single colour, with a path to it. Right after the win that does it, a card announces that a world shows, and later on another one that it opens (`watchZones` in `src/view/library.ts`, `showZone` in `src/view/FoundItem.ts`). Worlds without levels are passed over, and a world someone has already played stays open. The theme plays on the world's page of the menu, and the quiet background sound during its levels.

Every pup has its own voice, a short wet chirp. It chirps when it launches, lands, misses or is picked up, and the pup it links to answers.

A level never shows its `hint` by itself. The Hint button sells it for stardust (`HINT_PRICE` in `src/core/shop.ts`), and once bought it can be read again for good. It is free on the very first level, where nobody has any stardust yet.

Tap anything in a level, such as ice, a wall or a wormhole, and a card says what it is. The words are in `src/core/explain.ts`.

The landing trace shows exactly where a pup will land and whether it will link. It is on in every level until the player switches it off, in the settings, in the kit or with T. The ring that shows how hard the pull is only appears while the trace is off.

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
- `src/core/home.ts`: the way everybody goes home once a level is won, arm in arm to the ladder. Whoever isn't linked to it, such as a pup on a pad, jumps (`leapOf`): from more than `SOFT_FALL` up only once the pups who work the launcher have linked their tentacles into a mat to catch it (`src/view/Catchers.ts`).
- `src/core/shop.ts`: items, prices, star unlocks and presents. `src/core/dust.ts`: where stardust floats, worked out from launches that land.
- `src/scenes/`, `src/view/`: Phaser screens, art, sound and saved progress.
- `src/view/goo.ts`: dripping slime. The lettering is Creepster (open licence, bundled), used from 19 px up; smaller text is plain.
- `src/view/music.ts`: the theme and ambience, made up as they play. `src/view/songs.ts` has the themes of the other worlds, and `src/view/synth.ts` the instruments. Each look has one `theme` and one background track. Baja Blastoff has three songs from the west and northwest of Mexico (`desertNorteno`, `desertBanda` and `desertMariachi`) next to its first one, `desertMachine`. `desertCalabaceado`, `desertNocturne` and `desertProcession` are slower and darker, for a prequel to come, and for now the calabaceado is the one it uses; test versions can play them in the settings (`BAJA_SONGS` in `src/view/testing.ts`). Every new song has a theremin in it (`theremin` in `songs.ts`). To give one level its own, add a track there and put its name in the level's `music`.
- `src/view/chirp.ts`: the pups' voices. Most pups gurgle, babies squish, and every miss gets a sad gurgle. `droplet` and `gulp` are kept for kinds of pup still to come: give one to a kind in `chirpOf`.
- `src/view/nyan.ts`: the ringed planet far behind the big ship on the title screen (`drawFlight` in `MenuScene`), and the slowly turning cat with a toast body. The cat is only in the gallery until the story introduces it. Behind levels there is just sky, plus whatever a look draws in `behind` (in Deep Space Nyan the smoking car in a corner, in Baja the crashed ship and its crew, faded and low down).
- `src/view/gear.ts`: the Vulpine Headset, the DB-9000 and the F.O.R.G.E., outfits that are worn under a helmet. The pilots of the big ship wear them too.
- `src/view/stranded.ts`: the big ship's pilots on the moon, for the card and the page of Deep Space Nyan. `COVER` picks which of the `COVERS` the card shows.
- `src/view/saucer.ts`: the flying saucer itself, whole with pups inside, and the parts of it that the crashed one shares.
- `src/view/crash.ts`: the crashed flying saucer in the desert, and the pups repairing it.
- `src/core/parts.ts`, `src/view/parts.ts`: the pieces of the ship to collect in Baja Blastoff, and how they are drawn. Found ones go back on the wreck. A goal in a level file with a `part`, such as `{ "x": 300, "y": 417, "part": "engine" }`, is one of these and not a sleeping pup.
- `src/scenes/Cutscene.ts`: what every cutscene shares. They are told without words, and without music apart from the repairs in Baja, and a tap pauses them. `OPENINGS` in `src/view/library.ts` says which one plays the first time a world is opened.
- `src/scenes/ShipScene.ts`: how the big ship hit a car, shown the first time Deep Space Nyan is opened. The lost pups in that world are its crew, counted on the world's page.
- `src/scenes/ReturnScene.ts`: how Deep Space Nyan ends, shown when the last of the crew is found: they climb back into the ship, and a map on the small screen in front of one of the pilots shows where the first saucer came down, near La Paz. `src/view/earth.ts` draws the map.
- `src/scenes/JungleScene.ts`: how the saucer landed in the only opening in the jungle and sank into quicksand behind its crew, shown the first time Goo Jungle is opened. `src/view/jungleShots.ts` has its timing and draws its pictures.
- `src/scenes/StoryScene.ts`: the crash cutscene, shown before the first level played in Baja Blastoff, from the fall to Earth (`src/view/reentry.ts`) to the faces of the crew.
- `src/scenes/RepairScene.ts`: how Baja Blastoff ends once every part is found: the crew carries the pieces back and rebuilds the ship, until it flies off into the sun. The repairs are a montage cut to the bars of `desertNorteno`: each `shot` starts on a bar, and says who and what is in it. `src/view/repairs.ts` draws the desert at any hour, the workers and how they hold things, and the first shot is the crew from behind the levels (`drawRepairs` in `src/view/crash.ts`).
- `src/view/zoneEnd.ts`: the last screen of a zone's ending: its stars and stardust, the items and types of pup that are new in it, and the way to the next zone. Baja Blastoff and Full Fathom 5000 use it so far.
- `src/scenes/DiveScene.ts`: how the saucer sank to the bottom of a trench and floated away without its crew, shown the first time Full Fathom 5000 is opened. `src/core/dive.ts` has its timing, which animals it passes and how deep each of them really lives, with sources; a test checks that none is shown at the wrong depth. `src/view/diveShots.ts` draws its pictures, and `src/view/trench.ts` the fall down the trench and what happens at the bottom, up to the headlamp in the dark, with the animals of `src/view/seaLife.ts`, the crew and saucer of `src/view/diver.ts` and the water of `src/view/sea.ts`.
- `src/scenes/SurfaceScene.ts`: how Full Fathom 5000 ends, shown after its last level: the crew comes up beside the saucer, bails it out, gets the engine going, and finds out in the air that a gull is on board. `src/view/surfaceShots.ts` has its timing and draws its pictures.
- `src/view/bigShip.ts`: the interstellar ship, the roadster (whole and wrecked), fire and the moon.
- `src/view/fishing.ts`: the background of Goo Jungle, where one of the crew fishes in the quicksand with a small hook on a stick and catches nothing, one pokes in it with a long stick, and one lashes a rung to a ladder. The ladder is left out behind the levels. The clearing is the one from the opening (`emptyClearing` in `jungleShots.ts`). It is on the world's page and card, and faintly behind its levels.
- `src/view/looks.ts`: what each world looks like. Add an entry to `LOOKS` for a new kind of place, and the builder offers it.
- `src/view/roped.ts`: the crew of the saucer on the page of Full Fathom 5000, climbing on one rope next to the level that is next, with the empty saucer waiting at the surface.
- `src/view/climb.ts`: the way back up out of Full Fathom 5000. Its page is a map of the sea with level 1 at the bottom of the trench and the last level just under the surface, and each level has the water, the ground and the animals of its own depth behind it. `CLIMB` and `levelDepth` in `src/core/dive.ts` work out how deep a level is from its place in the list, so moving or adding levels needs nothing else. A look with a `climb` gets such a page. The sunlight on it (`sunbeams` in `sea.ts`) fades with depth and is gone at 1,000 m. `drawRopedCard` in `src/view/roped.ts` draws the zone's card.
- `tools/winning-shots.ts`: prints launches (tick, aim, pull) that win a level.
- `prototype-march-2026/`: the original one-level prototype, for reference.

## Making levels

With `npm run dev`, on the website and in what `npm run build:test` makes, every zone and level can be played without winning the ones before. "Play any level" in the settings switches that off, to see the game as players do. `npm run build`, for the App Store, has neither (`src/view/testing.ts`). The website is made with `npm run build:site`, and has everything `npm run dev` has.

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

(Real files have no comments.) Everything else is optional: `hint`, `gravity`, `gust`, `bubble`, `specials`, `colors`, `holes`, `wormholes`, `beams`, `comets`, `magnets`, `sleepers`, `ladder`, `music`, `find`, `sides`, `dust` and `parcel` (where stardust and the item float, instead of along some launches that land). The full list with notes is `LevelData` in `src/core/types.ts`, and `src/core/levelFile.ts` checks files. The launcher is the same on every level, so files leave it out. `sides` such as `[60, 520]` brings the springy sides closer together, and the level is then shown larger to fill the screen (`src/view/screen.ts`). `ladder` is a list of two to eight points, from its top to the ground (y 1070): a launched pup in reach of any place on it is linked to the ground, without holding on: the place lights up (`LADDER_REACH` in `GameScene.ts` brings back the dots that showed how far that is). Once the level is won, a pup whose ledge has air between it and the ladder (`rests` in `src/core/home.ts`) does hold on, for the others to go down past it. Keep it out of reach of those to rescue, who would look as if they could just climb down (a test checks). Every level in the game has one, and without it pups have to link down to the old block next to the launcher. `sleepers` are pups that help once somebody links to them; use a ladder instead of a row of them. A `vine` or `rope` surface has a `height` and no `width`; `x` and `y` are its middle. Levels saved before the launcher was shortened still open: `modernise` in `levelFile.ts` moves them down to match.

`dist/` is static, uses relative paths and takes touch input, so an iOS app can wrap it in a web view later (Capacitor, for example).

## Bodies

Every pup has the same head and face, and a body that goes with what it can do: `bodyOf` in `src/view/bodies.ts`. A body is a list of limbs, each a line of points with a width, poured as one piece so that the head runs into the tentacles without a seam. The Bodies page of the gallery shows them all, with four that are not in the game yet.

## Puzzles

Most levels are puzzles: files with `"puzzle": true`, where the plan is hard and the aim is easy. Deep Space Nyan has 31 levels, Baja Blastoff and Full Fathom 5000 32, and Goo Jungle 16 so far. A new mechanic gets three in a row to itself and is then mixed with others, and in between are a few baby levels, where one shot bounces about and picks up a lot of stardust. No level needs more than five pups.

`levels/perfect.json` has a way to solve each, step by step: a launch is `[type, angle, pull]`, and a pup that gets about afterwards is `{ "id", "to", "x", "how" }`, with a `side` instead of `to` over the edge of its own ledge and neither for the arrow under it (`follow` in `src/core/solve.ts`). Pups that are launched get the ids after the helpers. The tests play them all.

- A `pad` works while the right sort of pup sits on it, and moves every piece whose `slides` name its number. A sticky pup on a piece holds it still (`press` in `Round.ts`, `slide` in `Stage.ts`).
- A `pad` with `"by": "red"` or `"blue"` is a coloured button: only a magnet pup of that colour works it.
- `rail` leaves a piece loose on a rail that goes `x`, `y` from where it starts. Pups with a collar of its colour (0 blue, 1 red) pull it and the other colour pushes it, within `MAGNET.REACH` and through walls too, but nobody moves what they sit on, and a sticky pup holds it (`roll` in `Stage.ts`). A level with these or with coloured buttons needs `"magnets": []` and `colors`.
- A wall across an opening of 18 works as a door when a pad `slides` it or it is on a `rail`: pups can't pass while it is there. One pad can open one door and shut the next one with the same press, so that a pup only gets through both if somebody sits down and gets up again (Saloon Doors, Back and Forth). A lift with the same button makes it longer.
- `taken` on a surface means that there is only room for whoever is on it already. Pups and goo tumble off, as they do from a ledge that is full.
- By weight, a `pad` can also ask for a crowd: `"by": "weight", "need": 3`, where heavy pups count as two.
- Drag a pup that has landed to another surface and it hops, climbs, gets a leg up, crosses over to a linked friend or is pulled up by one, if `src/core/moves.ts` allows it. The distances are in `MOVES` there. Undo takes these back too.
- When a walk along what they are on is all it takes to win, pups do that by themselves, also those the player put somewhere (`finish` in `src/core/finish.ts`). They never hop, drop or climb for the player.
- Every way of getting about looks and works the same (`decide` in `GameScene.ts`). Hold a dragged pup where it could go and a yellow trail shows the way while a ring fills round it. When the ring is full it goes, and pulling back in time stops it. Letting go of it right over the place sends it at once. Red, with a reason, means that it can't. How long the ring takes and how fast pups move is in `MOVES`. Heavy pups don't get up to go over an edge: they slump off it (`slumpTo` in `PupView.ts`).
- Drag it to the side of its ledge and it teeters (`teeters`). Past the edge it drops on to what is close below. If that is further, it hangs from the pup next to it, who comes to the edge (`dangles` in `Round.ts`), until the arrow under it is pressed or it is dragged back up. If it can't be let go of there, pressing the arrow or the pup says why (`whyStays`).
- `"specials": ["noodle"]` is a pup that goes twice as far down and up as the others (`MOVES.NOODLE`). The first ones are found late in Deep Space Nyan.
- Arms don't reach through walls, here or in any other level. It takes a hole of 12 to let an arm through, and it is drawn going through it (`src/core/arms.ts`). It takes a gap of 18 for a pup to squeeze through. It takes 24 to fly through.
- `"specials": ["goo"]` puts a blob of goo in the lineup. It sets into a ledge, a step or a rope where it hits (`splat` in `Round.ts`) and goes along with what it is stuck to. Walls with `"bouncy": true` are pink and shake off goo and sticky pups; the others are blue.
- The Puzzles page of the gallery shows each of these at work, by the real rules (`src/gallery/mechanics.ts`).
- `"specials": ["line"]` puts a rope in the lineup. It hooks on to the ledge it lands on and hangs down past the nearer end (`hook` in `Round.ts`), and pups climb up and down it.
- `par` is how many of the lineup it takes, and from level 15 of Deep Space Nyan, 18 of Baja Blastoff and 20 of Full Fathom 5000 on there is one pup more, so that a puzzle can also be won in a clumsier way for fewer stars.
- A shot that would miss becomes the closest one that lands (`src/core/assist.ts`), and stays the same one while the aim moves a little, the path always shows, and Undo takes back any number of launches. There is no kit. Solving one for the first time earns some stardust (`PUZZLE_DUST` in `src/core/shop.ts`) on top of what is picked up.
- `node tools/check-puzzles.ts "Leg Up"` tries every order of pups and every place they can land, and prints each way that solves it, usually in a few seconds and for the largest in a few minutes. Run it after changing one. `node tools/check-puzzles.ts "Leg Up" boost` checks that it can't be solved without a leg up.

### Stardust: one way to three stars

Solving a puzzle takes one star. Three take all its stardust with the fewest pups, and as a rule there is only one set of steps that does that. Every level has at least five specks (a test checks), and the baby levels more, since one shot picks up a lot. In a level that introduces something new the five lie along the launches of the shortest way, so that they show where to go. In all others there are as many as it takes to ask for elaborate shots, off one or more sides of the screen on the way to the same goal, with about three for each launch. A closed room with a gap of 18 on one side is good for that: a pup can step in and out of it, but can't fly in. Specks on an arc that bounces off a side, where no plain arc passes, ask for a trickier shot; leave at least 3 shots of the 70 x 40 grid for each launch.

- `dust` in the level's file says where the specks are. A pup that passes within `PUZZLE_REACH` picks one up (`sweep` and `go` in `Round.ts`, `src/core/dust.ts`). Babies reach a bit further.
- `node tools/bounce.ts "Tide Table"` takes the way that `levels/perfect.json` has, finds the bounciest shot for each launch that still gets the pup there, and puts specks where no plainer shot gets them all. It works best where ledges can be reached from above: a room that opens at the bottom only lets straight shots in. `--json | node tools/stardust.ts --save` keeps it.
- `node tools/five.ts "Go Away" show` finds five places along the launches of the shortest way, for early levels, and `node tools/five.ts "Two Trips"` five that ask for the longest way. Add `--json | node tools/stardust.ts --save` to keep them.
- `node tools/stardust.ts "Tip the Scales" trail` is the older tool, for any number of specks: it finds places for a trail, and without `trail` for a few specks that make the way longer if they can. It checks that no step can be left out or swapped for another one. Add `--json | node tools/stardust.ts --save` to put the result in the level and in `levels/perfect.json`. For the largest puzzles, `known 130` instead of `trail` puts specks 130 apart along the launches of the way that `levels/perfect.json` already has.
- Two steps that don't get in each other's way can still be done in either order, and a pup can land a little to the left or right.

### How hard is it?

`node tools/difficulty.ts` gives each puzzle a score. It goes through everything that can happen in it: every launch, and every way each pup can get about after that. `node tools/difficulty.ts space` does one zone, and `node tools/difficulty.ts "Two Trips"` one puzzle, with a way to solve it and which steps have to wait for which. Most take seconds, and the ones with five pups some minutes.

    score = 4 × order + 2 × parts + steps + luck / 2 + aim

- **order** counts most: how many times in a row one pup has to wait for what another one does, where going too soon is possible and spoils it, or means doing something over. A puzzle where nothing can be done in the wrong order has 0, however much there is to do. All Hands is one: open the way, get a leg up, in either order.
- **parts** is how many different things have to be used: scales, buttons and plates, each way of getting about, and every lost pup after the first.
- **steps** is the fewest launches and drags that solve it.
- All of this is for solving it with all the stardust.
- **luck** is how unlikely it is to solve it by doing just anything, in coin flips.
- **aim** goes from 0 to 1 and is there for the ties: how small the hardest landing is to hit.

The list of levels shows the scores in dev mode, which is a switch in the settings of test versions (`devMode` in `src/view/testing.ts`) that also opens every level. It reads them from `levels/difficulty.json`. After changing a puzzle, run `node tools/difficulty.ts --json "Leg Up" | node tools/difficulty.ts --save`, or `npm run difficulty` for all of them. Until then its score has a question mark. Levels about aiming and the baby levels have no score.

As a guide, a puzzle that shows something new scores up to about 12, one that mixes two things 12 to 25, and the hard ones at the end of Deep Space Nyan 30 to 51, with an order of 2 or more. `tools/explore.ts` finds the states and `tools/measure.ts` works out the numbers.

## iPhone app

The iPhone app is the same game wrapped with [Capacitor](https://capacitorjs.com), with the bundle ID `com.cuddlefish.spacepups`. Its Xcode project is in `ios/`, and its settings are in `capacitor.config.ts`.

- `npm run ios` builds the test version of the game, copies it into the app and opens Xcode. `npm run ios:release` does the same with the version for players: use it for the App Store. Do this after every change, because the app holds its own copy of the game.
- Progress is saved in the app's own settings as well as the web view's (`src/view/native.ts`), since iOS may clear the latter.
- For TestFlight: run `npm run ios:testflight` (the version for players, plus the dev mode switch in Settings, which starts off), then in Xcode choose Any iOS Device, Product > Archive, and Distribute App > App Store Connect. The version number is `MARKETING_VERSION` in the Xcode project, which the title screen shows too. Every upload of a version needs a higher build number, which Xcode sets when "Manage Version and Build Number" is ticked.
- `ios/App/App/PrivacyInfo.xcprivacy` tells Apple that the app keeps progress on the phone (`UserDefaults`) and collects nothing. Update it if that changes.
- The icon and the launch picture (the three pilots of Deep Space Nyan) are finished pictures in `ios/App/App/Assets.xcassets`. The icon must stay 1024 by 1024 without transparency. `tools/icon/single-pup/` holds what drew the one before.
- `src/view/quick.ts` swaps Phaser's slow way of filling circles and rounded boxes for a quick one. Without it, a level takes four or five times as long to draw.
