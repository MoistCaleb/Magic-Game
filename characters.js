import * as THREE from 'three';

// Characters and village buildings, all in the same chibi toon style as Mote:
// toon shading plus a dark ink outline. Each builder returns a group and the
// parts that get animated.

const INK = new THREE.Color(0x1a0f2e);
const _y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();

export function makeKit(gradientMap) {
  const toon = (color, emi = 0.2) => { const c = new THREE.Color(color); return new THREE.MeshToonMaterial({ color: c, gradientMap, emissive: c.clone().multiplyScalar(emi) }); };
  const basic = (color) => new THREE.MeshBasicMaterial({ color });
  // Inverted hull for smooth shapes (back faces pushed out along normals) ...
  const hull = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: INK } }, side: THREE.BackSide,
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * 0.035, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }',
  });
  // ... and a scaled shell for flat-faced shapes, whose split normals would tear a hull apart.
  const shell = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  const ink = (m) => { m.add(new THREE.Mesh(m.geometry, hull)); return m; };
  const inkBox = (m, w = 0.06) => {
    m.geometry.computeBoundingBox(); const s = m.geometry.boundingBox.getSize(_d);
    const o = new THREE.Mesh(m.geometry, shell); o.scale.set(1 + w * 2 / (s.x * m.scale.x || 1), 1 + w * 2 / (s.y * m.scale.y || 1), 1 + w * 2 / (s.z * m.scale.z || 1)); m.add(o); return m;
  };
  const mesh = (geo, mat, x = 0, y = 0, z = 0, outline = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return outline ? ink(m) : m; };
  const box = (w, h, d, mat, x = 0, y = 0, z = 0, outline = 0.06) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return outline ? inkBox(m, outline) : m; };
  // a capsule from a to b
  const limb = (a, b, r, mat, outline = true) => {
    _d.subVectors(b, a); const len = _d.length();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len), 3, 8), mat);
    m.position.copy(a).addScaledVector(_d, 0.5); m.quaternion.setFromUnitVectors(_y, _d.normalize());
    return outline ? ink(m) : m;
  };
  return { toon, basic, ink, inkBox, mesh, box, limb };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------
// Whiskers: a praying mantis who is quite sure it is a cat. Collar, bell,
// a little "w" mouth and whiskers it seems to have drawn on itself.
// ---------------------------------------------------------------------------
export function makeMantis(K) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const green = K.toon(0x9be06a, 0.22), pale = K.toon(0xd6f5a0, 0.22), wing = K.toon(0x6cb54c, 0.2);
  const red = K.toon(0xe8434f, 0.25), gold = K.toon(0xffc94d, 0.3);
  const legs = [];
  for (const [z, s] of [[0.05, 1], [0.05, -1], [-0.32, 1], [-0.32, -1]]) {
    const hip = V(0.1 * s, 0.72, z), knee = V(0.46 * s, 0.98, z + (z > 0 ? 0.12 : -0.12)), foot = V(0.62 * s, 0.02, z + (z > 0 ? 0.22 : -0.26));
    const leg = new THREE.Group(); leg.position.copy(hip); knee.sub(hip); foot.sub(hip); // pivot at the hip, so a stride swings the foot and the leg stays on
    leg.add(K.mesh(new THREE.SphereGeometry(0.045, 8, 6), green), K.limb(V(0, 0, 0), knee, 0.035, green), K.limb(knee, foot, 0.03, green)); body.add(leg); legs.push(leg);
  }
  // abdomen (curls up a little) with folded wings on top
  const abd = new THREE.Group(); abd.position.set(0, 0.78, -0.12); body.add(abd);
  const belly = K.mesh(new THREE.SphereGeometry(1, 18, 12), pale, 0, 0, -0.48); belly.scale.set(0.26, 0.24, 0.6); belly.rotation.x = 0.2; abd.add(belly);
  for (const s of [-1, 1]) { const w = K.mesh(new THREE.SphereGeometry(1, 14, 8), wing, 0.08 * s, 0.17, -0.46); w.scale.set(0.16, 0.05, 0.56); w.rotation.set(0.2, -0.08 * s, 0.12 * s); abd.add(w); }
  // thorax: the long, upright "neck"
  body.add(K.limb(V(0, 0.74, -0.06), V(0, 1.32, 0.12), 0.1, green));
  // collar and bell
  const collar = K.mesh(new THREE.TorusGeometry(0.12, 0.04, 8, 18), red, 0, 1.3, 0.11); collar.rotation.x = Math.PI / 2 - 0.3; body.add(collar);
  const bell = K.mesh(new THREE.SphereGeometry(0.065, 12, 8), gold, 0, 1.21, 0.25); body.add(bell);
  bell.add(K.mesh(new THREE.BoxGeometry(0.1, 0.012, 0.03), K.basic(0x5a3b10), 0, -0.02, 0.05, false));
  // raptorial arms, folded in prayer (pivot at the shoulder)
  // held under the chin, not over the face: the upper arm hangs forward, the big spiky forearm folds up
  // in front of the chest, and the little hooked hand tucks back down against it
  const arms = [-1, 1].map(s => {
    const a = new THREE.Group(); a.position.set(0.09 * s, 1.13, 0.17); body.add(a);
    const elbow = V(0.05 * s, -0.2, 0.12), wrist = V(0.035 * s, -0.04, 0.3), hand = V(0.03 * s, -0.19, 0.25);
    a.add(K.mesh(new THREE.SphereGeometry(0.05, 8, 6), green));
    a.add(K.limb(V(0, 0, 0), elbow, 0.04, green));
    const fore = K.limb(elbow, wrist, 0.052, green); a.add(fore);
    for (let i = 1; i <= 3; i++) { // three soft spikes along the inside of the forearm
      const p = elbow.clone().lerp(wrist, i / 4.2), sp = K.mesh(new THREE.ConeGeometry(0.02, 0.07, 6), pale, p.x, p.y - 0.03, p.z - 0.03, false);
      sp.rotation.x = Math.PI * 0.8; a.add(sp);
    }
    a.add(K.limb(wrist, hand, 0.03, pale));
    const hook = K.mesh(new THREE.ConeGeometry(0.022, 0.07, 6), pale, hand.x, hand.y - 0.02, hand.z - 0.03, false); hook.rotation.x = Math.PI * 0.75; a.add(hook);
    return a;
  });
  // the head: a big soft triangle with huge eyes
  const head = new THREE.Group(); head.position.set(0, 1.5, 0.2); body.add(head);
  const skull = K.mesh(new THREE.SphereGeometry(0.3, 20, 14), green); skull.scale.set(1.4, 0.95, 0.85); head.add(skull);
  const chin = K.mesh(new THREE.ConeGeometry(0.14, 0.26, 12), green, 0, -0.24, 0.04); chin.rotation.x = Math.PI; head.add(chin);
  const eyes = [], irises = [];
  const eyeM = K.basic(0x1d3324), shine = K.basic(0xffffff), iris = K.basic(new THREE.Color(0.5, 1.6, 0.9));
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(0.3 * s, 0.06, 0.08); head.add(e);
    const ball = K.mesh(new THREE.SphereGeometry(0.17, 16, 12), eyeM); ball.scale.set(1, 1.1, 0.9); e.add(ball);
    const ir = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), iris); ir.position.set(0.02 * s, -0.05, 0.11); ir.scale.z = 0.4; e.add(ir); irises.push(ir);
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), shine); h1.position.set(0.05 * s, 0.07, 0.13); e.add(h1);
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), shine); h2.position.set(-0.04 * s, -0.06, 0.15); e.add(h2);
    eyes.push(e);
  }
  // cat mouth "w" and drawn-on whiskers
  const inkM = K.basic(0x1a0f2e), arc = new THREE.TorusGeometry(0.035, 0.009, 4, 10, Math.PI);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(arc, inkM); m.position.set(0.035 * s, -0.17, 0.19); m.rotation.z = Math.PI; head.add(m); }
  const whiskerGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.2, 4);
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
    const w = new THREE.Mesh(whiskerGeo, inkM); w.position.set(0.2 * s, -0.1 + k * 0.035, 0.17); w.rotation.z = Math.PI / 2 + k * 0.18 * s; w.rotation.y = -0.4 * s; head.add(w);
  }
  // antennae
  const antennae = [-1, 1].map(s => {
    const a = new THREE.Group(); a.position.set(0.1 * s, 0.22, 0.05); head.add(a);
    const c = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(0.05 * s, 0.4, 0.05), V(0.28 * s, 0.5, -0.15));
    a.add(new THREE.Mesh(new THREE.TubeGeometry(c, 10, 0.014, 4), inkM));
    a.add(K.mesh(new THREE.SphereGeometry(0.03, 6, 4), green, 0.28 * s, 0.5, -0.15, false));
    return a;
  });
  g.scale.setScalar(0.9);
  return { group: g, body, head, arms, legs, eyes, irises, antennae, abd, bell, stare: 0, step: 0, groom: 0, groomT: 4, tilt: 0, tiltT: 2, blinkT: 2, look: 0, hopV: 0, y: 0 };
}

// Whiskers' animation. speed is ground speed (m/s), mood: 'idle' | 'nervous' | 'talk'
export function animMantis(m, dt, time, speed, mood = 'idle') {
  // The stare: everything stops, the head swivels round to watch Mote, the pupils go small.
  m.stare = Math.max(0, m.stare - dt);
  const pupil = m.stare > 0 ? 0.4 : 1;
  for (const ir of m.irises) { const k = ir.scale.x + (pupil * 0.9 - ir.scale.x) * Math.min(1, dt * 10); ir.scale.set(k, k * 0.94, 0.4); }
  if (m.stare > 0) {
    m.body.position.y *= 0.8; m.body.rotation.x *= 0.8; m.groom = 0;
    let d = m.look - m.head.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    m.head.rotation.y += d * Math.min(1, dt * 9); m.head.rotation.z *= 0.85; m.head.rotation.x *= 0.85;
    m.eyes[0].scale.y = m.eyes[1].scale.y = 1; // it does not blink
    return;
  }
  const moving = Math.min(1, speed / 6);
  m.step += dt * 15 * moving;
  const hop = Math.abs(Math.sin(m.step)) * moving;
  m.body.position.y = hop * 0.18;
  m.body.rotation.x = moving * 0.25 - hop * 0.1;
  for (let i = 0; i < 4; i++) m.legs[i].rotation.x = Math.sin(m.step + (i % 2) * Math.PI + (i > 1 ? Math.PI / 2 : 0)) * 0.4 * moving;
  m.abd.rotation.x = Math.sin(time * 2.2) * 0.04 + hop * 0.15;
  // head tilts, like a cat considering something
  m.tiltT -= dt;
  if (m.tiltT <= 0) { m.tiltT = 1.5 + Math.random() * 3; m.tilt = Math.random() < 0.5 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.3); }
  // grooming: lick a forearm, rub the face with it
  m.groomT -= dt;
  if (m.groomT <= 0 && moving < 0.1 && mood === 'idle') { m.groom = 2.2; m.groomT = 5 + Math.random() * 6; }
  if (moving > 0.1) m.groom = 0;
  m.groom = Math.max(0, m.groom - dt);
  const gk = m.groom > 0 ? Math.min(1, m.groom * 3, (2.2 - m.groom) * 4) : 0;
  const nerv = mood === 'nervous' ? 1 : 0;
  m.head.rotation.z += ((m.tilt * (1 - gk) + gk * 0.35 + Math.sin(time * 23) * 0.04 * nerv) - m.head.rotation.z) * Math.min(1, dt * 6);
  m.head.rotation.x = gk * 0.35 + Math.sin(time * 3.1) * 0.03 + (mood === 'talk' ? Math.abs(Math.sin(time * 9)) * 0.08 : 0);
  m.head.rotation.y += ((m.look || 0) - m.head.rotation.y) * Math.min(1, dt * 5);
  m.arms[0].rotation.x = -gk * (1.1 + Math.sin(time * 14) * 0.25) + Math.sin(time * 2.2) * 0.05 + moving * 0.3;
  m.arms[1].rotation.x = Math.sin(time * 2.2 + 1) * 0.05 + moving * 0.3 - nerv * 0.4;
  for (let i = 0; i < 2; i++) m.antennae[i].rotation.z = Math.sin(time * (3 + i) + i) * 0.15 + nerv * Math.sin(time * 30 + i) * 0.1;
  // blink
  m.blinkT -= dt; if (m.blinkT < -0.1) m.blinkT = 2 + Math.random() * 3;
  const b = m.blinkT < 0 ? 0.15 : 1; m.eyes[0].scale.y = m.eyes[1].scale.y = b;
  m.bell.rotation.z = Math.sin(time * 6) * 0.3 * (0.2 + moving);
}

// ---------------------------------------------------------------------------
// Villagers: same chibi proportions as Mote.
// ---------------------------------------------------------------------------
// A hat turned on a lathe: a crown that sits over the head and a brim that flares out
// and droops. back > 0 stretches the brim out behind (a sou'wester); front < 1 narrows it.
function brimHat(K, mat, { crownR, topR, crownH, brimR, droop = 0.04, back = 0, backDroop = 0, front = 1, round = false }) {
  const prof = round
    ? [[0.001, crownH], [topR * 0.55, crownH * 0.97], [topR * 0.85, crownH * 0.85], [crownR * 0.97, crownH * 0.5], [crownR, 0.02]]
    : [[0.001, crownH], [topR * 0.96, crownH], [topR, crownH * 0.94], [crownR, 0.02]];
  prof.push([crownR + 0.01, 0], [brimR, -droop], [brimR - 0.01, -droop - 0.04], [crownR, -0.035], [0.001, -0.035]);
  const geo = new THREE.LatheGeometry(prof.reverse().map(([x, y]) => new THREE.Vector2(x, y)), 28); // bottom to top, so the faces point out
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z); if (r <= crownR + 0.005) continue;
    const t = Math.min(1, (r - crownR) / (brimR - crownR));
    if (z < 0) { const k = -z / r; pos.setZ(i, z * (1 + back * t * k)); pos.setY(i, pos.getY(i) - backDroop * t * k); }
    else { const k = z / r; pos.setZ(i, z * (1 - (1 - front) * t * k)); }
  }
  geo.computeVertexNormals();
  return K.mesh(geo, mat);
}
export function makeVillager(K, o) {
  const g = new THREE.Group(), rig = new THREE.Group(); g.add(rig);
  const outfit = K.toon(o.outfit, 0.18), skin = K.toon(o.skin ?? 0xffd6c2, 0.2), hair = K.toon(o.hair, 0.2), trim = K.toon(o.trim ?? 0xffffff, 0.2);
  const pts = (o.body || [[0.001, 0], [0.48, 0.02], [0.52, 0.12], [0.46, 0.4], [0.34, 0.7], [0.26, 0.86], [0.001, 0.9]]).map(([x, y]) => new THREE.Vector2(x, y));
  const body = K.mesh(new THREE.LatheGeometry(pts, 18), outfit); rig.add(body);
  const feet = [-1, 1].map(s => { const f = K.mesh(new THREE.SphereGeometry(0.13, 10, 8), K.toon(0x5b3a2a), 0.17 * s, 0.06, 0.08); f.scale.set(1, 0.6, 1.3); rig.add(f); return f; });
  const hands = [-1, 1].map(s => { const h = K.mesh(new THREE.SphereGeometry(0.11, 10, 8), skin, 0.42 * s, 0.45, 0.12); rig.add(h); return h; });
  const head = new THREE.Group(); head.position.y = 1.28; rig.add(head);
  const skull = K.mesh(new THREE.SphereGeometry(0.5, 22, 16), skin); skull.scale.set(1, 0.94, 0.95); head.add(skull);
  // eyes: dots, or happy arcs for the old and kindly
  const eyes = [], blush = [], hairs = [], x = {};
  for (const s of [-1, 1]) {
    let e;
    if (o.eyes === 'arc') { e = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 5, 12, Math.PI), K.basic(0x241640)); }
    else {
      e = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), K.basic(0x241640)); ball.scale.set(0.85, 1.2, 0.4); e.add(ball);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 4), K.basic(0xffffff)); h.position.set(0.02 * s, 0.04, 0.03); e.add(h);
    }
    e.position.set(0.18 * s, -0.02, 0.46); e.rotation.y = 0.35 * s; head.add(e); eyes.push(e);
    const bl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), K.basic(0xff9aa8)); bl.scale.set(1.2, 0.6, 0.3); bl.position.set(0.3 * s, -0.13, 0.38); bl.rotation.y = 0.6 * s; head.add(bl); blush.push(bl);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 4, 10, Math.PI), K.basic(0x241640)); mouth.position.set(0, -0.16, 0.47); mouth.rotation.z = Math.PI; head.add(mouth);
  // hair
  const back = K.mesh(new THREE.SphereGeometry(0.5, 16, 12), hair, 0, 0.06, -0.1); back.scale.set(1.03, 0.96, 0.92); head.add(back); hairs.push(back);
  for (let i = -2; i <= 2; i++) { const b = K.mesh(new THREE.SphereGeometry(0.15, 10, 8), hair, i * 0.15, 0.28 - Math.abs(i) * 0.04, 0.36 - Math.abs(i) * 0.05); b.scale.set(1, 0.8, 0.75); head.add(b); hairs.push(b); }
  if (o.style === 'bun') { x.bun = K.mesh(new THREE.SphereGeometry(0.2, 12, 10), hair, 0, 0.48, -0.18); head.add(x.bun); const sh = K.mesh(new THREE.TorusGeometry(0.33, 0.1, 8, 20), trim, 0, 0.82, 0); sh.rotation.x = Math.PI / 2; rig.add(sh); x.scarf = sh; }
  if (o.style === 'ears') { // a hood with bunny ears
    const hood = K.mesh(new THREE.SphereGeometry(0.56, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), outfit, 0, 0.04, -0.06); head.add(hood); x.hood = hood; x.ears = [];
    for (const s of [-1, 1]) { const e = K.mesh(new THREE.CapsuleGeometry(0.09, 0.42, 4, 8), outfit, 0.2 * s, 0.68, -0.05); e.rotation.z = -0.25 * s; e.scale.z = 0.6; head.add(e); x.ears.push(e); }
  }
  if (o.style === 'kerchief') {
    const k = K.mesh(new THREE.SphereGeometry(0.54, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), trim, 0, 0.06, -0.04); k.rotation.x = -0.25; head.add(k);
    const apron = K.mesh(new THREE.SphereGeometry(0.4, 12, 8), K.toon(0xfff6ea, 0.25), 0, 0.36, 0.22); apron.scale.set(0.8, 0.95, 0.4); rig.add(apron); x.kerchief = k; x.apron = apron;
  }
  if (o.style === 'tophat') { // the Mayor: a top hat and a sash of office
    const hatM = K.toon(0x2a2236, 0.15), band = K.toon(o.trim ?? 0xd94a5a, 0.2);
    const brim = K.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 20), hatM, 0, 0.42, 0); head.add(brim);
    const crown = K.mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.62, 18), hatM, 0, 0.74, 0); head.add(crown);
    const hb = K.mesh(new THREE.CylinderGeometry(0.345, 0.345, 0.1, 18), band, 0, 0.5, 0, 0); head.add(hb);
    const sash = K.mesh(new THREE.TorusGeometry(0.47, 0.05, 6, 24), band, 0, 0.5, 0.02); sash.rotation.set(Math.PI / 2, 0.55, 0); sash.scale.set(1, 0.72, 1); rig.add(sash);
    x.hat = crown; x.sash = sash; x.hatParts = [brim, crown, hb];
  }
  if (o.style === 'pigtails') { // the twins: two round buns, one each side
    x.tails = [-1, 1].map(s => { const t = K.mesh(new THREE.SphereGeometry(0.17, 10, 8), hair, 0.46 * s, 0.12, -0.08); head.add(t); return t; });
  }
  if (o.style === 'glasses') { // Ida: a grey bun and round spectacles
    x.bun = K.mesh(new THREE.SphereGeometry(0.19, 12, 10), hair, 0, 0.32, -0.4); head.add(x.bun);
    const rim = K.basic(0x4a3a5a);
    x.glasses = new THREE.Group();
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 16), rim); r.position.set(0.18 * s, -0.02, 0.49); r.rotation.y = 0.3 * s; x.glasses.add(r); }
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 4), rim); br.rotation.z = Math.PI / 2; br.position.set(0, 0.0, 0.52); x.glasses.add(br);
    head.add(x.glasses);
  }
  if (o.style === 'souwester') { // Fen: a yellow rain hat, its brim long at the back
    const hat = brimHat(K, K.toon(0xf2c43a, 0.2), { crownR: 0.6, topR: 0.54, crownH: 0.5, brimR: 0.78, droop: 0.07, back: 0.45, backDroop: 0.16, front: 0.8, round: true });
    hat.position.set(0, 0.11, -0.06); head.add(hat); x.hat = x.brim = hat;
  }
  if (o.style === 'brim') { // Wick: a wide hat pulled low, so you never quite see his eyes
    const hat = brimHat(K, K.toon(0x2e2a3a, 0.15), { crownR: 0.59, topR: 0.47, crownH: 0.48, brimR: 0.92, droop: 0.06 });
    hat.position.set(0, 0.1, -0.05); head.add(hat); x.hat = x.brim = hat;
    for (const h of hairs.slice(1)) h.visible = false; // the fringe is under the hat
  }
  // held props
  if (o.prop === 'rod') { // a fishing rod held out over the water
    const r = K.limb(new THREE.Vector3(0.4, 0.5, 0.15), new THREE.Vector3(0.55, 1.9, 1.6), 0.025, K.toon(0x8a5a32)); rig.add(r); x.prop = r; hands[1].position.set(0.4, 0.5, 0.18);
  }
  if (o.prop === 'lamppole') { // a long pole with a little flame on the end
    const pole = K.limb(new THREE.Vector3(0.44, 0.1, 0.2), new THREE.Vector3(0.5, 2.4, 0.3), 0.03, K.toon(0x5a3b2c)); rig.add(pole);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.8, 0.6) })); fl.position.set(0.5, 2.45, 0.3); rig.add(fl);
    x.prop = pole; x.flame = fl; hands[1].position.set(0.45, 0.62, 0.2);
  }
  if (o.prop === 'cane') { const c = K.mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 6), K.toon(0x8a5a32), 0.48, 0.15, 0.18); rig.add(c); x.prop = c; hands[1].position.set(0.48, 0.62, 0.18); }
  if (o.prop === 'pin') { const p = K.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 8), K.toon(0xd9a066), 0, 0.5, 0.36); p.rotation.z = Math.PI / 2; rig.add(p); x.prop = p; hands[0].position.set(-0.36, 0.5, 0.36); hands[1].position.set(0.36, 0.5, 0.36); }
  g.scale.setScalar(o.scale ?? 1.15);
  return { group: g, rig, head, hands, eyes, mouth, body, skull, back, feet, blush, hairs, outfit, skin, x, phase: Math.random() * 6, blinkT: Math.random() * 3, talk: 0 };
}
export function animVillager(v, dt, time, lookYaw = 0, bounce = 0) {
  const t = time + v.phase;
  v.rig.scale.y = 1 + Math.sin(t * 2.4) * 0.025 + bounce * Math.abs(Math.sin(t * 9)) * 0.06;
  v.rig.position.y = bounce * Math.abs(Math.sin(t * 9)) * 0.12;
  v.head.rotation.y += (lookYaw - v.head.rotation.y) * Math.min(1, dt * 4);
  v.head.rotation.z = Math.sin(t * 1.3) * 0.05;
  v.talk = Math.max(0, v.talk - dt);
  v.mouth.scale.y = v.talk > 0 ? 1 + Math.abs(Math.sin(t * 14)) * 1.2 : 1;
  v.blinkT -= dt; if (v.blinkT < -0.1) v.blinkT = 2 + Math.random() * 3;
  if (v.uncanny) v.blinkT = 1; // they've stopped blinking
  for (const e of v.eyes) e.scale.y = v.blinkT < 0 ? 0.15 : 1;
  if (v.quirk) v.quirk(v, dt, t, lookYaw, bounce); // each of them goes wrong in their own way
}

// ---------------------------------------------------------------------------
// Cottages: plaster walls, a pointy roof, a chimney and warm windows.
// ---------------------------------------------------------------------------
const WINDOW = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.45, 0.6) });
const DARKWIN = new THREE.MeshBasicMaterial({ color: 0x2a2236 });
const prismGeo = new THREE.CylinderGeometry(1, 1, 1, 3, 1, false, Math.PI / 2).rotateZ(Math.PI / 2);
export function makeCottage(K, o) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  const { w, d } = o, wh = o.wallH ?? 2.6, rh = o.roofH ?? 2.2, W = o.warp || {};
  const rnd = o.rnd || Math.random;
  const wall = K.toon(o.wall, 0.15), roof = K.toon(o.roof, 0.15), beam = K.toon(0x5a3b2c, 0.1), stone = K.toon(0x8d86a0, 0.12);
  g.add(K.box(w + 0.5, 1.4, d + 0.5, stone, 0, -0.45, 0));
  g.add(K.box(w, wh, d, wall, 0, wh / 2, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(K.box(0.22, wh, 0.22, beam, sx * w / 2, wh / 2, sz * d / 2, 0));
  g.add(K.box(w + 0.1, 0.18, d + 0.1, beam, 0, wh, 0, 0));
  // the roof, chimney and vane live in their own group so corruption can knock them askew
  const roofG = new THREE.Group(); g.add(roofG);
  const rw = W.tier >= 2 ? d : w, rd = W.tier >= 2 ? w : d; // turned the wrong way, it no longer fits
  const r = K.inkBox(new THREE.Mesh(prismGeo, roof), 0.08); r.scale.set(rw + 0.9, rh / 1.5, (rd + 1) / 1.732); r.position.y = wh + 0.5 * rh / 1.5; roofG.add(r);
  roofG.add(K.box(rw + 1.1, 0.2, 0.26, beam, 0, wh + rh * 1.0 + 0.02, 0, 0.04)); // ridge cap
  // chimney
  const cx = w * 0.28, ch = rh * 0.9;
  const chim = K.box(0.6, ch, 0.6, stone, cx, wh + rh * 0.55, -d * 0.18); chim.rotation.z = W.chimneyLean || 0; roofG.add(chim);
  const chimneyTop = new THREE.Object3D(); chimneyTop.position.set(cx - Math.sin(W.chimneyLean || 0) * ch / 2, wh + rh * 0.55 + ch / 2 + 0.2, -d * 0.18); roofG.add(chimneyTop);
  // door + windows
  const lit = o.lit !== false, win = lit ? WINDOW : DARKWIN;
  const doorM = K.toon(o.door ?? 0x7a4a2e, 0.15);
  for (let i = 0; i < (W.doors || 1); i++) {
    const dy = i === 0 ? (W.doorY || 0.85) : 0.85, dx = i === 0 ? -w * 0.18 : w * 0.25; // the second door goes nowhere
    g.add(K.box(0.95, 1.7, 0.14, doorM, dx, dy, d / 2 + 0.03, 0.05));
    g.add(K.mesh(new THREE.SphereGeometry(0.06, 6, 4), K.toon(0xffc94d, 0.4), dx + 0.3, dy, d / 2 + 0.13, false));
  }
  const addWin = (x, y, z, ry) => {
    const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry; g.add(f);
    f.add(K.box(0.8, 0.8, 0.1, beam, 0, 0, 0, 0));
    f.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.12), win).translateZ(0.01));
    f.add(K.box(0.05, 0.64, 0.14, beam, 0, 0, 0.02, 0), K.box(0.64, 0.05, 0.14, beam, 0, 0, 0.02, 0));
    if (o.shutter) for (const s of [-1, 1]) f.add(K.box(0.3, 0.82, 0.06, K.toon(o.shutter, 0.2), s * 0.58, 0, 0.04, 0.04));
    if (o.boarded) for (const a of [-0.5, 0.6]) { const b = K.box(0.95, 0.12, 0.06, beam, 0, 0, 0.1, 0); b.rotation.z = a; f.add(b); }
  };
  addWin(w * 0.22, 1.5 + (W.winLift || 0), d / 2 + 0.03, 0);
  for (let i = 0; i < (W.extraWin || 0); i++) { // windows where windows shouldn't be
    const side = rnd() * 4 | 0, t = rnd() - 0.5, y = 0.6 + rnd() * (wh - 0.9);
    if (side === 0) addWin(t * w * 0.8, y, d / 2 + 0.03, (rnd() - 0.5) * 0.4);
    else if (side === 1) addWin(t * w * 0.8, y, -d / 2 - 0.03, Math.PI);
    else addWin((side === 2 ? 1 : -1) * (w / 2 + 0.03), y, t * d * 0.8, (side === 2 ? 1 : -1) * Math.PI / 2 + (rnd() - 0.5) * 0.5);
  }
  addWin(-w * 0.15, 1.5, -d / 2 - 0.03, Math.PI);
  addWin(w * 0.2, 1.5, -d / 2 - 0.03, Math.PI);
  for (const s of [-1, 1]) addWin(s * (w / 2 + 0.03), 1.5, 0, s * Math.PI / 2);
  if (o.boarded) for (const a of [-0.45, 0.45]) { const b = K.box(1.2, 0.14, 0.06, beam, -w * 0.18, 0.95, d / 2 + 0.14, 0); b.rotation.z = a; g.add(b); }
  if (o.vane) { // Mote's house: a star on a pole
    const pole = K.box(0.06, 1.2, 0.06, beam, -w * 0.3, wh + rh + 0.4, 0, 0); roofG.add(pole);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), K.toon(0xffc94d, 0.5)); star.scale.z = 0.35; star.userData.dynamic = true; star.position.set(-w * 0.3, wh + rh + 1.05, 0); roofG.add(star);
    root.userData.star = star;
  }
  // corruption: shove the roof about, lean the whole house
  if (W.tier) {
    roofG.position.x = W.roofShift || 0;
    roofG.position.y = (W.roofFloat || 0) - (W.roofSink || 0);
    roofG.rotation.y = W.roofYaw || 0;
    if (W.roofFlip) { roofG.rotation.z = Math.PI * 0.85; roofG.position.y += (wh + rh) * 2 + 0.5; }
    g.rotation.z = W.lean || 0;
  }
  root.position.set(o.x, o.y, o.z); root.rotation.y = o.rot;
  const g0 = root;
  return { group: g0, chimneyTop, collider: { x: o.x, z: o.z, rot: o.rot, hw: w / 2 + 0.35, hd: d / 2 + 0.35 } };
}

// Push a circle (pos, radius) out of rotated boxes. Returns true if it hit one.
export function collideBoxes(boxes, pos, r) {
  let hit = false;
  for (const b of boxes) {
    const dx = pos.x - b.x, dz = pos.z - b.z;
    if (dx * dx + dz * dz > (b.hw + b.hd + r) ** 2) continue;
    const c = Math.cos(b.rot), s = Math.sin(b.rot);
    const lx = dx * c - dz * s, lz = dx * s + dz * c; // into the box's frame
    const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
    let ex = lx - qx, ez = lz - qz, d = Math.sqrt(ex * ex + ez * ez);
    if (d >= r) continue;
    let nx, nz;
    if (d > 1e-5) { nx = ex / d; nz = ez / d; }
    else { // centre inside: leave by the nearest face
      const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz);
      if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; d = -px; } else { nx = 0; nz = Math.sign(lz) || 1; d = -pz; }
    }
    const push = r - d, wx = nx * c + nz * s, wz = -nx * s + nz * c;
    pos.x += wx * push; pos.z += wz * push; hit = true;
  }
  return hit;
}

// Merge every static mesh under `roots` into one mesh per material (world-space,
// non-indexed). The village is a few hundred little parts; this makes it ~15 draws.
export function bakeStatic(scene, roots) {
  const byMat = new Map();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh || !o.visible || o.userData.dynamic) return;
      let hidden = false; for (let p = o; p; p = p.parent) if (!p.visible || p.userData.dynamic) hidden = true;
      if (hidden) return;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(o.matrixWorld);
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(g);
    });
  }
  const out = [];
  for (const root of roots) { // keep only what is dynamic
    const keep = [];
    root.traverse(o => { if (o.userData.dynamic) keep.push(o); });
    for (const k of keep) { k.updateMatrixWorld(true); const m = k.matrixWorld.clone(); scene.add(k); m.decompose(k.position, k.quaternion, k.scale); out.push(k); }
    root.removeFromParent();
  }
  for (const [mat, geos] of byMat) {
    let n = 0; for (const g of geos) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
    for (const g of geos) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mat); scene.add(m); out.push(m);
  }
  return out; // everything added to the scene, so it can be torn down and rebuilt
}

// The statue in the square: a tall, hooded, bearded wizard with the face worn away,
// staff raised, other hand out as if holding something back. A stone cat sits at
// his feet; nobody in the village has ever mentioned it.
export function makeStatue(K) {
  const g = new THREE.Group();
  const stone = K.toon(0xb8ae9e, 0.08), dark = K.toon(0x9a8f80, 0.08), moss = K.toon(0x7f9a5e, 0.1);
  g.add(K.box(2.6, 1.3, 2.6, stone, 0, 0.65, 0), K.box(3.0, 0.3, 3.0, dark, 0, 0.15, 0));
  g.add(K.box(1.3, 0.5, 0.08, K.toon(0x8a6a3a, 0.2), 0, 0.7, 1.32, 0.03)); // plaque
  const fig = new THREE.Group(); fig.position.y = 1.3; g.add(fig);
  // long robe and a heavy mantle
  const robe = [[0.001, 0], [0.95, 0], [0.9, 0.3], [0.72, 1.4], [0.55, 2.6], [0.5, 3.3], [0.32, 3.7], [0.001, 3.75]].map(([x, y]) => new THREE.Vector2(x, y));
  fig.add(K.mesh(new THREE.LatheGeometry(robe, 18), stone));
  const mantle = K.mesh(new THREE.SphereGeometry(0.75, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), dark, 0, 3.15, 0); mantle.scale.set(1, 0.7, 0.85); fig.add(mantle);
  fig.add(K.mesh(new THREE.TorusGeometry(0.5, 0.07, 6, 18), dark, 0, 1.9, 0, false)).children.at(-1).rotation.x = Math.PI / 2; // belt
  // head: deep hood, a smooth blank face, a long beard
  const head = new THREE.Group(); head.position.set(0, 4.05, 0.05); fig.add(head);
  const face = K.mesh(new THREE.SphereGeometry(0.34, 16, 12), stone); face.scale.set(0.9, 1.1, 0.95); head.add(face);
  const hood = K.mesh(new THREE.SphereGeometry(0.48, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), dark, 0, 0.05, -0.08); hood.rotation.x = -0.35; head.add(hood);
  const hoodTip = K.mesh(new THREE.ConeGeometry(0.2, 0.6, 10), dark, 0, 0.25, -0.5); hoodTip.rotation.x = -1.9; head.add(hoodTip);
  const beard = K.mesh(new THREE.ConeGeometry(0.28, 1.3, 10), stone, 0, -0.75, 0.22); beard.rotation.x = Math.PI - 0.12; head.add(beard);
  // right arm raised with the staff, left arm held out, palm forward
  const sh = (s) => V(0.48 * s, 3.4, 0);
  fig.add(K.limb(sh(1), V(0.85, 4.2, 0.25), 0.15, stone), K.limb(V(0.85, 4.2, 0.25), V(0.9, 4.9, 0.35), 0.13, stone));
  fig.add(K.mesh(new THREE.SphereGeometry(0.16, 10, 8), stone, 0.9, 4.95, 0.35));
  fig.add(K.limb(V(0.92, 3.2, 0.35), V(0.88, 6.4, 0.35), 0.07, dark));
  const ring = K.mesh(new THREE.TorusGeometry(0.4, 0.07, 8, 20, Math.PI * 1.6), stone, 0.88, 6.75, 0.35); ring.rotation.z = Math.PI * 0.7; fig.add(ring);
  fig.add(K.limb(sh(-1), V(-0.85, 3.3, 0.55), 0.15, stone), K.limb(V(-0.85, 3.3, 0.55), V(-0.95, 3.5, 1.15), 0.13, stone));
  const palm = K.mesh(new THREE.SphereGeometry(0.17, 10, 8), stone, -0.97, 3.55, 1.25); palm.scale.set(1, 1.2, 0.6); fig.add(palm);
  // moss creeping up the hem
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, m = K.mesh(new THREE.SphereGeometry(0.22, 8, 6), moss, Math.cos(a) * 0.88, 0.12, Math.sin(a) * 0.88, false); m.scale.set(1.3, 0.6, 1); fig.add(m); }
  // the cat at his feet
  const cat = new THREE.Group(); cat.position.set(0.85, 1.3, 1.0); cat.rotation.y = -0.4; g.add(cat);
  const cb = K.mesh(new THREE.SphereGeometry(0.26, 12, 10), stone, 0, 0.24, 0); cb.scale.set(0.85, 1, 1.05); cat.add(cb);
  cat.add(K.mesh(new THREE.SphereGeometry(0.17, 12, 10), stone, 0, 0.58, 0.08));
  for (const s of [-1, 1]) { const e = K.mesh(new THREE.ConeGeometry(0.06, 0.13, 6), stone, 0.09 * s, 0.75, 0.06); e.rotation.z = -0.25 * s; cat.add(e); }
  const tail = K.mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 12, Math.PI), stone, 0.05, 0.04, 0.08); tail.rotation.x = Math.PI / 2; cat.add(tail);
  return g;
}
