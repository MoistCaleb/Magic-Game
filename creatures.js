import * as THREE from 'three';

// The wild things around Brambleford, drawn in the same toon style as the
// villagers. Corruption doesn't stick parts on them, it changes what they are:
//   0  cute: a berry that hops, a hedgehog, a little hooded candle spirit
//   1  off: the sprout is antennae now, the eyes are too glossy, the feet come to points
//   2  bug: the round body pinches into segments, thin jointed legs, mandibles, eyes slide to the sides
//   3  wrong: the cute face is a mask worn by a long segmented body behind it
// makeCreature returns { group, body, mat, core, anim(t, moving) }. The group's
// origin sits at the creature's centre height (y0) so game.js can bob it.

export const SHELL = new THREE.MeshPhongMaterial({ color: 0x2c2433, specular: 0x8fe8b8, shininess: 70, emissive: 0x0c0912 });
export const LEGM = new THREE.MeshBasicMaterial({ color: 0x1a1220 });
const EYE = new THREE.MeshBasicMaterial({ color: 0x1e1430 });
export const HI = new THREE.MeshBasicMaterial({ color: 0xffffff });
export const GLOSS = new THREE.MeshPhongMaterial({ color: 0x0e1c16, specular: 0xa8ffd0, shininess: 140, emissive: 0x06140c });
export const COMPOUND = new THREE.MeshPhongMaterial({ color: 0x14261c, specular: 0xb0ffd0, shininess: 90, emissive: 0x16402a, flatShading: true });
const LARVA = new THREE.MeshPhongMaterial({ color: 0xd9d0aa, specular: 0xffffff, shininess: 40, emissive: 0x1a1810 });

const geos = new Map();
const G = (k, f) => geos.get(k) || geos.set(k, f()).get(k);
const sph = (r, w = 16, h = 12) => G(`s${r},${w}`, () => new THREE.SphereGeometry(r, w, h));
const unitSeg = G('seg', () => new THREE.CylinderGeometry(1, 0.7, 1, 5).translate(0, 0.5, 0));
const facet = G('facet', () => new THREE.IcosahedronGeometry(1, 1));

// a thin jointed leg: thigh up and out from the hip, shin down to the ground
export function makeLeg(side, hipY, a, th) {
  const hip = new THREE.Group(), knee = new THREE.Group();
  const up = 1.0, b = (hipY + a * Math.cos(up)) / 0.95; // shin long enough to reach the ground
  const t1 = new THREE.Mesh(unitSeg, LEGM); t1.scale.set(th, a, th); hip.add(t1);
  knee.position.y = a; hip.add(knee);
  const t2 = new THREE.Mesh(unitSeg, LEGM); t2.scale.set(th * 0.75, b, th * 0.75); knee.add(t2);
  hip.rotation.z = -side * up; knee.rotation.z = -side * 1.85;
  return { hip, knee, side, k0: knee.rotation.z, ph: Math.random() * 6 };
}
function dangleLeg(side, len, th) {
  const L = makeLeg(side, 0, len * 0.5, th);
  L.knee.children[0].scale.y = len * 0.55;
  L.hip.rotation.z = -side * (Math.PI - 0.45); L.knee.rotation.z = side * 0.5; L.k0 = L.knee.rotation.z; L.dangle = true;
  return L;
}
function antenna(len, th) {
  const a = new THREE.Group(), k = new THREE.Group();
  const s1 = new THREE.Mesh(unitSeg, LEGM); s1.scale.set(th, len * 0.55, th); a.add(s1);
  k.position.y = len * 0.55; k.rotation.x = 0.7; a.add(k);
  const s2 = new THREE.Mesh(unitSeg, LEGM); s2.scale.set(th * 0.8, len * 0.5, th * 0.8); k.add(s2);
  const tip = new THREE.Mesh(sph(1, 8, 6), LEGM); tip.scale.setScalar(th * 2.2); tip.position.y = len * 0.5; k.add(tip);
  return a;
}
function mandible(K, s, size) {
  const m = new THREE.Mesh(G('mand', () => new THREE.TorusGeometry(1, 0.22, 5, 10, 1.7)), SHELL);
  m.scale.setScalar(size); m.rotation.set(Math.PI / 2, 0, s > 0 ? Math.PI - 0.3 : 0.3); m.userData.s = s;
  return K.ink(m);
}
function cuteEye(s, size) {
  const e = new THREE.Group();
  const ball = new THREE.Mesh(sph(size, 8, 6), EYE); ball.scale.set(0.85, 1.15, 0.5); e.add(ball);
  const hi = new THREE.Mesh(sph(size * 0.34, 6, 4), HI); hi.position.set(size * 0.25 * s, size * 0.45, size * 0.4); e.add(hi);
  e.userData.ball = ball; return e;
}
export function cluster(K, n, size) { // a compound-eye cluster
  const c = new THREE.Group();
  for (let i = 0; i < n; i++) { const f = new THREE.Mesh(facet, COMPOUND); const a = i / n * Math.PI * 2; f.position.set(Math.cos(a) * size * 0.7 * (i ? 1 : 0), Math.sin(a) * size * 0.7 * (i ? 1 : 0), 0); f.scale.setScalar(size * (i ? 0.6 : 0.85)); c.add(f); }
  return c;
}

// --------------------------------------------------------------------------
// The three cute bases. Each returns a description that bugify() reworks.
// --------------------------------------------------------------------------
function brambleberry(K) {
  const mat = K.toon(0xe2405c, 0.2);
  const face = new THREE.Group(); face.position.y = 0.62;
  const ball = K.mesh(sph(0.55, 16, 12), mat); ball.scale.set(1, 0.92, 1); face.add(ball);
  const seed = K.basic(0xffc4d0);
  for (const [x, y] of [[-0.28, 0.32], [0.3, 0.28], [0.02, 0.44], [-0.4, -0.05], [0.42, -0.08]]) { const s = new THREE.Mesh(sph(0.035, 6, 4), seed); s.position.set(x, y, Math.sqrt(Math.max(0, 0.29 - x * x - y * y))); face.add(s); }
  const eyes = [-1, 1].map(s => { const e = cuteEye(s, 0.1); e.position.set(0.19 * s, 0.04, 0.47); e.rotation.y = 0.3 * s; face.add(e); return e; });
  const mouth = new THREE.Mesh(G('smile', () => new THREE.TorusGeometry(0.05, 0.014, 4, 10, Math.PI)), EYE); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.12, 0.52); face.add(mouth);
  const fang = new THREE.Mesh(G('fang', () => new THREE.ConeGeometry(0.025, 0.06, 4)), HI); fang.rotation.x = Math.PI; fang.position.set(0.03, -0.18, 0.51); face.add(fang);
  const leaf = K.toon(0x5cc45a, 0.22), topper = new THREE.Group(); face.add(topper);
  topper.add(K.limb(new THREE.Vector3(0, 0.46, 0), new THREE.Vector3(0.02, 0.66, -0.04), 0.03, K.toon(0x3f7a3a)));
  for (const s of [-1, 1]) { const l = K.mesh(sph(0.12, 8, 6), leaf, 0.13 * s, 0.62, -0.02); l.scale.set(1.3, 0.35, 0.7); l.rotation.z = 0.4 * s; topper.add(l); }
  const footM = K.toon(0x7a1e34), feet = [-1, 1].map(s => { const f = K.mesh(sph(0.14, 8, 6), footM, 0.22 * s, 0.08, 0.06); f.scale.set(1, 0.55, 1.3); return f; });
  return { mat, face, ball, R: 0.55, eyes, mouth: new THREE.Vector3(0, -0.16, 0.5), topper, antAt: new THREE.Vector3(0, 0.4, 0.2), antLen: 0.5, feet, coat: [], back: -0.5, hop: 0.18 };
}

function thistlehog(K) {
  const mat = K.toon(0x8a5cc8, 0.2), dark = K.toon(0x55348f, 0.2), cream = K.toon(0xf2e0f2, 0.22);
  const face = new THREE.Group(); face.position.y = 1.02;
  const ball = K.mesh(sph(1, 16, 10), mat); ball.scale.set(1.0, 0.82, 1.1); face.add(ball);
  const belly = K.mesh(sph(0.6, 10, 8), cream, 0, -0.18, 0.55); belly.scale.set(1.05, 0.95, 0.75); face.add(belly);
  const snout = K.mesh(sph(0.3, 10, 6), cream, 0, -0.06, 1.05); snout.scale.set(1, 0.8, 1.15); face.add(snout);
  face.add(K.mesh(sph(0.11, 8, 6), K.basic(0x2a1630), 0, 0.02, 1.37));
  const eyes = [-1, 1].map(s => { const e = cuteEye(s, 0.13); e.position.set(0.36 * s, 0.24, 0.92); e.rotation.y = 0.4 * s; face.add(e); return e; });
  for (const s of [-1, 1]) { const b = new THREE.Mesh(sph(0.1, 6, 4), K.basic(0xff9ad0)); b.scale.set(1.2, 0.55, 0.3); b.position.set(0.55 * s, 0.02, 0.86); b.rotation.y = 0.6 * s; face.add(b); }
  // soft spines over the back: the coat
  const coat = [], cone = G('spine', () => new THREE.ConeGeometry(0.17, 0.55, 5).translate(0, 0.27, 0));
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 15; i++) {
    const a = (i * 2.39996) % (Math.PI * 2), k = (i + 0.5) / 15, el = 0.35 + k * 1.0; // over the upper back
    const n = new THREE.Vector3(Math.cos(a) * Math.cos(el) * 0.95, Math.sin(el), -Math.abs(Math.sin(a)) * Math.cos(el) - 0.25).normalize();
    if (n.z > 0.45) continue;
    const s = K.mesh(cone, dark); s.position.set(n.x * 0.98, n.y * 0.8, n.z * 1.08); s.quaternion.setFromUnitVectors(up, n); face.add(s); coat.push(s);
  }
  const tuft = new THREE.Group(); face.add(tuft);
  for (const s of [-1, 0, 1]) { const t = K.mesh(cone, mat, s * 0.16, 0.72, 0.45); t.scale.setScalar(0.6); t.rotation.set(-0.5, 0, -s * 0.4); tuft.add(t); }
  const feet = [];
  for (const [x, z] of [[-0.55, 0.5], [0.55, 0.5], [-0.55, -0.45], [0.55, -0.45]]) { const f = K.mesh(sph(0.22, 8, 6), dark, x, 0.14, z); f.scale.set(1, 0.6, 1.2); feet.push(f); }
  return { mat, face, ball, R: 1.0, eyes, mouth: new THREE.Vector3(0, -0.3, 1.15), topper: tuft, antAt: new THREE.Vector3(0, 0.62, 0.6), antLen: 0.9, feet, coat, back: -1.0, hop: 0.06 };
}

function glimwick(K, T) {
  const mat = K.toon(0x2f9a6a, 0.2), dark = K.basic(0x120a1c);
  const face = new THREE.Group(); face.position.y = 1.55;
  const pts = [[0.001, -0.95], [0.6, -0.92], [0.5, -0.5], [0.38, -0.05], [0.3, 0.18], [0.001, 0.22]].map(([x, y]) => new THREE.Vector2(x, y));
  const ball = K.mesh(G('cloak', () => new THREE.LatheGeometry(pts, 14)), mat); face.add(ball);
  const hood = K.mesh(sph(0.42, 14, 10), mat, 0, 0.42, -0.04); face.add(hood);
  const hole = new THREE.Mesh(sph(0.3, 12, 8), dark); hole.position.set(0, 0.4, 0.16); hole.scale.set(1, 1.05, 0.9); face.add(hole);
  const tip = new THREE.Group(); face.add(tip);
  const t = K.mesh(G('hoodtip', () => new THREE.ConeGeometry(0.2, 0.5, 8).translate(0, 0.25, 0)), mat, 0, 0.72, -0.15); t.rotation.x = -0.9; tip.add(t);
  // tattered hem
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const c = K.mesh(G('tatter', () => new THREE.ConeGeometry(0.12, 0.28, 5)), mat, Math.sin(a) * 0.52, -1.0, Math.cos(a) * 0.52); c.rotation.x = Math.PI; face.add(c); }
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(...T.eye) });
  const eyes = [-1, 1].map(s => { const e = new THREE.Mesh(sph(0.055, 8, 6), glow); e.position.set(0.11 * s, 0.42, 0.42); e.scale.set(1, 1.4, 0.6); face.add(e); return e; });
  // a candle held out in front: its flame is the spell it charges
  const candle = new THREE.Group(); candle.position.set(0, -0.1, 0.55); face.add(candle);
  candle.add(K.mesh(G('wax', () => new THREE.CylinderGeometry(0.08, 0.09, 0.22, 8)), K.toon(0xfff1d6, 0.3)));
  for (const s of [-1, 1]) candle.add(K.mesh(sph(0.08, 6, 4), mat, 0.11 * s, -0.04, 0));
  const core = new THREE.Group(); core.position.y = 0.2; candle.add(core);
  const fl = new THREE.Mesh(sph(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 4, 1.6) })); fl.scale.set(1, 1.7, 1); core.add(fl);
  return { mat, face, ball, hood, hole, R: 0.5, eyes, glow: true, mouth: new THREE.Vector3(0, 0.3, 0.34), topper: tip, antAt: new THREE.Vector3(0, 0.66, 0.1), antLen: 0.55, feet: [], coat: [], back: -0.3, core, hem: -1.0, float: true };
}

const BASES = { grunt: brambleberry, brute: thistlehog, caster: glimwick };

// Merge everything under root that doesn't move on its own into one mesh per
// material. The merged geometry depends only on type and tier, so it's cached.
const baked = new Map(), _inv = new THREE.Matrix4(), _m = new THREE.Matrix4();
function bake(root, key) {
  root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert();
  const groups = new Map(), take = [];
  const walk = (o) => {
    for (const c of [...o.children]) {
      if (!c.visible) { c.removeFromParent(); continue; }
      if (c.userData.anim) continue;
      if (c.isMesh) { take.push(c); if (!groups.has(c.material)) groups.set(c.material, []); groups.get(c.material).push(c); }
      walk(c);
    }
  };
  walk(root);
  let i = 0;
  for (const [mat, list] of groups) {
    const k = key + ':' + i++;
    let geo = baked.get(k);
    if (!geo) {
      const parts = list.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); g.applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld)); return g; });
      let n = 0; for (const g of parts) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let off = 0;
      for (const g of parts) { pos.set(g.attributes.position.array, off * 3); nor.set(g.attributes.normal.array, off * 3); off += g.attributes.position.count; g.dispose(); }
      geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.computeBoundingSphere();
      baked.set(k, geo);
    }
    root.add(new THREE.Mesh(geo, mat));
  }
  // drop the originals, keeping any moving parts that hung off them
  for (const o of take) { for (const c of [...o.children]) if (c.userData.anim) { o.updateMatrix(); c.applyMatrix4(o.matrix); o.parent.add(c); } o.removeFromParent(); }
}

// --------------------------------------------------------------------------
export function makeCreature(K, type, T, tier) {
  const g = new THREE.Group(), root = new THREE.Group(), body = new THREE.Group();
  root.position.y = -T.y; g.add(root); root.add(body);
  const C = BASES[type](K, T);
  body.add(C.face); for (const f of C.feet) body.add(f);
  const S = { tier, legs: [], ants: [], mands: [], chain: [], points: [], extraEyes: [] };
  const R = C.R, faceY = C.face.position.y;

  if (tier >= 1) {
    // the sprout is antennae now
    C.topper.visible = false;
    for (const s of [-1, 1]) {
      const a = antenna(C.antLen, 0.022 + R * 0.012); a.position.copy(C.antAt).setX(s * R * 0.2); a.rotation.set(0.35, 0, -s * 0.35); C.face.add(a); S.ants.push(a);
    }
    // the eyes are too glossy
    for (const e of C.eyes) {
      if (C.glow) { const x = new THREE.Mesh(sph(0.035, 6, 4), e.material); x.position.set(e.position.x * 0.7, 0.33, 0.44); C.face.add(x); S.extraEyes.push(x); }
      else { e.userData.ball.material = GLOSS; const h2 = new THREE.Mesh(sph(0.02, 6, 4), HI); h2.position.set(-0.03, -0.04, 0.04); e.add(h2); }
    }
    // the feet come to points
    for (const f of C.feet) { f.visible = false; const p = new THREE.Mesh(G('pt', () => new THREE.ConeGeometry(1, 1, 5).rotateX(Math.PI)), LEGM); p.scale.set(R * 0.1, R * 0.3, R * 0.1); p.position.set(f.position.x, R * 0.15, f.position.z + R * 0.08); body.add(p); S.points.push(p); }
  }

  if (tier >= 2) {
    for (const p of S.points) p.visible = false;
    for (const s of C.coat) s.material = SHELL;
    // the eyes slide round to the sides of the head
    for (const e of C.eyes) { e.position.x *= 1.55; e.position.z *= 0.85; if (!C.glow) { e.rotation.y *= 2.6; e.scale.setScalar(1.3); } }
    for (const x of S.extraEyes) { x.position.x *= 1.8; }
    // mouth parts open sideways
    for (const s of [-1, 1]) { const m = mandible(K, s, R * 0.22); m.position.copy(C.mouth).setX(s * R * 0.1); C.face.add(m); S.mands.push(m); }
    if (C.float) {
      // legs hang out from under the cloak, and something pale below the hem
      for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, L = dangleLeg(s, 0.75, 0.03); L.hip.position.set(s * 0.32, C.hem + 0.1, 0.2 - (i >> 1) * 0.2); C.face.add(L.hip); S.legs.push(L); }
    } else {
      // the round body pinches: the face shrinks forward, a glossy abdomen grows behind
      C.face.scale.setScalar(0.85); C.face.position.z = R * 0.25;
      const legHip = faceY * 0.75;
      for (let i = 0; i < 6; i++) {
        const s = i % 2 ? 1 : -1, row = i >> 1, L = makeLeg(s, legHip, R * 0.55, 0.03 + R * 0.02);
        L.hip.position.set(s * R * 0.45, legHip, R * (0.45 - row * 0.5)); L.hip.rotation.y = s * (row - 1) * 0.45; body.add(L.hip); S.legs.push(L);
      }
      for (const f of C.feet) f.visible = false;
    }
    if (tier === 2) {
      const n = C.float ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const seg = new THREE.Group(); const r = R * (0.62 - i * 0.12);
        if (C.float) seg.position.set(0, C.hem - 0.1 - i * 0.22, 0); else seg.position.set(0, faceY + R * 0.05 * i, C.back * 0.85 + R * 0.25 - i * R * 0.55);
        const m = K.mesh(sph(1, 10, 8), C.float ? LARVA : SHELL); m.scale.set(r * (C.float ? 0.55 : 1), r * (C.float ? 0.45 : 0.8), r * (C.float ? 0.55 : 0.95)); seg.add(m);
        (C.float ? C.face : body).add(seg); S.chain.push(seg);
      }
    }
  }

  if (tier >= 3) {
    if (C.float) {
      // the hood is empty. what's inside hangs below.
      for (const e of [...C.eyes, ...S.extraEyes]) e.visible = false;
      const cl = cluster(K, 5, 0.06); cl.position.set(0.1, 0.36, 0.3); C.face.add(cl);
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Group(); seg.position.set(0, C.hem - 0.1 - i * 0.24, 0);
        const r = 0.3 - i * 0.03, m = K.mesh(sph(1, 10, 8), LARVA); m.scale.set(r, r * 0.75, r); seg.add(m);
        if (i % 2 === 1) for (const s of [-1, 1]) { const L = dangleLeg(s, 0.4, 0.022); L.hip.position.set(s * r * 0.8, 0, 0); seg.add(L.hip); S.legs.push(L); }
        C.face.add(seg); S.chain.push(seg);
      }
    } else {
      // the cute face is a mask now, held a little in front of what's wearing it
      const hemi = G(`mask${R}`, () => new THREE.SphereGeometry(R, 16, 12, 0, Math.PI, 0, Math.PI));
      C.ball.geometry = hemi; C.ball.children[0].geometry = hemi;
      for (const s of C.coat) s.visible = false;
      C.face.position.z = R * 0.62; C.face.rotation.z = 0.12; C.face.scale.setScalar(0.72);
      const head = K.mesh(sph(1, 16, 12), SHELL, 0, faceY + R * 0.04, R * 0.05); head.scale.set(R * 0.95, R * 0.8, R * 0.85); body.add(head);
      for (const s of [-1, 1]) { const cl = cluster(K, 4, R * 0.15); cl.position.set(s * R * 0.78, faceY + R * 0.3, R * 0.45); cl.rotation.y = s * 0.9; body.add(cl); }
      for (const md of S.mands) { md.position.z += R * 0.2; md.scale.multiplyScalar(1.6); }
      // and it goes on for a while behind
      for (let i = 0; i < 5; i++) {
        const seg = new THREE.Group(), r = R * (0.62 - i * 0.07);
        seg.position.set(0, faceY * (0.9 - i * 0.06), -R * 0.35 - i * R * 0.62); seg.userData.z0 = seg.position.z;
        const m = K.mesh(sph(1, 10, 8), SHELL); m.scale.set(r, r * 0.75, r * 0.9); seg.add(m);
        const L = i % 2 ? [] : [-1, 1].map(s => { const l = makeLeg(s, seg.position.y, R * 0.45, 0.025 + R * 0.015); l.hip.position.set(s * r * 0.7, 0, 0); seg.add(l.hip); return l; });
        S.legs.push(...L);
        body.add(seg); S.chain.push(seg);
      }
      // legs from the head segment drop as the mask no longer needs feet
    }
  }

  // mark what moves, merge the rest (a creature is a handful of draw calls, not dozens)
  C.face.userData.anim = true;
  for (const o of [...S.ants, ...S.mands, ...S.chain, ...S.legs.map(L => L.hip)]) o.userData.anim = true;
  if (C.core) C.core.parent.userData.anim = true;
  const key = type + tier;
  bake(C.face, key + 'f'); bake(body, key + 'b');
  for (const seg of S.chain) bake(seg, key + 'c' + S.chain.indexOf(seg));

  const hop = C.hop || 0, x0 = S.chain.map(s => s.position.x);
  function anim(t, moving) {
    const m = Math.min(1, moving);
    if (C.float) {
      C.face.rotation.z = Math.sin(t * 1.7) * 0.06; C.face.rotation.x = Math.sin(t * 1.3) * 0.05;
      if (C.core) C.core.children[0].scale.set(1 + Math.sin(t * 23) * 0.12, 1.7 + Math.sin(t * 17) * 0.25, 1);
    } else if (tier < 2) {
      // hop and squash
      const h = Math.abs(Math.sin(t * 8)) * (0.25 + m);
      C.face.position.y = faceY + h * hop; C.face.scale.set(1 + (1 - h) * 0.04, 1 - (1 - h) * 0.06, 1 + (1 - h) * 0.04).multiplyScalar(tier >= 2 ? 0.85 : 1);
    } else {
      // skitter: no bounce, just a twitchy little jitter
      C.face.position.y = faceY + Math.sin(t * 31) * 0.012 * (0.3 + m);
    }
    for (const L of S.legs) {
      const sp = L.dangle ? 9 : 18 * (0.3 + m);
      L.knee.rotation.z = L.k0 + Math.sin(t * sp + L.ph) * (L.dangle ? 0.35 : 0.3) * L.side;
      if (!L.dangle) L.hip.rotation.x = Math.sin(t * sp + L.ph + 1.5) * 0.25 * (0.3 + m);
    }
    for (let i = 0; i < S.ants.length; i++) S.ants[i].children[1].rotation.x = 0.7 + Math.sin(t * 6 + i * 2.1) * 0.25;
    for (const md of S.mands) md.rotation.y = md.userData.s * (0.1 + Math.abs(Math.sin(t * 9)) * 0.35);
    // the tail follows with lag
    for (let i = 0; i < S.chain.length; i++) {
      const s = S.chain[i], k = i + 1;
      if (C.float) { s.position.x = Math.sin(t * 2.4 - k * 0.7) * 0.05 * k; s.position.z = Math.cos(t * 1.9 - k * 0.6) * 0.04 * k; }
      else { s.position.x = x0[i] + Math.sin(t * (4 + m * 6) - k * 0.8) * R * 0.09 * k; s.rotation.y = Math.cos(t * (4 + m * 6) - k * 0.8) * 0.2; }
    }
  }
  return { group: g, body, mat: C.mat, core: C.core, anim };
}
