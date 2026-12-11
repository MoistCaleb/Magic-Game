import * as THREE from 'three';
import { makeVillager, makeCottage, animVillager } from './characters.js';

// The Old Road: halfway along, The Last Lantern, an inn whose lantern has never been lit,
// and the travellers resting in its yard, who all seem to have met Mote before.
// Further on, in the Drizzlemere, a bridge that goes out over a gully and into the mist,
// and a very cheerful toll-keeper who says Mote owes him. He keeps a ledger.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ball = new THREE.SphereGeometry(1, 16, 12);

export function createOldRoad(ctx) {
  const { scene, K, groundAt, player, state, flags, quests, P, PAL, GEO, L } = ctx;
  const root = new THREE.Group(); scene.add(root);
  const colliders = ctx.colliders;
  const I = GEO.inn, T = GEO.toll;
  const gy = (x, z) => groundAt(x, z);

  // ---- The Last Lantern
  const innRot = Math.PI; // its door faces the road, to the south
  const inn = makeCottage(K, { x: I.x, z: I.z + 2, rot: innRot, w: 8.5, d: 5.4, wallH: 3.4, roofH: 2.8, wall: 0xe6d3b0, roof: 0x4f4466, shutter: 0x6a8a5a, door: 0x5a3a28 });
  inn.group.position.set(I.x, gy(I.x, I.z + 2), I.z + 2); inn.group.rotation.y = innRot; root.add(inn.group);
  colliders.push(inn.collider);
  const doorAt = V(I.x + 8.5 * 0.18, 0, I.z + 2 - 5.4 / 2 - 0.6); doorAt.y = gy(doorAt.x, doorAt.z); // makeCottage's door is at -w*0.18, mirrored by the turn
  const wood = K.toon(0x6a4630, 0.12), dark = K.toon(0x3a2a22, 0.1), iron = K.toon(0x2a2630, 0.15);
  // the sign: a post, an arm, and the lantern hanging off it
  const signP = V(I.x - 5.4, 0, I.z - 2.2); signP.y = gy(signP.x, signP.z);
  const sign = new THREE.Group(); sign.position.copy(signP); root.add(sign);
  sign.add(K.box(0.22, 3.6, 0.22, wood, 0, 1.8, 0, 0.04), K.box(1.6, 0.16, 0.16, wood, 0.7, 3.4, 0, 0.03));
  const board = K.box(1.3, 0.55, 0.08, K.toon(0x2f4a3a, 0.15), 0.7, 2.75, 0, 0.03); sign.add(board);
  const lanternG = new THREE.Group(); lanternG.position.set(1.35, 3.0, 0); sign.add(lanternG);
  lanternG.add(K.box(0.36, 0.06, 0.36, iron, 0, 0.32, 0, 0.02), K.box(0.4, 0.06, 0.4, iron, 0, -0.26, 0, 0.02));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lanternG.add(K.box(0.04, 0.56, 0.04, iron, sx * 0.17, 0.03, sz * 0.17, 0));
  const glassOff = new THREE.MeshBasicMaterial({ color: 0x2a2a36, transparent: true, opacity: 0.85 });
  const glassOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 0.9) });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), flags.innLit ? glassOn : glassOff); glass.position.y = 0.03; lanternG.add(glass);
  colliders.push({ x: signP.x, z: signP.z, rot: 0, hw: 0.2, hd: 0.2 });
  // the yard: two tables, a fire, barrels
  const TABLES = [V(I.x - 2.6, 0, I.z - 5.2), V(I.x + 3.2, 0, I.z - 5.6)];
  for (const t of TABLES) {
    const g = new THREE.Group(); g.position.set(t.x, gy(t.x, t.z), t.z); root.add(g);
    g.add(K.box(2.0, 0.12, 0.9, wood, 0, 0.8, 0, 0.04));
    for (const sx of [-1, 1]) g.add(K.box(0.12, 0.8, 0.7, dark, sx * 0.8, 0.4, 0, 0.03));
    for (const sz of [-1, 1]) g.add(K.box(1.9, 0.1, 0.32, wood, 0, 0.45, sz * 0.75, 0.03));
    g.add(K.mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.2, 8), K.toon(0xc8a86a, 0.3), 0.4, 0.96, 0.1));
    colliders.push({ x: t.x, z: t.z, rot: 0, hw: 1.0, hd: 0.5, top: 1.1 });
  }
  const fireAt = V(I.x + 0.4, 0, I.z - 9.5); fireAt.y = gy(fireAt.x, fireAt.z);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; root.add(K.mesh(new THREE.DodecahedronGeometry(0.22), K.toon(0x6a6478, 0.12), fireAt.x + Math.cos(a) * 0.75, fireAt.y + 0.08, fireAt.z + Math.sin(a) * 0.75)); }
  for (let i = 0; i < 3; i++) { const l = K.box(0.9, 0.14, 0.14, dark, fireAt.x, fireAt.y + 0.15, fireAt.z, 0.02); l.rotation.y = i * 1.05; root.add(l); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 8).translate(0, 0.45, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.4, 0.35) })); flame.position.copy(fireAt).setY(fireAt.y + 0.15); root.add(flame);
  colliders.push({ x: fireAt.x, z: fireAt.z, rot: 0, hw: 0.7, hd: 0.7, top: 1.0 });
  for (const [dx, dz] of [[4.6, -1.4], [5.2, -0.6], [-4.4, -1.2]]) { const b = K.mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.95, 12), wood, I.x + dx, gy(I.x + dx, I.z + dz) + 0.47, I.z + dz); root.add(b); colliders.push({ x: I.x + dx, z: I.z + dz, rot: 0, hw: 0.4, hd: 0.4, top: 1.0 }); }

  // ---- the people in the yard
  const npcs = {};
  function person(id, o, at, yaw, { sit = 0, h = 1.5 } = {}) {
    const v = makeVillager(K, o); const pos = V(at.x, 0, at.z); pos.y = gy(pos.x, pos.z);
    v.group.position.copy(pos).setY(pos.y - sit); v.group.rotation.y = yaw; root.add(v.group);
    npcs[id] = { v, pos, yaw, sit, h };
    ctx.addTarget({ id, at: () => pos, r: 2.3, label: 'TALK' });
    if (!sit) colliders.push({ x: pos.x, z: pos.z, rot: 0, hw: 0.4, hd: 0.4, top: 1.0 });
    return v;
  }
  // Marrow keeps the inn. She is polishing the same mug she was polishing last time.
  const marrow = person('marrow', { outfit: 0x6e4a7a, hair: 0x4a3030, trim: 0xe8d8c0, style: 'kerchief', scale: 1.15 }, V(doorAt.x - 1.2, 0, doorAt.z - 0.4), 0);
  marrow.x.mug = K.mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.2, 8), K.toon(0xc8a86a, 0.3), 0, 0.55, 0.38); marrow.rig.add(marrow.x.mug);
  marrow.hands[0].position.set(-0.16, 0.52, 0.4); marrow.hands[1].position.set(0.16, 0.6, 0.4);
  // Pell the peddler, with everything he owns on his back
  const pell = person('pell', { outfit: 0x4a6a54, hair: 0xb8743a, scale: 1.12 }, V(TABLES[0].x, 0, TABLES[0].z - 0.75), 0, { sit: 0.36, h: 1.4 });
  { const pack = K.box(0.7, 0.9, 0.42, K.toon(0x8a6a4a, 0.15), 0, 0.75, -0.48, 0.04); pell.rig.add(pack);
    const pot = K.mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.2, 10), iron, 0.3, 1.25, -0.5); pell.rig.add(pot);
    const roll = K.mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8), K.toon(0xc85a4a, 0.2), 0, 1.25, -0.5); roll.rotation.z = Math.PI / 2; pell.rig.add(roll); }
  // Old Brannock, walking to see the crater
  const bran = person('brannock', { outfit: 0x8a8070, hair: 0xe6e2da, eyes: 'arc', prop: 'cane', scale: 1.18 }, V(fireAt.x - 1.8, 0, fireAt.z + 0.6), Math.PI / 2 + 0.3, { h: 1.6 });
  // Juniper, nine, who has drawn everyone she's met on her map
  const juni = person('juniper', { outfit: 0xd0704a, hair: 0x3a2418, style: 'pigtails', scale: 0.9 }, V(fireAt.x + 1.6, 0, fireAt.z + 0.9), -Math.PI / 2 - 0.4, { h: 1.15 });
  { const map = K.box(0.55, 0.4, 0.02, K.toon(0xf0e2bc, 0.3), 0, 0.6, 0.42, 0.02); map.rotation.x = -0.5; juni.rig.add(map); juni.hands[0].position.set(-0.26, 0.55, 0.42); juni.hands[1].position.set(0.26, 0.55, 0.42); }
  ctx.addTarget({ id: 'innDoor', at: () => doorAt, r: 1.6, label: 'KNOCK' });
  ctx.addTarget({ id: 'innLantern', at: () => signP, r: 2.2, label: 'LIGHT', when: () => (flags.runes || []).includes('light') && !flags.innLit });

  // ---- the bridge to nowhere
  const deckM = K.toon(0x7a5a3a, 0.12), railM = K.toon(0x5a3e2a, 0.12);
  const B0 = V(T.x, 0, T.z + 11), B1 = V(T.x, 0, T.z - 22); // from the roadside, south, and into the mist
  const deckY = gy(B0.x, B0.z) + 0.05;
  const bridge = new THREE.Group(); root.add(bridge);
  for (let z = B0.z, i = 0; z > B1.z; z -= 0.55, i++) {
    const end = z - B1.z < 4; if (end && (i % 3 === 1)) continue; // it frays at the far end
    const p = K.box(2.6 + (i % 2) * 0.12, 0.12, 0.45, deckM, B0.x + (i % 3 - 1) * 0.04, deckY, z, 0.02); p.rotation.y = (i % 5 - 2) * 0.015; if (end) p.rotation.z = (i % 2 ? 1 : -1) * 0.12; bridge.add(p);
  }
  for (let z = B0.z; z > B1.z + 3; z -= 3) for (const s of [-1, 1]) {
    bridge.add(K.box(0.14, 1.0, 0.14, railM, B0.x + s * 1.35, deckY + 0.5, z, 0.02));
    const pile = K.box(0.2, deckY - gy(B0.x + s * 1.2, z) + 0.2, 0.2, railM, B0.x + s * 1.2, (deckY + gy(B0.x + s * 1.2, z)) / 2, z, 0.02); bridge.add(pile);
  }
  for (const s of [-1, 1]) { const r = K.box(0.08, 0.08, B0.z - B1.z - 3, railM, B0.x + s * 1.35, deckY + 0.95, (B0.z + B1.z + 3) / 2, 0.02); bridge.add(r); }
  // the toll gate, a striped pole across the bridge's mouth
  const gate = new THREE.Group(); gate.position.set(B0.x + 1.6, deckY, B0.z + 0.3); root.add(gate);
  gate.add(K.box(0.3, 1.1, 0.3, railM, 0, 0.55, 0, 0.03));
  const pole = new THREE.Group(); pole.position.y = 1.0; gate.add(pole);
  for (let i = 0; i < 6; i++) pole.add(K.box(0.55, 0.12, 0.12, K.toon(i % 2 ? 0xf2efe6 : 0xd04a4a, 0.2), -0.3 - i * 0.55, 0, 0, 0.02));
  if (flags.tollDone) pole.rotation.z = -1.3;
  // walking on the deck: the bridge holds you up over the gully
  function deckAt(x, z) {
    if (Math.abs(x - B0.x) > 1.4 || z > B0.z + 0.3 || z < B1.z) return -Infinity;
    return deckY + 0.06;
  }
  // the deck has rails: you can't walk off the side
  function block(pos, ox, oz) {
    if (oz <= B0.z + 0.2 && oz >= B1.z && Math.abs(ox - B0.x) < 1.4 && Math.abs(pos.x - B0.x) > 1.2) pos.x = ox;
    if (!flags.tollDone && !fight && Math.abs(pos.x - B0.x) < 1.4 && pos.z < B0.z && oz >= B0.z) pos.z = oz; // the gate's down
  }

  // ---- the toll-keeper: a round, delighted toad in a waistcoat, with a bell and a ledger
  function makeToad() {
    const g = new THREE.Group(), rig = new THREE.Group(); g.add(rig);
    const skin = K.toon(0x8aa858, 0.2), belly = K.toon(0xe8e0b0, 0.25), vest = K.toon(0x6a3a7a, 0.18), brass = K.toon(0xe0b04a, 0.35);
    const body = K.mesh(ball, skin, 0, 0.95, 0); body.scale.set(1.1, 0.9, 1.0); rig.add(body);
    const bel = K.mesh(ball, belly, 0, 0.85, 0.42); bel.scale.set(0.8, 0.65, 0.6); rig.add(bel);
    const vst = K.mesh(new THREE.SphereGeometry(1, 16, 10, -Math.PI * 0.75, Math.PI * 1.5, Math.PI * 0.35, Math.PI * 0.5), vest, 0, 0.95, 0); vst.scale.set(1.13, 0.93, 1.03); vst.rotation.y = Math.PI; rig.add(vst);
    const buttons = []; for (let i = 0; i < 3; i++) { const b = K.mesh(new THREE.SphereGeometry(0.07, 8, 6), brass, 0.36, 1.15 - i * 0.22, 0.82 - i * 0.03, false); rig.add(b); buttons.push(b); }
    const head = new THREE.Group(); head.position.set(0, 1.6, 0.15); rig.add(head);
    const hd = K.mesh(ball, skin); hd.scale.set(0.9, 0.55, 0.75); head.add(hd);
    const eyes = [];
    for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(0.42 * s, 0.38, 0.2); head.add(e); const eg = K.mesh(ball, skin); eg.scale.setScalar(0.24); e.add(eg);
      const eb = new THREE.Mesh(ball, K.basic(0x241640)); eb.scale.set(0.13, 0.15, 0.08); eb.position.set(0, 0.03, 0.18); e.add(eb);
      const hi = new THREE.Mesh(ball, K.basic(0xffffff)); hi.scale.setScalar(0.04); hi.position.set(0.04 * s, 0.08, 0.25); e.add(hi); eyes.push(e); }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 5, 20, Math.PI), K.basic(0x3a2030)); smile.rotation.z = Math.PI; smile.position.set(0, 0.0, 0.62); smile.scale.y = 0.55; head.add(smile);
    for (const s of [-1, 1]) { const bl = new THREE.Mesh(ball, K.basic(0xff9aa8)); bl.scale.set(0.12, 0.06, 0.04); bl.position.set(0.55 * s, -0.02, 0.5); head.add(bl); }
    // a toll-keeper's peaked cap
    const cap = new THREE.Group(); cap.position.set(0, 0.5, -0.05); head.add(cap);
    cap.add(K.mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.28, 16), K.toon(0x2a3050, 0.15), 0, 0.12, 0));
    const peak = K.mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16, 1, false, -Math.PI / 2, Math.PI), K.toon(0x1a1e30, 0.15), 0, 0, 0.12); cap.add(peak);
    cap.add(K.mesh(new THREE.SphereGeometry(0.07, 8, 6), brass, 0, 0.14, 0.44, false));
    // the tongue, rolled up until it isn't
    const tongue = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2), K.toon(0xe0607a, 0.25)); tongue.position.set(0, -0.05, 0.5); tongue.scale.z = 0.01; head.add(tongue);
    // hands: a bell in one, the ledger in the other
    const hands = [-1, 1].map(s => { const h = K.mesh(ball, skin, 0.95 * s, 0.9, 0.35); h.scale.setScalar(0.2); rig.add(h); return h; });
    const bell = new THREE.Group(); bell.position.set(1.0, 0.75, 0.4); rig.add(bell);
    bell.add(K.mesh(new THREE.ConeGeometry(0.2, 0.3, 12, 1, true), brass, 0, -0.1, 0), K.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.25, 6), wood, 0, 0.15, 0));
    const ledger = new THREE.Group(); ledger.position.set(-1.0, 0.8, 0.4); ledger.rotation.z = 0.3; rig.add(ledger);
    ledger.add(K.box(0.5, 0.65, 0.12, K.toon(0x7a2a2a, 0.15), 0, 0, 0, 0.02), K.box(0.44, 0.6, 0.13, K.toon(0xf0e6c8, 0.3), 0.02, 0, 0, 0));
    // big feet
    for (const s of [-1, 1]) { const f = K.mesh(ball, skin, 0.5 * s, 0.1, 0.35); f.scale.set(0.35, 0.14, 0.5); rig.add(f); }
    return { group: g, rig, head, eyes, smile, tongue, hands, bell, ledger, cap, buttons };
  }
  const toad = makeToad();
  const tollHome = V(B0.x - 2.8, 0, B0.z + 1.6); tollHome.y = gy(tollHome.x, tollHome.z);
  toad.group.position.copy(tollHome); toad.group.rotation.y = Math.PI * 0.85; toad.group.scale.setScalar(1.4); root.add(toad.group);
  ctx.addTarget({ id: 'tollkeeper', at: () => toad.group.position, r: 3, label: 'TALK', when: () => !fight });
  const ledgerAt = V(B0.x - 1.2, 0, B0.z + 2.6); ledgerAt.y = gy(ledgerAt.x, ledgerAt.z);
  const dropped = new THREE.Group(); dropped.position.copy(ledgerAt).setY(ledgerAt.y + 0.06); dropped.rotation.y = 0.6; root.add(dropped);
  dropped.add(K.box(0.6, 0.08, 0.45, K.toon(0x7a2a2a, 0.15), 0, 0, 0, 0.02), K.box(0.56, 0.09, 0.4, K.toon(0xf0e6c8, 0.3), 0, 0.01, 0, 0));
  dropped.visible = !!flags.tollWon && !flags.tollDone;
  ctx.addTarget({ id: 'ledger', at: () => ledgerAt, r: 1.8, label: 'READ', when: () => !!flags.tollWon && !flags.tollDone, run: () => ctx.talk('ledger', () => {
    if (flags.tollDone && !(flags.spells || []).includes('chain')) ctx.trace?.({ title: 'A ZIGZAG', rune: 'zigzag', color: '#f4eaff' }, () => { ctx.learnSpell?.('chain'); ctx.talk('ledgerStorm'); });
  }) });

  // ---- the fight
  let fight = null, boss = null;
  const hpEl = document.createElement('div');
  hpEl.style.cssText = 'position:fixed;left:50%;top:max(54px,calc(env(safe-area-inset-top) + 44px));transform:translateX(-50%);width:min(50vw,400px);z-index:5;pointer-events:none;font:700 12px/1 system-ui;letter-spacing:.3em;color:#e8f0c0;text-align:center;text-shadow:0 0 8px #6a8a3a;display:none';
  hpEl.innerHTML = '<div>THE TOLL-KEEPER</div><div style="margin-top:6px;height:8px;border-radius:5px;background:rgba(20,20,10,.6);overflow:hidden;box-shadow:0 0 0 1px rgba(220,240,160,.35)"><i style="display:block;height:100%;width:100%;background:linear-gradient(90deg,#7aa83a,#e0d060)"></i></div>';
  document.body.appendChild(hpEl);
  const fill = hpEl.querySelector('i');
  const barkEl = document.createElement('div');
  barkEl.style.cssText = 'position:fixed;left:50%;top:28%;transform:translateX(-50%);z-index:5;pointer-events:none;font:600 italic 18px/1.3 system-ui;color:#f0f6d0;text-shadow:0 2px 10px #000,0 0 14px #6a8a2a;text-align:center;max-width:80vw;opacity:0;transition:opacity .4s';
  document.body.appendChild(barkEl);
  let barkT = 0; const bark = (t, d = 2.6) => { barkEl.textContent = t; barkEl.style.opacity = '1'; barkT = d; };
  const BARKS = {
    1: ['Toll! Toll! Everybody pays!', 'Just a little one! A birthday! A smell!', "You've paid before! I wrote it down!", 'Nobody crosses for free!'],
    2: ['OVERDUE! OVERDUE!', 'I have a LEDGER, you know!', "Where's it all GONE, Mote? What did you DO with it?", 'Pay up, pay up, pay UP!'],
  };
  const runs = []; const after = (step, done) => runs.push({ step, done });
  const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.4, 0.6), transparent: true, opacity: 0.6, depthWrite: false });
  function telegraph(p, r, dur) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.88, r, 36).rotateX(-Math.PI / 2), ringM.clone()); m.position.set(p.x, gy(p.x, p.z) + 0.15, p.z); root.add(m);
    let t = 0; after((dt) => { t += dt; m.material.opacity = 0.25 + 0.45 * Math.abs(Math.sin(t * 9)); return t < dur; }, () => { root.remove(m); m.geometry.dispose(); });
  }
  const lineM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.8, 1.2), transparent: true, opacity: 0.5, depthWrite: false });
  const lineMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2), lineM); lineMesh.visible = false; root.add(lineMesh);
  const coinGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.05, 10), coinM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.0, 0.6) });
  function coin(from, to, Tt) {
    const g = 18, mesh = new THREE.Mesh(coinGeo, coinM); mesh.position.copy(from);
    const vel = V((to.x - from.x) / Tt, ((to.y - from.y) + 0.5 * g * Tt * Tt) / Tt, (to.z - from.z) / Tt);
    ctx.addProjectile({ mesh, pos: mesh.position, vel, life: Tt + 1, radius: 0.35, enemy: true, dmg: 9,
      steer(dt) { this.vel.y -= g * dt; this.mesh.rotation.x += dt * 12; },
      trail() { if (Math.random() < 0.4) P.spawn(this.pos.x, this.pos.y, this.pos.z, 0, 0.3, 0, 2.6, 2.0, 0.6, 0.2, 0.3); },
      onGround() { P.burst(this.pos, 10, 4, [[2.6, 2, 0.6], [2, 1.5, 0.4]], 0.25, 0.4, { up: 2 }); if (Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < 1.2) ctx.hurtPlayer(9, this.pos); } });
  }

  function startFight() {
    for (const o of ctx.enemies) if (!o.dead) { o.dead = true; scene.remove(o.mesh); }
    const mat = new THREE.MeshBasicMaterial();
    boss = {
      boss: api, type: 'boss', T: { pal: PAL.arcane, eye: [2, 2.6, 0.6], score: 400, dmg: 12, y: 0, radius: 1.8 },
      mesh: toad.group, body: toad.rig, mat, shell: new THREE.Object3D(), pos: toad.group.position, vel: V(0, 0, 0),
      hp: 750, maxHp: 750, radius: 1.8, speed: 0, flash: 0, frozen: 0, slow: 0, dead: false, spawnT: 1, hitCd: 0, burnT: 0,
      aggro: true, home: { x: tollHome.x, z: tollHome.z }, anim() {}, size: 1, baseEmi: new THREE.Color(), species: 'toll', sp: {}, name: 'The Toll-Keeper',
    };
    ctx.enemies.push(boss);
    fight = { phase: 1, mode: 'idle', modeT: 0, act: 1.2, bellT: 6, barkT: 3, from: V(), to: V(), dir: V(), stagger: 0 };
    state.boss = true; hpEl.style.display = 'block'; fill.style.width = '100%';
    bark(BARKS[1][0], 3);
  }
  const tv = V(), tv2 = V();
  function tick(e, dt, time) {
    const f = fight, k = toad;
    e.flash -= dt; e.frozen -= dt;
    const frac = e.hp / e.maxHp;
    if (f.phase === 1 && frac < 0.5) { // the buttons go, the ledger falls open, and he is not cheerful any more
      f.phase = 2; f.stagger = 1.2; bark(BARKS[2][0], 3); f.barkT = 6; ctx.shake(0.8);
      for (const b of k.buttons) { const p = b.getWorldPosition(V()); P.burst(p, 8, 5, [[2.6, 2, 0.6]], 0.2, 0.5, { up: 3 }); b.visible = false; }
      for (let i = 0; i < 40; i++) P.spawn(e.pos.x, e.pos.y + 1.2, e.pos.z, (Math.random() - .5) * 6, 2 + Math.random() * 3, (Math.random() - .5) * 6, 2.4, 2.3, 2.0, 0.22, 1.6, { drag: 1.5 }); // pages
      k.smile.scale.y = -0.4; k.ledger.rotation.z = -0.9;
    }
    if (f.stagger > 0) { f.stagger -= dt; k.rig.rotation.z = Math.sin(time * 30) * 0.08; e.pos.y = gy(e.pos.x, e.pos.z); fill.style.width = `${Math.max(0, frac) * 100}%`; return; }
    k.rig.rotation.z = 0;
    if ((f.barkT -= dt) <= 0) { f.barkT = 6 + Math.random() * 4; const B = BARKS[f.phase]; bark(B[(Math.random() * B.length) | 0]); }
    const to = tv.subVectors(player.pos, e.pos).setY(0), dist = to.length(); to.normalize();
    let face = Math.atan2(to.x, to.z), dr = face - k.group.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    if (f.mode !== 'tongue') k.group.rotation.y += dr * Math.min(1, dt * 5);
    const fast = f.phase === 2 ? 1.4 : 1;
    let y = gy(e.pos.x, e.pos.z);
    f.modeT += dt;
    if (f.mode === 'idle') {
      k.rig.scale.set(1, 1 + Math.sin(time * 6) * 0.04, 1);
      if ((f.bellT -= dt * fast) <= 0) { f.bellT = 9; f.mode = 'bell'; f.modeT = 0; }
      else if ((f.act -= dt * fast) <= 0) {
        f.act = 1.1; f.modeT = 0;
        if (dist > 4 && dist < 13 && Math.random() < 0.55) { f.mode = 'tongue'; f.dir.copy(to); }
        else if (f.phase === 2 && Math.random() < 0.35) { f.mode = 'coins'; }
        else { f.mode = 'hop'; f.from.copy(e.pos); f.to.copy(e.pos).addScaledVector(to, Math.min(dist - 1, 6)); telegraph(f.to, 2.8, 0.8 / fast); }
      }
    } else if (f.mode === 'hop') {
      const u = Math.min(1, f.modeT * fast / 0.8);
      e.pos.x = f.from.x + (f.to.x - f.from.x) * u; e.pos.z = f.from.z + (f.to.z - f.from.z) * u;
      y = gy(e.pos.x, e.pos.z) + Math.sin(u * Math.PI) * 3;
      k.rig.scale.set(1 - Math.sin(u * Math.PI) * 0.1, 1 + Math.sin(u * Math.PI) * 0.2, 1);
      if (u >= 1) { f.mode = 'idle'; ctx.shake(0.5); ctx.shockwave(e.pos, 2.8, new THREE.Color(1.6, 2.2, 0.6), 0.35); P.burst(tv2.copy(e.pos).setY(y + 0.2), 30, 6, [[1.4, 1.2, 0.8], [1, 0.9, 0.6]], 0.4, 0.6, { up: 2 }); if (Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z) < 2.8) ctx.hurtPlayer(14, e.pos); }
    } else if (f.mode === 'tongue') {
      // a long pink line on the ground, then the tongue down it; it pulls you in
      const wind = 0.7 / fast, len = 13;
      lineMesh.visible = f.modeT < wind; lineMesh.position.set(e.pos.x, gy(e.pos.x, e.pos.z) + 0.12, e.pos.z); lineMesh.rotation.y = Math.atan2(f.dir.x, f.dir.z); lineMesh.scale.set(1, 1, len); lineM.opacity = 0.25 + 0.4 * Math.abs(Math.sin(f.modeT * 14));
      k.group.rotation.y = Math.atan2(f.dir.x, f.dir.z);
      if (f.modeT >= wind) {
        const u = Math.min(1, (f.modeT - wind) / 0.35), out = u < 0.5 ? u * 2 : 2 - u * 2;
        k.tongue.scale.z = Math.max(0.01, out * len / 1.15 / 1.6);
        if (!f.hit && out > 0.3) { // along the line?
          const px = player.pos.x - e.pos.x, pz = player.pos.z - e.pos.z, along = px * f.dir.x + pz * f.dir.z, side = Math.abs(px * f.dir.z - pz * f.dir.x);
          if (along > 0 && along < len * out && side < 0.9) { f.hit = true; ctx.hurtPlayer(14); player.vel.addScaledVector(f.dir, -16); }
        }
        if (u >= 1) { f.mode = 'idle'; f.hit = false; k.tongue.scale.z = 0.01; }
      }
    } else if (f.mode === 'bell') {
      k.bell.rotation.z = Math.sin(f.modeT * 30) * 0.6;
      if (f.modeT > 0.2 && !f.rang) { f.rang = true; ctx.sfx?.('chime'); ctx.shockwave(e.pos, 5, new THREE.Color(2.4, 2.2, 0.8), 0.6, 1.5); bark(f.phase === 2 ? 'Collectors! COLLECTORS!' : 'Ding ding! Collectors, please!');
        const n = f.phase === 2 ? 3 : 2; for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2; const c = ctx.spawn('grunt', e.pos.x + Math.cos(a) * 5, e.pos.z + Math.sin(a) * 5); if (c) { c.aggro = true; c.spawnT = 0; } } }
      if (f.modeT > 1) { f.mode = 'idle'; f.rang = false; k.bell.rotation.z = 0; }
    } else if (f.mode === 'coins') {
      k.rig.scale.set(1.1, 0.9, 1.1);
      if (f.modeT > 0.4 && !f.threw) { f.threw = true; for (let i = 0; i < 7; i++) { const tgt = tv2.set(player.pos.x + (Math.random() - .5) * 5, 0, player.pos.z + (Math.random() - .5) * 5); tgt.y = gy(tgt.x, tgt.z); coin(V(e.pos.x, e.pos.y + 1.6, e.pos.z), tgt.clone(), 0.8 + Math.random() * 0.5); } }
      if (f.modeT > 1) { f.mode = 'idle'; f.threw = false; }
    }
    // stay near the bridge
    const dx = e.pos.x - tollHome.x, dz = e.pos.z - tollHome.z, d = Math.hypot(dx, dz); if (d > 14) { e.pos.x = tollHome.x + dx / d * 14; e.pos.z = tollHome.z + dz / d * 14; }
    e.pos.y = y;
    k.group.scale.setScalar(1.4 * (e.flash > 0 ? 1.06 : 1));
    if (dist < e.radius + 0.5 && e.hitCd <= 0) { ctx.hurtPlayer(e.T.dmg, e.pos); e.hitCd = 0.9; }
    fill.style.width = `${Math.max(0, frac) * 100}%`;
  }
  const scale = (amt) => (fight && fight.stagger > 0 ? amt * 0.4 : amt);
  function die(e) {
    fight = null; state.boss = false; hpEl.style.display = 'none'; barkEl.style.opacity = '0'; lineMesh.visible = false;
    const k = toad; k.tongue.scale.z = 0.01;
    for (const o of ctx.enemies) if (!o.dead && !o.boss) { o.dead = true; scene.remove(o.mesh); P.burst(o.pos, 20, 5, PAL.arcane, 0.3, 0.5); }
    // he sits down, hard, and lets go of the ledger
    let t = 0; after((dt) => { t += dt; const u = Math.min(1, t / 0.8); k.rig.scale.set(1 + u * 0.15, 1 - u * 0.25, 1 + u * 0.15); k.ledger.visible = u < 0.5; return u < 1; }, () => {
      flags.tollWon = true; dropped.visible = true; boss = null;
      ctx.talk('tollEnd', () => { ctx.saveGame(); });
    });
  }
  function respawnAt() {
    if (!fight) return null;
    if (boss) { boss.dead = true; } boss = null; fight = null; state.boss = false; hpEl.style.display = 'none'; lineMesh.visible = false;
    toad.group.position.copy(tollHome); toad.rig.scale.set(1, 1, 1);
    return { x: B0.x - 14, z: B0.z + 8 };
  }
  function goFight() { startFight(); }

  // ---- per frame
  let met = false;
  function update(dt, time) {
    for (let i = runs.length - 1; i >= 0; i--) if (!runs[i].step(dt)) { const r = runs.splice(i, 1)[0]; r.done?.(); }
    if (barkT > 0 && (barkT -= dt) <= 0) barkEl.style.opacity = '0';
    flame.scale.set(1 + Math.sin(time * 13) * 0.08, 1 + Math.sin(time * 9) * 0.18, 1 + Math.cos(time * 11) * 0.08);
    if (Math.random() < 0.3) P.spawn(fireAt.x + (Math.random() - .5) * 0.4, fireAt.y + 0.8, fireAt.z + (Math.random() - .5) * 0.4, 0, 1.2, 0, 2.6, 1.2, 0.3, 0.12, 0.8, { drag: 0.6 });
    if (flags.innLit && Math.random() < 0.15) { const p = lanternG.getWorldPosition(tv2); P.spawn(p.x, p.y, p.z, (Math.random() - .5) * 0.3, 0.3, (Math.random() - .5) * 0.3, 3, 2.2, 0.9, 0.12, 1.2, { drag: 0.5 }); }
    if (state.indoor) return;
    const near = Math.hypot(player.pos.x - I.x, player.pos.z - I.z) < 40;
    if (near || flags.emberRoad) for (const id in npcs) {
      const n = npcs[id], close = Math.hypot(player.pos.x - n.pos.x, player.pos.z - n.pos.z) < 5;
      const want = close ? Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z) - n.yaw : 0;
      animVillager(n.v, dt, time, Math.atan2(Math.sin(want), Math.cos(want)) * 0.8, 0);
    }
    if (!fight && !flags.tollWon) {
      toad.rig.scale.y = 1 + Math.sin(time * 2.2) * 0.03; toad.rig.position.y = 0;
      const blink = (time % 4) < 0.12; for (const e of toad.eyes) e.scale.y = blink ? 0.2 : 1;
    }
    if (!fight) { // off his stool he looks at whoever's come to the bridge
      const dx = player.pos.x - toad.group.position.x, dz = player.pos.z - toad.group.position.z;
      const want = Math.hypot(dx, dz) < 9 ? Math.atan2(dx, dz) : Math.PI * 0.85;
      let dr = want - toad.group.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); toad.group.rotation.y += dr * Math.min(1, dt * 3);
    }
    if (state.mode !== 'play') return;
    const dT = Math.hypot(player.pos.x - toad.group.position.x, player.pos.z - toad.group.position.z);
    if (!met && !flags.tollMet && !flags.tollWon && flags.emberRoad && dT < 8) { met = true; flags.tollMet = true; ctx.talk('tollMeet'); }
    if (fight && dT > 30) respawnAt(); // walked off: he goes back to his stool
  }

  // ---- what they say
  const pick = ctx.pick;
  const runeLit = () => (flags.runes || []).includes('light');
  const scripts = {
    marrow: () => flags.innLit
      ? [L('marrow', 'Look at it. Forty years that thing hung there dark.'), L('marrow', 'Folk stop now. Did you see? Two carts already. They said they saw it from the rise.'), L('marrow', "Drink's on the house. Not that you'll drink it.")]
      : pick('marrow', [
        [L('n', 'A woman in a kerchief is polishing a mug. It is very clean. She does not stop.'),
          L('marrow', "Mote. You're early this year."),
          L('mote', "Early? I don't think I've been here before."),
          L('marrow', "No. You never think you have."),
          L('marrow', "Welcome to The Last Lantern. Halfway to anywhere. We're full."),
          L('mote', "There's nobody inside, though. The windows—"),
          L('marrow', "We're full, love. Always full. Sit in the yard. Everyone sits in the yard.")],
        [L('marrow', "Same as always? Cup of tea you won't drink, and a look at the lantern?"),
          L('mote', 'The lantern?'),
          L('marrow', "On the sign. It's never been lit. Not once, not since I was a girl."),
          L('marrow', "Tried oil, tried flint, tried a wizard. Not you. A different one."),
          L('marrow', "Whoever lights it gets their supper free for life. That's the rule. I made it up, but it's the rule.")],
        [L('marrow', 'Road gets longer every year, you know. Not further. Longer.'), L('marrow', "Don't ask me what the difference is. You'd know. You always used to know.")],
      ]),
    innDoor: () => [L('n', 'You knock. The door is solid. Behind it, very faintly, a lot of people stop talking at once.'), L('n', 'Nobody comes.'), L('marrow', "Told you, love. Full.")],
    innLantern: () => [
      L('n', 'You hold up your hand to the dark lantern. Something in your palm remembers how.', { cam: 'look innLantern' }),
      L('n', 'Light.', { slow: true, act: () => { flags.innLit = true; glass.material = glassOn; ctx.flashSphere(lanternG.getWorldPosition(V()), 1.4, new THREE.Color(3, 2.2, 0.9), 0.4); ctx.sfx?.('chime'); } }),
      L('marrow', '...', { slow: true }),
      L('marrow', "Well. Would you look at that."),
      L('marrow', "Supper free for life, then. I hope you live a long time, Mote. I hope somebody does."),
    ],
    pell: () => flags.tollDone
      ? [L('pell', "North! It's that way! I KNOW it's that way! I haven't known which way north was in eleven years!"), L('pell', "Was that you? You've got a look about you like it was you."), L('mote', 'I read a book. That was all.'), L('pell', "Then read more books, wizard!")]
      : pick('pell', [
        [L('pell', 'Mote! Mote, you old crow! Sit, sit!'),
          L('pell', "You still owe me for that compass, you know. Two silvers. Don't make that face."),
          L('mote', "I'm so sorry. I don't remember buying a compass."),
          L('pell', "No, you never do. That's alright. On the house. Again."),
          L('pell', "Funny thing, I can't sell compasses any more. I don't know which way they're supposed to point."),
          L('pell', "Paid it at the bridge, I think. Didn't seem like much at the time.")],
        [L('pell', "Pots, pans, string, a very good spoon. I'd show you, but you've seen it all before."), L('pell', "Every year you come through. Every year you look at the spoon like it's the first spoon you ever saw. It's sort of lovely, honestly.")],
        [L('pell', "Mind the toll-keeper, past the wet woods. He's ever so friendly."), L('pell', "Friendliest fellow on the road. Don't give him anything.")],
      ]),
    brannock: () => flags.tollDone
      ? [L('brannock', 'Hester.', { slow: true }), L('brannock', "Her name was Hester. She laughed like a door banging in the wind."), L('brannock', "I'd forgotten her face. I'd been walking all this way to see a hole in the ground, and I'd forgotten her face."), L('brannock', "Thank you, wizard. Whoever you are.")]
      : pick('brannock', [
        [L('brannock', "Evening, lad. I'm walking to the crater. To see where the wizard made the hole."),
          L('mote', "There's a village in the crater now. Brambleford. It's lovely."),
          L('brannock', "Is it? Good. Good. Somebody ought to make something nice in it."),
          L('brannock', "You've a look of him, you know. The wizard."),
          L('mote', 'Do I?'),
          L('brannock', "No. He was tall. Shoulders like a door. Eyes like you'd done something wrong.", { slow: true }),
          L('brannock', "You're not him. I'd know.")],
        [L('brannock', "I had a wife. I'm fairly sure I had a wife."), L('brannock', "I paid for the bridge with something. I can't think what. Funny old road.")],
        [L('brannock', "Sit by the fire a bit, lad. You look like you've been walking a long time."), L('mote', 'Only since this morning.'), L('brannock', 'Oh, longer than that, I should think.')],
      ]),
    juniper: () => pick('juniper', [
      [L('juniper', "Hello! Hold still. I'm drawing you."),
        L('n', 'She holds up her map. Down the road, every few inches, there is a drawing of a little wizard in a big hat.'),
        L('juniper', "That's you. And that's you. And that's you, that one's from last year, the hat's wrong."),
        L('mote', "Have we met?"),
        L('juniper', "Loads! You always say that. It's your catchphrase."),
        L('juniper', "And that's your cat!"),
        L('whiskers', 'Mrow.'),
        L('juniper', "...It's got too many legs on the map. I'll fix it."),
        L('juniper', '...', { slow: true }),
        L('juniper', "No, that's right actually.")],
      [L('juniper', "Mum went over the bridge to find the way home. She said wait here."), L('juniper', "I've been waiting ever so well. Marrow says I'm the best waiter she's ever seen."), L('juniper', "Mum'll be back soon. She paid the toll and everything.")],
      [L('juniper', 'Do you want me to draw you a nicer hat?'), L('mote', 'I like my hat.'), L('juniper', "Okay. I'll draw it the same. I always draw it the same.")],
    ]),
    tollMeet: () => [
      L('n', "By a little bridge that runs off the road and out over a gully, there's a toad. A big one. In a waistcoat.", { cam: 'two tollkeeper mote' }),
      L('tollkeeper', 'HELLO! Hello hello! A customer!'),
      L('tollkeeper', "Toll for the bridge! Very reasonable! Very fair! One memory, any memory, and you can cross!"),
      L('mote', "Where does the bridge go?"),
      L('tollkeeper', "Over! That's the point of bridges, isn't it? Over!"),
      L('n', 'The bridge goes out over the gully, and on, and into the mist, and nobody has ever built anything on the other side.', { cam: 'look bridgeEnd' }),
      L('tollkeeper', "So! What'll it be? A birthday? The smell of rain? Your mother's name? Those go quick, those are very popular.", { cam: 'close tollkeeper', choices: [
        { text: 'Pay the toll', next: [
          L('n', 'You reach inside for a memory to give him. Something small. Something you won\'t miss.'),
          L('n', 'There is nothing there.', { slow: true }),
          L('tollkeeper', '...Oh.', { cam: 'close tollkeeper push' }),
          L('n', 'He licks a finger and turns the pages of a ledger. Back, and back, and back.'),
          L('tollkeeper', "Mote. Mote, Mote, Mote. Oh, you've crossed before. You've crossed LOTS."),
          L('tollkeeper', "And now there's nothing left in you to pay with! Not a thing! Isn't that FUNNY?"),
          L('tollkeeper', "Well. Rules are rules. If you can't pay with memories...", { slow: true }),
          L('tollkeeper', "...you'll have to pay some OTHER way!", { act: () => { quests.setStage('toll', 10); goFight(); } }),
        ] },
        { text: 'No thank you', next: [L('tollkeeper', "Suit yourself! Suit yourself. I'll be here! I'm always here!"), L('tollkeeper', 'Everybody pays eventually!', { act: () => quests.setStage('toll', 10) })] },
      ] }),
    ],
    tollkeeper: () => [
      L('tollkeeper', "Back again! Lovely! Changed your mind?", { choices: [
        { text: 'Pay the toll', next: [L('tollkeeper', "Ooh, let's have a look in you, then..."), L('tollkeeper', '...Empty. Still empty! Then it\'s the OTHER way!', { act: () => goFight() })] },
        { text: 'Not today', next: [L('tollkeeper', 'Toodle-oo!')] },
      ] }),
    ],
    tollEnd: () => [
      L('tollkeeper', 'Fine! FINE!', { cam: 'close tollkeeper' }),
      L('tollkeeper', "Cross for free, then! See if I care! There's nothing over there anyway!"),
      L('tollkeeper', "There never was. Nobody ever gets to the other side. That's the JOKE."),
      L('n', 'He sits on his stool with his arms folded and will not look at you. His ledger lies open in the dirt.', { cam: 'look ledger' }),
    ],
    ledger: () => [
      L('n', 'The toll-keeper\'s ledger. Columns of names in tidy, looping handwriting, and what each of them paid.', { cam: 'look ledger push' }),
      L('n', '"PELL, peddler: which way is north."'),
      L('n', '"BRANNOCK, pilgrim: his wife\'s face."'),
      L('n', '"JUNIPER\'S MOTHER: the way back."'),
      L('n', 'Page after page after page. Then, very near the front, in older ink:'),
      L('n', '"MOTE: paid in full."', { slow: true }),
      L('n', '"One name."', { slow: true }),
      L('mote', '...One name? Whose name?'),
      L('n', "The next word has been scratched out so hard that the nib went through the paper."),
      L('whiskers', '......', { slow: true }),
      L('n', 'You tear out the pages with everyone else\'s names on them. Some of what was paid comes loose and drifts back down the road, like ash going the wrong way.', { act: () => {
        flags.tollDone = true; dropped.visible = false; pole.rotation.z = -1.3; quests.setStage('toll', 100);
        for (let i = 0; i < 60; i++) P.spawn(ledgerAt.x, ledgerAt.y + 1, ledgerAt.z, (Math.random() - .5) * 2, 1 + Math.random() * 2, 2 + Math.random() * 4, 2.4, 2.3, 2.0, 0.2, 2.2, { drag: 0.6 });
      } }),
      L('n', 'You keep the page with your own name on it.'),
      L('n', 'Thunder, a long way off down the road. The toad\'s bell is still humming. Your fingers twitch: there, back, there.'),
    ],
    ledgerStorm: () => [
      L('n', 'The air goes sharp and clean, the way it does just before a storm. Every hair on your arms stands up.'),
      L('mote', "I used to do that. I used to do that all the time. I think I was showing off."),
    ],
  };
  const partner = { innDoor: 'marrow', innLantern: 'marrow', tollMeet: 'tollkeeper', tollEnd: 'tollkeeper', ledger: 'mote' };
  const castAdd = {
    marrow: { name: 'Marrow', color: '#d6a8e6' }, pell: { name: 'Pell', color: '#a8d6a0' }, brannock: { name: 'Old Brannock', color: '#d8d0c0' },
    juniper: { name: 'Juniper', color: '#ffb08a' }, tollkeeper: { name: 'The Toll-Keeper', color: '#d8e890' },
  };
  function subject(id) {
    const n = npcs[id]; if (n) return { p: n.pos, h: n.h, yaw: n.v.group.rotation.y };
    if (id === 'tollkeeper') return { p: toad.group.position, h: 2.4, r: 1.5, yaw: toad.group.rotation.y };
    if (id === 'bridgeEnd') return { p: V(B1.x, deckY, B1.z + 4), h: 0.5, yaw: 0 };
    if (id === 'innLantern') return { p: signP, h: 3.0, yaw: 0 };
    if (id === 'ledger') return { p: ledgerAt, h: 0.3, yaw: 0 };
    if (id === 'inn') return { p: doorAt, h: 2, yaw: 0 };
    return null;
  }
  function portraits(P0, cast) {
    for (const id in npcs) cast[id].portrait = P0(npcs[id].v.group, { y: npcs[id].h - (npcs[id].sit ? 0.5 : 0.15), dist: 1.6 + npcs[id].h * 0.9 });
    cast.tollkeeper.portrait = P0(toad.group, { y: 1.6, dist: 4.2 });
  }
  const talkers = { ...npcs, tollkeeper: { v: { talk: 0 } } };
  const api = { update, tick, scale, die, respawnAt, deckAt, block, subject, scripts, partner, castAdd, portraits, talkers, markers: { inn: () => doorAt, toll: () => toad.group.position } };
  return api;
}
