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
| `V` | **Fireball**: homes on the nearest enemy, 60 dmg explosion | 20 | Reliable crowd damage |
| `O` circle | **Frost Nova**: 18 dmg, freezes nearby enemies for 2.2s; frozen enemies take +25% damage | 28 | Panic button and setup |
| `Z` | **Chain Lightning**: 40 dmg, chains to up to 5 enemies (−20% per jump) | 32 | Cleanup on spread-out enemies |
| `△` triangle | **Meteor Storm**: slow motion, 9 meteors (5 aimed at enemies), 50 dmg each | 60 | Big finisher, leaves you low on mana |

Mana regenerates at 13 per second.

## Code

- `game.js`: rendering (Three.js with bloom), spells and effects, enemies, waves, input and HUD
- `recognizer.js`: rune recognition (a variant of the $1 unistroke recognizer)
- `lib/three/`: Three.js r170, vendored so the game works offline
