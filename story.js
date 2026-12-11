import * as THREE from 'three';
import { GEO, WS } from './world.js';
import { makeKit, makeMantis, animMantis, makeVillager, animVillager, makeCottage, collideBoxes, bakeStatic, makeStatue } from './characters.js';
import { createDialogue, renderPortrait } from './dialogue.js';
import { createSceneCam } from './scenecam.js';
import { corruptVillager, corruptCottage, seeded, makeTwinLink } from './corruption.js';
import { lostFound } from './quests.js';

// Brambleford: the cottages, the statue in the square, the villagers, Whiskers,
// and everything anybody says. Cute on the surface.

export function createVillage(ctx) {
  const { scene, renderer, gradientMap, groundAt, player, wizard, W, flags, state, camFocus, P, quests: Q } = ctx;
  const K = makeKit(gradientMap);
  const colliders = [], chimneys = [];
  const facing = (o) => new THREE.Vector3(Math.sin(o.rot), 0, Math.cos(o.rot));

  // ---- cottages
  const STYLE = {
    mote: { wall: 0xd9d0ff, roof: 0x4f55e0, shutter: 0xff6f86, door: 0x5a3fa0, vane: true },
    maple: { wall: 0xfff0d8, roof: 0xc0504d, shutter: 0x7fb069 },
    bakery: { wall: 0xffe2b8, roof: 0x9a5a3a, shutter: 0x4a90c0, roofH: 2.6 },
    empty: { wall: 0xbfb8c8, roof: 0x5a5468, lit: false, boarded: true },
  };
  // spot just outside a cottage's door
  const doorSpot = (h, out = 1.2) => { const f = facing(h); return new THREE.Vector3(h.x + f.x * (h.d / 2 + out) - Math.cos(h.rot) * h.w * 0.18, 0, h.z + f.z * (h.d / 2 + out) + Math.sin(h.rot) * h.w * 0.18); };
  const sq = GEO.square, sqY = groundAt(sq.x, sq.z);
  const statuePos = new THREE.Vector3(sq.x, sqY, sq.z);
  const STUMP = { x: -38, z: 22 };
  const BOARD = GEO.board, WELL = GEO.spots.well, SCHOOL = GEO.spots.school, POND = { ...GEO.pond, y: 0 };
  const prism = new THREE.CylinderGeometry(1, 1, 1, 3, 1, false, Math.PI / 2).rotateZ(Math.PI / 2);
  const houses = {};
  let townMeshes = [], smokeAt = [], moteStar = null;
  const loose = [], pond = { frozen: 0, k: 0 }; // things rebuilt with the town but not merged (the pond's water changes; its rod gets taken)

  // Everything static in the village, built for a corruption tier and merged into a few meshes.
  // Rebuilt whenever the tier changes.
  function buildTown(tier) {
    for (const m of townMeshes) { m.removeFromParent(); if (m.geometry && !m.userData.dynamic) m.geometry.dispose(); }
    colliders.length = 0; chimneys.length = 0;
    for (const m of loose) m.removeFromParent(); loose.length = 0;
    const statics = [];
    for (const h of GEO.houses) {
      const rnd = seeded(h.x * 977 + h.z * 131 + tier * 7919);
      const c = makeCottage(K, corruptCottage({ ...h, ...STYLE[h.id], y: groundAt(h.x, h.z), rnd }, tier, rnd));
      scene.add(c.group); colliders.push(c.collider); houses[h.id] = { ...h, ...c };
      if (STYLE[h.id].lit !== false) chimneys.push(c.chimneyTop);
      statics.push(c.group);
    }
    // the square: cobbles, lanterns and the statue
    const cobble = new THREE.Mesh(new THREE.CircleGeometry(sq.r, 40), K.toon(0xb9aa96, 0.1));
    cobble.rotation.x = -Math.PI / 2; cobble.position.set(sq.x, sqY + 0.04, sq.z); scene.add(cobble);
    const ringStone = new THREE.Mesh(new THREE.RingGeometry(sq.r - 0.35, sq.r, 40), K.toon(0x8a7c6c, 0.1));
    ringStone.rotation.x = -Math.PI / 2; ringStone.position.set(sq.x, sqY + 0.06, sq.z); scene.add(ringStone);
    statics.push(cobble, ringStone);
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.6) });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4, x = sq.x + Math.cos(a) * (sq.r + 0.8), z = sq.z + Math.sin(a) * (sq.r + 0.8), y = groundAt(x, z);
      const lean = tier >= 2 ? (i % 2 ? 0.35 : -0.25) * (tier - 1) : 0;
      const lampG = new THREE.Group(); lampG.position.set(x, y, z); lampG.rotation.z = lean; scene.add(lampG);
      lampG.add(K.box(0.14, 2.2 + tier * 0.4, 0.14, K.toon(0x3a2c44, 0.1), 0, 1.1 + tier * 0.2, 0, 0.04));
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.34), lampMat); lamp.position.y = 2.3 + tier * 0.4; lampG.add(lamp);
      lampG.add(K.box(0.5, 0.1, 0.5, K.toon(0x3a2c44, 0.1), 0, 2.56 + tier * 0.4, 0, 0.03));
      statics.push(lampG);
      colliders.push({ x, z, rot: 0, hw: 0.2, hd: 0.2 });
    }
    // The statue: a tall hooded wizard nobody can name, face worn smooth.
    const statue = makeStatue(K);
    statue.position.copy(statuePos); statue.rotation.y = 0.25; scene.add(statue);
    colliders.push({ x: sq.x, z: sq.z, rot: 0.25, hw: 1.5, hd: 1.5 });
    statics.push(statue);
    // the big old stump out west, where Bun's marble rolled
    {
      const y = groundAt(STUMP.x, STUMP.z), wood = K.toon(0x7a4f32, 0.12), ring = K.toon(0xd9b48a, 0.15);
      const st = K.mesh(new THREE.CylinderGeometry(1.1, 1.4, 1.2, 14), wood, STUMP.x, y + 0.4, STUMP.z); scene.add(st); statics.push(st);
      const top = new THREE.Mesh(new THREE.CircleGeometry(1.08, 14), ring); top.rotation.x = -Math.PI / 2; top.position.set(STUMP.x, y + 1.01, STUMP.z); scene.add(top); statics.push(top);
      for (let i = 0; i < 5; i++) { const a = i * 1.26, r = K.limb(new THREE.Vector3(STUMP.x + Math.cos(a) * 1.1, y + 0.3, STUMP.z + Math.sin(a) * 1.1), new THREE.Vector3(STUMP.x + Math.cos(a) * 1.9, y - 0.1, STUMP.z + Math.sin(a) * 1.9), 0.18, wood); scene.add(r); statics.push(r); }
      colliders.push({ x: STUMP.x, z: STUMP.z, rot: 0, hw: 1.2, hd: 1.2, top: 1.0 });
    }
    // the Lost & Found board, the well, Ida's chalkboard and Fen's millpond
    {
      const wood = K.toon(0x7a5236, 0.12), paper = K.toon(0xfff4dc, 0.3);
      const b = new THREE.Group(); b.position.set(BOARD.x, groundAt(BOARD.x, BOARD.z), BOARD.z); b.rotation.y = Math.atan2(sq.x - BOARD.x, sq.z - BOARD.z); scene.add(b);
      for (const s2 of [-1, 1]) b.add(K.box(0.14, 2.2, 0.14, wood, s2 * 0.9, 1.1, 0, 0.03));
      b.add(K.box(2.1, 1.3, 0.12, wood, 0, 1.5, 0, 0.04));
      b.add(K.box(2.4, 0.14, 0.3, K.toon(0x9a4a3a, 0.12), 0, 2.25, 0, 0.03));
      const notes = [[-0.62, 1.78, 0.05], [-0.1, 1.62, -0.08], [0.48, 1.8, 0.1], [-0.42, 1.22, -0.06], [0.3, 1.2, 0.07], [0.72, 1.45, -0.1]];
      for (const [nx, ny, r2] of notes) { const n = K.box(0.42, 0.42 + Math.abs(r2) * 0.6, 0.02, tier >= 2 ? K.toon(0xd8e8c8, 0.3) : paper, nx, ny, 0.08, 0); n.rotation.z = r2; b.add(n); }
      statics.push(b); colliders.push({ x: BOARD.x, z: BOARD.z, rot: b.rotation.y, hw: 1.1, hd: 0.3 });
    }
    {
      const stone = K.toon(0x8d86a0, 0.12), y = groundAt(WELL.x, WELL.z);
      const w = new THREE.Group(); w.position.set(WELL.x, y, WELL.z); scene.add(w);
      w.add(K.mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.9, 16, 1, true), stone, 0, 0.45, 0));
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.9, 16), K.basic(0x0a0812)); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.7; w.add(hole);
      for (const s2 of [-1, 1]) w.add(K.box(0.12, 1.6, 0.12, K.toon(0x5a3b2c, 0.1), s2 * 0.85, 1.2, 0, 0.03));
      const roofW = K.inkBox(new THREE.Mesh(prism, K.toon(0x6a5a8a, 0.15)), 0.06); roofW.scale.set(2.2, 0.5, 0.8); roofW.position.y = 2.2; w.add(roofW);
      statics.push(w); colliders.push({ x: WELL.x, z: WELL.z, rot: 0, hw: 1, hd: 1, top: 2.8 }); // it has a little roof
    }
    {
      const y = groundAt(SCHOOL.x, SCHOOL.z), cb = new THREE.Group(); cb.position.set(SCHOOL.x, y, SCHOOL.z); cb.rotation.y = 0.6; scene.add(cb);
      for (const s2 of [-1, 1]) cb.add(K.box(0.1, 1.9, 0.1, K.toon(0x7a5236, 0.1), s2 * 0.8, 0.95, 0, 0.03));
      cb.add(K.box(1.7, 1.1, 0.08, K.toon(0x2e4a3a, 0.1), 0, 1.35, 0, 0.04));
      for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 4, 10, 4 + i), K.basic(0xf0f0e8)); r.position.set(-0.55 + i * 0.28, 1.4 + (i % 2) * 0.18, 0.05); cb.add(r); }
      statics.push(cb); colliders.push({ x: SCHOOL.x, z: SCHOOL.z, rot: 0.6, hw: 0.9, hd: 0.2 });
    }
    {
      POND.y = groundAt(POND.x + POND.r, POND.z) - 0.18; // just under the rim of its bowl, so the shore is a real shoreline
      const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 28), K.toon(tier >= 3 ? 0x3a5a3a : 0x4a7ac8, 0.3).clone()); water.rotation.x = -Math.PI / 2; water.position.set(POND.x, POND.y, POND.z); scene.add(water);
      pond.water = water; pond.base = water.material.color.clone();
      const bank = new THREE.Mesh(new THREE.RingGeometry(POND.r - 0.25, POND.r + 0.45, 28), K.toon(0x8a7c6c, 0.1)); bank.rotation.x = -Math.PI / 2; bank.position.set(POND.x, groundAt(POND.x + POND.r, POND.z) + 0.03, POND.z); scene.add(bank);
      // somebody's rod, out in the middle of the water, for years
      const rod = K.limb(new THREE.Vector3(POND.x + 0.4, POND.y - 0.5, POND.z - 0.3), new THREE.Vector3(POND.x - 0.5, POND.y + 1.7, POND.z + 0.5), 0.025, K.toon(0x8a5a32)); scene.add(rod);
      pond.rod = rod; rod.visible = Q.stage('rod') < 20;
      statics.push(bank); loose.push(water, rod);
      pond.col = { x: POND.x, z: POND.z, rot: 0, hw: POND.r * 0.8, hd: POND.r * 0.8, top: 0.3 }; colliders.push(pond.col);
    }
    moteStar = houses.mote.group.userData.star;
    for (const c of chimneys) c.updateMatrixWorld(true);
    smokeAt = chimneys.map(c => c.getWorldPosition(new THREE.Vector3()));
    townMeshes = bakeStatic(scene, statics);
  }
  let tier = flags.corruption || 0;
  buildTown(tier);

  const marble = { pos: new THREE.Vector3(STUMP.x + 2.6, 0, STUMP.z + 1.4) };
  marble.pos.y = groundAt(marble.pos.x, marble.pos.z);
  marble.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 1.6, 3.2) }));
  marble.mesh.position.copy(marble.pos); marble.mesh.position.y += 0.18; scene.add(marble.mesh);

  // ---- lost things out in the world (each shows while its quest wants it)
  const spot = (x, z) => new THREE.Vector3(x, groundAt(x, z), z);
  const LOSTSPOTS = { sunpetal: spot(193 * WS, -6 * WS), page7: spot(46 * WS, -40 * WS), verse0: spot(266 * WS, 30 * WS), verse1: spot(404 * WS, 27 * WS), verse2: spot(GEO.ember.x + 14, GEO.ember.z + 12) };
  const paperMat = K.toon(0xfff4dc, 0.3).clone(); paperMat.side = THREE.DoubleSide;
  function makeFlower() {
    const g = new THREE.Group();
    g.add(K.limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 0.45, 0), 0.025, K.toon(0x5a8a3a, 0.1)));
    const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.35) });
    for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), gold); const a = i * Math.PI / 3; p.position.set(0.05 + Math.cos(a) * 0.1, 0.48, Math.sin(a) * 0.1); p.scale.set(1, 0.35, 0.6); p.rotation.y = -a; g.add(p); }
    g.add(K.mesh(new THREE.SphereGeometry(0.06, 8, 6), K.toon(0xc06a20, 0.2), 0.05, 0.5, 0));
    return g;
  }
  function makePaper(bush) {
    const g = new THREE.Group();
    if (bush) { const b = K.mesh(new THREE.SphereGeometry(0.7, 10, 8), K.toon(0x5a8a4a, 0.12), 0, 0.45, 0); b.scale.set(1.2, 0.8, 1.1); g.add(b); }
    else g.add(K.mesh(new THREE.DodecahedronGeometry(0.22, 0), K.toon(0x8a8296, 0.1), 0, 0.12, 0)); // a stone holding it down
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(bush ? 0.5 : 0.34, bush ? 0.62 : 0.26), paperMat);
    sheet.position.set(bush ? 0.3 : 0.18, bush ? 0.85 : 0.22, bush ? 0.5 : 0.05); g.add(sheet); g.userData.sheet = sheet;
    return g;
  }
  const verses = () => flags.verses || (flags.verses = []);
  const pickups = [
    { id: 'sunpetal', mesh: makeFlower(), col: [2.2, 1.5, 0.4], show: () => Q.stage('pinch') === 10 && !Q.has('sunpetal'), get: () => { Q.give('sunpetal'); Q.setStage('pinch', 20); } },
    { id: 'page7', mesh: makePaper(true), col: [2, 2, 1.6], show: () => Q.stage('register') === 10 && !Q.has('page7'), get: () => { Q.give('page7'); Q.setStage('register', 20); } },
    ...[0, 1, 2].map(i => ({ id: `verse${i}`, mesh: makePaper(false), col: [1.6, 1.6, 2.2], show: () => Q.stage('verses') === 10 && !verses().includes(i),
      get: () => { verses().push(i); Q.give('verse'); if (verses().length >= 3) Q.setStage('verses', 20); else Q.notify('FOUND', `A scrap of song (${verses().length}/3)`); } })),
  ];
  for (const pk of pickups) { pk.pos = LOSTSPOTS[pk.id]; pk.mesh.position.copy(pk.pos); pk.mesh.rotation.y = pk.pos.x * 1.7; scene.add(pk.mesh); }

  // ---- the millpond freezes under a frost spell, for long enough to walk out to the rod
  const ICE = new THREE.Color(0xdff4ff);
  function onFrost(p) {
    if (state.indoor || Math.hypot(p.x - POND.x, p.z - POND.z) > POND.r + 6) return;
    if (pond.frozen <= 0) for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, r = Math.random() * POND.r; P.spawn(POND.x + Math.cos(a) * r, POND.y + 0.1, POND.z + Math.sin(a) * r, 0, 0.6 + Math.random(), 0, 1.4, 1.9, 2.4, 0.18, 1.2, { drag: 1 }); }
    pond.frozen = 30;
  }
  const iceAt = (x, z) => (pond.k > 0.5 && Math.hypot(x - POND.x, z - POND.z) < POND.r ? POND.y + 0.04 : -Infinity);

  // ---- Lantern Night: a lantern for everybody, and where they all go
  const lanternGeo = new THREE.CylinderGeometry(0.17, 0.13, 0.32, 8), capGeo = new THREE.CylinderGeometry(0.09, 0.19, 0.07, 8);
  const lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.3, 0.45) }), capMat = K.toon(0x5a3a2a, 0.1);
  const PALM = (() => { const r = 0.25, lx = -0.97, ly = 1.3 + 3.55 + 0.55, lz = 1.25; // just above the statue's open hand
    return new THREE.Vector3(statuePos.x + lx * Math.cos(r) + lz * Math.sin(r), statuePos.y + ly, statuePos.z - lx * Math.sin(r) + lz * Math.cos(r)); })();
  const fest = { on: false, released: false, lanterns: [] };
  function makeLantern(owner, i) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(lanternGeo, lanternMat)); const c = new THREE.Mesh(capGeo, capMat); c.position.y = 0.2; g.add(c); scene.add(g);
    const a = i * 2.4, r = 0.18 + (i % 3) * 0.16;
    if (owner === 'mote' && flags.myLantern) markLantern(g, flags.myLantern);
    return { owner, g, t: 0, from: new THREE.Vector3(), off: new THREE.Vector3(Math.cos(a) * r, (i % 4) * 0.2, Math.sin(a) * r), delay: i * 0.22 };
  }
  // the one Mote made at the lantern table: its pattern, dark on the paper, on all sides
  const SYMBOL = { star: 'M32 6 L39 26 L60 26 L43 38 L50 58 L32 46 L14 58 L21 38 L4 26 L25 26 Z', moon: 'M40 8 A26 26 0 1 0 40 56 A20 20 0 1 1 40 8 Z', spiral: null };
  let symTex = null;
  function markLantern(g, pat) {
    if (!symTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
      x.fillStyle = '#4a2410'; x.strokeStyle = '#4a2410'; x.lineWidth = 6; x.lineCap = 'round';
      if (SYMBOL[pat]) x.fill(new Path2D(SYMBOL[pat]));
      else { x.beginPath(); for (let t = 0; t < 14; t += 0.1) { const r = 3 + t * 2; x.lineTo(32 + Math.cos(t) * r, 32 + Math.sin(t) * r); } x.stroke(); }
      symTex = new THREE.CanvasTexture(cv);
    }
    const m = new THREE.MeshBasicMaterial({ map: symTex, transparent: true, depthWrite: false });
    for (let k = 0; k < 4; k++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), m); const a = k * Math.PI / 2; q.position.set(Math.sin(a) * 0.158, 0, Math.cos(a) * 0.158); q.rotation.y = a; g.add(q); }
  }
  function hangLanterns() { // after Lantern Night they stay in his hand
    if (fest.lanterns.length) return;
    fest.lanterns = ['maple', 'hettie', 'pudding', 'bun', 'clover', 'pea', 'ida', 'fen', 'wick', 'mote'].map((o, i) => { const l = makeLantern(o === 'mote' ? 'mote' : null, i); l.t = 99; return l; });
    fest.released = true;
  }
  if (flags.lanternNight) hangLanterns();
  const STAND = { pudding: [0.9, 2.6, 0], maple: [-3.2, 4.4], hettie: [-1.7, 5.5], bun: [-1.0, 2.9, 0.15], clover: [2.4, 5.1], pea: [3.0, 4.5], ida: [-4.2, 3.0], fen: [4.7, 1.4], wick: [7.2, 7.6] };
  function festival(on) {
    fest.on = on;
    if (!on) { for (const id in npcs) npcs[id].stand = null; return; }
    for (const l of fest.lanterns) l.g.removeFromParent();
    fest.released = false;
    fest.lanterns = ['maple', 'hettie', 'pudding', 'bun', 'clover', 'pea', 'ida', 'fen', 'mote'].map((o, i) => makeLantern(o, i));
    for (const id in STAND) {
      const [x, z, yaw] = STAND[id], n = npcs[id]; n.stand = { x: sq.x + x, z: sq.z + z, yaw: yaw ?? Math.atan2(-x, -z) };
      n.pos.set(n.stand.x, groundAt(n.stand.x, n.stand.z), n.stand.z); n.yaw = n.stand.yaw; n.v.group.rotation.y = n.yaw;
    }
    player.pos.set(sq.x - 0.2, 0, sq.z + 6.4); player.pos.y = groundAt(player.pos.x, player.pos.z); player.facing = Math.PI; player.vel.set(0, 0, 0);
    cat.pos.set(sq.x - 1.2, 0, sq.z + 6.9); cat.vel.set(0, 0, 0);
  }
  function releaseLanterns() { fest.released = true; for (const l of fest.lanterns) { l.from.copy(l.g.position); l.t = -l.delay; } }
  const lanternMid = new THREE.Vector3();
  function updateLanterns(dt, time) {
    lanternMid.set(0, 0, 0);
    fest.lanterns.forEach((l, i) => {
      if (!fest.released) { // held up in front of whoever holds it
        const n = npcs[l.owner], p = n ? n.pos : player.pos, yaw = n ? n.v.group.rotation.y : player.facing, h = n ? (HEAD[l.owner] || 1.5) * 0.62 : 1.25;
        l.g.position.set(p.x + Math.sin(yaw) * 0.45, p.y + h + Math.sin(time * 2 + i) * 0.03, p.z + Math.cos(yaw) * 0.45);
      } else {
        l.t += dt; const k = Math.max(0, Math.min(1, l.t / 7)), up = Math.min(1, k * 1.5), e = k * k * (3 - 2 * k), eu = up * up * (3 - 2 * up);
        const tx = PALM.x + l.off.x, ty = PALM.y + l.off.y, tz = PALM.z + l.off.z, sway = (1 - e) * 0.5;
        l.g.position.set(l.from.x + (tx - l.from.x) * e + Math.sin(time * 1.3 + i) * sway, l.from.y + (ty - l.from.y) * eu + Math.sin(time * 2 + i) * 0.06, l.from.z + (tz - l.from.z) * e + Math.cos(time * 1.1 + i) * sway);
        l.g.rotation.z = Math.sin(time * 1.7 + i) * 0.12 * (1 - e * 0.6);
      }
      lanternMid.add(l.g.position);
    });
    if (fest.lanterns.length) lanternMid.multiplyScalar(1 / fest.lanterns.length); else lanternMid.copy(PALM);
    if (fest.released && fest.lanterns.length && Math.random() < dt * 3) P.spawn(PALM.x + (Math.random() - .5) * 0.8, PALM.y + 0.3, PALM.z + (Math.random() - .5) * 0.8, 0, 0.5, 0, 1.6, 0.9, 0.3, 0.1, 1.6, { drag: 0.5 });
  }

  // ---- Whiskers
  const cat = makeMantis(K);
  cat.pos = new THREE.Vector3(player.pos.x - 1.5, 0, player.pos.z + 1); cat.vel = new THREE.Vector3(); cat.mood = 'idle'; cat.stareT = 40 + Math.random() * 40;
  // Mote's own house is Whiskers' house too: it comes in with him and waits by its cushion
  function catHome() { const R = ctx.interiors.rooms.mote; R.scene.add(cat.group); cat.indoor = true; cat.pos.copy(R.catSpot); cat.vel.set(0, 0, 0); cat.group.position.copy(cat.pos); }
  function catOut(o) { if (!cat.indoor) return; scene.add(cat.group); cat.indoor = false; cat.pos.set(o.x - Math.sin(o.yaw) * 0.6 + Math.cos(o.yaw) * 1.2, 0, o.z - Math.cos(o.yaw) * 0.6 - Math.sin(o.yaw) * 1.2); cat.pos.y = groundAt(cat.pos.x, cat.pos.z); cat.group.position.copy(cat.pos); cat.spot = null; }
  // the Mayor's letter, on the mat inside the front door
  const LETTER = (() => { const R = ctx.interiors.rooms.mote; return new THREE.Vector3(0.5, 0, R.D / 2 - 1.1); })();
  const letter = K.box(0.36, 0.02, 0.26, K.toon(0xfff1d8, 0.3), LETTER.x, 0.02, LETTER.z, 0); letter.rotation.y = 0.4;
  letter.add(K.box(0.08, 0.025, 0.08, K.toon(0xd94a5a, 0.2), 0, 0.005, 0, 0)); // a wax seal
  ctx.interiors.rooms.mote.scene.add(letter); letter.visible = !flags.intro;
  scene.add(cat.group);

  // ---- villagers
  const NPC_LOOK = {
    maple: { outfit: 0x8a6bc0, hair: 0xe4e0ee, trim: 0xd36f7a, eyes: 'arc', style: 'bun', prop: 'cane', scale: 1.05 },
    bun: { outfit: 0xffd84a, hair: 0xa0603a, style: 'ears', scale: 0.82 },
    hettie: { outfit: 0x6aa86a, hair: 0x7a3a2a, trim: 0xe05a5a, style: 'kerchief', prop: 'pin', scale: 1.2 },
    pudding: { outfit: 0x5a4a9a, hair: 0xe8e0d0, trim: 0xd94a5a, style: 'tophat', scale: 1.25, body: [[0.001, 0], [0.56, 0.02], [0.66, 0.2], [0.64, 0.45], [0.5, 0.72], [0.3, 0.88], [0.001, 0.9]] },
    clover: { outfit: 0x7fc08a, hair: 0x6a3a2a, trim: 0xffffff, style: 'pigtails', scale: 0.78 },
    pea: { outfit: 0xf2a6c0, hair: 0x6a3a2a, trim: 0xffffff, style: 'pigtails', scale: 0.78 },
    ida: { outfit: 0x4a6a9a, hair: 0xb8b4c0, style: 'glasses', scale: 1.12 },
    fen: { outfit: 0x4a7a7a, hair: 0x3a2a2a, style: 'souwester', prop: 'rod', scale: 1.0 },
    wick: { outfit: 0x2e2a3a, hair: 0x2e2a3a, skin: 0xe8d0c0, style: 'brim', prop: 'lamppole', scale: 1.45, body: [[0.001, 0], [0.4, 0.02], [0.42, 0.12], [0.36, 0.5], [0.3, 0.8], [0.24, 0.88], [0.001, 0.9]] },
  };
  const buildNpc = (id) => { const v = makeVillager(K, NPC_LOOK[id]); corruptVillager(K, v, id, tier); return v; };
  const npcs = {
    maple: { home: { x: -10.8, z: 6.8 }, r: 2.8 },
    bun: { home: { x: sq.x, z: sq.z }, r: 2.4, orbit: 0 },
    hettie: { home: { x: -8.6, z: 14.2 }, r: 2.8 },
    pudding: { home: { x: -1.6, z: 13.2 } },
    clover: { home: { x: -7.4, z: 15.4 } }, pea: { home: { x: -6.5, z: 15.9 } },
    ida: { home: { x: -18.2, z: 9.8 } },
    fen: { home: { x: POND.x + 2.4, z: POND.z + 2.6 } },
    wick: { home: { x: sq.x + sq.r + 1.6, z: sq.z }, lamp: 0, wait: 4 },
  };
  for (const id in npcs) {
    const n = npcs[id]; n.id = id; n.v = buildNpc(id); n.pos = new THREE.Vector3(n.home.x, 0, n.home.z); n.yaw = 0;
    n.v.group.position.copy(n.pos); scene.add(n.v.group);
  }
  let twinLink = null; // at the end the twins are one long thing
  function linkTwins() { if (twinLink) scene.remove(twinLink.group); twinLink = tier >= 3 ? makeTwinLink(K) : null; if (twinLink) scene.add(twinLink.group); }
  linkTwins();
  // The world's corruption tier changed: rebuild the town and the villagers at the new tier.
  function setTier(t) {
    if (t === tier) return; tier = t;
    buildTown(tier);
    for (const id in npcs) {
      const n = npcs[id], old = n.v.group; scene.remove(old);
      n.v = buildNpc(id); n.v.group.position.copy(old.position); n.v.group.rotation.copy(old.rotation); scene.add(n.v.group);
    }
    linkTwins();
    tuneVoices();
    if (portraits.mote) makePortraits(); // their portraits change too
  }

  // ---- portraits (rendered once from the models)
  const P0 = (obj, o) => renderPortrait(THREE, renderer, obj, o);
  const portraits = {};
  function makePortraits() {
    portraits.mote = P0(wizard, { y: 2.0, dist: 4.4 });
    portraits.whiskers = P0(cat.group, { y: 1.25, dist: 2.3, look: 1.15 });
    portraits.maple = P0(npcs.maple.v.group, { y: 1.35, dist: 3.4 });
    portraits.bun = P0(npcs.bun.v.group, { y: 1.15, dist: 3.0 });
    portraits.hettie = P0(npcs.hettie.v.group, { y: 1.5, dist: 3.6 });
    Object.assign(cast.mote, { portrait: portraits.mote }); Object.assign(cast.whiskers, { portrait: portraits.whiskers });
    for (const id of ['pudding', 'clover', 'pea', 'ida', 'fen', 'wick']) { portraits[id] = P0(npcs[id].v.group, { y: HEAD[id] - 0.15, dist: 1.6 + HEAD[id] * 0.9 }); cast[id].portrait = portraits[id]; }
    ext.portraits?.(P0, cast);
    Object.assign(cast.maple, { portrait: portraits.maple }); Object.assign(cast.bun, { portrait: portraits.bun }); Object.assign(cast.hettie, { portrait: portraits.hettie });
  }
  const cast = {
    mote: { name: 'Mote', color: '#aab4ff' },
    whiskers: { name: 'Whiskers', color: '#b6f07a' },
    maple: { name: 'Old Maple', color: '#ffb3d0' },
    bun: { name: 'Bun', color: '#ffe066' },
    hettie: { name: 'Hettie', color: '#ffb877' },
    pudding: { name: 'Mayor Pudding', color: '#c9a8ff' },
    clover: { name: 'Clover', color: '#9ee6a8' }, pea: { name: 'Pea', color: '#ffb3d0' },
    ida: { name: 'Ida', color: '#9ec4ff' }, fen: { name: 'fen', color: '#8fd6cc' }, wick: { name: 'Wick', color: '#c8b88a' },
    kindle: { name: 'Kindle', color: '#ffb35a' },
    trio: { name: 'Clover & Pea &', color: '#c8d0b0' },
    n: { name: '' },
  };
  // voices: Mote a soft pip, Maple a low hum, Bun a squeak, Hettie a warm bup, the narrator a whisper
  const VOICE = {
    mote: { f: 620, wave: 'triangle', vol: 0.07 },
    whiskers: { f: 760, wave: 'sine', vol: 0.06, slide: 0.62, dur: 0.12 },
    maple: { f: 210, wave: 'sine', vol: 0.11, dur: 0.09 },
    bun: { f: 980, wave: 'square', vol: 0.04, dur: 0.04 },
    hettie: { f: 330, wave: 'triangle', vol: 0.09, slide: 0.8 },
    pudding: { f: 150, wave: 'sawtooth', vol: 0.045, dur: 0.09, slide: 0.9 },
    clover: { f: 700, wave: 'square', vol: 0.032 }, pea: { f: 780, wave: 'square', vol: 0.032 },
    ida: { f: 1300, wave: 'square', vol: 0.02, dur: 0.025 },
    fen: { f: 420, wave: 'sine', vol: 0.08, dur: 0.05, slide: 1.4 },
    trio: { f: 700, wave: 'square', vol: 0.04, chord: [1, 1.12, 0.71] },
    kindle: { f: 880, wave: 'triangle', vol: 0.06, dur: 0.05, slide: 1.3 },
    n: { f: 440, wave: 'sine', vol: 0.035 },
  };
  const CPS = { maple: 26, bun: 62, hettie: 42, mote: 40, pudding: 30, clover: 40, pea: 40, ida: 40, fen: 34, wick: 13 };
  const FAKE = ['maple', 'bun', 'hettie', 'pudding', 'clover', 'pea'];
  function tuneVoices() { // the fake villagers' voices go wrong as the world does
    for (const id in VOICE) cast[id].voice = { ...VOICE[id], creep: FAKE.includes(id) ? tier * 0.3 : 0 }; // Wick has no voice at all
    for (const id in CPS) cast[id].cps = CPS[id];
  }
  tuneVoices();
  const dlg = createDialogue(cast, ctx.audio);

  // ---- the scene camera: who and where things are, for the shots
  const HEAD = { hand: 0, lanterns: 0, mote: 1.9, whiskers: 1.1, maple: 1.45, bun: 1.05, hettie: 1.6, pudding: 1.75, clover: 1.0, pea: 1.0, ida: 1.5, fen: 1.35, wick: 1.95, statue: 4.2, board: 1.6, well: 0.9, pond: 0.4, school: 1.3 };
  const PLACES = () => ({ statue: statuePos, stump: new THREE.Vector3(STUMP.x, groundAt(STUMP.x, STUMP.z), STUMP.z), square: statuePos, marble: marble.pos,
    home: doorSpot(houses.mote, 0), empty: doorSpot(houses.empty, 0),
    board: new THREE.Vector3(BOARD.x, groundAt(BOARD.x, BOARD.z), BOARD.z), well: new THREE.Vector3(WELL.x, groundAt(WELL.x, WELL.z), WELL.z),
    pond: new THREE.Vector3(POND.x, POND.y, POND.z), school: new THREE.Vector3(SCHOOL.x, groundAt(SCHOOL.x, SCHOOL.z), SCHOOL.z), hand: PALM, lanterns: lanternMid });
  const motePt = new THREE.Vector3();
  const ext = {}; // other parts of the world (Ember Hollow) hang their camera subjects here
  const subjectOf = (id) => {
    const ex = ext.subject?.(id); if (ex) return ex;
    if (id === 'mote') return { p: motePt.set(player.pos.x, state.indoor ? 0 : groundAt(player.pos.x, player.pos.z), player.pos.z), h: HEAD.mote, yaw: player.facing };
    if (id === 'whiskers' || id === 'cat') return { p: cat.pos, h: HEAD.whiskers, yaw: cat.group.rotation.y };
    if (npcs[id]) return { p: npcs[id].pos, h: HEAD[id] || 1.5, yaw: npcs[id].v.group.rotation.y };
    const pl = !state.indoor && PLACES()[id]; if (pl) return id === 'board' ? { p: pl, h: HEAD.board, yaw: Math.atan2(statuePos.x - BOARD.x, statuePos.z - BOARD.z), flat: true } : { p: pl, h: HEAD[id] ?? 1, yaw: 0 };
    const tg = targets.find(t => t.id === id); if (tg) return { p: tg.at(), h: 1.2, yaw: 0 };
    return null;
  };
  const sceneCam = createSceneCam(subjectOf, (x, z) => (state.indoor ? 0 : groundAt(x, z)), (pt) => {
    if (state.indoor) return ctx.interiors.blocked(ctx.interiors.rooms[state.indoor], pt); // inside a cottage, the statue, a lamp post, or somebody
    for (const id in npcs) { const q = npcs[id].pos; if ((pt.x - q.x) ** 2 + (pt.z - q.z) ** 2 < 0.8 && pt.y < q.y + (HEAD[id] || 1.5) + 0.5) return true; }
    if ((pt.x - cat.pos.x) ** 2 + (pt.z - cat.pos.z) ** 2 < 0.7 && pt.y < cat.pos.y + 1.6) return true;
    if (pt.y > groundAt(pt.x, pt.z) + 8.5) return false; // above the rooftops
    for (const c of colliders) {
      const dx = pt.x - c.x, dz = pt.z - c.z, cs = Math.cos(c.rot), sn = Math.sin(c.rot);
      if (c.top != null && pt.y > groundAt(c.x, c.z) + c.top + 0.15) continue; // over a low thing (a bench, a pond, a broken wall)
      const m = c.top != null ? 0.25 : 0.8;
      if (Math.abs(dx * cs - dz * sn) < c.hw + m && Math.abs(dx * sn + dz * cs) < c.hd + m) return true; // roofs hang over the walls
    }
    return false;
  }, () => (state.indoor ? [] : Object.keys(npcs).concat(ext.npcs ? Object.keys(ext.npcs) : [])));

  // ---- scripts. `talks` counts visits so lines move on; flags change what people know.
  const L = (who, text, extra) => ({ who, text, ...extra });
  // The first time you talk to someone at a new corruption tier, they greet you the way they do now.
  // The fake ones don't notice anything has changed. The real ones are trying very hard to hide it.
  const GREET = {
    maple: { 1: [L('maple', 'Oh, good morning, dear. Lovely morning. Lovely, lovely, lovely morning.'), L('maple', 'The lamps are so bright tonight.'), L('maple', 'Morning, I mean.')],
      2: [L('maple', "Oh, good morning, dear. I've been looking at the lamps. Haven't you? You should."), L('maple', "They're so {tk}... so warm. I could sit on one.", { slow: true })],
      3: [L('maple', 'Oh, good morning, dear. Lovely morning.'), L('maple', 'I always make two, you know. One for me, and one for the light.', { slow: true })] },
    bun: { 1: [L('bun', "HI MOTE HI HI can't stop can't stop can't stop can't stop")],
      2: [L('bun', "hi mote. i'm so hungry mote.", { slow: true }), L('bun', "i ate the grass round the statue. it's ok it grows back."), L('bun', "{tk}{tk} it's a rule")],
      3: [L('bun', "HI MOTE HI HI can't stop can't STOP."), L('bun', 'if i stop running HE WAKES UP.'), L('bun', "he's awake mote. i kept running", { slow: true })] },
    hettie: { 1: [L('hettie', 'Mote! Come in, come in, mind the flour.'), L('hettie', 'Fourteen, fifteen, sixteen, seventeen buns.')],
      2: [L('hettie', "Mote! Come in. I've been kneading since Tuesday, love."), L('hettie', "It isn't Tuesday.", { slow: true }), L('hettie', 'Have a bun. Have a bun. {tk} Have a bun.')],
      3: [L('hettie', 'Mote! Come in, come in, mind the flour, mind the cat.'), L('hettie', 'Fixes anything. Scraped knee. Broken {tk}. The whole of you.', { slow: true })] },
    pudding: { 1: [L('pudding', 'Ahem! Ahem! Mote! Our most habitual, habitual wizard!')],
      2: [L('pudding', 'Ahem. Ahem. {tk}hem. Mote.'), L('pudding', "The register's complete now, you'll be glad to hear. Everyone's in it.", { slow: true }), L('pudding', 'Everyone.')],
      3: [L('pudding', 'Ahem!'), L('pudding', 'We have celebrated it every single year since you.', { slow: true })] },
    twins: { 1: [L('clover', 'Hello Mote.'), L('pea', 'Hello Mote.'), L('clover', 'Hello—')],
      2: [L('clover', 'We found our—'), L('pea', '—sister.'), L('clover', 'She was—'), L('pea', '—in us the—'), L('clover', '—whole time.', { slow: true })],
      3: [L('trio', 'Hello Mote.', { slow: true, cam: 'two clover pea' })] },
    ida: { 1: [L('ida', "Good morning, Mote. I'm keeping my gloves on today, if that's all right."), L('ida', "The chalk. It's the chalk.")],
      2: [L('ida', "Mote. Please don't look at my hands."), L('ida', 'I remembered your lessons last night, Professor. All of them.'), L('ida', "I wish I hadn't.", { slow: true })],
      3: [L('ida', "Professor. I know it's you. I've always known."), L('ida', "Please tell me how many times we've done this.", { slow: true })] },
    fen: { 1: [L('fen', "hm. you again. don't look at the net.")],
      2: [L('fen', 'i remembered his name. ansel.', { slow: true }), L('fen', 'it hurts more than not knowing. go away. please.')],
      3: [L('fen', "it's in my arms now, wizard. like it was in his.", { slow: true }), L('fen', "tell maple i'm sorry. she won't know why.")] },
    wick: { 1: [L('wick', 'Evening. Hat stays on.')],
      2: [L('wick', 'Forty-one times.', { slow: true }), L('wick', "You always say you'll stop.")],
      3: [L('wick', 'Forty-two.', { slow: true }), L('wick', "Light's nearly out, Vesper.", { slow: true })] },
  };
  function greeting(id) {
    const g = GREET[id], seen = flags.greet || (flags.greet = {});
    if (!g || !tier || (seen[id] || 0) >= tier || state.festival) return null;
    seen[id] = tier; return g[tier];
  }
  const pick = (id, sets) => { const talks = flags.talks || (flags.talks = {}); const n = talks[id] = (talks[id] || 0) + 1; return sets[Math.min(n, sets.length) - 1]; };
  const look = (x, z) => ({ cam: `look ${x},${z}` });

  const bunTalk = () => flags.emberRoad
      ? [L('bun', 'Did you make the stones glow?! Do it again! Do it AGAIN!'), L('mote', "I don't think I can, Bun. I don't think I did it at all.")]
      : pick('bun', [
        [L('bun', 'Mister Mote! Mister Mote!'), L('bun', 'Why does your cat have six legs?'), L('mote', 'Hm? Cats have six legs, Bun.'), L('whiskers', 'Mrow.'), L('bun', '...', { slow: true }), L('bun', 'Okay!')],
        [L('bun', "I'm gonna be a wizard like you when I grow up! What spells do you know?"), L('mote', 'Oh, just little ones. Lines and circles. Nothing grand.'), L('bun', "Mum says the statue was a wizard too. She says he did something really bad."), L('bun', 'Or really good. She can\'t remember which.')],
        [L('bun', "I'm circling the statue! If I stop, he might wake up!"), L('mote', 'Who told you that?'), L('bun', "Nobody! I just know.")],
      ]);

  const mapleTalk = () => flags.emberRoad
      ? pick('maple2', [
        [L('maple', "Mote, dear. The road to the east. Was that there yesterday?"), L('mote', "I think it was always there. We just forgot it."), L('maple', "Forgot a whole road? Don't be silly, dear."), L('maple', "...I'm going to go and lie down.")],
        [L('maple', "If you go out that way, bring a scarf. And come back, dear. People who go out that way don't always come back the same.")],
      ])
      : pick('maple', [
        [L('maple', 'Mote, dear! Out for a walk?'), L('mote', 'Maple, how long have I lived in Brambleford?'), L('maple', 'Oh, since always, dear.'), L('maple', '...', { slow: true }), L('maple', 'Since always.'), L('maple', 'Isn\'t that a lovely hat.')],
        [L('maple', "Mind the mist, dear. Things that live in the mist forget that they're supposed to stay there.")],
        [L('maple', "My husband went into the mist once. Or was it my sister? One of them. Lovely person.")],
      ]);

  const hettieTalk = () => flags.emberRoad
      ? [L('hettie', "Road's back, I hear. The wind's coming from that way now. Smells like smoke."), L('hettie', 'Old smoke. The kind that\'s been waiting.'), L('hettie', 'Here. Take a sweetbun for the road.', { act: ctx.heal })]
      : pick('hettie', [
        [L('hettie', 'Mote! There you are. Sweetbun, fresh out of the oven.', { act: ctx.heal }), L('n', 'You feel warm all the way down.'), L('hettie', "Don't tell Maple, she thinks I put rosemary in everything.")],
        [L('hettie', 'Funny thing, that statue. Been in the square since before there was a square.', look(sq.x, sq.z)), L('hettie', 'Every spring we carve a name on the plaque, and every year it\'s worn off by autumn.'), L('hettie', "Big fellow, whoever he was. Maple says he saved the world. Bun's mum says he ended it."), L('hettie', "I say he's good for business. Folk like a statue.")],
        [L('hettie', 'Sweetbun?', { act: ctx.heal }), L('mote', "You're too kind, Hettie."), L('hettie', "Somebody has to be.")],
      ]);

  const puddingTalk = () => pick('pudding', [
      [L('pudding', 'Ahem!'), L('pudding', 'Mote! My dear fellow! Our most... habitual wizard!'), L('pudding', 'You received my correspondence? Splendid. Splendiferous.'),
        L('pudding', 'Lantern Night is the most venerable of our traditions.'), L('pudding', 'We have celebrated it every single year since'),
        L('pudding', '[pause][pause][pause].', { cam: 'close pudding push' }), L('pudding', 'Ahem! Since then. Rousing stuff.', {
          choices: [
            { text: "What's it for?", next: [L('pudding', 'What\'s it FOR? What is it FOR, he asks!'), L('pudding', 'It is for the lanterns, Mote. They are lit, and then they go up.'), L('pudding', 'And everyone looks at them and feels a terrible, wonderful'), L('pudding', '[pause]...', { cam: 'close pudding' }), L('pudding', 'Ahem. A terrible wonderful. That is the full tradition.')] },
            { text: 'Rousing stuff', next: [L('pudding', 'Isn\'t it! I wrote it myself. I think.')] },
          ] })],
      [L('pudding', 'Ahem. The register, Mote, is the memory of the town.'), L('pudding', "If it isn't written down, it didn't happen. And if it is written down, it happened. Probably.")],
    ]);

  const twinsTalk = () => pick('twins', [
      [L('clover', 'Hello Mote.', { cam: 'two clover pea' }), L('pea', 'Hello Mote.'), L('clover', "We've lost our—"), L('pea', '—sister.'), L('clover', "She's about this tall."), L('pea', 'She has our face.'),
        L('clover', 'Have you seen her?'), L('pea', "You'd know her. She's—"), L('clover', '—us.', { cam: 'close clover push', choices: [
          { text: "You've only ever been two.", next: [L('clover', "That's what—"), L('pea', '—everyone says.'), L('clover', "We'll keep—", { cam: 'two clover pea' }), L('pea', '—looking.')] },
          { text: "I'll keep an eye out.", next: [L('pea', 'Thank you Mote.'), L('clover', 'She likes the well—'), L('pea', '—and the schoolhouse—'), L('clover', '—and the empty house.'), L('pea', 'She likes—', { act: () => Q.setStage('sister', 10) }), L('clover', '—quiet places.')] },
        ] })],
      [L('clover', 'Still—', { cam: 'two clover pea' }), L('pea', '—looking.'), L('clover', "If you find her, tell her we're—"), L('pea', '—here.')],
    ]);

  const idaTalk = () => pick('ida', [
      [L('ida', 'Ah. Good morning, Professor.'), L('ida', '[pause]', { cam: 'close ida push' }), L('ida', "Mote. Good morning, Mote. I'm sorry. I don't know why I said that."), L('ida', "I've been marking. It does things to one's head.", {
        choices: [
          { text: 'You teach runes?', next: [L('ida', "I try. They're beautiful things, runes. Very honest.", { cam: 'look school' }), L('ida', 'Draw one badly and it tells you so. Draw one well and it sings.'), L('ida', 'I used to be rather good. A long time ago.', { cam: 'close ida' }), L('ida', "I had a teacher who said I'd outdo him one day."), L('ida', "I can't for the life of me remember his face.", { cam: 'close ida push' })] },
          { text: 'You look tired.', next: [L('ida', '"You look tired, Ida." Comma before a name, Mote.'), L('ida', 'And yes. Thank you. I am.')] },
        ] })],
      [L('ida', 'Lesson four: a rune drawn twice is not twice as strong. It is twice as loud.'), L('ida', 'You knew that. [pause] Of course you knew that. Everyone knows that.')],
    ]);

  const fenTalk = () => pick('fen', [
      [L('fen', 'hm.'), L('fen', "you're the wizard."), L('fen', "don't scare the fish.", {
        choices: [
          { text: 'Catching anything?', next: [L('fen', 'no.'), L('fen', "there's nothing in this pond.", { cam: 'look pond' }), L('fen', 'i come anyway.'), L('mote', 'Why?'), L('fen', 'someone used to fish here with me.', { cam: 'close fen' }), L('fen', '[pause]'), L('fen', "don't know who. don't ask."), L('fen', "their rod's out there. middle of the water. been there years.", { cam: 'look pond push' }), L('fen', "i don't go on the water.", { choices: rodChoices() })] },
          { text: 'Sorry.', next: [L('fen', "s'fine. they're not real anyway."), L('fen', 'joke.')] },
        ] })],
      [L('fen', '[pause]'), L('fen', 'still nothing.')],
    ]);

  const wellTalk = () => [
      L('n', 'You look down the well.', { cam: 'look well' }),
      L('n', "It's very deep. Deeper than wells usually are."),
      L('n', 'Something down there is very quiet on purpose.', { slow: true, cam: 'look well push' }),
    ];

  const emptyTalk = () => pick('empty', [
      [L('n', 'The door is locked. From the inside.'), L('n', 'Nobody has lived here for as long as anyone can remember.'), L('mote', '...Then who locked it?')],
      [L('n', 'The door is still locked.'), L('n', 'Something on the other side shifts its weight.', { slow: true })],
      [L('n', 'Locked.')],
    ]);


  // the lost things: hints when you take a note, the twins' sister, fen's rod
  const QUEST_HINT = {
    sister: 'Clover and Pea say she likes the well, the schoolhouse and the empty house.',
    pinch: "Hettie's recipe card has a smudge where an ingredient should be. Something gold, from the moor past the crater rim.",
    verses: 'Bun says somebody wrote the song down once, and the wind took the scraps along the old road.',
    register: "The Mayor's page 7 blew out of his window, northeast across the crater.",
    glasses: "Ida's reading spectacles walked off. Shiny things go missing round here.",
  };
  const rodChoices = () => [
    { text: 'I could fetch it.', next: [L('fen', "you'd have to walk on the water."), L('fen', '[pause]wizard.'), L('fen', 'go on then.', { act: () => Q.setStage('rod', 10) })] },
    { text: '(leave it)', next: null },
  ];
  function markSister(place) {
    const s2 = flags.sister || (flags.sister = {}); s2[place] = 1;
    const n = Object.keys(s2).length;
    if (n >= 3) Q.setStage('sister', 20); else Q.notify('LOOKED', `Our Sister (${n}/3)`);
  }
  let pendingLantern = false;

  const SCRIPTS = {
    // ---- the lost things
    pudding: () => {
      if (Q.stage('lantern') === 20) return [
        L('pudding', 'Ahem! Mote! The lanterns are ready! The village is ready! The weather is... adequate!'),
        L('pudding', 'Shall we commence the festivities?', { choices: [
          { text: "Let's begin", next: [L('pudding', 'SPLENDID. Splendiferous. To the square, everyone!', { act: () => { pendingLantern = true; } })] },
          { text: 'Not yet', next: [L('pudding', 'Of course, of course. The lanterns will wait. They always do.')] },
        ] }),
      ];
      const st = Q.stage('register');
      if (st === 20 && Q.has('page7')) return [
        L('pudding', 'Ahem! Is that— Mote! PAGE SEVEN! The prodigal page!'),
        L('pudding', 'Let us see. Ahem.', { cam: 'close pudding' }),
        L('pudding', 'Bramble. Crumb. Thistlewood. Pudding: that\'s me, splendid.'),
        L('pudding', 'Tuck. Reedwright. Hollow—', { cam: 'close pudding push' }),
        L('pudding', '[pause][pause]'),
        L('mote', 'What does the last one say?'),
        L('pudding', "Nothing! It says nothing. Somebody's rubbed it out. Municipal ink, terribly unreliable."),
        L('pudding', 'For services to the register, I hereby bestow upon you the Municipal Medal!', { cam: 'two pudding mote', act: () => { Q.take('page7'); Q.give('medal'); Q.setStage('register', 100); } }),
        L('n', 'He pins it on you. Mostly into the robe.'),
      ];
      if (st === 10) return [L('pudding', 'Page seven! Still at large! The wind took it, Mote. Northeast, out over the crater, flapping like a municipal pigeon.')];
      if (!st && (flags.talks?.pudding || 0) >= 1) return [
        L('pudding', 'Ahem. Page seven of the town register remains at large, Mote.'),
        L('pudding', 'A municipal catastrophe. A catastrophication.', { choices: [
          { text: "I'll find it", next: [L('pudding', 'Capital! Capitol! The wind took it out of my window. Northeast, over the crater.', { act: () => Q.setStage('register', 10) }), L('pudding', 'It has names on it. Ours, I expect.')] },
          { text: 'Good luck', next: [L('pudding', 'Thank you. Luck is the municipal currency.')] },
        ] }),
      ];
      return puddingTalk();
    },
    twins: () => {
      const st = Q.stage('sister');
      if (st === 20) return [
        L('mote', "I looked everywhere you said. I'm sorry. She wasn't there."),
        L('clover', "That's alright, Mote.", { cam: 'two clover pea' }), L('pea', 'We found her.'),
        L('clover', 'She was—'), L('pea', '—behind you—'), L('clover', '—the whole time.', { cam: 'back mote' }),
        L('n', 'You turn round. There is nobody behind you.', { slow: true }),
        L('n', 'There is nobody behind you.'),
        L('clover', 'Hello Mote.', { cam: 'two clover pea' }), L('pea', 'Hello Mote.', { act: () => Q.setStage('sister', 100) }),
        L('n', 'There are two of them. There have only ever been two of them.'),
      ];
      if (st === 10) return [L('clover', 'Did you—', { cam: 'two clover pea' }), L('pea', '—find her?'), L('mote', 'Not yet.'), L('clover', 'The well—'), L('pea', '—the schoolhouse—'), L('clover', '—the empty house.')];
      if (!st && (flags.talks?.twins || 0) >= 1) return [
        L('clover', 'Still—', { cam: 'two clover pea' }), L('pea', '—looking.'),
        L('clover', 'Will you—'), L('pea', '—help?', { choices: [
          { text: "I'll look", next: [L('clover', 'She likes the well—'), L('pea', '—and the schoolhouse—'), L('clover', '—and the empty house.', { act: () => Q.setStage('sister', 10) })] },
          { text: 'Not now', next: [L('clover', 'Okay—'), L('pea', '—Mote.')] },
        ] }),
      ];
      return twinsTalk();
    },
    ida: () => {
      const st = Q.stage('glasses');
      if (st === 20 && Q.has('glasses')) return [
        L('mote', "Ida! I found your spectacles. They were under Whiskers' cushion."),
        L('ida', 'Under the— of course they were.'),
        L('n', "Ida opens the case. There's a folded sheet of paper inside. Old, soft paper. A child's handwriting.", { act: () => Q.take('glasses') }),
        L('ida', 'My homework. Rune drills. I was nine.', { cam: 'close ida' }),
        L('ida', 'Somebody\'s marked it. In red. "Lovely loops, Ida. Watch your crossings."'),
        L('ida', "[pause]That's your handwriting, Mote.", { cam: 'close ida push' }),
        L('mote', 'Is it? Ha! Lots of people have my handwriting, I expect.'),
        L('ida', 'Yes. I expect they do.'),
        L('ida', 'Here. A gold star. For finding things.', { act: () => { Q.give('goldstar'); Q.setStage('glasses', 100); } }),
        L('n', 'She gives it to you very seriously, and then looks as though she might cry.'),
      ];
      if (st === 10) return [L('ida', 'No sign of my spectacles? Things go missing round here, Mote. Shiny things especially.'), L('ida', 'I blame magpies.'), L('whiskers', 'Mrow.')];
      if (!st && (flags.talks?.ida || 0) >= 1) return [
        L('ida', "Mote. You haven't seen my reading spectacles? Not these. These are for distance."),
        L('ida', 'I put them down and they simply... left.', { choices: [
          { text: "I'll look for them", next: [L('ida', 'Thank you. Shiny things go missing round here. I blame magpies.', { act: () => Q.setStage('glasses', 10) }), L('whiskers', 'Mrow.')] },
          { text: 'Sorry, no', next: [L('ida', 'No. Nobody has. Never mind.')] },
        ] }),
      ];
      return idaTalk();
    },
    fen: () => {
      const st = Q.stage('rod');
      if (st === 20 && Q.has('rod')) return [
        L('mote', 'fen! I got it!'),
        L('fen', '[pause]', { cam: 'close fen push' }),
        L('n', "fen takes the rod. She turns it over. There's a letter carved in the handle, small: A."),
        L('fen', 'a.', { slow: true }), L('fen', "[pause]don't know any a's."), L('fen', '[pause]'),
        L('fen', 'here. for the trouble.', { act: () => { Q.take('rod'); Q.give('fenstone'); Q.setStage('rod', 100); } }),
        L('n', 'A flat grey stone, perfect for skimming. She says it skips eleven times.'), L('fen', 'never thrown it.'),
      ];
      if (Q.stage('pinch') >= 100 && !flags.fenBun) return [
        L('fen', 'hettie gave me one of the new buns.'), L('fen', 'everyone keeps saying they taste like something.'),
        L('fen', '[pause]tastes of nothing to me.', { cam: 'close fen push', act: () => { flags.fenBun = true; } }), L('fen', "don't tell her."),
      ];
      if (st === 10) return [L('fen', "it's only water. water does what it's told, if it's cold enough."), L('fen', "not that i'd know.")];
      if (!st && (flags.talks?.fen || 0) >= 1) return [L('fen', '[pause]'), L('fen', "rod's still out there.", { cam: 'look pond', choices: rodChoices() })];
      return fenTalk();
    },
    rodGot: () => [
      L('n', 'You walk out onto the ice. It creaks, politely.', { cam: 'close mote' }),
      L('n', 'The rod comes free with a crack. Carved into the handle, small: A.'),
      L('mote', 'Ha! Wizard!'),
    ],
    sunpetal: () => [L('n', 'A small gold flower, alone on the moor, facing into the wind.', { cam: 'close mote' }), L('n', 'It is warm, like something that has been held.'), L('mote', "Hettie's pinch!")],
    page7: () => [L('n', 'A page, caught in a bush, flapping as if it wants to be found.', { cam: 'close mote' }), L('n', "PAGE 7. A column of surnames, in the Mayor's grand loopy hand."), L('n', "The last line has been rubbed out so hard the paper's gone thin.")],
    verse0: () => [L('n', "A scrap of paper under a stone. Somebody's handwriting, small and neat:", { cam: 'close mote' }), L('n', '♪ the wind on the moor is a song with no words', { slow: true })],
    verse1: () => [L('n', 'Another scrap, soft with rain:', { cam: 'close mote' }), L('n', '♪ the rain in the wood keeps the time for the birds', { slow: true })],
    verse2: () => [L('n', 'Another scrap. The edges are scorched.', { cam: 'close mote' }), L('n', '♪ and the fire remembers what everyone heard', { slow: true }), L('mote', 'I know this one. I...[pause] nearly know this one.')],
    well: () => (Q.stage('sister') === 10 && !flags.sister?.well) ? [
      L('n', 'You look down the well for a little girl.', { cam: 'look well' }),
      L('n', "It's very deep. Something down there is very quiet on purpose."),
      L('n', 'Very faintly, from a long way down, somebody giggles.', { slow: true, cam: 'look well push', act: () => markSister('well') }),
    ] : wellTalk(),
    school: () => (Q.stage('sister') === 10 && !flags.sister?.school) ? [
      L('n', "Ida's chalkboard. Runes in neat rows, and under them, in a child's writing:", { cam: 'look school' }),
      L('n', 'CLOVER    PEA    ', { slow: true, cam: 'look school push' }),
      L('n', "There's room for a third name. Somebody has rubbed it out.", { act: () => markSister('school') }),
    ] : [
      L('n', "Ida's chalkboard. Runes in neat rows: line, hook, circle, spiral.", { cam: 'look school' }),
      L('n', 'In the corner, very small, someone has drawn a tall wizard with a cat. The cat has too many legs.', { cam: 'look school push' }),
    ],
    empty: () => {
      if (Q.stage('sister') === 10 && !flags.sister?.empty) return [
        L('n', 'You knock. "Hello? Is there a little girl in there?"'),
        L('n', 'Nobody answers.'),
        L('n', 'Something on the other side of the door knocks back. Low down. About as high as a child.', { slow: true, act: () => markSister('empty') }),
      ];
      if (Q.stage('cup') === 10) return [
        L('n', 'You knock.'),
        L('n', 'No answer. But something slides out under the door, from the inside.', { slow: true }),
        L('n', 'A letter. The envelope says: for whoever drinks the second cup.', { act: () => { Q.give('letter'); Q.setStage('cup', 20); } }),
        L('n', "It's sealed. You put it in your pocket. It doesn't feel like yours to open. Not yet."),
      ];
      return emptyTalk();
    },
    board: () => {
      const notes = [
        ['sister', 'LOST: one (1) sister. answers to "us". -C&P', 'the twins\' sister'],
        ['pinch', 'LOST: a pinch of something. -Hettie', "Hettie's pinch"],
        ['verses', 'LOST: the middle of a song!!!!! -BUN', "Bun's song"],
        ['register', 'LOST: page 7 of the town register. REWARD. -Mayor Pudding', 'Page 7'],
        ['glasses', 'LOST: reading spectacles. Not the ones I am wearing. -Ida (schoolhouse)', "Ida's spectacles"],
      ];
      const first = !(flags.talks?.board), seen = (flags.talks ||= {}).board = (flags.talks.board || 0) + 1;
      const lines = [L('n', 'The Lost & Found board.', { cam: 'look board' })];
      for (const [id, text] of notes) lines.push(L('n', Q.stage(id) >= 100 ? text.replace('LOST:', 'FOUND:') + '  (thank you Mote!!)' : text));
      lines.push(L('n', 'LOST: my name.', { cam: 'look board push', slow: first }));
      if (first) lines.push(L('n', 'The last one is in your handwriting.'), L('n', "You don't remember writing it."));
      const open = notes.filter(([id]) => !Q.stage(id));
      if (open.length) {
        if (!(Q.stage('lantern') >= 20)) lines.push(L('n', 'Help find things, and the village will be ready for Lantern Night.'));
        lines.push(L('n', 'Take a note?', { choices: [
          ...open.map(([id, , label]) => ({ text: label, next: [L('n', 'You unpin the note and put it in your pocket.', { act: () => Q.setStage(id, 10) }), L('n', QUEST_HINT[id])] })),
          { text: 'Not now', next: null },
        ] }));
      }
      void seen;
      return lines;
    },
    // ---- Lantern Night
    lanternNight: () => {
      const song = [L('bun', '♪ hush now the lanterns are going up high', { cam: 'close bun push slow' }), L('bun', '♪ hush now the crater is holding the sky')];
      if (Q.stage('verses') >= 100) song.push(L('bun', '♪ the wind on the moor is a song with no words'), L('bun', '♪ the rain in the wood keeps the time for the birds'), L('bun', '♪ and the fire remembers what everyone heard'));
      song.push(L('bun', "♪ the lantern's for[pause][pause][pause]"), L('bun', '♪ so he can find home'), L('bun', '♪ hush now, and[pause][pause][pause]'), L('bun', "♪ won't be alone"));
      const crowd = 'group maple hettie pudding bun clover pea ida fen mote';
      return [
        L('n', 'Dusk. Everyone is in the square, with a lantern each. Wick lit the lamps early.', { cam: `wide ${crowd.slice(6)} slow` }),
        L('pudding', 'Ahem! AHEM.', { cam: 'close pudding' }),
        L('pudding', 'Citizens of Brambleford! Friends! Mote!'),
        L('pudding', 'Tonight, as every year since[pause][pause][pause],'),
        L('pudding', 'we light our lanterns and send them up, so that[pause][pause][pause].', { cam: 'close pudding push' }),
        L('pudding', 'May he[pause][pause][pause].'),
        L('pudding', "Thank you. Thank you. Very moving. I'm quite moved.", { cam: 'close pudding' }),
        L('bun', "ok ok ok everyone be QUIET i'm doing the SONG", { cam: 'close bun' }),
        ...song,
        L('bun', '...', { cam: 'close bun' }), L('bun', "there's a bit missing. there's always a bit missing."), L('bun', "i'll find it. i'm going to find it."),
        L('n', 'Everyone lets go of their lanterns.', { cam: crowd, act: releaseLanterns }),
        ...(flags.myLantern ? [L('n', `Yours is the one with the ${flags.myLantern} on it. It goes up a little crooked, and then it straightens out.`, { cam: 'hold' })] : []),
        L('n', "They don't drift away.", { cam: 'up lanterns slow' }),
        L('n', "They float up into the statue's open hand, and stay there, like they've been told to.", { cam: 'up hand slow' }),
        L('n', '[pause][pause]', { cam: 'hold' }),
        L('maple', "Oh, isn't it lovely, dear.", { cam: 'close maple' }),
        L('hettie', 'Every year. Every year it gets me.', { cam: 'close hettie' }),
        L('ida', '[pause]...Professor, look.', { cam: 'two ida mote' }), L('ida', "I'm sorry. Mote. Look."),
        L('fen', 'hm.', { cam: 'close fen' }),
        L('n', "Wick isn't looking at the lanterns.", { cam: 'two wick mote' }),
        L('n', "He's looking at you.", { cam: 'close wick push' }),
        L('wick', 'Forty-one.', { choices: [
          { text: 'Forty-one what?', next: [L('wick', 'Nothing.'), L('wick', 'Goodnight.')] },
          { text: '(say nothing)', next: [L('wick', '[pause]'), L('wick', 'Goodnight.')] },
        ] }),
      ];
    },
    homeAgain: () => [
      L('n', 'You walk home. Whiskers walks beside you.', { cam: 'two whiskers mote' }),
      L('n', 'At the door, it stops, and looks up at you, and says:', { cam: 'low whiskers' }),
      L('whiskers', 'meow.', { slow: true, cam: 'low whiskers push' }),
      L('n', 'It has never said that before.', { cam: 'hold' }),
      L('n', "It sounds like it's been practising."),
      L('n', 'Something is stuck to the bottom of your shoe. A page, torn from a ledger.', { cam: 'close mote', act: () => Q.give('ledger') }),
      L('n', 'Forty-one lines, in tall thin handwriting. Every one says the same thing:'),
      L('n', 'he came back.', { slow: true }),
    ],
    // ---- the morning after: the end of Act 1, and the way into Act 2
    morningAfter: () => [
      L('n', 'Morning. The lanterns are still up there.', { cam: 'up hand slow' }),
      L('n', "They haven't moved all night."),
      L('n', "In the daylight you can see them very slightly turning, all together, like they're looking at something.", { cam: 'hold' }),
      L('n', 'Toward the marsh.', { cam: 'wide mote slow' }),
      L('whiskers', 'meow.', { cam: 'two whiskers mote' }),
      L('mote', "You've been saying that a lot since last night."),
      L('mote', 'It suits you! Very cat.'),
      L('whiskers', 'meow.', { slow: true }),
    ],
    marshEdge: () => [
      L('n', "Past the drowned chapel the ground goes soft, and then it isn't ground at all.", { cam: 'look marsh' }),
      L('n', 'The fog here is as thick as wool. It does not move for the wind.'),
      L('n', 'Far off inside it, lights. A great many lights, in rows, one in every window.', { cam: 'look marsh push slow' }),
      L('mote', "Somebody's home.", { cam: 'close mote' }),
      L('mote', "I'd need a light that could burn through that. A proper one."),
      L('n', 'Your hand closes, a little, around something that is not there yet.', { cam: 'close mote push' }),
      L('whiskers', '......', { slow: true }),
    ],
    // ---- Ember Hollow
    emberLava: () => [
      L('n', 'Past the ash, a ring of lava, still molten, around an island of broken walls.', { cam: 'look workshop' }),
      L('mote', "Somebody lived out there. Look, there's a bench. And a shelf."),
      L('mote', "How do you even get across lava? You'd need to make it...[pause] cold..."),
      L('n', 'Your hand draws a circle in the air before you have decided to. It knows the shape. It has done this before.', { cam: 'close mote push' }),
      L('mote', '...Huh.'),
    ],
    emberCooled: () => [
      L('n', 'The lava hisses and goes black where the frost touches it.', { cam: 'look workshop' }),
      L('mote', "I knew how to do that. I don't know how I knew how to do that."),
    ],
    tamsin1: () => [
      L('n', 'A notebook, its corners singed. The handwriting is round and careful and very young.', { cam: 'close mote push', act: () => { (flags.tamsin ||= {})[1] = 1; } }),
      L('n', '"Day 40. Master says a spell is a promise you make to the world, and you have to mean it. I asked what happens if you don\'t mean it."'),
      L('n', '"He said: then the world can tell."'),
      L('mote', "Master. Whose master?"),
    ],
    tamsin2: () => [
      L('n', 'Another notebook, under the fallen shelf. Every page starts the same way.', { cam: 'close mote push', act: () => { (flags.tamsin ||= {})[2] = 1; } }),
      L('n', '"Master says I\'m too young for the big circle. I am NOT. I practise it every night on the ceiling with my finger. Round and round and in."'),
      L('n', '"Master says the ending is the important part. I\'ll learn the ending."'),
      L('mote', 'Round and round and in...', { slow: true }),
      L('n', 'Without meaning to, you trace the spiral with one finger. The ending is the part you can\'t remember.'),
    ],
    tamsin3: () => [
      L('n', 'The last notebook lies in the very middle of the burnt spiral. It is not burnt at all.', { cam: 'close mote push', act: () => { (flags.tamsin ||= {})[3] = 1; } }),
      L('n', '"Master is showing the council the Singularity tomorrow. He says I can watch if I stand right next to him, where it\'s safe."'),
      L('n', '"He\'s never wrong. I\'m wearing my good goggles."'),
      L('n', '"- T."'),
      L('mote', 'T...[pause] Tam...', { slow: true }),
      L('whiskers', '......', { slow: true, act: () => { cat.mood = 'nervous'; } }),
      L('n', 'The lava around the island bubbles, all at once, like something underneath has heard its name.', { act: () => { cat.mood = 'idle'; } }),
    ],
    kindleMeet: () => [
      L('n', 'The spiral in the floor catches fire. The fire stands up.', { cam: 'up kindle' }),
      L('kindle', 'MASTER!!', { cam: 'up kindle push' }),
      L('kindle', "You came back! You came back you came back you CAME BACK!"),
      L('mote', "Oh! Hello! Um. I'm Mote. I think you've got me mixed up with someone—", { cam: 'two kindle mote' }),
      L('kindle', "I knew you would! I waited and waited. I kept the fire going, like you said."),
      L('kindle', "And look, Master, LOOK! I can do it now! I practised every night!"),
      L('kindle', 'Watch me! WATCH!', { cam: 'close kindle push' }),
    ],
    kindleAgain: () => [
      L('kindle', 'Master! Again! You came back again!', { cam: 'up kindle' }),
      L('kindle', 'Watch this time. Really watch.', { cam: 'close kindle push' }),
    ],
    kindleEnd: () => [
      L('n', 'The fire is very small now. It sits in the middle of the spiral, the size of a candle flame.', { cam: 'two mote kindle' }),
      L('kindle', 'Did I do it right, Master?', { slow: true, cam: 'close kindle push' }),
      L('mote', '[pause]...You did it perfectly.', { cam: 'close mote' }),
      L('kindle', '...good.', { slow: true, cam: 'close kindle push' }),
      L('n', 'It goes out.', { slow: true }),
      L('n', 'And you remember.', { slow: true, act: () => ext.ember?.memory(true) }),
      L('n', 'A hill of white stone. The council in their high chairs. A girl in goggles at your elbow, bouncing on her toes.'),
      L('n', 'You draw the circle. Round, and round, and in.'),
      L('n', 'You were showing off. You were always showing off.'),
      L('n', 'The ending is the important part. You had never once got the ending right.'),
      L('n', 'There was a sound like the whole world breathing in.'),
      L('n', 'When it breathed out, there was a crater where the hill had been. One day a village would be built in it, and nobody would remember why.'),
      L('n', 'Her name was Tamsin Reed. She was fourteen.', { slow: true }),
      L('n', 'Somewhere in all that white, a little light is left over. It comes to your hand like it has been waiting.', { act: () => ext.ember?.memory(false) }),
      L('mote', '...Whiskers.', { cam: 'two whiskers mote' }),
      L('mote', 'I think I did something very bad.'),
      L('whiskers', 'Mrow.', { slow: true, cam: 'close whiskers' }),
      L('mote', "...Let's go home. The village is waiting for Lantern Night.", { cam: 'close mote' }),
    ],
    goggles: () => [
      L('n', 'A pair of goggles. The lenses have melted into the shape of a spiral.', { cam: 'close mote push' }),
      L('mote', '...I\'ll leave them here. This is where she was.'),
    ],
    // ---- the village
    intro: () => { const R = ctx.interiors.rooms.mote; return [
      L('whiskers', 'Mrrrow.', { cam: 'two whiskers mote' }),
      L('mote', "Morning, Whiskers! Did you sleep on the roof again?"),
      L('whiskers', 'Mrow.'),
      L('mote', "Me neither. I had the strangest dream. There was fire, and a road, and somebody kept shouting a name..."),
      L('mote', "...Oh well! It's gone now."),
      L('n', 'A letter has been pushed under your door. It smells of custard.', { cam: `look ${LETTER.x.toFixed(1)},${LETTER.z.toFixed(1)}` }),
      L('n', '"Dearest Mote, LANTERN NIGHT approaches! The village requires your magnificent assistance with the preparatory festivities. Please attend at your earliest inconvenience. Yours municipally, MAYOR PUDDING (the Mayor)"', { act: () => { letter.visible = false; } }),
      L('mote', 'Lantern Night! I love Lantern Night.', { cam: 'close mote' }),
      L('mote', "It's when we, um...[pause] light the lanterns. For the...[pause]"),
      L('mote', "Well! I'm sure someone remembers."),
      L('whiskers', '...', { slow: true, cam: 'two whiskers mote', act: () => { cat.mood = 'nervous'; } }),
      L('mote', "Come on, Whiskers. Let's go and be magnificently assistant.", { act: () => { cat.mood = 'idle'; } }),
    ]; },
    introOut: () => [ // the first step outside
      L('whiskers', 'Mrrp! Mrrp!', { act: () => { cat.mood = 'talk'; }, cam: `look ${ctx.shard.pos.x.toFixed(1)},${ctx.shard.pos.z.toFixed(1)}` }),
      L('mote', "Hm? What's that sparkly thing past the square? Was that always there?"),
      L('whiskers', 'Mrow.', { cam: 'two whiskers mote' }),
      L('mote', "Alright, alright, I'll go look. Honestly. Who's the wizard here?", { act: () => { cat.mood = 'idle'; } }),
    ],
    afterShard: () => [
      L('mote', "Whiskers! Did you see that? The road just... came back!"),
      L('whiskers', '......', { slow: true, act: () => { cat.mood = 'nervous'; } }),
      L('mote', "I've walked it before. I know I have. There were... more people. And it was very loud."),
      L('whiskers', 'Mrow.', { slow: true }),
      L('mote', "...Right. Probably nothing. Let's see where it goes!", { act: () => { cat.mood = 'idle'; } }),
    ],
    whiskers: () => pick('whiskers', [
      [L('whiskers', 'Mrrrow.'), L('mote', "Who's a good cat? You are."), L('whiskers', 'Mrow!')],
      [L('n', 'Whiskers is cleaning a foreleg. The foreleg is serrated.'), L('mote', '...Good kitty.')],
      [L('mote', 'Whiskers, how long have we been together?'), L('whiskers', '...', { slow: true }), L('whiskers', 'Mrow.'), L('mote', 'Feels like forever, doesn\'t it.')],
      [L('whiskers', 'Mrrp.'), L('n', 'Whiskers headbutts your shin. It is surprisingly heavy.')],
    ]),
    maple: () => {
      const st = Q.stage('cup');
      if (st === 20 && !flags.mapleLetter) return [
        L('mote', "Maple, a letter came out from under the empty cottage's door. It says it's for whoever drinks the second cup."),
        L('maple', '[pause]', { cam: 'close maple push' }), L('maple', 'Keep it for me, dear.'), L('maple', 'Not yet.', { slow: true, act: () => { flags.mapleLetter = true; } }),
        L('maple', 'Lovely morning. Isn\'t it a lovely, lovely morning.'),
      ];
      if (st === 10) return [L('maple', "Have you found out who it's for, dear? The second cup?"), L('maple', "Only don't go knocking on the empty house. I never go near the empty house."), L('maple', "[pause]I don't know why I said that.")];
      if (!st && ((flags.talks?.maple || 0) >= 1 || flags.emberRoad)) return [
        L('maple', "I've put the kettle on, dear. I always make two cups, you know."),
        L('maple', "[pause]Isn't that funny. I don't know why I do that.", { choices: [
          { text: "Who's the second cup for?", next: [
            L('maple', "That's a very good question, dear."), L('maple', '[pause]It goes cold, mostly.', { cam: 'close maple push' }),
            L('maple', 'I pour it away at night and I say goodnight to it.'), L('maple', "That's not strange, is it? Everyone says goodnight to their tea."),
            L('mote', "I'll find out who it's for."),
            L('maple', "Would you, dear? Only... not the empty house. I never go near the empty house.", { act: () => Q.setStage('cup', 10) }), L('maple', "[pause]I don't know why I said that."),
          ] },
          { text: 'Lovely tea', next: [L('maple', "Isn't it, dear. Lovely, lovely tea.")] },
        ] }),
      ];
      return mapleTalk();
    },
    bun: () => {
      const st = Q.stage('marble');
      if (st === 20 && Q.has('marble')) return [
        L('mote', 'Bun! Is this yours?'),
        L('bun', 'MY MARBLE!! You found it!'),
        L('bun', "You're the best wizard ever. Here, you can have my best thing."),
        L('n', 'Bun presses something into your hand. It is warm.', { act: () => { Q.take('marble'); Q.give('shell'); Q.setStage('marble', 100); } }),
        L('bun', "I found it in Whiskers' bed!"),
        L('whiskers', '...', { slow: true, act: () => { cat.mood = 'nervous'; } }),
        L('whiskers', 'Mrow.'),
      ];
      if (st === 10) return [L('bun', 'Did you find it? It rolled past the flowers, by the big old stump. West!'), L('bun', "I'm not allowed past the flowers.")];
      const vs = Q.stage('verses');
      if (vs === 20) return [
        L('mote', 'Bun! I found the rest of your song. Well. Some of it.'),
        L('bun', 'THE SONG!! give give give give', { act: () => Q.take('verse') }),
        L('bun', "ok ok ok everyone be QUIET i'm doing the SONG", { cam: 'close bun' }),
        L('bun', '♪ hush now the lanterns are going up high', { cam: 'close bun push slow' }),
        L('bun', '♪ the wind on the moor is a song with no words'),
        L('bun', '♪ the rain in the wood keeps the time for the birds'),
        L('bun', '♪ and the fire remembers what everyone heard'),
        L('bun', "♪ the lantern's for[pause][pause][pause]"),
        L('bun', '...', { cam: 'close bun' }),
        L('bun', "there's still a bit missing. there's ALWAYS a bit missing."),
        L('bun', "it's ok!! it's better!! it's SO much better!!", { act: () => Q.setStage('verses', 100) }),
        L('bun', "i'm singing it at Lantern Night. you have to come. you HAVE to."),
      ];
      if (vs === 10) return [L('bun', 'did you find the song?? it blew away along the road!! the OLD road!! the scary one!!'), L('bun', "there's three bits. i counted. i can count to three. FOUR. i can count to four.")];
      if (!vs && st === 100) return [
        L('bun', 'MISTER MOTE. i have a PROBLEM.'),
        L('bun', "the lantern song has a hole in the middle and i can't sing round it, i keep falling IN", { choices: [
          { text: "I'll find the rest", next: [L('bun', 'somebody wrote it down once!! on little papers!! and the wind took them away along the old road!!', { act: () => Q.setStage('verses', 10) }), L('bun', "you're the BEST")] },
          { text: 'Maybe later', next: [L('bun', "ok but hurry. Lantern Night won't wait. it will actually wait. but HURRY")] },
        ] }),
      ];
      if (!st && ((flags.talks?.bun || 0) >= 1 || flags.emberRoad)) return [
        L('bun', 'Mister Mote...'),
        L('bun', "I lost my lucky marble. It rolled away past the flowers, by the big old stump, and I'm not allowed past the flowers.", {
          choices: [
            { text: "I'll find it", next: [L('bun', 'Really?! Thank you thank you thank you!', { act: () => Q.setStage('marble', 10) })] },
            { text: 'Maybe later', next: [L('bun', 'Okay...'), L('n', 'Bun goes back to running in circles, but slower.')] },
          ],
        }),
      ];
      return bunTalk();
    },
    hettie: () => {
      const st = Q.stage('pinch');
      if (st === 20 && Q.has('sunpetal')) return [
        L('mote', 'Hettie! Is this your pinch?'),
        L('hettie', 'Is that— oh. OH. Give it here, give it here.'),
        L('n', 'Hettie crumbles one petal into the dough. The whole street seems to take a breath.', { cam: 'close hettie push' }),
        L('hettie', "That's it. That's the smell. Mote, that's my gran's kitchen."),
        L('hettie', "Fifteen, sixteen... I'm going to make a baker's thousand."),
        L('hettie', "First one's yours. Fixes anything.", { act: () => { Q.take('sunpetal'); Q.setStage('pinch', 100); ctx.heal(); } }),
        L('n', 'It tastes of something. You couldn\'t say what. You feel as if you ought to know.'),
      ];
      if (st === 10) return [L('hettie', 'Gold, it was, love. Little gold flowers. My gran picked them out on the moor, past the rim, where the old road goes.'), L('hettie', flags.emberRoad ? "Road's back now, isn't it. Funny old world." : "Nobody goes past the rim, mind. There's nothing out there but mist.")];
      if (!st && ((flags.talks?.hettie || 0) >= 1 || flags.emberRoad)) return [
        L('hettie', "Mote, love. Something smells different, doesn't it. Don't say it doesn't."),
        L('hettie', 'There\'s an ingredient missing. The card says "a pinch of" and then there\'s a smudge.'),
        L('hettie', "A pinch of SMUDGE, Mote. I can't bake with SMUDGE.", { choices: [
          { text: "I'll find your pinch", next: [L('hettie', 'Would you? It was gold, I think. Little gold flowers. Gran used to pick them out on the moor, past the rim.', { act: () => Q.setStage('pinch', 10) }), L('hettie', "Here. A sweetbun for the walk. It's missing something.", { act: ctx.heal })] },
          { text: "They're lovely as they are", next: [L('hettie', "That's kind of you, love."), L('hettie', "You're a LIAR, but it's kind.")] },
        ] }),
      ];
      return hettieTalk();
    },
    wick: () => pick('wick', [
      [L('wick', '[pause]'), L('wick', 'Evening.', { choices: [
        { text: 'Why light the lamps so early?', next: [L('wick', 'Dark comes early.')] },
        { text: '(say nothing)', next: [L('n', 'You stand there together for a while. It is not uncomfortable.')] },
      ] })],
      [L('wick', '[pause]'), L('wick', 'Your cat.', { cam: 'close wick push' }), L('wick', 'Keep it off my lamps.'), L('whiskers', 'Mrow.')],
      [L('wick', '[pause]'), L('n', 'He nods. That seems to be the whole conversation.')],
    ]),
    statue: () => [
      L('n', 'A stone wizard, tall as a house. His face has been worn perfectly smooth.'),
      L('n', 'The plaque reads:  V · · · · ·   H · · · · · · · E'),
      flags.emberRoad ? L('n', 'For a moment, the stone feels warm under your hand.', { slow: true }) : L('mote', 'Hm. Nice beard.'),
      L('n', 'There is a little stone cat at his feet.'),
      L('whiskers', '...', { slow: true }),
    ],
    // ---- inside the houses. Every one is far too big for itself; nobody remarks on it.
    mote_bed: () => [
      L('n', 'Your bed. The quilt is folded exactly the way you like it.', {
        choices: [
          { text: 'Rest a while', next: [L('n', 'You rest. Whiskers watches you the whole time.', { act: () => { ctx.heal(); ctx.saveGame(); } }), L('n', 'It does not blink.')] },
          { text: 'Leave it', next: null },
        ],
      }),
    ],
    mote_desk: () => pick('desk', [
      [L('n', 'Your desk. Ink, a quill, and a stack of paper.'), L('n', 'Every sheet has the same thing on it, in your handwriting:'), L('n', "don't forget", { slow: true, cam: 'look mote_desk push' }), L('mote', "Don't forget what?")],
      [L('n', "don't forget", { slow: true }), L('n', "don't forget"), L('n', "don't forget")],
    ]),
    mote_catbed: () => Q.stage('glasses') === 10 && !Q.has('glasses') ? [
      L('n', "Whiskers' cushion. The dent in it is the shape of something much longer than a cat.", { cam: 'look mote_catbed push' }),
      L('n', 'Something glints underneath.'),
      L('n', 'A pair of wire reading spectacles, folded neatly. As if somebody put them there on purpose.', { act: () => { Q.give('glasses'); Q.setStage('glasses', 20); } }),
    ] : [L('n', "Whiskers' cushion."), L('n', 'The dent in it is the shape of something much longer than a cat.', { cam: 'look mote_catbed push' })],
    mote_farDoor: () => pick('farDoor', [
      [L('n', "It's your front door."), L('n', 'From the inside.', { cam: 'look mote_farDoor push' }), L('n', 'Again.'), L('mote', 'Huh.'), L('n', "It's locked. You don't have a key. You've never needed one.")],
      [L('n', 'Locked.'), L('n', 'Something on the other side knocks back, very politely, twice.', { slow: true }), L('n', '{tk} {tk}')],
      [L('n', 'Locked.')],
    ]),
    maple_table: () => [L('n', 'Two cups of tea.', { cam: 'look maple_table' }), L('n', 'One of them is still warm.', { cam: 'look maple_table push' })],
    maple_portraits: () => [L('n', "Portraits of Maple's family, all down the hall."), L('n', "None of them have faces. Somebody has painted them over, very neatly, in skin colour.", { cam: 'look maple_portraits push' })],
    maple_stairs: () => pick('stairs', [
      [L('n', 'Stairs.'), L('n', "Maple's cottage doesn't have an upstairs.", { cam: 'look maple_stairs push' }), L('n', 'You can hear someone walking around up there.', { slow: true })],
      [L('n', 'The footsteps upstairs stop when you put your foot on the first step.'), L('n', 'They start again when you take it off.')],
    ]),
    bakery_counter: () => [L('n', 'A sign on the counter: BACK IN A MO. -H'), L('n', 'The till is full of buttons. Not coins. Buttons.')],
    bakery_oven: () => pick('oven', [
      [L('n', 'The oven is enormous. You could walk into it.', { cam: 'look bakery_oven' }), L('n', "It's ticking.", { cam: 'look bakery_oven push' }), L('n', '{tk} {tk} {tk} {tk}')],
      [L('n', 'Something in the oven is rising.'), L('n', 'It has been rising for a long time.')],
    ]),
  };

  // things you can talk to: [id, getPosition, range, label]
  const targets = [
    { id: 'whiskers', at: () => cat.pos, r: 2.2 },
    { id: 'whiskers', room: 'mote', at: () => cat.pos, r: 2.2 }, // at home it waits for you inside
    { id: 'maple', at: () => npcs.maple.pos, r: 2.8 },
    { id: 'bun', at: () => npcs.bun.pos, r: 2.6 },
    { id: 'hettie', at: () => npcs.hettie.pos, r: 2.8 },
    { id: 'pudding', at: () => npcs.pudding.pos, r: 2.8 },
    { id: 'twins', at: () => npcs.clover.pos.clone().lerp(npcs.pea.pos, 0.5), r: 2.6 },
    { id: 'ida', at: () => npcs.ida.pos, r: 2.8 },
    { id: 'fen', at: () => npcs.fen.pos, r: 2.8 },
    { id: 'wick', at: () => npcs.wick.pos, r: 2.8 },
    { id: 'board', at: () => PLACES().board, r: 2.4, label: 'READ' },
    { id: 'well', at: () => PLACES().well, r: 2.2, label: 'LOOK' },
    { id: 'school', at: () => PLACES().school, r: 2.4, label: 'LOOK' },
    { id: 'statue', at: () => statuePos, r: 3.6 },
    { id: 'mote', door: 'mote', at: (() => { const p = doorSpot(houses.mote, 0.6); return () => p; })(), r: 1.8, label: 'ENTER' },
    { id: 'mapleDoor', door: 'maple', at: (() => { const p = doorSpot(houses.maple, 0.6); return () => p; })(), r: 1.8, label: 'ENTER' },
    { id: 'bakeryDoor', door: 'bakery', at: (() => { const p = doorSpot(houses.bakery, 0.6); return () => p; })(), r: 1.8, label: 'ENTER' },
    { id: 'empty', at: (() => { const p = doorSpot(houses.empty, 0.6); return () => p; })(), r: 1.8, label: 'KNOCK' },
  ];

  for (const [rid, R] of Object.entries(ctx.interiors.rooms)) for (const [name, p] of Object.entries(R.spots)) targets.push({ id: `${rid}_${name}`, room: rid, at: () => p, r: 2.2, label: name === 'bed' ? 'REST' : 'LOOK' });
  // where you come out of a house: just outside its door, facing away from it
  const doorOut = (id) => { const h = houses[id], p = doorSpot(h, 1.7); return { x: p.x, z: p.z, yaw: h.rot }; };
  // the first time in each house, a few words about how big it is
  const act = (t) => (t.door ? ctx.enterRoom(t.door) : t.run ? t.run() : talk(t.id));

  // ---- talk button
  const btn = document.createElement('div');
  btn.id = 'talk'; btn.className = 'hidden';
  document.getElementById('hud').appendChild(btn);
  let near = null;
  btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (near) act(near); });
  addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat && near && state.mode === 'play' && !dlg.active) act(near); });

  let speakerId = null, faceId = null;
  function talk(id, after) {
    if (dlg.active) return;
    ctx.stopInput();
    state.mode = 'dialogue';
    speakerId = id;
    btn.classList.add('hidden');
    const lines = greeting(id) || (SCRIPTS[id] || ext.scripts?.[id])();
    const partner = ({ kindleMeet: 'kindle', kindleAgain: 'kindle', kindleEnd: 'kindle', emberLava: 'mote', emberCooled: 'mote', twins: 'clover', intro: 'whiskers', introOut: 'whiskers', afterShard: 'whiskers', homeAgain: 'whiskers', morningAfter: 'whiskers', marshEdge: 'mote', lanternNight: 'pudding', rodGot: 'mote', sunpetal: 'mote', page7: 'mote', verse0: 'mote', verse1: 'mote', verse2: 'mote', ...ext.partner })[id] || id;
    sceneCam.start(partner);
    faceId = partner === 'mote' ? null : partner; // who Mote turns to during the scene
    let shot = null;
    dlg.run(lines, () => {
      state.mode = 'play'; speakerId = null; sceneCam.stop(); cat.mood = 'idle'; if (after) after(); ctx.saveGame();
      if (pendingLantern) { pendingLantern = false; ctx.startLanternNight?.(); }
    }, (line) => {
      const n = npcs[line.who] || ext.npcs?.[line.who]; if (n) n.v.talk = Math.min(2.5, line.text.length / 30 + 0.4);
      const isNpc = (w) => npcs[w] || w === 'whiskers' || ext.npcs?.[w];
      // the shot: the line's own direction, else frame whoever's speaking with Mote
      if (line.cam) shot = line.cam;
      else if (line.who !== 'mote' && line.who !== 'n' && isNpc(line.who)) shot = !shot || (shot.startsWith('two') && !shot.startsWith(`two ${line.who} `)) ? `two ${line.who} mote` : `close ${line.who}`;
      else if (line.who === 'mote' && shot && /^(two|close) /.test(shot) && !/^close mote/.test(shot) && isNpc(partner)) shot = 'close mote'; // his turn: his face
      else if (!shot) shot = isNpc(partner) ? `two ${partner} mote` : (!state.indoor && PLACES()[partner]) || targets.some(t => t.id === partner && t.room) ? `look ${partner}` : 'close mote';
      sceneCam.set(shot);
    });
  }

  const tmp = new THREE.Vector3();
  const nearestOf = (pts) => { let b = null, bd = Infinity; for (const p of pts) { const d = (p.x - player.pos.x) ** 2 + (p.z - player.pos.z) ** 2; if (d < bd) { bd = d; b = p; } } return b; };
  function speakerPos(id) {
    if (id === 'whiskers') return cat.pos;
    const ex = ext.subject?.(id); if (ex) return ex.p;
    if (npcs[id]) return npcs[id].pos;
    const t = targets.find(t => t.id === id); return t ? t.at() : player.pos;
  }

  // ---- per-frame
  let smokeT = 0;
  function update(dt, time) {
    if (state.indoor) return updateIndoor(dt, time);
    // Whiskers: trot after Mote, a little behind and to the left
    const f = player.facing, bx = Math.sin(f), bz = Math.cos(f);
    let tx = player.pos.x - bx * 1.6 - bz * 1.3, tz = player.pos.z - bz * 1.6 + bx * 1.3;
    if (state.mode === 'dialogue') { // pick a spot beside Mote once, and stay there: Mote turns to face the cat, so a spot that follows his facing chases itself round in circles
      if (!cat.spot) {
        // tuck in behind Mote, away from whoever he's talking to, so it isn't in the middle of their shots
        const pt = sceneCam.partner && !['mote', 'whiskers', 'cat'].includes(sceneCam.partner) ? sceneCam.partner : null;
        const o = pt && subjectOf(pt);
        let ux = o ? player.pos.x - o.p.x : 0, uz = o ? player.pos.z - o.p.z : 0; const ul = Math.hypot(ux, uz);
        if (o && ul > 0.3 && ul < 30) { ux /= ul; uz /= ul; cat.spot = { x: player.pos.x + ux * 1.3 - uz * 1.0, z: player.pos.z + uz * 1.3 + ux * 1.0 }; }
        else cat.spot = { x: player.pos.x - bz * 1.6 + bx * 0.6, z: player.pos.z + bx * 1.6 + bz * 0.6 };
      }
      tx = cat.spot.x; tz = cat.spot.z;
    } else cat.spot = null;
    if (fest.on) { tx = sq.x - 1.6; tz = sq.z + 7.1; } // on Lantern Night it sits on Mote's far side from Bun
    if (cat.pin) { tx = cat.pin.x; tz = cat.pin.z; } // a scene put it somewhere
    const dx = tx - cat.pos.x, dz = tz - cat.pos.z, d = Math.hypot(dx, dz);
    if (d > 18) { cat.pos.set(tx, 0, tz); cat.vel.set(0, 0, 0); }
    // every so often, while Mote walks away, Whiskers stops and watches him go
    if ((cat.stareT -= dt) <= 0 && state.mode === 'play' && Math.hypot(player.vel.x, player.vel.z) > 3 && d < 6) { cat.stare = 1.7; cat.stareT = 45 + Math.random() * 50; }
    const want = cat.stare > 0 ? 0 : d > 0.7 ? Math.min(10, (d - 0.5) * 3.2) : 0;
    const vx = d > 0.01 ? dx / d * want : 0, vz = d > 0.01 ? dz / d * want : 0;
    cat.vel.x += (vx - cat.vel.x) * Math.min(1, dt * 6); cat.vel.z += (vz - cat.vel.z) * Math.min(1, dt * 6);
    cat.pos.addScaledVector(cat.vel, dt);
    collideBoxes(colliders, cat.pos, 0.35);
    cat.pos.y = groundAt(cat.pos.x, cat.pos.z);
    const sp = Math.hypot(cat.vel.x, cat.vel.z);
    cat.group.position.copy(cat.pos);
    const toP = Math.atan2(player.pos.x - cat.pos.x, player.pos.z - cat.pos.z);
    const yaw = sp > 0.8 ? Math.atan2(cat.vel.x, cat.vel.z) : (state.mode === 'dialogue' || Math.hypot(player.pos.x - cat.pos.x, player.pos.z - cat.pos.z) < 4 ? toP : cat.group.rotation.y);
    let dr = yaw - cat.group.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    if (cat.stare <= 0) cat.group.rotation.y += dr * Math.min(1, dt * 8);
    let lk = toP - cat.group.rotation.y; lk = Math.atan2(Math.sin(lk), Math.cos(lk));
    cat.look = cat.stare > 0 ? lk : 0;
    const mood = dlg.active && dlg.speaker === 'whiskers' && cat.mood === 'idle' ? 'talk' : cat.mood;
    animMantis(cat, dt, time, sp, mood);

    // villagers
    for (const id in npcs) {
      const n = npcs[id];
      const pd = Math.hypot(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
      let walking = false;
      if (n.stand) { n.pos.x = n.stand.x; n.pos.z = n.stand.z; n.yaw = n.stand.yaw; }
      else if (id === 'wick' && speakerId !== 'wick' && pd > 3.2 && !dlg.active) { // Wick walks from lamp to lamp round the square
        const a = n.lamp * Math.PI / 2 + Math.PI / 4, tx = sq.x + Math.cos(a) * (sq.r + 1.8), tz = sq.z + Math.sin(a) * (sq.r + 1.8);
        const dx = tx - n.pos.x, dz = tz - n.pos.z, dd = Math.hypot(dx, dz);
        if (dd > 0.2) { n.pos.x += dx / dd * Math.min(dd, dt * 1.3); n.pos.z += dz / dd * Math.min(dd, dt * 1.3); n.yaw = Math.atan2(dx, dz); walking = true; }
        else { n.yaw = Math.atan2(sq.x + Math.cos(a) * (sq.r + 0.8) - n.pos.x, sq.z + Math.sin(a) * (sq.r + 0.8) - n.pos.z); if ((n.wait -= dt) <= 0) { n.lamp = (n.lamp + 1) % 4; n.wait = 7; } }
      } else if (id === 'bun' && speakerId !== 'bun' && pd > 3.5 && !dlg.active) { // Bun runs laps around the statue
        n.orbit += dt * 0.55;
        n.pos.set(sq.x + Math.cos(n.orbit) * 3.6, 0, sq.z + Math.sin(n.orbit) * 3.6);
        n.yaw = Math.atan2(-Math.sin(n.orbit), Math.cos(n.orbit));
      } else if (pd < 7 || speakerId === id) n.yaw = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
      else n.yaw = Math.atan2(sq.x - n.pos.x, sq.z - n.pos.z);
      n.pos.y = groundAt(n.pos.x, n.pos.z);
      n.v.group.position.copy(n.pos);
      let dr2 = n.yaw - n.v.group.rotation.y; dr2 = Math.atan2(Math.sin(dr2), Math.cos(dr2));
      n.v.group.rotation.y += dr2 * Math.min(1, dt * 6);
      animVillager(n.v, dt, time, 0, walking ? 0.5 : id === 'bun' && !n.stand && speakerId !== 'bun' && pd > 3.5 && !dlg.active ? 1 : 0);
    }
    if (twinLink) twinLink.update(npcs.clover.v, npcs.pea.v, time);
    // the statue's weathervane star spins; chimneys smoke
    if (moteStar) moteStar.rotation.y += dt * 0.8;
    if ((smokeT -= dt) < 0) {
      smokeT = 0.18;
      tmp.copy(smokeAt[(Math.random() * smokeAt.length) | 0]);
      P.spawn(tmp.x, tmp.y, tmp.z, (Math.random() - 0.5) * 0.3, 1.2, 0.2, 0.16, 0.14, 0.2, 0.8, 3, { drag: 0.4 });
    }

    // Bun's marble
    marble.mesh.visible = Q.stage('marble') === 10 && !Q.has('marble');
    if (marble.mesh.visible) {
      marble.mesh.position.y = marble.pos.y + 0.2 + Math.abs(Math.sin(time * 3)) * 0.12;
      if (Math.random() < 0.15) P.spawn(marble.pos.x, marble.pos.y + 0.4, marble.pos.z, 0, 1, 0, 0.8, 1.6, 3.2, 0.15, 0.7, { drag: 1 });
      if (state.mode === 'play' && Math.hypot(player.pos.x - marble.pos.x, player.pos.z - marble.pos.z) < 1.6) { Q.give('marble'); Q.setStage('marble', 20); }
    }

    // lost things lying about the world
    for (const pk of pickups) {
      const on = pk.show(); pk.mesh.visible = on; if (!on) continue;
      const sh = pk.mesh.userData.sheet; if (sh) { sh.rotation.y = Math.sin(time * 5 + pk.pos.x) * 0.5; sh.rotation.x = Math.sin(time * 7.3 + pk.pos.z) * 0.35; }
      if (Math.random() < 0.12) P.spawn(pk.pos.x + (Math.random() - .5) * 0.6, pk.pos.y + 0.6, pk.pos.z + (Math.random() - .5) * 0.6, 0, 1, 0, pk.col[0] * 0.6, pk.col[1] * 0.6, pk.col[2] * 0.6, 0.14, 0.8, { drag: 1 });
      if (state.mode === 'play' && Math.hypot(player.pos.x - pk.pos.x, player.pos.z - pk.pos.z) < 1.7) { pk.get(); talk(pk.id); }
    }
    // the millpond: frozen for a while after a frost spell
    if (pond.water) {
      pond.frozen -= dt;
      pond.k += ((pond.frozen > 0 ? 1 : 0) - pond.k) * Math.min(1, dt * (pond.frozen > 0 ? 4 : 1.2));
      const crack = pond.frozen > 0 && pond.frozen < 4 && Math.sin(time * 18) > 0.6 ? 0.25 : 0; // about to go
      pond.water.material.color.copy(pond.base).lerp(ICE, Math.max(0, pond.k - crack));
      pond.col.hw = pond.col.hd = pond.k > 0.6 ? 0 : POND.r * 0.8;
      if (pond.k > 0.6 && Q.stage('rod') === 10 && !Q.has('rod') && state.mode === 'play' && Math.hypot(player.pos.x - POND.x, player.pos.z - POND.z) < 1.5) {
        Q.give('rod'); Q.setStage('rod', 20); pond.rod.visible = false; talk('rodGot');
      }
    }
    updateLanterns(dt, time);
    // everything's found: Lantern Night can happen
    if (Q.stage('lantern') === 10 && lostFound(flags) >= 4 && Q.stage('glimmer') >= 40) Q.setStage('lantern', 20);

    pickNear();
    // Mote turns to whoever he's talking to
    if (dlg.active && faceId) { const sp2 = speakerPos(faceId); if (sp2 !== player.pos) player.facing = Math.atan2(sp2.x - player.pos.x, sp2.z - player.pos.z); }
    dlg.update(dt);
  }
  function updateIndoor(dt, time) {
    if (cat.indoor && state.indoor === 'mote') { // sits where it sits, and watches him
      let dr = Math.atan2(player.pos.x - cat.pos.x, player.pos.z - cat.pos.z) - cat.group.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      cat.group.rotation.y += dr * Math.min(1, dt * 4); cat.look = 0;
      animMantis(cat, dt, time, 0, dlg.active && dlg.speaker === 'whiskers' && cat.mood === 'idle' ? 'talk' : cat.mood);
    }
    pickNear();
    if (dlg.active && faceId) { const sp2 = speakerPos(faceId); if (sp2 !== player.pos) player.facing = Math.atan2(sp2.x - player.pos.x, sp2.z - player.pos.z); }
    dlg.update(dt);
  }
  // nearest thing to talk to, in whichever place Mote is
  function pickNear() {
    near = null;
    if (state.mode === 'play' && !player.dead) {
      let best = 1e9;
      for (const t of targets) {
        if ((t.room || null) !== (state.indoor || null) || (t.when && !t.when())) continue;
        const p = t.at(), dd = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
        if (dd < t.r && dd < best) { best = dd; near = t; }
      }
    }
    if (near) {
      const p = near.at(), s = ctx.toScreen(p.x, (state.indoor ? 0 : groundAt(p.x, p.z)) + (near.id === 'statue' ? 4 : near.id === 'whiskers' ? 1.6 : 2.6), p.z);
      btn.textContent = near.label || 'TALK';
      btn.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
      btn.classList.remove('hidden');
    } else btn.classList.add('hidden');
  }

  return {
    update, colliders, cat, catHome, catOut, ext, cast, L, pick, HEAD, addTarget: (t) => targets.push(t), targets, npcs, talk, sceneCam, doorOut, makePortraits, dialogue: dlg, portraits, statue: { position: statuePos }, marble, setTier,
    onFrost, iceAt, festival, hangLanterns, pickups, pond, LOSTSPOTS, PALM,
    doors: ['mote', 'maple', 'bakery', 'empty'].map(id => { const h = houses[id], f = facing(h), p = doorSpot(h, 0.6); return { x: p.x, z: p.z, fx: f.x, fz: f.z }; }),
    markers: {
      sunpetal: () => LOSTSPOTS.sunpetal, page7: () => LOSTSPOTS.page7,
      verse: () => nearestOf([0, 1, 2].filter(i => !verses().includes(i)).map(i => LOSTSPOTS[`verse${i}`])),
      home: () => PLACES().home, ida: () => npcs.ida.pos, pond: () => PLACES().pond, fen: () => npcs.fen.pos, twins: () => npcs.clover.pos,
      sister: () => nearestOf(['well', 'school', 'empty'].filter(k => !(flags.sister || {})[k]).map(k => PLACES()[k])),
      empty: () => PLACES().empty, pudding: () => npcs.pudding.pos, hettie: () => npcs.hettie.pos, board: () => PLACES().board,
    },
    collide: (pos, r) => collideBoxes(colliders, pos, r),
    get near() { return near; },
  };
}
