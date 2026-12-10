import * as THREE from 'three';

// Corruption: everything slowly becomes Whiskers' kind. The world has a tier
// (0..3) that rises with the story. Creatures and villagers built after it
// rises are further gone (see creatures.js for the wild things); buildings go
// wrong. Only bosses change live.

import { SHELL, LEGM, GLOSS, HI, makeLeg, cluster } from './creatures.js';

export function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296); }

const rod = new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
const _y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
function bone(a, b, th, mat = LEGM) { // a thin rod from a to b
  _d.subVectors(b, a); const m = new THREE.Mesh(rod, mat); m.position.copy(a); m.scale.set(th, _d.length(), th); m.quaternion.setFromUnitVectors(_y, _d.normalize()); return m;
}
// a waist pinched into segments, like something that only learned the outline of a dress
const pinched = new THREE.LatheGeometry([[0.001, 0], [0.46, 0.02], [0.48, 0.12], [0.36, 0.3], [0.15, 0.42], [0.3, 0.52], [0.32, 0.64], [0.13, 0.75], [0.24, 0.83], [0.2, 0.9], [0.001, 0.92]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
const maskGeo = new THREE.SphereGeometry(0.5, 22, 16, 0, Math.PI, 0, Math.PI);
const ball = new THREE.SphereGeometry(1, 14, 10);

// Villagers drift too. Nobody says anything about it.
//  1  how they move: they stop blinking, heads snap to where they're looking, now and then a tilt held too long
//  2  the body: long jointed arms, eyes slid round to the sides, hair hardened to shell, waist pinched to segments, a split for a mouth
//  3  the face is a mask over something with compound eyes; the hem is too short for what's under it
export function corruptVillager(K, v, id, tier) {
  if (tier <= 0) return;
  const { head, rig, hands } = v;
  v.uncanny = tier;
  if (tier === 1) for (const e of v.eyes) { const s = new THREE.Mesh(ball, HI); s.scale.setScalar(0.016); s.position.set(-0.03, -0.04, 0.04); e.add(s); } // too glossy
  if (tier >= 2) {
    // arms: shoulder, up past the head to an elbow, down to the mitten
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, H = hands[i].position, S = new THREE.Vector3(0.26 * s, 0.76, 0), E = new THREE.Vector3(0.68 * s, 1.08, (H.z + S.z) * 0.4);
      rig.add(bone(S, E, 0.028), bone(E, H, 0.024));
    }
    // eyes slide round to the sides of the head, big and glossy
    for (const e of v.eyes) e.visible = false;
    v.eyes = [-1, 1].map(s => {
      const e = new THREE.Group(); e.position.set(0.37 * s, 0.0, 0.3); e.rotation.y = 0.95 * s; head.add(e);
      const b = K.ink(new THREE.Mesh(ball, GLOSS)); b.scale.set(0.09, 0.13, 0.06); e.add(b);
      const h = new THREE.Mesh(ball, HI); h.scale.setScalar(0.022); h.position.set(0.02 * s, 0.05, 0.05); e.add(h);
      return e;
    });
    for (const b of v.blush) b.visible = false;
    v.mouth.rotation.z = Math.PI / 2; v.mouth.scale.set(1.4, 0.6, 1); // a split, not a smile
    // hair hardens into a glossy shell
    const hc = v.hairs[0].material.color, shellHair = new THREE.MeshPhongMaterial({ color: hc.clone().multiplyScalar(0.55), specular: 0x9fe8c0, shininess: 90, emissive: hc.clone().multiplyScalar(0.08) });
    for (const h of v.hairs) h.material = shellHair;
    v.body.geometry = pinched; v.body.children[0].geometry = pinched;
    if (id === 'bun') { const ears = []; head.traverse(o => { if (o.isMesh && o.geometry.type === 'CapsuleGeometry' && !o.material.isShaderMaterial) ears.push(o); }); for (const o of ears) { o.scale.x *= 0.3; o.scale.z *= 0.5; o.material = SHELL; } } // the ears were antennae all along
  }
  if (tier >= 3) {
    // the face is a mask now. what wears it is wider than it is.
    v.skull.geometry = maskGeo; v.skull.children[0].geometry = maskGeo;
    v.back.visible = false;
    // the face, hair and all, moves as one piece, held a little forward and not quite straight
    const mask = new THREE.Group(); head.add(mask);
    for (const o of [v.skull, v.mouth, ...v.eyes, ...v.blush, ...v.hairs.filter(h => h !== v.back)]) mask.add(o);
    mask.position.set(0.04, -0.03, 0.14); mask.rotation.set(0.06, 0.12, -0.16); v.mask = mask;
    const under = K.ink(new THREE.Mesh(ball, SHELL)); under.scale.set(0.64, 0.46, 0.5); under.position.set(0, 0.06, -0.18); head.add(under);
    for (const s of [-1, 1]) { const c = cluster(K, 5, 0.08); c.position.set(0.6 * s, 0.24, -0.02); c.rotation.y = 0.8 * s; head.add(c); }
    // a neck that's too long
    head.position.y += 0.32; rig.add(bone(new THREE.Vector3(0, 0.86, -0.02), new THREE.Vector3(0, 1.2, -0.04), 0.07, SHELL));
    // the hem rides up, and under it
    v.body.scale.y = 0.72; v.body.position.y = 0.34;
    for (const f of v.feet) f.visible = false;
    v.legs = [];
    for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const L = makeLeg(x, 0.36, 0.26, 0.03); L.hip.position.set(0.16 * x, 0.36, 0.12 * z); L.hip.rotation.y = -x * z * 0.5; rig.add(L.hip); v.legs.push(L); }
    // and it goes on behind
    for (let i = 0; i < 3; i++) { const a = K.ink(new THREE.Mesh(ball, SHELL)); const r = 0.3 - i * 0.06; a.scale.set(r, r * 0.8, r * 1.1); a.position.set(0, 0.52 - i * 0.08, -0.45 - i * 0.32); rig.add(a); }
  }
}

// Buildings go wrong: returns adjusted cottage options. rnd is seeded per house so it's stable.
export function corruptCottage(o, tier, rnd) {
  if (tier <= 0) return o;
  const c = { ...o, warp: { tier } };
  const w = c.warp;
  if (tier === 1) { // barely: a roof a little off, a window too high, the chimney leaning
    w.roofShift = (rnd() - 0.5) * 0.7; w.roofYaw = (rnd() - 0.5) * 0.12; w.winLift = 0.4 + rnd() * 0.3; w.chimneyLean = 0.25;
  } else if (tier === 2) { // walls the wrong size, the roof the wrong way round, the door in the wrong place
    c.wallH = (o.wallH ?? 2.6) * (1.4 + rnd() * 0.4); w.roofYaw = Math.PI / 2; w.roofShift = (rnd() - 0.5) * 1.6; w.roofSink = 1.0;
    w.doorY = 1.6 + rnd(); w.winLift = 0.9; w.extraWin = 3; w.chimneyLean = -0.6; w.lean = (rnd() - 0.5) * 0.12;
  } else { // the house forgot what a house is
    c.wallH = (o.wallH ?? 2.6) * (2 + rnd()); c.w = o.w * 0.7; w.roofYaw = rnd() * 3; w.roofShift = (rnd() - 0.5) * 3; w.roofFloat = 1.5 + rnd() * 2; w.roofFlip = rnd() < 0.5;
    w.doorY = 3 + rnd() * 2; w.doors = 2; w.winLift = 1.6; w.extraWin = 7; w.chimneyLean = 1.2; w.lean = (rnd() - 0.5) * 0.3;
  }
  return c;
}
