import * as THREE from 'three';

// The places around the crater and the things to do at home.
//   Mote's garden plot: trace a growth rune and it grows. The first time you dig it, a tin box,
//     and in it the first Note to Myself.
//   Lantern crafting: before Lantern Night, draw a pattern for your own lantern. Your hand
//     might have its own ideas.
//   Ida's lessons: rune lessons, taught to a man who already knows them all.
//   Fishing with Fen, once she has her brother's rod back.
//   Shops that open as you help people: Hettie's buns, Wick's lamp oil.
//   Windmill Hill: a lookout over the crater. The sails turn. There isn't any wind.
//   The Old Quarry: dig up melted armour, a scorched mural, and the first husk.
//   Bramblewood: a ring of dark trees. Something guards the clearing in the middle.

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createSidePlaces(ctx) {
  const { scene, K, groundAt, player, state, flags, quests, P, GEO, L } = ctx;
  const root = new THREE.Group(); scene.add(root);
  const colliders = ctx.colliders;
  const gy = (x, z) => groundAt(x, z);
  const at = (x, z, dy = 0) => V(x, gy(x, z) + dy, z);
  const tier = () => flags.corruption || 0;
  const wood = K.toon(0x6a4630, 0.12), dark = K.toon(0x3a2a22, 0.1), stone = K.toon(0x7a7488, 0.12), soil = K.toon(0x4a3426, 0.1);
  const addCoins = (n) => { flags.coins = Math.max(0, (flags.coins || 0) + n); };
  const scripts = {}, partner = {}, subjects = {};
  const S = (id, p, h = 1) => { subjects[id] = { p, h, yaw: 0 }; };

  // ---- coins: what you get for helping, and for clearing out the wild things
  const coinEl = document.createElement('div');
  coinEl.style.cssText = 'position:fixed;right:max(14px,env(safe-area-inset-right));top:calc(max(12px,env(safe-area-inset-top)) + 22px);z-index:4;pointer-events:none;font:800 13px system-ui;letter-spacing:.08em;color:#ffe4a0;text-shadow:0 0 8px #ff9a2a';
  document.body.appendChild(coinEl);
  let coinShown = -1;

  // ---- the garden plot, behind Mote's cottage
  const G = at(5.2, -4.9);
  const plot = new THREE.Group(); plot.position.copy(G); root.add(plot);
  plot.add(K.box(3.2, 0.18, 2.0, soil, 0, 0.06, 0, 0.03));
  for (const [x, z, w, d] of [[0, 1.05, 3.4, 0.12], [0, -1.05, 3.4, 0.12], [1.65, 0, 0.12, 2.1], [-1.65, 0, 0.12, 2.1]]) plot.add(K.box(w, 0.26, d, wood, x, 0.1, z, 0.02));
  plot.add(K.box(0.08, 0.7, 0.08, wood, -1.85, 0.35, 0.9, 0.02), K.box(0.6, 0.32, 0.05, K.toon(0xe8d8b0, 0.3), -1.85, 0.75, 0.93, 0.02));
  const sprouts = [];
  const leafM = K.toon(0x6ab04a, 0.2), petalM = new THREE.MeshPhongMaterial({ color: 0xffd04a, emissive: 0x6a4a08, shininess: 30 });
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Group(); s.position.set(-1.0 + (i % 3) * 1.0, 0.15, i < 3 ? -0.45 : 0.45); plot.add(s);
    s.add(K.mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.6, 5).translate(0, 0.3, 0), leafM, 0, 0, 0, false));
    for (const sx of [-1, 1]) { const l = K.mesh(new THREE.SphereGeometry(0.1, 8, 6), leafM, sx * 0.1, 0.25, 0, false); l.scale.set(1, 0.4, 0.6); s.add(l); }
    const flower = new THREE.Group(); flower.position.y = 0.62; s.add(flower);
    for (let k = 0; k < 6; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), petalM); p.scale.set(1, 0.35, 0.6); p.position.set(Math.cos(k * 1.05) * 0.1, 0, Math.sin(k * 1.05) * 0.1); flower.add(p); }
    flower.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), K.basic(0x6a3a1a)));
    s.userData.flower = flower; sprouts.push(s);
  }
  const tin = K.box(0.4, 0.2, 0.28, K.toon(0x9aa0b0, 0.4), 0.8, 0.2, 0.2, 0.02); tin.visible = false; plot.add(tin);
  function showGarden() {
    const st = flags.garden || 0;
    sprouts.forEach((s, i) => { s.visible = st > 0; s.scale.setScalar(st === 1 ? 0.35 : st === 2 ? 0.7 : 1); s.userData.flower.visible = st >= 3; });
  }
  showGarden();
  S('garden', G, 0.6);
  ctx.addTarget({ id: 'garden', at: () => G, r: 2.4, label: 'TEND', run: () => {
    if (!flags.gardenDug) return ctx.talk('gardenDig');
    if ((flags.garden || 0) >= 3) return ctx.talk('gardenDone');
    if (gardenWait > 0) return ctx.talk('gardenWait');
    ctx.trace({ title: 'A GROWTH RUNE', rune: 'growth', color: '#9aff8a' }, (sc) => {
      if (sc < 0.4) return ctx.talk('gardenFizz');
      flags.garden = (flags.garden || 0) + 1; gardenWait = 60; showGarden(); addCoins(2);
      P.burst(V(G.x, G.y + 0.5, G.z), 40, 4, [[1, 3, 1], [2.5, 2.5, 0.6]], 0.3, 1, { up: 2, drag: 1.5 });
      ctx.talk(flags.garden >= 3 ? 'gardenBloom' : 'gardenGrew');
    });
  } });
  let gardenWait = 0;
  Object.assign(scripts, {
    gardenDig: () => [
      L('n', "Your garden plot. Nothing in it yet but a little sign that says MOTE'S, in your handwriting.", { cam: 'look garden' }),
      L('mote', "Right. Dig first. Then plant. That's how gardens go, I'm fairly sure."),
      L('n', 'The spade goes in a hand deep and stops with a clink.', { act: () => { tin.visible = true; } }),
      L('n', "A tin box. Inside, folded very small, a note. It's in your handwriting too."),
      L('n', '"You always dig here first. Forty-one times now. Plant something this year. Something that lasts. -M"', { slow: true }),
      L('mote', "...Forty-one?", { act: () => { flags.gardenDug = true; (flags.notes ||= []).includes('garden') || flags.notes.push('garden'); quests.notify('NOTE TO MYSELF', 'Under the garden', '#d8c8ff'); } }),
      L('whiskers', 'Mrow.', { slow: true }),
      L('mote', "I don't remember writing this, Whiskers. Do you think I'm the sort of person who writes himself notes?"),
      L('whiskers', '...', { slow: true }),
      L('mote', 'Well. It says plant something. So.'),
    ],
    gardenGrew: () => [L('n', 'Little green things push up out of the dirt, as if they had been waiting to be asked.', { cam: 'look garden' }), L('mote', 'Hello, little green things.')],
    gardenBloom: () => tier() >= 1
      ? [L('n', 'The flowers open, gold and round, all at once.'), L('n', 'They turn to face you. Not the sun. You.', { slow: true }), L('mote', '...That\'s friendly of them.')]
      : [L('n', 'The flowers open, gold and round, all at once.'), L('mote', "Sunpetals! Hettie will want some. I'll tell her they're for her pinch."), L('whiskers', 'Mrow.')],
    gardenDone: () => [L('n', tier() >= 2 ? 'The sunpetals have grown a little taller than you remember planting. They are still facing you.' : 'The sunpetals nod in the wind.')],
    gardenWait: () => [L('n', 'Growing things need a while. Come back later.')],
    gardenFizz: () => [L('n', 'The rune fizzles in the dirt. Nothing comes up. Try again.')],
  });
  partner.gardenDig = 'mote';

  // ---- lantern crafting, in the square, until Lantern Night
  const LT = at(-7.4, 3.2);
  const table = new THREE.Group(); table.position.copy(LT); table.rotation.y = 0.5; root.add(table);
  table.add(K.box(1.8, 0.1, 0.8, wood, 0, 0.8, 0, 0.03));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) table.add(K.box(0.08, 0.8, 0.08, dark, sx * 0.8, 0.4, sz * 0.32, 0.02));
  const paper = K.toon(0xf6e2b8, 0.35);
  for (let i = 0; i < 4; i++) { const l = K.mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.32, 8), paper, -0.6 + i * 0.4, 1.02, (i % 2) * 0.15 - 0.07); table.add(l); }
  colliders.push({ x: LT.x, z: LT.z, rot: 0.5, hw: 0.9, hd: 0.4 });
  const lanternOpen = () => (flags.quests?.lantern || 0) >= 10 && (flags.quests?.lantern || 0) < 100 && !flags.myLantern;
  let pendingPat = null;
  ctx.addTarget({ id: 'lanternTable', at: () => LT, r: 2.2, label: 'CRAFT', when: lanternOpen, run: () => { pendingPat = null; ctx.talk('lanternPick', () => { if (pendingPat) craft(pendingPat); }); } });
  const PATTERNS = { star: '#ffe08a', moon: '#c8d8ff', spiral: '#ffb08a' };
  function craft(pat) {
    ctx.trace({ title: pat === 'spiral' ? 'A SPIRAL' : `A ${pat.toUpperCase()}`, rune: pat, color: PATTERNS[pat] }, (sc) => {
      flags.myLantern = pat; flags.myLanternScore = sc; addCoins(3);
      ctx.talk(pat === 'spiral' ? 'lanternSpiral' : 'lanternMade');
    });
  }
  Object.assign(scripts, {
    lanternPick: () => [
      L('n', "Paper lanterns waiting to be finished, and a pot of ink. A card says: DRAW YOUR OWN! -P", { cam: 'look lanternTable' }),
      L('mote', 'What shall I put on mine, Whiskers?', { choices: [
        { text: 'A star', next: [L('n', 'You dip the brush.', { act: () => { pendingPat = 'star'; } })] },
        { text: 'A moon', next: [L('n', 'You dip the brush.', { act: () => { pendingPat = 'moon'; } })] },
        { text: 'Something else', next: [L('n', "You dip the brush, and before you've decided anything your hand is already moving.", { act: () => { pendingPat = 'spiral'; } })] },
      ] }),
    ],
    lanternMade: () => [L('n', `Your lantern has a ${flags.myLantern} on it.${(flags.myLanternScore || 0) > 0.8 ? ' It is very good. Suspiciously good.' : ' It is a bit wonky. You love it.'}`), L('mote', "There. That one's mine. I'll find it in the sky.")],
    lanternSpiral: () => [
      L('n', 'Your lantern has a spiral on it. Round, and round, and in.'),
      L('mote', "Oh. I don't know why I did that. It's nice, though, isn't it?"),
      L('whiskers', '......', { slow: true }),
      L('n', 'Whiskers turns the lantern round so the spiral faces the wall.'),
    ],
  });

  // ---- Ida's lessons, at the chalkboard
  const SB = GEO.spots.school, LS = at(SB.x + 1.6, SB.z - 1.4);
  const LESSONS = [
    { rune: 'ember', title: 'LESSON ONE: EMBER', say: [L('ida', "Lesson one. Ember. The beginner's rune. Round, and a little flick at the end, like lighting a match."), L('ida', 'Show me.')],
      after: (sc) => sc > 0.8 ? [L('ida', '...Perfect.'), L('ida', "Of course it's perfect. Sorry. I don't know why I said of course.")] : [L('ida', 'Not bad. Not bad at all. Again tomorrow.')] },
    { rune: 'bind', title: 'LESSON TWO: BINDING', say: [L('ida', 'Lesson two. Two runes, bound together. Most of my pupils cry at this one.'), L('ida', 'Corner to corner, and back, and close it. Never leave a binding open.')],
      after: (sc) => sc > 0.8 ? [L('ida', '...You closed it without looking.'), L('ida', 'You used to close it without looking.', { slow: true }), L('ida', "I mean. People. People who are good at it. Usually.")] : [L('ida', "Open at the corner. That's how accidents happen, Mote."), L('ida', "...That's how accidents happen.", { slow: true })] },
    { rune: 'spiral', title: 'LESSON THREE', say: [L('ida', "There's no lesson three. I don't teach it. Nobody teaches it."), L('ida', 'But I would like to see you draw it. Just once. On the board, where I can wipe it off.'), L('mote', 'Draw what?'), L('ida', 'You know what.', { slow: true })],
      after: () => [L('n', 'Ida drops the chalk.'), L('ida', '...Thank you. That\'s all. Class dismissed.', { slow: true }), L('n', 'She wipes the board very, very thoroughly. She keeps wiping long after it is clean.')] },
  ];
  ctx.addTarget({ id: 'lesson', at: () => LS, r: 1.8, label: 'LESSON', when: () => (flags.lessons || 0) < LESSONS.length, run: () => ctx.talk('lessonStart', () => {
    const n = flags.lessons || 0, les = LESSONS[n];
    ctx.trace({ title: les.title, rune: les.rune, color: '#f0f0ff' }, (sc) => { flags.lessons = n + 1; quests.addSkillXp?.('arcane', 120 + n * 60); addCoins(4); les._sc = sc; ctx.talk('lessonEnd'); });
  }) });
  let curLesson = null;
  Object.assign(scripts, {
    lessonStart: () => {
      const n = flags.lessons || 0, les = LESSONS[n]; curLesson = les;
      return les.say;
    },
    lessonEnd: () => curLesson.after(curLesson._sc || 0),
  });
  partner.lessonStart = 'ida'; partner.lessonEnd = 'ida';

  // ---- fishing with Fen, once the rod is home
  const PD = GEO.pond, FS = at(PD.x + 3.2, PD.z - 1.2);
  ctx.addTarget({ id: 'fish', at: () => FS, r: 1.8, label: 'FISH', when: () => (flags.quests?.rod || 0) >= 100, run: () => {
    ctx.trace({ title: 'CAST THE LINE', rune: Math.random() < 0.5 ? 'wave' : 'hook', color: '#8fd6cc' }, (sc) => { fishScore = sc; ctx.talk('fishCaught'); });
  } });
  let fishScore = 0;
  const CATCH = [
    [0.85, () => tier() >= 1 && Math.random() < 0.4
      ? [L('n', 'You pull up a fish with a person\'s eyes. Brown, and patient, and a bit sad.'), L('fen', '...', { slow: true }), L('n', 'Fen takes it off the hook and puts it back very gently. She doesn\'t say anything for a long time.'), L('fen', 'he had brown eyes.')]
      : [L('n', 'A fat silver fish, flapping and furious.'), L('fen', "hm. that's a good one. ansel used to—"), L('fen', '...never mind. keep it.'), L('n', 'You sell it to Fen for 6✦. She pretends not to want it.', { act: () => addCoins(6) })]],
    [0.6, () => [L('n', 'A small speckled fish.'), L('fen', 'hm. fine.'), L('n', '+3✦', { act: () => addCoins(3) })]],
    [0.35, () => [L('n', 'A boot.'), L('fen', "that's my boot. i've been looking for that."), L('fen', '...i don\'t own boots.')]],
    [0, () => [L('n', 'The line goes slack. Nothing.'), L('fen', "don't scare the fish.")]],
  ];
  scripts.fishCaught = () => CATCH.find(([t]) => fishScore >= t)[1]().map(l => (l.text ? l : { ...l, text: '✦' }));
  partner.fishCaught = 'fen';

  // ---- shops: Hettie's buns (once she has her pinch back), Wick's lamp oil (once you know the light)
  const coins = () => flags.coins || 0;
  const buy = (cost, ok, then) => coins() >= cost ? [L('n', `You hand over ${cost}✦.`, { act: () => { addCoins(-cost); ok(); } }), ...then] : [L('n', "You haven't got enough. You turn out your pockets. A button, a bit of string, a feeling you've forgotten something.")];
  const fixN = (lines) => lines.map(l => (l.text === '' ? { ...l, text: '✦' } : l));
  const HS = at(-12.8, 13.4), WS = at(7.4, 12.2);
  for (const [p, col] of [[HS, 0xd86a5a], [WS, 0x3a3a5a]]) {
    const g = new THREE.Group(); g.position.copy(p); root.add(g);
    g.add(K.box(1.6, 0.9, 0.7, wood, 0, 0.45, 0, 0.03));
    for (const sx of [-1, 1]) g.add(K.box(0.08, 1.9, 0.08, dark, sx * 0.75, 0.95, -0.3, 0.02));
    const aw = K.box(1.9, 0.08, 1.0, K.toon(col, 0.2), 0, 1.9, -0.05, 0.03); aw.rotation.x = 0.25; g.add(aw);
    colliders.push({ x: p.x, z: p.z, rot: 0, hw: 0.8, hd: 0.35 });
  }
  ctx.addTarget({ id: 'bunStall', at: () => HS, r: 2, label: 'SHOP', when: () => (flags.quests?.pinch || 0) >= 100, run: () => ctx.talk('bunStall') });
  ctx.addTarget({ id: 'oilCart', at: () => WS, r: 2, label: 'SHOP', when: () => !!flags.kindle, run: () => ctx.talk('oilCart') });
  Object.assign(scripts, {
    bunStall: () => [L('hettie', `Bun stall's open! Pay what you like, love, so long as what you like is the price. (You have ${coins()}✦)`, { choices: [
      { text: 'Sweetbun (5✦)', next: fixN(buy(5, () => ctx.heal(), [L('hettie', 'Fixes anything!')])) },
      ...(flags.recipe ? [] : [{ text: "Gran's recipe (40✦)", next: fixN(buy(40, () => { flags.recipe = true; player.maxHp += 10; player.hp = player.maxHp; quests.notify('MAX HEALTH +10', "Gran's recipe", '#ffb877'); }, [L('hettie', "Gran's own. Don't show Maple, she'll put rosemary in it.")])) }]),
      { text: 'Just looking', next: [L('hettie', 'Looking is free! Smelling is free! Eating is five.')] },
    ] })],
    oilCart: () => [L('wick', `Oil. Wicks. Light. (You have ${coins()}✦)`, { choices: [
      { text: 'Lamp oil (15✦): refill mana', next: fixN(buy(15, () => { player.mp = player.maxMp; }, [L('wick', 'Burns clean.')])) },
      ...((flags.wicks || 0) < 3 ? [{ text: `A longer wick (${30 + (flags.wicks || 0) * 15}✦): +10 max mana`, next: fixN(buy(30 + (flags.wicks || 0) * 15, () => { flags.wicks = (flags.wicks || 0) + 1; player.maxMp += 10; player.mp = player.maxMp; quests.notify('MAX MANA +10', 'A longer wick', '#c8b88a'); }, [L('wick', 'Longer wick, longer light.'), L('wick', 'Not forever, though.', { slow: true })])) }] : []),
      { text: 'Nothing', next: [L('wick', 'Evening, then.')] },
    ] })],
  });
  partner.bunStall = 'hettie'; partner.oilCart = 'wick';

  // ---- Windmill Hill: a lookout on the rim. The sails turn. There isn't any wind.
  const WM = GEO.windmill, wmP = at(WM.x, WM.z);
  const mill = new THREE.Group(); mill.position.copy(wmP); mill.rotation.y = Math.atan2(-WM.x, -WM.z); root.add(mill); // it faces the village
  mill.add(K.mesh(new THREE.CylinderGeometry(1.5, 2.2, 6, 10).translate(0, 3, 0), K.toon(0xe8dcc4, 0.15)));
  mill.add(K.mesh(new THREE.ConeGeometry(1.9, 1.8, 10).translate(0, 6.9, 0), K.toon(0x7a4a3a, 0.15)));
  mill.add(K.box(0.8, 1.4, 0.1, K.toon(0x5a3a28, 0.15), 0, 0.7, 2.0, 0.03));
  const sails = new THREE.Group(); sails.position.set(0, 5.4, 1.8); mill.add(sails);
  for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; sails.add(arm); arm.add(K.box(0.16, 4.2, 0.1, wood, 0, 2.1, 0, 0.02), K.box(0.9, 3.2, 0.04, K.toon(0xf2ece0, 0.3), 0.5, 2.5, 0.05, 0.02)); }
  sails.add(K.mesh(new THREE.SphereGeometry(0.3, 10, 8), dark));
  colliders.push({ x: wmP.x, z: wmP.z, rot: 0, hw: 2.0, hd: 2.0 });
  const bench = at(WM.x + Math.sin(mill.rotation.y) * 4.5, WM.z + Math.cos(mill.rotation.y) * 4.5);
  { const b = K.box(1.6, 0.1, 0.45, wood, bench.x, bench.y + 0.45, bench.z, 0.03); b.rotation.y = mill.rotation.y; root.add(b); }
  S('lookout', bench, 1.4); S('windmill', wmP, 5);
  ctx.addTarget({ id: 'lookout', at: () => bench, r: 2.2, label: 'LOOK', run: () => ctx.talk('lookout', () => {
    if ((flags.spells || []).includes('meteor')) return;
    ctx.trace({ title: 'A FALLING STAR', rune: 'star', color: '#ff8c5a' }, () => { ctx.learnSpell?.('meteor'); ctx.talk('lookoutStar'); });
  }) });
  scripts.lookout = () => [
    L('n', 'From the top of the hill you can see the whole crater. The village in the middle like a button on a coat.', { cam: 'look square' }),
    L('n', 'The road, threading out east. Smoke, very far off, from Ember Hollow.'),
    ...(tier() >= 2 ? [L('n', "The lanterns are still in the statue's hand. From up here the hand doesn't look like it's holding them up.", { slow: true }), L('n', 'It looks like it\'s holding them down.')]
      : tier() >= 1 ? [L('n', "From up here, the village's streets go round in a spiral. You've never noticed that from the ground.")] : [L('mote', "It's very round. Craters are, I suppose.")]),
    L('n', 'Behind you the sails go round, and round. There isn\'t any wind.', { cam: 'look windmill' }),
    ...((flags.spells || []).includes('meteor') ? [] : [L('n', 'A star comes loose from the sky and falls, slow, right into the middle of the crater. Nobody in the village looks up.', { slow: true }), L('mote', '...I know how to do that.')]),
  ];
  scripts.lookoutStar = () => [
    L('n', 'Your hand draws five points without asking you. Somewhere up there, something very heavy notices.'),
    L('mote', "That one's... that one's a lot. I should save that one."),
  ];

  // ---- the Old Quarry: dig, and the crater gives things back
  const QY = GEO.quarry, qc = at(QY.x, QY.z);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.2, r = 9.5 + (i % 3); const x = QY.x + Math.cos(a) * r, z = QY.z + Math.sin(a) * r; const b = K.box(1.6 + (i % 2), 1.2 + (i % 3) * 0.5, 1.4, stone, x, gy(x, z) + 0.5, z, 0.04); b.rotation.y = a; root.add(b); colliders.push({ x, z, rot: a, hw: (1.6 + (i % 2)) / 2, hd: 0.7, top: 1.4 + (i % 3) * 0.5 }); }
  const mound = (p) => { const m = K.mesh(new THREE.SphereGeometry(0.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), soil, p.x, p.y, p.z); m.scale.y = 0.45; root.add(m); return m; };
  const rise = (obj, to, dur = 1.4) => { const y0 = obj.position.y, t0 = performance.now(); const step = () => { const u = Math.min(1, (performance.now() - t0) / 1000 / dur); obj.position.y = y0 + (to - y0) * (1 - (1 - u) ** 3); if (u < 1) requestAnimationFrame(step); }; step(); };
  // melted armour: a breastplate that has run like wax
  const AP = at(QY.x - 3.5, QY.z + 1.5), armour = new THREE.Group(); root.add(armour);
  { const rust = new THREE.MeshPhongMaterial({ color: 0x8a7a6a, specular: 0xffe0b0, shininess: 60 });
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), rust); plate.scale.set(1, 0.7, 0.6); plate.rotation.x = -1.2; armour.add(K.ink(plate));
    for (let i = 0; i < 4; i++) { const drip = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3 + i * 0.08, 3, 6), rust); drip.position.set(-0.3 + i * 0.2, -0.05, 0.25); drip.rotation.x = 1.4; armour.add(drip); } }
  // the mural: a slab with a scorched picture on it
  const MP = at(QY.x + 2.5, QY.z - 4), mural = new THREE.Group(); root.add(mural); mural.rotation.y = Math.atan2(qc.x - MP.x, qc.z - MP.z);
  { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192; const g = cv.getContext('2d');
    g.fillStyle = '#8a8070'; g.fillRect(0, 0, 256, 192);
    const grd = g.createRadialGradient(128, 70, 10, 128, 70, 140); grd.addColorStop(0, 'rgba(30,20,20,0)'); grd.addColorStop(1, 'rgba(30,20,20,.7)'); g.fillStyle = grd; g.fillRect(0, 0, 256, 192);
    g.strokeStyle = '#2a1e1a'; g.fillStyle = '#2a1e1a'; g.lineWidth = 3;
    // a tall figure in a pointed hat, arms up; a spiral above; little figures; a curved line of the crater
    g.beginPath(); g.moveTo(128, 30); g.lineTo(116, 62); g.lineTo(140, 62); g.closePath(); g.fill();
    g.beginPath(); g.arc(128, 70, 8, 0, 6.3); g.fill(); g.fillRect(121, 78, 14, 44);
    g.beginPath(); g.moveTo(122, 84); g.lineTo(104, 58); g.moveTo(134, 84); g.lineTo(152, 58); g.stroke();
    g.beginPath(); for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 4.5, r = 22 * (1 - i / 60) + 2; g.lineTo(128 + Math.cos(a) * r, 20 + Math.sin(a) * r * 0.6); } g.stroke();
    for (let i = 0; i < 9; i++) { const x = 30 + i * 24 + (i > 4 ? 18 : 0), y = 150 + (i % 2) * 6; if (Math.abs(x - 128) < 26) continue; g.beginPath(); g.arc(x, y - 12, 4, 0, 6.3); g.fill(); g.fillRect(x - 3, y - 8, 6, 14); }
    g.beginPath(); g.ellipse(128, 170, 120, 18, 0, 0, Math.PI); g.stroke();
    g.fillStyle = 'rgba(20,10,10,.55)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(Math.random() * 256, Math.random() * 192, Math.random() * 14, 0, 6.3); g.fill(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    mural.add(K.box(2.4, 1.9, 0.3, stone, 0, 0.95, 0, 0.04)); colliders.push({ x: MP.x, z: MP.z, rot: mural.rotation.y, hw: 1.2, hd: 0.2, top: 2.0 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.65), new THREE.MeshBasicMaterial({ map: tex })); face.position.set(0, 0.95, 0.16); mural.add(face); }
  // the husk: Mote-shaped, empty, like a cicada's skin. Sitting, facing the village.
  const HP = at(QY.x + 1.5, QY.z + 4.5), husk = new THREE.Group(); root.add(husk);
  if (ctx.wizard) {
    const skin = new THREE.MeshPhongMaterial({ color: 0xc89a5a, specular: 0xffe8c0, shininess: 90, transparent: true, opacity: 0.72 });
    const c = ctx.wizard.clone(true); c.traverse(o => { if (o.isMesh) { o.material = o.material?.side === THREE.BackSide ? o.material : skin; o.castShadow = false; } });
    c.position.set(0, -0.35, 0); c.rotation.set(0.2, 0, 0); husk.add(c);
    const split = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.04), K.basic(0x1a1008)); split.position.set(0, 1.2, -0.42); husk.add(split);
  }
  husk.rotation.y = Math.atan2(GEO.home.x - HP.x, GEO.home.z - HP.z);
  const DIGS = [['digArmour', AP, armour, 0.25], ['digMural', MP, mural, 0], ['digHusk', HP, husk, 0]];
  for (const [id, p, obj, dy] of DIGS) {
    const done = (flags.dug || {})[id];
    obj.position.set(p.x, p.y + (done ? dy : -2.6), p.z);
    const m = mound(p); m.visible = !done; obj.userData.mound = m;
    S(id, p, 0.9);
    const tg = { id, at: () => p, r: 1.9, label: done ? 'LOOK' : 'DIG', run: () => ctx.talk((flags.dug || {})[id] ? id + 'Look' : id) }; obj.userData.tg = tg; ctx.addTarget(tg);
  }
  const dig = (id) => { (flags.dug ||= {})[id] = true; const d = DIGS.find(x => x[0] === id); d[2].userData.mound.visible = false; rise(d[2], d[1].y + d[3]); P.burst(V(d[1].x, d[1].y + 0.4, d[1].z), 40, 5, [[0.5, 0.4, 0.3], [0.7, 0.55, 0.4]], 0.35, 0.8, { up: 3 }); d[2].userData.tg.label = 'LOOK'; };
  Object.assign(scripts, {
    digArmour: () => [L('n', 'You dig. Something metal.', { cam: 'two digArmour mote', act: () => dig('digArmour') }),
      L('n', "A breastplate. It has melted, and run, and set again, like a candle somebody left in a window.", {}),
      L('mote', 'Somebody was wearing this.'), L('n', 'Inside, where a heart would go, the metal has run thinnest.'), L('mote', "I hope they weren't. I hope it was on a stand.")],
    digArmourLook: () => [L('n', 'The melted breastplate. You hope it was on a stand.')],
    digMural: () => [L('n', 'You dig, and the spade scrapes flat stone. You keep going.', { cam: 'two digMural mote', act: () => dig('digMural') }),
      L('n', 'A slab, carved and scorched. A tall figure in a pointed hat with both arms up. Above him, a spiral.', { cam: 'look digMural' }),
      L('n', 'Small figures all around the edge, running. A curved line under everything, like the rim of a bowl.'),
      L('mote', "...That's a very big hat."), L('whiskers', '......', { slow: true }), L('mote', "It's just a picture, Whiskers. It's very old.")],
    digMuralLook: () => [L('n', 'The scorched mural. The tall figure. The spiral. The little people, running.')],
    digHusk: () => [L('n', 'You dig. The dirt here is soft and warm, and comes away in one piece, like a lid.', { cam: 'two digHusk mote', act: () => dig('digHusk') }),
      L('n', 'Something sits up out of the ground.', { cam: 'two digHusk mote slow' }),
      L('n', "It's you.", { slow: true }),
      L('n', "Or it's shaped like you. Amber, and hollow, and split down the back, the way a cicada's skin is split when the cicada has gone.", {}),
      L('n', 'It is sitting with its hands in its lap. It is facing the village.'),
      L('mote', '...Whiskers?'),
      L('whiskers', 'Mrow.', { cam: 'close whiskers' }),
      L('n', 'Whiskers walks over to it, very calmly, and sits beside it. As if this was its usual spot.', { slow: true }),
      L('mote', "Let's... let's go home. Let's go home, Whiskers.", { act: () => { flags.husk1 = true; quests.notify('A HUSK', 'In the Old Quarry', '#c89a5a'); } })],
    digHuskLook: () => [L('n', 'The husk sits where you left it, facing the village. It is still there every time you come back.')],
  });
  partner.digArmour = partner.digMural = partner.digHusk = 'mote';

  // ---- Bramblewood: a ring of dark trees, and something in the clearing
  const BW = GEO.bramble, bc = at(BW.x, BW.z);
  const trunk = K.toon(0x2e2420, 0.1), crown = K.toon(0x24402e, 0.12);
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2, r = 11 + (i % 3) * 1.5, x = BW.x + Math.cos(a) * r, z = BW.z + Math.sin(a) * r, y = gy(x, z), h = 7 + (i % 4) * 1.2;
    root.add(K.mesh(new THREE.CylinderGeometry(0.35, 0.6, h, 7).translate(0, h / 2, 0), trunk, x, y, z));
    root.add(K.mesh(new THREE.ConeGeometry(2.2, h * 0.75, 8).translate(0, h * 0.95, 0), crown, x, y, z));
    if (i % 4 !== 0) colliders.push({ x, z, rot: 0, hw: 0.6, hd: 0.6 });
  }
  const shrine = new THREE.Group(); shrine.position.copy(bc); root.add(shrine);
  shrine.add(K.box(1.2, 1.4, 0.4, stone, 0, 0.7, 0, 0.04));
  const tablet = K.box(0.7, 0.9, 0.08, K.toon(0xb8b0a0, 0.25), 0, 0.85, 0.24, 0.02); shrine.add(tablet);
  colliders.push({ x: bc.x, z: bc.z, rot: 0, hw: 0.6, hd: 0.25 });
  let guard = null;
  S('shrine', bc, 1.2);
  ctx.addTarget({ id: 'shrine', at: () => V(bc.x, bc.y, bc.z + 1), r: 1.8, label: 'READ', when: () => !!flags.brambleDone && !flags.brambleRead, run: () => ctx.talk('shrine', () => {
    ctx.trace({ title: 'A MOUNTAIN', rune: 'mountain', color: '#e6c48f' }, () => { ctx.learnSpell?.('earth'); ctx.talk('shrineEnd'); });
  }) });
  scripts.shrine = () => [
    L('n', 'A stone tablet in the middle of the clearing, a rune cut into it, deep and careful.', { cam: 'look shrine push' }),
    L('n', 'Under the rune, a line of writing. The handwriting is yours.', { slow: true }),
    L('n', '"For later."'),
    L('n', 'You trace the rune with a finger, and something in your chest gets a little bigger.', { act: () => { flags.brambleRead = true; player.maxMp += 10; player.mp = player.maxMp; quests.notify('MAX MANA +10', 'A rune tablet', '#c8b0ff'); } }),
    L('mote', "Who leaves things for later in the middle of a wood?"),
    L('n', 'The rune is a mountain. Your finger is already moving.'),
  ];
  scripts.shrineEnd = () => [
    L('n', 'The ground under your feet hums, a long way down, like something very big turning over in its sleep.'),
    L('mote', 'Oh. Oh, I like that one.'),
    L('n', 'Whiskers has climbed onto the tablet and is pretending this was its idea.'),
  ];

  // ---- per frame
  function update(dt, time) {
    sails.rotation.z -= dt * 0.6;
    if (gardenWait > 0) gardenWait -= dt;
    if (coins() !== coinShown) { coinShown = coins(); coinEl.textContent = coinShown ? `✦ ${coinShown}` : ''; }
    coinEl.style.display = state.mode === 'title' ? 'none' : 'block';
    if (flags.garden >= 3 && tier() >= 1) for (const s of sprouts) { const f = s.userData.flower; const a = Math.atan2(player.pos.x - (G.x + s.position.x), player.pos.z - (G.z + s.position.z)); f.rotation.set(0.6, a, 0, 'YXZ'); }
    if (state.mode !== 'play' || state.indoor) return;
    // Bramblewood's guard
    const dB = Math.hypot(player.pos.x - BW.x, player.pos.z - BW.z);
    if (!flags.brambleDone) {
      if (!guard && dB < 13) { guard = ctx.spawn('brute', BW.x, BW.z + 2, { elite: true }); if (guard) { guard.aggro = true; ctx.banner?.('BRAMBLEWOOD<small>something was waiting</small>', 2.4); } }
      if (guard && guard.dead) { if (guard.hp <= 0) { flags.brambleDone = true; addCoins(15); P.burst(V(bc.x, bc.y + 1, bc.z), 40, 5, [[1.6, 1.2, 3], [2.4, 2, 3]], 0.3, 1, { up: 2 }); } guard = null; }
    }
  }
  function subject(id) { return subjects[id] || null; }
  const markers = { garden: () => G, quarry: () => qc, windmill: () => wmP, bramble: () => bc };
  return { update, subject, scripts, partner, markers, addCoins };
}
