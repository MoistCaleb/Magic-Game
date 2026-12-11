import * as THREE from 'three';
import { GEO } from './world.js';
import { makeKit, makeMantis, animMantis, makeVillager, animVillager, makeCottage, collideBoxes, bakeStatic, makeStatue } from './characters.js';
import { createDialogue, renderPortrait } from './dialogue.js';
import { createSceneCam } from './scenecam.js';
import { corruptVillager, corruptCottage, seeded } from './corruption.js';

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

  // Everything static in the village, built for a corruption tier and merged into a few meshes.
  // Rebuilt whenever the tier changes.
  function buildTown(tier) {
    for (const m of townMeshes) { m.removeFromParent(); if (m.geometry && !m.userData.dynamic) m.geometry.dispose(); }
    colliders.length = 0; chimneys.length = 0;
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
      colliders.push({ x: STUMP.x, z: STUMP.z, rot: 0, hw: 1.2, hd: 1.2 });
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
      statics.push(w); colliders.push({ x: WELL.x, z: WELL.z, rot: 0, hw: 1, hd: 1 });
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
      const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 28), K.toon(tier >= 3 ? 0x3a5a3a : 0x4a7ac8, 0.3)); water.rotation.x = -Math.PI / 2; water.position.set(POND.x, POND.y, POND.z); scene.add(water);
      const bank = new THREE.Mesh(new THREE.RingGeometry(POND.r - 0.25, POND.r + 0.45, 28), K.toon(0x8a7c6c, 0.1)); bank.rotation.x = -Math.PI / 2; bank.position.set(POND.x, groundAt(POND.x + POND.r, POND.z) + 0.03, POND.z); scene.add(bank);
      // somebody's rod, out in the middle of the water, for years
      const rod = K.limb(new THREE.Vector3(POND.x + 0.4, POND.y - 0.5, POND.z - 0.3), new THREE.Vector3(POND.x - 0.5, POND.y + 1.7, POND.z + 0.5), 0.025, K.toon(0x8a5a32)); scene.add(rod);
      statics.push(water, bank, rod); colliders.push({ x: POND.x, z: POND.z, rot: 0, hw: POND.r * 0.8, hd: POND.r * 0.8 });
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

  // ---- Whiskers
  const cat = makeMantis(K);
  cat.pos = new THREE.Vector3(player.pos.x - 1.5, 0, player.pos.z + 1); cat.vel = new THREE.Vector3(); cat.mood = 'idle'; cat.stareT = 40 + Math.random() * 40;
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
  // The world's corruption tier changed: rebuild the town and the villagers at the new tier.
  function setTier(t) {
    if (t === tier) return; tier = t;
    buildTown(tier);
    for (const id in npcs) {
      const n = npcs[id], old = n.v.group; scene.remove(old);
      n.v = buildNpc(id); n.v.group.position.copy(old.position); n.v.group.rotation.copy(old.rotation); scene.add(n.v.group);
    }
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
  const HEAD = { mote: 1.9, whiskers: 1.1, maple: 1.45, bun: 1.05, hettie: 1.6, pudding: 1.75, clover: 1.0, pea: 1.0, ida: 1.5, fen: 1.35, wick: 1.95, statue: 4.2, board: 1.6, well: 0.9, pond: 0.4, school: 1.3 };
  const PLACES = () => ({ statue: statuePos, stump: new THREE.Vector3(STUMP.x, groundAt(STUMP.x, STUMP.z), STUMP.z), square: statuePos, marble: marble.pos,
    home: doorSpot(houses.mote, 0), empty: doorSpot(houses.empty, 0),
    board: new THREE.Vector3(BOARD.x, groundAt(BOARD.x, BOARD.z), BOARD.z), well: new THREE.Vector3(WELL.x, groundAt(WELL.x, WELL.z), WELL.z),
    pond: new THREE.Vector3(POND.x, POND.y, POND.z), school: new THREE.Vector3(SCHOOL.x, groundAt(SCHOOL.x, SCHOOL.z), SCHOOL.z) });
  const motePt = new THREE.Vector3();
  const sceneCam = createSceneCam((id) => {
    if (id === 'mote') return { p: motePt.set(player.pos.x, state.indoor ? 0 : groundAt(player.pos.x, player.pos.z), player.pos.z), h: HEAD.mote, yaw: player.facing };
    if (id === 'whiskers' || id === 'cat') return { p: cat.pos, h: HEAD.whiskers, yaw: cat.group.rotation.y };
    if (npcs[id]) return { p: npcs[id].pos, h: HEAD[id] || 1.5, yaw: npcs[id].v.group.rotation.y };
    const pl = !state.indoor && PLACES()[id]; if (pl) return { p: pl, h: HEAD[id] ?? 1, yaw: 0 };
    const tg = targets.find(t => t.id === id); if (tg) return { p: tg.at(), h: 1.2, yaw: 0 };
    return null;
  }, (x, z) => (state.indoor ? 0 : groundAt(x, z)), (pt) => {
    if (state.indoor) return ctx.interiors.blocked(ctx.interiors.rooms[state.indoor], pt); // inside a cottage, the statue, a lamp post, or somebody
    for (const id in npcs) { const q = npcs[id].pos; if ((pt.x - q.x) ** 2 + (pt.z - q.z) ** 2 < 0.8 && pt.y < q.y + (HEAD[id] || 1.5) + 0.5) return true; }
    if (pt.y > groundAt(pt.x, pt.z) + 5.5) return false;
    for (const c of colliders) {
      const dx = pt.x - c.x, dz = pt.z - c.z, cs = Math.cos(c.rot), sn = Math.sin(c.rot);
      if (Math.abs(dx * cs - dz * sn) < c.hw + 0.4 && Math.abs(dx * sn + dz * cs) < c.hd + 0.4) return true;
    }
    return false;
  });

  // ---- scripts. `talks` counts visits so lines move on; flags change what people know.
  const L = (who, text, extra) => ({ who, text, ...extra });
  const pick = (id, sets) => { const talks = flags.talks || (flags.talks = {}); const n = talks[id] = (talks[id] || 0) + 1; return sets[Math.min(n, sets.length) - 1]; };
  const look = (x, z) => ({ cam: `look ${x},${z}` });

  const bunTalk = () => flags.emberRoad
      ? [L('bun', 'Did you make the stones glow?! Do it again! Do it AGAIN!'), L('mote', "I don't think I can, Bun. I don't think I did it at all.")]
      : pick('bun', [
        [L('bun', 'Mister Mote! Mister Mote!'), L('bun', 'Why does your cat have six legs?'), L('mote', 'Hm? Cats have six legs, Bun.'), L('whiskers', 'Mrow.'), L('bun', '...', { slow: true }), L('bun', 'Okay!')],
        [L('bun', "I'm gonna be a wizard like you when I grow up! What spells do you know?"), L('mote', 'Oh, just little ones. Lines and circles. Nothing grand.'), L('bun', "Mum says the statue was a wizard too. She says he did something really bad."), L('bun', 'Or really good. She can\'t remember which.')],
        [L('bun', "I'm circling the statue! If I stop, he might wake up!"), L('mote', 'Who told you that?'), L('bun', "Nobody! I just know.")],
      ]);

  const SCRIPTS = {
    intro: () => [
      L('whiskers', 'Mrrrow.'),
      L('mote', "Morning, Whiskers! Did you sleep on the roof again?"),
      L('whiskers', 'Mrow.'),
      L('mote', "Me neither. I had the strangest dream. There was fire, and a road, and somebody kept shouting a name..."),
      L('mote', "...Oh well! It's gone now."),
      L('whiskers', '...', { slow: true, act: () => { cat.mood = 'nervous'; } }),
      L('whiskers', 'Mrrp! Mrrp!', { act: () => { cat.mood = 'talk'; }, cam: `look ${ctx.shard.pos.x.toFixed(1)},${ctx.shard.pos.z.toFixed(1)}` }),
      L('mote', "Hm? What's that sparkly thing past the square? Was that always there?"),
      L('whiskers', 'Mrow.'),
      L('mote', "Alright, alright, I'll go look. Honestly. Who's the wizard here?", { act: () => { cat.mood = 'idle'; } }),
    ],
    afterShard: () => [
      L('mote', "Whiskers! Did you see that? The road just... came back!"),
      L('whiskers', '......', { slow: true, act: () => { cat.mood = 'nervous'; } }),
      L('mote', "I've walked it before. I know I have. There were... more people. And it was very loud."),
      L('whiskers', 'Meow.', { slow: true }),
      L('n', "That was the first time Whiskers ever said \"meow\" instead of \"mrow\". It sounded practised."),
      L('mote', "...Right. Probably nothing. Let's see where it goes!", { act: () => { cat.mood = 'idle'; } }),
    ],
    whiskers: () => pick('whiskers', [
      [L('whiskers', 'Mrrrow.'), L('mote', "Who's a good cat? You are."), L('whiskers', 'Mrow!')],
      [L('n', 'Whiskers is cleaning a foreleg. The foreleg is serrated.'), L('mote', '...Good kitty.')],
      [L('mote', 'Whiskers, how long have we been together?'), L('whiskers', '...', { slow: true }), L('whiskers', 'Mrow.'), L('mote', 'Feels like forever, doesn\'t it.')],
      [L('whiskers', 'Mrrp.'), L('n', 'Whiskers headbutts your shin. It is surprisingly heavy.')],
    ]),
    maple: () => flags.emberRoad
      ? pick('maple2', [
        [L('maple', "Mote, dear. The road to the east. Was that there yesterday?"), L('mote', "I think it was always there. We just forgot it."), L('maple', "Forgot a whole road? Don't be silly, dear."), L('maple', "...I'm going to go and lie down.")],
        [L('maple', "If you go out that way, bring a scarf. And come back, dear. People who go out that way don't always come back the same.")],
      ])
      : pick('maple', [
        [L('maple', 'Mote, dear! Out for a walk?'), L('mote', 'Maple, how long have I lived in Brambleford?'), L('maple', 'Oh, since always, dear.'), L('maple', '...', { slow: true }), L('maple', 'Since always.'), L('maple', 'Isn\'t that a lovely hat.')],
        [L('maple', "Mind the mist, dear. Things that live in the mist forget that they're supposed to stay there.")],
        [L('maple', "My husband went into the mist once. Or was it my sister? One of them. Lovely person.")],
      ]),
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
    hettie: () => flags.emberRoad
      ? [L('hettie', "Road's back, I hear. The wind's coming from that way now. Smells like smoke."), L('hettie', 'Old smoke. The kind that\'s been waiting.'), L('hettie', 'Here. Take a sweetbun for the road.', { act: ctx.heal })]
      : pick('hettie', [
        [L('hettie', 'Mote! There you are. Sweetbun, fresh out of the oven.', { act: ctx.heal }), L('n', 'You feel warm all the way down.'), L('hettie', "Don't tell Maple, she thinks I put rosemary in everything.")],
        [L('hettie', 'Funny thing, that statue. Been in the square since before there was a square.', look(sq.x, sq.z)), L('hettie', 'Every spring we carve a name on the plaque, and every year it\'s worn off by autumn.'), L('hettie', "Big fellow, whoever he was. Maple says he saved the world. Bun's mum says he ended it."), L('hettie', "I say he's good for business. Folk like a statue.")],
        [L('hettie', 'Sweetbun?', { act: ctx.heal }), L('mote', "You're too kind, Hettie."), L('hettie', "Somebody has to be.")],
      ]),
    pudding: () => pick('pudding', [
      [L('pudding', 'Ahem!'), L('pudding', 'Mote! My dear fellow! Our most... habitual wizard!'), L('pudding', 'You received my correspondence? Splendid. Splendiferous.'),
        L('pudding', 'Lantern Night is the most venerable of our traditions.'), L('pudding', 'We have celebrated it every single year since'),
        L('pudding', '[pause][pause][pause].', { cam: 'close pudding push' }), L('pudding', 'Ahem! Since then. Rousing stuff.', {
          choices: [
            { text: "What's it for?", next: [L('pudding', 'What\'s it FOR? What is it FOR, he asks!'), L('pudding', 'It is for the lanterns, Mote. They are lit, and then they go up.'), L('pudding', 'And everyone looks at them and feels a terrible, wonderful'), L('pudding', '[pause]...', { cam: 'close pudding' }), L('pudding', 'Ahem. A terrible wonderful. That is the full tradition.')] },
            { text: 'Rousing stuff', next: [L('pudding', 'Isn\'t it! I wrote it myself. I think.')] },
          ] })],
      [L('pudding', 'Ahem. Page seven of the town register remains at large, Mote.'), L('pudding', 'A municipal catastrophe. A catastrophication.'), L('pudding', 'If you see it, it has names on it. Ours, I expect.')],
    ]),
    twins: () => pick('twins', [
      [L('clover', 'Hello Mote.', { cam: 'two clover pea' }), L('pea', 'Hello Mote.'), L('clover', "We've lost our—"), L('pea', '—sister.'), L('clover', "She's about this tall."), L('pea', 'She has our face.'),
        L('clover', 'Have you seen her?'), L('pea', "You'd know her. She's—"), L('clover', '—us.', { cam: 'close clover push', choices: [
          { text: "You've only ever been two.", next: [L('clover', "That's what—"), L('pea', '—everyone says.'), L('clover', "We'll keep—", { cam: 'two clover pea' }), L('pea', '—looking.')] },
          { text: "I'll keep an eye out.", next: [L('pea', 'Thank you Mote.'), L('clover', 'Thank you Mote.')] },
        ] })],
      [L('clover', 'Still—', { cam: 'two clover pea' }), L('pea', '—looking.'), L('clover', "If you find her, tell her we're—"), L('pea', '—here.')],
    ]),
    ida: () => pick('ida', [
      [L('ida', 'Ah. Good morning, Professor.'), L('ida', '[pause]', { cam: 'close ida push' }), L('ida', "Mote. Good morning, Mote. I'm sorry. I don't know why I said that."), L('ida', "I've been marking. It does things to one's head.", {
        choices: [
          { text: 'You teach runes?', next: [L('ida', "I try. They're beautiful things, runes. Very honest.", { cam: 'look school' }), L('ida', 'Draw one badly and it tells you so. Draw one well and it sings.'), L('ida', 'I used to be rather good. A long time ago.', { cam: 'close ida' }), L('ida', "I had a teacher who said I'd outdo him one day."), L('ida', "I can't for the life of me remember his face.", { cam: 'close ida push' })] },
          { text: 'You look tired.', next: [L('ida', '"You look tired, Ida." Comma before a name, Mote.'), L('ida', 'And yes. Thank you. I am.')] },
        ] })],
      [L('ida', 'Lesson four: a rune drawn twice is not twice as strong. It is twice as loud.'), L('ida', 'You knew that. [pause] Of course you knew that. Everyone knows that.')],
    ]),
    fen: () => pick('fen', [
      [L('fen', 'hm.'), L('fen', "you're the wizard."), L('fen', "don't scare the fish.", {
        choices: [
          { text: 'Catching anything?', next: [L('fen', 'no.'), L('fen', "there's nothing in this pond.", { cam: 'look pond' }), L('fen', 'i come anyway.'), L('mote', 'Why?'), L('fen', 'someone used to fish here with me.', { cam: 'close fen' }), L('fen', '[pause]'), L('fen', "don't know who. don't ask."), L('fen', "their rod's out there. middle of the water. been there years.", { cam: 'look pond push' }), L('fen', "i don't go on the water.")] },
          { text: 'Sorry.', next: [L('fen', "s'fine. they're not real anyway."), L('fen', 'joke.')] },
        ] })],
      [L('fen', '[pause]'), L('fen', 'still nothing.')],
    ]),
    wick: () => pick('wick', [
      [L('wick', '[pause]'), L('wick', 'Evening.', { choices: [
        { text: 'Why light the lamps so early?', next: [L('wick', 'Dark comes early.')] },
        { text: '(say nothing)', next: [L('n', 'You stand there together for a while. It is not uncomfortable.')] },
      ] })],
      [L('wick', '[pause]'), L('wick', 'Your cat.', { cam: 'close wick push' }), L('wick', 'Keep it off my lamps.'), L('whiskers', 'Mrow.')],
      [L('wick', '[pause]'), L('n', 'He nods. That seems to be the whole conversation.')],
    ]),
    board: () => [
      L('n', 'The Lost & Found board.', { cam: 'close board' }),
      L('n', 'LOST: one (1) sister. answers to "us". -C&P'),
      L('n', 'LOST: a pinch of something. -Hettie'),
      L('n', 'LOST: the middle of a song!!!!! -BUN'),
      L('n', 'LOST: page 7 of the town register. REWARD. -Mayor Pudding'),
      L('n', 'LOST: my name.', { cam: 'close board push', slow: true }),
      L('n', 'The last one is in your handwriting.'),
      L('n', "You don't remember writing it."),
    ],
    well: () => [
      L('n', 'You look down the well.', { cam: 'look well' }),
      L('n', "It's very deep. Deeper than wells usually are."),
      L('n', 'Something down there is very quiet on purpose.', { slow: true, cam: 'look well push' }),
    ],
    statue: () => [
      L('n', 'A stone wizard, tall as a house. His face has been worn perfectly smooth.'),
      L('n', 'The plaque reads:  V · · · · ·   H · · · · · · · E'),
      flags.emberRoad ? L('n', 'For a moment, the stone feels warm under your hand.', { slow: true }) : L('mote', 'Hm. Nice beard.'),
      L('n', 'There is a little stone cat at his feet.'),
      L('whiskers', '...', { slow: true }),
    ],
    empty: () => pick('empty', [
      [L('n', 'The door is locked. From the inside.'), L('n', 'Nobody has lived here for as long as anyone can remember.'), L('mote', '...Then who locked it?')],
      [L('n', 'The door is still locked.'), L('n', 'Something on the other side shifts its weight.', { slow: true })],
      [L('n', 'Locked.')],
    ]),
    // ---- inside the houses. Every one is far too big for itself.
    enter_mote: () => [
      L('n', 'Home. It smells of ink and dried lavender.', { cam: 'follow mote' }),
      L('n', 'The hall goes back a long way.', { cam: 'look mote_farDoor slow' }),
      L('n', 'A long, long way.', { cam: 'look mote_farDoor push slow' }),
      L('mote', 'It always has!', { cam: 'close mote' }),
      L('mote', '[pause]...Hasn\'t it?'),
    ],
    enter_maple: () => [
      L('n', "Maple's cottage. From the lane it's about the size of a garden shed.", { cam: 'follow mote' }),
      L('n', 'In here it has a hallway.', { cam: 'look maple_stairs slow' }),
      L('n', 'And stairs.', { cam: 'look maple_stairs push slow' }),
      L('mote', 'Cosy!', { cam: 'close mote' }),
    ],
    enter_bakery: () => [
      L('n', 'It smells of warm bread, and of something underneath the bread.', { cam: 'follow mote' }),
      L('n', 'The shelves go back further than the street does.', { cam: 'look bakery_oven slow' }),
      L('n', '{tk} {tk} {tk}', { cam: 'look bakery_oven push slow' }),
      L('mote', 'Hettie must do a lot of business.', { cam: 'close mote' }),
    ],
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
    mote_catbed: () => [L('n', "Whiskers' cushion."), L('n', 'The dent in it is the shape of something much longer than a cat.', { cam: 'look mote_catbed push' })],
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
  const onEnter = (id) => { const seen = flags.seenRoom || (flags.seenRoom = {}); if (!seen[id] && SCRIPTS[`enter_${id}`]) { seen[id] = true; talk(`enter_${id}`); } };
  const act = (t) => (t.door ? ctx.enterRoom(t.door) : talk(t.id));

  // ---- talk button
  const btn = document.createElement('div');
  btn.id = 'talk'; btn.className = 'hidden';
  document.getElementById('hud').appendChild(btn);
  let near = null;
  btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (near) act(near); });
  addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat && near && state.mode === 'play' && !dlg.active) act(near); });

  let speakerId = null;
  function talk(id, after) {
    if (dlg.active) return;
    ctx.stopInput();
    state.mode = 'dialogue';
    speakerId = id;
    btn.classList.add('hidden');
    const lines = SCRIPTS[id]();
    const partner = ({ twins: 'clover', intro: 'whiskers', afterShard: 'whiskers' })[id] || id;
    sceneCam.start(partner);
    let shot = null;
    dlg.run(lines, () => { state.mode = 'play'; speakerId = null; sceneCam.stop(); cat.mood = 'idle'; if (after) after(); ctx.saveGame(); }, (line) => {
      const n = npcs[line.who]; if (n) n.v.talk = Math.min(2.5, line.text.length / 30 + 0.4);
      // the shot: the line's own direction, else frame whoever's speaking with Mote
      if (line.cam) shot = line.cam;
      else if (line.who !== 'mote' && line.who !== 'n' && (npcs[line.who] || line.who === 'whiskers')) shot = !shot || shot.startsWith('two') ? `two ${line.who} mote` : `close ${line.who}`;
      else if (!shot) shot = npcs[partner] || partner === 'whiskers' ? `two ${partner} mote` : (!state.indoor && PLACES()[partner]) || targets.some(t => t.id === partner && t.room) ? `look ${partner}` : 'close mote';
      sceneCam.set(shot);
    });
  }

  const tmp = new THREE.Vector3();
  function speakerPos(id) {
    if (id === 'whiskers') return cat.pos;
    if (npcs[id]) return npcs[id].pos;
    const t = targets.find(t => t.id === id); return t ? t.at() : player.pos;
  }

  // ---- per-frame
  let smokeT = 0;
  function update(dt, time) {
    if (state.indoor) return updateIndoor(dt);
    // Whiskers: trot after Mote, a little behind and to the left
    const f = player.facing, bx = Math.sin(f), bz = Math.cos(f);
    let tx = player.pos.x - bx * 1.6 - bz * 1.3, tz = player.pos.z - bz * 1.6 + bx * 1.3;
    if (state.mode === 'dialogue') { tx = player.pos.x - bz * 1.6 + bx * 0.6; tz = player.pos.z + bx * 1.6 + bz * 0.6; }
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
      if (id === 'wick' && speakerId !== 'wick' && pd > 3.2) { // Wick walks from lamp to lamp round the square
        const a = n.lamp * Math.PI / 2 + Math.PI / 4, tx = sq.x + Math.cos(a) * (sq.r + 1.8), tz = sq.z + Math.sin(a) * (sq.r + 1.8);
        const dx = tx - n.pos.x, dz = tz - n.pos.z, dd = Math.hypot(dx, dz);
        if (dd > 0.2) { n.pos.x += dx / dd * Math.min(dd, dt * 1.3); n.pos.z += dz / dd * Math.min(dd, dt * 1.3); n.yaw = Math.atan2(dx, dz); walking = true; }
        else { n.yaw = Math.atan2(sq.x + Math.cos(a) * (sq.r + 0.8) - n.pos.x, sq.z + Math.sin(a) * (sq.r + 0.8) - n.pos.z); if ((n.wait -= dt) <= 0) { n.lamp = (n.lamp + 1) % 4; n.wait = 7; } }
      } else if (id === 'bun' && speakerId !== 'bun' && pd > 3.5) { // Bun runs laps around the statue
        n.orbit += dt * 0.55;
        n.pos.set(sq.x + Math.cos(n.orbit) * 3.6, 0, sq.z + Math.sin(n.orbit) * 3.6);
        n.yaw = Math.atan2(-Math.sin(n.orbit), Math.cos(n.orbit));
      } else if (pd < 7 || speakerId === id) n.yaw = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
      else n.yaw = Math.atan2(sq.x - n.pos.x, sq.z - n.pos.z);
      n.pos.y = groundAt(n.pos.x, n.pos.z);
      n.v.group.position.copy(n.pos);
      let dr2 = n.yaw - n.v.group.rotation.y; dr2 = Math.atan2(Math.sin(dr2), Math.cos(dr2));
      n.v.group.rotation.y += dr2 * Math.min(1, dt * 6);
      animVillager(n.v, dt, time, 0, walking ? 0.5 : id === 'bun' && speakerId !== 'bun' && pd > 3.5 ? 1 : 0);
    }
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

    pickNear();
    // Mote turns to whoever he's talking to
    if (dlg.active && speakerId) { const sp2 = speakerPos(speakerId); if (sp2 !== player.pos) player.facing = Math.atan2(sp2.x - player.pos.x, sp2.z - player.pos.z); }
    dlg.update(dt);
  }
  function updateIndoor(dt) {
    pickNear();
    if (dlg.active && speakerId) { const sp2 = speakerPos(speakerId); if (sp2 !== player.pos) player.facing = Math.atan2(sp2.x - player.pos.x, sp2.z - player.pos.z); }
    dlg.update(dt);
  }
  // nearest thing to talk to, in whichever place Mote is
  function pickNear() {
    near = null;
    if (state.mode === 'play' && !player.dead) {
      let best = 1e9;
      for (const t of targets) {
        if ((t.room || null) !== (state.indoor || null)) continue;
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
    update, colliders, cat, npcs, talk, sceneCam, doorOut, onEnter, makePortraits, dialogue: dlg, portraits, statue: { position: statuePos }, marble, setTier,
    collide: (pos, r) => collideBoxes(colliders, pos, r),
    get near() { return near; },
  };
}
