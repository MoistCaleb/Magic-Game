# Runecaster

A real-time 3D mobile wizard game. You move with a virtual joystick and cast spells by drawing runes on the screen.

## Play

Open `index.html` through any static web server, for example `npx serve .`, then open it on your phone. It's plain HTML, JS and Three.js with no build step, so it can be hosted on GitHub Pages as is.

- **Left side of the screen**: hold and drag to move
- **Anywhere else**: draw a rune to cast. You can move with one thumb and draw with the other.
- On desktop, use WASD to move and drag the mouse to draw.

| Rune | Spell | Mana | Role |
|---|---|---|---|
| `/` straight swipe | **Arcane Bolt**: flies to where your stroke ends and detonates (34 dmg, pierces 3, 16 dmg blast) | 6 | Aimed shot, rewards precision |
| `△` (a closed triangle) | **Fireball**: homes on the nearest enemy, 60 dmg explosion | 20 | Reliable crowd damage |
| `O` circle | **Frost Nova**: 18 dmg, freezes nearby enemies for 2.2s; frozen enemies take +25% damage | 28 | Panic button and setup |
| `Z` | **Chain Lightning**: 40 dmg, chains to up to 5 enemies (−20% per jump) | 32 | Cleanup on spread-out enemies |
| `★` five-point star | **Meteor Storm**: slow motion, 9 meteors (5 aimed at enemies), 50 dmg each | 60 | Big finisher, leaves you low on mana |
| `@` inward spiral | **Singularity** (ultimate): a gravity orb rises, rips the ground into a magma sphere overhead, superheats it and slams it down. 240 dmg at the centre and a 10 m lava crater. | Ult meter | Charges from damage dealt (about 700 damage per charge) |

Mana regenerates at 13 per second. Stronger spells use harder runes: line, V, circle, Z, star, then spiral.

## The world

One open world, no rounds. You start in Brambleford, a village at the bottom of an ancient crater. Monsters wander the land and come for you when you get close. Heal by staying out of fights for a few seconds. If you fall, you wake up back home.

The world has forgotten places along with the wizard. Land he doesn't remember sinks into a sea of mist that you can't walk into. Finding a memory brings a road back out of the mist. The first one is a glowing shard in the crater, which reveals the old road east to **Ember Hollow**.

Every spell changes the ground. Bolts chip it, lightning scars it, fireballs and meteors blow out craters and knock trees down to stumps, and the Singularity tears a pit about 5 m deep. Fresh craters fill with lava that cools over time and burns enemies standing in it (not you). Frost Nova quenches lava and frosts the ground. The ground is a heightfield, so there are no tunnels or overhangs. That keeps it fast on phones.

The game saves to the browser every 10 seconds and when you leave: where you are, story progress, every crater and every broken tree.

## Brambleford

You are **Mote**, a tiny wizard, and **Whiskers** (a mantis who is sure it is a cat) follows you everywhere. Walk up to people and tap **TALK** (or press **E**) to chat; tap the box to move the conversation on. Hettie's sweetbuns heal you, and resting at home heals you and saves. The cottages and the square are protected from spell damage.

## RPG

Spell schools level up as you use them (each level is +5% damage; every three skill-ups is a character level with more health and mana). Open the **JOURNAL** (or press **J**) for quests, skills and what's in your pockets; tap a quest to track it, and the compass at the top points the way. Bun has a job for you.

See `DESIGN.md` for the story and the plan.

## Code

- `game.js`: rendering (Three.js with bloom), the wizard, spells and effects, roaming enemies, regions, the memory shard and road reveal, saving, input and HUD
- `world.js`: the open world. Terrain chunks with a painted ground shader (grass tufts, flowers, dirt road), that load around the camera, geography (crater, road, Ember Hollow), craters and lava, the mist mask, and saving terrain damage
- `props.js`: trees, rocks, flowers and Ember Hollow's dead trees and crystals; instanced, seeded per chunk, destructible
- `interiors.js` — house interiors (each its own room scene, far too big for its house)
- `weather.js` — wind, gusts, rain, storms and ash per region; Mote's hat blows about and droops when he's soaked
- `story.js`: Brambleford: cottages, the statue, villagers, Whiskers following you, talk prompts, and every line of dialogue
- `characters.js`: chibi toon builders for Whiskers, villagers and cottages; box collisions; merging static meshes to keep draw calls low
- `quests.js`: quests and stages, the journal, the compass, pocket items, and spell skills that level up by use
- `creatures.js`: the wild creatures, three per region, and how each corruption tier reshapes them
- `corruption.js`: the corruption tiers for villagers and buildings
- `dialogue.js`: the dialogue box (typewriter text, choices) and portraits rendered from the 3D models
- `recognizer.js`: rune recognition (a variant of the $1 unistroke recognizer)
- `lib/three/`: Three.js r170, vendored so the game works offline
