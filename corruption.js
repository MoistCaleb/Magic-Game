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
//   Pudding: a ladybird. Rehearses the speech under his breath, nodding on
//           the beat; then a red shell under the coat tails, clubbed antennae
//           through the top hat, black spots where he blushes; at the end the
//           hat rides on the antennae, the shell opens on wings, and every
//           spot on it blinks at once.
//   Clover & Pea: one centipede. They move together, to the frame; then
//           antennae out of the pigtails, plates down their backs, a fringe of
//           little legs; at the end a long body joins them, and they hold hands.
// The real ones know, and hide it:
//   Ida:    a lacewing. Gloves, hands behind her back, always touching her
//           glasses; then antennae pinned flat in her hair and gold eyes behind
//           the lenses; at the end the eyes push past the rims, a second pair
//           of gloved hands folded across her chest, wings like a tent.
//   Fen:    a dragonfly. Arms wrapped in fishing net, still and then not;
//           then the arms are longer, the hat pulled down over huge eyes, a
//           tail; at the end four wings tied flat, and a jaw that shoots out.
//   Wick:   a firefly. The hat lower, a glow under the coat; then a lit
//           abdomen under the coat tails, antennae down over his face; at the
//           end long legs, and the light flashes four, then one.
export function corruptVillager(K, v, id, tier) {
  if (tier <= 0) return;
  v.uncanny = tier;
  ({ maple, bun, hettie, pudding, clover: twin, pea: twin, ida, fen, wick })[id]?.(K, v, tier);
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

const NETM = new THREE.MeshBasicMaterial({ color: 0x23302e, wireframe: true });
const quarter = (s) => new THREE.SphereGeometry(1, 12, 8, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI / 2).rotateX(-Math.PI / 2); // one half of a dome facing back
const _q = new THREE.Vector3(0, 0, 1);
function stud(mesh, at, n) { mesh.position.copy(at); mesh.quaternion.setFromUnitVectors(_q, n); return mesh; }

function pudding(K, v, tier) {
  const { head, rig, hands, x } = v, h0 = hands.map(h => h.position.clone()), hat0 = x.hatParts.map(m => m.position.y);
  const elytra = [], spots = [], wings = [], low = [];
  if (tier >= 2) {
    const red = new THREE.MeshPhongMaterial({ color: 0xd8302a, specular: 0xffd8c8, shininess: 90, emissive: 0x220404 }), blk = new THREE.MeshPhongMaterial({ color: 0x120c14, specular: 0x8fe8b8, shininess: 80 });
    // a round red shell, under the coat tails
    for (const s of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(0, 0.46, -0.56); p.userData.s = s; rig.add(p); elytra.push(p);
      const R = V(0.58, 0.55, 0.36), m = K.ink(new THREE.Mesh(quarter(s), red)); m.scale.copy(R); p.add(m);
      for (const d of [V(0.45, 0.45, -0.77), V(0.72, -0.15, -0.68), V(0.3, -0.55, -0.78)]) {
        d.x *= s; d.normalize(); const sp = new THREE.Group(); stud(sp, V(d.x * R.x, d.y * R.y, d.z * R.z).multiplyScalar(1.01), V(d.x / R.x, d.y / R.y, d.z / R.z).normalize()); p.add(sp);
        const dot = new THREE.Mesh(ball, blk); dot.scale.set(0.09, 0.09, 0.02); sp.add(dot); spots.push(sp);
        if (tier >= 3) { const hi = new THREE.Mesh(ball, HI); hi.scale.set(0.025, 0.025, 0.01); hi.position.set(0.025, 0.03, 0.02); sp.add(hi); }
      }
    }
    // clubbed antennae, up through the crown of the hat
    for (const s of [-1, 1]) {
      const a = V(0.1 * s, tier >= 3 ? 0.4 : 0.98, 0.05), k = V(0.14 * s, tier >= 3 ? 1.2 : 1.32, 0.12), tip = V(0.3 * s, tier >= 3 ? 1.32 : 1.42, 0.34);
      head.add(bone(a, k, 0.018), bone(k, tip, 0.016)); const c = new THREE.Mesh(ball, LEGM); c.scale.set(0.04, 0.04, 0.06); c.position.copy(tip); head.add(c);
    }
    // where he blushes, two black spots
    for (const b of v.blush) { b.material = blk; b.scale.set(0.7, 0.7, 0.3); }
  }
  if (tier >= 3) {
    // the hat rides on the antennae now; the shell opens on wings
    for (const m of x.hatParts) m.position.y += 0.55;
    for (const p of elytra) { p.rotation.set(-0.25, p.userData.s * 0.55, 0); const w = new THREE.Mesh(ball, WINGM); w.scale.set(0.34, 0.55, 0.02); w.position.set(0.36 * p.userData.s, -0.12, -0.22); w.rotation.z = 0.5 * p.userData.s; p.add(w); wings.push(w); }
    // six legs under the coat, and a second, smaller pair of hands holding the speech
    for (const f of v.feet) f.visible = false;
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, row = i >> 1, L = makeLeg(s, 0.22, 0.26, 0.026); L.hip.position.set(0.32 * s, 0.22, 0.2 - row * 0.22); L.hip.rotation.y = s * (row - 1) * 0.5; rig.add(L.hip); }
    const card = K.box(0.34, 0.24, 0.02, K.toon(0xfff1d8, 0.3), 0, 0.52, 0.66, 0); card.rotation.x = -0.5; rig.add(card);
    for (const s of [-1, 1]) { const h = K.mesh(new THREE.SphereGeometry(0.07, 8, 6), v.skin, 0.17 * s, 0.5, 0.64); rig.add(h, bone(V(0.3 * s, 0.4, 0.45), V(0.17 * s, 0.5, 0.62), 0.016)); low.push(h); }
  }
  v.quirk = (v, dt, t) => {
    // rehearsing the speech, under his breath, nodding on the beat
    const go = Math.sin(t * 0.7) > -0.2, beat = Math.abs(Math.sin(t * 4.2));
    if (go && v.talk <= 0) v.mouth.scale.y = 1 + beat * 0.9;
    v.head.rotation.x = go ? beat * 0.1 : 0;
    hands[1].position.y = h0[1].y + (go ? beat * 0.18 : 0);
    if (tier >= 3) {
      for (let i = 0; i < x.hatParts.length; i++) x.hatParts[i].position.y = hat0[i] + 0.55 + beat * 0.04;
      for (const w of wings) w.rotation.x = Math.sin(t * 40) * 0.2;
      const blink = (t % 3.2) < 0.12 ? 0.1 : 1; // all at once
      for (const sp of spots) sp.scale.y = blink;
    }
  };
}

function twin(K, v, tier) {
  const { head, rig, x } = v;
  v.phase = 0; // the same breath, the same sway, to the frame
  if (tier >= 2) {
    for (const t of x.tails) t.scale.setScalar(0.6);
    for (const s of [-1, 1]) { const a = V(0.42 * s, 0.18, -0.06), k = V(0.72 * s, 0.62, 0.05), tip = V(0.86 * s, 0.7, 0.42); head.add(bone(a, k, 0.016), bone(k, tip, 0.012)); }
    // plates down the back
    for (let i = 0; i < 5; i++) { const y = 0.82 - i * 0.16, r = 0.27 + i * 0.05; const p = K.ink(new THREE.Mesh(ball, SHELL)); p.scale.set(0.2, 0.06, 0.1); p.position.set(0, y, -r); p.rotation.x = -0.3; rig.add(p); }
    // and a fringe of little legs under the hem
    for (const f of v.feet) f.visible = false;
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); rig.add(bone(V(c * 0.4, 0.12, sn * 0.4), V(c * 0.58, 0.08, sn * 0.58), 0.016), bone(V(c * 0.58, 0.08, sn * 0.58), V(c * 0.62, 0, sn * 0.62), 0.012)); }
  }
  if (tier >= 3) { // fangs at the corners of the smile
    for (const s of [-1, 1]) { const m = K.ink(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 5, 10, 1.6), SHELL)); m.position.set(0.1 * s, -0.2, 0.44); m.rotation.set(Math.PI / 2, 0, s > 0 ? Math.PI - 0.3 : 0.3); head.add(m); }
    v.hold = v.hands.map(h => h.position.clone());
  }
  v.quirk = (v) => { v.head.rotation.z = 0.22; }; // heads tilted the same way
}

// The twins at the end: one long body between them. story.js keeps it in place.
export function makeTwinLink(K) {
  const g = new THREE.Group(), N = 10, segs = [];
  const mat = new THREE.MeshPhongMaterial({ color: 0x5a3626, specular: 0xffc8a0, shininess: 60, emissive: 0x120806 });
  for (let i = 0; i < N; i++) {
    const s = new THREE.Group(), b = K.ink(new THREE.Mesh(ball, i % 2 ? mat : SHELL)); b.scale.set(0.2, 0.12, 0.15); s.add(b);
    for (const k of [-1, 1]) s.add(bone(V(0.15 * k, 0, 0), V(0.32 * k, 0.08, 0.04), 0.014), bone(V(0.32 * k, 0.08, 0.04), V(0.4 * k, -0.3, 0.06), 0.012));
    g.add(s); segs.push(s);
  }
  const pa = V(0, 0, 0), pb = V(0, 0, 0), c = V(0, 0, 0), p = V(0, 0, 0), q = V(0, 0, 0), rel = V(0, 0, 0);
  const waist = (vv, out) => { const yw = vv.group.rotation.y, sc = vv.group.scale.x; out.set(-Math.sin(yw) * 0.4 * sc, 0.38 * sc, -Math.cos(yw) * 0.4 * sc).add(vv.group.position); };
  const bez = (u, out) => out.copy(pa).multiplyScalar((1 - u) * (1 - u)).addScaledVector(c, 2 * u * (1 - u)).addScaledVector(pb, u * u);
  function reach(me, other) { // the inner hand reaches for the other one's
    if (!me.hold) return;
    const yw = me.group.rotation.y, sc = me.group.scale.x;
    rel.subVectors(other.group.position, me.group.position).divideScalar(sc);
    const lx = rel.x * Math.cos(yw) - rel.z * Math.sin(yw), lz = rel.x * Math.sin(yw) + rel.z * Math.cos(yw), d = Math.hypot(lx, lz) || 1, r = Math.min(0.85, d / 2);
    const i = lx > 0 ? 1 : 0; me.hands[1 - i].position.copy(me.hold[1 - i]);
    me.hands[i].position.set(lx / d * r, 0.55, lz / d * r);
  }
  function update(A, B, t) {
    waist(A, pa); waist(B, pb);
    const ya = A.group.rotation.y, yb = B.group.rotation.y;
    c.addVectors(pa, pb).multiplyScalar(0.5); c.x -= (Math.sin(ya) + Math.sin(yb)) * 0.55; c.z -= (Math.cos(ya) + Math.cos(yb)) * 0.55; c.y = Math.min(pa.y, pb.y) - 0.35;
    for (let i = 0; i < N; i++) {
      const u = (i + 1) / (N + 1); bez(u, p); bez(Math.min(1, u + 0.02), q);
      const s = segs[i]; s.position.copy(p); s.position.y += Math.sin(t * 7 + i * 0.9) * 0.02;
      s.rotation.y = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI / 2;
    }
    reach(A, B); reach(B, A);
  }
  return { group: g, update };
}

function ida(K, v, tier) {
  const { head, rig, hands, x } = v;
  const glove = K.toon(0x3a2e4a, 0.2); for (const h of hands) h.material = glove;
  const behind = [V(-0.14, 0.42, -0.42), V(0.14, 0.42, -0.42)], glasses = V(0.24, 1.24, 0.5);
  const gold = new THREE.MeshPhongMaterial({ color: 0xc8a02a, specular: 0xfff0a0, shininess: 120, emissive: 0x3a2a04, flatShading: true });
  const wingM = WINGM.clone(); wingM.color.set(0.7, 1, 0.75); wingM.opacity = 0.32;
  if (tier >= 2) {
    // claws through the fingertips of the gloves
    for (const [i, h] of hands.entries()) for (let k = -1; k <= 1; k++) h.add(bone(V(k * 0.05, 0, 0.06), V(k * 0.07, -0.04 * (i ? 1 : -1), 0.17), 0.01));
    // gold behind the lenses
    for (const e of v.eyes) e.visible = false;
    for (const s of [-1, 1]) { const l = new THREE.Mesh(ball, gold); l.scale.set(tier >= 3 ? 0.16 : 0.1, tier >= 3 ? 0.15 : 0.1, tier >= 3 ? 0.1 : 0.04); l.position.set(0.18 * s, -0.02, tier >= 3 ? 0.46 : 0.47); head.add(l); }
    // a shawl, and something under it
    const shawlM = K.toon(0x6a7a6a, 0.25), sh = K.mesh(new THREE.TorusGeometry(0.33, 0.11, 8, 20), shawlM, 0, 0.82, 0); sh.rotation.x = Math.PI / 2; rig.add(sh);
    if (tier === 2) { const lump = K.ink(new THREE.Mesh(ball, shawlM)); lump.scale.set(0.34, 0.36, 0.16); lump.position.set(0, 0.62, -0.36); rig.add(lump); }
  }
  if (tier === 2) for (const s of [-1, 1]) { // antennae, pinned flat in her hair
    const a = V(0.1 * s, 0.4, 0.3), k = V(0.14 * s, 0.5, -0.3), tip = V(0.2 * s, 0.22, -0.72);
    head.add(bone(a, k, 0.014), bone(k, tip, 0.012)); head.add(K.mesh(new THREE.SphereGeometry(0.03, 6, 4), K.toon(0xd9a066), 0.13 * s, 0.5, -0.05, 0));
  }
  if (tier >= 3) {
    for (const s of [-1, 1]) { const a = V(0.1 * s, 0.4, 0.3), k = V(0.3 * s, 0.9, 0.55), tip = V(0.42 * s, 0.78, 1.0); head.add(bone(a, k, 0.014), bone(k, tip, 0.011)); }
    // wings folded like a tent over her back
    for (const s of [-1, 1]) { const w = new THREE.Mesh(ball, wingM); w.scale.set(0.02, 0.62, 0.3); w.position.set(0.16 * s, 0.5, -0.5); w.rotation.set(-0.35, 0, 0.3 * s); rig.add(w); }
    // and a second pair of gloved hands, folded across her chest
    for (const s of [-1, 1]) { const h = K.mesh(new THREE.SphereGeometry(0.09, 8, 6), glove, -0.1 * s, 0.68, 0.42); rig.add(h, bone(V(0.3 * s, 0.72, 0.12), V(-0.1 * s, 0.68, 0.4), 0.02)); }
  }
  v.quirk = (v, dt, t) => {
    // hands behind her back, except to touch her glasses
    const c = t % 6.5, up = c < 0.9 ? Math.sin(c / 0.9 * Math.PI) : 0;
    hands[0].position.copy(behind[0]);
    hands[1].position.copy(behind[1]).lerp(glasses, up);
    v.head.rotation.x = tier >= 3 ? 0.35 : 0.18; // eyes down
  };
}

function fen(K, v, tier) {
  const { head, rig, hands, x } = v;
  const sleeve = K.toon(0x4a7a7a, 0.2), teal = new THREE.MeshPhongMaterial({ color: 0x2a7a8a, specular: 0xb0ffff, shininess: 90, emissive: 0x062024 });
  const eyeM = new THREE.MeshPhongMaterial({ color: 0x1a4a5a, specular: 0xc0ffff, shininess: 120, emissive: 0x0a2a30, flatShading: true });
  if (tier >= 2) { hands[0].position.set(-0.46, 0.22, 0.42); hands[1].position.set(0.5, 0.3, 0.42); x.prop.position.add(V(0.1, -0.2, 0.24)); }
  // arms wrapped in net, shoulder to fingers
  for (const [i, h] of hands.entries()) {
    const s = i ? 1 : -1, sh = V(0.34 * s, 0.72, 0.02), el = tier >= 2 ? V(0.56 * s, 0.5, 0.06) : null;
    const segs = el ? [[sh, el], [el, h.position]] : [[sh, h.position]];
    for (const [a, b] of segs) rig.add(bone(a, b, 0.07, sleeve), bone(a, b, 0.085, NETM));
    const n = new THREE.Mesh(ball, NETM); n.scale.setScalar(0.135); h.add(n);
  }
  let jaw = null; const wings = [];
  if (tier >= 2) {
    // the hat pulled down, over eyes that are far too big
    x.brim.rotation.x = 0.42; x.brim.position.y -= 0.05;
    for (const e of v.eyes) e.visible = false;
    for (const s of [-1, 1]) { const e = K.ink(new THREE.Mesh(ball, eyeM)); e.scale.set(0.22, 0.2, 0.18); e.position.set(0.22 * s, 0.04, 0.34); head.add(e); }
    // a tail
    const n = tier >= 3 ? 10 : 6;
    for (let i = 0; i < n; i++) { const u = i / n, m = K.ink(new THREE.Mesh(ball, i % 2 ? teal : SHELL)); m.scale.set(0.09 - u * 0.04, 0.09 - u * 0.04, 0.12); m.position.set(0, 0.34 - u * u * 0.26 - (i === n - 1 ? 0.04 : 0), -0.42 - i * 0.14); m.rotation.x = u * 0.4; rig.add(m); }
  }
  if (tier >= 3) {
    // four wings, tied flat against her back
    for (const s of [-1, 1]) for (const k of [0, 1]) {
      const p = new THREE.Group(); p.position.set(0.12 * s, 0.85 - k * 0.12, -0.36); p.rotation.set(-0.15, 0, s * (0.12 + k * 0.22)); rig.add(p); wings.push(p);
      const w = new THREE.Mesh(ball, WINGM); w.scale.set(0.11, 0.62, 0.02); w.position.y = -0.55; p.add(w);
      const nn = new THREE.Mesh(ball, NETM); nn.scale.set(0.12, 0.64, 0.03); nn.position.y = -0.55; p.add(nn);
    }
    // a jaw folded under her chin, that shoots out
    jaw = new THREE.Group(); jaw.position.set(0, -0.36, 0.22); head.add(jaw);
    const pl = K.ink(new THREE.Mesh(ball, SHELL)); pl.scale.set(0.14, 0.04, 0.16); pl.position.z = 0.1; jaw.add(pl);
    for (const s of [-1, 1]) { const hk = K.ink(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 5, 10, 1.8), SHELL)); hk.position.set(0.06 * s, 0, 0.26); hk.rotation.set(Math.PI / 2, 0, s > 0 ? Math.PI - 0.3 : 0.3); jaw.add(hk); }
  }
  v.quirk = (v, dt, t, look) => {
    snapHead(v, dt, look); v.head.rotation.z *= 0.3; // perfectly still, and then not
    for (const [i, w] of wings.entries()) w.rotation.x = -0.15 + (Math.sin(t * 50 + i) > 0.9 ? 0.06 : 0);
    if (jaw) { const c = (t + v.phase * 3) % 5.5, k = c < 0.07 ? c / 0.07 : c < 0.4 ? 1 - (c - 0.07) / 0.33 : 0; jaw.position.z = 0.22 + k * 0.5; jaw.position.y = -0.36 + k * 0.08; }
  };
}

function wick(K, v, tier) {
  const { head, rig, x } = v;
  const glow = new THREE.MeshPhongMaterial({ color: 0x8a9a3a, specular: 0xf0ffb0, shininess: 50 }), base = new THREE.Color(2.2, 2.9, 0.7);
  x.brim.rotation.x = 0.3; x.brim.position.y -= 0.06; x.hat.position.y -= 0.04; // lower, every time you see him
  const under = new THREE.Mesh(ball, glow); under.scale.set(0.3, 0.04, 0.3); under.position.y = 0.03; rig.add(under);
  if (tier >= 2) {
    // a lit abdomen under the coat tails
    const n = tier >= 3 ? 6 : 4;
    for (let i = 0; i < n; i++) { const lit = i >= n - (tier >= 3 ? 3 : 2), r = 0.16 + (tier >= 3 ? 0.08 : 0) - i * 0.012; const m = lit ? new THREE.Mesh(ball, glow) : K.ink(new THREE.Mesh(ball, SHELL)); m.scale.set(r, r * 0.8, r * 0.9); m.position.set(0, 0.28 - i * 0.05, -0.3 - i * (tier >= 3 ? 0.2 : 0.15)); rig.add(m); }
    // antennae from under the brim, bent down over his face
    for (const s of [-1, 1]) { const a = V(0.14 * s, 0.1, 0.42), k = V(0.3 * s, 0.0, 0.7), tip = V(0.34 * s, -0.38, 0.74); head.add(bone(a, k, 0.014), bone(k, tip, 0.012)); }
    // in the shade of the hat, two little lights
    for (const e of v.eyes) e.visible = false;
    for (const s of [-1, 1]) { const e = new THREE.Mesh(ball, glow); e.scale.set(0.035, 0.03, 0.02); e.position.set(0.16 * s, -0.02, 0.46); head.add(e); }
  }
  if (tier >= 3) {
    for (const f of v.feet) f.visible = false;
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, row = i >> 1, L = makeLeg(s, 0.22, 0.34, 0.022); L.hip.position.set(0.2 * s, 0.22, 0.12 - row * 0.3); L.hip.rotation.y = s * (row - 0.5) * 0.6; rig.add(L.hip); }
    if (x.flame) x.flame.material = glow; // the lamp is the same light
  }
  v.quirk = (v, dt, t) => {
    let k;
    if (tier >= 3) { const c = t % 6; k = 0.12; for (const s of [0, 0.5, 1, 1.5, 3]) if (c >= s) k = Math.max(k, Math.exp(-(c - s) * 9)); } // four, then one
    else k = (tier >= 2 ? 0.45 : 0.22) + Math.sin(t * 1.2) * 0.12;
    glow.emissive.copy(base).multiplyScalar(k);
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
