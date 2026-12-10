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
  };
  const buildNpc = (id) => { const v = makeVillager(K, NPC_LOOK[id]); corruptVillager(K, v, id, tier); return v; };
  const npcs = {
    maple: { home: { x: -10.8, z: 6.8 }, r: 2.8 },
    bun: { home: { x: sq.x, z: sq.z }, r: 2.4, orbit: 0 },
    hettie: { home: { x: -8.6, z: 14.2 }, r: 2.8 },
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
    Object.assign(cast.maple, { portrait: portraits.maple }); Object.assign(cast.bun, { portrait: portraits.bun }); Object.assign(cast.hettie, { portrait: portraits.hettie });
  }
  const cast = {
    mote: { name: 'Mote', color: '#aab4ff' },
    whiskers: { name: 'Whiskers', color: '#b6f07a' },
    maple: { name: 'Old Maple', color: '#ffb3d0' },
    bun: { name: 'Bun', color: '#ffe066' },
    hettie: { name: 'Hettie', color: '#ffb877' },
    n: { name: '' },
  };
  // voices: Mote a soft pip, Maple a low hum, Bun a squeak, Hettie a warm bup, the narrator a whisper
  const VOICE = {
    mote: { f: 620, wave: 'triangle', vol: 0.07 },
    whiskers: { f: 760, wave: 'sine', vol: 0.06, slide: 0.62, dur: 0.12 },
    maple: { f: 210, wave: 'sine', vol: 0.11, dur: 0.09 },
    bun: { f: 980, wave: 'square', vol: 0.04, dur: 0.04 },
    hettie: { f: 330, wave: 'triangle', vol: 0.09, slide: 0.8 },
    n: { f: 440, wave: 'sine', vol: 0.035 },
  };
  const CPS = { maple: 26, bun: 62, hettie: 42, mote: 40 };
  const FAKE = ['maple', 'bun', 'hettie'];
  function tuneVoices() { // the fake villagers' voices go wrong as the world does
    for (const id in VOICE) cast[id].voice = { ...VOICE[id], creep: FAKE.includes(id) ? tier * 0.3 : 0 };
    for (const id in CPS) cast[id].cps = CPS[id];
  }
  tuneVoices();
  const dlg = createDialogue(cast, ctx.audio);

  // ---- the scene camera: who and where things are, for the shots
  const HEAD = { mote: 1.9, whiskers: 1.1, maple: 1.45, bun: 1.05, hettie: 1.6, statue: 4.2 };
  const PLACES = () => ({ statue: statuePos, stump: new THREE.Vector3(STUMP.x, groundAt(STUMP.x, STUMP.z), STUMP.z), square: statuePos, marble: marble.pos,
    home: doorSpot(houses.mote, 0), empty: doorSpot(houses.empty, 0) });
  const motePt = new THREE.Vector3();
  const sceneCam = createSceneCam((id) => {
    if (id === 'mote') return { p: motePt.set(player.pos.x, groundAt(player.pos.x, player.pos.z), player.pos.z), h: HEAD.mote, yaw: player.facing };
    if (id === 'whiskers' || id === 'cat') return { p: cat.pos, h: HEAD.whiskers, yaw: cat.group.rotation.y };
    if (npcs[id]) return { p: npcs[id].pos, h: HEAD[id] || 1.5, yaw: npcs[id].v.group.rotation.y };
    const pl = PLACES()[id]; if (pl) return { p: pl, h: HEAD[id] ?? 1, yaw: 0 };
    return null;
  }, groundAt, (pt) => { // inside a cottage, the statue or a lamp post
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
    mote: () => [
      L('n', 'Home. It smells of ink and dried lavender.', {
        choices: [
          { text: 'Rest a while', next: [L('n', 'You rest by the window. Whiskers watches you the whole time.', { act: () => { ctx.heal(); ctx.saveGame(); } }), L('n', 'It does not blink.')] },
          { text: 'Leave', next: null },
        ],
      }),
    ],
  };

  // things you can talk to: [id, getPosition, range, label]
  const targets = [
    { id: 'whiskers', at: () => cat.pos, r: 2.2 },
    { id: 'maple', at: () => npcs.maple.pos, r: 2.8 },
    { id: 'bun', at: () => npcs.bun.pos, r: 2.6 },
    { id: 'hettie', at: () => npcs.hettie.pos, r: 2.8 },
    { id: 'statue', at: () => statuePos, r: 3.6 },
    { id: 'mote', at: (() => { const p = doorSpot(houses.mote, 0.6); return () => p; })(), r: 1.8, label: 'ENTER' },
    { id: 'empty', at: (() => { const p = doorSpot(houses.empty, 0.6); return () => p; })(), r: 1.8, label: 'KNOCK' },
  ];

  // ---- talk button
  const btn = document.createElement('div');
  btn.id = 'talk'; btn.className = 'hidden';
  document.getElementById('hud').appendChild(btn);
  let near = null;
  btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (near) talk(near.id); });
  addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat && near && state.mode === 'play' && !dlg.active) talk(near.id); });

  let speakerId = null;
  function talk(id, after) {
    if (dlg.active) return;
    ctx.stopInput();
    state.mode = 'dialogue';
    speakerId = id;
    btn.classList.add('hidden');
    const lines = SCRIPTS[id]();
    const partner = npcs[id] || id === 'whiskers' ? id : (['intro', 'afterShard'].includes(id) ? 'whiskers' : id);
    sceneCam.start(partner);
    let shot = null;
    dlg.run(lines, () => { state.mode = 'play'; speakerId = null; sceneCam.stop(); cat.mood = 'idle'; if (after) after(); ctx.saveGame(); }, (line) => {
      const n = npcs[line.who]; if (n) n.v.talk = Math.min(2.5, line.text.length / 30 + 0.4);
      // the shot: the line's own direction, else frame whoever's speaking with Mote
      if (line.cam) shot = line.cam;
      else if (line.who !== 'mote' && line.who !== 'n' && (npcs[line.who] || line.who === 'whiskers')) shot = !shot || shot.startsWith('two') ? `two ${line.who} mote` : `close ${line.who}`;
      else if (!shot) shot = npcs[partner] || partner === 'whiskers' ? `two ${partner} mote` : PLACES()[partner] ? `look ${partner}` : 'close mote';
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
      if (id === 'bun' && speakerId !== 'bun' && pd > 3.5) { // Bun runs laps around the statue
        n.orbit += dt * 0.55;
        n.pos.set(sq.x + Math.cos(n.orbit) * 3.6, 0, sq.z + Math.sin(n.orbit) * 3.6);
        n.yaw = Math.atan2(-Math.sin(n.orbit), Math.cos(n.orbit));
      } else if (pd < 7 || speakerId === id) n.yaw = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
      else n.yaw = Math.atan2(sq.x - n.pos.x, sq.z - n.pos.z);
      n.pos.y = groundAt(n.pos.x, n.pos.z);
      n.v.group.position.copy(n.pos);
      let dr2 = n.yaw - n.v.group.rotation.y; dr2 = Math.atan2(Math.sin(dr2), Math.cos(dr2));
      n.v.group.rotation.y += dr2 * Math.min(1, dt * 6);
      animVillager(n.v, dt, time, 0, id === 'bun' && speakerId !== 'bun' && pd > 3.5 ? 1 : 0);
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

    // nearest thing to talk to
    near = null;
    if (state.mode === 'play' && !player.dead) {
      let best = 1e9;
      for (const t of targets) {
        const p = t.at(), dd = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
        if (dd < t.r && dd < best) { best = dd; near = t; }
      }
    }
    if (near) {
      const p = near.at(), s = ctx.toScreen(p.x, groundAt(p.x, p.z) + (near.id === 'statue' ? 4 : near.id === 'whiskers' ? 1.6 : 2.6), p.z);
      btn.textContent = near.label || 'TALK';
      btn.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
      btn.classList.remove('hidden');
    } else btn.classList.add('hidden');

    // Mote turns to whoever he's talking to
    if (dlg.active && speakerId) { const sp2 = speakerPos(speakerId); if (sp2 !== player.pos) player.facing = Math.atan2(sp2.x - player.pos.x, sp2.z - player.pos.z); }
    dlg.update(dt);
  }

  return {
    update, colliders, cat, npcs, talk, sceneCam, makePortraits, dialogue: dlg, portraits, statue: { position: statuePos }, marble, setTier,
    collide: (pos, r) => collideBoxes(colliders, pos, r),
    get near() { return near; },
  };
}
