// Drawing outside combat: a rune appears as a faint dotted path and you trace it with a finger.
// Fishing, the garden, lanterns and Ida's lessons all use it. Draw it well and it sings.
// trace({ title, rune, color }) resolves with a score from 0 to 1.

const S = (pts) => pts.map(([x, y]) => [x, y]);
const arc = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
// shapes in a box from -1 to 1 (y down), each a list of strokes drawn as one line
export const RUNES = {
  growth: [S([[0, 0.9], [0, -0.2]]), arc(-0.35, -0.2, 0.35, 0, -Math.PI * 0.9, 14), arc(0.35, -0.5, 0.35, Math.PI, Math.PI * 1.9, 14)].flat(),
  wave: Array.from({ length: 33 }, (_, i) => { const t = i / 32; return [-0.9 + t * 1.8, Math.sin(t * Math.PI * 3) * 0.4]; }),
  hook: [...S([[0.3, -0.9], [0.3, 0.3]]), ...arc(0, 0.3, 0.3, 0, Math.PI, 16), [-0.3, 0.05]],
  zigzag: S([[-0.75, -0.8], [0.75, -0.8], [-0.75, 0.8], [0.75, 0.8]]),
  mountain: S([[-0.85, 0.75], [0, -0.85], [0.85, 0.75]]),
  star: S([[0, -0.9], [0.53, 0.75], [-0.85, -0.3], [0.85, -0.3], [-0.53, 0.75], [0, -0.9]]),
  moon: [...arc(0, 0, 0.8, -Math.PI * 0.6, Math.PI * 0.6, 28), ...arc(0.35, 0, 0.62, Math.PI * 0.42, -Math.PI * 0.42, 22)],
  spiral: Array.from({ length: 60 }, (_, i) => { const t = i / 59, a = t * Math.PI * 4.5, r = 0.9 * (1 - t) + 0.05; return [Math.cos(a) * r, Math.sin(a) * r]; }),
  ember: [...arc(0, 0.1, 0.7, Math.PI * 0.75, Math.PI * 2.25, 30), [0, -0.9], [-0.49, -0.39]],
  bind: S([[-0.8, -0.8], [0.8, 0.8], [0.8, -0.8], [-0.8, 0.8], [-0.8, -0.8]]),
};

export function createTrace(ctx) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:30;display:none;background:radial-gradient(circle at 50% 50%,rgba(30,20,60,.55),rgba(10,6,24,.86));touch-action:none';
  el.innerHTML = '<canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas><div class="tt" style="position:absolute;left:0;right:0;top:max(18px,env(safe-area-inset-top));text-align:center;font:700 15px/1.2 system-ui;letter-spacing:.32em;color:#e6dcff;text-shadow:0 0 10px #7a5aff"></div><div class="tr" style="position:absolute;left:0;right:0;bottom:12%;text-align:center;font:600 italic 20px/1.2 system-ui;color:#fff2c8;text-shadow:0 0 12px #ffaa40;opacity:0;transition:opacity .3s"></div><div class="th" style="position:absolute;left:0;right:0;bottom:max(16px,env(safe-area-inset-bottom));text-align:center;font:500 12px system-ui;letter-spacing:.2em;color:#a89ccf">TRACE THE RUNE</div>';
  document.body.appendChild(el);
  const cv = el.querySelector('canvas'), g = cv.getContext('2d'), titleEl = el.querySelector('.tt'), resEl = el.querySelector('.tr');
  let pts = [], rune = null, color = '#9fd0ff', busy = false, done = null, down = false, box = null, t0 = 0, raf = 0;
  const toScreen = ([x, y]) => [box.cx + x * box.s, box.cy + y * box.s];
  function size() { const d = devicePixelRatio || 1; cv.width = innerWidth * d; cv.height = innerHeight * d; g.setTransform(d, 0, 0, d, 0, 0); box = { cx: innerWidth / 2, cy: innerHeight * 0.52, s: Math.min(innerWidth, innerHeight) * 0.32 }; }
  // the rune as evenly spaced samples, for drawing and scoring
  function resample(p, n) {
    const L = []; let tot = 0; for (let i = 1; i < p.length; i++) { tot += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); L.push(tot); }
    const out = []; let j = 0;
    for (let k = 0; k < n; k++) { const d = tot * k / (n - 1); while (j < L.length - 1 && L[j] < d) j++; const a = p[j], b = p[j + 1] || a, l0 = j ? L[j - 1] : 0, seg = (L[j] - l0) || 1, u = Math.max(0, Math.min(1, (d - l0) / seg)); out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
    return out;
  }
  let samples = [];
  function draw() {
    const t = (performance.now() - t0) / 1000;
    g.clearRect(0, 0, innerWidth, innerHeight);
    // the rune: faint dots, a bright bead running along it to show the way
    for (let i = 0; i < samples.length; i++) { const [x, y] = toScreen(samples[i]); g.fillStyle = 'rgba(200,190,255,.35)'; g.beginPath(); g.arc(x, y, 3, 0, 6.3); g.fill(); }
    const k = Math.floor((t * 0.5 % 1) * samples.length), [bx, by] = toScreen(samples[k]);
    g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 16; g.beginPath(); g.arc(bx, by, 6, 0, 6.3); g.fill();
    const [sx, sy] = toScreen(samples[0]); g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 12 + Math.sin(t * 5) * 3, 0, 6.3); g.stroke();
    // your line
    if (pts.length > 1) { g.strokeStyle = color; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.shadowBlur = 20; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke(); }
    g.shadowBlur = 0;
    raf = requestAnimationFrame(draw);
  }
  function score() {
    if (pts.length < 4) return 0;
    const tol = box.s * 0.2, S2 = samples.map(toScreen), P = resample(pts, 80);
    const near = (p, set) => { let b = Infinity; for (const q of set) b = Math.min(b, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2); return Math.sqrt(b); };
    const cover = S2.filter(q => near(q, P) < tol).length / S2.length; // how much of the rune you went over
    const stray = P.filter(p => near(p, S2) > tol * 1.4).length / P.length; // how much of your line wandered off it
    return Math.max(0, Math.min(1, cover * (1 - stray * 0.8)));
  }
  el.addEventListener('pointerdown', (e) => { if (!busy) return; e.preventDefault(); e.stopPropagation(); down = true; pts = [[e.clientX, e.clientY]]; el.setPointerCapture?.(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (!down) return; e.preventDefault(); pts.push([e.clientX, e.clientY]); });
  const up = (e) => {
    if (!down) return; down = false; e.preventDefault();
    const sc = score();
    if (pts.length < 4) return; // a tap: try again
    busy = false;
    resEl.textContent = sc > 0.85 ? 'It sings.' : sc > 0.65 ? 'Good.' : sc > 0.4 ? 'A bit wobbly.' : 'It fizzles.';
    resEl.style.opacity = '1'; ctx.sfx?.(sc > 0.65 ? 'ultReady' : 'hit');
    setTimeout(() => { el.style.display = 'none'; resEl.style.opacity = '0'; cancelAnimationFrame(raf); ctx.state.mode = 'play'; const d = done; done = null; d?.(sc); }, 1000);
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  function trace({ title = '', rune: r = 'growth', color: c = '#9fd0ff' } = {}, cb) {
    if (busy || done) return;
    ctx.stopInput?.(); ctx.state.mode = 'trace';
    size(); rune = RUNES[r] || r; samples = resample(rune, 48); color = c; pts = []; busy = true; done = cb; t0 = performance.now();
    titleEl.textContent = title; el.style.display = 'block'; draw();
  }
  // tests and the dev panel can finish a trace without a finger
  function auto(sc = 1) { if (!busy) return; pts = samples.map(toScreen); if (sc < 1) pts = pts.map(([x, y]) => [x + (Math.random() - .5) * box.s * (1 - sc), y + (Math.random() - .5) * box.s * (1 - sc)]); down = true; up({ preventDefault() {} }); }
  return { trace, auto, get active() { return busy; } };
}
