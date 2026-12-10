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
const ball = new THREE.SphereGeometry(1, 14, 10);
const halfBall = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WINGM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.95, 0.8), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
const glossEye = (K, x, y, z, sx, sy, sz, rotY = 0) => { const e = new THREE.Group(); e.position.set(x, y, z); e.rotation.y = rotY; const b = K.ink(new THREE.Mesh(ball, GLOSS)); b.scale.set(sx, sy, sz); e.add(b); const h = new THREE.Mesh(ball, HI); h.scale.setScalar(sx * 0.22); h.position.set(sx * 0.2, sy * 0.4, sz * 0.8); e.add(h); return e; };
function snapHead(v, dt, look) { // the head doesn't turn, it's just pointing somewhere else now
  if (Math.abs(look - v.head.rotation.y) > 0.3 || Math.random() < dt * 0.4) v.head.rotation.y = look + (Math.random() - 0.5) * 0.2;
  v.tiltT = (v.tiltT ?? 3 + Math.random() * 5) - dt;
  if (v.tiltT < 0) { v.tilt = v.tilt ? 0 : (Math.random() < 0.5 ? -1 : 1) * 0.6; v.tiltT = v.tilt ? 0.8 + Math.random() * 1.2 : 4 + Math.random() * 6; }
  v.head.rotation.z = v.tilt || 0;
}

// Villagers drift too, and nobody says anything about it. Each becomes a
// different insect, and it starts with how they act before it shows.
//   Maple:  a moth. Looks only at the sky; then antennae, moth eyes and wings
//           folded like a shawl, her cane a leg; at the end she hovers, and the
//           markings on her wings are her own smiling face.
//   Bun:    a grasshopper. Ears that twitch on their own, hops that stop at the
//           top; then hind legs and chewing; at the end a grasshopper's head
//           fills the hood and Bun's face is on its belly.
//   Hettie: a weevil. Kneads and never stops; then a shell on her back, more
//           eyes, a second pair of hands under the apron; at the end the shell
//           splits, a long snout grows out of her face, six legs, bent over.
export function corruptVillager(K, v, id, tier) {
  if (tier <= 0) return;
  v.uncanny = tier;
  ({ maple, bun, hettie })[id]?.(K, v, tier);
}

function maple(K, v, tier) {
  const { head, rig, x } = v, wings = [];
  if (tier >= 2) {
    x.bun.visible = false;
    // feathery antennae where the hair bun was
    const fur = K.toon(0xeee6dc, 0.25);
    for (const s of [-1, 1]) {
      const a = new THREE.Group(); a.position.set(0.12 * s, 0.4, -0.05); a.rotation.set(-0.35, 0, -0.4 * s); head.add(a);
      a.add(bone(V(0, 0, 0), V(0, 0.62, 0), 0.016, LEGM));
      for (let i = 1; i <= 6; i++) for (const k of [-1, 1]) a.add(bone(V(0, i * 0.09, 0), V(k * 0.12 * (1 - i / 8), i * 0.09 + 0.07, 0), 0.008, LEGM));
    }
    // big dark moth eyes
    for (const e of v.eyes) e.visible = false;
    v.eyes = [-1, 1].map(s => { const e = glossEye(K, 0.25 * s, 0.0, 0.33, 0.15, 0.17, 0.11, 0.5 * s); head.add(e); return e; });
    for (const b of v.blush) b.visible = false;
    // the scarf goes fluffy, like a thorax
    x.scarf.material = fur; x.scarf.scale.set(1.25, 1.25, 1.6);
    // the cane is a leg
    x.prop.visible = false;
    rig.add(bone(V(0.48, 0.62, 0.18), V(0.66, 0.4, 0.26), 0.025), bone(V(0.66, 0.4, 0.26), V(0.52, 0, 0.32), 0.02));
  }
  const wingM = K.toon(0xb9a48c, 0.2), spotM = K.basic(0x3a2a40), cream = K.basic(0xfff1d8);
  if (tier === 2) for (const s of [-1, 1]) { // folded down her back like a shawl
    const w = K.ink(new THREE.Mesh(ball, wingM)); w.scale.set(0.3, 0.6, 0.05); w.position.set(0.18 * s, 0.5, -0.36); w.rotation.set(0.25, 0.3 * s, 0.12 * s); rig.add(w);
    const sp = new THREE.Mesh(ball, spotM); sp.scale.set(0.08, 0.1, 0.03); sp.position.set(0.2 * s, 0.55, -0.4); rig.add(sp);
  }
  if (tier >= 3) {
    // wings spread wide, and on each one: her face
    for (const s of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(0.1 * s, 0.8, -0.3); rig.add(p); wings.push(p); p.userData.s = s;
      const w = K.ink(new THREE.Mesh(ball, wingM)); w.scale.set(0.85, 0.7, 0.04); w.position.set(0.82 * s, 0.25, 0); p.add(w);
      const w2 = K.ink(new THREE.Mesh(ball, wingM)); w2.scale.set(0.5, 0.45, 0.04); w2.position.set(0.55 * s, -0.45, 0.01); p.add(w2);
      const face = new THREE.Group(); face.position.set(0.85 * s, 0.28, -0.045); face.rotation.y = Math.PI; p.add(face);
      const disc = new THREE.Mesh(ball, cream); disc.scale.set(0.34, 0.3, 0.01); face.add(disc);
      for (const k of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 5, 12, Math.PI), spotM); eye.position.set(0.12 * k, 0.04, 0.02); face.add(eye);
        const bl = new THREE.Mesh(ball, K.basic(0xff9aa8)); bl.scale.set(0.06, 0.035, 0.01); bl.position.set(0.2 * k, -0.06, 0.02); face.add(bl);
      }
      const sm = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 4, 10, Math.PI), spotM); sm.rotation.z = Math.PI; sm.position.set(0, -0.08, 0.02); face.add(sm);
    }
    // a coiled tongue under the smile
    const pro = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 5, 16, Math.PI * 1.8), LEGM); pro.position.set(0, -0.26, 0.42); pro.rotation.y = Math.PI / 2; head.add(pro);
    // she doesn't stand any more; thin legs hang from under the hem
    for (const f of v.feet) f.visible = false;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, r = 0.28; rig.add(bone(V(Math.cos(a) * r, 0.12, Math.sin(a) * r), V(Math.cos(a) * r * 1.5, -0.22, Math.sin(a) * r * 1.5), 0.018)); }
  }
  v.quirk = (v, dt, t) => { // she only looks up, at the sky
    v.head.rotation.y = Math.sin(t * 0.3) * 0.25; v.head.rotation.z = 0;
    v.head.rotation.x = -0.5 - (tier >= 3 ? 0.35 : 0) + Math.sin(t * 0.7) * 0.05;
    for (const w of wings) w.rotation.y = w.userData.s * (-0.2 + Math.sin(t * 2.6) * 0.45);
    if (tier >= 3) v.rig.position.y = 0.4 + Math.sin(t * 2.6) * 0.08;
  };
}

function bun(K, v, tier) {
  const { head, rig, x } = v, mands = [];
  const ear0 = x.ears.map(e => e.rotation.clone());
  if (tier >= 2) {
    // the ears were antennae all along
    for (const e of x.ears) { e.scale.set(e.scale.x * 0.25, e.scale.y * 1.7, e.scale.z * 0.5); e.material = SHELL; e.position.y += 0.2; }
    // hind legs, folded and ready
    const leg = K.toon(0xe8c23a, 0.2);
    for (const s of [-1, 1]) {
      const hip = V(0.3 * s, 0.35, -0.2), knee = V(0.46 * s, 1.05, -0.62), foot = V(0.4 * s, 0.02, -0.42);
      rig.add(K.limb(hip, knee, 0.12, leg), K.limb(knee, foot, 0.055, leg));
      for (let i = 1; i < 4; i++) rig.add(bone(knee.clone().lerp(foot, i / 4), knee.clone().lerp(foot, i / 4).add(V(0.05 * s, 0.04, -0.07)), 0.01));
    }
    for (const f of v.feet) f.visible = false;
    for (const e of v.eyes) e.visible = false;
    v.oldEyes = v.eyes;
    v.eyes = [-1, 1].map(s => { const e = glossEye(K, 0.36 * s, 0.02, 0.3, 0.09, 0.14, 0.07, 0.95 * s); head.add(e); return e; });
    for (const s of [-1, 1]) { const m = K.ink(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 5, 10, 1.6), SHELL)); m.position.set(0.04 * s, -0.17, 0.47); m.rotation.set(Math.PI / 2, 0, s > 0 ? Math.PI - 0.3 : 0.3); m.userData.s = s; head.add(m); mands.push(m); }
  }
  if (tier >= 3) {
    // the hood holds something else now. Bun's face is lower down.
    const face = new THREE.Group(); face.position.set(0, 0.42, 0.36); face.scale.setScalar(0.62); rig.add(face);
    for (const o of [v.skull, v.mouth, ...v.blush, ...v.oldEyes]) { face.add(o); o.visible = true; }
    for (const e of v.eyes) e.visible = false;
    v.eyes = v.oldEyes;
    for (const h of v.hairs) h.visible = false;
    for (const m of mands) m.visible = false;
    mands.length = 0;
    const green = K.toon(0x9ccf5a, 0.2);
    const g = K.ink(new THREE.Mesh(ball, green)); g.scale.set(0.4, 0.42, 0.58); g.position.set(0, -0.04, 0.3); g.rotation.x = 0.3; head.add(g);
    for (const s of [-1, 1]) head.add(glossEye(K, 0.32 * s, 0.14, 0.42, 0.12, 0.17, 0.1, 0.7 * s));
    for (const s of [-1, 1]) { const m = K.ink(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 5, 10, 1.6), SHELL)); m.position.set(0.06 * s, -0.38, 0.72); m.rotation.set(Math.PI / 2, 0, s > 0 ? Math.PI - 0.3 : 0.3); m.userData.s = s; head.add(m); mands.push(m); }
  }
  const amp = [0, 0.14, 0.32, 0.9][tier];
  v.quirk = (v, dt, t, look, bounce) => {
    // ears twitch on their own
    x.ears.forEach((e, i) => { e.rotation.x = ear0[i].x + (tier >= 2 ? -0.5 : 0) + (Math.sin(t * 11 + i * 2.3) > 0.8 ? 0.45 : 0); });
    // hops that stop at the top for a moment
    const h = Math.min(1, Math.abs(Math.sin(t * 4.5)) * 1.25);
    v.rig.position.y = bounce * h * amp; v.rig.scale.y = 1 - (tier >= 2 ? 0.08 : 0) + (bounce && h < 0.3 ? -0.08 : 0);
    for (const m of mands) m.rotation.y = m.userData.s * Math.abs(Math.sin(t * 10)) * 0.4; // always chewing
    if (tier >= 3) v.head.rotation.set(0.1, 0, 0);
  };
}

function hettie(K, v, tier) {
  const { head, rig, hands, x } = v, lowHands = [], shells = [];
  const h0 = hands.map(h => h.position.clone()), p0 = x.prop.position.clone();
  if (tier >= 2) {
    // a shell on her back
    const shell = new THREE.MeshPhongMaterial({ color: 0x264a32, specular: 0xb0ffc8, shininess: 80, emissive: 0x08140c });
    for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(0.02 * s, 0.85, -0.2); rig.add(p); const m = K.ink(new THREE.Mesh(halfBall, shell)); m.scale.set(0.24, 0.62, 0.3); m.rotation.set(Math.PI, 0, 0); m.position.set(0.17 * s, 0, -0.06); p.add(m); p.userData.s = s; shells.push(p); }
    // more eyes
    for (const e of v.eyes) e.visible = false;
    v.eyes = [];
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const e = glossEye(K, s * (0.12 + i * 0.1), 0.02 + (i === 1 ? 0.05 : 0) - i * 0.02, 0.45 - i * 0.05, 0.045, 0.06, 0.04, s * i * 0.3); head.add(e); v.eyes.push(e); }
    // and a second pair of hands, kneading under the apron
    for (const s of [-1, 1]) { const h = K.mesh(new THREE.SphereGeometry(0.08, 8, 6), v.skin, 0.14 * s, 0.24, 0.36); rig.add(h, bone(V(0.2 * s, 0.4, 0.1), V(0.14 * s, 0.24, 0.34), 0.018)); lowHands.push(h); }
  }
  if (tier >= 3) {
    // the shell opens, and wings
    for (const p of shells) { p.rotation.set(-0.2, p.userData.s * 0.5, p.userData.s * 0.6); const w = new THREE.Mesh(ball, WINGM); w.scale.set(0.35, 0.9, 0.02); w.position.set(0.25 * p.userData.s, -0.3, -0.25); w.rotation.z = -0.3 * p.userData.s; p.add(w); }
    // a snout grows from where her smile was
    v.mouth.visible = false;
    const pts = [V(0, -0.12, 0.44), V(0, -0.2, 0.68), V(0, -0.38, 0.86), V(0, -0.62, 0.92)];
    for (let i = 0; i < 3; i++) head.add(K.limb(pts[i], pts[i + 1], 0.07 - i * 0.015, SHELL));
    for (const s of [-1, 1]) { const m = K.ink(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.013, 5, 10, 1.6), SHELL)); m.position.set(0.03 * s, -0.66, 0.92); m.rotation.set(0, 0, s > 0 ? Math.PI - 0.3 : 0.3); head.add(m); }
    // six legs under the apron, and her arms reach the ground
    for (const f of v.feet) f.visible = false;
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, row = i >> 1, L = makeLeg(s, 0.3, 0.24, 0.025); L.hip.position.set(0.18 * s, 0.3, 0.15 - row * 0.18); L.hip.rotation.y = s * (row - 1) * 0.5; rig.add(L.hip); }
    x.prop.visible = false;
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; hands[i].position.set(0.4 * s, -0.05, 0.75); h0[i].copy(hands[i].position); rig.add(bone(V(0.3 * s, 0.78, 0.05), V(0.62 * s, 0.95, 0.3), 0.026), bone(V(0.62 * s, 0.95, 0.3), hands[i].position, 0.022)); }
  }
  v.quirk = (v, dt, t, look) => {
    // kneading, kneading, kneading
    const k = Math.sin(t * 6) * 0.08;
    if (tier < 3) { hands.forEach((h, i) => h.position.z = h0[i].z + k); x.prop.position.z = p0.z + k; }
    lowHands.forEach((h, i) => h.position.z = 0.36 + Math.sin(t * 6 + 1.5 + i) * 0.06);
    snapHead(v, dt, look);
    if (tier >= 3) { v.rig.rotation.x = 0.4; v.head.rotation.x = -0.3; }
  };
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
