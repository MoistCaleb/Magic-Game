import * as THREE from 'three';

// The open world: destructible heightfield terrain split into chunks.
//
// Every chunk keeps its height data in memory for the whole session (it is
// small); only chunks near the player get a mesh on the GPU. Spells call
// deform() to dig craters, heat the ground into lava that cools, scorch it or
// frost it. Damage is recorded per chunk so it can be saved.
//
// "Known" land: the world has forgotten places along with the wizard. A mask
// says which land is remembered. Outside it the ground sinks into a sea of mist
// (in the vertex shader) and the player cannot walk there. Revealing a road
// redraws the mask, so the land rises out of the mist.
//
// Limitation by design: a heightfield has one height per (x, z), so no tunnels
// or overhangs. It is cheap enough for phones, which full voxel terrain is not.

export const CHUNK = 48;         // metres per chunk side
const SEG = 64;                  // grid cells per chunk side (0.75 m cells)
const N = SEG + 1;
const CELL = CHUNK / SEG;
export const WORLD_HALF = 960;   // the world spans -960..960 on x and z
const MIN_H = -24, MAX_H = 30;
// how deep spells may dig: a few metres, and never down through the sea of mist under the world (it sits at -7)
const DIG_MAX = 5, MIST_TOP = -6.3;
const digFloor = (base) => Math.max(MIN_H, Math.min(base, Math.max(base - DIG_MAX, MIST_TOP)));
const LOAD_R = 78;               // chunks within this distance of the player get a mesh
const MASK_RES = 512, MASK_HALF = 968; // known-land mask covers -968..968 m

// ---------------------------------------------------------------------------
// Noise
// ---------------------------------------------------------------------------
function hash(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z); let fx = x - xi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}
export function fbm(x, z, oct = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); a *= 0.5; f *= 2.03; } return s * 2 - 1; }
export function rand(seed) { let s = seed >>> 0; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0; s = Math.imul(s ^ (s >>> 13), 3266489909); return ((s ^= s >>> 16) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------------------
// Geography: the ancient crater with Brambleford at its centre, and the old road
// east over the rim to Ember Hollow.
// ---------------------------------------------------------------------------
export const GEO = {
  crater: { x: 0, z: 0, r: 120 },   // a wide meadow bowl; the village is a small knot at its centre
  home: { x: 4, z: 8 },
  // the old road: out of the crater, a long way over the Windmoor, down through the Drizzlemere, to Ember Hollow
  road: [[12, 4], [34, -2], [62, -14], [96, -20], [130, -12], [160, -2], [190, 8], [225, 18], [262, 16], [300, 4],
    [338, -6], [376, 0], [410, 14], [440, 24], [462, 28]],
  ember: { x: 500, z: 28, r: 55 },
  moorEnd: 300,                      // x where the open moor gives way to the wet woods
  // Brambleford: cottages around a little square with the statue
  square: { x: -3, z: 8, r: 6 },
  houses: [
    { id: 'mote', x: 5, z: 0, rot: 0, w: 5.2, d: 4.2 },
    { id: 'maple', x: -14, z: 2, rot: 0.55, w: 4.6, d: 4 },
    { id: 'bakery', x: -11, z: 18, rot: Math.PI - 0.35, w: 5.6, d: 4.4 },
    { id: 'empty', x: 15, z: 16, rot: Math.PI + 0.45, w: 4.4, d: 3.8 },
  ],
  // smaller things that need level ground: the well, Ida's chalkboard, Fen's millpond
  spots: { well: { x: 10.5, z: 7.5, r: 1.9 }, school: { x: -19.5, z: 8, r: 2.4 } },
  board: { x: 0.3, z: 11.2 }, // on the square's cobbles, by the south-east lamp
  pond: { x: -26, z: 13, r: 3.2 },
  // the Old Road: The Last Lantern, halfway, and a bridge to nowhere in the Drizzlemere
  inn: { x: 244, z: 30, r: 9 },
  toll: { x: 356, z: -20, r: 9 },
  // places around the crater: a windmill on the rim, an old quarry, a ring of dark trees
  windmill: { x: -72, z: -84, r: 6 },
  quarry: { x: 62, z: 58, r: 10 },
  bramble: { x: -92, z: 38, r: 7 },
};
// The world beyond the village is laid out at 1x above and stretched out from Brambleford by WS,
// so there's more country between places. The village itself keeps its size; places beside the
// road (the inn, the toll bridge) keep their distance from it.
export const WS = 1.6;
{
  const road0 = GEO.road.map(p => [...p]);
  const nearest = (x, z) => road0.reduce((b, p) => Math.hypot(p[0] - x, p[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? p : b);
  GEO.crater.r *= WS; GEO.moorEnd *= WS;
  GEO.road = GEO.road.map((p, i) => i === 0 ? p : [p[0] * WS, p[1] * WS]);
  for (const k of ['ember', 'windmill', 'quarry', 'bramble']) { GEO[k].x *= WS; GEO[k].z *= WS; }
  for (const k of ['inn', 'toll']) { const n = nearest(GEO[k].x, GEO[k].z); GEO[k].x = n[0] * WS + (GEO[k].x - n[0]); GEO[k].z = n[1] * WS + (GEO[k].z - n[1]); }
}
// out in the wilds, placed in the stretched world (so these are already in final metres)
Object.assign(GEO, {
  stones: { x: 236, z: -62, r: 9 },    // the Windmoor: a ring of standing stones on a rise
  hut: { x: 318, z: 64, r: 6 },        // the Windmoor: a shepherd's hut, empty
  scarecrow: { x: 420, z: 8, r: 3 },   // the Windmoor: a field of nothing, and something standing in it
  chapel: { x: 650, z: 66, r: 9 },     // the Drizzlemere: a chapel half sunk in a pool
  grotto: { x: 702, z: -18, r: 6 },    // the Drizzlemere: a mossy hollow under a bank, and someone asleep in it
});
// flat pads the village sits on (also protected from spell damage)
export const PADS = [GEO.square, ...GEO.houses.map(h => ({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.72 + 0.8 })),
  ...Object.values(GEO.spots), GEO.inn, GEO.windmill, GEO.bramble, GEO.stones, GEO.hut, GEO.scarecrow, GEO.grotto, { x: GEO.chapel.x, z: GEO.chapel.z, r: GEO.chapel.r + 3, sink: { r: 8, depth: 1.2 } }, { x: GEO.quarry.x, z: GEO.quarry.z, r: GEO.quarry.r, sink: { r: 9, depth: 2.2 } }, { x: GEO.toll.x, z: GEO.toll.z, r: GEO.toll.r, sink: { r: 8, depth: 3.5 } }, { x: GEO.pond.x, z: GEO.pond.z, r: GEO.pond.r + 1.6, sink: { r: GEO.pond.r, depth: 0.7 } }];
export function padProtect(x, z) { // 0 on a pad (no deformation), 1 away from them
  let k = 1;
  for (const p of PADS) { const d = Math.sqrt((x - p.x) ** 2 + (z - p.z) ** 2); if (d < p.r + 3) k = Math.min(k, smooth(p.r, p.r + 3, d)); }
  return k;
}
const ROAD = GEO.road;
// distance to the road polyline, and the position along it (metres)
export function roadInfo(x, z) {
  let best = Infinity, along = 0, acc = 0;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (L * L)));
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < best) { best = d; along = acc + t * L; }
    acc += L;
  }
  return { d: best, along, length: acc };
}
export const ROAD_LENGTH = roadInfo(0, 0).length;
export function roadPoint(s) { // point at distance s along the road
  let acc = 0;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (s <= acc + L || i === ROAD.length - 2) { const t = Math.max(0, Math.min(1, (s - acc) / L)); return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / L, dz: (bz - az) / L }; }
    acc += L;
  }
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// base height and biome at a world position (before any spell damage)
function padLevel(p) { // average unflattened height over the pad
  let s = 0, n = 0; const save = PADS.splice(0);
  for (let a = 0; a < 6.28; a += 0.8) for (const r of [0, p.r * 0.5, p.r]) { s += baseGround(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r).h; n++; }
  PADS.push(...save); return s / n;
}
export function baseGround(x, z) {
  const r = Math.hypot(x - GEO.crater.x, z - GEO.crater.z);
  const n1 = fbm(x * 0.03, z * 0.03), n2 = fbm(x * 0.09 + 31, z * 0.09 - 17, 3);
  const R = GEO.crater.r;
  const bowl = -3.2 * Math.max(0, 1 - (r / (R * 1.03)) ** 2);
  const plateau = 3.5 * smooth(R * 0.97, R * 1.43, r);
  const ridge = (9 + 4 * n1) * Math.exp(-(((r - R * 1.17) / 15) ** 2));
  // big slow swells: gentle in the outer meadow, rolling hills on the moor, fading out by the village
  const swell = fbm(x * 0.007 - 13, z * 0.007 + 29, 3), out = smooth(R * 0.95, R * 1.6, r);
  const hills = swell * (2.2 * smooth(30, R * 0.8, r) + 7.5 * out) + Math.max(0, fbm(x * 0.016 + 7, z * 0.016 - 3, 2)) * 5 * out;
  const ri = roadInfo(x, z);
  const cut = Math.exp(-((ri.d / 13) ** 2));          // the road cuts a pass through the rim
  // knolls: rounded humps in the crater meadow, so it rolls instead of lying flat; none near the village
  const vr = Math.hypot(x - GEO.square.x, z - GEO.square.z);
  const knoll = Math.max(0, fbm(x * 0.045 + 3, z * 0.045 - 8, 2) - 0.08) ** 1.3 * 5.5 * smooth(30, 58, vr) * (1 - out);
  let h = bowl + plateau + hills + knoll + ridge * (1 - 0.85 * cut) + n1 * (1.1 + 1.5 * smooth(R * 0.9, R * 1.1, r)) + n2 * 0.35;
  // Ember Hollow: a scorched bowl beyond the rim
  const er = Math.hypot(x - GEO.ember.x, z - GEO.ember.z), emb = smooth(GEO.ember.r + 10, GEO.ember.r - 6, er);
  h += emb * (-4.5 * Math.max(0, 1 - (er / GEO.ember.r) ** 2) + n2 * 1.2 - plateau * 0.6 - hills * 0.9); // the hollow keeps its own floor, above the mist
  // flatten the road bed
  const bed = Math.exp(-((ri.d / 3.2) ** 2));
  const roadH = bowl + plateau + hills * 0.8 * (1 - emb) + n1 * 0.6 + emb * (-4.5 * Math.max(0, 1 - (er / GEO.ember.r) ** 2) - plateau * 0.6);
  h += (roadH - h) * bed * 0.85;
  // village pads: flatten towards a fixed level (the bowl's floor around the square)
  let pw = 0, ph = 0, pm = 0; // blend overlapping pads by weight so neither cuts into the other
  for (const p of PADS) {
    const d = Math.sqrt((x - p.x) ** 2 + (z - p.z) ** 2);
    if (d < p.r + 4) {
      if (p.h === undefined) p.h = padLevel(p);
      const w = smooth(p.r + 4, p.r, d), wk = w ** 6; // a pad you're standing in wins outright, so its floor stays level
      let lv = p.h; if (p.sink && d < p.sink.r) lv -= p.sink.depth * (1 - (d / p.sink.r) ** 2); // the pond's bowl
      pw += wk; ph += wk * lv; pm = Math.max(pm, w);
    }
  }
  if (pw > 0) h += (ph / pw - h) * pm;
  return { h, road: bed, ember: emb, n: n2 };
}

// ---------------------------------------------------------------------------
// Shared terrain material
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// One chunk
// ---------------------------------------------------------------------------
class Chunk {
  constructor(world, cx, cz) {
    this.world = world; this.cx = cx; this.cz = cz;
    this.x0 = cx * CHUNK; this.z0 = cz * CHUNK;
    const count = N * N;
    this.h = new Float32Array(count); this.base = new Float32Array(count);
    this.heat = new Float32Array(count); this.scorch = new Float32Array(count); this.frost = new Float32Array(count);
    this.col = new Float32Array(count * 3); this.biome = new Float32Array(count * 2); // (ember, road)
    const grass = new THREE.Color(), tmp = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = this.x0 + i * CELL, z = this.z0 + j * CELL, b = baseGround(x, z);
      this.h[k] = this.base[k] = b.h; this.biome[k * 2] = b.ember; this.biome[k * 2 + 1] = b.road;
      // pastel meadow greens, dirt road, scorched rock in Ember Hollow
      grass.setRGB(0.3 + 0.06 * b.n, 0.64 + 0.08 * b.n, 0.28 + 0.04 * b.n);
      grass.lerp(tmp.setRGB(0.2, 0.5, 0.38), Math.max(0, fbm(x * 0.05 + 9, z * 0.05) * 0.9)); // cooler hollows
      grass.lerp(tmp.setRGB(0.24, 0.17, 0.17), b.ember);
      this.col[k * 3] = grass.r; this.col[k * 3 + 1] = grass.g; this.col[k * 3 + 2] = grass.b;
    }
    // shade by the shape of the land: hollows darker and cooler, crests lighter and warmer (cheap ambient occlusion)
    const D = 6, hAt = (i, j) => (i >= 0 && j >= 0 && i < N && j < N) ? this.h[j * N + i] : baseGround(this.x0 + i * CELL, this.z0 + j * CELL).h;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const curv = (hAt(i - D, j) + hAt(i + D, j) + hAt(i, j - D) + hAt(i, j + D)) * 0.25 - this.h[k]; // + in a hollow
      const c = Math.max(-1, Math.min(1, curv * 1.6)), f = 1 - c * 0.22;
      this.col[k * 3] *= f * (c < 0 ? 1.04 : 0.97); this.col[k * 3 + 1] *= f; this.col[k * 3 + 2] *= f * (c > 0 ? 1.06 : 0.95);
    }
    this.mesh = null;
    this.damaged = false;          // anything changed since generation (for saving)
    this.dirty0 = Infinity; this.dirty1 = -Infinity;
    this.hot0 = Infinity; this.hot1 = -Infinity;
  }

  buildMesh() {
    const pos = new Float32Array(N * N * 3), nor = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = this.x0 + i * CELL, z = this.z0 + j * CELL;
      pos[k * 3] = x; pos[k * 3 + 1] = this.h[k]; pos[k * 3 + 2] = z;
      uv[k * 2] = x / 7; uv[k * 2 + 1] = z / 7;
    }
    const g = new THREE.BufferGeometry();
    const dyn = (arr, size) => new THREE.BufferAttribute(arr, size).setUsage(THREE.DynamicDrawUsage);
    this.aPos = dyn(pos, 3); this.aNor = dyn(nor, 3);
    this.aHeat = dyn(this.heat, 1); this.aScorch = dyn(this.scorch, 1); this.aFrost = dyn(this.frost, 1);
    g.setAttribute('position', this.aPos); g.setAttribute('normal', this.aNor);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('biome', new THREE.BufferAttribute(this.biome, 2));
    g.setAttribute('heat', this.aHeat); g.setAttribute('scorch', this.aScorch); g.setAttribute('frost', this.aFrost);
    g.setIndex(this.world.index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(this.x0 + CHUNK / 2, 0, this.z0 + CHUNK / 2), CHUNK * 0.75 + 30);
    this.mesh = new THREE.Mesh(g, this.world.material); this.mesh.receiveShadow = true; this.mesh.userData.sh = true; // the ground takes shadows, never casts them
    this._normals(0, SEG);
    this.dirty0 = Infinity; this.dirty1 = -Infinity;
    return this.mesh;
  }
  dropMesh() { this.mesh.geometry.dispose(); this.mesh = null; }

  _normals(j0, j1) {
    const nor = this.aNor.array, c2 = 2 * CELL, w = this.world;
    for (let j = j0; j <= j1; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = this.x0 + i * CELL, z = this.z0 + j * CELL;
      // neighbours across the chunk edge come from the world, so seams light seamlessly
      const hl = i > 0 ? this.h[k - 1] : w.heightAt(x - CELL, z), hr = i < SEG ? this.h[k + 1] : w.heightAt(x + CELL, z);
      const hd = j > 0 ? this.h[k - N] : w.heightAt(x, z - CELL), hu = j < SEG ? this.h[k + N] : w.heightAt(x, z + CELL);
      const nx = hl - hr, ny = c2, nz = hd - hu, inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nor[k * 3] = nx * inv; nor[k * 3 + 1] = ny * inv; nor[k * 3 + 2] = nz * inv;
    }
  }

  deform(x, z, r, depth, rim, heat, scorch, heatR) {
    const R = Math.max(r * 1.6, heatR);
    const i0 = Math.max(0, Math.floor((x - R - this.x0) / CELL)), i1 = Math.min(SEG, Math.ceil((x + R - this.x0) / CELL));
    const j0 = Math.max(0, Math.floor((z - R - this.z0) / CELL)), j1 = Math.min(SEG, Math.ceil((z + R - this.z0) / CELL));
    if (i0 > i1 || j0 > j1) return;
    for (let j = j0; j <= j1; j++) {
      const pz = this.z0 + j * CELL;
      for (let i = i0; i <= i1; i++) {
        const px = this.x0 + i * CELL, dist = Math.sqrt((px - x) ** 2 + (pz - z) ** 2), d = dist / r, k = j * N + i;
        let dh = 0;
        if (d < 1.6 && padProtect(px, pz) < 1) { const k2 = padProtect(px, pz); if (k2 <= 0) continue; if (d < 1) { const q = 1 - d * d; dh -= depth * q * q * k2; } if (dh) this.h[k] = Math.max(digFloor(this.base[k]), Math.min(MAX_H, this.h[k] + dh)); continue; }
        if (d < 1) { const q = 1 - d * d; dh -= depth * q * q; }
        if (rim && d > 0.55 && d < 1.6) dh += rim * Math.exp(-((d - 1.05) ** 2) / 0.05);
        if (dh) this.h[k] = Math.max(digFloor(this.base[k]), Math.min(MAX_H, this.h[k] + dh));
        if (heat && dist < heatR) { const v = heat * (1 - (dist / heatR) ** 2); if (v > this.heat[k]) this.heat[k] = v; }
        if (scorch && dist < r * 1.3) { const v = scorch * (1 - (dist / (r * 1.3)) ** 4); this.scorch[k] = Math.min(1, this.scorch[k] + v); }
      }
    }
    this.damaged = true;
    this.dirty0 = Math.min(this.dirty0, j0); this.dirty1 = Math.max(this.dirty1, j1);
    if (heat) { this.hot0 = Math.min(this.hot0, j0); this.hot1 = Math.max(this.hot1, j1); }
  }

  chill(x, z, r, amount) {
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / CELL)), i1 = Math.min(SEG, Math.ceil((x + r - this.x0) / CELL));
    const j0 = Math.max(0, Math.floor((z - r - this.z0) / CELL)), j1 = Math.min(SEG, Math.ceil((z + r - this.z0) / CELL));
    if (i0 > i1 || j0 > j1) return;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(this.x0 + i * CELL - x, this.z0 + j * CELL - z) / r;
      if (d >= 1) continue;
      const k = j * N + i, v = amount * (1 - d * d);
      this.heat[k] *= 1 - v; this.frost[k] = Math.max(this.frost[k], v);
    }
    this.dirty0 = Math.min(this.dirty0, j0); this.dirty1 = Math.max(this.dirty1, j1);
    this.hot0 = Math.min(this.hot0, j0); this.hot1 = Math.max(this.hot1, j1);
  }

  update(dt) {
    // cool lava and thaw frost (even when the chunk has no mesh)
    if (this.hot1 >= this.hot0) {
      const cool = Math.exp(-dt * 0.22), thaw = Math.exp(-dt * 0.5);
      let nh0 = Infinity, nh1 = -Infinity;
      for (let j = this.hot0; j <= Math.min(this.hot1, SEG); j++) {
        let any = false;
        for (let i = 0, k = j * N; i < N; i++, k++) {
          if (this.heat[k] > 0.004) { this.heat[k] *= cool; any = true; } else this.heat[k] = 0;
          if (this.frost[k] > 0.004) { this.frost[k] *= thaw; any = true; } else this.frost[k] = 0;
        }
        if (any) { nh0 = Math.min(nh0, j); nh1 = Math.max(nh1, j); }
      }
      if (this.mesh && nh1 >= nh0) for (const a of [this.aHeat, this.aFrost]) { a.addUpdateRange(this.hot0 * N, (Math.min(this.hot1, SEG) - this.hot0 + 1) * N); a.needsUpdate = true; }
      this.hot0 = nh0; this.hot1 = nh1;
    }
    if (!this.mesh || this.dirty1 < this.dirty0) return;
    const j0 = Math.max(0, this.dirty0 - 1), j1 = Math.min(SEG, this.dirty1 + 1), pos = this.aPos.array;
    for (let j = j0; j <= j1; j++) for (let i = 0; i < N; i++) { const k = j * N + i; pos[k * 3 + 1] = this.h[k]; }
    this._normals(j0, j1);
    const start = j0 * N, cnt = (j1 - j0 + 1) * N;
    for (const [a, size] of [[this.aPos, 3], [this.aNor, 3], [this.aHeat, 1], [this.aScorch, 1], [this.aFrost, 1]]) { a.addUpdateRange(start * size, cnt * size); a.needsUpdate = true; }
    this.dirty0 = Infinity; this.dirty1 = -Infinity;
  }
}

// ---------------------------------------------------------------------------
// The world
// ---------------------------------------------------------------------------
export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.loaded = new Set();
    this.uTime = { value: 0 };
    this.onChunksChanged = null; // callback when the set of loaded chunks changes
    const idx = [];
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.push(a, c, b, b, c, d); }
    this.index = new THREE.BufferAttribute(new Uint16Array(idx), 1);

    // --- known-land mask
    this.mask = new Float32Array(MASK_RES * MASK_RES);
    this.maskBytes = new Uint8Array(MASK_RES * MASK_RES);
    this.maskTex = new THREE.DataTexture(this.maskBytes, MASK_RES, MASK_RES, THREE.RedFormat);
    this.maskTex.magFilter = this.maskTex.minFilter = THREE.LinearFilter; this.maskTex.needsUpdate = true;
    const mc = document.createElement('canvas'); mc.width = mc.height = MASK_RES;
    this.maskCanvas = mc; this.maskHalf = MASK_HALF;
    this.maskCtx = mc.getContext('2d', { willReadFrequently: true });
    this.areas = [];             // { x, z, r, grow }  remembered circles (grow 0..1)
    this.roads = [];             // { pts, width, progress } remembered stretches of road (progress in metres)
    this.maskVersion = 0;

    const mat = this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, emissive: 0xffffff, emissiveIntensity: 1 });
    mat.customProgramCacheKey = () => 'world-v2';
    this.uMist = { value: new THREE.Color(0.55, 0.52, 0.74) };
    mat.onBeforeCompile = shader => {
      shader.uniforms.uTime = this.uTime; shader.uniforms.uKnown = { value: this.maskTex }; shader.uniforms.uMist = this.uMist;
      const known = `uniform sampler2D uKnown;
        float knownAt(vec2 p) { return texture2D(uKnown, (p + ${MASK_HALF.toFixed(1)}) / ${(MASK_HALF * 2).toFixed(1)}).r; }`;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          ${known}
          attribute float heat; attribute float scorch; attribute float frost; attribute vec2 biome;
          varying float vHeat; varying float vScorch; varying float vFrost; varying float vBiome; varying float vRoad; varying float vMist; varying vec2 vWp;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vHeat = heat; vScorch = scorch; vFrost = frost; vBiome = biome.x; vRoad = biome.y; vWp = position.xz;
          float mist = 1.0 - smoothstep(0.08, 0.6, knownAt(position.xz));
          vMist = mist;
          transformed.y -= mist * mist * 16.0;       // forgotten land sinks into the mist`)
;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uTime; uniform vec3 uMist;
          float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float tNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + 1.0), f.x), f.y);
          }
          varying float vHeat; varying float vScorch; varying float vFrost; varying float vBiome; varying float vRoad; varying float vMist; varying vec2 vWp;
          // a short stroke from a to b, as coverage (0..1) at p, w = half width
          float stroke(vec2 p, vec2 a, vec2 b, float w) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return 1.0 - smoothstep(w * 0.6, w, length(pa - ba * h)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            // Painted ground: soft two-tone meadow patches, drawn grass tufts and the odd flower,
            // a dirt road with a ragged edge and pebbles. Details fade out when they'd shimmer.
            vec3 base = diffuseColor.rgb;
            float fw = fwidth(vWp.x) + fwidth(vWp.y), detail = 1.0 - smoothstep(0.14, 0.4, fw);
            float patchN = tNoise(vWp * 0.06) * 0.7 + tNoise(vWp * 0.17 + 5.0) * 0.3;
            float pt = smoothstep(0.46, 0.54, patchN);
            vec3 g = mix(base * vec3(0.78, 0.88, 1.0), base * vec3(1.16, 1.12, 0.82), pt);
            // tufts: a little three-blade "w" in some cells
            vec2 c = floor(vWp * 0.95), f = fract(vWp * 0.95) - 0.5;
            float hs = tHash(c), hs2 = tHash(c + 17.3);
            f -= (vec2(hs, hs2) - 0.5) * 0.5;
            float tuft = 0.0;
            if (hs > 0.45) {
              tuft = max(stroke(f, vec2(0.0, 0.12), vec2(-0.12, -0.14), 0.06), stroke(f, vec2(0.0, 0.12), vec2(0.0, -0.18), 0.06));
              tuft = max(tuft, stroke(f, vec2(0.0, 0.12), vec2(0.12, -0.14), 0.06));
            }
            g = mix(g, g * vec3(0.62, 0.76, 0.66), tuft * detail * 0.8);
            // tiny flowers
            vec2 c2 = floor(vWp * 0.9), f2 = fract(vWp * 0.9) - 0.5 - (vec2(tHash(c2 + 3.1), tHash(c2 + 9.7)) - 0.5) * 0.6;
            float fh = tHash(c2 + 41.0);
            if (fh > 0.965) {
              vec3 fc = fh > 0.988 ? vec3(1.0, 0.95, 0.75) : fh > 0.977 ? vec3(1.0, 0.62, 0.78) : vec3(0.75, 0.7, 1.0);
              g = mix(g, fc, (1.0 - smoothstep(0.05, 0.08, length(f2))) * detail);
            }
            // road: warm dirt, ragged painterly edge, pebbles
            float edgeN = tNoise(vWp * 0.8) * 0.25 + tNoise(vWp * 2.6) * 0.1;
            float road = smoothstep(0.38, 0.46, vRoad + edgeN - 0.15);
            vec3 dirt = vec3(0.56, 0.44, 0.3) * (0.9 + 0.15 * tNoise(vWp * 0.3));
            vec2 c3 = floor(vWp * 1.5), f3 = fract(vWp * 1.5) - 0.5 - (vec2(tHash(c3 + 1.7), tHash(c3 + 2.9)) - 0.5) * 0.5;
            float ph = tHash(c3 + 5.5), peb = ph > 0.6 ? 1.0 - smoothstep(0.07 + ph * 0.06, 0.1 + ph * 0.06, length(f3 * vec2(1.0, 1.4))) : 0.0;
            dirt = mix(dirt, ph > 0.8 ? vec3(0.78, 0.72, 0.62) : vec3(0.42, 0.32, 0.22), peb * detail);
            float rim = smoothstep(0.3, 0.38, vRoad + edgeN - 0.15) * (1.0 - road);
            g = mix(g, g * 0.72, rim); // a darker lip where the grass meets the road
            vec3 ground = mix(g, dirt, road);
            diffuseColor.rgb = mix(ground, base, smoothstep(0.2, 0.6, vBiome)); // Ember Hollow keeps its own rock
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.04), clamp(vScorch, 0.0, 1.0) * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.8, 1.0), clamp(vFrost, 0.0, 1.0) * 0.6);`)
        .replace('#include <emissivemap_fragment>', `
          totalEmissiveRadiance = diffuseColor.rgb * 0.08;   // a little self-light so night meadows stay readable
          float hh = clamp(vHeat, 0.0, 1.0);
          vec2 wp = vWp + vec2(sin(uTime * 0.3), cos(uTime * 0.25)) * 0.15;
          float r1 = 1.0 - abs(tNoise(wp * 0.9) * 2.0 - 1.0);
          float r2 = 1.0 - abs(tNoise(wp * 2.3 + 7.1) * 2.0 - 1.0);
          float cracks = pow(max(r1, r2 * 0.85), 7.0) * (0.8 + 0.2 * sin(uTime * 3.0 + vWp.x));
          vec3 lava = mix(vec3(1.0, 0.12, 0.02), vec3(4.0, 1.5, 0.25), hh);
          lava = mix(lava, vec3(6.0, 4.2, 2.0), smoothstep(0.8, 1.0, hh));
          totalEmissiveRadiance += lava * hh * hh * (mix(0.12, 0.9, smoothstep(0.75, 1.0, hh)) + 1.3 * cracks);
          float vein = 1.0 - abs(tNoise(vWp * 0.22 + 3.3) * 2.0 - 1.0), emPatch = smoothstep(0.55, 0.8, tNoise(vWp * 0.05 + 11.0));
          totalEmissiveRadiance += vec3(1.8, 0.4, 0.06) * vBiome * vBiome * pow(vein, 26.0) * (0.35 + emPatch) * (0.6 + 0.4 * sin(uTime * 1.7 + vWp.y * 0.3)); // embers glowing in Ember Hollow's cracks
          totalEmissiveRadiance += vec3(0.25, 0.6, 1.0) * clamp(vFrost, 0.0, 1.0) * 0.3;`)
        .replace('#include <fog_fragment>', `#include <fog_fragment>
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uMist * (0.85 + 0.3 * tNoise(vWp * 0.08 + uTime * 0.05)), smoothstep(0.1, 0.95, vMist) * 0.9);`);
    };
  }

  // --- chunk access ---------------------------------------------------------
  key(cx, cz) { return cx * 1000 + cz; }
  chunk(cx, cz) {
    const lim = WORLD_HALF / CHUNK;
    if (cx < -lim || cz < -lim || cx >= lim || cz >= lim) return null;
    const k = this.key(cx, cz);
    let c = this.chunks.get(k);
    if (!c) { c = new Chunk(this, cx, cz); this.chunks.set(k, c); }
    return c;
  }
  chunkAt(x, z) { return this.chunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK)); }

  heightAt(x, z) {
    const c = this.chunkAt(x, z);
    if (!c) return baseGround(x, z).h;
    const fx = (x - c.x0) / CELL, fz = (z - c.z0) / CELL;
    const i = Math.min(SEG - 1, fx | 0), j = Math.min(SEG - 1, fz | 0), tx = fx - i, tz = fz - j, k = j * N + i, h = c.h;
    return (h[k] * (1 - tx) + h[k + 1] * tx) * (1 - tz) + (h[k + N] * (1 - tx) + h[k + N + 1] * tx) * tz;
  }
  heatAt(x, z) {
    const c = this.chunkAt(x, z); if (!c) return 0;
    const i = Math.round((x - c.x0) / CELL), j = Math.round((z - c.z0) / CELL);
    return c.heat[j * N + i];
  }
  // terrain normal (approximate) at a point
  slopeAt(x, z) { const e = 0.8; return Math.hypot(this.heightAt(x + e, z) - this.heightAt(x - e, z), this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e); }

  // Ray -> ground point: march along the ray, then refine.
  raycast(ray, out = new THREE.Vector3()) {
    const o = ray.origin, d = ray.direction;
    let prevT = 0, t = 0, step = 0.6;
    for (let it = 0; it < 400; it++) {
      t += step;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= this.heightAt(x, z)) {
        let lo = prevT, hi = t;
        for (let b = 0; b < 10; b++) { const m = (lo + hi) / 2; if (o.y + d.y * m <= this.heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
        out.copy(o).addScaledVector(d, hi); out.y = this.heightAt(out.x, out.z);
        return out;
      }
      prevT = t; step = Math.min(2.5, step * 1.04);
    }
    return null;
  }

  _each(x, z, R, fn) {
    const c0 = Math.floor((x - R) / CHUNK), c1 = Math.floor((x + R) / CHUNK), d0 = Math.floor((z - R) / CHUNK), d1 = Math.floor((z + R) / CHUNK);
    for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) { const c = this.chunk(cx, cz); if (c) fn(c); }
  }
  deform(x, z, r, depth, { rim = 0, heat = 0, scorch = 0, heatR = r * 1.15 } = {}) {
    this._each(x, z, Math.max(r * 1.6, heatR) + CELL, c => c.deform(x, z, r, depth, rim, heat, scorch, heatR));
    this.lastDeform = { x, z, r: r * 1.6 };
    if (this.onDeform) this.onDeform(x, z, r, depth);
  }
  chill(x, z, r, amount = 1) { this._each(x, z, r + CELL, c => c.chill(x, z, r, amount)); }

  // --- streaming ------------------------------------------------------------
  // all=false loads at most one new chunk per call (nearest first), so walking never hitches
  stream(px, pz, all = false) {
    const want = new Map(), lim = WORLD_HALF / CHUNK;
    const c0 = Math.floor((px - LOAD_R) / CHUNK), c1 = Math.floor((px + LOAD_R) / CHUNK), d0 = Math.floor((pz - LOAD_R) / CHUNK), d1 = Math.floor((pz + LOAD_R) / CHUNK);
    for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) {
      if (cx < -lim || cz < -lim || cx >= lim || cz >= lim) continue;
      const nx = Math.max(cx * CHUNK, Math.min(px, cx * CHUNK + CHUNK)), nz = Math.max(cz * CHUNK, Math.min(pz, cz * CHUNK + CHUNK));
      if (Math.hypot(nx - px, nz - pz) <= LOAD_R) want.set(this.key(cx, cz), [cx, cz]);
    }
    let changed = false;
    for (const k of this.loaded) if (!want.has(k)) { const c = this.chunks.get(k); this.scene.remove(c.mesh); c.dropMesh(); this.loaded.delete(k); changed = true; }
    let best = null, bestD = Infinity;
    for (const [k, [cx, cz]] of want) {
      if (this.loaded.has(k)) continue;
      if (all) { this.scene.add(this.chunk(cx, cz).buildMesh()); this.loaded.add(k); changed = true; continue; }
      const d = Math.hypot(cx * CHUNK + CHUNK / 2 - px, cz * CHUNK + CHUNK / 2 - pz);
      if (d < bestD) { bestD = d; best = [k, cx, cz]; }
    }
    if (best) { this.scene.add(this.chunk(best[1], best[2]).buildMesh()); this.loaded.add(best[0]); changed = true; }
    if (changed && this.onChunksChanged) this.onChunksChanged();
  }
  loadedChunks() { return [...this.loaded].map(k => this.chunks.get(k)); }

  update(dt, time, px, pz) {
    this.uTime.value = time;
    this.stream(px, pz);
    for (const c of this.chunks.values()) if (c.hot1 >= c.hot0 || c.dirty1 >= c.dirty0) c.update(dt);
  }

  // --- known land -----------------------------------------------------------
  addArea(x, z, r, grow = 1) { const a = { x, z, r, grow }; this.areas.push(a); this.redrawMask(); return a; }
  addRoad(pts, width, progress) { const rd = { pts, width, progress }; this.roads.push(rd); this.redrawMask(); return rd; }
  redrawMask() {
    const g = this.maskCtx, S = MASK_RES / (MASK_HALF * 2), P = (x) => (x + MASK_HALF) * S;
    g.fillStyle = '#000'; g.fillRect(0, 0, MASK_RES, MASK_RES);
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const a of this.areas) if (a.grow > 0) { g.beginPath(); g.arc(P(a.x), P(a.z), a.r * a.grow * S, 0, Math.PI * 2); g.fill(); }
    for (const rd of this.roads) {
      if (rd.progress <= 0) continue;
      g.lineWidth = rd.width * S; g.beginPath();
      let acc = 0; g.moveTo(P(rd.pts[0][0]), P(rd.pts[0][1]));
      for (let i = 0; i < rd.pts.length - 1; i++) {
        const [ax, az] = rd.pts[i], [bx, bz] = rd.pts[i + 1], L = Math.hypot(bx - ax, bz - az);
        if (acc + L >= rd.progress) { const t = (rd.progress - acc) / L; g.lineTo(P(ax + (bx - ax) * t), P(az + (bz - az) * t)); break; }
        g.lineTo(P(bx), P(bz)); acc += L;
      }
      g.stroke();
    }
    const img = g.getImageData(0, 0, MASK_RES, MASK_RES).data, m = this.mask, tmp = new Float32Array(m.length), R = 3;
    for (let i = 0; i < m.length; i++) m[i] = img[i * 4] / 255;
    // separable box blur (twice) for a soft shore
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < MASK_RES; y++) { let s = 0; const row = y * MASK_RES;
        for (let x = -R; x <= R; x++) s += m[row + Math.max(0, Math.min(MASK_RES - 1, x))];
        for (let x = 0; x < MASK_RES; x++) { tmp[row + x] = s / (2 * R + 1); s += m[row + Math.min(MASK_RES - 1, x + R + 1)] - m[row + Math.max(0, x - R)]; } }
      for (let x = 0; x < MASK_RES; x++) { let s = 0;
        for (let y = -R; y <= R; y++) s += tmp[Math.max(0, Math.min(MASK_RES - 1, y)) * MASK_RES + x];
        for (let y = 0; y < MASK_RES; y++) { m[y * MASK_RES + x] = s / (2 * R + 1); s += tmp[Math.min(MASK_RES - 1, y + R + 1) * MASK_RES + x] - tmp[Math.max(0, y - R) * MASK_RES + x]; } }
    }
    for (let i = 0; i < m.length; i++) this.maskBytes[i] = m[i] * 255;
    this.maskTex.needsUpdate = true;
    this.maskVersion++;
  }
  knownAt(x, z) {
    const S = MASK_RES / (MASK_HALF * 2), fx = (x + MASK_HALF) * S - 0.5, fz = (z + MASK_HALF) * S - 0.5;
    const i = Math.max(0, Math.min(MASK_RES - 2, Math.floor(fx))), j = Math.max(0, Math.min(MASK_RES - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - i)), tz = Math.max(0, Math.min(1, fz - j)), m = this.mask, k = j * MASK_RES + i;
    return (m[k] * (1 - tx) + m[k + 1] * tx) * (1 - tz) + (m[k + MASK_RES] * (1 - tx) + m[k + MASK_RES + 1] * tx) * tz;
  }
  // points along the mist shore near (px, pz), for the mist wall
  shorePoints(px, pz, radius, out) {
    out.length = 0;
    const S = MASK_RES / (MASK_HALF * 2), r = Math.ceil(radius * S), ci = Math.floor((px + MASK_HALF) * S), cj = Math.floor((pz + MASK_HALF) * S);
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= MASK_RES || j >= MASK_RES) continue;
      const v = this.mask[j * MASK_RES + i];
      if (v > 0.25 && v < 0.6) out.push((i + 0.5) / S - MASK_HALF, (j + 0.5) / S - MASK_HALF);
    }
    return out;
  }

  // --- saving -----------------------------------------------------------------
  serialize() {
    const out = {};
    for (const c of this.chunks.values()) {
      if (!c.damaged) continue;
      const d = new Int16Array(N * N), s = new Uint8Array(N * N);
      for (let k = 0; k < N * N; k++) { d[k] = Math.round((c.h[k] - c.base[k]) * 100); s[k] = Math.round(c.scorch[k] * 255); }
      out[`${c.cx},${c.cz}`] = [b64(new Uint8Array(d.buffer)), b64(s)];
    }
    return out;
  }
  restore(data) {
    for (const key in data || {}) {
      const [cx, cz] = key.split(',').map(Number), c = this.chunk(cx, cz); if (!c) continue;
      const d = new Int16Array(unb64(data[key][0]).buffer), s = unb64(data[key][1]);
      for (let k = 0; k < N * N; k++) { c.h[k] = Math.max(digFloor(c.base[k]), c.base[k] + d[k] / 100); c.scorch[k] = s[k] / 255; } // (old saves could be dug through the mist)
      c.damaged = true;
      if (c.mesh) { c.dirty0 = 0; c.dirty1 = SEG; }
    }
  }
}
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(str) { const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
