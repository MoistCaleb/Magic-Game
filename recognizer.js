// Gesture recognizer for spell symbols (a $1-recognizer variant with no rotation
// and uniform scaling, so "V" and "^" stay different and lines keep their shape).

const N = 48;

function pathLength(pts) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}

export function resample(points, n = N) {
  const pts = points.map(p => ({ x: p.x, y: p.y }));
  const I = pathLength(pts) / (n - 1);
  if (I === 0) return Array.from({ length: n }, () => ({ ...pts[0] }));
  let D = 0;
  const out = [{ ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (D + d >= I && d > 0) {
      const t = (I - D) / d;
      const q = { x: pts[i - 1].x + t * (pts[i].x - pts[i - 1].x), y: pts[i - 1].y + t * (pts[i].y - pts[i - 1].y) };
      out.push(q);
      pts.splice(i, 0, q);
      D = 0;
    } else D += d;
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out.slice(0, n);
}

function normalize(points) {
  const r = resample(points);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, cx = 0, cy = 0;
  for (const p of r) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    cx += p.x; cy += p.y;
  }
  cx /= r.length; cy /= r.length;
  const s = Math.max(maxX - minX, maxY - minY) || 1;
  return r.map(p => ({ x: (p.x - cx) / s, y: (p.y - cy) / s }));
}

function avgDist(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y);
  return d / a.length;
}

// ---- templates (screen space: y points down) ----
const templates = [];
function add(name, pts) {
  templates.push({ name, pts: normalize(pts) });
  templates.push({ name, pts: normalize([...pts].reverse()) });
}

// V  -> fireball
// fireball: a closed triangle (the old sign for fire), from any corner, pointing up or down
for (const up of [1, -1]) {
  const V3 = [{ x: 0.5, y: up > 0 ? 0 : 1 }, { x: 1, y: up > 0 ? 1 : 0 }, { x: 0, y: up > 0 ? 1 : 0 }];
  for (let k = 0; k < 3; k++) add('fireball', [V3[k], V3[(k + 1) % 3], V3[(k + 2) % 3], V3[k]]);
}
// Mountain (an open peak) -> stone spikes. Drawn either way up, so a V works too.
add('earth', [{ x: 0, y: 1 }, { x: 0.5, y: 0 }, { x: 1, y: 1 }]);
add('earth', [{ x: 0, y: 0 }, { x: 0.5, y: 1 }, { x: 1, y: 0 }]);
// Circle -> frost nova (any start point, either direction)
for (let s = 0; s < 8; s++) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (s / 8) * Math.PI * 2 + (i / 40) * Math.PI * 2;
    pts.push({ x: Math.cos(a), y: Math.sin(a) });
  }
  add('nova', pts);
}
// Z -> chain lightning
add('chain', [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }]);
add('chain', [{ x: 0.2, y: 0 }, { x: 0.8, y: 0.35 }, { x: 0.2, y: 0.65 }, { x: 0.8, y: 1 }]); // lightning zigzag
// Five-point star (pentagram, one stroke) -> meteor storm. Start at any point, either direction.
for (let s = 0; s < 5; s++) {
  const pts = [];
  for (let k = 0; k <= 5; k++) {
    const a = -Math.PI / 2 + ((s + k) % 5) * (4 * Math.PI / 5);
    pts.push({ x: Math.cos(a), y: Math.sin(a) });
  }
  add('meteor', pts);
}

// Stronger spells are harder runes AND must be drawn more cleanly.
const MAX_DIST = { earth: 0.2, fireball: 0.24, nova: 0.2, chain: 0.18, meteor: 0.17 };

// Shape features on a resampled stroke: total signed turning, sharpest local turn,
// and how much the distance from the centre changes from start to end.
export function features(pts) {
  let winding = 0, maxTurn = 0; const turns = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const a1 = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
    const a2 = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x);
    let t = a2 - a1; if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI;
    winding += t;
  }
  for (let i = 3; i < pts.length - 3; i++) {
    const a1 = Math.atan2(pts[i].y - pts[i - 3].y, pts[i].x - pts[i - 3].x);
    const a2 = Math.atan2(pts[i + 3].y - pts[i].y, pts[i + 3].x - pts[i].x);
    let t = Math.abs(a2 - a1); if (t > Math.PI) t = 2 * Math.PI - t;
    maxTurn = Math.max(maxTurn, t);
    turns.push(t);
  }
  let corners = 0, soft = 0; // sharp corners, and corners a quick hand rounds off a bit
  for (let i = 0; i < turns.length; i++) if (turns[i] > 1.6 && (i === 0 || turns[i - 1] <= 1.6)) corners++;
  for (let i = 0; i < turns.length; i++) if (turns[i] > 1.15 && (i === 0 || turns[i - 1] <= 1.15)) soft++;
  let cx = 0, cy = 0; for (const p of pts) { cx += p.x; cy += p.y; } cx /= pts.length; cy /= pts.length;
  const q = Math.floor(pts.length / 4), rad = p => Math.hypot(p.x - cx, p.y - cy);
  let r0 = 0, r1 = 0; for (let i = 0; i < q; i++) { r0 += rad(pts[i]); r1 += rad(pts[pts.length - 1 - i]); }
  const radialRatio = Math.max(r0, r1) / Math.max(1e-6, Math.min(r0, r1));
  return { winding: Math.abs(winding), maxTurn, radialRatio, corners, soft };
}

/**
 * @param {{x:number,y:number}[]} raw screen-space points
 * @param {(name:string)=>boolean} [known] the runes Mote's hand remembers: a rough shape goes to one of
 *   those first, so a wobbly triangle isn't read as some rune he hasn't learned yet
 * @returns {null | {name:string, score?:number, dir?:{x:number,y:number}}}
 */
export function recognize(raw, known) {
  if (raw.length < 3) return null;
  const L = pathLength(raw);
  if (L < 35) return null;
  const a = raw[0], b = raw[raw.length - 1];
  const straight = Math.hypot(b.x - a.x, b.y - a.y) / L;
  if (straight > 0.82) return { name: 'bolt', q: (1 - straight) / 0.18, dir: { x: (b.x - a.x), y: (b.y - a.y) } };
  const n = normalize(raw);
  const f = features(resample(raw, 64));
  // Spiral (ultimate): at least ~1.4 smooth turns that wind in or out.
  if (f.winding > 2.8 * Math.PI && f.corners <= 1 && f.radialRatio > 1.7) return { name: 'ult', q: 0.3 };
  const bestBy = {};
  for (const t of templates) {
    const d = avgDist(n, t.pts);
    if (!(d >= bestBy[t.name])) bestBy[t.name] = d;
  }
  const closed = straight < 0.15; // it comes back round to where it started
  const decide = (ok) => {
    const keys = Object.keys(bestBy).filter(ok);
    if (!keys.length) return { name: 'fizzle', q: 9 };
    let name = keys.reduce((x, y) => (bestBy[x] <= bestBy[y] ? x : y));
    if (ok('earth') && f.corners <= 1 && bestBy.earth < 0.2 && f.winding < 1.4 * Math.PI) return { name: 'earth', score: bestBy.earth, q: bestBy.earth / 0.2 };
    // a closed shape that turns once round with two or three sharp corners is a triangle, however lopsided
    // (the corner it starts and ends on isn't counted, so that's two: a square has three)
    if (ok('fireball') && closed && f.soft === 2 && f.corners <= 2 && f.winding > 1.0 * Math.PI && f.winding < 2.7 * Math.PI && bestBy.fireball < 0.34)
      return { name: 'fireball', score: bestBy.fireball, q: Math.min(0.6, bestBy.fireball / 0.34) };
    // Circle vs star: stars have sharp corners (at least 4 of the 5 tips), circles none.
    if (name === 'meteor' || name === 'nova' || name === 'fireball') {
      if (f.corners >= 4 && ok('meteor')) name = 'meteor';
      else if (f.corners >= 2 && ok('fireball') && bestBy.fireball < 0.28) name = 'fireball'; // a closed shape with corners: the triangle
      else if (f.maxTurn <= 1.4 && ok('nova')) name = 'nova';
      else name = 'fizzle';
    }
    if (name === 'fizzle' || bestBy[name] > MAX_DIST[name] * (name === 'fireball' ? 1.15 : 1)) return { name: 'fizzle', score: bestBy[name], q: 9 };
    return { name, score: bestBy[name], q: bestBy[name] / MAX_DIST[name] };
  };
  const mine = decide(known || (() => true));
  if (mine.name !== 'fizzle' || !known) return mine;
  const any = decide(() => true); // nothing he knows: is it a rune he hasn't remembered yet?
  return any.name !== 'fizzle' && !known(any.name) ? any : mine;
}

/**
 * One stroke, maybe two spells: draw one rune and carry straight on into another without
 * lifting, and it's a combo. The whole stroke is tried first; only if it reads badly as a
 * single rune do we look for the point where one rune ends and the next begins.
 * Returns the recognize() result, plus `combo: firstSpell` and `pts` (the second rune's points) for combos.
 */
export function recognizeStroke(raw, known) {
  const whole = recognize(raw, known);
  if (!whole || whole.name === 'ult') return whole;
  const wholeOk = whole.name !== 'fizzle' && (!known || known(whole.name));
  if (wholeOk && whole.q < 0.8) return whole;
  const dense = resample(raw, 90);
  let best = null;
  for (let i = 16; i <= 74; i++) {
    const A = dense.slice(0, i + 1), B = dense.slice(i);
    const a = recognize(A, known); if (!a || a.name === 'fizzle' || a.name === 'ult' || (known && !known(a.name))) continue;
    const b = recognize(B, known); if (!b || b.name === 'fizzle' || b.name === 'ult' || b.name === a.name || (known && !known(b.name))) continue;
    const q = Math.max(a.q, b.q);
    if (!best || q < best.q) best = { ...b, combo: a.name, q, pts: B, at: i / 89 };
  }
  // a combo has to read clearly, and much better than the stroke does as one rune
  if (best && best.q < (wholeOk ? Math.min(0.45, whole.q * 0.5) : 0.9)) return best;
  return whole;
}
