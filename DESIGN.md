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

## Story (draft)

### Three acts
| Act | Hours | Regions | Ends with | Corruption |
|---|---|---|---|---|
| 1: The Lost Things | 7 to 9 | Brambleford and the crater rim, the Old Road, Ember Hollow | Lantern Night | 0 to 1 |
| 2: The Missing People | 8 to 10 | Lanternfen, Thimbleton, Glasswater | Learning who Maple really is | 1 to 2 |
| 3: The Name | 6 to 9 | Sky Ruins, the Pale Orchard, the Hollow Below | The ending you choose | 2 to 3 |

### Act 1: The Lost Things
Brambleford is forgetting things. Mote sets out to find what his neighbours have lost, and every lost thing is secretly a piece of Vesper. Each one found makes the village happier and brings the seal closer to breaking.

**The Lost & Found board** in the square is the hub: villagers pin up notes about lost things, each note a quest, with new ones appearing as the story moves. One note is in Mote's own handwriting and nobody claims it: *LOST: my name.*

**Main thread**
1. **Morning** (about 30 min): wake, Whiskers, meet the village. The Mayor's letter: Lantern Night is coming, would Mote help get ready?
2. **The glimmer shard**: the first memory; the Old Road fades back into existence (built).
3. **The Old Road**: a halfway inn, *The Last Lantern*; travellers who seem to have met Mote before; the toll-keeper of a bridge to nowhere (mini-boss).
4. **Ember Hollow**: cooling lava with a remembered rune; the ruins of Tamsin's workshop, her notebooks full of *Master says...*; **Kindle** (firefly); the Singularity memory.
5. **Lantern Night** (no calendar: it happens when the player has finished Act 1's main quests): the village lights its lanterns and they drift up into the statue's raised hand. The Mayor's speech has a gap; Bun sings the lullaby with its gap; Whiskers says "meow" for the first time. The corruption tier goes to 1 here (the code currently does it after the shard; move it).

**Lost-things quests on the board** (each cute, each planting something for later)
| Villager | Lost | Really |
|---|---|---|
| Maple | Who the second cup of tea is for | A letter in the locked empty cottage, kept for Act 2 |
| Hettie | The missing ingredient | A sunpetal from the Old Road. Everyone loves the new buns; Fen says they taste of nothing |
| Bun | The verses of the lullaby | Found around the world; the gap stays |
| Mayor Pudding | A page of the town register | The page with the surnames |
| Clover & Pea | "Our sister" | There were never three |
| Ida | Her glasses | Her old notes folded inside, marked in Mote's handwriting |
| Fen | Her brother's fishing rod, out on the millpond | The first mention of Ansel |
| Wick | A ledger page | The first loop count; turns up at Lantern Night |

**Places around the crater rim**: Bramblewood (forest ring; elites guard things), the Millpond (fishing with Fen, a tracing minigame), the Old Quarry (dig up melted armour, a scorched mural, the first husk), Windmill Hill (lookout over the crater).

**In the village**: Mote's garden plot (growth runes; digging turns up the first Note to Myself under the floorboards); lantern crafting for the festival (draw rune patterns onto your own lantern); Ida's school (rune-combination lessons taught to a man who already knows them all); shops that open as you help people (Hettie's heals, Wick's light upgrades).

**Rough hours**: morning 0.5, village and board 2.5, Old Road 1.5, Ember Hollow 2.5, Lantern Night 0.5, activities and side content 1 to 2. About 8.5.

### Length and regions
Aim: a 20 to 30 hour game, about 2 to 3 hours per region. Each region has its own settlement (with real and fake residents), lost-things quests, three creature species, a terrain mechanic, a Mote husk and a note to himself, and a boss who was someone Vesper knew. Brambleford keeps changing between acts so going home stays worth it. Build one region at a time, complete, rather than roughing out all of them.

| # | Region | Mechanic | Boss: who it was |
|---|---|---|---|
| 1 | Brambleford | Gardening, digging | None; lost-things quests teach the systems |
| 2 | The Old Road | Travel, ambushes | Mini-boss: the cheerful toll-keeper of a bridge to nowhere |
| 3 | Ember Hollow | Cooling lava | **Tamsin**, his apprentice: a firefly |
| 4 | Lanternfen (marsh village on stilts) | Lights, fog, wisps | **Rosamund Hollowmere**, his mother, who kept a lantern in the window for years: a lanternfly. Bun's lullaby was hers; the gap is her son's name |
| 5 | Glasswater | Ice bridges | **Ansel**: a water strider |
| 6 | Thimbleton (town of tailors and toymakers) | Stitching and raising terrain | **Cassius Penhallow**, his old rival, who tried to sew Vesper's name back into the world: a bagworm in a case of name-tags |
| 7 | Sky Ruins | Raising bridges between islands | The academy hive and its queen, headmistress **Morwenna Gale** |
| 8 | The Pale Orchard (Vesper's childhood home) | Growth, overgrowth | **Wren Hollowmere**, his little sister, erased with him and still living the same day in the orchard: a mayfly. Sorrel's grave; the hidden ending starts here |
| 9 | The Hollow Below | Everything | **Whiskers**, which finally speaks |

Corruption tier: 1 at Lantern Night (end of Act 1), 2 after Glasswater (end of Act 2), 3 after the Sky Ruins.

### The bosses are people Vesper knew
| Region | Boss | Who it was | What Mote learns |
|---|---|---|---|
| Ember Hollow | **Kindle**, a big friendly fire spirit who calls him "Master!"; underneath, a firefly | **Tamsin**, his apprentice, standing too close when he cast the Singularity | The crater the village sits in is where he burned the person who trusted him most |
| Glasswater | A water strider skating over the ice where a body is frozen, looking up | **Ansel**, who helped build the seal, felt the Hollow getting into him, locked his own door from the inside (the empty cottage) and walked out onto the lake | The second cup of tea was for Ansel |
| Sky Ruins | The academy as a hive, the headmistress its queen | His school, students and teachers | Vesper didn't find the Hollow, he *opened* it, as a student showing off. His cat **Sorrel** was in the room and was eaten first |
| The Hollow Below | **Whiskers**: cat, then mantis, then the rest of the Hollow coming up through the hole it has held open | The part of the Hollow small enough to slip through the seal | Everything |

### Scenes and camera
Dialogue scenes play with a dynamic camera that follows what's happening and whoever is speaking: close shots on the speaker, two-shots for back-and-forth, wide group shots for reactions, and moves of its own to whatever the scene is about (lanterns rising, the statue's hand, something arriving). Scripts carry `[cam: ...]` directions (see SCRIPT_ACT1.md); lines without one frame the speaker.

### Whiskers is silent
Whiskers never speaks ("mrow", then "meow") until the seal breaks right before the end and its true form is free. Then it talks, in Mote's own voice.

### The loop
Mote has done this before: remembered, reached the bottom, chosen to forget, woken in his cottage. The plaque wears off "every year". Maple's "since always, dear" is literally true.

### Brambleford is partly fake
Whiskers keeps the village cosy so Mote stays comfortable while the seal wears thin. Some villagers are real people who were erased along with Vesper; the rest are things the Hollow wears, arranged to make him want to stay.

**Everyone transforms**, real or not, because the Hollow is coming through everything. The difference is how they take it. **Fake villagers don't notice**: Maple hums while her wings unfold. **Real villagers know, and hide it**: Ida wears gloves to class, Fen wraps her arms in fishing net, Wick stops taking his hat off. They are ashamed and frightened, and ask Mote not to look. Real people also have full old-world names (like Vesper, Tamsin, Ansel, Sorrel); the fake ones have a single cute name and no surname. Real people age; fake ones never do. The fake villagers adore Whiskers; the real ones won't touch it.

| Villager | | Notes |
|---|---|---|
| Maple | fake (moth) | The Hollow's copy of **Margery**, Ansel's wife, who died on the ice with him. It kept her grief: the second cup |
| Bun | fake (grasshopper) | Has been "eight, since always". Runs laps round the statue "so he doesn't wake up", which is Whiskers' instruction |
| Hettie | fake (weevil) | The missing ingredient: the Hollow can't remember taste |
| Mayor Pudding | fake | Runs Lantern Night, gives the speech with the gap in it, keeps the town register |
| Clover & Pea | fake | Twins who finish each other's sentences; at the end, one centipede wearing two children, holding hands |
| Fen (Fenella Marsh) | real | Fisher at the pond, Ansel's sister. Won't go near the ice. Wraps her arms in net as they change |
| Ida (Ida Lark) | real | Schoolteacher, Vesper's old student. Sometimes calls Mote "Professor" by accident. Greyer every act; gloves on in class |
| Wick (Aldous Wick) | real | The tall silent lamplighter everyone avoids. Keeps the lights on because the dark is where it comes from. Stops taking his hat off |

### Clues (never explained; the player puts it together or doesn't)
Loop hints are spread across the whole world, not just Brambleford. Two running collectibles:
- **Husks**: empty Mote-shaped shells, like the skins cicadas leave, one or more in every region. The skins of earlier loops.
- **Notes to Myself**: notes in Mote's handwriting, more desperate the further you go. Some scratched out and rewritten (*don't trust the c—*).

- The town register: only three entries have surnames.
- Who hides their changes and who doesn't notice them; who ages and who doesn't.
- The fake villagers adore Whiskers; the real ones won't touch it.
- Tally marks scratched on the inside of the empty cottage's door, years of them.
- Wick's ledger: 41 Lantern Nights, each with the same note, *he came back*.
- Ida's old coursework, marked in Mote's handwriting.

### Endings: a choice, dark either way, for different reasons
- **Stay Mote (complicity).** Reseal it by forgetting again. To do it he must take back every memory he restored: Maple forgets Ansel's name again, the song gets its gap back. You keep your friends, knowing what most of them are. The last scene is the first scene: Mote wakes, Whiskers curled by the fire. It says "meow". It doesn't bother with "mrow" any more.
- **Become Vesper (loss).** Remember everything and kill the Hollow at full power. It works, and everything the Hollow was wearing comes apart, including every fake villager; Bun dissolves partway through a lap of the statue. Only Fen, Ida and Wick are left, and killing the Hollow doesn't undo what it did: they stay half-changed for good. The world remembers Vesper Hollowmere now: the hero, and the student who opened the Hollow. A tall, old, real-shaped man in a crater, and the statue finally has his face.
- **Possible hidden third:** find all of Sorrel's story and give the cat back. Bittersweet at best.

## Pillars (chosen)

1. **Runes are progression.** Runes are learned by exploring, reading tablets and recovering memories. Combinations are discovered, not taught. Drawing precision scales power. Rune locks gate doors and secrets.
2. **Terrain is a tool.** Dig, raise (pillars, walls, ramps, bridges), melt, freeze. Puzzles use the ground itself. Damage persists: the world keeps your craters.
4. **Drawing outside combat.** Brewing (stir patterns), gardening (growth runes), fishing, lighting lanterns, reading spellbooks by tracing.
5. **The cute world.** Familiar companion, cosmetic hats and robes, a home village that grows as you help it.
6. **Regions, each with its own terrain mechanic.**

## World structure: one open world

No waves or rounds. One continuous world you walk across: enemies roam, ambush and guard places, and fights happen wherever you are.

**Forgotten places, remembered roads.** The world forgot places along with him. Regions he can't remember are not on the map: the edge of what's known fades into a soft white mist, and roads stop in mid-air. When he recovers a memory, the road to the next region **fades back into existence** in front of you. It's whimsical on the surface (a path of glowing stones appearing), but every road that comes back is the seal getting weaker.

**The world is the crater.** Brambleford sits at the centre of the ancient crater from his last Singularity. The regions are arranged around its rim, and the paths between them are also gated by terrain that needs a relearned rune: a lava river (Ember Hollow's cooling rune), a cracked chasm (the raising rune), a frozen waterfall. **The Hollow Below is directly under the village.** The ending is digging straight down where the game began.

Tech: the world is split into terrain chunks that stream in around the player, each its own heightfield. Damage to each chunk is saved, so craters persist. Fog limits draw distance on phones.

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

Roaming enemies use the tier set by story progress. **Bosses escalate within the fight itself:**

- **Phase 1 (cute):** looks like a big friendly version of a tier-1 creature. The disguise is intact.
- **Phase 2 (cracks):** damage breaks the shell. Something uncanny shows through, and the arena changes (the ground splits, the palette drains).
- **Phase 3 (revealed):** the full grotesque form. Each boss was someone he knew, someone erased along with him. The final form shows a face, and at the end, a name.
- **After:** defeating a boss returns a memory, which is also a rune. The road to the next region appears, and the seal weakens.

Each boss fight is built around the region's terrain mechanic (lava, ice, bridges), so the arena itself is part of the puzzle.

Technique: one base model per family plus procedural mutation layers (extra eyes, teeth, tendrils, vertex-wobble shader, desaturated palette), so escalation is cheap to author. The world palette also cools and desaturates as acts progress, while the wizard always stays bright and cute. That contrast is the point.

## Build plan

The wave arena is replaced by open-world combat; its spells, effects and terrain carry over.

1. **Foundations** (done): an open world from streamed terrain chunks (with damage saved per chunk), roaming enemies in place of waves, saving to local storage, dialogue boxes with portraits, interact prompts, NPCs, and the mist edge with roads that appear.
2. **Brambleford + the familiar** (started: the village, three villagers, the statue, Whiskers, dialogue, the opening scene; the first quest and rune tutorial still to do): walk around the village, talk to people, the first quest, the tutorial runes (line, V). The familiar follows and talks.
3. **Ember Hollow slice:** the road appears, learn a new earth rune (raise ground), a lava puzzle, dig up the first mural (memory fragment #1), the first three-phase boss.
4. **Cosy loops:** brewing minigame, hats.
5. **Enemy tier system:** mutation layers; switch tier with story flags.

Open questions: what the Hollow actually is.

## Names and cast

- **Mote**: the wizard, as the village knows him. Cheerful, a little vague, sure he has always lived here.
- **Vesper Hollowmere**: who he was. Nobody remembers the name. The statue's plaque wears it off every year: `V····· H·······E`.
- **Whiskers**: his familiar, a praying mantis who is completely certain it is a cat. Collar, bell, says "mrow", grooms its serrated forelegs. **It is the true evil of the world** (see below). After the first memory it says "meow" for the first time, and it sounds practised.
- **Old Maple**: kindly, forgetful in a way that is starting to look like a pattern. "Since always, dear."
- **Bun**: a kid in a bunny hood who runs laps round the statue "so he doesn't wake up".
- **Hettie**: the baker. Gives out sweetbuns (full heal). Tells you about the statue.
- **The statue**: a tall hooded, bearded wizard, face worn smooth, staff raised, the other hand held out as if holding something back. Nothing about it looks like Mote, because Mote's chibi body is not Vesper's real shape. A small stone **cat** sits at its feet. Nobody has ever mentioned the cat. Whiskers goes quiet when you look at it.
- **The empty cottage**: locked from the inside.

## The true enemy: Whiskers

The cute mantis is the thing the world forgot to be afraid of. Working outline (to refine):

- Vesper Hollowmere sealed something away, and the seal cost him his memory, his shape and the world's memory of him. That something was a bug: a hunger that eats what things *are* and wears what's left.
- Vesper's real familiar was a cat (the stone cat at the statue's feet). Whiskers is what is wearing the cat's place. It "thinks it's a cat" because it ate one.
- It stays next to Mote because Mote is the seal. Every memory he recovers loosens it. Whiskers *wants* him to remember, while acting nervous about it.
- **Tells, from subtle to obvious**: says "mrow" until the first memory, then a practised "meow". Every minute or so, while Mote walks away, it freezes, swivels its head round to watch him, and its pupils shrink (built). Later ideas: an extra pair of legs in one frame of the walk cycle; its shadow is the wrong shape; villagers who pet it forget their own names; the collar bell stops ringing.

## Enemy escalation is bug-ification

Everything that turns grotesque turns more *insect*, because it is all becoming Whiskers' kind. Each tier is a mutation layer on the cute base enemies:

1. **Cute**: round blobs with eyes. No bug traits.
2. **Something off**: a pair of thin jointed legs under the body, antennae, eyes that are slightly too glossy and faceted.
3. **Clearly bugs**: mandibles that open sideways, segmented bodies, chitin plates where the fur was, compound-eye clusters, clicking audio.
4. **Should not exist**: amorphous masses of legs, wings and mandibles with no fixed shape, vertex-wobbling chitin, too many eyes, moving in a skitter that ignores the floor.

### Who changes, and how

- **Commons** (weak, plentiful) and **elites** (rarer, tougher, a modifier or two) never transform in front of you. They simply *are* further along each time the story moves on: the world's corruption tier is a story flag, and every creature spawned after it changes is built at that tier.
- **NPCs drift the same way.** Villagers pick up bug traits as the story progresses, a little at a time, and nobody remarks on it: Maple's fingers have one joint too many, Bun's hood ears start to look like antennae, Hettie's sweetbuns have something in them that clicks. Their dialogue stays cheerful.
- **Bosses are the only things that transform live.** Each is a big story beat, fought in three scripted stages that peel back its cute shape into the bug underneath. The final boss is Whiskers itself, the same way: cat, mantis, then the thing under both.

**Built so far**: the world's corruption tier (0 to 3) is saved; it rises to 1 after the first memory. The wild things are toon creatures in the villagers' style, and each region has its own: a common melee critter, a heavy and a caster. Brambleford Crater has Brambleberries (a hopping berry with a leaf sprout), Thistlehogs (a chubby hedgehog) and Glimwicks (a hooded candle spirit whose flame is its spell). The Old Road has Dustbuns (dust bunnies with long ears), Stumpkins (walking stumps with a moss cap and a mushroom) and Puffcaps (floating mushrooms holding out a glowing spore). Ember Hollow has Cinderlings (lumps of coal with flame hair), Kilnbacks (tortoises whose shell is a brick kiln) and Sootwisps (soot clouds carrying a coal); these three don't mind the molten ground. Elites take names from their kind. Corruption changes their shape rather than adding parts: the sprout becomes antennae, the eyes turn glossy and the feet come to points (1); the round body pinches forward and grows a glossy abdomen behind, with six thin jointed legs, mandibles and eyes slid round to the sides; the Glimwick's legs hang from under its cloak (2); the cute face is a mask held slightly in front of a dark shell with compound eyes, and a long segmented body trails behind; the Glimwick's hood is empty and a larva hangs below it (3). Each villager becomes a different insect, and it shows in how they act before it shows in their body. Maple becomes a moth: she only ever looks up at the sky (1); feathery antennae, big dark moth eyes, a fluffy collar, wings folded down her back like a shawl and a cane that is really a leg (2); she hovers on spread wings whose markings are her own smiling face, a coiled tongue under her chin (3). Bun becomes a grasshopper: hood ears that twitch on their own and hops that stop at the top (1); hind legs, antennae, eyes on the sides, always chewing (2); a grasshopper's head fills the hood and Bun's face is on its belly (3). Hettie becomes a weevil: kneading that never stops and a head that snaps round (1); a glossy shell on her back, six eyes and a second pair of hands kneading under the apron (2); the shell splits open on wings, a long snout grows out of her smile, six legs, bent over with her arms to the ground (3). Their dialogue portraits change too. Buildings: a roof a little off and a window too high (1); walls too tall, the roof turned the wrong way, doors at the wrong height, windows where windows shouldn't be (2); roofs floating or upside down, stacked doors, houses leaning (3). The air turns greener as the tier rises. Elites (about 1 in 12 spawns) have a name, a modifier (Swift, Armored, or Brood, which bursts into grunts), triple-plus health and are one tier further along; killing one heals you. The journal has a dev row to preview each tier.

A roguelike-style ladder, then: commons to fight through, elites as tougher encounters guarding places worth reaching, bosses as story beats that also push the world's corruption tier up a step.

## RPG layer (Skyrim-style)

The story is an RPG first: you choose what to do, the world remembers it, and Mote gets stronger by doing things rather than by grinding a level number.

- **Skills improve by use (built).** Each spell school (Arcane, Fire, Frost, Storm) gains experience from the damage it deals; each skill level adds 5% damage. Every three skill-ups is a character level (+8 health, +6 mana). Later: a perk constellation per school, picked at level-up (fireballs that split, frost that lingers, chains that jump further).
- **Quests with stages (built).** A journal (button, or J) lists active and finished quests and the current objective; tap one to track it. A compass at the top points at the tracked objective. "Quest started / updated / complete" notices.
  - Main quest: *The Glimmer* (find the shard, follow the road, explore Ember Hollow).
  - Side quest: *Bun's Lucky Marble* (find it by the big old stump, bring it back, get the Shiny Shell, "found in Whiskers' bed").
- **Pockets (built, small).** Quest items and keepsakes with a line of flavour text each. Later: consumables (sweetbuns, potions from brewing), hats with small bonuses, trinkets that change a spell.
- **Next:**
  - Side quests from every villager, each with a cosy surface and a dark under-layer, and dialogue choices whose answers are remembered (and sometimes come back).
  - Places to discover off the road (shrines, ruins, a sealed well) that show "discovered" and go on the map.
  - A map screen of the remembered land, mist and all.
  - Elites guarding optional places with good loot; bosses as story beats.
  - Reputation with the village that changes how people greet you (and what they won't say).
