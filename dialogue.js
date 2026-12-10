// Dialogue box: portrait, name, typewriter text. Tap (or Space / Enter / E) to
// finish the line, tap again for the next one. A line can carry `choices`
// ([{ text, next }]) and an `act` callback that runs when the line shows.
// Text can hold "[pause]" (a beat) and "{tk}" (a click). Each speaker has a voice: a blip
// per couple of letters (cast[who].voice = { f, wave, vol, creep }), and a speed (cps).
// creep (0..1) is corruption: the blip wobbles, doubles, and the text shivers.

const PAUSE = 0.7;
export function createDialogue(cast, getAudio) {
  if (!document.getElementById('dlgfx')) {
    const st = document.createElement('style'); st.id = 'dlgfx';
    st.textContent = '#dlg .dtext.creep{animation:dshiv .09s steps(2) infinite}@keyframes dshiv{0%{transform:translate(0,0)}50%{transform:translate(.6px,-.5px)}100%{transform:translate(-.5px,.4px)}}';
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.id = 'dlg'; el.className = 'hidden';
  el.innerHTML = '<div class="dbox"><div class="dport"><img alt=""></div><div class="dmain"><div class="dname"></div><div class="dtext"></div><div class="dchoices"></div><div class="dnext">▼</div></div></div>';
  document.body.appendChild(el);
  const img = el.querySelector('img'), nameEl = el.querySelector('.dname'), textEl = el.querySelector('.dtext');
  const choicesEl = el.querySelector('.dchoices'), nextEl = el.querySelector('.dnext'), portEl = el.querySelector('.dport');

  let lines = null, i = 0, shown = 0, full = '', done = null, typing = false, cps = 42, onLine = null, marks = {}, wait = 0, last = 0, voice = null;
  const api = {
    active: false, speaker: null,
    // lines: [{ who, text, act?, choices? }]; onLineCb(line) is called as each line starts
    run(ls, cb, onLineCb) { lines = ls; i = 0; done = cb; onLine = onLineCb; api.active = true; el.classList.remove('hidden'); show(); },
    advance, update,
  };
  function show() {
    const L = lines[i], who = cast[L.who] || { name: L.who };
    api.speaker = L.who;
    nameEl.textContent = who.name; nameEl.style.color = who.color || '#ffd9a8';
    portEl.classList.toggle('hidden', !who.portrait);
    if (who.portrait) img.src = who.portrait;
    portEl.style.borderColor = who.color || '#c9b3ff';
    parse(L.text); shown = 0; last = 0; wait = 0; typing = true; textEl.textContent = '';
    choicesEl.innerHTML = ''; nextEl.style.visibility = 'hidden';
    voice = who.voice || null;
    cps = L.slow || !L.text.replace(/\[pause\]/g, '').trim() ? 14 : (who.cps || 40);
    textEl.classList.toggle('creep', (voice?.creep || 0) > 0.55);
    if (L.act) L.act();
    if (onLine) onLine(L);
  }
  // strip the markup into a display string plus what happens at each letter
  function parse(t) {
    marks = {}; full = '';
    const re = /\[pause\]|\{tk\}/g; let k = 0, m;
    while ((m = re.exec(t))) {
      full += t.slice(k, m.index); k = re.lastIndex;
      const at = full.length;
      if (m[0] === '{tk}') { (marks[at] ||= []).push('tk'); full += 'tk'; }
      else (marks[at] ||= []).push('pause');
    }
    full += t.slice(k);
    const lead = full.length - full.trimStart().length; // markup at the start leaves a space
    if (lead) { full = full.slice(lead); const m2 = {}; for (const k2 in marks) m2[Math.max(0, k2 - lead)] = marks[k2]; marks = m2; }
    if (!full.trim()) full = '...';
  }
  function blip(ch) {
    const ctx = getAudio?.(); if (!ctx || !voice) return;
    const c = voice.creep || 0, t = ctx.currentTime;
    let f = voice.f * (1 + (Math.random() - 0.5) * (0.06 + c * 0.5));
    if (c > 0.3 && Math.random() < c * 0.25) f *= 0.5; // a word drops an octave
    const g = ctx.createGain(); g.connect(ctx.destination);
    const vol = (voice.vol ?? 0.06), dur = voice.dur ?? 0.055;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const osc = (fr) => { const o = ctx.createOscillator(); o.type = voice.wave || 'square'; o.frequency.setValueAtTime(fr, t); if (voice.slide) o.frequency.exponentialRampToValueAtTime(fr * voice.slide, t + dur); o.connect(g); o.start(t); o.stop(t + dur + 0.01); };
    osc(f); if (c > 0.2) osc(f * (1.03 + c * 0.04)); // corruption doubles the voice, slightly out of tune
  }
  function click() {
    const ctx = getAudio?.(); if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(2600, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.025);
    g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.03);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.04);
  }
  function finishTyping() {
    typing = false; textEl.textContent = full;
    const L = lines[i];
    if (L.choices) {
      for (const c of L.choices) {
        const b = document.createElement('div'); b.className = 'dchoice'; b.textContent = c.text;
        b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pick(c); });
        choicesEl.appendChild(b);
      }
    } else nextEl.style.visibility = 'visible';
  }
  function pick(c) {
    if (c.next) { lines = c.next; i = 0; show(); } else end();
  }
  function advance() {
    if (!api.active) return;
    if (typing) return finishTyping();
    if (lines[i].choices) return;
    if (++i >= lines.length) end(); else show();
  }
  function end() {
    api.active = false; api.speaker = null; el.classList.add('hidden');
    const cb = done; done = null; lines = null; if (cb) cb();
  }
  function update(dt) {
    if (!api.active || !typing) return;
    if (wait > 0) { wait -= dt; return; }
    shown += dt * cps;
    let n = Math.min(full.length, shown | 0);
    for (let j = last; j < n; j++) { // letters typed this frame: sounds and beats
      const mk = marks[j];
      if (mk) {
        if (mk.includes('tk')) click();
        if (mk.includes('pause') && j >= last) { delete marks[j]; n = j; shown = j; wait = PAUSE; break; }
      }
      if (/[a-z0-9]/i.test(full[j]) && j % 2 === 0) blip(full[j]);
    }
    last = n;
    textEl.textContent = full.slice(0, n);
    if (n >= full.length && wait <= 0) finishTyping();
  }
  el.addEventListener('pointerdown', e => { e.preventDefault(); advance(); });
  addEventListener('keydown', e => { if (api.active && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') && !e.repeat) { e.preventDefault(); advance(); } });
  return api;
}

// Render a 3D model to a small portrait image (data URL), using the main
// renderer for one frame while the title screen hides the canvas.
export function renderPortrait(THREE, renderer, object, { size = 192, y = 1.4, dist = 3, bg = 0x3a2c66, fov = 30, look } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  scene.add(new THREE.HemisphereLight(0xfff0f0, 0x6a5a9a, 1.6));
  const key = new THREE.DirectionalLight(0xfff2e0, 2.2); key.position.set(2, 3, 4); scene.add(key);
  const parent = object.parent, pos = object.position.clone(), rot = object.rotation.clone(), vis = object.visible;
  scene.add(object); object.position.set(0, 0, 0); object.rotation.set(0, 0, 0); object.visible = true;
  object.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(fov, 1, 0.1, 50);
  cam.position.set(0.5, y + 0.15, dist); cam.lookAt(0, look ?? y, 0);
  const pr = renderer.getPixelRatio(), cv = renderer.domElement, px = Math.round(size * pr);
  const oldVp = renderer.getViewport(new THREE.Vector4()), oldTarget = renderer.getRenderTarget(), oldAuto = renderer.autoClear;
  renderer.setRenderTarget(null); renderer.autoClear = true;
  renderer.setViewport(0, 0, size, size); renderer.setScissor(0, 0, size, size); renderer.setScissorTest(true);
  renderer.render(scene, cam);
  const out = document.createElement('canvas'); out.width = out.height = size;
  out.getContext('2d').drawImage(cv, 0, cv.height - px, px, px, 0, 0, size, size);
  renderer.setScissorTest(false); renderer.setViewport(oldVp); renderer.setRenderTarget(oldTarget); renderer.autoClear = oldAuto;
  scene.remove(object); if (parent) parent.add(object);
  object.position.copy(pos); object.rotation.copy(rot); object.visible = vis;
  return out.toDataURL('image/png');
}
