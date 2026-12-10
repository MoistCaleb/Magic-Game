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
};

// ctx.markers: { id: () => {x, z} } world positions the quests point at
export const QUESTS = {
  glimmer: {
    title: 'The Glimmer', main: true,
    stages: {
      10: { text: 'Whiskers spotted something sparkly past the square, to the northwest. Go and look.', marker: 'shard' },
      20: { text: 'Touching the shard brought an old road back out of the mist. Follow it east.', marker: 'emberGate' },
      30: { text: 'The road led to Ember Hollow, a scorched bowl that still glows. Explore it. (The story continues in a future update.)', marker: 'ember' },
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
  let prevMode = null;
  function openJournal() {
    if (ctx.state.mode !== 'play') return;
    prevMode = ctx.state.mode; ctx.state.mode = 'journal'; ctx.stopInput();
    renderJournal(); jour.classList.remove('hidden');
  }
  function closeJournal() { jour.classList.add('hidden'); if (ctx.state.mode === 'journal') ctx.state.mode = prevMode || 'play'; }
  function renderJournal() {
    const qs = Q(), active = [], done = [];
    for (const id in qs) (qs[id] >= 100 ? done : active).push(id);
    active.sort((a, b) => (QUESTS[b].main ? 1 : 0) - (QUESTS[a].main ? 1 : 0));
    const qhtml = (id, isDone) => {
      const def = QUESTS[id], st = def.stages[qs[id]];
      return `<div class="jq${isDone ? ' done' : ''}${flags.tracked === id ? ' tracked' : ''}" data-q="${id}"><div class="jt">${def.main ? '◆ ' : ''}${def.title}${flags.tracked === id && !isDone ? '<span>tracking</span>' : ''}</div><div class="jd">${st ? st.text : ''}</div></div>`;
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
    for (const [e, a] of cardEls) { const d = Math.atan2(Math.sin(a), Math.cos(a)); e.style.transform = `translateX(${(d / (Math.PI / 2)) * W}px)`; e.style.opacity = Math.abs(d) > Math.PI / 2 + 0.2 ? 0 : 1; }
    const tq = flags.tracked && QUESTS[flags.tracked], st = tq && tq.stages[Q()[flags.tracked]];
    const mk = st && st.marker && ctx.markers[st.marker]?.();
    comp.classList.toggle('hidden', ctx.state.mode === 'title');
    if (mk) {
      const dx = mk.x - ctx.player.pos.x, dz = mk.z - ctx.player.pos.z, dist = Math.hypot(dx, dz);
      const a = Math.atan2(dx, -dz); // 0 = north (screen up)
      const clamped = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, a));
      pin.style.transform = `translateX(${(clamped / (Math.PI / 2)) * W}px)`; pin.style.opacity = 1;
      distEl.textContent = dist < 4 ? '' : `${Math.round(dist)}m`;
    } else { pin.style.opacity = 0; distEl.textContent = ''; }
  }

  return { stage, setStage, give, take, has, skillMult, addSkillXp, update, notify, openJournal, closeJournal };
}
