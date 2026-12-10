# Runecaster: design bible

Cute on the surface, dark underneath.

## The premise

**The wizard** is an old legend who no longer remembers being one, and doesn't know that he has forgotten. He wakes in a cottage at the edge of a small village believing he is a humble hedge-wizard who has always lived there. His small, round, chibi body is not his real shape. It is what was left of him after the spell that erased him.

**The world has forgotten him too.** Long ago he sealed something (the **Hollow**) using his own name, his memories and his place in history as the price. Statues of him have their faces worn smooth, songs have a gap where his name was, and books have pages nobody can read. People feel something is missing but can't say what.

**The core tension: getting stronger is what breaks the world.** Every rune he relearns is a memory coming back, and every memory weakens the seal. The player wants power, but power is the problem. Monsters leak out of the Hollow more often and more twisted as he grows. Nobody tells him this at first.

### Things the player half-notices early, and understands late
- The rune tablets he finds are in **his own handwriting**.
- The spiral (the ultimate) is muscle memory. He draws it without knowing why. It was his signature spell, the **Singularity**, and Ember Hollow is the crater from the last time he cast it.
- The village is built inside that crater. Digging there turns up melted armour, a scorched mural and a statue with his hat on it.
- His familiar knows everything and is keeping it from him, out of love or because it was ordered to. Which one is a late-game reveal.
- The monsters are not invaders. They are what was sealed: people and places erased along with him, coming back wrong.

## Pillars (chosen)

1. **Runes are progression.** Runes are learned by exploring, reading tablets and recovering memories. Combinations are discovered, not taught. Drawing precision scales power. Rune locks gate doors and secrets.
2. **Terrain is a tool.** Dig, raise (pillars, walls, ramps, bridges), melt, freeze. Puzzles use the ground itself. Damage persists: the world keeps your craters.
4. **Drawing outside combat.** Brewing (stir patterns), gardening (growth runes), fishing, lighting lanterns, reading spellbooks by tracing.
5. **The cute world.** Familiar companion, cosmetic hats and robes, a home village that grows as you help it.
6. **Regions, each with its own terrain mechanic.**

## Regions (draft order)

| Region | Terrain mechanic | Surface | Underneath |
|---|---|---|---|
| **Brambleford** (home village) | Gardening, digging basics | Cosy, flowers, chatty neighbours | Built in an ancient crater; buried relics |
| **Ember Hollow** | Lava channels, cooling lava into land | Warm glowing caves, fire sprites | The site of his last Singularity |
| **Glasswater** (frozen lake) | Ice bridges, cracking ice | Skating, ice fishing | Things frozen under the ice look up at you |
| **Sky ruins** | Raising bridges between floating islands | Wind, kites, birds | An academy where he once taught; empty classrooms |
| **The Hollow Below** | Everything combined | (none) | The seal, and what's inside it |

## Enemy escalation

Every enemy family has three tiers that appear as the seal weakens (story progress, not area level):

| Tier | Feel | Example (slime family) |
|---|---|---|
| 1: Cute | Round, button eyes, squeaky | Puffball slimes that bounce and giggle |
| 2: Uncanny | Slightly wrong: extra eyes, a fixed smile, moves too smoothly | Slimes with a human tooth inside, eyes that track you |
| 3: Grotesque | Flesh, stitching, faces where faces shouldn't be | Slimes holding fragments of villagers' faces, weeping |

Technique: one base model per family plus procedural mutation layers (extra eyes, teeth, tendrils, vertex-wobble shader, desaturated palette), so escalation is cheap to author. The world palette also cools and desaturates as acts progress, while the wizard always stays bright and cute. That contrast is the point.

## Build plan

The current wave arena becomes the combat encounter system, and stays as a "Trials" mode.

1. **Foundations:** scene/map system (several heightfield maps, travel between them), save to local storage, dialogue boxes with portraits, interact prompts, NPCs.
2. **Brambleford + the familiar:** walk around the village, talk to people, the first quest, the tutorial runes (line, V). The familiar follows and talks.
3. **Ember Hollow slice:** learn a new earth rune (raise ground), a lava puzzle, dig up the first mural (memory fragment #1), a tier-1 boss.
4. **Cosy loops:** brewing minigame, hats.
5. **Enemy tier system:** mutation layers; switch tier with story flags.

Open questions: the wizard's name, the familiar's species and name, and what the Hollow actually is.
