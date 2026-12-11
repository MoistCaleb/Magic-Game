import * as THREE from 'three';
import { CHUNK, baseGround, fbm, rand, GEO, padProtect } from './world.js';

// World props: trees, rocks, bushes, flowers, and the scorched things of Ember
// Hollow. Each kind is one InstancedMesh; only props in loaded chunks that are
// on remembered land are drawn. Explosions knock trees down to stumps and break
// rocks. Placement is seeded per chunk, so the world is the same every visit and
// only the list of destroyed props needs saving.

// Merge simple parts into one geometry with vertex colours.
function merge(parts) {
  const geos = parts.map(({ geo, color, m }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), col = new THREE.Color(color);
    for (let i = 0; i < n; i++) col.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  });
  const total = geos.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) {
    g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
const M = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(sx, sy, sz));

const KINDS = {
  tree: { cap: 700, r: 0.45, blocks: true, breakTo: 'stump', geo: () => merge([
    { geo: new THREE.CylinderGeometry(0.16, 0.26, 1.7, 6), color: 0x8a5a3a, m: M(0, 0.85) },
    { geo: new THREE.IcosahedronGeometry(1.15, 0), color: 0x6fbf5a, m: M(0, 2.4) },
    { geo: new THREE.IcosahedronGeometry(0.8, 0), color: 0x84cf62, m: M(0.55, 2.95, 0.2) },
    { geo: new THREE.IcosahedronGeometry(0.75, 0), color: 0x5aa851, m: M(-0.5, 2.8, -0.35) }]) },
  pine: { cap: 500, r: 0.4, blocks: true, breakTo: 'stump', geo: () => merge([
    { geo: new THREE.CylinderGeometry(0.14, 0.22, 1.2, 6), color: 0x7a4e34, m: M(0, 0.6) },
    { geo: new THREE.ConeGeometry(1.2, 1.6, 7), color: 0x3f8f6a, m: M(0, 1.7) },
    { geo: new THREE.ConeGeometry(0.95, 1.4, 7), color: 0x4aa078, m: M(0, 2.5) },
    { geo: new THREE.ConeGeometry(0.65, 1.2, 7), color: 0x58b386, m: M(0, 3.25) }]) },
  rock: { cap: 400, r: 0.75, blocks: true, breakTo: null, geo: () => merge([
    { geo: new THREE.DodecahedronGeometry(0.8, 0), color: 0x9a92b0, m: M(0, 0.35, 0, 1, 0.7, 1) },
    { geo: new THREE.DodecahedronGeometry(0.45, 0), color: 0xaaa2c0, m: M(0.6, 0.2, 0.3) }]) },
  bush: { cap: 600, r: 0, blocks: false, breakTo: null, geo: () => merge([
    { geo: new THREE.IcosahedronGeometry(0.55, 0), color: 0x5fae55, m: M(0, 0.35) },
    { geo: new THREE.IcosahedronGeometry(0.42, 0), color: 0x72c062, m: M(0.45, 0.3, 0.15) },
    { geo: new THREE.IcosahedronGeometry(0.4, 0), color: 0x55a04c, m: M(-0.4, 0.28, -0.2) }]) },
  flowers: { cap: 900, r: 0, blocks: false, breakTo: null, geo: () => {
    const parts = [{ geo: new THREE.IcosahedronGeometry(0.28, 0), color: 0x67b85a, m: M(0, 0.05, 0, 1.6, 0.5, 1.6) }];
    const cols = [0xff9ec7, 0xfff08a, 0xffffff, 0xc7a8ff, 0xff9ec7, 0xfff08a];
    cols.forEach((c, i) => { const a = i / cols.length * Math.PI * 2; parts.push({ geo: new THREE.IcosahedronGeometry(0.11, 0), color: c, m: M(Math.cos(a) * 0.42, 0.28 + (i % 2) * 0.08, Math.sin(a) * 0.42) }); });
    return merge(parts);
  } },
  // ground cover: real 3D grass clumps that sway, so the meadow has depth instead of being a painted floor
  grass: { cap: 7000, r: 0, blocks: false, breakTo: null, sway: true, noCast: true, geo: () => {
    const parts = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + (i % 2) * 0.4, d = 0.1 + (i % 3) * 0.1, h = 0.55 + ((i * 37) % 5) * 0.1;
      parts.push({ geo: new THREE.ConeGeometry(0.11, h, 3), color: i % 3 === 0 ? 0x8fd06a : i % 3 === 1 ? 0x6fb85a : 0x5aa45a,
        m: new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * d, h / 2, Math.sin(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35)), new THREE.Vector3(1, 1, 1)) });
    }
    return merge(parts);
  } },
  pebbles: { cap: 900, r: 0, blocks: false, breakTo: null, noCast: true, geo: () => merge([
    { geo: new THREE.DodecahedronGeometry(0.16, 0), color: 0xa49cb8, m: M(0, 0.04, 0, 1, 0.55, 1) },
    { geo: new THREE.DodecahedronGeometry(0.11, 0), color: 0x8c84a2, m: M(0.24, 0.03, 0.1, 1, 0.6, 1) },
    { geo: new THREE.DodecahedronGeometry(0.08, 0), color: 0xb4acc6, m: M(-0.18, 0.02, -0.14, 1, 0.6, 1) }]) },
  birch: { cap: 400, r: 0.35, blocks: true, breakTo: 'stump', geo: () => merge([
    { geo: new THREE.CylinderGeometry(0.11, 0.17, 3.0, 6), color: 0xeee6dc, m: M(0, 1.5) },
    { geo: new THREE.CylinderGeometry(0.115, 0.115, 0.08, 6), color: 0x3a3030, m: M(0, 1.1) },
    { geo: new THREE.CylinderGeometry(0.105, 0.105, 0.06, 6), color: 0x3a3030, m: M(0, 1.9) },
    { geo: new THREE.IcosahedronGeometry(0.85, 0), color: 0xb8d86a, m: M(0, 3.3, 0, 0.9, 1.3, 0.9) },
    { geo: new THREE.IcosahedronGeometry(0.6, 0), color: 0xcae07a, m: M(0.35, 2.75, 0.15, 0.9, 1.2, 0.9) }]) },
  oak: { cap: 300, r: 0.6, blocks: true, breakTo: 'stump', geo: () => merge([
    { geo: new THREE.CylinderGeometry(0.26, 0.42, 2.0, 7), color: 0x6a4630, m: M(0, 1.0) },
    { geo: new THREE.CylinderGeometry(0.08, 0.14, 1.2, 5), color: 0x6a4630, m: M(0.45, 1.9, 0, 1, 1, 1, 0, -0.8) },
    { geo: new THREE.IcosahedronGeometry(1.6, 0), color: 0x4f9a4a, m: M(0, 3.1, 0, 1.15, 0.85, 1.15) },
    { geo: new THREE.IcosahedronGeometry(1.05, 0), color: 0x5fae52, m: M(1.1, 2.9, 0.35) },
    { geo: new THREE.IcosahedronGeometry(1.0, 0), color: 0x468c44, m: M(-1.0, 2.8, -0.45) },
    { geo: new THREE.IcosahedronGeometry(0.9, 0), color: 0x6cbb5c, m: M(0.1, 3.8, 0.4) }]) },
  stump: { cap: 500, r: 0.3, blocks: true, breakTo: null, geo: () => merge([
    { geo: new THREE.CylinderGeometry(0.2, 0.3, 0.5, 6), color: 0x3a2a24, m: M(0, 0.25) },
    { geo: new THREE.CylinderGeometry(0.06, 0.1, 0.6, 4), color: 0x2a1e1a, m: M(0.1, 0.6, 0, 1, 1, 1, 0, 0.4) }]) },
  deadtree: { cap: 300, r: 0.35, blocks: true, breakTo: 'stump', geo: () => merge([
    { geo: new THREE.CylinderGeometry(0.12, 0.26, 2.6, 5), color: 0x2e2226, m: M(0, 1.3) },
    { geo: new THREE.CylinderGeometry(0.05, 0.1, 1.3, 4), color: 0x2e2226, m: M(0.4, 2.1, 0, 1, 1, 1, 0, -0.9) },
    { geo: new THREE.CylinderGeometry(0.04, 0.08, 1.0, 4), color: 0x2e2226, m: M(-0.35, 1.7, 0.1, 1, 1, 1, 0, 1.0) }]) },
  ashrock: { cap: 300, r: 0.7, blocks: true, breakTo: null, geo: () => merge([
    { geo: new THREE.DodecahedronGeometry(0.85, 0), color: 0x3c3036, m: M(0, 0.4, 0, 1, 0.8, 1) },
    { geo: new THREE.DodecahedronGeometry(0.4, 0), color: 0x4a3a40, m: M(-0.6, 0.2, 0.2) }]) },
  crystal: { cap: 200, r: 0, blocks: false, breakTo: null, glow: true, geo: () => merge([
    { geo: new THREE.OctahedronGeometry(0.35, 0), color: 0xffffff, m: M(0, 0.6, 0, 1, 2.2, 1) },
    { geo: new THREE.OctahedronGeometry(0.22, 0), color: 0xffffff, m: M(0.3, 0.35, 0.1, 1, 1.8, 1, 0, -0.5) },
    { geo: new THREE.OctahedronGeometry(0.2, 0), color: 0xffffff, m: M(-0.25, 0.3, -0.15, 1, 1.6, 1, 0, 0.6) }]) },
};

export function createProps(scene, world, toonGradient) {
  const meshes = {}, windU = { value: 0 };
  for (const [k, K] of Object.entries(KINDS)) {
    const mat = K.glow
      ? new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.1, 0.3), vertexColors: true })
      : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient, emissive: 0x1a1426 });
    if (K.sway) mat.onBeforeCompile = (sh) => { // the grass leans in a slow wind; tips move, roots don't
      sh.uniforms.uWind = windU;
      sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = position.y * position.y * 1.6;
          transformed.x += sin(uWind * 1.7 + wp.x * 0.35 + wp.z * 0.21) * 0.09 * k; transformed.z += cos(uWind * 1.3 + wp.z * 0.3) * 0.05 * k; }`);
    };
    const m = new THREE.InstancedMesh(K.geo(), mat, K.cap);
    if (K.noCast) m.userData.noCast = true;
    m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m); meshes[k] = m;
  }
  const byChunk = new Map();       // chunk key -> props
  const destroyed = new Set();     // prop ids
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();

  function generate(cx, cz) {
    const key = `${cx},${cz}`;
    if (byChunk.has(key)) return byChunk.get(key);
    const r = rand((cx * 73856093) ^ (cz * 19349663) ^ 0x5bd1e995), list = [];
    for (let i = 0; i < 90; i++) {
      const x = cx * CHUNK + r() * CHUNK, z = cz * CHUNK + r() * CHUNK, b = baseGround(x, z), roll = r(), rot = r() * Math.PI * 2;
      let s = 0.8 + r() * 0.5;
      if (b.road > 0.08) continue;
      if (padProtect(x, z) < 1) continue; // keep the cottages and the square clear
      const inVillage = Math.hypot(x - GEO.square.x, z - GEO.square.z) < 26;
      let kind = null;
      if (b.ember > 0.5) kind = roll < 0.12 ? 'deadtree' : roll < 0.24 ? 'ashrock' : roll < 0.32 ? 'crystal' : null;
      else {
        const forest = fbm(x * 0.018 + 4, z * 0.018 - 9, 3);
        const cr = Math.hypot(x - GEO.crater.x, z - GEO.crater.z);
        const wood = cr > GEO.crater.r * 1.3 && x > GEO.moorEnd - 20 + forest * 30; // the Drizzlemere: dark wet pinewood
        const moor = cr > GEO.crater.r * 1.3 && !wood;                               // the Windmoor: wide, bare, stony
        if (inVillage) kind = roll < 0.12 ? 'bush' : roll < 0.4 ? 'flowers' : null; // gardens, no forest
        else if (wood) kind = forest > -0.25 ? (roll < 0.55 ? 'pine' : roll < 0.62 ? 'tree' : roll < 0.7 ? 'bush' : roll < 0.74 ? 'rock' : null) : (roll < 0.1 ? 'pine' : roll < 0.3 ? 'bush' : null);
        else if (moor) kind = forest > 0.32 ? (roll < 0.2 ? 'tree' : roll < 0.3 ? 'pine' : null) : (roll < 0.035 ? 'rock' : roll < 0.045 ? 'tree' : roll < 0.12 ? 'bush' : roll < 0.3 ? 'flowers' : null);
        else if (forest > 0.12) kind = roll < 0.3 ? 'tree' : roll < 0.5 ? 'pine' : roll < 0.6 ? 'birch' : roll < 0.66 ? 'oak' : roll < 0.78 ? 'bush' : null;
        else kind = roll < 0.035 ? 'tree' : roll < 0.05 ? 'oak' : roll < 0.06 ? 'birch' : roll < 0.09 ? 'rock' : roll < 0.2 ? 'bush' : roll < 0.42 ? 'flowers' : roll < 0.5 ? 'pebbles' : null;
      }
      if (!kind) continue;
      if (kind === 'rock' && Math.hypot(x - GEO.crater.x, z - GEO.crater.z) > GEO.crater.r * 1.3 && x < GEO.moorEnd) s *= 1.6 + r() * 1.2; // lone moor boulders
      list.push({ id: `${key},${i}`, kind, x, z, rot, s, y: 0, idx: -1, tint: 0.85 + r() * 0.3 });
    }
    // grass clumps: clustered by noise, thick at the edges of woods and in hollows, none on roads or in the hollow
    for (let i = 0; i < 420; i++) {
      const x = cx * CHUNK + r() * CHUNK, z = cz * CHUNK + r() * CHUNK, keep = r(), rot = r() * Math.PI * 2, s = 0.9 + r() * 0.8, tint = 0.82 + r() * 0.3;
      const dens = 0.6 + 0.9 * fbm(x * 0.07 + 11, z * 0.07 - 4, 2); // patchy: thick drifts and bare stretches
      if (keep > dens) continue;
      const b = baseGround(x, z);
      if (b.road > 0.05 || b.ember > 0.3 || padProtect(x, z) < 1) continue;
      list.push({ id: `${key},g${i}`, kind: 'grass', x, z, rot, s, y: 0, idx: -1, tint });
    }
    byChunk.set(key, list);
    return list;
  }

  let active = [];
  function rebuild() {
    for (const m of Object.values(meshes)) m.count = 0;
    active = [];
    for (const c of world.loadedChunks()) for (const p of generate(c.cx, c.cz)) {
      if (world.knownAt(p.x, p.z) < 0.55) { p.idx = -1; continue; }
      const kind = destroyed.has(p.id) ? KINDS[p.kind].breakTo : p.kind;
      if (!kind) { p.idx = -1; continue; }
      p.cur = kind;
      const m = meshes[kind]; if (m.count >= KINDS[kind].cap) continue;
      p.idx = m.count++;
      place(p); active.push(p);
      m.setColorAt(p.idx, v.setScalar(p.tint));
    }
    for (const m of Object.values(meshes)) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  function place(p) {
    p.y = world.heightAt(p.x, p.z);
    m4.compose(v.set(p.x, p.y - 0.05, p.z), q.setFromEuler(e.set(0, p.rot, 0)), sc.setScalar(p.s));
    meshes[p.cur].setMatrixAt(p.idx, m4);
  }

  return {
    meshes,
    rebuild,
    // ground moved: re-seat props near (x, z)
    settle(x, z, r) {
      let any = false;
      for (const p of active) if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) { place(p); any = true; meshes[p.cur].instanceMatrix.needsUpdate = true; }
      return any;
    },
    // explosion: knock down/break props within r; returns what broke (for effects)
    blast(x, z, r) {
      const broke = [];
      for (const p of active) {
        if (p.cur === 'stump' || p.cur === 'grass' || p.cur === 'pebbles' || destroyed.has(p.id)) continue;
        if (Math.hypot(p.x - x, p.z - z) < r) { destroyed.add(p.id); broke.push(p); }
      }
      if (broke.length) rebuild();
      return broke;
    },
    // push a circle (the player) out of solid props
    collide(pos, rad) {
      for (const p of active) {
        const K = KINDS[p.cur]; if (!K.blocks) continue;
        const dx = pos.x - p.x, dz = pos.z - p.z, rr = K.r * p.s + rad;
        if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
        const d = Math.hypot(dx, dz);
        if (d < rr && d > 1e-4) { pos.x = p.x + dx / d * rr; pos.z = p.z + dz / d * rr; }
      }
    },
    tick(t) { windU.value = t; },
    serialize: () => [...destroyed],
    restore(list) { for (const id of list || []) destroyed.add(id); rebuild(); },
  };
}
