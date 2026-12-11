import * as THREE from 'three';

// Out in the wilds along the old road, so the long walk to Ember Hollow has things in it.
//   The Standing Stones (Windmoor): nine stones on a rise. For a second, they're people.
//   The Shepherd's Hut (Windmoor): empty. A tally of sheep that ends at forty.
//   The Scarecrow (Windmoor): a field of nothing, and something in it wearing your hat.
//   The Drowned Chapel (Drizzlemere): a bell in a sunk chapel. Ring it, and something answers.
//   The Grotto (Drizzlemere): Old Moss, half asleep under a bank, who gives hints.
// Each one's ground comes back out of the mist when the road does.

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createWilds(ctx) {
  const { scene, K, groundAt, player, state, flags, quests, P, GEO, L, world } = ctx;
  const root = new THREE.Group(); scene.add(root);
  const colliders = ctx.colliders;
  const gy = (x, z) => groundAt(x, z);
  const at = (x, z, dy = 0) => V(x, gy(x, z) + dy, z);
  const tier = () => flags.corruption || 0;
  const stone = K.toon(0x8a8498, 0.12), mossy = K.toon(0x6a7a6a, 0.12), wood = K.toon(0x5a4030, 0.12), dark = K.toon(0x2e2622, 0.1), straw = K.toon(0xd8b860, 0.15);
  const scripts = {}, partner = {}, subjects = {};
  const S = (id, p, h = 1) => { subjects[id] = { p, h, yaw: 0 }; };
  const addCoins = (n) => ctx.addCoins?.(n);
  const notify = (k, t, c) => quests.notify(k, t, c);

  // the land around each place is remembered along with the road
  const areas = ['stones', 'hut', 'scarecrow', 'chapel', 'grotto'].map(k => world.addArea(GEO[k].x, GEO[k].z, GEO[k].r + 18, 0));
  let shown = false;
  function reveal(now) { if (shown) return; shown = true; for (const a of areas) a.grow = now ? 1 : 0.001; }

  // ---- the Standing Stones
  const SS = GEO.stones, sc = at(SS.x, SS.z);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, x = SS.x + Math.cos(a) * 6.5, z = SS.z + Math.sin(a) * 6.5, fallen = i === 6;
    const st = K.box(1.0, fallen ? 0.7 : 2.4 + (i % 3) * 0.3, 0.6, i % 2 ? stone : mossy, x, gy(x, z) + (fallen ? 0.3 : 1.1), z, 0.04);
    st.rotation.set(fallen ? 0 : (i % 2 - 0.5) * 0.08, -a, fallen ? 1.45 : 0); root.add(st);
    if (!fallen) colliders.push({ x, z, rot: -a, hw: 0.5, hd: 0.3 });
  }
  const heart = K.box(1.2, 0.9, 1.2, stone, sc.x, sc.y + 0.4, sc.z, 0.04); root.add(heart); colliders.push({ x: sc.x, z: sc.z, rot: 0, hw: 0.6, hd: 0.6, top: 1.0 });
  S('stones', sc, 1.5);
  ctx.addTarget({ id: 'stones', at: () => V(sc.x, sc.y, sc.z + 1.6), r: 1.8, label: 'TOUCH', when: () => !flags.stonesTouched });
  scripts.stones = () => [
    L('n', 'Nine stones on a rise in the moor, in a ring. One has fallen over. Names have been cut into each of them, worn nearly smooth.', { cam: 'wide stones slow' }),
    L('n', 'Eight names. On the fallen one, the name has been scratched out, carefully, a long time ago.'),
    L('n', 'You put your hand on the flat stone in the middle.', { cam: 'close mote' }),
    L('n', 'For a moment there are nine people standing here instead of stones, holding hands in a ring, singing something you nearly know.', { cam: 'wide stones slow', slow: true }),
    L('n', 'One of them is very tall, and wearing a pointed hat.', { slow: true }),
    L('n', 'Then they are stones.', { act: () => { flags.stonesTouched = true; player.maxHp += 10; player.hp = player.maxHp; notify('MAX HEALTH +10', 'The Standing Stones', '#ff9a9a'); } }),
    L('mote', "...Whiskers, did you see that?"),
    L('whiskers', '......', { cam: 'close whiskers' }),
  ];
  scripts.stonesAgain = () => [L('n', 'Nine stones. Eight names. Your hand still tingles a bit.')];

  // ---- the Shepherd's Hut
  const SH = GEO.hut, hc = at(SH.x, SH.z);
  const hut = new THREE.Group(); hut.position.copy(hc); hut.rotation.y = 0.4; root.add(hut);
  hut.add(K.box(4.2, 2.0, 3.4, stone, 0, 1.0, 0, 0.04));
  const roof = K.box(4.8, 0.25, 2.2, straw, 0, 2.45, 0.7, 0.03); roof.rotation.x = -0.5; hut.add(roof);
  const roof2 = K.box(4.8, 0.25, 2.2, straw, 0, 2.45, -0.7, 0.03); roof2.rotation.x = 0.5; hut.add(roof2);
  hut.add(K.box(0.9, 1.5, 0.1, dark, 0.6, 0.75, 1.72, 0.02)); // the doorway, facing the road
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 1.4 + 2.2, r = 5.5; hut.add(K.box(0.18, 0.9, 0.18, wood, Math.cos(a) * r, 0.45, Math.sin(a) * r, 0.02)); } // an old fold, mostly gone
  colliders.push({ x: hc.x, z: hc.z, rot: 0.4, hw: 2.1, hd: 1.7 });
  const hutDoor = V(hc.x + Math.sin(0.4) * 2.4 + Math.cos(0.4) * 0.6, 0, hc.z + Math.cos(0.4) * 2.4 - Math.sin(0.4) * 0.6); hutDoor.y = gy(hutDoor.x, hutDoor.z);
  S('hut', hc, 1.6);
  ctx.addTarget({ id: 'hut', at: () => hutDoor, r: 1.8, label: 'LOOK', when: () => !flags.hutRead });
  scripts.hut = () => [
    L('n', "A shepherd's hut. Nobody has lived in it for a long time. A cot, a crook, a cold hearth.", { cam: 'two hut mote' }),
    L('n', 'On the wall, a tally, scratched in rows. Each row is a day. Each row says the same thing.'),
    L('n', '41 sheep. 41. 41. 41. 41.'),
    L('n', 'The last rows are different.', { slow: true }),
    L('n', '"41. The tall man came by at dusk and asked for one. Said it was owed. I said they were all mine. He said he knew. He was very sorry."'),
    L('n', '"40."', { slow: true }),
    L('mote', '...Forty-one.'),
    L('n', 'There are a few coins in a cup on the shelf. Rent, maybe, for someone who never came back for it.', { act: () => { flags.hutRead = true; addCoins(12); } }),
  ];

  // ---- the Scarecrow
  const SC = GEO.scarecrow, scc = at(SC.x, SC.z);
  const crow = new THREE.Group(); crow.position.copy(scc); root.add(crow);
  crow.add(K.box(0.12, 2.4, 0.12, wood, 0, 1.2, 0, 0.02), K.box(1.8, 0.1, 0.1, wood, 0, 1.75, 0, 0.02));
  const coat = K.box(0.9, 1.0, 0.45, K.toon(0x3a3a60, 0.12), 0, 1.45, 0, 0.03); crow.add(coat);
  crow.add(K.mesh(new THREE.SphereGeometry(0.32, 10, 8), K.toon(0xd8c898, 0.15), 0, 2.15, 0));
  const hat = new THREE.Group(); hat.position.set(0, 2.38, 0); crow.add(hat);
  hat.add(K.mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 16), K.toon(0x4f55e0, 0.1), 0, 0, 0));
  { const cone = K.mesh(new THREE.ConeGeometry(0.32, 0.9, 12), K.toon(0x4f55e0, 0.1), 0, 0.45, 0); cone.rotation.z = 0.25; hat.add(cone); }
  hat.add(K.box(0.66, 0.08, 0.66, K.toon(0xe8c040, 0.2), 0, 0.06, 0, 0.01));
  colliders.push({ x: scc.x, z: scc.z, rot: 0, hw: 0.3, hd: 0.3 });
  S('scarecrow', scc, 2.2);
  ctx.addTarget({ id: 'scarecrow', at: () => V(scc.x, scc.y, scc.z + 1.6), r: 2, label: 'LOOK', when: () => !flags.scarecrowSeen && tier() < 2 });
  scripts.scarecrow = () => [
    L('n', 'A scarecrow, in a field where nothing has been planted.', { cam: 'two scarecrow mote' }),
    L('n', "It's wearing a hat.", { cam: 'close scarecrow' }),
    L('n', "Not a hat like yours. It's your hat. The same stitching. The same little burn on the brim from the time with the candle."),
    L('mote', '...', { cam: 'close mote' }),
    L('n', 'You put your hand up. Your hat is on your head, where it always is.'),
    L('whiskers', 'Hsssss.', { cam: 'close whiskers' }),
    L('mote', "Let's... keep walking.", { act: () => { flags.scarecrowSeen = true; } }),
  ];

  // ---- the Drowned Chapel
  const CH = GEO.chapel, cc = at(CH.x, CH.z);
  const chapel = new THREE.Group(); chapel.position.set(cc.x, gy(CH.x + 9, CH.z), cc.z); chapel.rotation.y = -0.3; root.add(chapel);
  const sunk = -1.4; // half under the water
  chapel.add(K.box(5, 4, 8, mossy, 0, 2 + sunk, 0, 0.04));
  const croof = K.box(5.6, 0.3, 4.6, K.toon(0x3a4a50, 0.12), 0, 4.6 + sunk, 1.6, 0.03); croof.rotation.x = -0.6; chapel.add(croof);
  const croof2 = K.box(5.6, 0.3, 4.6, K.toon(0x3a4a50, 0.12), 0, 4.6 + sunk, -1.6, 0.03); croof2.rotation.x = 0.6; chapel.add(croof2);
  chapel.add(K.box(1.6, 2.4, 1.6, mossy, 0, 6 + sunk, -3.2, 0.03)); // the bell tower
  const bell = K.mesh(new THREE.CylinderGeometry(0.25, 0.55, 0.8, 12, 1, true), K.toon(0xb08a40, 0.2), 0, 6.1 + sunk, -3.2); chapel.add(bell);
  const water = new THREE.Mesh(new THREE.CircleGeometry(8, 32), new THREE.MeshBasicMaterial({ color: 0x4a6a78, transparent: true, opacity: 0.8 }));
  water.rotation.x = -Math.PI / 2; water.position.set(cc.x, gy(CH.x + 9, CH.z) - 0.55, cc.z); root.add(water);
  const rope = V(cc.x + 7.5, 0, cc.z + 6); rope.y = gy(rope.x, rope.z);
  root.add(K.box(0.14, 2.6, 0.14, wood, rope.x, rope.y + 1.3, rope.z, 0.02), K.box(1.4, 0.12, 0.12, wood, rope.x - 0.6, rope.y + 2.6, rope.z, 0.02));
  root.add(K.box(0.04, 1.6, 0.04, K.toon(0xc8b080, 0.1), rope.x - 1.2, rope.y + 1.8, rope.z, 0.01));
  S('chapel', cc, 3); S('bellrope', rope, 1.4);
  ctx.addTarget({ id: 'bellrope', at: () => V(rope.x - 1.2, rope.y, rope.z + 0.8), r: 1.8, label: 'RING', when: () => !flags.chapelDone && !bellFight });
  let bellFight = null;
  scripts.bellrope = () => [
    L('n', "Someone has rigged a rope from the drowned chapel's bell to a post on the bank. It's been knotted and re-knotted many times.", { cam: 'two chapel mote' }),
    L('mote', 'Should I?'),
    L('whiskers', '...', { cam: 'close whiskers' }),
    L('n', 'You pull.', { cam: 'up chapel slow', act: () => { ringBell(); } }),
  ];
  scripts.chapelEnd = () => [
    L('n', 'The water goes flat. Under it, just for a moment, you can see the inside of the chapel, dry and full of light, and everyone in it singing.', { cam: 'wide chapel slow', slow: true }),
    L('n', 'At the front, with his back to you, someone very tall is conducting.'),
    L('n', 'Then it is only water again.'),
    L('mote', "I don't know why, but I know he was a terrible singer.", { act: () => { flags.chapelDone = true; addCoins(15); player.maxMp += 10; player.mp = player.maxMp; notify('MAX MANA +10', 'The Drowned Chapel', '#c8b0ff'); } }),
  ];
  function ringBell() {
    ctx.sfx?.('bell'); ctx.shake?.(0.4);
    for (let k = 0; k < 3; k++) setTimeout(() => P.burst(V(cc.x, cc.y + 5, cc.z), 30, 6, [[1.8, 1.6, 2.4], [2.6, 2.2, 1.2]], 0.5, 1.2, { up: 1 }), k * 500);
    setTimeout(() => {
      bellFight = { left: [] };
      const guard = ctx.spawn('brute', cc.x + 4, cc.z + 8, { elite: true });
      if (guard) { guard.aggro = true; bellFight.left.push(guard); }
      for (let i = 0; i < 3; i++) { const e = ctx.spawn('grunt', cc.x + 2 + i * 2, cc.z + 11); if (e) { e.aggro = true; bellFight.left.push(e); } }
      ctx.banner?.('THE DROWNED CHAPEL<small>something answers the bell</small>', 2.4);
    }, 1400);
  }

  // ---- the Grotto, and Old Moss
  const GR = GEO.grotto, gc = at(GR.x, GR.z);
  const grotto = new THREE.Group(); grotto.position.copy(gc); root.add(grotto);
  { const bank = K.mesh(new THREE.SphereGeometry(5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), K.toon(0x4a6a48, 0.1), 0, -0.6, -3.2); bank.scale.set(1.3, 0.8, 0.9); grotto.add(bank); }
  grotto.add(K.mesh(new THREE.CircleGeometry(1.6, 16), K.basic(0x141a18), 0, 1.2, 1.25)); // the dark under the bank
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 1.6) });
  for (let i = 0; i < 9; i++) { const a = i * 0.7 - 2.6, r = 2.2 + (i % 3) * 0.6; const m = new THREE.Mesh(new THREE.SphereGeometry(0.12 + (i % 2) * 0.06, 8, 6), glowM); m.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r + 1.6); m.scale.y = 0.6; grotto.add(m); }
  // Old Moss: a heap of moss with a face, mostly asleep
  const moss = new THREE.Group(); moss.position.set(0, 0, 2.2); grotto.add(moss);
  moss.add(K.mesh(new THREE.SphereGeometry(0.75, 12, 8), K.toon(0x5a8a4a, 0.12), 0, 0.55, 0));
  moss.add(K.mesh(new THREE.SphereGeometry(0.45, 10, 8), K.toon(0x6a9a52, 0.12), 0.2, 1.25, 0.1));
  for (const sx of [-1, 1]) moss.add(K.mesh(new THREE.SphereGeometry(0.05, 6, 4), K.basic(0x1a1410), 0.2 + sx * 0.14, 1.32, 0.48));
  const cap = K.mesh(new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), K.toon(0xc84a3a, 0.15), 0.2, 1.55, 0.1); cap.scale.y = 0.6; moss.add(cap);
  colliders.push({ x: gc.x, z: gc.z - 2.5, rot: 0, hw: 4, hd: 2 });
  const mossAt = V(gc.x, gc.y, gc.z + 2.2);
  S('moss', mossAt, 1.4);
  ctx.addTarget({ id: 'moss', at: () => V(mossAt.x, mossAt.y, mossAt.z + 1.4), r: 2, label: 'TALK' });
  const hint = () => {
    const t = flags.tracked, st = t && (flags.quests || {})[t];
    if (!(flags.spells || []).includes('earth')) return ["Ring of dark trees, west side of your crater. Something's been left there for you. 'For later', it says. Well. It's later."];
    if (!(flags.spells || []).includes('chain') && !flags.tollDone) return ['Toad on a bridge down the road. Very polite. Never pay him what he asks.'];
    if (!(flags.spells || []).includes('meteor')) return ['Go up the windmill hill some evening and look at the sky. It falls, sometimes. Into your crater.'];
    if (t && st < 100) return ['You\'re following something. Open your map, hm? M, or the button. The gold mark.'];
    return ['Nothing to tell. Go home. Sleep. It\'s nice, sleep.'];
  };
  scripts.moss = () => flags.mossMet ? [
    L('moss', '...mm? Oh. You.', { cam: 'two moss mote' }),
    ...hint().map(t => L('moss', t)),
    L('moss', 'And don\'t forget: one rune, then straight on into the next. Don\'t lift. ...zzz.'),
  ] : [
    L('n', 'Under the bank, in the dark, a heap of moss with a mushroom on top. It has a face. The face is asleep.', { cam: 'two moss mote' }),
    L('mote', 'Hello?'),
    L('moss', '...mmhn. Not asleep. Resting my eyes. For about sixty years.', { cam: 'close moss' }),
    L('moss', 'Oh, it\'s you. Thought you might come by. You used to come by.'),
    L('mote', 'I did?'),
    L('moss', 'Mm. Showed me a trick once. Drew a fire-shape in the air and then, without lifting, went straight on into a line. The line came out burning.', { cam: 'close moss push' }),
    L('moss', 'Two runes, one stroke. The first one goes into the second one. Any two will do it. You were very pleased with yourself.'),
    L('moss', 'I\'ll tell you things, if you come by. I hear things, down here. The ground talks.', { act: () => { flags.mossMet = true; } }),
    ...hint().map(t => L('moss', t)),
    L('moss', '...zzz.'),
  ];
  ctx.cast?.({ moss: { name: 'Old Moss', color: '#a8d890' } });

  function update(dt, time) {
    if (flags.emberRoad) reveal(!ctx.revealing?.());
    for (const a of areas) if (a.grow > 0 && a.grow < 1) { a.grow = Math.min(1, a.grow + dt * 0.5); ctx.redrawMask?.(); }
    hat.rotation.y = Math.sin(time * 0.3) * 0.1;
    winMat.opacity = (quests.stage('missing') || 0) >= 10 ? 0.55 + Math.sin(time * 0.7) * 0.12 : 0; // only once the lanterns have pointed the way
    if (tier() >= 2) crow.visible = false; // later on, the field is empty
    // Old Moss breathes
    moss.scale.y = 1 + Math.sin(time * 0.8) * 0.03;
    // the turning head: the scarecrow faces Mote whenever he isn't looking at it
    const dx = player.pos.x - scc.x, dz = player.pos.z - scc.z;
    if (Math.hypot(dx, dz) > 9) crow.rotation.y = Math.atan2(dx, dz);
    if (bellFight && state.mode === 'play') {
      bellFight.left = bellFight.left.filter(e => !e.dead);
      if (!bellFight.left.length) { bellFight = null; ctx.talk?.('chapelEnd'); }
      else if (Math.hypot(player.pos.x - cc.x, player.pos.z - cc.z) > 60) { for (const e of bellFight.left) e.dead = true; bellFight = null; } // walked off: the bell can be rung again
    }
  }
  if (flags.emberRoad) reveal(true);
  // ---- the edge of the marsh, past the chapel: where Act 2 begins
  const marshAt = at(CH.x, CH.z + 24), marshFar = V(CH.x, gy(CH.x, CH.z + 24) + 2, CH.z + 60);
  S('marsh', marshFar, 0);
  // far off in the fog: windows, in rows, every one lit
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.7), winMat, 60); const m4 = new THREE.Object3D();
  for (let i = 0; i < 60; i++) {
    const row = i % 4, col = Math.floor(i / 4);
    m4.position.set(CH.x - 26 + col * 3.6 + (row % 2) * 1.2, marshFar.y - 1 + row * 1.4 + Math.sin(col * 1.7) * 0.6, CH.z + 64 + Math.sin(col * 0.9 + row) * 5);
    m4.rotation.y = Math.PI; m4.updateMatrix(); wins.setMatrixAt(i, m4.matrix);
  }
  wins.frustumCulled = false; wins.userData.noCast = true; root.add(wins);
  ctx.addTarget({ id: 'marshEdge', at: () => marshAt, r: 3.5, label: 'LOOK', when: () => quests.stage('missing') === 10,
    run: () => ctx.talk?.('marshEdge', () => quests.setStage('missing', 20)) });
  partner.stones = partner.hut = partner.scarecrow = partner.bellrope = partner.chapelEnd = 'mote'; partner.moss = 'moss';
  const subject = (id) => subjects[id] || (id === 'moss' ? { p: mossAt, h: 1.4, yaw: 0 } : null);
  const places = [
    { x: SS.x, z: SS.z, label: 'Standing Stones' }, { x: SH.x, z: SH.z, label: "Shepherd's Hut" },
    { x: CH.x, z: CH.z, label: 'Drowned Chapel' }, { x: GR.x, z: GR.z, label: 'The Grotto' },
  ];
  return { update, subject, scripts, partner, places, markers: { stones: () => sc, chapel: () => cc, grotto: () => mossAt, marsh: () => marshAt } };
}
