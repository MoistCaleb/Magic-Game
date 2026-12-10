// Gesture recognizer for spell symbols (a $1-recognizer variant with no rotation
// and uniform scaling, so "V" and "^" stay different and lines keep their shape).

const N = 48;

function pathLength(pts) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}

function resample(points, n = N) {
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
add('fireball', [{ x: 0, y: 0 }, { x: 0.5, y: 1 }, { x: 1, y: 0 }]);
add('fireball', [{ x: 0, y: 0 }, { x: 0.35, y: 1 }, { x: 1, y: -0.2 }]); // check-mark style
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
// Triangle -> meteor storm (start at any corner)
const tri = [{ x: 0.5, y: 0 }, { x: 1, y: 0.9 }, { x: 0, y: 0.9 }];
for (let s = 0; s < 3; s++) {
  const pts = [];
  for (let i = 0; i <= 3; i++) pts.push(tri[(s + i) % 3]);
  add('meteor', pts);
}

/**
 * @param {{x:number,y:number}[]} raw screen-space points
 * @returns {null | {name:string, score?:number, dir?:{x:number,y:number}}}
 */
export function recognize(raw) {
  if (raw.length < 3) return null;
  const L = pathLength(raw);
  if (L < 35) return null;
  const a = raw[0], b = raw[raw.length - 1];
  const straight = Math.hypot(b.x - a.x, b.y - a.y) / L;
  if (straight > 0.82) return { name: 'bolt', dir: { x: (b.x - a.x), y: (b.y - a.y) } };
  const n = normalize(raw);
  let best = null, bd = Infinity;
  for (const t of templates) {
    const d = avgDist(n, t.pts);
    if (d < bd) { bd = d; best = t; }
  }
  if (bd > 0.2) return { name: 'fizzle', score: bd };
  // Circle vs triangle tiebreak: triangles have sharp corners, circles don't.
  if (best.name === 'meteor' || best.name === 'nova') {
    let maxTurn = 0;
    for (let i = 3; i < n.length - 3; i++) {
      const a1 = Math.atan2(n[i].y - n[i - 3].y, n[i].x - n[i - 3].x);
      const a2 = Math.atan2(n[i + 3].y - n[i].y, n[i + 3].x - n[i].x);
      let t = Math.abs(a2 - a1); if (t > Math.PI) t = 2 * Math.PI - t;
      maxTurn = Math.max(maxTurn, t);
    }
    return { name: maxTurn > 1.4 ? 'meteor' : 'nova', score: bd };
  }
  return { name: best.name, score: bd };
}
