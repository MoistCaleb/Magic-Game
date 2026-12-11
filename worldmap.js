// The world map: a pause screen (MAP button or M). A hand-drawn-looking chart of the land
// Mote has remembered: meadow, moor, wood and the scorched hollow, the old road as far as
// it has come back, the places he's found, where he is, and where the tracked quest points.
// Everything he hasn't remembered is mist.

import { GEO, baseGround, fbm } from './world.js';

const B = { x0: -250, x1: 930, z0: -340, z1: 340 }; // the part of the world the chart covers

export function createWorldMap(ctx) {
  const { world, player, state, flags, quests } = ctx;
  const css = document.createElement('style');
  css.textContent = `
  #mbtn { position: absolute; right: max(14px, env(safe-area-inset-right)); top: calc(max(12px, env(safe-area-inset-top)) + 122px); pointer-events: auto; padding: 6px 12px; border-radius: 10px;
    font-size: 11px; font-weight: 900; letter-spacing: .18em; background: rgba(20,10,40,.5); border: 1px solid rgba(255,255,255,.2); }
  #wmap { position: fixed; inset: 0; z-index: 7; display: flex; align-items: center; justify-content: center; padding: 10px; background: rgba(6,3,13,.6); }
  #wmap.hidden { display: none; }
  .mbox { position: relative; max-width: 100%; max-height: 100%; padding: 8px 10px 10px; border-radius: 18px; background: linear-gradient(180deg, #f6ecd8, #e9dcc0); color: #3a2a1e;
    border: 3px solid #1a0f2e; box-shadow: 0 10px 40px rgba(0,0,0,.6); font-family: Georgia, 'Times New Roman', serif; display: flex; flex-direction: column; }
  .mhead { font-weight: 900; letter-spacing: .3em; font-size: 14px; display: flex; align-items: center; gap: 12px; padding: 0 4px 6px; }
  .mhead span.where { font-size: 11px; letter-spacing: .12em; opacity: .7; font-weight: 400; font-style: italic; }
  .mclose { margin-left: auto; font-size: 20px; padding: 0 6px; cursor: pointer; }
  #wmap canvas { position: static; inset: auto; display: block; width: min(980px, calc(100vw - 48px), calc((100vh - 84px) * 1.735)); height: auto; border-radius: 10px; border: 2px solid #c8b48e; background: #ddd0b4; }`;
  document.head.appendChild(css);

  const btn = document.createElement('div'); btn.id = 'mbtn'; btn.textContent = 'MAP';
  document.getElementById('hud').appendChild(btn);
  const wrap = document.createElement('div'); wrap.id = 'wmap'; wrap.className = 'hidden';
  wrap.innerHTML = '<div class="mbox"><div class="mhead">MAP <span class="where"></span><span class="mclose">✕</span></div><canvas></canvas></div>';
  document.body.appendChild(wrap);
  const cv = wrap.querySelector('canvas'), whereEl = wrap.querySelector('.where');
  const W = 1180, H = 680; cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const X = (x) => (x - B.x0) / (B.x1 - B.x0) * W, Z = (z) => (z - B.z0) / (B.z1 - B.z0) * H;

  // the land itself, painted once at low resolution and cached (it never changes shape on the chart)
  let land = null;
  function paintLand() {
    const w = 295, h = 170, c = document.createElement('canvas'); c.width = w; c.height = h;
    const lg = c.getContext('2d'), img = lg.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = B.x0 + (i + 0.5) / w * (B.x1 - B.x0), z = B.z0 + (j + 0.5) / h * (B.z1 - B.z0), b = baseGround(x, z);
      const cr = Math.hypot(x - GEO.crater.x, z - GEO.crater.z), moor = cr > GEO.crater.r * 1.2, wood = moor && x > GEO.moorEnd - 20 + fbm(x * 0.018 + 4, z * 0.018 - 9, 3) * 30;
      let r = 150, gg = 190, bb = 120; // meadow
      if (moor) { r = 170; gg = 175; bb = 125; } if (wood) { r = 95; gg = 140; bb = 110; }
      const shade = Math.max(-1, Math.min(1, b.h / 10)); r += shade * 22; gg += shade * 22; bb += shade * 14; // hills lighter, hollows darker
      if (b.ember > 0.4) { r = 120; gg = 80; bb = 75; }
      const k = (j * w + i) * 4; img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = bb; img.data[k + 3] = 255;
    }
    lg.putImageData(img, 0, 0); land = c;
  }

  function place(x, z, label, opt = {}) {
    if (world.knownAt(x, z) < 0.5) return;
    const px = X(x), pz = Z(z);
    g.fillStyle = opt.color || '#3a2a1e'; g.beginPath(); g.arc(px, pz, opt.r || 5, 0, 7); g.fill();
    g.font = `${opt.big ? 'bold 22px' : 'italic 15px'} Georgia, serif`; g.textAlign = 'center';
    g.lineWidth = 4; g.strokeStyle = 'rgba(246,236,216,.85)'; g.strokeText(label, px, pz - (opt.r || 5) - 7);
    g.fillStyle = '#2a1c12'; g.fillText(label, px, pz - (opt.r || 5) - 7);
  }

  function render() {
    if (!land) paintLand();
    g.imageSmoothingEnabled = true; g.drawImage(land, 0, 0, W, H);
    // the road, as far as it has come back
    const prog = ctx.roadProgress();
    g.strokeStyle = '#7a5a3a'; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
    g.beginPath(); let moved = false;
    for (let d = 0; d <= prog; d += 6) { const p = ctx.roadPoint(d); if (!moved) { g.moveTo(X(p.x), Z(p.z)); moved = true; } else g.lineTo(X(p.x), Z(p.z)); }
    g.stroke();
    // mist over everything not yet remembered (the known-land mask, upsampled and softened)
    const mask = world.maskCanvas;
    if (mask) {
      const mw = 590, mh = 340, m = document.createElement('canvas'); m.width = mw; m.height = mh; const mg = m.getContext('2d');
      const half = world.maskHalf, sx = mw / (B.x1 - B.x0), sz = mh / (B.z1 - B.z0);
      mg.fillStyle = '#000'; mg.fillRect(0, 0, mw, mh);
      mg.filter = 'blur(3px)'; mg.drawImage(mask, (-half - B.x0) * sx, (-half - B.z0) * sz, half * 2 * sx, half * 2 * sz); mg.filter = 'none';
      const id = mg.getImageData(0, 0, mw, mh), d = id.data;
      for (let i = 0; i < d.length; i += 4) { const known = d[i] / 255; d[i] = 190; d[i + 1] = 182; d[i + 2] = 208; d[i + 3] = 255 * (1 - Math.min(1, known * 1.6)) * 0.94; }
      mg.putImageData(id, 0, 0);
      g.drawImage(m, 0, 0, W, H);
    }
    // places he has found
    place(GEO.square.x, GEO.square.z, 'Brambleford', { big: true, r: 7, color: '#8a3a2a' });
    place(GEO.windmill.x, GEO.windmill.z, 'Windmill Hill');
    place(GEO.quarry.x, GEO.quarry.z, 'Old Quarry');
    place(GEO.bramble.x, GEO.bramble.z, 'Bramblewood');
    place(GEO.inn.x, GEO.inn.z, 'The Last Lantern');
    place(GEO.toll.x, GEO.toll.z, 'Toll Bridge');
    for (const pl of api.places || []) place(pl.x, pl.z, pl.label);
    place(GEO.ember.x, GEO.ember.z, 'Ember Hollow', { big: true, r: 7, color: '#a0401a' });
    // region names, faint, across the land
    g.font = 'italic bold 18px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(58,42,30,.4)';
    const rn = (x, z, t) => { if (world.knownAt(x, z) > 0.5) g.fillText(t, X(x), Z(z)); };
    rn(GEO.crater.x, GEO.crater.z + GEO.crater.r * 0.6, 'B R A M B L E F O R D   C R A T E R');
    rn(GEO.moorEnd * 0.62, 70, 'T H E   W I N D M O O R'); rn(GEO.moorEnd + 120, -60, 'T H E   D R I Z Z L E M E R E');
    // the tracked quest
    const at = quests.trackedAt?.();
    if (at) {
      const px = X(at.x), pz = Z(at.z);
      g.save(); g.translate(px, pz); g.fillStyle = '#ffcf4a'; g.strokeStyle = '#5a3a10'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 0); g.lineTo(0, 12); g.lineTo(-8, 0); g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    // Mote: an arrow the way he's facing
    const px = X(player.pos.x), pz = Z(player.pos.z), f = player.facing;
    g.save(); g.translate(px, pz); g.rotate(-f + Math.PI);
    g.fillStyle = '#5a4ad8'; g.strokeStyle = '#fff'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 10); g.lineTo(0, 5); g.lineTo(-10, 10); g.closePath(); g.stroke(); g.fill(); g.restore();
    // compass rose
    g.save(); g.translate(W - 46, H - 50); g.fillStyle = '#3a2a1e'; g.font = 'bold 16px Georgia'; g.textAlign = 'center';
    g.fillText('N', 0, -22); g.beginPath(); g.moveTo(0, -16); g.lineTo(6, 6); g.lineTo(0, 2); g.lineTo(-6, 6); g.closePath(); g.fill(); g.restore();
    whereEl.textContent = ctx.regionName?.() || '';
  }

  let prevMode = null;
  function open() {
    if (state.mode !== 'play') return;
    prevMode = state.mode; state.mode = 'map'; ctx.stopInput();
    render(); wrap.classList.remove('hidden');
  }
  function close() { wrap.classList.add('hidden'); if (state.mode === 'map') state.mode = prevMode || 'play'; }
  btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); open(); });
  wrap.addEventListener('pointerdown', e => { if (e.target.closest('.mclose') || e.target === wrap || e.target === cv) close(); });
  addEventListener('keydown', e => { if ((e.code === 'KeyM' || (e.code === 'Escape' && state.mode === 'map')) && !e.repeat) wrap.classList.contains('hidden') ? open() : close(); });
  const api = { open, close, places: [] };
  return api;
}
