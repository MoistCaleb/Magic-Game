// Dialogue box: portrait, name, typewriter text. Tap (or Space / Enter / E) to
// finish the line, tap again for the next one. A line can carry `choices`
// ([{ text, next }]) and an `act` callback that runs when the line shows.

export function createDialogue(cast) {
  const el = document.createElement('div');
  el.id = 'dlg'; el.className = 'hidden';
  el.innerHTML = '<div class="dbox"><div class="dport"><img alt=""></div><div class="dmain"><div class="dname"></div><div class="dtext"></div><div class="dchoices"></div><div class="dnext">▼</div></div></div>';
  document.body.appendChild(el);
  const img = el.querySelector('img'), nameEl = el.querySelector('.dname'), textEl = el.querySelector('.dtext');
  const choicesEl = el.querySelector('.dchoices'), nextEl = el.querySelector('.dnext'), portEl = el.querySelector('.dport');

  let lines = null, i = 0, shown = 0, full = '', done = null, typing = false, cps = 42, onLine = null;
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
    full = L.text; shown = 0; typing = true; textEl.textContent = '';
    choicesEl.innerHTML = ''; nextEl.style.visibility = 'hidden';
    cps = L.slow ? 16 : 42;
    if (L.act) L.act();
    if (onLine) onLine(L);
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
    shown += dt * cps;
    const n = Math.min(full.length, shown | 0);
    textEl.textContent = full.slice(0, n);
    if (n >= full.length) finishTyping();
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
