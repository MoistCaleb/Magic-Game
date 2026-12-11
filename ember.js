import * as THREE from 'three';
import { GEO } from './world.js';

// Ember Hollow's story: the ruins of Tamsin's workshop on an island in a moat of
// lava that never cooled. Mote's hand remembers the circle that cools it (Nova).
// Three notebooks, in a hand that writes "Master says..." on every page. Reading the
// last one wakes Kindle: a big friendly fire spirit who calls him Master, and underneath,
// a firefly, and underneath that, a girl in goggles who stood where she was told.
// Beating Kindle gives back the memory of the Singularity, and the light rune.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const KS = 1.6; // Kindle's size
const LEGM = new THREE.MeshBasicMaterial({ color: 0x1a1220 });
const rod = new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
const _y = V(0, 1, 0), _d = V(0, 0, 0);
function bone(a, b, th, mat = LEGM) { _d.subVectors(b, a); const m = new THREE.Mesh(rod, mat); m.position.copy(a); m.scale.set(th, _d.length(), th); m.quaternion.setFromUnitVectors(_y, _d.normalize()); return m; }
const ball = new THREE.SphereGeometry(1, 16, 12);

export function createEmber(ctx) {
  const { scene, K, groundAt, player, state, flags, quests, P, PAL } = ctx;
  const C = V(GEO.ember.x + 8, 0, GEO.ember.z + 12); C.y = groundAt(C.x, C.z); // the island
  const IN = 7.5, OUT = 11, N = 20; // the moat, in N pieces that cool one at a time
  const root = new THREE.Group(); scene.add(root);
  const colliders = ctx.colliders;

  // ---- the moat
  const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.32, 0.05) });
  const crust = K.toon(0x3b2c2c, 0.12);
  const cooled = new Set(flags.emberCool || []);
  const segs = [];
  for (let i = 0; i < N; i++) {
    const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
    const geo = new THREE.RingGeometry(IN, OUT, 5, 3, a0, a1 - a0).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) { const x = pos.getX(k) + C.x, z = pos.getZ(k) + C.z; pos.setXYZ(k, x, groundAt(x, z) + 0.09, z); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, cooled.has(i) ? crust : hot); root.add(m);
    segs.push({ m, a: (a0 + a1) / 2 });
  }
  const segOf = (x, z) => { let a = Math.atan2(-(z - C.z), x - C.x); if (a < 0) a += Math.PI * 2; return Math.min(N - 1, (a / (Math.PI * 2) * N) | 0); };
  function cool(i) {
    if (cooled.has(i)) return false;
    cooled.add(i); segs[i].m.material = crust; flags.emberCool = [...cooled];
    const a = segs[i].a, r = (IN + OUT) / 2, x = C.x + Math.cos(a) * r, z = C.z - Math.sin(a) * r;
    P.burst(V(x, groundAt(x, z) + 0.4, z), 40, 6, [[3, 3, 3], [1.5, 1.5, 1.6], [2.2, 5, 7]], 0.5, 1.4, { up: 3, drag: 1.2 });
    return true;
  }
  // frost on the moat cools the pieces it touches into black rock
  function onFrost(p) {
    const d = Math.hypot(p.x - C.x, p.z - C.z);
    if (d > OUT + 9) return;
    let n = 0;
    for (let i = 0; i < N; i++) {
      const a = segs[i].a, r = (IN + OUT) / 2, x = C.x + Math.cos(a) * r, z = C.z - Math.sin(a) * r;
      if (Math.hypot(p.x - x, p.z - z) < 7) n += cool(i) ? 1 : 0;
    }
    if (n) { ctx.sfx?.('freeze'); if (!flags.emberCooledOnce) { flags.emberCooledOnce = true; ctx.talk('emberCooled'); } }
  }
  // the moat can't be walked through where it's still molten
  let sizzle = 0;
  function block(pos, ox, oz) {
    const d = Math.hypot(pos.x - C.x, pos.z - C.z);
    if (d < IN - 0.3 || d > OUT + 0.3) return;
    if (cooled.has(segOf(pos.x, pos.z))) return;
    pos.x = ox; pos.z = oz;
    if ((sizzle -= 1) < 0) { sizzle = 20; P.burst(V(pos.x, pos.y + 0.2, pos.z), 10, 3, PAL.fire, 0.3, 0.5, { up: 2 }); }
  }

  // ---- the ruins
  const stone = K.toon(0x5a4a4e, 0.12), scorchM = K.toon(0x2e2428, 0.1), wood = K.toon(0x5a3b2c, 0.12), paper = K.toon(0xf2e6c8, 0.3);
  const at = (x, z) => groundAt(C.x + x, C.z + z);
  const WALLS = [[-4.6, -2.0, 2.6, 2.4, 0.9], [-2.4, -4.8, 3.0, 1.4, 0.35], [2.6, -4.6, 2.2, 2.0, -0.4], [4.8, 0.6, 2.4, 1.0, -1.45], [3.2, 4.2, 1.8, 1.7, 2.3]];
  for (const [x, z, w, h, rot] of WALLS) {
    const g = new THREE.Group(); g.position.set(C.x + x, at(x, z), C.z + z); g.rotation.y = rot; root.add(g);
    g.add(K.box(w, h, 0.45, stone, 0, h / 2 - 0.2, 0, 0.04));
    for (let k = 0; k < 3; k++) g.add(K.box(w / 3 * 0.9, 0.3 + Math.random() * 0.5, 0.46, scorchM, (k - 1) * w / 3, h - 0.1 + Math.random() * 0.2, 0, 0.03)); // jagged, burnt tops
    colliders.push({ x: C.x + x, z: C.z + z, rot, hw: w / 2, hd: 0.3, top: h + 0.3 });
  }
  // a workbench, still with her tools on it
  const bench = V(1.6, 0, -1.8);
  { const g = new THREE.Group(); g.position.set(C.x + bench.x, at(bench.x, bench.z), C.z + bench.z); g.rotation.y = 0.3; root.add(g);
    g.add(K.box(2.0, 0.12, 0.9, wood, 0, 0.9, 0, 0.04));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(K.box(0.1, 0.9, 0.1, wood, sx * 0.85, 0.45, sz * 0.35, 0.03));
    g.add(K.box(0.36, 0.06, 0.26, paper, -0.4, 0.99, 0, 0.02)); // notebook
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.25, 8), K.toon(0x7fb0a0, 0.3)); jar.position.set(0.5, 1.08, 0.1); g.add(jar);
    colliders.push({ x: C.x + bench.x, z: C.z + bench.z, rot: 0.3, hw: 1.0, hd: 0.45, top: 1.2 }); }
  // a fallen shelf, books everywhere
  const shelf = V(-3.2, 0, 1.6);
  { const g = new THREE.Group(); g.position.set(C.x + shelf.x, at(shelf.x, shelf.z), C.z + shelf.z); g.rotation.set(0, -0.6, 0); root.add(g);
    const s = K.box(2.2, 0.35, 0.7, wood, 0, 0.18, 0, 0.04); s.rotation.z = 0.12; g.add(s);
    const cols = [0xc0504d, 0x4a6a9a, 0x7fb069, 0xd9a066];
    for (let k = 0; k < 7; k++) { const b = K.box(0.28, 0.06, 0.2, K.toon(cols[k % 4], 0.2), -1.1 + Math.random() * 2.2, 0.04, 0.6 + Math.random() * 0.6, 0.02); b.rotation.y = Math.random() * 3; g.add(b); }
    colliders.push({ x: C.x + shelf.x, z: C.z + shelf.z, rot: -0.6, hw: 1.1, hd: 0.35, top: 0.5 }); }
  // and in the middle, burnt into the floor: a spiral
  const mid = V(0.4, 0, 1.2);
  { const pts = []; for (let k = 0; k <= 80; k++) { const t = k / 80, a = t * Math.PI * 5, r = 2.6 * (1 - t) + 0.15; const x = mid.x + Math.cos(a) * r, z = mid.z + Math.sin(a) * r; pts.push(V(C.x + x, at(x, z) + 0.05, C.z + z)); }
    root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.07, 4), K.basic(0x1a1014)));
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.05, 40).rotateX(-Math.PI / 2), K.basic(0x1a1014)); ring.position.set(C.x + mid.x, at(mid.x, mid.z) + 0.05, C.z + mid.z); root.add(ring); }
  // her notebooks
  const NOTES = [V(bench.x - 0.4, 0, bench.z + 0.1), V(shelf.x + 0.6, 0, shelf.z + 0.9), V(mid.x, 0, mid.z)];
  NOTES.forEach((p, i) => {
    if (i === 0) return; // the first one is on the bench already
    const b = K.box(0.4, 0.06, 0.3, paper, C.x + p.x, at(p.x, p.z) + 0.05, C.z + p.z, 0.02); b.rotation.y = i * 1.3; root.add(b);
  });
  for (let i = 0; i < 3; i++) { const p = NOTES[i]; const w = V(C.x + p.x, 0, C.z + p.z); w.y = groundAt(w.x, w.z); ctx.addTarget({ id: `tamsin${i + 1}`, at: () => w, r: 1.7, label: 'READ', when: () => !state.boss }); }
  // after: her goggles, where Kindle went out
  const gog = new THREE.Group(); gog.position.set(C.x + mid.x + 0.5, at(mid.x, mid.z) + 0.06, C.z + mid.z); root.add(gog);
  { const rim = K.toon(0x8a6a3a, 0.2), lens = new THREE.MeshBasicMaterial({ color: 0x3a5a6a });
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 14), rim); r.rotation.x = -Math.PI / 2; r.position.x = s * 0.13; gog.add(r); const l = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), lens); l.rotation.x = -Math.PI / 2; l.position.set(s * 0.13, 0.01, 0); gog.add(l); }
    gog.add(bone(V(-0.23, 0, 0), V(-0.4, 0, -0.25), 0.012, K.toon(0x5a3a2a, 0.2)), bone(V(0.23, 0, 0), V(0.42, 0, -0.2), 0.012, K.toon(0x5a3a2a, 0.2))); }
  gog.visible = !!flags.kindle;
  ctx.addTarget({ id: 'goggles', at: () => gog.position, r: 1.6, label: 'LOOK', when: () => !!flags.kindle });

  // ---- Kindle
  function makeKindle() {
    const g = new THREE.Group(), rig = new THREE.Group(); g.add(rig);
    const p1 = new THREE.Group(), p2 = new THREE.Group(), p3 = new THREE.Group(); rig.add(p1, p2, p3);
    // phase 1: a big round flame with a happy face
    const flameM = K.toon(0xff9a3a, 0.3); flameM.emissive = new THREE.Color(0x9a3a08);
    const body = K.mesh(ball, flameM, 0, 1.3, 0); body.scale.set(1.15, 1.05, 1.0); p1.add(body);
    const tongueM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.3, 0.3) });
    const tongues = [];
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const t = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.0, 8).translate(0, 0.5, 0), tongueM); t.position.set(Math.cos(a) * 0.55, 2.0, Math.sin(a) * 0.45 - 0.1); t.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); p1.add(t); tongues.push(t); }
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.5, 8).translate(0, 0.75, 0), tongueM); top.position.set(0, 2.1, -0.1); p1.add(top); tongues.push(top);
    const face = new THREE.Group(); face.position.set(0, 1.35, 0.92); p1.add(face);
    const eyeM = K.basic(0x2a1408), hi = K.basic(0xffffff), eyes = [];
    for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(0.32 * s, 0.12, 0); face.add(e); const b = new THREE.Mesh(ball, eyeM); b.scale.set(0.13, 0.18, 0.06); e.add(b); const h = new THREE.Mesh(ball, hi); h.scale.setScalar(0.05); h.position.set(0.04 * s, 0.07, 0.05); e.add(h); eyes.push(e); }
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), eyeM); mouth.scale.set(0.2, 0.16, 0.06); mouth.position.set(0, -0.14, 0); face.add(mouth);
    for (const s of [-1, 1]) { const bl = new THREE.Mesh(ball, K.basic(0xff5a5a)); bl.scale.set(0.12, 0.06, 0.03); bl.position.set(0.52 * s, -0.08, -0.05); face.add(bl); }
    const arms = [-1, 1].map(s => { const a = K.mesh(ball, flameM, 1.05 * s, 1.1, 0.2); a.scale.setScalar(0.24); p1.add(a); return a; });
    // phase 2: it cracks, and something shows through
    const crackM = K.basic(0x2a0e08);
    for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5 + Math.random() * 0.5, 0.05), crackM); const a = (Math.random() - 0.5) * 2.4, y = 0.9 + Math.random() * 0.9; c.position.set(Math.sin(a) * 1.08, y, Math.cos(a) * 1.0); c.lookAt(c.position.x * 2, y, c.position.z * 2); c.rotation.z = (Math.random() - 0.5) * 1.4; p2.add(c); }
    for (const s of [-1, 1]) p2.add(bone(V(0.3 * s, 2.0, 0.5), V(0.8 * s, 3.0, 1.0), 0.03), bone(V(0.8 * s, 3.0, 1.0), V(1.1 * s, 3.1, 1.6), 0.025));
    const dangle = [];
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, row = i >> 1; const l = new THREE.Group(); l.position.set(0.4 * s, 0.45, 0.35 - row * 0.35); l.add(bone(V(0, 0, 0), V(0.3 * s, -0.25, 0), 0.03), bone(V(0.3 * s, -0.25, 0), V(0.35 * s, -0.55, 0.05), 0.025)); p2.add(l); dangle.push(l); }
    // phase 3: the flame is gone. A firefly, as big as a cart, and on its shield a face.
    const shellM = new THREE.MeshPhongMaterial({ color: 0x2c2018, specular: 0xffd0a0, shininess: 70 });
    const pronM = new THREE.MeshPhongMaterial({ color: 0xd8582a, specular: 0xffe0c0, shininess: 80 });
    const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.8, 0.6) });
    const thorax = K.ink(new THREE.Mesh(ball, shellM)); thorax.scale.set(0.8, 0.6, 0.9); thorax.position.set(0, 1.5, 0); p3.add(thorax);
    const abd = [];
    for (let i = 0; i < 5; i++) { const lit = i >= 3, r = 0.75 - i * 0.07; const m = lit ? new THREE.Mesh(ball, glowM) : K.ink(new THREE.Mesh(ball, shellM)); m.scale.set(r, r * 0.7, 0.45); m.position.set(0, 1.45 - i * 0.12, -0.85 - i * 0.42); p3.add(m); abd.push(m); }
    const pron = K.ink(new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), pronM)); pron.scale.set(0.95, 0.75, 0.95); pron.rotation.x = Math.PI / 2 - 0.25; pron.position.set(0, 1.6, 0.6); p3.add(pron);
    // the face: a girl's, eyes closed, freckles, goggles pushed up
    const tf = new THREE.Group(); tf.position.set(0, 1.62, 1.42); tf.rotation.x = -0.2; p3.add(tf);
    const skin = new THREE.Mesh(ball, K.basic(0xf2d6c4)); skin.scale.set(0.42, 0.48, 0.08); tf.add(skin);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 5, 12, Math.PI), K.basic(0x3a2418)); e.rotation.z = Math.PI; e.position.set(0.15 * s, 0.04, 0.07); tf.add(e);
      for (let k = 0; k < 3; k++) { const f = new THREE.Mesh(ball, K.basic(0xb07050)); f.scale.setScalar(0.015); f.position.set(s * (0.14 + k * 0.05), -0.08 - (k % 2) * 0.03, 0.075); tf.add(f); }
      const gr = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 14), K.basic(0x8a6a3a)); gr.position.set(0.13 * s, 0.3, 0.06); tf.add(gr); }
    const tm = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 4, 10, Math.PI), K.basic(0x3a2418)); tm.rotation.z = Math.PI; tm.position.set(0, -0.2, 0.075); tf.add(tm);
    for (const s of [-1, 1]) { const ant = bone(V(0.25 * s, 1.95, 1.0), V(0.7 * s, 2.9, 1.7), 0.03); p3.add(ant); }
    const wingM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.85, 0.7), transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
    const wings = [];
    for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(0.35 * s, 2.0, -0.2); p3.add(w); const m = new THREE.Mesh(ball, wingM); m.scale.set(0.6, 0.03, 1.05); m.position.set(0.5 * s, 0, -0.75); w.add(m); w.userData.s = s; wings.push(w); }
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, row = i >> 1; p3.add(bone(V(0.45 * s, 1.2, 0.4 - row * 0.4), V(1.0 * s, 0.9, 0.5 - row * 0.45), 0.035), bone(V(1.0 * s, 0.9, 0.5 - row * 0.45), V(1.15 * s, 0.05, 0.6 - row * 0.5), 0.03)); }
    p2.visible = p3.visible = false;
    return { group: g, rig, p1, p2, p3, body, tongues, tongueM, flameM, eyes, mouth, arms, dangle, abd, glowM, wings, face };
  }

  // the boss as an enemy the spells can hit
  let kd = null, boss = null, fight = null;
  const hpEl = document.createElement('div');
  hpEl.style.cssText = 'position:fixed;left:50%;top:max(54px,calc(env(safe-area-inset-top) + 44px));transform:translateX(-50%);width:min(56vw,460px);z-index:5;pointer-events:none;font:700 12px/1 system-ui;letter-spacing:.3em;color:#ffd8a8;text-align:center;text-shadow:0 0 8px #ff7a2a;display:none';
  hpEl.innerHTML = '<div id="bossName">KINDLE</div><div style="margin-top:6px;height:8px;border-radius:5px;background:rgba(30,10,10,.6);overflow:hidden;box-shadow:0 0 0 1px rgba(255,190,120,.35)"><div id="bossFill" style="height:100%;width:100%;background:linear-gradient(90deg,#ff5a1a,#ffd24a)"></div></div>';
  document.body.appendChild(hpEl);
  const barkEl = document.createElement('div');
  barkEl.style.cssText = 'position:fixed;left:50%;top:28%;transform:translateX(-50%);z-index:5;pointer-events:none;font:600 italic 18px/1.3 system-ui;color:#ffe2b8;text-shadow:0 2px 10px #000,0 0 14px #ff6a1a;text-align:center;max-width:80vw;opacity:0;transition:opacity .4s';
  document.body.appendChild(barkEl);
  let barkT = 0;
  const bark = (t, dur = 2.8) => { barkEl.textContent = t; barkEl.style.opacity = '1'; barkT = dur; };
  const setBar = (k) => { document.getElementById('bossFill').style.width = `${Math.max(0, k) * 100}%`; };
  // little things that run for a while: step(dt) returns false when finished
  const runs = [];
  const after = (step, done) => runs.push({ step, done });
  // a warning ring on the ground where something is about to land
  const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.5, 0.15), transparent: true, opacity: 0.6, depthWrite: false });
  function telegraph(p, r, dur) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.9, r, 40).rotateX(-Math.PI / 2), ringM.clone()); m.position.set(p.x, groundAt(p.x, p.z) + 0.15, p.z); root.add(m);
    let t = 0; after((dt) => { t += dt; m.material.opacity = 0.25 + 0.45 * Math.abs(Math.sin(t * 9)); return t < dur; }, () => { root.remove(m); m.geometry.dispose(); });
  }
  // the memory: everything goes white-gold
  const memEl = document.createElement('div');
  memEl.style.cssText = 'position:fixed;inset:0;z-index:5;pointer-events:none;background:radial-gradient(circle at 50% 40%,rgba(255,250,235,.95),rgba(255,200,120,.85) 60%,rgba(255,140,60,.8));opacity:0;transition:opacity 1.2s';
  document.body.appendChild(memEl);
  const memory = (on) => { memEl.style.opacity = on ? '1' : '0'; };

  const BARKS = {
    1: ['Watch, Master! WATCH!', 'I practised every night!', 'Round and round and IN!', 'Am I doing it right?'],
    2: ["Master, it's so hot. Why is it so hot?", 'You said stand close. Where it\'s safe.', 'My goggles are melting, Master.', 'It hurts. Is it meant to hurt?'],
    3: ['I stood where you said.', "Don't look at me, Master. Don't look.", 'You were showing them. I know. I know.', 'Say my name. Please. Say it.'],
  };

  function spawnKindle() {
    for (const o of ctx.enemies) if (!o.dead) { o.dead = true; scene.remove(o.mesh); } // the hollow goes quiet
    kd = makeKindle();
    const start = V(C.x + mid.x, 0, C.z + mid.z - 1.5); start.y = groundAt(start.x, start.z);
    kd.group.position.copy(start); kd.group.scale.setScalar(KS); root.add(kd.group);
    const mat = new THREE.MeshBasicMaterial();
    boss = {
      boss: api, type: 'boss', T: { pal: PAL.fire, eye: [3, 1.5, 0.4], score: 800, dmg: 14, y: 0, radius: 2.2 },
      mesh: kd.group, body: kd.rig, mat, shell: new THREE.Object3D(), pos: kd.group.position, vel: V(0, 0, 0),
      hp: 1500, maxHp: 1500, radius: 2.2, speed: 0, flash: 0, frozen: 0, slow: 0, dead: false, spawnT: 1, hitCd: 0, burnT: 0,
      aggro: true, home: { x: start.x, z: start.z }, anim() {}, size: 1, baseEmi: new THREE.Color(), species: 'kindle', sp: {}, name: 'Kindle',
    };
    ctx.enemies.push(boss);
    fight = { phase: 1, t: 0, hopT: 0.6, lobT: 2.2, slamT: 5, mode: 'hop', modeT: 0, stagger: 0, barkT: 4, heatT: 0, pulse: 0, hopFrom: V(), hopTo: V(), hopK: 1, air: 0, ring: null };
    state.boss = true; hpEl.style.display = 'block'; setBar(1);
    document.getElementById('bossName').textContent = 'KINDLE';
  }

  // a ball of fire, lobbed in an arc; it leaves lava where it lands
  const fireGeo = new THREE.SphereGeometry(1, 10, 8), fireM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.3, 0.3) });
  function lob(from, to, T = 1.1) {
    const g = 18, mesh = new THREE.Mesh(fireGeo, fireM); mesh.scale.setScalar(0.42); mesh.position.copy(from);
    const vel = V((to.x - from.x) / T, ((to.y - from.y) + 0.5 * g * T * T) / T, (to.z - from.z) / T);
    ctx.addProjectile({
      mesh, pos: mesh.position, vel, life: T + 1, radius: 0.4, enemy: true, dmg: 12,
      steer(dt) { this.vel.y -= g * dt; },
      trail() { const c = PAL.fire[(Math.random() * 4) | 0]; P.spawn(this.pos.x, this.pos.y, this.pos.z, (Math.random() - .5), (Math.random() - .5) + 0.5, (Math.random() - .5), c[0], c[1], c[2], 0.4, 0.4); },
      onGround() {
        const p = this.pos; P.burst(p, 30, 7, PAL.fire, 0.45, 0.6, { up: 2 });
        ctx.terrain.deform(p.x, p.z, 1.4, 0.12, { heat: 0.95, scorch: 0.6, heatR: 1.9 });
        if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 1.8) ctx.hurtPlayer(12, p);
      },
    });
  }
  const tv = V(), tv2 = V();
  function tick(e, dt, time) {
    const f = fight, k = kd;
    f.t += dt; e.flash -= dt; e.frozen = Math.max(0, e.frozen - dt * 3); // ice barely holds on something this hot
    if (f.wait) { e.pos.y = groundAt(e.pos.x, e.pos.z); kd.tongues.forEach((t, i) => { t.scale.y = 1 + Math.sin(time * 9 + i * 1.7) * 0.25; }); return; }
    const frac = e.hp / e.maxHp;
    const want = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (want > f.phase) {
      f.phase = want; f.stagger = 1.6; f.mode = want === 3 ? 'circle' : 'hop'; f.modeT = 0;
      bark(BARKS[want][0], 3.2); f.barkT = 7;
      ctx.shockwave(e.pos, 9, new THREE.Color(3, 1.2, 0.3), 0.7); ctx.flashSphere(tv.copy(e.pos).setY(e.pos.y + 1.5), 3, new THREE.Color(3, 1.5, 0.5), 0.35); ctx.shake(1);
      if (want === 2) { // the ground splits: lava cracks run out from it
        k.p2.visible = true; k.tongueM.color.setRGB(2.4, 2.2, 0.8); k.flameM.color.setHex(0xe8b860);
        for (const ey of k.eyes) ey.children[0].material = new THREE.MeshPhongMaterial({ color: 0x0e1c16, specular: 0xa8ffd0, shininess: 140 });
        for (let a = 0; a < 5; a++) { const ang = a / 5 * Math.PI * 2 + 0.3; for (let s = 2; s < 12; s += 1.2) ctx.terrain.deform(e.pos.x + Math.cos(ang) * s, e.pos.z + Math.sin(ang) * s, 0.8, 0.25, { heat: 1, scorch: 1, heatR: 1.1 }); }
        ctx.setGloom?.(0.5);
      }
      if (want === 3) { ctx.rememberSpiral?.(); k.p1.visible = k.p2.visible = false; k.p3.visible = true; ctx.setGloom?.(0.9); P.burst(tv.copy(e.pos).setY(e.pos.y + 1.5), 120, 12, PAL.fire, 0.6, 1.2, { up: 2, grav: 6 }); }
    }
    // hurt while standing in its lava
    if ((f.heatT -= dt) <= 0 && ctx.terrain.heatAt(player.pos.x, player.pos.z) > 0.35 && !state.indoor) { f.heatT = 0.6; ctx.hurtPlayer(7); }
    if ((f.barkT -= dt) <= 0) { f.barkT = 7 + Math.random() * 4; const L = BARKS[f.phase]; bark(L[(Math.random() * L.length) | 0]); }
    const to = tv2.subVectors(player.pos, e.pos).setY(0), dist = to.length(); to.normalize();
    const face = Math.atan2(to.x, to.z); let dr = face - k.group.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    k.group.rotation.y += dr * Math.min(1, dt * 4);
    // stay near the island
    const leash = () => { const dx = e.pos.x - C.x, dz = e.pos.z - C.z, d = Math.hypot(dx, dz); if (d > 16) { e.pos.x = C.x + dx / d * 16; e.pos.z = C.z + dz / d * 16; } };
    let y = groundAt(e.pos.x, e.pos.z);
    if (f.stagger > 0) { f.stagger -= dt; k.rig.rotation.z = Math.sin(time * 30) * 0.08 * f.stagger; e.pos.y = y; return; }
    k.rig.rotation.z = 0;
    if (f.phase < 3) {
      // hops after Mote, keeping a little way off; lobs fire; in phase 2, a big jump and a slam
      if (f.mode === 'hop') {
        if (f.hopK >= 1 && (f.hopT -= dt) <= 0) {
          f.hopT = f.phase === 1 ? 0.5 : 0.35; f.hopK = 0; f.hopFrom.copy(e.pos);
          const step = dist > 7 ? 2.6 : dist < 4 ? -2.2 : 0; f.hopTo.copy(e.pos).addScaledVector(to, step).add(tv.set((Math.random() - .5) * 2, 0, (Math.random() - .5) * 2));
        }
        if (f.hopK < 1) { f.hopK = Math.min(1, f.hopK + dt * 2.4); e.pos.x = f.hopFrom.x + (f.hopTo.x - f.hopFrom.x) * f.hopK; e.pos.z = f.hopFrom.z + (f.hopTo.z - f.hopFrom.z) * f.hopK; leash(); y = groundAt(e.pos.x, e.pos.z) + Math.sin(f.hopK * Math.PI) * 1.1; }
        k.rig.scale.set(1 + (f.hopK >= 1 ? 0.08 : 0), 1 - (f.hopK >= 1 ? 0.08 : 0) + Math.sin(f.hopK * Math.PI) * 0.1, 1);
        if ((f.lobT -= dt) <= 0) {
          f.lobT = f.phase === 1 ? 2.4 : 1.8;
          const n = f.phase === 1 ? 3 : 5;
          for (let i = 0; i < n; i++) { const tgt = tv.set(player.pos.x + player.vel.x * 0.6 + (Math.random() - .5) * 4, 0, player.pos.z + player.vel.z * 0.6 + (Math.random() - .5) * 4); tgt.y = groundAt(tgt.x, tgt.z); lob(V(e.pos.x, e.pos.y + 2.4, e.pos.z), tgt.clone(), 1.0 + i * 0.12); }
          for (const a of k.arms) a.position.y = 1.6;
          ctx.sfx?.('fireball');
        }
        if (f.phase === 2 && (f.slamT -= dt) <= 0) { f.mode = 'slam'; f.modeT = 0; f.hopFrom.copy(e.pos); f.hopTo.copy(player.pos); telegraph(f.hopTo, 3.8, 1.1); }
      } else if (f.mode === 'slam') {
        f.modeT += dt; const u = Math.min(1, f.modeT / 1.1);
        e.pos.x = f.hopFrom.x + (f.hopTo.x - f.hopFrom.x) * u; e.pos.z = f.hopFrom.z + (f.hopTo.z - f.hopFrom.z) * u; leash();
        y = groundAt(e.pos.x, e.pos.z) + Math.sin(u * Math.PI) * 6;
        if (u >= 1) {
          f.mode = 'hop'; f.slamT = 5 + Math.random() * 2; ctx.shake(1.2);
          ctx.shockwave(e.pos, 4.2, new THREE.Color(3, 1, 0.2), 0.5); P.burst(tv.copy(e.pos).setY(y + 0.3), 80, 10, PAL.fire, 0.5, 0.8, { up: 3 });
          ctx.terrain.deform(e.pos.x, e.pos.z, 3, 0.4, { heat: 1, scorch: 1, heatR: 3.4 });
          if (Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z) < 3.8) ctx.hurtPlayer(20, e.pos);
        }
      }
      for (const a of k.arms) a.position.y += (1.1 - a.position.y) * Math.min(1, dt * 4);
      k.tongues.forEach((t, i) => { t.scale.y = 1 + Math.sin(time * 9 + i * 1.7) * 0.25; });
      for (const l of k.dangle) l.rotation.x = Math.sin(time * 5 + l.position.z * 3) * 0.5;
      k.mouth.scale.y = 0.16 + Math.abs(Math.sin(time * 4)) * 0.06;
    } else {
      // the firefly: circles, dashes through, then glows up to a pulse and goes dim
      const hover = 1.2 + Math.sin(time * 3) * 0.2;
      f.modeT += dt;
      if (f.mode === 'circle') {
        const ang = Math.atan2(e.pos.z - player.pos.z, e.pos.x - player.pos.x) + dt * 0.9;
        const tx = player.pos.x + Math.cos(ang) * 7, tz = player.pos.z + Math.sin(ang) * 7;
        e.pos.x += (tx - e.pos.x) * Math.min(1, dt * 2); e.pos.z += (tz - e.pos.z) * Math.min(1, dt * 2); leash();
        if (f.modeT > 2.6) { f.mode = 'dash'; f.modeT = 0; f.hopTo.copy(to).multiplyScalar(22); }
      } else if (f.mode === 'dash') {
        e.pos.x += f.hopTo.x * dt; e.pos.z += f.hopTo.z * dt; leash();
        if (dist < 1.9 && e.hitCd <= 0) { ctx.hurtPlayer(16, e.pos); e.hitCd = 0.8; }
        P.spawn(e.pos.x, e.pos.y + 1.4, e.pos.z, 0, 0.5, 0, 2.2, 2.8, 0.6, 0.3, 0.5, { drag: 1 });
        if (f.modeT > 0.55) { f.mode = 'charge'; f.modeT = 0; telegraph(e.pos.clone(), 6, 1.6); }
      } else if (f.mode === 'charge') {
        f.pulse = Math.min(1, f.modeT / 1.6);
        if (f.modeT > 1.6) {
          f.mode = 'dim'; f.modeT = 0; f.pulse = 0; ctx.shake(0.9);
          ctx.shockwave(e.pos, 6.5, new THREE.Color(2.4, 3, 0.8), 0.5, 0.3, 2); ctx.flashSphere(tv.copy(e.pos).setY(e.pos.y + 1.5), 4, new THREE.Color(2.4, 3, 0.8), 0.3);
          if (dist < 6) ctx.hurtPlayer(22, e.pos);
        }
      } else if (f.mode === 'dim') {
        if (f.modeT > 3) { f.mode = 'circle'; f.modeT = 0; }
      }
      y = groundAt(e.pos.x, e.pos.z) + (f.mode === 'dim' ? 0.1 : hover);
      const glow = f.mode === 'charge' ? 0.6 + f.pulse * 2.5 : f.mode === 'dim' ? 0.15 : 0.6 + Math.sin(time * 3) * 0.15;
      k.glowM.color.setRGB(2.2 * glow, 2.8 * glow, 0.6 * glow);
      for (const w of k.wings) w.rotation.z = w.userData.s * (f.mode === 'dim' ? 0.1 : Math.sin(time * 40) * 0.4);
    }
    e.pos.y = y;
    k.group.scale.setScalar(KS * (e.flash > 0 ? 1.06 : 1));
    if (dist < e.radius + 0.6 && e.hitCd <= 0 && f.mode !== 'dim') { ctx.hurtPlayer(e.T.dmg, e.pos); e.hitCd = 0.9; }
    setBar(e.hp / e.maxHp);
  }
  // how hard a hit lands: the firefly shrugs off spells while it's glowing up, and is soft when it's dim
  function scale(amt) {
    if (!fight) return amt;
    if (fight.stagger > 0) return amt * 0.3;
    if (fight.phase === 3) return amt * (fight.mode === 'charge' ? 0.3 : fight.mode === 'dim' ? 1.4 : 0.8);
    return amt;
  }
  function die(e) {
    const k = kd; fight = null; state.boss = false; hpEl.style.display = 'none'; barkEl.style.opacity = '0';
    ctx.setGloom?.(0);
    // it goes out slowly, down to a little ember
    let t = 0; const g = k.group;
    after((dt) => {
      t += dt; const u = Math.min(1, t / 2.4);
      g.scale.setScalar(KS * (1 - u * 0.9)); g.position.y = groundAt(g.position.x, g.position.z) + u * 0.2;
      k.glowM.color.setRGB(2.2 * (1 - u) + 0.3, 2.8 * (1 - u) + 0.3, 0.6);
      if (Math.random() < 0.6) P.spawn(g.position.x, g.position.y + 1, g.position.z, (Math.random() - .5), 1.2, (Math.random() - .5), 2.2, 2.6, 0.6, 0.18, 1.2, { drag: 0.5 });
      return u < 1;
    }, () => {
      // Whiskers sits down behind Mote, out of the way
      const cat = ctx.cat; if (cat) { const ax = player.pos.x - g.position.x, az = player.pos.z - g.position.z, al = Math.hypot(ax, az) || 1; cat.pin = { x: player.pos.x + ax / al * 1.4 + az / al * 0.8, z: player.pos.z + az / al * 1.4 - ax / al * 0.8 }; }
      ctx.talk('kindleEnd', () => {
        if (cat) cat.pin = null;
        root.remove(g); kd = null; boss = null;
        gog.visible = true; flags.kindle = true; flags.runes = [...new Set([...(flags.runes || []), 'light'])];
        quests.setStage('glimmer', 40); flags.tracked = 'glimmer';
        quests.notify('RUNE REMEMBERED', 'Light', '#ffe08a');
        ctx.heal?.(); ctx.saveGame();
      });
    });
  }
  // reading the last notebook (or coming back after losing) wakes it
  function update(dt) {
    for (let i = runs.length - 1; i >= 0; i--) if (!runs[i].step(dt)) { const r = runs.splice(i, 1)[0]; r.done?.(); }
    if (barkT > 0 && (barkT -= dt) <= 0) barkEl.style.opacity = '0';
    // the lava breathes
    hot.color.setRGB(1.5 + Math.sin(performance.now() * 0.002) * 0.25, 0.32, 0.05);
    if (Math.random() < 0.4) { const i = (Math.random() * N) | 0; if (!cooled.has(i)) { const a = segs[i].a + (Math.random() - .5) * 0.3, r = IN + Math.random() * (OUT - IN), x = C.x + Math.cos(a) * r, z = C.z - Math.sin(a) * r; P.spawn(x, groundAt(x, z) + 0.2, z, 0, 0.8 + Math.random(), 0, 3, 1, 0.2, 0.14, 1.5, { drag: 0.3 }); } }
    if (state.mode !== 'play' || state.indoor) return;
    const d = Math.hypot(player.pos.x - C.x, player.pos.z - C.z);
    if (boss && d > 40) { respawnAt(); return; } // walked away: it goes back to waiting
    if (!flags.emberLava && d < OUT + 6) { flags.emberLava = true; ctx.talk('emberLava', () => ctx.learnSpell?.('nova')); return; }
    const notes = flags.tamsin || {};
    if (!flags.kindle && !boss && notes[1] && notes[2] && notes[3] && d < IN) {
      spawnKindle(); fight.wait = true; hpEl.style.display = 'none';
      ctx.talk(flags.kindleMet ? 'kindleAgain' : 'kindleMeet', () => { flags.kindleMet = true; if (fight) { fight.wait = false; hpEl.style.display = 'block'; } });
    }
  }
  // where you wake up if Kindle wins: just outside the moat, on the road side
  function respawnAt() {
    if (!boss && !fight) return null;
    if (boss) { boss.dead = true; root.remove(kd.group); } kd = null; boss = null; fight = null; state.boss = false; hpEl.style.display = 'none'; ctx.setGloom?.(0);
    return { x: C.x - OUT - 4, z: C.z };
  }
  const subject = (id) => (id === 'kindle' && kd ? { p: kd.group.position, h: 0.3 + 1.6 * kd.group.scale.x, yaw: kd.group.rotation.y } : id === 'workshop' ? { p: C, h: 1.2, yaw: 0 } : null);
  const api = { update, tick, scale, die, onFrost, block, respawnAt, subject, memory, C, markers: { workshop: () => C } };
  return api;
}
