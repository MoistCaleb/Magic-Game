// RPG layer: quests with stages, a journal, a compass with quest markers,
// pocket items, and spell skills that improve by use (Skyrim-style).
// Everything persists in the save's `flags`.

export const SCHOOLS = {
  arcane: { name: 'Arcane', color: '#8fd8ff' },
  fire: { name: 'Fire', color: '#ffb347' },
  frost: { name: 'Frost', color: '#c9f6ff' },
  storm: { name: 'Storm', color: '#d8b8ff' },
};
const skillNeed = (lv) => Math.round(160 * Math.pow(lv, 1.4)); // damage dealt to go from lv to lv+1

export const ITEMS = {
  marble: { name: "Bun's Lucky Marble", text: 'A glass marble with a swirl of blue in it. Bun says it is lucky. It is a bit sticky.' },
  shell: { name: 'Shiny Shell', text: 'An iridescent wing-case, green-gold, the size of your palm. Bun found it "in Whiskers\' bed".' },
  sunpetal: { name: 'Sunpetal', text: 'A small gold flower from the Windmoor. It smells like the first warm morning of the year, and it is warm to hold.' },
  page7: { name: 'Page 7', text: 'A page of the town register, a bit damp. A column of surnames. The last line has been rubbed out so hard the paper has gone thin.' },
  medal: { name: 'Municipal Medal', text: 'A tin medal that says FOR SERVICES. Mayor Pudding pinned it on you with enormous ceremony and only slightly into your skin.' },
  glasses: { name: "Ida's Spectacles", text: 'Wire reading spectacles. There is a folded piece of paper tucked into the case.' },
  goldstar: { name: 'Gold Star', text: "A paper gold star from Ida's desk. She gave it to you very seriously and then looked as if she might cry." },
  rod: { name: 'Old Fishing Rod', text: 'A fishing rod that stood out in the millpond for years. Carved into the handle, small: A.' },
  fenstone: { name: 'Skimming Stone', text: "A flat grey stone. fen says it skips eleven times. it has never been thrown." },
  verse: { name: 'Song Scraps', text: 'Scraps of paper with bits of a lullaby on them, in a hand you almost recognise.' },
  letter: { name: 'Sealed Letter', text: 'Pushed under the empty cottage\'s door from the inside. Addressed: "for whoever drinks the second cup". You haven\'t opened it. Not yet.' },
  ledger: { name: 'Ledger Page', text: 'Torn from a lamplighter\'s ledger. Forty-one lines, one for each Lantern Night. Every line says the same thing: he came back.' },
};
// the lost things on the board; four found and the village is ready for Lantern Night
export const LOST = ['pinch', 'register', 'glasses', 'rod', 'sister', 'verses'];
export const lostFound = (flags) => LOST.filter(id => (flags.quests?.[id] || 0) >= 100).length;

// ctx.markers: { id: () => {x, z} } world positions the quests point at
export const QUESTS = {
  glimmer: {
    title: 'The Glimmer', main: true,
    stages: {
      10: { text: 'Whiskers spotted something sparkly past the square, to the northwest. Go and look.', marker: 'shard' },
      20: { text: 'Touching the shard brought an old road back out of the mist. Follow it east.', marker: 'emberGate' },
      30: { text: (f) => !f.emberLava ? 'The road led to Ember Hollow, a scorched bowl that still glows. Explore it.' : Object.keys(f.tamsin || {}).length < 3 ? `Someone had a workshop on the island in the lava. Find out who. (${Object.keys(f.tamsin || {}).length}/3 notebooks)` : 'Something in the spiral is waiting for its master. Go back to the middle of the workshop.', marker: (f) => f.emberLava ? 'workshop' : 'ember' },
      40: { text: 'Her name was Tamsin Reed. Head home to Brambleford: Lantern Night is coming, and the village is waiting.', marker: 'home' },
      100: { text: 'You remembered the light, and what it cost. The village does not know. Yet.' },
    },
  },
  lantern: {
    title: 'Lantern Night', main: true,
    stages: {
      10: { text: (f) => `Lantern Night is coming, and Mayor Pudding wants help getting ready. Help the village find what it has lost: the Lost & Found board is in the square. (${lostFound(f)}/4 found)${(f.quests?.glimmer || 0) < 40 ? ' And see where the old road goes.' : ''}`, marker: 'board' },
      20: { text: 'Everything is ready. Find Mayor Pudding by the square.', marker: 'pudding' },
      100: { text: "The lanterns went up into the statue's open hand, and stayed there, as if they'd been told to." },
    },
  },
  missing: {
    title: 'The Missing People', main: true,
    stages: {
      10: { text: "The lanterns in the statue's hand are all turned the same way, very slightly, together: toward the marsh past the Drizzlemere. Go and see what they're looking at.", marker: 'marsh' },
      20: { text: 'The fog at the edge of the marsh is as thick as wool, and it does not move for wind or for spells. Something on the other side has a lantern in every window. You will need a light that burns fog. (Act 2 is still being written.)', marker: 'marsh' },
    },
  },
  toll: {
    title: 'The Toll',
    stages: {
      10: { text: 'A very cheerful toad keeps a bridge off the Old Road, in the Drizzlemere. He wants a memory for the toll. He says you\'ve paid before.', marker: 'toll' },
      100: { text: 'The toll-keeper\'s ledger had everyone\'s names in it, and what they paid. Yours too: "MOTE: paid in full. One name."' },
    },
  },
  pinch: {
    title: 'A Pinch of Something',
    stages: {
      10: { text: "Hettie's recipe card says \"a pinch of\" and then a smudge. Her gran's sunpetals used to grow out on the moor past the crater rim, along the old road.", marker: 'sunpetal' },
      20: { text: 'You found a sunpetal on the Windmoor. Take it to Hettie.', marker: 'hettie' },
      100: { text: "Hettie's buns have their missing pinch back. Everyone says they've never tasted better." },
    },
  },
  register: {
    title: 'Page Seven',
    stages: {
      10: { text: 'Page 7 of the town register blew out of the Mayor\'s window. The wind took it northeast across the crater.', marker: 'page7' },
      20: { text: 'You found page 7, caught in a bush. Take it back to Mayor Pudding.', marker: 'pudding' },
      100: { text: 'Page 7 is back in the register. The Mayor read it aloud, all but the last line.' },
    },
  },
  glasses: {
    title: "Ida's Spectacles",
    stages: {
      10: { text: 'Ida has lost her reading spectacles. Shiny things go missing round here. Whiskers likes shiny things.', marker: 'home' },
      20: { text: "The spectacles were under Whiskers' cushion. Take them back to Ida at the schoolhouse.", marker: 'ida' },
      100: { text: 'Ida has her spectacles back, and the old homework folded inside them.' },
    },
  },
  rod: {
    title: 'Out on the Water',
    stages: {
      10: { text: "Somebody's rod has stood in the middle of the millpond for years. fen won't go on the water. Perhaps the water could be made to hold still. (Frost Nova, by the pond?)", marker: 'pond' },
      20: { text: 'You fetched the rod off the ice. Take it to fen.', marker: 'fen' },
      100: { text: 'fen has the rod. She held it for a long time.' },
    },
  },
  sister: {
    title: 'Our Sister',
    stages: {
      10: { text: (f) => `Clover and Pea have lost their sister. They say she likes the well, the schoolhouse and the empty cottage. (${Object.keys(f.sister || {}).length}/3 looked)`, marker: 'sister' },
      20: { text: "You looked everywhere they said. Tell Clover and Pea.", marker: 'twins' },
      100: { text: 'There were never three. Everyone says so.' },
    },
  },
  verses: {
    title: 'The Middle of a Song',
    stages: {
      10: { text: (f) => `Bun's song has a bit missing. Somebody wrote it down once, and the scraps blew away along the old road. (${(f.verses || []).length}/3 found)`, marker: 'verse' },
      20: { text: 'You have all three scraps. Take them to Bun.', marker: 'bun' },
      100: { text: "Bun has the verses. There's still a bit missing. There's always a bit missing." },
    },
  },
  cup: {
    title: 'The Second Cup',
    stages: {
      10: { text: "Maple pours two cups every morning and doesn't know who the second is for. Nobody's lived in the empty cottage for as long as anyone can remember.", marker: 'empty' },
      20: { text: 'A letter was pushed out under the empty cottage\'s door, for whoever drinks the second cup. Maple asked you to keep it. Not yet, dear.' },
    },
  },
  marble: {
    title: "Bun's Lucky Marble",
    stages: {
      10: { text: 'Bun lost a lucky marble out past the flower patches, near the big old stump to the west of the village.', marker: 'marble' },
      20: { text: 'You found the marble. Bring it back to Bun.', marker: 'bun' },
      100: { text: 'Bun got the marble back, and gave you a shiny shell in thanks.' },
    },
  },
};

export function createQuests(ctx) {
  const { flags } = ctx;
  const Q = () => flags.quests || (flags.quests = {});
  const S = () => flags.skills || (flags.skills = {});
  const items = () => flags.items || (flags.items = []);

  // ---- notifications (top-centre, queued)
  const note = document.createElement('div'); note.id = 'qnote'; note.className = 'hidden';
  document.getElementById('hud').appendChild(note);
  const queue = []; let noteT = 0;
  function notify(kind, title, color) { queue.push({ kind, title, color }); }

  // ---- compass
  const comp = document.createElement('div'); comp.id = 'compass';
  comp.innerHTML = '<div class="ctrack"></div><div class="cdist"></div>';
  document.getElementById('hud').appendChild(comp);
  const track = comp.querySelector('.ctrack'), distEl = comp.querySelector('.cdist');
  const marks = { N: 0, E: Math.PI / 2, S: Math.PI, W: -Math.PI / 2 };
  const cardEls = Object.entries(marks).map(([k, a]) => { const e = document.createElement('b'); e.textContent = k; track.appendChild(e); return [e, a]; });
  const pin = document.createElement('i'); pin.className = 'cpin'; track.appendChild(pin);

  // ---- journal
  const jbtn = document.createElement('div'); jbtn.id = 'jbtn'; jbtn.textContent = 'JOURNAL';
  document.getElementById('hud').appendChild(jbtn);
  const jour = document.createElement('div'); jour.id = 'journal'; jour.className = 'hidden';
  document.body.appendChild(jour);
  jbtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); openJournal(); });
  addEventListener('keydown', e => { if (e.code === 'KeyJ' && !e.repeat) { jour.classList.contains('hidden') ? openJournal() : closeJournal(); } });
  jour.addEventListener('pointerdown', e => {
    const c = e.target.closest('[data-c]');
    if (c) { ctx.setCorruption(+c.dataset.c, true); renderJournal(); return; }
    const q = e.target.closest('[data-q]');
    if (q) { flags.tracked = q.dataset.q; renderJournal(); return; }
    if (e.target.closest('.jclose') || e.target === jour) closeJournal();
  });
  let prevMode = null, trackedAt = null;
  function openJournal() {
    if (ctx.state.mode !== 'play') return;
    prevMode = ctx.state.mode; ctx.state.mode = 'journal'; ctx.stopInput();
    renderJournal(); jour.classList.remove('hidden');
  }
  function closeJournal() { jour.classList.add('hidden'); if (ctx.state.mode === 'journal') ctx.state.mode = prevMode || 'play'; }
  function renderJournal() {
    const qs = Q(), active = [], done = [];
    for (const id in qs) if (QUESTS[id]) (qs[id] >= 100 ? done : active).push(id);
    active.sort((a, b) => (QUESTS[b].main ? 1 : 0) - (QUESTS[a].main ? 1 : 0));
    const qhtml = (id, isDone) => {
      const def = QUESTS[id], st = def.stages[qs[id]];
      const txt = st ? (typeof st.text === 'function' ? st.text(flags) : st.text) : '';
      return `<div class="jq${isDone ? ' done' : ''}${flags.tracked === id ? ' tracked' : ''}" data-q="${id}"><div class="jt">${def.main ? '◆ ' : ''}${def.title}${flags.tracked === id && !isDone ? '<span>tracking</span>' : ''}</div><div class="jd">${txt}</div></div>`;
    };
    const sk = Object.keys(SCHOOLS).map(k => { const s = S()[k] || { lv: 1, xp: 0 }; return `<div class="jsk"><b style="color:${SCHOOLS[k].color}">${SCHOOLS[k].name}</b><span>${s.lv}</span><i><u style="width:${Math.min(100, s.xp / skillNeed(s.lv) * 100).toFixed(0)}%;background:${SCHOOLS[k].color}"></u></i></div>`; }).join('');
    const pockets = items().map(id => `<div class="jitem"><b>${ITEMS[id].name}</b><div>${ITEMS[id].text}</div></div>`).join('') || '<div class="jempty">Nothing but lint.</div>';
    jour.innerHTML = `<div class="jbox"><div class="jhead">JOURNAL <span class="jlv">Level ${flags.level || 1}</span><div class="jclose">✕</div></div>
      <div class="jcols"><div class="jcol"><h3>Quests</h3>${active.map(id => qhtml(id, false)).join('') || '<div class="jempty">Nothing to do. Suspicious.</div>'}${done.length ? '<h3>Done</h3>' + done.map(id => qhtml(id, true)).join('') : ''}</div>
      <div class="jcol"><h3>Skills</h3>${sk}<h3>Pockets</h3>${pockets}</div></div>
      <div class="jdev">preview corruption (dev): ${[0, 1, 2, 3].map(n => `<span data-c="${n}"${(flags.corruption || 0) === n ? ' class="on"' : ''}>${n}</span>`).join('')}</div></div>`;
  }

  // ---- quest API
  function stage(id) { return Q()[id] || 0; }
  function setStage(id, st) {
    const qs = Q(), was = qs[id] || 0; if (st <= was) return;
    qs[id] = st;
    if (!was) { notify('QUEST STARTED', QUESTS[id].title); if (!flags.tracked || QUESTS[id].main && !QUESTS[flags.tracked]?.main) flags.tracked = id; }
    else if (st >= 100) { notify('QUEST COMPLETE', QUESTS[id].title); if (flags.tracked === id) flags.tracked = Object.keys(qs).find(k => qs[k] < 100) || null; }
    else notify('QUEST UPDATED', QUESTS[id].title);
    ctx.sfx?.('ultReady');
  }
  function give(id) { if (!items().includes(id)) { items().push(id); notify('ITEM', ITEMS[id].name); } }
  function take(id) { const a = items(), i = a.indexOf(id); if (i >= 0) a.splice(i, 1); }
  const has = (id) => items().includes(id);

  // ---- skills: improve the school you use; every 3 skill-ups is a character level
  function skillMult(school) { return school ? 1 + 0.05 * ((S()[school]?.lv || 1) - 1) : 1; }
  function addSkillXp(school, amt) {
    if (!school) return;
    const s = S()[school] || (S()[school] = { lv: 1, xp: 0 });
    s.xp += amt;
    while (s.xp >= skillNeed(s.lv)) {
      s.xp -= skillNeed(s.lv); s.lv++;
      notify(`${SCHOOLS[school].name.toUpperCase()} INCREASED TO ${s.lv}`, '', SCHOOLS[school].color);
      flags.skillUps = (flags.skillUps || 0) + 1;
      if (flags.skillUps % 3 === 0) { flags.level = (flags.level || 1) + 1; notify('LEVEL UP', `Level ${flags.level}: more health and mana`, '#ffd36b'); ctx.onLevel?.(flags.level); }
    }
  }

  // ---- per frame
  function update(dt) {
    // notifications
    if (noteT > 0) { noteT -= dt; if (noteT <= 0) note.classList.add('hidden'); }
    else if (queue.length) {
      const n = queue.shift();
      note.innerHTML = `<div class="nk"${n.color ? ` style="color:${n.color}"` : ''}>${n.kind}</div>${n.title ? `<div class="nt">${n.title}</div>` : ''}`;
      note.classList.remove('hidden'); note.style.animation = 'none'; void note.offsetWidth; note.style.animation = '';
      noteT = 2.6;
    }
    // compass: the camera always looks north (-z), so bearings map straight across
    const W = comp.clientWidth * 0.42 || 120; // px for ±90°
    const yaw = ctx.camYaw?.() || 0; // the camera can swing round; bearings are drawn relative to where it looks
    for (const [e, a] of cardEls) { const d = Math.atan2(Math.sin(a + yaw), Math.cos(a + yaw)); e.style.transform = `translateX(${(d / (Math.PI / 2)) * W}px)`; e.style.opacity = Math.abs(d) > Math.PI / 2 + 0.2 ? 0 : 1; }
    const tq = flags.tracked && QUESTS[flags.tracked], st = tq && tq.stages[Q()[flags.tracked]];
    const mkId = st && (typeof st.marker === 'function' ? st.marker(flags) : st.marker), mk = mkId && ctx.markers[mkId]?.();
    trackedAt = mk || null;
    comp.classList.toggle('hidden', ctx.state.mode === 'title');
    if (mk) {
      const dx = mk.x - ctx.player.pos.x, dz = mk.z - ctx.player.pos.z, dist = Math.hypot(dx, dz);
      let a = Math.atan2(dx, -dz) + yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); // 0 = screen up
      const clamped = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, a));
      pin.style.transform = `translateX(${(clamped / (Math.PI / 2)) * W}px)`; pin.style.opacity = 1;
      distEl.textContent = dist < 4 ? '' : `${Math.round(dist)}m`;
    } else { pin.style.opacity = 0; distEl.textContent = ''; }
  }

  return { trackedAt: () => trackedAt, stage, setStage, give, take, has, skillMult, addSkillXp, update, notify, openJournal, closeJournal };
}
