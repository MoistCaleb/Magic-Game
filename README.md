# Runecaster

A real-time 3D mobile wizard game. You move with a virtual joystick and cast spells by drawing runes on the screen.

## Play

Open `index.html` through any static web server, for example `npx serve .`, then open it on your phone. It's plain HTML, JS and Three.js with no build step, so it can be hosted on GitHub Pages as is.

- **Left side of the screen**: hold and drag to move
- **Anywhere else**: draw a rune to cast. You can move with one thumb and draw with the other.
- On desktop, use WASD to move and drag the mouse to draw.

| Rune | Spell | Mana |
|---|---|---|
| `/` straight swipe | **Arcane Bolt**: fires in the swipe direction and pierces up to 3 enemies | 6 |
| `V` | **Fireball**: homes on the nearest enemy and explodes | 22 |
| `O` circle | **Frost Nova**: ice-spike shockwave that freezes enemies. Frozen enemies take +50% damage. | 30 |
| `Z` | **Chain Lightning**: sky strikes that chain through up to 7 enemies | 30 |
| `△` triangle | **Meteor Storm**: slow motion plus 12 meteors | 55 |

## Code

- `game.js`: rendering (Three.js with bloom), spells and effects, enemies, waves, input and HUD
- `recognizer.js`: rune recognition (a variant of the $1 unistroke recognizer)
- `lib/three/`: Three.js r170, vendored so the game works offline
