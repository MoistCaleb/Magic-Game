import * as THREE from 'three';

// Corruption: everything slowly becomes Whiskers' kind. The world has a tier
// (0..3) that rises with the story. Creatures and villagers built after it
// rises carry more bug traits; buildings go wrong. Only bosses change live.
//   0  cute
//   1  something's off: thin jointed legs, antennae, eyes too glossy
//   2  clearly bugs: mandibles, chitin plates, compound-eye clusters, more legs
//   3  shouldn't exist: shapeless masses of legs, wings, mouths and eyes

export const CHITIN = new THREE.MeshStandardMaterial({ color: 0x1d2a22, emissive: 0x0b1610, roughness: 0.25, metalness: 0.5, flatShading: true });
const LEG = new THREE.MeshStandardMaterial({ color: 0x241a26, roughness: 0.4, metalness: 0.3 });
const WING = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.9, 0.7), transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
const SHINE = new THREE.MeshBasicMaterial({ color: 0xffffff });
const COMPOUND = new THREE.MeshStandardMaterial({ color: 0x0c1a12, emissive: 0x1c4a2a, roughness: 0.1, metalness: 0.8, flatShading: true });
const segGeo = new THREE.CylinderGeometry(1, 0.7, 1, 5).translate(0, 0.5, 0);
const mandGeo = new THREE.ConeGeometry(1, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const facetGeo = new THREE.IcosahedronGeometry(1, 0);
const wingGeo = new THREE.CircleGeometry(1, 10).scale(0.45, 1, 1).translate(0, 1, 0);
const plateGeo = new THREE.SphereGeometry(1, 7, 5, 0, Math.PI * 2, 0, Math.PI / 2);
const _y = new THREE.Vector3(0, 1, 0);

export function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296); }

// A two-segment jointed leg: thigh out from the hip, shin down to the foot.
function makeLeg(len, thick) {
  const hip = new THREE.Group(), knee = new THREE.Group();
  const a = new THREE.Mesh(segGeo, LEG); a.scale.set(thick, len * 0.5, thick); hip.add(a);
  knee.position.y = len * 0.5; hip.add(knee);
  const b = new THREE.Mesh(segGeo, LEG); b.scale.set(thick * 0.8, len * 0.62, thick * 0.8); knee.add(b);
  knee.rotation.z = 2.2; // fold back down
  return { hip, knee };
}

// Add bug traits to an enemy group. r = body radius, y0 = how high the body floats.
// Returns animation handles for animBug().
export function addBugParts(g, r, tier, y0, rnd = Math.random) {
  const B = { legs: [], mands: [], wings: [], wob: null, tier, antennae: [] };
  if (tier <= 0) return B;
  const nLegs = tier === 1 ? 4 : tier === 2 ? 6 : 8 + (rnd() * 4 | 0);
  for (let i = 0; i < nLegs; i++) {
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2) / Math.max(1, Math.ceil(nLegs / 2) - 1);
    const L = makeLeg(y0 * 1.1 + r * 0.6, 0.035 + r * 0.03);
    const h = L.hip;
    if (tier < 3) { h.position.set(side * r * 0.55, -r * 0.35, (0.5 - k) * r * 1.1); h.rotation.set(0, 0, side * -1.05); }
    else { // everywhere, at wrong angles
      const a = rnd() * Math.PI * 2, el = (rnd() - 0.3) * 2.2;
      h.position.set(Math.cos(a) * r * 0.7, Math.sin(el) * r * 0.6, Math.sin(a) * r * 0.7);
      h.quaternion.setFromUnitVectors(_y, new THREE.Vector3(Math.cos(a), Math.sin(el) + 0.2, Math.sin(a)).normalize());
    }
    h.userData.base = h.rotation.clone(); h.userData.ph = rnd() * 6;
    g.add(h); B.legs.push(L);
  }
  // antennae
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * r * 0.3, r * 0.75, r * 0.35); a.rotation.set(0.5, 0, -s * 0.45); g.add(a);
    const st = new THREE.Mesh(segGeo, LEG); st.scale.set(0.02 + r * 0.01, r * 1.1, 0.02 + r * 0.01); a.add(st);
    const tip = new THREE.Mesh(facetGeo, LEG); tip.scale.setScalar(0.05 + r * 0.03); tip.position.y = r * 1.1; a.add(tip);
    B.antennae.push(a);
  }
  if (tier >= 2) {
    // sideways mandibles
    const sets = tier === 3 ? 2 + (rnd() * 2 | 0) : 1;
    for (let k = 0; k < sets; k++) {
      const yy = -r * 0.2 + k * r * 0.45, zz = r * (0.75 - k * 0.1), rot = tier === 3 ? (rnd() - 0.5) * 1.5 : 0;
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(mandGeo, CHITIN); m.scale.set(r * 0.1, r * 0.1, r * 0.55);
        m.position.set(s * r * 0.22, yy, zz); m.userData.s = s; m.userData.rot = rot; g.add(m); B.mands.push(m);
      }
    }
    // chitin plates on the back
    const plates = tier === 3 ? 6 : 3;
    for (let i = 0; i < plates; i++) {
      const p = new THREE.Mesh(plateGeo, CHITIN); const t = i / Math.max(1, plates - 1);
      p.scale.set(r * 0.75, r * 0.3, r * 0.45); p.position.set(tier === 3 ? (rnd() - 0.5) * r : 0, r * (0.55 - Math.abs(t - 0.5) * 0.3), r * (0.4 - t * 0.9));
      p.rotation.x = -0.4 + t * 0.6; if (tier === 3) p.rotation.z = (rnd() - 0.5) * 2; g.add(p);
    }
    // compound-eye clusters
    const eyes = tier === 3 ? 10 + (rnd() * 8 | 0) : 5;
    for (let i = 0; i < eyes; i++) {
      const e = new THREE.Mesh(facetGeo, COMPOUND), a = (rnd() - 0.5) * (tier === 3 ? 4 : 1.4), el = (rnd() - 0.2) * (tier === 3 ? 2 : 0.6);
      e.scale.setScalar(r * (0.08 + rnd() * 0.08)); e.position.set(Math.sin(a) * r * 0.85, Math.sin(el) * r * 0.7 + r * 0.25, Math.cos(a) * r * 0.85); g.add(e);
    }
  }
  if (tier >= 3) {
    // wings that buzz, sprouting at odd places
    const n = 2 + (rnd() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const w = new THREE.Group(); const a = rnd() * Math.PI * 2;
      w.position.set(Math.cos(a) * r * 0.4, r * 0.5, Math.sin(a) * r * 0.4); w.rotation.set(-0.8 + rnd(), a, (rnd() - 0.5));
      const m = new THREE.Mesh(wingGeo, WING); m.scale.setScalar(r * (0.9 + rnd() * 0.6)); w.add(m); g.add(w); B.wings.push(w);
    }
    B.wob = true; // the body itself won't hold one shape
  }
  return B;
}

// per frame: skitter legs, gnash mandibles, buzz wings, wobble the mass
export function animBug(B, body, t, moving) {
  if (!B || B.tier <= 0) return;
  for (const L of B.legs) {
    const ph = L.hip.userData.ph, sp = B.tier === 3 ? 26 : 16;
    L.knee.rotation.z = 2.2 + Math.sin(t * sp * (0.4 + moving) + ph) * (B.tier === 3 ? 0.5 : 0.3);
    if (B.tier < 3) L.hip.rotation.y = B.tier ? Math.sin(t * sp * (0.3 + moving) + ph) * 0.35 * (0.3 + moving) : 0;
  }
  for (const m of B.mands) m.rotation.y = m.userData.s * (0.35 + Math.abs(Math.sin(t * 7 + m.userData.rot * 3)) * 0.5) + m.userData.rot;
  for (const w of B.wings) w.children[0].rotation.x = Math.sin(t * 70) * 0.6;
  for (let i = 0; i < B.antennae.length; i++) B.antennae[i].rotation.x = 0.5 + Math.sin(t * 5 + i * 2) * 0.2;
  if (B.wob && body) body.scale.set(1 + Math.sin(t * 5.3) * 0.16, 1 + Math.sin(t * 4.1 + 1) * 0.2, 1 + Math.sin(t * 6.7 + 2) * 0.14);
}

// Villagers drift too. Nobody says anything about it.
export function corruptVillager(v, id, tier) {
  if (tier <= 0) return;
  const { head, rig, hands } = v;
  // eyes: a second highlight at tier 1 (too glossy), faceted and dark at tier 2+
  for (const e of v.eyes) {
    if (tier >= 2) { const f = new THREE.Mesh(facetGeo, COMPOUND); f.scale.set(0.11, 0.12, 0.06); f.position.z = 0.01; e.add(f); }
    else { const s = new THREE.Mesh(facetGeo, SHINE); s.scale.setScalar(0.014); s.position.set(-0.03, -0.035, 0.035); e.add(s); }
  }
  // tier 1: one small wrong thing each
  if (id === 'maple') { const f = new THREE.Mesh(segGeo, LEG); f.scale.set(0.02, 0.22, 0.02); f.rotation.x = 1.3; f.position.set(0, -0.02, 0.06); hands[0].add(f); } // a finger with one joint too many
  if (id === 'bun') { const ears = []; head.traverse(o => { if (o.isMesh && o.geometry.type === 'CapsuleGeometry' && !o.material.isShaderMaterial) ears.push(o); }); for (const o of ears) { o.scale.x *= 0.45; o.scale.z *= 0.45; const k = new THREE.Mesh(facetGeo, LEG); k.scale.set(0.18, 0.08 / 0.45 * 0.45, 0.3); k.position.y = 0.32; o.add(k); } } // the ears are antennae now
  if (id === 'hettie') { const a = makeLeg(0.35, 0.025); a.hip.position.set(0.25, 0.55, 0.25); a.hip.rotation.set(1.2, 0, -0.6); rig.add(a.hip); } // something tucked under the apron
  if (tier >= 2) {
    // a second, smaller pair of arms below the first
    for (const s of [-1, 1]) { const L = makeLeg(0.4, 0.03); L.hip.position.set(0.3 * s, 0.32, 0.18); L.hip.rotation.set(0.9, 0, -s * 1.1); L.knee.rotation.z = 1.4; rig.add(L.hip); }
    // the mouth parts move sideways
    for (const s of [-1, 1]) { const m = new THREE.Mesh(mandGeo, CHITIN); m.scale.set(0.035, 0.035, 0.14); m.position.set(0.06 * s, -0.17, 0.44); m.rotation.y = s * 0.6; head.add(m); }
  }
  if (tier >= 3) {
    // legs under the hem, the neck too long, the head tilted like it's listening
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, L = makeLeg(0.5, 0.03); L.hip.position.set(Math.cos(a) * 0.35, 0.15, Math.sin(a) * 0.35); L.hip.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); rig.add(L.hip); }
    head.position.y += 0.35; head.rotation.z = 0.5;
    const neck = new THREE.Mesh(segGeo, CHITIN); neck.scale.set(0.12, 0.45, 0.12); neck.position.y = 0.85; rig.add(neck);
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
