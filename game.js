import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { recognizeStroke as recognize } from './recognizer.js';
import { World, GEO, WS, ROAD_LENGTH, roadPoint, rand } from './world.js';
import { createProps } from './props.js';
import { createVillage } from './story.js';
import { createQuests } from './quests.js';
import { makeCreature, SPECIES, ROSTER } from './creatures.js';
import { makeKit } from './characters.js';
import { createInteriors } from './interiors.js';
import { createWeather } from './weather.js';
import { createEmber } from './ember.js';
import { createOldRoad } from './oldroad.js';
import { createTrace } from './trace.js';
import { createSidePlaces } from './sideplaces.js';
import { createWilds } from './wilds.js';
import { createSpellBook } from './spellbook.js';
import { createWorldMap } from './worldmap.js';

// =====================================================================
//  CONFIG
// =====================================================================
const iconPath = pts => 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join(' L');
const STAR_ICON = iconPath(Array.from({ length: 6 }, (_, k) => { const a = -Math.PI / 2 + (k % 5) * 4 * Math.PI / 5; return [13 + Math.cos(a) * 11, 14 + Math.sin(a) * 11]; }));
const SPIRAL_ICON = iconPath(Array.from({ length: 48 }, (_, i) => { const t = i / 47, r = 11 * (1 - 0.88 * t), a = t * 2.3 * 2 * Math.PI; return [13 + Math.cos(a) * r, 13 + Math.sin(a) * r]; }));
const SPELLS = {
  bolt:     { label: 'ARCANE BOLT',     cost: 6,  color: '#8fd8ff', glow: '#3d7bff', icon: 'M4 22 L22 4' },
  fireball: { label: 'FIREBALL',        cost: 20, color: '#ffb347', glow: '#ff4500', icon: 'M13 3 L23 21 L3 21 Z' }, // a triangle: the old sign for fire
  nova:     { label: 'FROST NOVA',      cost: 28, color: '#c9f6ff', glow: '#3fd7ff', icon: 'M13 3 A10 10 0 1 1 12.9 3' },
  chain:    { label: 'CHAIN LIGHTNING', cost: 32, color: '#f4eaff', glow: '#b05cff', icon: 'M4 4 L22 4 L4 22 L22 22' },
  earth:    { label: 'STONE SPIKES',    cost: 24, color: '#e6c48f', glow: '#9a5a22', icon: 'M3 21 L13 4 L23 21' }, // a mountain
  meteor:   { label: 'METEOR STORM',    cost: 60, color: '#ff8c5a', glow: '#ff1e00', icon: STAR_ICON },
  ult:      { label: 'SINGULARITY',     cost: 0, ult: true, color: '#ffd0a0', glow: '#ff5a1a', icon: SPIRAL_ICON },
};
const isTouch = matchMedia('(pointer: coarse)').matches;

// =====================================================================
//  RENDERER / SCENE
// =====================================================================
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const MAX_DPR = Math.min(devicePixelRatio, isTouch ? 1.5 : 2);
let dpr = MAX_DPR;
renderer.setPixelRatio(dpr);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const BG = new THREE.Color(0x2b2452);
scene.background = BG.clone();
scene.fog = new THREE.FogExp2(0x3a3062, 0.013);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera); // points at a house's room while Mote is indoors
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.45, 0.82);
// On touch devices run bloom from a quarter-res source: it's a blur anyway, and its
// mip chain is the most expensive part of the frame on mobile GPUs.
if (isTouch) {
  const setSize = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => setSize(w / 2, h / 2);
  bloom.radius = 0.1; bloom.strength = 0.7; // lower-res mips spread wider; tighten to keep the same look
}
composer.addPass(bloom);
composer.addPass(new OutputPass());

const hemi = new THREE.HemisphereLight(0x8f98e8, 0x2a1e30, 0.75); // less fill, so the sun can model things
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xffc6a0, 2.9); // low dusk sun, long shadows
const SUN_DIR = new THREE.Vector3(16, 15, 9).normalize();
moon.position.copy(SUN_DIR).multiplyScalar(40);
// one soft shadow map that follows Mote around: it's what puts everything on the ground
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
moon.castShadow = true;
moon.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05; moon.shadow.radius = 3;
scene.add(moon, moon.target);
// anything solid casts and receives; glows, ink outlines and see-through things don't
function shadowPass(root) {
  root.traverse(o => {
    if (!o.isMesh || o.userData.sh) return; o.userData.sh = true;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.transparent || m.side === THREE.BackSide || m.isMeshBasicMaterial || m.isSpriteMaterial || m.isPointsMaterial) return;
    o.receiveShadow = true; o.castShadow = !o.userData.noCast;
  });
}
function followSun(x, y, z) {
  const s = 52 / (isTouch ? 1024 : 2048); // snap to shadow texels so edges don't crawl
  x = Math.round(x / s) * s; z = Math.round(z / s) * s;
  moon.target.position.set(x, y, z); moon.position.set(x, y, z).addScaledVector(SUN_DIR, 40);
}

// Pool of point lights (fixed count avoids shader recompiles)
const lightPool = [];
for (let i = 0; i < 3; i++) { // every point light costs per-pixel on all lit surfaces
  const l = new THREE.PointLight(0xffffff, 0, 16, 2);
  l.userData = { t: 0, dur: 1, peak: 0 };
  scene.add(l); lightPool.push(l);
}
function flashLight(pos, color, intensity, dur, dist = 16) {
  let l = lightPool.find(l => l.userData.t <= 0) || lightPool.reduce((a, b) => (a.userData.t < b.userData.t ? a : b));
  l.position.copy(pos); l.position.y = Math.max(pos.y, groundAt(pos.x, pos.z) + 1.5);
  l.color.set(color); l.distance = dist;
  l.userData.t = dur; l.userData.dur = dur; l.userData.peak = intensity;
  l.intensity = intensity;
}

// =====================================================================
//  ARENA
// =====================================================================
const world = new World(scene);
const terrain = world; // spells talk to the ground through this
const groundAt = (x, z) => world.heightAt(x, z);
// Remembered land: the crater around Brambleford, and the old road east until it fades into mist.
const ROAD_KNOWN = (() => { for (let d = 0; d < ROAD_LENGTH; d++) { const p = roadPoint(d); if (Math.hypot(p.x, p.z) > GEO.crater.r + 36) return d; } return ROAD_LENGTH; })();
world.addArea(GEO.crater.x, GEO.crater.z, GEO.crater.r + 24);
const oldRoad = world.addRoad(GEO.road, 70, ROAD_KNOWN); // remembering the road brings back the land either side of it, not just a lane
const emberArea = world.addArea(GEO.ember.x, GEO.ember.z, GEO.ember.r + 8, 0);
world.stream(GEO.home.x, GEO.home.z, true);
const TOON_GRAD = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
TOON_GRAD.minFilter = TOON_GRAD.magFilter = THREE.NearestFilter; TOON_GRAD.needsUpdate = true;
const props = createProps(scene, world, TOON_GRAD);
props.rebuild();
world.onChunksChanged = () => props.rebuild();
world.onDeform = (x, z, r) => props.settle(x, z, r * 1.7);
// A sea of mist below the edge of the remembered world, out to the horizon.
const mistSea = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#b9b2d8'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 10 + Math.random() * 40, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,250,255,${0.15 + Math.random() * 0.2})`); gr.addColorStop(1, 'rgba(255,250,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshBasicMaterial({ map: t, color: 0x9a92c4 }));
  m.rotation.x = -Math.PI / 2; m.position.y = -7; scene.add(m);
  return m;
})();

// The mist wall: soft sprites drifting along the shore of the known world.
const mist = (() => {
  const MAX = 420, pos = new Float32Array(MAX * 3), seed = new Float32Array(MAX);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  g.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: world.uTime, uColor: { value: world.uMist.value }, uScale: { value: 600 } },
    vertexShader: `attribute float seed; uniform float uTime; uniform float uScale; varying float vA;
      void main() {
        vec3 p = position; p.x += sin(uTime * 0.2 + seed * 6.0) * 1.5; p.z += cos(uTime * 0.17 + seed * 5.0) * 1.5; p.y += sin(uTime * 0.3 + seed * 9.0) * 0.8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = min(900.0, uScale * (4.0 + seed * 4.0) / -mv.z); vA = 0.6 + 0.4 * sin(uTime * 0.5 + seed * 20.0);
      }`,
    fragmentShader: `uniform vec3 uColor; varying float vA;
      void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(uColor * 1.1, a * a * 0.3 * vA); }`,
    transparent: true, depthWrite: false,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  const shore = []; let lx = 1e9, lz = 1e9, lv = -1;
  return {
    mat,
    update(px, pz) {
      if (Math.hypot(px - lx, pz - lz) < 6 && lv === world.maskVersion) return;
      lx = px; lz = pz; lv = world.maskVersion;
      world.shorePoints(px, pz, 64, shore);
      const r = rand(7), step = Math.max(2, Math.ceil(shore.length / MAX) * 2);
      let n = 0;
      for (let i = 0; i < shore.length && n < MAX; i += step) {
        const x = shore[i] + (r() - .5) * 2, z = shore[i + 1] + (r() - .5) * 2;
        pos[n * 3] = x; pos[n * 3 + 1] = groundAt(x, z) - 2 + r() * 6; pos[n * 3 + 2] = z; seed[n] = r(); n++;
      }
      g.attributes.position.needsUpdate = true; g.attributes.seed.needsUpdate = true; g.setDrawRange(0, n);
    },
  };
})();

// A beacon over wherever the tracked quest points: a soft golden shaft and a turning diamond.
const questBeacon = (() => {
  const g = new THREE.Group(); scene.add(g);
  const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.2, 0.45), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beamGeo = new THREE.CylinderGeometry(0.22, 0.55, 14, 10, 1, true); beamGeo.translate(0, 7, 0);
  { const c = beamGeo.attributes.position; const col = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { const k = 1 - c.getY(i) / 14; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k * k; } beamGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); beamMat.vertexColors = true; }
  const beam = new THREE.Mesh(beamGeo, beamMat); beam.userData.noCast = true; g.add(beam);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.6) })); gem.scale.y = 1.5; g.add(gem);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.5, 0.5), transparent: true, opacity: 0.6, depthWrite: false })); ring.rotation.x = -Math.PI / 2; g.add(ring);
  let a = 0, last = null;
  return {
    update(dt, time, at) {
      const near = at && Math.hypot(at.x - player.pos.x, at.z - player.pos.z) < 4.5;
      const want = at && !near && state.mode !== 'title' && !state.indoor ? 1 : 0;
      if (at && (!last || Math.hypot(at.x - last.x, at.z - last.z) > 8)) a = Math.min(a, 0.01); // a new target: fade in fresh rather than slide
      a += (want - a) * Math.min(1, dt * 4);
      g.visible = a > 0.02;
      if (!g.visible || !at) return;
      last = { x: at.x, z: at.z };
      const y = groundAt(at.x, at.z);
      g.position.set(at.x, y, at.z);
      beamMat.opacity = 0.32 * a; ring.material.opacity = 0.6 * a * (0.6 + 0.4 * Math.sin(time * 3));
      gem.position.y = 2.4 + Math.sin(time * 2) * 0.18; gem.rotation.y = time * 1.6; gem.scale.setScalar(a).y *= 1.5;
      ring.position.y = 0.06; ring.scale.setScalar(1 + 0.15 * Math.sin(time * 3));
    },
  };
})();

// Glowing waystones line the old road; they light up as the road is remembered.
const roadStones = (() => {
  const list = [];
  for (let d = 2; d < ROAD_LENGTH; d += 16) for (const side of [-1, 1]) { // sparse: a long road, a stone every so often
    const p = roadPoint(d); list.push({ d, x: p.x - p.dz * side * 3.6, z: p.z + p.dx * side * 3.6, s: 0 });
  }
  const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.5, 3.2) }), list.length);
  mesh.frustumCulled = false; scene.add(mesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  return {
    update(dt, progress, time, on = true) {
      list.forEach((st, i) => {
        const want = on && st.d <= progress ? 1 : 0;
        if (want && st.s === 0 && progress < ROAD_LENGTH) P.burst(v.set(st.x, groundAt(st.x, st.z) + 0.4, st.z), 8, 3, [[1.2, 1.6, 4], [2, 2, 4]], 0.3, 0.5, { up: 2 });
        st.s += (want - st.s) * Math.min(1, dt * 6); if (Math.abs(st.s - want) < 0.01) st.s = want;
        const bob = Math.sin(time * 2 + i) * 0.08;
        m4.compose(v.set(st.x, groundAt(st.x, st.z) + 0.35 + bob, st.z), q, sc.setScalar(st.s * (1 + 0.15 * Math.sin(time * 3 + i))));
        mesh.setMatrixAt(i, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
})();

// Stars (they follow the camera)
let stars;
{
  const n = 600, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 80 + Math.random() * 60;
    pos.set([Math.cos(a) * r, 20 + Math.random() * 60, Math.sin(a) * r], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfaaff, size: 0.5, fog: false })); scene.add(stars);
}

// =====================================================================
//  PARTICLES (one big additive GPU point cloud)
// =====================================================================
class Particles {
  // Live particles are kept packed in [0, n): update touches only live ones,
  // dead ones are swap-removed, and only the live range is uploaded to the GPU.
  constructor(max) {
    this.max = max; this.n = 0; this.ow = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3); this.base = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max);
    const g = this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('color', this.aCol); g.setAttribute('size', this.aSize);
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uScale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
        gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard; float a = 1.0 - smoothstep(0.0, 0.5, d); a = a * a * (1.0 + 2.0 * (1.0 - smoothstep(0.0, 0.18, d)));
        gl_FragColor = vec4(vC * a, 1.0); }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  spawn(x, y, z, vx, vy, vz, r, g, b, size, life, opts) {
    let i;
    if (this.n < this.max) i = this.n++;
    else { i = this.ow; this.ow = (this.ow + 1) % this.max; } // saturated: recycle oldest-ish slot
    const k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.base[k] = r; this.base[k + 1] = g; this.base[k + 2] = b;
    this.col[k] = r; this.col[k + 1] = g; this.col[k + 2] = b; this.size[i] = size;
    this.s0[i] = size; this.s1[i] = opts?.sizeEnd ?? 0; this.life[i] = life; this.maxLife[i] = life;
    this.drag[i] = opts?.drag ?? 2; this.grav[i] = opts?.grav ?? 0;
  }
  burst(p, n, speed, colors, size, life, opts = {}) {
    const up = opts.up ?? 0.5, spread = opts.spread ?? 0, lift = opts.lift ?? 0;
    for (let j = 0; j < n; j++) {
      const c = colors[(Math.random() * colors.length) | 0];
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.25 + Math.random() * 0.75), sp = Math.sin(ph);
      this.spawn(p.x + (Math.random() - .5) * spread, p.y + (Math.random() - .5) * spread, p.z + (Math.random() - .5) * spread,
        sp * Math.cos(th) * s, Math.abs(Math.cos(ph)) * s * up + lift, sp * Math.sin(th) * s,
        c[0], c[1], c[2], size * (0.5 + Math.random()), life * (0.5 + Math.random() * 0.7), opts);
    }
  }
  update(dt) {
    const { pos, vel, col, base, size, s0, s1, life, maxLife, drag, grav } = this;
    let n = this.n;
    for (let i = 0; i < n;) {
      const l = life[i] - dt;
      if (l <= 0) { // swap-remove: move last live particle into this slot, re-process it
        n--;
        if (i !== n) {
          const a = i * 3, b = n * 3;
          for (let c = 0; c < 3; c++) { pos[a + c] = pos[b + c]; vel[a + c] = vel[b + c]; base[a + c] = base[b + c]; }
          s0[i] = s0[n]; s1[i] = s1[n]; life[i] = life[n]; maxLife[i] = maxLife[n]; drag[i] = drag[n]; grav[i] = grav[n];
        }
        continue;
      }
      life[i] = l;
      const k = i * 3, d = Math.exp(-drag[i] * dt);
      vel[k] *= d; vel[k + 1] = vel[k + 1] * d - grav[i] * dt; vel[k + 2] *= d;
      pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
      if (vel[k + 1] < 0) { const gy = terrain.heightAt(pos[k], pos[k + 2]) + 0.05; if (pos[k + 1] < gy) { pos[k + 1] = gy; vel[k + 1] *= -0.3; } }
      const t = l / maxLife[i], f = t < 0.7 ? t / 0.7 : 1;
      col[k] = base[k] * f; col[k + 1] = base[k + 1] * f; col[k + 2] = base[k + 2] * f;
      size[i] = s1[i] + (s0[i] - s1[i]) * t;
      i++;
    }
    this.n = n; this.ow = Math.min(this.ow, Math.max(0, n - 1));
    this.geo.setDrawRange(0, n);
    if (n > 0) { // an empty update range would make three.js upload the whole buffer
      for (const a of [this.aPos, this.aCol, this.aSize]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    }
  }
}
const P = new Particles(isTouch ? 6000 : 10000);

// Palettes (HDR values > 1 feed the bloom)
const PAL = {
  arcane: [[1.2, 2.4, 6], [3, 3.5, 7], [1.5, 0.8, 5]],
  fire: [[8, 3, 0.5], [6, 1.4, 0.2], [4, 0.6, 0.1], [8, 6, 2.5]],
  ice: [[2.2, 5, 7], [5, 7, 8], [1.2, 3, 6]],
  bolt: [[2.4, 1.8, 5], [3.5, 3.5, 5], [1.5, 0.7, 4.5]],
  blood: [[5, 0.4, 0.8], [3, 0.2, 0.4], [6, 1.5, 0.8]],
  void: [[3, 0.6, 6], [1.5, 0.3, 4], [5, 2, 8]],
  toxic: [[1, 6, 1.4], [2.5, 7, 2], [0.4, 3, 0.8]],
  dust: [[3, 2.6, 1.8], [2, 1.6, 1.1], [4, 3.5, 2.6]],
  spore: [[4, 1.5, 5], [5, 3, 6], [2.5, 0.8, 4]],
  soot: [[1.2, 1, 1.1], [6, 2, 0.4], [0.6, 0.5, 0.6]],
};

// =====================================================================
//  ONE-OFF MESH EFFECTS (shockwaves, flashes, spikes...)
// =====================================================================
// Every effect mesh comes from a pool: created once, kept in the scene and
// toggled visible, so casting allocates no GPU resources and compiles no shaders.
const fxList = [];
function addFx(mesh, dur, update, onEnd) {
  if (!mesh.userData.pool) scene.add(mesh);
  const fx = { mesh, t: 0, dt: 0, dur, update, onEnd };
  update(fx, 0); // apply the start state now so nothing pops for a frame
  fxList.push(fx);
}
const ringGeo = new THREE.RingGeometry(0.85, 1, 72);
const thickRingGeo = new THREE.RingGeometry(0.7, 1, 72);
const sphereGeo = new THREE.SphereGeometry(1, 24, 16);
const circleGeo = new THREE.CircleGeometry(1, 32);
const spikeGeo = new THREE.ConeGeometry(0.35, 2.4, 5);
const rockGeo = new THREE.DodecahedronGeometry(0.9, 0);
const addMat = (c, op = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
// Shared materials for projectiles / meteors / spikes (never disposed)
const MAT = {
  boltCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 6, 10) }),
  boltHalo: addMat(new THREE.Color(0.6, 1.2, 4), 0.6),
  fireCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6, 2.5) }),
  fireShell: addMat(new THREE.Color(5, 1.4, 0.2), 0.7),
  rock: new THREE.MeshStandardMaterial({ color: 0x2a1006, emissive: 0xff4a00, emissiveIntensity: 2.5, flatShading: true }),
  aura: addMat(new THREE.Color(5, 1.2, 0.1), 0.55),
  orb: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 6, 1.4) }),
  spike: new THREE.MeshStandardMaterial({ color: 0xbff3ff, emissive: 0x39c6ff, emissiveIntensity: 1.6, roughness: 0.1, flatShading: true }),
};
function makePool(factory) {
  const pool = { free: [], all: [],
    get() {
      let m = pool.free.pop();
      if (!m) { m = factory(); m.userData.pool = pool; scene.add(m); pool.all.push(m); }
      m.visible = true; return m;
    },
    put(m) { m.visible = false; pool.free.push(m); },
  };
  return pool;
}
const flat = m => { m.rotation.x = -Math.PI / 2; return m; };
const POOL = {
  ring: makePool(() => flat(new THREE.Mesh(ringGeo, addMat(0xffffff)))),
  ringThick: makePool(() => flat(new THREE.Mesh(thickRingGeo, addMat(0xffffff)))),
  sphere: makePool(() => new THREE.Mesh(sphereGeo, addMat(0xffffff))),
  spike: makePool(() => new THREE.Mesh(spikeGeo, MAT.spike)),
};

function shockwave(pos, radius, color, dur = 0.45, yOff = 0.08, thick = 1) { // yOff: height above the ground
  const m = POOL[thick === 1 ? 'ring' : 'ringThick'].get();
  m.material.color.copy(color); m.position.set(pos.x, groundAt(pos.x, pos.z) + yOff, pos.z);
  addFx(m, dur, (fx, k) => { const e = 1 - Math.pow(1 - k, 3); m.scale.setScalar(0.2 + radius * e); m.material.opacity = 1 - k; });
}
function flashSphere(pos, radius, color, dur = 0.3) {
  const m = POOL.sphere.get();
  m.material.color.copy(color); m.position.copy(pos);
  addFx(m, dur, (fx, k) => { m.scale.setScalar(radius * (0.3 + 0.9 * Math.pow(k, 0.4))); m.material.opacity = (1 - k) * (1 - k); });
}


// =====================================================================
//  SCREEN JUICE
// =====================================================================
// Camera focus: pulls the camera back to keep a big event (the ultimate) in frame with the player.
const gLook = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
// the gameplay camera's director state (see the camera section of update)
const DOORS = []; // { x, z, fx, fz }: where each door is and which way it faces
let doorHold = null;
function doorFacingAway() {
  let best = null, bd = Infinity;
  for (const d of DOORS) {
    if (d.fz > -0.25) continue; // faces the camera's usual side already: nothing to do
    const dist = Math.hypot(player.pos.x - d.x, player.pos.z - d.z);
    const reach = d === doorHold ? 8 : 5; // let go further out than we take hold, so it can't flicker
    if (dist > reach || dist > bd) continue;
    const toward = (d.x - player.pos.x) * player.vel.x + (d.z - player.pos.z) * player.vel.z; // walking at it, or standing still
    if (d !== doorHold && toward < -0.5) continue;
    best = d; bd = dist;
  }
  doorHold = best;
  return best && { yaw: Math.atan2(best.fx, best.fz) * 0.82 }; // not quite all the way round: enough to see the door, and less of a spin
}
const cine = { yaw: 0, inYaw: 0, elev: 0.85, roll: 0, drift: 0, idleT: 0, runT: 0, idle: 0, travel: 0, fight: 0, lead: new THREE.Vector3(), pv: new THREE.Vector3(), est: null };
// a new place: a wide, slow establishing shot over it
const EST_AT = { crater: () => GEO.square, road: () => ({ x: GEO.road[7][0], z: GEO.road[7][1] }), wood: () => ({ x: GEO.road[11][0], z: GEO.road[11][1] }), ember: () => GEO.ember };
function cineEstablish(reg) { const c = EST_AT[reg]?.(); if (c) cine.est = { x: c.x, z: c.z, t: 0, dur: 4.2, pan: Math.random() < 0.5 ? 0.09 : -0.09 }; }
const camFocus = { w: 0, hold: 0, p: new THREE.Vector3(), h: 0, full: false };
const juice = { shake: 0, hitstop: 0, hitstopCd: 0, timeScale: 1, slowmo: 0, fovKick: 0 };
const flashEl = document.getElementById('flash');
const vignetteEl = document.getElementById('vignette');
let flashA = 0, vignA = 0;
function screenFlash(color, a) { flashEl.style.background = color; flashA = Math.max(flashA, a); }
function shake(a) { juice.shake = Math.min(1.6, juice.shake + a); }
// Freeze-frames sell impact, but chained hits (lightning, meteors) used to stack
// them into stutter. Now: none during slow-mo, and a cooldown between freezes.
function hitstop(s) {
  if (juice.slowmo > 0 || juice.hitstopCd > 0) return;
  juice.hitstop = Math.max(juice.hitstop, s); juice.hitstopCd = s + 0.3;
}
function vibrate(ms) { if (navigator.vibrate) try { navigator.vibrate(ms); } catch { } }

// =====================================================================
//  AUDIO (tiny synth, no assets)
// =====================================================================
let actx = null;
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } return actx; }
function noiseBuf(ctx) {
  if (noiseBuf.b) return noiseBuf.b;
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (noiseBuf.b = b);
}
function sfx(type) {
  const ctx = audio(); if (!ctx) return;
  const t = ctx.currentTime, out = ctx.createGain(); out.connect(ctx.destination);
  const tone = (f0, f1, dur, wave = 'sawtooth', vol = 0.2) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = wave;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur);
  };
  const noise = (dur, f, vol = 0.4, q = 1) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx);
    const bf = ctx.createBiquadFilter(); bf.type = 'lowpass'; bf.frequency.setValueAtTime(f, t); bf.frequency.exponentialRampToValueAtTime(60, t + dur); bf.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(bf).connect(g).connect(out); s.start(t); s.stop(t + dur);
  };
  switch (type) {
    case 'bolt': tone(1400, 300, 0.18, 'square', 0.07); tone(700, 200, 0.2, 'sawtooth', 0.06); break;
    case 'fireball': noise(0.5, 1800, 0.25); tone(220, 80, 0.4, 'sawtooth', 0.1); break;
    case 'boom': noise(1.1, 2400, 0.7); tone(120, 30, 0.8, 'sine', 0.6); break;
    case 'nova': noise(0.7, 8000, 0.25, 4); tone(2400, 900, 0.5, 'triangle', 0.1); tone(3200, 1600, 0.6, 'sine', 0.06); break;
    case 'zap': noise(0.4, 9000, 0.45, 0.5); tone(90, 40, 0.4, 'square', 0.18); break;
    case 'meteor': tone(900, 60, 1.2, 'sawtooth', 0.08); noise(1.3, 600, 0.3); break;
    case 'hit': tone(300, 90, 0.08, 'square', 0.08); break;
    case 'hurt': tone(160, 50, 0.3, 'sawtooth', 0.25); noise(0.2, 900, 0.3); break;
    case 'fizzle': noise(0.25, 1200, 0.12); tone(300, 120, 0.2, 'triangle', 0.06); break;
    case 'die': tone(500, 100, 0.25, 'square', 0.05); break;
    case 'bell': tone(330, 326, 2.4, 'sine', 0.28); tone(660, 650, 1.6, 'sine', 0.12); tone(990, 985, 0.9, 'triangle', 0.06); break;
    case 'wave': tone(220, 440, 0.6, 'triangle', 0.12); tone(330, 660, 0.7, 'sine', 0.08); break;
    case 'ultReady': tone(440, 880, 0.5, 'triangle', 0.1); tone(660, 1320, 0.6, 'sine', 0.07); break;
    case 'ultLaunch': tone(900, 120, 0.6, 'sine', 0.15); noise(0.6, 3000, 0.15, 3); break;
    case 'ultCharge': tone(38, 150, 3.0, 'sawtooth', 0.14); tone(55, 220, 3.0, 'square', 0.04); break;
    case 'ultSlam': tone(1200, 80, 0.35, 'sawtooth', 0.12); noise(0.35, 6000, 0.3); break;
    case 'ultBoom': noise(2.4, 3500, 0.9); tone(75, 18, 2.0, 'sine', 0.9); tone(150, 30, 1.2, 'square', 0.12); break;
  }
}

// =====================================================================
//  WIZARD
// =====================================================================
const player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), facing: 0, hp: 100, maxHp: 100, mp: 100, maxMp: 100,
  iframes: 0, castAnim: 0, flash: 0, dead: false, ult: 0,
};
const wizard = new THREE.Group();
const staffTip = new THREE.Object3D();
let orbMat, staffLight, robeMat;
const ROBE_EMI = new THREE.Color(0x14164a);
// Chibi wizard: toon-shaded with ink outlines, big head and eyes, floppy hat, scarf and a star wand.
const W = {}; // rig parts animated each frame
{
  const grad = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  const toon = (color, emi = 0.22) => { const c = new THREE.Color(color); return new THREE.MeshToonMaterial({ color: c, gradientMap: grad, emissive: c.clone().multiplyScalar(emi) }); };
  const basic = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
  // Ink outline: back faces pushed out along their normals.
  const inkMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x1a0f2e) } }, side: THREE.BackSide,
    vertexShader: 'uniform float uW; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * 0.035, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }',
  });
  const ink = (m) => { const o = new THREE.Mesh(m.geometry, inkMat); m.add(o); return m; };
  const mesh = (geo, mat, x = 0, y = 0, z = 0, outline = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return outline ? ink(m) : m; };

  robeMat = toon(0x4f55e0, 0); robeMat.emissive.copy(ROBE_EMI);
  const gold = toon(0xffc94d, 0.25), skin = toon(0xffd6c2, 0.2), hair = toon(0xf7b8dc, 0.2);
  const scarfM = toon(0xff6f86, 0.25), boot = toon(0x6b3f2a, 0.2), wood = toon(0x9a6436, 0.2);
  const rig = W.rig = new THREE.Group(); wizard.add(rig);

  // body: a little bell-shaped robe
  const bodyPts = [[0.001, 0], [0.5, 0.02], [0.56, 0.1], [0.52, 0.3], [0.42, 0.6], [0.3, 0.88], [0.001, 0.94]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = W.body = mesh(new THREE.LatheGeometry(bodyPts, 20), robeMat); rig.add(body);
  body.add(mesh(new THREE.TorusGeometry(0.53, 0.045, 6, 24), gold, 0, 0.07, 0, false)).children.at(-1).rotation.x = Math.PI / 2;
  const button = mesh(new THREE.SphereGeometry(0.06, 8, 6), gold, 0, 0.5, 0.47, false); body.add(button);
  // feet
  W.feet = [-1, 1].map((s) => { const f = mesh(new THREE.SphereGeometry(0.15, 10, 8), boot, 0.19 * s, 0.07, 0.08); f.scale.set(1, 0.6, 1.35); rig.add(f); return f; });
  // mitten hands
  W.hands = [-1, 1].map((s) => { const h = mesh(new THREE.SphereGeometry(0.12, 10, 8), skin, s < 0 ? -0.46 : 0.8, 0.5, 0.12); rig.add(h); return h; });
  // scarf with a fluttering tail
  const scarf = mesh(new THREE.TorusGeometry(0.29, 0.09, 8, 20), scarfM, 0, 0.9, 0); scarf.rotation.x = Math.PI / 2; rig.add(scarf);
  const tail = W.scarfTail = new THREE.Group(); tail.position.set(0.12, 0.88, -0.25); rig.add(tail);
  const tailM = mesh(new THREE.CapsuleGeometry(0.07, 0.32, 4, 8), scarfM, 0, -0.2, 0); tailM.scale.z = 0.5; tail.add(tailM);

  // head
  const head = W.head = new THREE.Group(); head.position.y = 1.36; rig.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.56, 24, 18), skin); skull.scale.set(1, 0.93, 0.96); head.add(skull);
  // hair: fluffy bangs and side locks
  for (let i = -2; i <= 2; i++) {
    const b = mesh(new THREE.SphereGeometry(0.17 - Math.abs(i) * 0.012, 10, 8), hair, i * 0.17, 0.3 - Math.abs(i) * 0.04, 0.4 - Math.abs(i) * 0.05); b.scale.set(1, 0.85, 0.8); head.add(b);
  }
  for (const s of [-1, 1]) { const l = mesh(new THREE.SphereGeometry(0.17, 10, 8), hair, 0.5 * s, -0.05, 0.08); l.scale.set(0.7, 1.45, 0.85); head.add(l); }
  const back = mesh(new THREE.SphereGeometry(0.55, 16, 12), hair, 0, 0.05, -0.12); back.scale.set(1.02, 0.95, 0.9); head.add(back);
  // big glossy eyes (open) + "^ ^" / "> <" arcs for expressions
  const eyeDark = basic(0x241640), iris = basic(new THREE.Color(0.55, 0.7, 2.2)), shine = basic(0xffffff);
  const arcGeo = new THREE.TorusGeometry(0.075, 0.02, 6, 14, Math.PI);
  W.eyes = []; W.arcs = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(0.21 * s, -0.03, 0.5); eg.rotation.y = 0.38 * s; head.add(eg);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), eyeDark); ball.scale.set(0.82, 1.22, 0.35); eg.add(ball);
    const ir = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 8), iris); ir.scale.set(0.9, 0.85, 0.3); ir.position.set(0, -0.045, 0.02); eg.add(ir);
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6), shine); h1.position.set(0.03 * s, 0.05, 0.035); eg.add(h1);
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), shine); h2.position.set(-0.028 * s, -0.035, 0.035); eg.add(h2);
    W.eyes.push(eg);
    const arc = new THREE.Mesh(arcGeo, eyeDark); arc.position.copy(eg.position); arc.position.z += 0.02; arc.rotation.y = eg.rotation.y; arc.visible = false; head.add(arc); W.arcs.push(arc);
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 6), basic(0xff7fa8, { transparent: true, opacity: 0.6, depthWrite: false }));
    blush.position.set(0.33 * s, -0.17, 0.42); blush.rotation.y = 0.65 * s; blush.scale.set(1, 0.55, 0.2); head.add(blush);
  }
  const mouth = W.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 12, Math.PI), eyeDark);
  mouth.position.set(0, -0.2, 0.52); mouth.rotation.z = Math.PI; head.add(mouth);
  const mouthO = W.mouthO = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), eyeDark); mouthO.scale.set(1, 1.2, 0.4);
  mouthO.position.set(0, -0.21, 0.51); mouthO.visible = false; head.add(mouthO);

  // oversized floppy hat: brim + three bending segments with a star charm at the tip
  const hat = W.hat = new THREE.Group(); hat.position.set(0, 0.36, -0.1); hat.rotation.x = -0.32; head.add(hat);
  const brim = mesh(new THREE.SphereGeometry(1, 28, 10), robeMat); brim.scale.set(0.76, 0.07, 0.76); hat.add(brim);
  const band = mesh(new THREE.CylinderGeometry(0.47, 0.5, 0.14, 20, 1, true), gold, 0, 0.1, 0, false); hat.add(band);
  // One continuous cone whose vertices are bent along a curved spine each frame, so it flops without splitting.
  const HAT_H = 1.42, coneGeo = new THREE.CylinderGeometry(0.02, 0.48, HAT_H, 18, 14, true);
  coneGeo.translate(0, HAT_H / 2 + 0.05, 0);
  coneGeo.attributes.position.setUsage(THREE.DynamicDrawUsage); coneGeo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  W.hatCone = { geo: coneGeo, rest: coneGeo.attributes.position.array.slice(), restN: coneGeo.attributes.normal.array.slice(), H: HAT_H, y0: 0.05 };
  hat.add(mesh(coneGeo, robeMat));
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1; starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 2 }); starGeo.center();
  const charm = W.charm = new THREE.Mesh(starGeo, basic(new THREE.Color(3, 2.4, 0.8))); charm.scale.setScalar(0.1); hat.add(charm);

  // star wand-staff (staff tip = spell origin)
  const staff = new THREE.Group();
  staff.add(mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.95, 8), wood, 0, 0.98, 0));
  const moonRing = mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 20, Math.PI * 1.5), gold, 0, 2.1, 0, false); moonRing.rotation.z = Math.PI * 0.75; staff.add(moonRing);
  orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 3.5, 8) });
  const star = W.staffStar = new THREE.Mesh(starGeo, orbMat); star.scale.setScalar(0.16); star.position.y = 2.1; staff.add(star);
  staffTip.position.y = 2.1;
  staff.add(staffTip);
  staff.position.set(0.84, 0, 0.16); // clear of the hair and hat brim
  rig.add(staff);
  wizard.userData.staff = staff;
  // The staff light lives in the scene, not under the wizard: hiding the wizard (hit flicker, death)
  // would otherwise drop it from the light count and force every lit shader to recompile.
  staffLight = new THREE.PointLight(0x6fb3ff, 8, 9, 2); scene.add(staffLight);
  wizard.scale.setScalar(1.3);
  scene.add(wizard);
  // Glowing ground sigil under the wizard
  const sig = new THREE.Mesh(ringGeo, addMat(new THREE.Color(0.6, 0.9, 3), 0.6));
  sig.rotation.x = -Math.PI / 2; sig.position.y = 0.04; sig.scale.setScalar(1.0);
  wizard.add(sig); wizard.userData.sigil = sig;
  W.blinkT = 2; W.happy = 0; W.hatV = new THREE.Vector2(); W.hatX = new THREE.Vector2(); W.step = 0;
}
// Bend the hat cone: the tilt grows toward the tip (bx: back/forward, bz: sideways, radians at the tip).
function bendHat(bx, bz) {
  const c = W.hatCone, pos = c.geo.attributes.position, nor = c.geo.attributes.normal, P = pos.array, N = nor.array;
  const rings = 15, cols = 19, step = c.H / (rings - 1);
  let px = 0, py = c.y0, pz = 0; // CylinderGeometry rows run tip to base, so walk the spine from the last row up
  for (let r = rings - 1; r >= 0; r--) {
    const t = (rings - 1 - r) / (rings - 1), k = Math.pow(t, 1.6);
    const ax = bx * k, az = bz * k, cx = Math.cos(ax), sxn = Math.sin(ax), cz = Math.cos(az), szn = Math.sin(az);
    if (r < rings - 1) { const kp = Math.pow(t - 1 / (rings - 1), 1.6), ax2 = bx * (k + kp) / 2, az2 = bz * (k + kp) / 2;
      px += -Math.sin(az2) * step; py += Math.cos(ax2) * Math.cos(az2) * step; pz += Math.sin(ax2) * step; }
    for (let col = 0; col < cols; col++) {
      const i = (r * cols + col) * 3, ox = c.rest[i], oz = c.rest[i + 2];
      // rotate the ring offset about x then z
      const y1 = -oz * sxn, z1 = oz * cx;
      P[i] = px + ox * cz - y1 * szn; P[i + 1] = py + ox * szn + y1 * cz; P[i + 2] = pz + z1;
      const nx = c.restN[i], ny = c.restN[i + 1], nz = c.restN[i + 2];
      const ny1 = ny * cx - nz * sxn, nz1 = ny * sxn + nz * cx;
      N[i] = nx * cz - ny1 * szn; N[i + 1] = nx * szn + ny1 * cz; N[i + 2] = nz1;
    }
    if (r === 0) W.charm.position.set(px, py + 0.04, pz);
  }
  pos.needsUpdate = true; nor.needsUpdate = true;
}
function tipWorld() { return staffTip.getWorldPosition(new THREE.Vector3()); }

// =====================================================================
//  ENEMIES
// =====================================================================
const enemies = [];
const portals = [];
const geo = {
  grunt: new THREE.IcosahedronGeometry(0.6, 0),
  brute: new THREE.DodecahedronGeometry(1.15, 0),
  caster: new THREE.OctahedronGeometry(0.55, 0),
  horn: new THREE.ConeGeometry(0.12, 0.45, 5),
  eye: new THREE.SphereGeometry(0.09, 6, 4),
  shell: new THREE.IcosahedronGeometry(1, 0),
};
const TYPES = {
  grunt:  { hp: 34,  speed: 3.6, radius: 0.65, dmg: 10, score: 10, color: 0xb02a3c, eye: [6, 1, 0.2], y: 0.65, pal: PAL.blood },
  brute:  { hp: 150, speed: 2.0, radius: 1.2,  dmg: 22, score: 40, color: 0x6a3aa8, eye: [4, 0.5, 7], y: 1.2, pal: PAL.void },
  caster: { hp: 45,  speed: 2.8, radius: 0.6,  dmg: 8,  score: 25, color: 0x1f8a5a, eye: [0.6, 7, 1.2], y: 1.6, pal: PAL.toxic },
};
const iceMat = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x2aa8ff, emissiveIntensity: 0.8, transparent: true, opacity: 0.55, roughness: 0.1, flatShading: true });

// Elites: rarer, tougher, one modifier, one corruption tier further along than everything else.
const ELITE_MODS = { swift: 'Swift', armored: 'Armored', brood: 'Brood' };
const EK = makeKit(TOON_GRAD);
const orbMats = {};
function makeEnemy(type, x, z, opts = {}) {
  // which creature fills this role depends on where it turns up
  const species = opts.species || ROSTER[regionAt(x, z)][type], sp = SPECIES[species];
  const T = { ...TYPES[type], eye: sp.eye, pal: PAL[sp.pal], fireproof: !!sp.fireproof };
  const r = T.radius;
  // the world's corruption tier shapes them (elites are a step further gone)
  const elite = !!opts.elite, tier = Math.min(3, (flags.corruption || 0) + (elite ? 1 : 0));
  const C = makeCreature(EK, species, T, tier);
  const g = C.group, body = C.body, mat = C.mat;
  if (C.core) g.userData.core = C.core;
  const shell = new THREE.Mesh(geo.shell, iceMat); shell.scale.setScalar(r * 1.45); shell.visible = false; g.add(shell);
  if (elite) { const halo = new THREE.Mesh(ringGeo, addMat(new THREE.Color(2.4, 1.6, 0.3), 0.7)); halo.rotation.x = -Math.PI / 2; halo.position.y = -T.y + 0.08; halo.scale.setScalar(r * 2.2); g.add(halo); g.userData.halo = halo; }
  g.position.set(x, groundAt(x, z) + T.y, z);
  scene.add(g);
  const wave = state.threat;
  const e = {
    type, T, mesh: g, body, mat, shell, pos: g.position, vel: new THREE.Vector3(),
    hp: T.hp * (1 + 0.1 * (wave - 1)), maxHp: T.hp * (1 + 0.1 * (wave - 1)), radius: r,
    speed: T.speed * (1 + 0.025 * (wave - 1)), flash: 0, frozen: 0, slow: 0, dead: false, spawnT: 0,
    shootT: 2 + Math.random() * 2, phase: Math.random() * 10, hitCd: 0, burnT: 0, aggro: false, home: { x, z }, wander: null, wanderT: 0, baseEmi: mat.emissive.clone(),
    anim: C.anim, size: 1, elite, species, sp,
  };
  if (elite) {
    const names = sp.elites, mods = Object.keys(ELITE_MODS);
    e.mod = mods[(Math.random() * mods.length) | 0];
    e.name = names[(Math.random() * names.length) | 0];
    e.size = 1.4; e.radius *= 1.4; e.hp = e.maxHp = e.maxHp * 3.5;
    if (e.mod === 'swift') e.speed *= 1.45;
    e.baseEmi.setRGB(0.45, 0.3, 0.04);
  }
  enemies.push(e);
  return e;
}

function spawnPortal(type, x, z, elite = false) {
  const m = POOL.ring.get();
  m.material.color.setRGB(3, 0.4, 5); m.material.opacity = 0.9; m.scale.setScalar(0.01); m.position.set(x, groundAt(x, z) + 0.06, z);
  const s = TYPES[type].radius * 1.8;
  portals.push({ type, x, z, t: 0, dur: elite ? 1.6 : 0.9, mesh: m, s: elite ? s * 1.6 : s, elite });
}
function despawn(e) { if (e.dead) return; e.dead = true; scene.remove(e.mesh); }

// Ultimate charge fills from damage dealt (~700 damage for a full bar).
const ULT_PER_DMG = 100 / 700;
function chargeUlt(amt) {
  if (!knows('ult')) return;
  const was = player.ult;
  player.ult = Math.min(100, player.ult + amt * ULT_PER_DMG);
  if (was < 100 && player.ult >= 100) { showCastName('ULTIMATE READY', '#ffd0a0', '#ff5a1a'); sfx('ultReady'); }
}

// which spell school a hit belongs to (by its particle palette); the ultimate and lava have none
const SCHOOL_OF = new Map([[PAL.arcane, 'arcane'], [PAL.fire, 'fire'], [PAL.ice, 'frost'], [PAL.bolt, 'storm']]);

// ---- Combos: draw one rune and carry on into another without lifting, and the first one's
// element rides on everything the second spell hits. Any two different spells combine.
const ELEM = { bolt: 'arcane', fireball: 'fire', nova: 'frost', chain: 'storm', meteor: 'star', earth: 'stone' };
const ELEM_ADJ = { arcane: 'ARCANE', fire: 'SEARING', frost: 'FROZEN', storm: 'STORM', star: 'STARFALL', stone: 'STONE' };
const ELEM_PAL = { arcane: PAL.arcane, fire: PAL.fire, frost: PAL.ice, storm: PAL.bolt, star: PAL.void, stone: PAL.dust };
let infuse = null, riding = false;
const clockNow = () => performance.now() / 1000;
function comboRider(e, amt) {
  if (!infuse || clockNow() > infuse.until || riding || e.dead || e.riderCd > clockNow()) return;
  e.riderCd = clockNow() + 0.35; riding = true;
  const p = e.pos, el = infuse.el, pal = ELEM_PAL[el];
  P.burst(tmpV.set(p.x, p.y + 0.8, p.z), 30, 7, pal, 0.45, 0.5, { up: 1.2 });
  if (el === 'fire') { e.burn = 3; e.burnT = 0.5; }
  else if (el === 'frost') e.frozen = Math.max(e.frozen || 0, 1.6);
  else if (el === 'stone') { e.slow = Math.max(e.slow || 0, 2.5); throwDebris(p, 4, 5, 0.3, false); e.vel.multiplyScalar(0.2); }
  else if (el === 'storm') {
    const hit = new Set([e]);
    for (let k = 0; k < 2; k++) {
      const o = nearestEnemy(p, 7, hit); if (!o) break; hit.add(o);
      for (let i = 0; i <= 10; i++) { const t = i / 10; P.spawn(p.x + (o.pos.x - p.x) * t + (Math.random() - .5) * .4, 1 + Math.random() * .4, p.z + (o.pos.z - p.z) * t + (Math.random() - .5) * .4, 0, 0, 0, 3.5, 3.5, 5, 0.4, 0.25); }
      damage(o, amt * 0.45, { pal: PAL.bolt, numColor: '#e9d8ff', noUlt: true });
    }
  } else if (el === 'arcane') {
    for (const o of enemies) if (o !== e && !o.dead && o.pos.distanceTo(p) < 3) damage(o, amt * 0.35, { knock: 8, from: p, pal: PAL.arcane, numColor: '#9fdcff', noUlt: true });
    shockwave(p, 3, new THREE.Color(1.2, 2.2, 5), 0.3);
  } else if (el === 'star') {
    for (const o of enemies) if (!o.dead && o.pos.distanceTo(p) < 2.6) damage(o, amt * 0.4, { knock: 10, from: p, pal: PAL.void, numColor: '#d9a8ff', noUlt: true });
    flashSphere(tmpV.set(p.x, p.y + 0.6, p.z), 1.4, new THREE.Color(2.4, 0.8, 4), 0.2);
  }
  riding = false;
}
function damage(e, amt, opts = {}) {
  if (e.dead) return;
  if (e.mod === 'armored') amt *= 0.6;
  if (e.boss) amt = e.boss.scale(amt);
  const school = opts.noUlt ? null : SCHOOL_OF.get(opts.pal);
  amt *= quests.skillMult(school); quests.addSkillXp(school, amt);
  if (e.frozen > 0) amt *= 1.25; // shatter bonus
  const infused = infuse && !riding && clockNow() < infuse.until;
  if (infused) amt *= 1.3;
  e.hp -= amt; e.flash = 0.09;
  if (infused) comboRider(e, amt);
  if (!opts.noUlt && !player.dead) chargeUlt(amt);
  const c = opts.numColor || '#fff';
  popNumber(e.pos, Math.round(amt), c, amt >= 60);
  if (opts.knock) {
    const d = new THREE.Vector3().subVectors(e.pos, opts.from || player.pos).setY(0);
    if (d.lengthSq() < 1e-4) d.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    d.normalize().multiplyScalar(opts.knock / (e.type === 'brute' ? 3 : 1));
    e.vel.add(d);
  }
  if (e.hp <= 0) killEnemy(e, opts.pal);
}

function killEnemy(e, pal) {
  e.dead = true;
  if (e.boss) { state.score += e.T.score; sfx('die'); e.boss.die(e); return; }
  if (e.elite) {
    quests.notify('ELITE SLAIN', e.name, '#ffd36b');
    player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.4);
    if (e.mod === 'brood') for (let k = 0; k < 3; k++) { const a = k * 2.1; const c = makeEnemy('grunt', e.pos.x + Math.cos(a) * 1.5, e.pos.z + Math.sin(a) * 1.5); c.aggro = true; c.spawnT = 0.3; }
  }
  const p = e.pos.clone();
  P.burst(p, e.type === 'brute' ? 140 : 70, e.type === 'brute' ? 16 : 12, e.T.pal, 0.5, 0.9, { up: 1.2, grav: 12, drag: 1.5 });
  if (pal) P.burst(p, 40, 10, pal, 0.45, 0.6, { up: 1 });
  if (e.frozen > 0) { P.burst(p, 70, 13, PAL.ice, 0.4, 1.0, { up: 1.5, grav: 16, drag: 1 }); }
  shockwave(p, e.radius * 3.2, new THREE.Color(...e.T.eye).multiplyScalar(0.6), 0.35);
  flashSphere(p, e.radius * 1.6, new THREE.Color(...e.T.eye).multiplyScalar(0.5), 0.2);
  scene.remove(e.mesh);
  e.mat.dispose();
  state.score += e.T.score * (1 + Math.floor(state.combo / 5));
  state.combo++; state.comboT = 2.2;
  flags.coins = (flags.coins || 0) + (e.elite ? 10 : e.type === 'brute' ? 3 : 1); // what the wild things leave behind
  state.kills++;
  sfx('die');
}

// =====================================================================
//  PROJECTILES
// =====================================================================
const projectiles = [];
function addProjectile(o) { scene.add(o.mesh); projectiles.push(o); return o; }

// Charging: slow spells (the Singularity's orb, a fireball still finding its feet) can be fed by fast ones.
// Aim a bolt, a fireball or a chain at one and it flies into it instead, and the slow spell hits harder.
// Each chargeable: { pos, r, takes: (kind) => bool, live: () => bool, feed: (kind, at) => void }
const chargeables = [];
const FEED_COLOR = { bolt: '#9fdcff', fireball: '#ffb347', chain: '#e6d6ff' };
function chargeTarget(kind, dir, from = player.pos, maxD = 32, cone = 0.5) {
  let best = null, bd = maxD;
  for (let i = chargeables.length - 1; i >= 0; i--) {
    const c = chargeables[i];
    if (!c.live()) { chargeables.splice(i, 1); continue; }
    if (!c.takes(kind)) continue;
    const dx = c.pos.x - from.x, dz = c.pos.z - from.z, d = Math.hypot(dx, dz);
    if (d > bd) continue;
    if (dir && d > 1.2) { const dl = Math.hypot(dir.x, dir.z) || 1; if (Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dz * dir.z) / (d * dl)))) > cone) continue; } // roughly where the stroke pointed
    best = c; bd = d;
  }
  return best;
}
// a projectile that chases a chargeable and pours itself in
function feedShot(mesh, ch, kind, speed, trail) {
  addProjectile({ mesh, pos: mesh.position, vel: new THREE.Vector3(), life: 4, radius: 0.4, age: 0, trail,
    steer(dt) {
      this.age += dt;
      if (!ch.live()) { this.life = 0; return; }
      const want = tmpV.subVectors(ch.pos, this.pos), d = want.length();
      if (d < ch.r + 0.5) { this.fed = true; this.life = 0; ch.feed(kind, this.pos.clone()); return; }
      this.vel.copy(want).multiplyScalar(Math.min(speed, 10 + this.age * speed * 3) / d); mesh.lookAt(ch.pos);
    },
    onEnemy() { return false; }, // it's going past them, up into the orb
    onExpire() { if (!this.fed) P.burst(this.pos, 20, 6, PAL.arcane, 0.3, 0.3); },
  });
}
// the flourish when something is fed: a flash in its colour and a number for what it added
function fedFx(at, kind, add) {
  const pal = kind === 'fireball' ? PAL.fire : kind === 'chain' ? PAL.bolt : PAL.arcane;
  P.burst(at, 50, 9, pal, 0.5, 0.45);
  flashLight(at, kind === 'fireball' ? 0xff7a1a : 0x9a8bff, 50, 0.2, 18);
  shockwave(at, 2.6, new THREE.Color(2, 1.4, 4), 0.25, 0);
  popNumber(at, '+' + Math.round(add), FEED_COLOR[kind], true);
  sfx('hit'); vibrate(12);
  if (!flags.chargeSeen) { flags.chargeSeen = true; quests.notify('CHARGED', 'fast spells feed slow ones', FEED_COLOR[kind]); }
}

// =====================================================================
//  SPELLS
// =====================================================================
const tmpV = new THREE.Vector3();
function nearestEnemy(from, maxD = Infinity, exclude) {
  let best = null, bd = maxD;
  for (const e of enemies) {
    if (e.dead || (exclude && exclude.has(e))) continue;
    const d = e.pos.distanceTo(from);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
function faceTowards(dir) { player.facing = Math.atan2(dir.x, dir.z); player.castAnim = 0.35; }

// Arcane Bolt flies to the ground point under the end of the stroke and detonates there,
// piercing up to BOLT.pierce enemies on the way.
const BOLT = { dmg: 34, pierce: 3, popDmg: 16, popR: 2, speed: 40, minRange: 3, maxRange: 20 };
function castBolt(target, fallbackDir) {
  const to = target ? new THREE.Vector3(target.x - player.pos.x, 0, target.z - player.pos.z) : null;
  let dist = to ? to.length() : 0;
  const dir = dist >= BOLT.minRange ? to.normalize() : (fallbackDir || new THREE.Vector3(0, 0, -1)).clone().setY(0).normalize();
  if (dist < BOLT.minRange) dist = 12; // stroke ended on/under the wizard: fire along the swipe instead
  dist = Math.min(dist, BOLT.maxRange);
  faceTowards(dir);
  const start = player.pos.clone().add(new THREE.Vector3(0, 1.6, 0)).addScaledVector(dir, 0.9);
  const ch = chargeTarget('bolt', dir);
  if (ch) { // drawn toward something that's charging: straight into it
    const mesh = new THREE.Group(), core = new THREE.Mesh(sphereGeo, MAT.boltCore), halo = new THREE.Mesh(sphereGeo, MAT.boltHalo);
    core.scale.set(0.16, 0.16, 0.6); halo.scale.set(0.35, 0.35, 1.1); mesh.add(core, halo); mesh.position.copy(start);
    P.burst(start, 25, 8, PAL.arcane, 0.35, 0.3); flashLight(start, 0x6fb3ff, 12, 0.15);
    feedShot(mesh, ch, 'bolt', BOLT.speed, function () { for (let i = 0; i < 3; i++) P.spawn(this.pos.x, this.pos.y, this.pos.z, (Math.random() - .5) * 2, (Math.random() - .5) * 2, (Math.random() - .5) * 2, ...PAL.arcane[i % 3], 0.35, 0.25); });
    sfx('bolt'); return;
  }
  const land = player.pos.clone().addScaledVector(dir, dist); land.y = groundAt(land.x, land.z) + 0.3;
  const travel = Math.max(0.08, start.distanceTo(land) / BOLT.speed);
  const mesh = new THREE.Group();
  const core = new THREE.Mesh(sphereGeo, MAT.boltCore);
  core.scale.set(0.16, 0.16, 0.6);
  const halo = new THREE.Mesh(sphereGeo, MAT.boltHalo); halo.scale.set(0.35, 0.35, 1.1);
  mesh.add(core, halo); mesh.position.copy(start); mesh.lookAt(land);
  P.burst(start, 25, 8, PAL.arcane, 0.35, 0.3);
  flashLight(start, 0x6fb3ff, 12, 0.15);
  // Landing marker: a ring that closes in on the target as the bolt arrives
  const mark = POOL.ring.get();
  mark.material.color.setRGB(1, 2, 5); mark.position.set(land.x, land.y - 0.24, land.z);
  addFx(mark, travel, (fx, k) => { mark.scale.setScalar(BOLT.popR * (1.6 - 0.9 * k)); mark.material.opacity = 0.35 + 0.5 * k; });
  const pop = (p) => {
    for (const e of enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < BOLT.popR + e.radius) damage(e, BOLT.popDmg, { knock: 6, from: p, numColor: '#9fdcff', pal: PAL.arcane });
    }
    terrain.deform(p.x, p.z, 1.1, 0.18, { heat: 0.3, scorch: 0.5 });
    P.burst(p, 45, 11, PAL.arcane, 0.45, 0.4, { up: 1.2 });
    shockwave(p, BOLT.popR * 1.6, new THREE.Color(1.2, 2.2, 5), 0.3);
    flashSphere(tmpV.set(p.x, 0.6, p.z), 1.2, new THREE.Color(0.6, 1.2, 3), 0.18);
    flashLight(p, 0x6fb3ff, 25, 0.2, 10);
    shake(0.12); sfx('hit');
  };
  addProjectile({
    mesh, pos: mesh.position, vel: land.clone().sub(start).divideScalar(travel), life: travel, radius: 0.6, hit: new Set(),
    trail(dt) { for (let i = 0; i < 3; i++) P.spawn(this.pos.x + (Math.random() - .5) * .2, this.pos.y + (Math.random() - .5) * .2, this.pos.z + (Math.random() - .5) * .2, (Math.random() - .5) * 2, (Math.random() - .5) * 2, (Math.random() - .5) * 2, ...PAL.arcane[i % 3], 0.35, 0.25); },
    onEnemy(e) {
      if (this.hit.has(e)) return false;
      this.hit.add(e);
      damage(e, BOLT.dmg, { knock: 7, from: this.pos, numColor: '#9fdcff', pal: PAL.arcane });
      P.burst(this.pos, 30, 10, PAL.arcane, 0.4, 0.35);
      shockwave(e.pos, 1.8, new THREE.Color(1, 2, 5), 0.25, e.T.y);
      sfx('hit'); hitstop(0.025);
      if (this.hit.size >= BOLT.pierce) { pop(this.pos); return true; }
      return false;
    },
    onExpire() { pop(land); },
  });
  sfx('bolt');
}

// Trees fall to burnt stumps, rocks and bushes shatter.
function breakProps(p, r) {
  for (const b of props.blast(p.x, p.z, r)) {
    const at = tmpV.set(b.x, b.y + 1.2, b.z);
    const leafy = b.kind === 'tree' || b.kind === 'pine' || b.kind === 'bush' || b.kind === 'flowers';
    if (leafy) P.burst(at, 26, 6, [[0.5, 1.3, 0.35], [0.8, 1.5, 0.4], [2.5, 1, 0.2]], 0.35, 1.2, { up: 2, grav: 3, drag: 1.5 });
    if (b.kind === 'crystal') P.burst(at, 30, 8, PAL.fire, 0.4, 0.8);
    throwDebris(at, b.kind === 'flowers' ? 0 : 3, 6, 0.35, b.kind !== 'rock');
  }
}
function explode(pos, radius, dmg, pal, big = 1, numColor = '#ffb347', crater = null) {
  const p = pos.clone(); p.y = Math.max(groundAt(p.x, p.z) + 0.6, p.y);
  for (const e of enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
    if (d < radius + e.radius) damage(e, dmg * (1 - 0.45 * d / (radius + e.radius)), { knock: 18 * big, from: p, numColor, pal });
  }
  flashSphere(p, radius * 0.9, new THREE.Color(1.6, 0.5, 0.08), 0.3);
  flashSphere(p, radius * 0.45, new THREE.Color(4, 3, 1.5), 0.15);
  shockwave(p, radius * 1.9, new THREE.Color(4, 1.2, 0.2), 0.5);
  shockwave(p, radius * 1.3, new THREE.Color(3, 2, 0.8), 0.3, 0.1);
  P.burst(p, Math.round(160 * big), 22 * big, pal, 0.7, 0.9, { up: 1.3, grav: 6, drag: 2.5, spread: 0.6 });
  P.burst(p, Math.round(30 * big), 7, [[5, 3.5, 1.5]], 0.8, 0.3, { up: 1, drag: 4 });
  // Rising embers
  P.burst(p, Math.round(40 * big), 4, pal, 0.25, 2.0, { up: 2, lift: 4, drag: 0.8, spread: radius });
  if (crater) {
    terrain.deform(p.x, p.z, crater.r, crater.depth, { rim: crater.rim, heat: crater.heat, scorch: 1 });
    throwDebris(p, crater.debris ?? 6, 9, 0.6, true);
  }
  breakProps(p, radius * 0.85);
  flashLight(p, 0xff6a1a, 75 * big, 0.5, 22);
  shake(0.55 * big); hitstop(0.07 * big); juice.fovKick = Math.max(juice.fovKick, 4 * big);
  screenFlash('rgba(255,140,40,1)', 0.12 * big);
  sfx('boom'); vibrate(40);
}

const FIREBALL_CRATER = { r: 2.6, depth: 0.7, rim: 0.25, heat: 0.85, debris: 7 };
function castFireball() {
  const target = nearestEnemy(player.pos, 40);
  const ch = chargeTarget('fireball', null, player.pos, 40); // an orb up there gathering: feed it
  const dir = ch ? tmpV.subVectors(ch.pos, player.pos).setY(0).normalize().clone()
    : target ? tmpV.subVectors(target.pos, player.pos).setY(0).normalize().clone()
    : new THREE.Vector3(Math.sin(player.facing), 0, Math.cos(player.facing));
  faceTowards(dir);
  const start = tipWorld();
  const mesh = new THREE.Group();
  const core = new THREE.Mesh(sphereGeo, MAT.fireCore); core.scale.setScalar(0.38);
  const shellM = new THREE.Mesh(sphereGeo, MAT.fireShell); shellM.scale.setScalar(0.7);
  mesh.add(core, shellM); mesh.position.copy(start);
  P.burst(start, 50, 10, PAL.fire, 0.5, 0.4);
  flashLight(start, 0xff7a1a, 24, 0.25);
  if (ch) {
    feedShot(mesh, ch, 'fireball', 26, function () { shellM.scale.setScalar(0.65 + Math.sin(this.age * 40) * 0.08); for (let i = 0; i < 5; i++) { const c = PAL.fire[(Math.random() * 4) | 0]; P.spawn(this.pos.x + (Math.random() - .5) * .5, this.pos.y + (Math.random() - .5) * .5, this.pos.z + (Math.random() - .5) * .5, (Math.random() - .5) * 3, 1.5, (Math.random() - .5) * 3, c[0], c[1], c[2], 0.55, 0.4, { drag: 3, sizeEnd: 0.1 }); } });
    sfx('fireball'); return;
  }
  // a fireball starts slow: catch it with a bolt (or three) and it goes off bigger
  let charge = 0, gone = false;
  const boom = (at) => { gone = true; const k = 1 + charge * 0.5; explode(at, 4 * (1 + charge * 0.3), 60 * k, PAL.fire, 1 + charge * 0.35, undefined, charge ? { ...FIREBALL_CRATER, r: FIREBALL_CRATER.r * (1 + charge * 0.3), depth: FIREBALL_CRATER.depth * k } : FIREBALL_CRATER); };
  chargeables.push({ pos: mesh.position, r: 0.9, takes: (k) => k === 'bolt' && charge < 3, live: () => !gone,
    feed(kind, at) { charge++; core.scale.setScalar(0.38 * (1 + charge * 0.3)); shellM.material = MAT.fireShell; mesh.scale.setScalar(1 + charge * 0.3); fedFx(at, kind, 30); } });
  addProjectile({
    mesh, pos: mesh.position, vel: dir.clone().multiplyScalar(6).setY(3), life: 3, radius: 0.8, target, age: 0,
    trail(dt) {
      this.age += dt;
      shellM.scale.setScalar(0.65 + Math.sin(this.age * 40) * 0.08);
      for (let i = 0; i < 7; i++) {
        const c = PAL.fire[(Math.random() * 4) | 0];
        P.spawn(this.pos.x + (Math.random() - .5) * .5, this.pos.y + (Math.random() - .5) * .5, this.pos.z + (Math.random() - .5) * .5,
          -this.vel.x * 0.15 + (Math.random() - .5) * 3, 1.5 + Math.random() * 2, -this.vel.z * 0.15 + (Math.random() - .5) * 3, c[0], c[1], c[2], 0.55 + Math.random() * 0.4, 0.45, { drag: 3, sizeEnd: 0.1 });
      }
      if (Math.random() < 0.5) flashLight(this.pos, 0xff7a1a, 10, 0.06, 10);
    },
    steer(dt) {
      // accelerate and home towards target
      const goal = this.target && !this.target.dead ? tmpV.copy(this.target.pos) : tmpV.copy(this.pos).add(this.vel);
      const want = goal.sub(this.pos); want.y = (this.target && !this.target.dead) ? want.y : groundAt(this.pos.x, this.pos.z) + 0.6 - this.pos.y;
      want.normalize().multiplyScalar(Math.min(32, 8 + this.age * 45));
      this.vel.lerp(want, Math.min(1, dt * 6));
    },
    onEnemy() { boom(this.pos); return true; },
    onGround() { boom(this.pos); },
    onExpire() { boom(this.pos); },
  });
  sfx('fireball');
}

function castNova() {
  const c = player.pos.clone(); const R = 8.5;
  player.castAnim = 0.35;
  shockwave(c, R, new THREE.Color(2, 5, 8), 0.5, 0.1, 2);
  shockwave(c, R * 0.75, new THREE.Color(4, 7, 9), 0.4, 0.4);
  shockwave(c, R * 1.15, new THREE.Color(0.8, 2, 5), 0.7, 0.06);
  terrain.chill(c.x, c.z, R * 1.1, 1);
  village.onFrost(c); // the millpond freezes over
  ember.onFrost(c); // and the lava round the workshop crusts over
  flashSphere(c.clone().add(new THREE.Vector3(0, 1, 0)), 2.6, new THREE.Color(0.6, 1.4, 2.4), 0.25);
  // Cold mist ring
  for (let i = 0; i < 220; i++) {
    const a = Math.random() * Math.PI * 2, s = 14 + Math.random() * 10;
    const col = PAL.ice[(Math.random() * 3) | 0];
    P.spawn(c.x, 0.3 + Math.random() * 1.5, c.z, Math.cos(a) * s, Math.random() * 2, Math.sin(a) * s, col[0], col[1], col[2], 0.35 + Math.random() * 0.5, 0.7, { drag: 3.2 });
  }
  // Ice spikes erupt outward in rings (pooled meshes, one shared material)
  for (let ring = 0; ring < 3; ring++) {
    const n = 10 + ring * 6, rr = 3 + ring * 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.3 + Math.random() * 0.2;
      const s = POOL.spike.get();
      const x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr;
      const gy = groundAt(x, z);
      s.position.set(x, gy, z);
      s.rotation.set((Math.random() - .5) * 0.6, 0, (Math.random() - .5) * 0.6);
      const h = 0.6 + Math.random() * 0.8 - ring * 0.12, delay = ring * 0.07;
      addFx(s, 0.95 + delay, fx => {
        const tt = fx.t - delay;
        if (tt < 0) { s.visible = false; return; }
        s.visible = true;
        const up = Math.min(1, tt / 0.08);
        s.scale.set(1, Math.max(0.01, h * (1 - Math.pow(1 - up, 3))), 1);
        s.position.y = gy + s.scale.y;
      }, () => {
        tmpV.set(x, gy + 1, z);
        P.burst(tmpV, 4, 7, PAL.ice, 0.3, 0.6, { up: 1.5, grav: 14, drag: 1 });
      });
    }
  }
  for (const e of enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.pos.x - c.x, e.pos.z - c.z);
    if (d < R + e.radius) {
      damage(e, 18, { knock: 10, from: c, numColor: '#c9f6ff', pal: PAL.ice });
      if (!e.dead) { e.frozen = 2.2; }
    }
  }
  flashLight(c, 0x5fd6ff, 78, 0.6, 24);
  shake(0.45); hitstop(0.06); juice.fovKick = 3;
  screenFlash('rgba(140,220,255,1)', 0.15);
  sfx('nova'); vibrate(30);
}

// Lightning: jagged additive lines that re-randomise every few frames.
// Each bolt is a pooled group of 3 lines with fixed-size vertex buffers.
const BOLT_MAX = 72;
const boltMatCore = new THREE.LineBasicMaterial({ color: new THREE.Color(9, 9, 12), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const boltMatGlow = new THREE.LineBasicMaterial({ color: new THREE.Color(3, 1.5, 9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
POOL.bolt = makePool(() => {
  const g = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(new Float32Array(BOLT_MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    const l = new THREE.Line(geo, (k === 0 ? boltMatCore : boltMatGlow).clone());
    l.frustumCulled = false;
    g.add(l);
  }
  return g;
});
// Writes a jagged path a->b into arr starting at vertex `at`; returns the next free vertex.
function jaggedInto(arr, at, ax, ay, az, bx, by, bz, jag, segs) {
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, amp = (i === 0 || i === segs) ? 0 : jag * Math.sin(t * Math.PI), k = (at + i) * 3;
    arr[k] = ax + (bx - ax) * t + (Math.random() - .5) * amp;
    arr[k + 1] = ay + (by - ay) * t + (Math.random() - .5) * amp;
    arr[k + 2] = az + (bz - az) * t + (Math.random() - .5) * amp;
  }
  return at + segs + 1;
}
function lightningBolt(a, b, dur = 0.4, jag = 1.6) {
  const group = POOL.bolt.get();
  const lines = group.children;
  const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
  const segs = Math.min(BOLT_MAX - 12, Math.max(6, Math.round(Math.hypot(bx - ax, by - ay, bz - az) * 1.4)));
  const regen = () => {
    for (let k = 0; k < 3; k++) {
      const attr = lines[k].geometry.attributes.position, arr = attr.array;
      let n = jaggedInto(arr, 0, ax, ay, az, bx, by, bz, jag * (k === 0 ? 0.8 : 1.3), segs);
      if (k === 1 && Math.random() < 0.8) { // fork off the midpoint and come back
        const m = ((segs / 2) | 0) * 3, mx = arr[m], my = arr[m + 1], mz = arr[m + 2];
        n = jaggedInto(arr, n, mx, my, mz, mx + (Math.random() - .5) * 4, my + (Math.random() - .5) * 2, mz + (Math.random() - .5) * 4, 1, 5);
        n = jaggedInto(arr, n, arr[(n - 1) * 3], arr[(n - 1) * 3 + 1], arr[(n - 1) * 3 + 2], mx, my, mz, 0, 1);
      }
      lines[k].geometry.setDrawRange(0, n);
      attr.clearUpdateRanges(); attr.addUpdateRange(0, n * 3); attr.needsUpdate = true;
      if (k === 0) for (let i = 0; i < n; i += 4) {
        const c = PAL.bolt[(Math.random() * 3) | 0];
        P.spawn(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2], (Math.random() - .5) * 3, (Math.random() - .5) * 3, (Math.random() - .5) * 3, c[0], c[1], c[2], 0.45, 0.2);
      }
    }
  };
  regen();
  let acc = 0;
  addFx(group, dur, (fx, k) => {
    acc += fx.dt;
    if (acc > 0.045) { acc = 0; regen(); }
    const flick = Math.random() < 0.25 ? 0.2 : 1;
    for (const l of lines) l.material.opacity = (1 - k) * flick;
  });
}

function castChain() {
  let from = tipWorld();
  const hit = new Set();
  player.castAnim = 0.4;
  const ch = chargeTarget('chain', null, player.pos, 24);
  if (ch) { // the lightning goes up into the orb first, and comes down out of it
    const to = ch.pos.clone(); lightningBolt(from, to, 0.45, 1.6); ch.feed('chain', to);
    from = to; }
  let cur = nearestEnemy(ch ? new THREE.Vector3(ch.pos.x, groundAt(ch.pos.x, ch.pos.z), ch.pos.z) : player.pos, ch ? 20 : 16);
  if (!cur) {
    // No target: call lightning down around yourself
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const p = player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 4, 0, Math.sin(a) * 4));
      lightningBolt(p.clone().add(new THREE.Vector3(0, 22, 0)), p, 0.35, 2.5);
      terrain.deform(p.x, p.z, 0.9, 0.3, { heat: 0.55, scorch: 0.8 });
      shockwave(p, 3, new THREE.Color(3, 2, 8), 0.3);
    }
  }
  let delay = 0, dmg = 40;
  while (cur && hit.size < 5) {
    hit.add(cur);
    const target = cur, src = from.clone(), d = dmg;
    setTimeout(() => {
      const to = target.pos.clone(); to.y = Math.max(groundAt(to.x, to.z) + 0.8, to.y);
      lightningBolt(src, to, 0.4, 1.4);
      lightningBolt(to.clone().add(new THREE.Vector3(0, 24, 0)).add(new THREE.Vector3((Math.random() - .5) * 4, 0, (Math.random() - .5) * 4)), to, 0.35, 3); // sky strike
      flashSphere(to, 1.3, new THREE.Color(1.5, 1, 3), 0.18);
      terrain.deform(to.x, to.z, 0.9, 0.3, { heat: 0.55, scorch: 0.8 });
      shockwave(to, 3.4, new THREE.Color(1.2, 0.6, 3), 0.3);
      P.burst(to, 45, 14, PAL.bolt, 0.4, 0.4, { up: 1.2 });
      flashLight(to, 0xb48bff, 48, 0.25, 18);
      if (!target.dead) { damage(target, d, { knock: 4, from: src, numColor: '#e6d6ff', pal: PAL.bolt }); target.slow = Math.max(target.slow, 1); }
      shake(0.22); hitstop(0.035); vibrate(15);
    }, delay);
    from = cur.pos.clone(); from.y = Math.max(groundAt(from.x, from.z) + 0.8, from.y);
    delay += 70; dmg *= 0.8;
    cur = nearestEnemy(from, 9, hit);
  }
  hemi.intensity = 3.5; // sky flash
  screenFlash('rgba(200,170,255,1)', 0.18);
  sfx('zap'); setTimeout(() => sfx('zap'), 140);
}

function castMeteor() {
  player.castAnim = 0.5;
  juice.slowmo = 0.45;
  screenFlash('rgba(255,60,0,1)', 0.15);
  shake(0.3);
  // Pick impact points: enemies first, then random around the player
  const pts = [];
  const sorted = enemies.filter(e => !e.dead).sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos));
  for (const e of sorted.slice(0, 5)) pts.push(e);
  while (pts.length < 9) {
    const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 11;
    pts.push({ pos: new THREE.Vector3(player.pos.x + Math.cos(a) * r, 0, player.pos.z + Math.sin(a) * r) });
  }
  pts.forEach((t, i) => {
    setTimeout(() => {
      const goal = t.pos.clone();
      goal.x += (Math.random() - .5) * 1.2; goal.z += (Math.random() - .5) * 1.2; goal.y = groundAt(goal.x, goal.z);
      const start = goal.clone().add(new THREE.Vector3(-9 + Math.random() * 4, 30, -12 + Math.random() * 4));
      const rock = new THREE.Group();
      const core = new THREE.Mesh(rockGeo, MAT.rock);
      const aura = new THREE.Mesh(sphereGeo, MAT.aura); aura.scale.setScalar(1.4);
      rock.add(core, aura); rock.position.copy(start);
      // Ground target marker
      const mark = POOL.ring.get();
      mark.material.color.setRGB(4, 0.6, 0.1); mark.position.set(goal.x, goal.y + 0.07, goal.z);
      const dur = 0.55;
      addFx(mark, dur, (fx, k) => { mark.scale.setScalar(3.2 * (1 - k * 0.6)); mark.material.opacity = 0.4 + 0.6 * k; });
      addFx(rock, dur, (fx, k) => {
        const e = k * k;
        rock.position.lerpVectors(start, goal, e);
        core.rotation.x += fx.dt * 9; core.rotation.y += fx.dt * 7;
        for (let j = 0; j < 6; j++) {
          const c = PAL.fire[(Math.random() * 4) | 0];
          P.spawn(rock.position.x + (Math.random() - .5), rock.position.y + (Math.random() - .5), rock.position.z + (Math.random() - .5),
            (Math.random() - .5) * 3, 2 + Math.random() * 3, (Math.random() - .5) * 3, c[0], c[1], c[2], 0.8 + Math.random() * 0.6, 0.5, { drag: 2.5, sizeEnd: 0.2 });
        }
      }, () => {
        explode(goal, 3.2, 50, PAL.fire, 0.85, '#ff8c5a', { r: 2.8, depth: 1.0, rim: 0.35, heat: 0.95, debris: 8 });
        // debris
        P.burst(goal.clone().add(new THREE.Vector3(0, 0.5, 0)), 30, 14, [[1.2, 0.5, 0.3], [2, 0.6, 0.2]], 0.35, 1.2, { up: 2.5, grav: 25, drag: 0.5 });
      });
    }, 120 + i * 110);
  });
  sfx('meteor');
}

// =====================================================================
//  DEBRIS: rock chunks torn out of the terrain (one instanced draw call)
// =====================================================================
const DEBRIS_MAX = 260;
const debrisMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 0),
  new THREE.MeshStandardMaterial({ color: 0x5a4642, roughness: 0.9, flatShading: true }), DEBRIS_MAX);
debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
debrisMesh.setColorAt(0, new THREE.Color(1, 1, 1)); debrisMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
debrisMesh.count = 0; debrisMesh.frustumCulled = false;
scene.add(debrisMesh);
const debris = [];
const dummy = new THREE.Object3D(), HOT_ROCK = new THREE.Color(2.2, 0.9, 0.45), COLD_ROCK = new THREE.Color(1, 1, 1);
function addDebris(o) {
  if (debris.length >= DEBRIS_MAX) debris.shift();
  o.t = 0; o.rx = Math.random() * 6; o.spin = (Math.random() - .5) * 12; o.s0 = o.s;
  debris.push(o); return o;
}
// Ballistic chunks flung out of an impact
function throwDebris(p, n, speed, size, hot) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = speed * (0.4 + Math.random() * 0.8);
    addDebris({ mode: 'fly', hot, life: 2.2 + Math.random(), s: size * (0.6 + Math.random() * 0.8),
      p: new THREE.Vector3(p.x, groundAt(p.x, p.z) + 0.4, p.z),
      v: new THREE.Vector3(Math.cos(a) * sp, sp * (0.8 + Math.random() * 0.9), Math.sin(a) * sp) });
  }
}
function updateDebris(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.t += dt;
    let dead = false;
    if (d.mode === 'orb') { // curve up into a moving target, accelerating
      const k = Math.min(1, d.t / d.dur), e = k * k, a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e, T = d.target;
      d.p.set(a * d.p0.x + b * d.c.x + c * T.x, a * d.p0.y + b * d.c.y + c * T.y, a * d.p0.z + b * d.c.z + c * T.z);
      d.s = d.s0 * (1 - 0.6 * e);
      d.hot = k > 0.55;
      if (k >= 1) { d.onArrive?.(d); dead = true; }
    } else {
      d.v.y -= 24 * dt; d.p.addScaledVector(d.v, dt);
      const gy = groundAt(d.p.x, d.p.z) + d.s * 0.5;
      if (d.p.y < gy) { d.p.y = gy; if (d.v.y < -4) { d.v.y *= -0.3; d.v.x *= 0.6; d.v.z *= 0.6; } else d.v.set(0, 0, 0); }
      if (d.t > d.life) dead = true;
      if (d.t > 1.2) d.hot = false;
    }
    if (d.hot && Math.random() < 0.6) { const c = PAL.fire[(Math.random() * 4) | 0]; P.spawn(d.p.x, d.p.y, d.p.z, (Math.random() - .5), 1 + Math.random(), (Math.random() - .5), c[0], c[1], c[2], 0.35 + d.s * 0.5, 0.35); }
    if (dead) debris.splice(i, 1);
  }
  for (let i = 0; i < debris.length; i++) {
    const d = debris[i]; d.rx += d.spin * dt;
    const fade = d.mode === 'fly' ? Math.min(1, (d.life - d.t) / 0.4) : 1;
    dummy.position.copy(d.p); dummy.rotation.set(d.rx, d.rx * 0.7, d.rx * 0.3); dummy.scale.setScalar(Math.max(0.001, d.s * fade));
    dummy.updateMatrix(); debrisMesh.setMatrixAt(i, dummy.matrix);
    debrisMesh.setColorAt(i, d.hot ? HOT_ROCK : COLD_ROCK);
  }
  debrisMesh.count = debris.length;
  if (debris.length) {
    debrisMesh.instanceMatrix.addUpdateRange(0, debris.length * 16); debrisMesh.instanceMatrix.needsUpdate = true;
    debrisMesh.instanceColor.addUpdateRange(0, debris.length * 3); debrisMesh.instanceColor.needsUpdate = true;
  }
}

// =====================================================================
//  ULTIMATE: SINGULARITY
//  A gravity orb shoots up from the mage, tears the ground up into itself,
//  the gravity crushes the rock into a white-hot magma sphere, and it slams
//  down into a massive crater of molten rock.
// =====================================================================
const magmaMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uHeat: { value: 0 } },
  vertexShader: `uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    void main(){ vP = position;
      vec3 p = position + normal * (sin(position.x * 5.0 + uTime * 3.0) * sin(position.y * 4.0 - uTime * 2.0) * 0.05);
      vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uTime; uniform float uHeat; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    float n3(vec3 p){ return sin(p.x * 4.1 + uTime * 1.3) * sin(p.y * 3.7 - uTime * 0.9) * sin(p.z * 4.3 + uTime * 1.1); }
    void main(){
      float n = n3(vP) + 0.5 * n3(vP * 2.3 + 3.0) + 0.25 * n3(vP * 5.1 - 1.0);
      float cracks = smoothstep(0.55 - uHeat * 0.75, 0.75, n * 0.5 + 0.5);
      vec3 hot = mix(vec3(2.4, 0.35, 0.04), vec3(6.0, 2.4, 0.5), uHeat);
      hot = mix(hot, vec3(9.0, 7.0, 4.5), smoothstep(0.8, 1.0, uHeat));
      vec3 col = mix(vec3(0.06, 0.035, 0.03), hot, cracks);
      float fr = pow(1.0 - max(dot(vN, vV), 0.0), 2.5);
      gl_FragColor = vec4(col + hot * fr * (0.3 + uHeat), 1.0);
    }`,
});
const magmaGeo = new THREE.IcosahedronGeometry(1, 3);
MAT.void = new THREE.MeshBasicMaterial({ color: 0x000000 });
const ULT = { launch: 0.55, gather: 2.6, heat: 0.75, slam: 0.26, chunks: 90, pullR: 7, craterR: 10, craterDepth: 3.2, blastR: 12, dmg: 240 };

function pickUltTarget() {
  // Densest group of enemies within reach; otherwise in front of the mage.
  let best = null, bestN = 0;
  for (const e of enemies) {
    if (e.dead || e.pos.distanceTo(player.pos) > 22) continue;
    let n = 0; for (const o of enemies) if (!o.dead && o.pos.distanceTo(e.pos) < 7) n++;
    if (n > bestN) { bestN = n; best = e; }
  }
  const p = best ? best.pos.clone() : player.pos.clone().add(new THREE.Vector3(Math.sin(player.facing) * 9, 0, Math.cos(player.facing) * 9));
  p.y = groundAt(p.x, p.z);
  return p;
}

function castSingularity() {
  const target = pickUltTarget();
  const orb = new THREE.Group();
  const core = new THREE.Mesh(sphereGeo, MAT.void); core.scale.setScalar(0.35);
  const halo = new THREE.Mesh(ringGeo, addMat(new THREE.Color(2.4, 0.7, 6), 0.95));
  const halo2 = new THREE.Mesh(thickRingGeo, addMat(new THREE.Color(0.8, 0.2, 2.2), 0.5));
  const magma = new THREE.Mesh(magmaGeo, magmaMat); magma.visible = false;
  orb.add(magma, core, halo, halo2);
  const start = tipWorld();
  const hover = new THREE.Vector3(target.x + (player.pos.x - target.x) * 0.15, target.y + 11, target.z + (player.pos.z - target.z) * 0.15);
  const impactAt = target.clone();
  let magmaR = 0, absorbed = 0, spawnAcc = 0, chargePlayed = false, slamPlayed = false, ft = 0, bonus = 0, fedPulse = 0;
  const tG = ULT.launch, tH = tG + ULT.gather, tS = tH + ULT.heat, tEnd = tS + ULT.slam;
  // while it hangs there gathering, blast it: every bolt, fireball and chain makes the slam bigger
  const FEED = { bolt: 30, fireball: 75, chain: 50 };
  chargeables.push({ pos: orb.position, get r() { return Math.max(1.2, magmaR * 0.9); }, takes: () => true, live: () => ft > tG * 0.6 && ft < tS,
    feed(kind, at) { const add = FEED[kind] * (bonus > 300 ? 0.5 : 1); bonus += add; fedPulse = 1; fedFx(at, kind, add); juice.shake = Math.max(juice.shake, 0.3); } });
  player.castAnim = 0.6;
  camFocus.p.copy(impactAt); camFocus.h = hover.y - impactAt.y; camFocus.hold = tEnd + 2.2;
  sfx('ultLaunch'); screenFlash('rgba(120,40,255,1)', 0.15);
  addFx(orb, tEnd, (fx) => {
    const t = fx.t, dt = fx.dt; ft = t;
    magmaMat.uniforms.uTime.value = time;
    fedPulse = Math.max(0, fedPulse - dt * 3);
    halo.quaternion.copy(camera.quaternion); halo2.quaternion.copy(camera.quaternion);
    const pulse = 1 + Math.sin(t * 22) * 0.08 + fedPulse * 0.35 + Math.min(0.4, bonus / 900);
    if (t < tG) { // ---- launch: orb streaks up from the staff
      const k = t / tG, e = 1 - Math.pow(1 - k, 3);
      orb.position.lerpVectors(start, hover, e); orb.position.y += Math.sin(k * Math.PI) * 2;
      halo.scale.setScalar(0.7 * pulse); halo2.scale.setScalar(0.01);
      for (let i = 0; i < 4; i++) { const c = PAL.void[(Math.random() * 3) | 0]; P.spawn(orb.position.x, orb.position.y, orb.position.z, (Math.random() - .5) * 2, -2, (Math.random() - .5) * 2, c[0], c[1], c[2], 0.45, 0.4); }
    } else if (t < tH) { // ---- gather: tear the ground up into the orb
      const k = (t - tG) / ULT.gather;
      if (!chargePlayed) { chargePlayed = true; sfx('ultCharge'); }
      orb.position.copy(hover); orb.position.y += Math.sin(t * 3) * 0.25;
      const hs = 1.2 + magmaR * 1.25;
      halo.scale.setScalar(hs * pulse); halo2.scale.setScalar(hs * 1.6 * (1 + Math.sin(t * 9) * 0.05));
      halo.rotation.z += dt * 3;
      // the area under the orb slowly sinks as it is pulled up
      terrain.deform(target.x, target.z, ULT.pullR, 1.1 * dt / ULT.gather, { scorch: 0.15 * dt });
      spawnAcc += dt * ULT.chunks / ULT.gather;
      while (spawnAcc >= 1) {
        spawnAcc--;
        const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * ULT.pullR, x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r, gy = groundAt(x, z);
        terrain.deform(x, z, 0.9 + Math.random() * 0.6, 0.22, { scorch: 0.3 });
        const p0 = new THREE.Vector3(x, gy + 0.2, z);
        const swirl = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(4 + Math.random() * 3);
        addDebris({ mode: 'orb', s: 0.5 + Math.random() * 0.9, p: p0.clone(), p0,
          c: new THREE.Vector3(x + swirl.x, gy + 4 + Math.random() * 4, z + swirl.z), target: orb.position, dur: 0.8 + Math.random() * 0.6,
          onArrive() { absorbed++; magmaR = 0.35 + 2.6 * Math.sqrt(absorbed / ULT.chunks); P.burst(orb.position, 6, 5, PAL.fire, 0.4, 0.3); } });
        P.burst(p0, 6, 4, [[0.9, 0.7, 0.6], [0.6, 0.45, 0.4]], 0.4, 0.8, { up: 2.5, lift: 3 });
      }
      // dust streams rising toward the orb
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2, r = ULT.pullR * Math.random(), x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r;
        const c = PAL.void[(Math.random() * 3) | 0];
        P.spawn(x, groundAt(x, z) + 0.2, z, (orb.position.x - x) * 0.25, 6 + Math.random() * 4, (orb.position.z - z) * 0.25, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 0.3, 1.2, { drag: 0.3 });
      }
      // gravity drags enemies toward the centre
      for (const e of enemies) {
        if (e.dead) continue;
        const dx = target.x - e.pos.x, dz = target.z - e.pos.z, d = Math.hypot(dx, dz);
        if (d < 16 && d > 0.8) { const f = (1 - d / 16) * (14 + 30 * k) * dt / (e.type === 'brute' ? 2 : 1); e.vel.x += dx / d * f; e.vel.z += dz / d * f; }
      }
      if (absorbed > 0) { magma.visible = true; magma.scale.setScalar(magmaR); core.scale.setScalar(Math.max(0.01, 0.35 * (1 - absorbed / ULT.chunks))); }
      magmaMat.uniforms.uHeat.value = 0.1 + 0.4 * k;
      juice.shake = Math.max(juice.shake, 0.12 + 0.25 * k);
      if (Math.random() < 0.3) flashLight(orb.position, 0x9a5bff, 20 + 40 * k, 0.15, 18);
    } else if (t < tS) { // ---- superheat: gravity crushes it white-hot
      const k = (t - tH) / ULT.heat;
      orb.position.copy(hover);
      magma.visible = true; core.visible = false;
      magmaR = Math.max(magmaR, 2.0);
      magma.scale.setScalar(magmaR * (1 + Math.sin(t * 45) * 0.04 * (1 + k)));
      magmaMat.uniforms.uHeat.value = 0.5 + 0.5 * k;
      halo.scale.setScalar(magmaR * (1.35 - 0.3 * k) * pulse); halo2.scale.setScalar(magmaR * (2 - 0.8 * k));
      halo.material.color.setRGB(2.4 + 4 * k, 0.7 + 1.5 * k, 6 - 5 * k);
      juice.shake = Math.max(juice.shake, 0.35 + 0.45 * k);
      flashLight(orb.position, 0xff7a2a, 60 + 120 * k, 0.12, 26);
      for (let i = 0; i < 5; i++) { const c = PAL.fire[(Math.random() * 4) | 0], a = Math.random() * 6.28, b = Math.acos(2 * Math.random() - 1), r = magmaR;
        P.spawn(orb.position.x + Math.sin(b) * Math.cos(a) * r, orb.position.y + Math.cos(b) * r, orb.position.z + Math.sin(b) * Math.sin(a) * r, Math.sin(b) * Math.cos(a) * 4, Math.cos(b) * 4, Math.sin(b) * Math.sin(a) * 4, c[0], c[1], c[2], 0.5, 0.5); }
      if (k > 0.7) juice.slowmo = Math.max(juice.slowmo, 0.05);
    } else { // ---- slam
      const k = (t - tS) / ULT.slam;
      if (!slamPlayed) { slamPlayed = true; sfx('ultSlam'); }
      orb.position.lerpVectors(hover, impactAt, k * k * k);
      halo.visible = halo2.visible = false;
      for (let i = 0; i < 10; i++) { const c = PAL.fire[(Math.random() * 4) | 0]; P.spawn(orb.position.x + (Math.random() - .5) * magmaR, orb.position.y + magmaR * 0.6, orb.position.z + (Math.random() - .5) * magmaR, 0, 6, 0, c[0], c[1], c[2], 0.9, 0.4); }
    }
  }, () => {
    halo.material.dispose(); halo2.material.dispose();
    singularityImpact(impactAt, bonus);
  });
}

function singularityImpact(p, bonus = 0) {
  const grow = 1 + Math.min(0.5, bonus / 800); // fed: wider and deeper, and it hurts more
  const craterR = ULT.craterR * grow, craterDepth = ULT.craterDepth * grow, blastR = ULT.blastR * grow, dmg = ULT.dmg + bonus;
  if (bonus) popNumber(p.clone().setY(p.y + 4), 'OVERCHARGED +' + Math.round(bonus), '#ffd36b', true);
  breakProps(p, blastR);
  terrain.deform(p.x, p.z, craterR, craterDepth, { rim: 1.3, heat: 1, heatR: craterR * 1.1, scorch: 1 });
  for (const e of enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
    if (d < blastR + e.radius) damage(e, dmg * (1 - 0.5 * d / (blastR + e.radius)), { knock: 34, from: p, numColor: '#ffd36b', pal: PAL.fire, noUlt: true });
  }
  const up = (y) => new THREE.Vector3(p.x, p.y + y, p.z);
  flashSphere(up(2), craterR * 0.95, new THREE.Color(3, 1.2, 0.3), 0.55);
  flashSphere(up(1), craterR * 0.45, new THREE.Color(6, 5, 3.5), 0.25);
  // pillar of fire
  const pillar = POOL.sphere.get(); pillar.material.color.setRGB(4, 1.6, 0.4); pillar.position.copy(up(0));
  addFx(pillar, 0.7, (fx, k) => { pillar.scale.set(2.2 * (1 - k * 0.6), 30 * Math.sqrt(k + 0.05), 2.2 * (1 - k * 0.6)); pillar.material.opacity = (1 - k) * 0.9; });
  shockwave(p, craterR * 3, new THREE.Color(4, 1.3, 0.2), 1.0, 0.15, 2);
  shockwave(p, craterR * 2, new THREE.Color(6, 3, 1), 0.6, 0.3);
  shockwave(p, craterR * 4.5, new THREE.Color(1.5, 0.5, 0.1), 1.4, 0.1);
  P.burst(up(1), 500, 34, PAL.fire, 0.9, 1.2, { up: 1.4, grav: 7, drag: 2, spread: 2 });
  P.burst(up(1), 120, 12, [[8, 6, 3]], 1.2, 0.4, { up: 1, drag: 4 });
  P.burst(up(0.5), 160, 6, PAL.fire, 0.3, 3, { up: 2, lift: 5, drag: 0.6, spread: craterR * 1.5 });
  throwDebris(p, 80, 20, 0.9, true);
  for (let i = 0; i < 3; i++) flashLight(up(3 + i * 2), 0xff6a1a, 320, 1.2, 40);
  juice.hitstopCd = 0; hitstop(0.12);
  shake(1.6); juice.fovKick = 11;
  screenFlash('rgba(255,235,200,1)', 0.75);
  sfx('ultBoom'); vibrate([80, 40, 160]);
}

// Mote starts with the bolt. The rest come back as he remembers them: fireball with the glimmer shard,
// frost at the lava's edge, and the Singularity in the middle of the fight with Kindle.
const SPELL_HOW = { earth: 'draw a mountain', fireball: 'draw a triangle', nova: 'draw a circle', ult: 'draw a spiral', chain: 'draw a zigzag', meteor: 'draw a star' };
function knows(k) { return k === 'bolt' || k === 'fireball' || (flags.spells || []).includes(k); } // Mote starts with these two
function learnSpell(k, quiet) {
  if (knows(k)) return;
  (flags.spells ||= []).push(k);
  if (!quiet) { quests.notify('SPELL REMEMBERED', `${SPELLS[k].label.replace(/^\w/, c => c)}: ${SPELL_HOW[k] || ''}`, SPELLS[k].color); nudge('sbtn'); }
}
// first-time hints: a button glows until it's been opened (the spell book after a new spell, the map once there's somewhere to go)
{
  const st = document.createElement('style');
  st.textContent = '@keyframes nudge { 0%,100% { box-shadow: 0 0 0 0 rgba(255,214,110,.0); } 50% { box-shadow: 0 0 0 6px rgba(255,214,110,.55); } } .nudge { animation: nudge 1.4s ease-in-out infinite; border-color: #ffd66e !important; color: #ffe9a8 !important; } .nudge::after { content: "NEW"; position: absolute; right: -6px; top: -9px; font-size: 9px; padding: 1px 4px; border-radius: 6px; background: #ffd66e; color: #3a2408; letter-spacing: .08em; }';
  document.head.appendChild(st);
}
function nudge(id) {
  const el = document.getElementById(id); if (!el) return;
  (flags.nudge ||= {})[id] = 1; el.classList.add('nudge');
  el.addEventListener('pointerdown', () => { el.classList.remove('nudge'); delete flags.nudge[id]; }, { once: true });
}
// Stone Spikes: a line of rock bursts up out of the ground toward the nearest enemy.
const earthMat = new THREE.MeshToonMaterial({ color: 0x9a7a5a, gradientMap: TOON_GRAD });
function castEarth() {
  const target = nearestEnemy(player.pos, 18);
  const dir = target ? new THREE.Vector3().subVectors(target.pos, player.pos).setY(0).normalize() : new THREE.Vector3(Math.sin(player.facing), 0, Math.cos(player.facing));
  faceTowards(dir);
  const N = 9, STEP = 1.5, GAP = 0.06, hitSet = new Set();
  for (let i = 0; i < N; i++) {
    const at = player.pos.clone().addScaledVector(dir, 1.6 + i * STEP).add(new THREE.Vector3((Math.random() - .5) * .6, 0, (Math.random() - .5) * .6));
    const gy = groundAt(at.x, at.z), sc = 0.42 + i * 0.03 + Math.random() * 0.15;
    const spike = new THREE.Mesh(spikeGeo, earthMat); spike.castShadow = true;
    spike.rotation.set((Math.random() - .5) * .5, Math.random() * 3, (Math.random() - .5) * .5);
    const t0 = i * GAP / 1.4; let popped = false;
    addFx(spike, 1.4, (fx, k) => {
      const u = (k - t0) / 0.12;
      if (u < 0) { spike.visible = false; return; }
      spike.visible = true;
      const up = k < 0.75 ? Math.min(1, u) : 1 - (k - 0.75) / 0.25;
      spike.scale.set(sc, sc * up, sc); spike.position.set(at.x, gy - 1.2 * sc + 1.1 * sc * up, at.z);
      if (!popped) {
        popped = true;
        for (const e of enemies) if (!e.dead && !hitSet.has(e) && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < 1.3 + e.radius) { hitSet.add(e); e.slow = Math.max(e.slow || 0, 1.2); damage(e, 30, { knock: 7, from: player.pos, numColor: '#e6c48f', pal: PAL.dust }); }
        throwDebris(at, 2, 5, 0.28, false); terrain.deform(at.x, at.z, 0.9, 0.12, {});
        P.burst(tmpV.set(at.x, gy + 0.3, at.z), 18, 5, PAL.dust, 0.5, 0.5, { up: 1.5, grav: 10 });
        if (i % 3 === 0) { shake(0.08); sfx('hit'); }
      }
    }, () => scene.remove(spike));
  }
}

const CASTS = { earth: castEarth, bolt: castBolt, fireball: castFireball, nova: castNova, chain: castChain, meteor: castMeteor, ult: castSingularity };

// =====================================================================
//  INPUT: joystick + rune drawing
// =====================================================================
const inputEl = document.getElementById('input');
const overlay = document.getElementById('overlay');
const octx = overlay.getContext('2d');
const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, dx: 0, dy: 0, R: 62 };
const draw = { id: null, pts: [] };
let overlayClean = false;
const fading = []; // finished strokes fading out
const keys = {};

function inJoyZone(x, y) { return x < innerWidth * 0.42 && y > innerHeight * 0.35; }

inputEl.addEventListener('pointerdown', ev => {
  ev.preventDefault();
  audio()?.resume?.();
  if (state.mode !== 'play') return;
  const x = ev.clientX, y = ev.clientY;
  if (joy.id === null && ev.pointerType !== 'mouse' && inJoyZone(x, y)) {
    joy.id = ev.pointerId; joy.ox = joy.x = x; joy.oy = joy.y = y; joy.dx = joy.dy = 0;
  } else if (draw.id === null) {
    draw.id = ev.pointerId; draw.pts = [{ x, y }];
  }
  try { inputEl.setPointerCapture(ev.pointerId); } catch { }
});
inputEl.addEventListener('pointermove', ev => {
  ev.preventDefault();
  const x = ev.clientX, y = ev.clientY;
  if (ev.pointerId === joy.id) {
    let dx = x - joy.ox, dy = y - joy.oy; const d = Math.hypot(dx, dy);
    if (d > joy.R) { // drag the base along so it never feels stuck
      joy.ox += dx * (1 - joy.R / d); joy.oy += dy * (1 - joy.R / d);
      dx = x - joy.ox; dy = y - joy.oy;
    }
    joy.x = x; joy.y = y; joy.dx = dx / joy.R; joy.dy = dy / joy.R;
  } else if (ev.pointerId === draw.id) {
    const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
    for (const e of evs) draw.pts.push({ x: e.clientX, y: e.clientY });
  }
});
function endPointer(ev) {
  if (ev.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; }
  else if (ev.pointerId === draw.id) { finishStroke(ev.type === 'pointercancel'); draw.id = null; }
}
inputEl.addEventListener('pointerup', endPointer);
inputEl.addEventListener('pointercancel', endPointer);
inputEl.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { keys[e.code] = true; });
addEventListener('keyup', e => { keys[e.code] = false; });

const castnameEl = document.getElementById('castname');
let castnameA = 0;
function showCastName(text, color, glow) {
  castnameEl.textContent = text; castnameEl.style.color = color;
  castnameEl.style.textShadow = `0 0 18px ${glow}, 0 0 4px ${glow}`;
  castnameA = 1;
}

const raycaster = new THREE.Raycaster();
function screenToGround(x, y) {
  raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  const p = new THREE.Vector3();
  return terrain.raycast(raycaster.ray, p);
}

function finishStroke(cancelled) {
  const pts = draw.pts;
  if (cancelled || pts.length < 2) return;
  const res = recognize(pts, knows);
  if (!res) return; // tap
  if (state.indoor) { // not in somebody's house
    fading.push({ pts, t: 0, color: '#776a99', glow: '#3a2e5a' });
    showCastName('not indoors!', '#9a8fbf', '#3a2e5a'); sfx('fizzle');
    return;
  }
  if (res.name === 'fizzle') {
    fading.push({ pts, t: 0, color: '#776a99', glow: '#3a2e5a' });
    showCastName('fizzle…', '#9a8fbf', '#3a2e5a'); sfx('fizzle');
    P.burst(tipWorld(), 15, 3, [[0.6, 0.5, 0.9]], 0.3, 0.5, { up: 2 });
    return;
  }
  const spell = SPELLS[res.name];
  if (!knows(res.name) || (res.combo && !knows(res.combo))) { // the hand hasn't remembered this one yet
    fading.push({ pts, t: 0, color: '#776a99', glow: '#3a2e5a' });
    showCastName("your hand doesn't remember that one", '#9a8fbf', '#3a2e5a'); sfx('fizzle');
    return;
  }
  if (spell.ult) {
    if (player.ult < 100) {
      fading.push({ pts, t: 0, color: '#776a99', glow: '#3a2e5a' });
      showCastName(`ULTIMATE ${Math.floor(player.ult)}%`, '#c9a0ff', '#5a2e9a'); sfx('fizzle');
      return;
    }
    player.ult = 0;
    fading.push({ pts, t: 0, color: spell.color, glow: spell.glow, cast: true });
    showCastName(spell.label, spell.color, spell.glow);
    castSingularity();
    return;
  }
  const cost = spell.cost + (res.combo ? Math.round(SPELLS[res.combo].cost * 0.6) : 0);
  if (player.mp < cost) {
    fading.push({ pts, t: 0, color: '#555', glow: '#222' });
    showCastName('NOT ENOUGH MANA', '#8aa0ff', '#2233aa'); sfx('fizzle');
    return;
  }
  player.mp -= cost;
  fading.push({ pts, t: 0, color: spell.color, glow: spell.glow, cast: true });
  const combo = res.combo;
  if (combo) { // one stroke, two runes: the first one's element rides on the second spell
    const el = ELEM[combo]; infuse = { el, until: clockNow() + 2.8 };
    const c = SPELLS[combo];
    showCastName(`${ELEM_ADJ[el]} ${spell.label.split(' ').pop()}!`, c.color, c.glow);
    P.burst(tipWorld(), 60, 9, ELEM_PAL[el], 0.5, 0.5, { up: 1 });
    flashLight(tipWorld(), new THREE.Color(c.glow).getHex(), 40, 0.3);
    shake(0.15); sfx('fireball');
    if (!flags.comboSeen) { flags.comboSeen = true; quests.notify('COMBO', 'two runes in one stroke', c.color); }
  } else showCastName(spell.label, spell.color, spell.glow);
  orbMat.color.set(spell.glow).multiplyScalar(6);
  staffLight.color.set(spell.glow); staffLight.intensity = 60;
  if (res.name === 'bolt') {
    const bp = res.pts || pts; // in a combo, aim with the bolt's own part of the stroke
    const a = screenToGround(bp[0].x, bp[0].y), b = screenToGround(bp[bp.length - 1].x, bp[bp.length - 1].y);
    const swipe = a && b ? b.clone().sub(a) : new THREE.Vector3(res.dir.x, 0, res.dir.y).applyAxisAngle(UPV, cine.yaw);
    castBolt(b, swipe.lengthSq() > 1e-6 ? swipe : null);
  } else CASTS[res.name]();
}

// =====================================================================
//  FLOATING DAMAGE NUMBERS
// =====================================================================
const numbers = [];
function popNumber(pos, val, color, big) {
  numbers.push({ p: pos.clone().add(new THREE.Vector3((Math.random() - .5) * .6, 1.2, 0)), v: val, c: color, t: 0, big });
}

// =====================================================================
//  GAME STATE / WAVES
// =====================================================================
const state = { mode: 'title', threat: 1, spawnT: 0, region: '', score: 0, kills: 0, combo: 0, comboT: 0, calmT: 0 };
const flags = {}; // story progress
const bannerEl = document.getElementById('banner');
let bannerT = 0;
function banner(html, dur = 2) { bannerEl.innerHTML = html; bannerT = dur; }

// ---- regions and the roaming spawner
const REGIONS = {
  crater: { name: 'BRAMBLEFORD CRATER', sub: 'home, sort of', threat: 1, cap: 5 },
  road: { name: 'THE WINDMOOR', sub: 'the old road remembers footsteps', threat: 1.3, cap: 6 },
  wood: { name: 'THE DRIZZLEMERE', sub: 'it has been raining here for years', threat: 1.6, cap: 7 },
  ember: { name: 'EMBER HOLLOW', sub: 'still warm, after all this time', threat: 2, cap: 9 },
};
function regionAt(x, z) {
  if (Math.hypot(x - GEO.ember.x, z - GEO.ember.z) < GEO.ember.r + 6) return 'ember';
  if (Math.hypot(x - GEO.crater.x, z - GEO.crater.z) < GEO.crater.r + 30) return 'crater';
  return x > GEO.moorEnd ? 'wood' : 'road';
}
function spawnerUpdate(dt) {
  state.spawnT -= dt;
  if (state.spawnT > 0) return;
  state.spawnT = 1.1;
  for (const e of enemies) if (!e.dead && !e.boss && e.pos.distanceTo(player.pos) > 80) despawn(e);
  if (state.boss) return; // nothing else wanders in while Kindle is fighting
  const R = REGIONS[state.region] || REGIONS.crater;
  const alive = enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0) + portals.length;
  if (alive >= R.cap) return;
  for (let t = 0; t < 40; t++) { // the road is narrow, so try a good few spots
    const a = Math.random() * Math.PI * 2, r = 24 + Math.random() * 24;
    const x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
    if (world.knownAt(x, z) < 0.65) continue; // the road strip never reads as fully known
    if (Math.hypot(x - GEO.home.x, z - GEO.home.z) < 24) continue; // the village is safe(ish)
    const roll = Math.random(), reg = regionAt(x, z);
    if (reg !== state.region && t < 32) continue; // prefer what lives where you are
    const type = reg === 'ember' ? (roll < 0.45 ? 'grunt' : roll < 0.75 ? 'caster' : 'brute') : (roll < 0.72 ? 'grunt' : roll < 0.93 ? 'caster' : 'brute');
    if (Math.random() < 0.08) { spawnPortal(type, x, z, true); return; } // an elite, alone
    const pack = type === 'grunt' ? 1 + (Math.random() * 3 | 0) : 1;
    for (let k = 0; k < pack && alive + k < R.cap + 1; k++) spawnPortal(type, x + (Math.random() - .5) * 4, z + (Math.random() - .5) * 4);
    return;
  }
}

// ---- the first memory: a shard that brings back the road to Ember Hollow
const shard = (() => {
  const g = new THREE.Group();
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 4) }));
  gem.scale.y = 1.6; g.add(gem);
  const ring = new THREE.Mesh(ringGeo, addMat(new THREE.Color(1.2, 0.8, 3), 0.5)); ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(1.6); g.add(ring);
  const pos = new THREE.Vector3(-22, 0, -14); pos.y = groundAt(pos.x, pos.z);
  g.position.copy(pos); scene.add(g);
  return { g, gem, ring, pos };
})();
let reveal = null;
function revealEmberRoad() {
  flags.emberRoad = true; quests.setStage('glimmer', 20); learnSpell('fireball'); nudge('mbtn');
  shard.g.visible = false;
  P.burst(shard.pos.clone().setY(shard.pos.y + 1.2), 80, 9, [[2.2, 1.6, 4], [1.2, 1.5, 4], [3, 3, 4]], 0.5, 0.8, { up: 3 });
  shockwave(shard.pos, 6, new THREE.Color(1.5, 1, 4), 0.6);
  screenFlash('rgba(200,180,255,1)', 0.35); sfx('ultReady'); vibrate([30, 40, 30]);
  banner('A MEMORY STIRS<small>a road you once walked</small>', 3.2);
  state.mode = 'cutscene';
  reveal = { t: 0, from: oldRoad.progress };
}
function updateReveal(dt) {
  if (!reveal) return;
  const RT = 10, GT = 2.5;
  reveal.t += dt;
  const k = Math.min(1, reveal.t / RT), e = k * k * (3 - 2 * k);
  oldRoad.progress = reveal.from + (ROAD_LENGTH - reveal.from) * e;
  const tip = roadPoint(oldRoad.progress);
  if (reveal.t > RT) emberArea.grow = Math.min(1, (reveal.t - RT) / GT);
  reveal.n = (reveal.n || 0) + 1;
  if (reveal.n % 3 === 0 || reveal.t > RT + GT) world.redrawMask(); // the big mask is too dear to redraw every frame
  if (reveal.n % 8 === 0) props.rebuild();
  const focus = reveal.t > RT ? { x: GEO.ember.x, z: GEO.ember.z } : tip;
  camFocus.p.set(focus.x, groundAt(focus.x, focus.z), focus.z); camFocus.h = 6; camFocus.hold = 0.6; camFocus.full = true;
  if (Math.random() < 0.8) P.burst(tmpV.set(tip.x, groundAt(tip.x, tip.z) + 0.5, tip.z), 3, 4, [[1.2, 1.5, 4], [2.2, 1.6, 4]], 0.3, 0.6, { up: 3 });
  if (reveal.t > RT + GT + 0.8) {
    reveal = null; state.mode = 'play'; camFocus.full = false; props.rebuild(); saveGame();
    banner(`EMBER HOLLOW<small>remembered</small>`, 3);
  }
}

// ---- RPG layer: quests, journal, compass, skills
function stopInput() { joy.id = null; joy.dx = joy.dy = 0; draw.id = null; draw.pts = []; player.vel.set(0, 0, 0); for (const k in keys) keys[k] = false; }
const LEVEL_HP = 8, LEVEL_MP = 6;
const MARKERS = { // where the compass points for each quest stage (the village adds its own)
  shard: () => shard.pos, emberGate: () => ({ x: GEO.road.at(-1)[0], z: GEO.road.at(-1)[1] }), ember: () => GEO.ember,
  marble: () => village.marble.pos, bun: () => village.npcs.bun.pos,
};
const quests = createQuests({
  flags, state, player, stopInput, sfx, setCorruption: (n, preview) => setCorruption(n, preview),
  markers: MARKERS, camYaw: () => cine.yaw,
  onLevel: () => { player.maxHp += LEVEL_HP; player.maxMp += LEVEL_MP; player.hp = player.maxHp; player.mp = player.maxMp; },
});
// ---- Brambleford: cottages, villagers, Whiskers, dialogue
const interiors = createInteriors(EK); // built before the village, which puts things to talk to in them
function healPlayer() {
  player.hp = player.maxHp; player.mp = player.maxMp; W.happy = 1.5;
  P.burst(player.pos.clone().setY(player.pos.y + 1.5), 24, 3, [[2.5, 1.2, 1.6], [2.5, 2, 0.8]], 0.3, 1, { up: 2, drag: 1.5 });
}
const village = createVillage({
  scene, renderer, gradientMap: TOON_GRAD, groundAt, player, wizard, W, flags, state, camFocus, P, shard, quests,
  toScreen: (x, y, z) => { const v = tmpV.set(x, y, z).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; },
  stopInput, audio, interiors, enterRoom,
  heal: healPlayer,
  saveGame: () => saveGame(),
  startLanternNight: () => startLanternNight(),
});
Object.assign(MARKERS, village.markers);
// ---- Ember Hollow: Tamsin's workshop, the moat, Kindle
const ember = createEmber({
  scene, K: EK, groundAt, player, state, flags, quests, P, PAL, colliders: village.colliders, addTarget: village.addTarget,
  enemies, addProjectile, terrain, hurtPlayer: (a, f) => hurtPlayer(a, f), flashSphere, shake, shockwave, sfx,
  setGloom: (v) => { state.duskTo = v * 0.7; }, talk: (id, after) => village.talk(id, after), heal: healPlayer, cat: village.cat, learnSpell: (k) => learnSpell(k),
  rememberSpiral: () => { // the big one comes back mid-fight
    learnSpell('ult'); player.ult = 100; juice.slowmo = 1.6; shake(1.2);
    showCastName('YOUR HAND REMEMBERS', '#ffd0a0', '#ff5a1a'); sfx('ultReady');
    banner('SINGULARITY<small>round, and round, and in</small>', 3);
  }, saveGame: () => saveGame(),
});
// ---- the Old Road: The Last Lantern, and the bridge to nowhere
const road = createOldRoad({
  scene, K: EK, groundAt, player, state, flags, quests, P, PAL, GEO, L: village.L, pick: village.pick, colliders: village.colliders, addTarget: village.addTarget,
  enemies, addProjectile, hurtPlayer: (a, f) => hurtPlayer(a, f), flashSphere, shake, shockwave, sfx, talk: (id, after) => village.talk(id, after), saveGame: () => saveGame(),
  spawn: (t, x, z) => makeEnemy(t, x, z), trace: (o, cb) => tracer.trace(o, cb), learnSpell: (k) => learnSpell(k),
});
DOORS.push(...village.doors, { x: road.markers.inn().x, z: road.markers.inn().z, fx: 0, fz: -1 });
// ---- around the crater and at home: the garden, lanterns, lessons, fishing, shops, the windmill, the quarry, Bramblewood
const tracer = createTrace({ state, stopInput, sfx });
const book = createSpellBook({ SPELLS, knows, state, stopInput });
const wmap = createWorldMap({ world, player, state, flags, quests, stopInput, roadProgress: () => oldRoad.progress, roadPoint, regionName: () => REGIONS[regionAt(player.pos.x, player.pos.z)]?.name });
const side = createSidePlaces({
  scene, K: EK, groundAt, player, state, flags, quests, P, GEO, L: village.L, colliders: village.colliders, addTarget: village.addTarget,
  talk: (id, after) => village.talk(id, after), trace: tracer.trace, heal: healPlayer, saveGame: () => saveGame(), sfx, wizard,
  spawn: (t, x, z, o) => makeEnemy(t, x, z, o), banner: (h, d) => banner(h, d), learnSpell: (k) => learnSpell(k),
});
const wilds = createWilds({
  scene, K: EK, groundAt, player, state, flags, quests, P, GEO, L: village.L, world, colliders: village.colliders, addTarget: village.addTarget,
  talk: (id, after) => village.talk(id, after), spawn: (t, x, z, o) => makeEnemy(t, x, z, o), banner: (h, d) => banner(h, d), sfx, shake,
  addCoins: side.addCoins, revealing: () => !!reveal, redrawMask: () => world.redrawMask(), cast: (o) => Object.assign(village.cast, o),
});
wmap.places = wilds.places;
Object.assign(village.ext, { subject: (id) => ember.subject(id) || road.subject(id) || side.subject(id) || wilds.subject(id), ember, scripts: { ...road.scripts, ...side.scripts, ...wilds.scripts }, partner: { ...road.partner, ...side.partner, ...wilds.partner }, portraits: road.portraits, npcs: road.talkers });
Object.assign(village.cast, road.castAdd);
Object.assign(MARKERS, side.markers, wilds.markers, { workshop: ember.markers.workshop, inn: road.markers.inn, toll: road.markers.toll });
// ---- house interiors: through the door and into a room that's far too big for the house
const inCam = { x: 0, z: 0, snap: true };
const fadeEl = document.createElement('div');
fadeEl.style.cssText = 'position:fixed;inset:0;background:#07050e;opacity:0;pointer-events:none;transition:opacity .28s;z-index:40';
document.body.appendChild(fadeEl);
function fadeThrough(mid, after) {
  stopInput(); state.mode = 'fade'; fadeEl.style.opacity = '1';
  setTimeout(() => { mid(); fadeEl.style.opacity = '0'; setTimeout(() => { state.mode = 'play'; if (after) after(); }, 300); }, 320);
}
function enterRoom(id) {
  const room = interiors.rooms[id]; if (!room || state.indoor || state.mode !== 'play') return;
  sfx('hit');
  fadeThrough(() => placeIndoors(id));
}
function placeIndoors(id, at, yaw = Math.PI) {
  const room = interiors.rooms[id];
  state.outside = village.doorOut(id);
  for (const e of enemies) despawn(e);
  for (const p of portals) POOL.ring.put(p.mesh); portals.length = 0;
  state.indoor = id; room.scene.add(wizard); renderPass.scene = room.scene;
  player.pos.copy(at || room.spawn); player.vel.set(0, 0, 0); player.facing = yaw; wizard.rotation.y = yaw;
  if (id === 'mote') village.catHome();
  inCam.snap = true;
}
function exitRoom() {
  if (!state.indoor || state.mode !== 'play') return;
  fadeThrough(() => {
    const o = state.outside; state.indoor = null; scene.add(wizard); renderPass.scene = scene; village.catOut(o);
    if (flags.introOut === false) storyT = 3.4; // let the place name fade before the first scene outside
    player.pos.set(o.x, groundAt(o.x, o.z), o.z); player.vel.set(0, 0, 0); player.facing = o.yaw; wizard.rotation.y = o.yaw;
    camTarget.set(o.x, player.pos.y, o.z); state.spawnT = 3;
  });
}
// The world's corruption tier. Story beats raise it; the village and new creatures follow.
const FOG0 = new THREE.Color(0x3a3062), BG0 = new THREE.Color(0x2b2452), FOG_BUG = new THREE.Color(0x263a2e), BG_BUG = new THREE.Color(0x1c2a22);
function applyCorruptionLook() {
  const k = (flags.corruption || 0) / 3 * 0.55; // the air turns greener and darker
  lookFog.copy(FOG0).lerp(FOG_BUG, k); lookBg.copy(BG0).lerp(BG_BUG, k);
  scene.fog.color.copy(lookFog); scene.background.copy(lookBg);
}
function setCorruption(n, preview = false) {
  flags.corruption = Math.max(0, Math.min(3, n));
  village.setTier(flags.corruption); applyCorruptionLook();
  if (preview) for (const e of enemies) despawn(e); // so the next ones arrive at the new tier
}
function storyBeat() { // scripted scenes that play when their moment comes
  if (state.mode !== 'play' || village.dialogue.active || player.dead) return;
  if (!flags.intro) village.talk('intro', () => { flags.intro = true; flags.introOut = false; quests.setStage('lantern', 10); });
  else if (flags.introOut === false && !state.indoor) village.talk('introOut', () => { flags.introOut = true; quests.setStage('glimmer', 10); flags.tracked = 'glimmer'; });
  else if (flags.emberRoad && !flags.afterShard) village.talk('afterShard', () => { flags.afterShard = true; });
}
// Lantern Night: dusk in the square, the speech with a hole in it, the song with a hole in it,
// the lanterns going up into the statue's hand. Then home, and the world tips into tier 1.
function startLanternNight() {
  fadeThrough(() => {
    for (const e of enemies) despawn(e);
    for (const p of portals) POOL.ring.put(p.mesh); portals.length = 0;
    state.duskTo = 1; state.dusk = 1; state.festival = true;
    weather.force({ wind: 0.12, rain: 0, snap: true, wet: 0 });
    village.festival(true);
    camTarget.copy(player.pos); wizard.rotation.y = player.facing;
  }, () => village.talk('lanternNight', () => fadeThrough(() => {
    village.festival(false);
    const d = village.doorOut('mote');
    const px = d.x + Math.sin(d.yaw) * 1.3, pz = d.z + Math.cos(d.yaw) * 1.3; // Mote a few steps out, facing his door; Whiskers stops between him and it
    player.pos.set(px, groundAt(px, pz), pz); player.facing = d.yaw + Math.PI; wizard.rotation.y = player.facing; player.vel.set(0, 0, 0);
    village.cat.pin = { x: d.x - Math.sin(d.yaw) * 0.2, z: d.z - Math.cos(d.yaw) * 0.2 }; village.cat.pos.set(village.cat.pin.x, 0, village.cat.pin.z); village.cat.vel.set(0, 0, 0);
    camTarget.copy(player.pos);
  }, () => village.talk('homeAgain', () => {
    state.festival = false; state.duskTo = 0; flags.lanternNight = true; village.cat.pin = null;
    quests.setStage('lantern', 100);
    if (quests.stage('glimmer') >= 40) quests.setStage('glimmer', 100);
    if ((flags.corruption || 0) < 1) setCorruption(1);
    weather.force(null); state.spawnT = 8;
    saveGame();
    actCard('END OF ACT ONE', 'The Lost Things', () => fadeThrough(() => { // the morning after, by the statue
      const sq = GEO.square, px = sq.x + 2.5, pz = sq.z + 7;
      player.pos.set(px, groundAt(px, pz), pz); player.facing = Math.PI; wizard.rotation.y = player.facing; player.vel.set(0, 0, 0);
      village.cat.pos.set(px - 1.4, 0, pz + 0.6); camTarget.copy(player.pos);
      state.duskTo = 0; state.dusk = 0; weather.force({ wind: 0.2, rain: 0, snap: true, wet: 0.3 }); setTimeout(() => weather.force(null), 60000);
    }, () => village.talk('morningAfter', () => actCard('ACT TWO', 'The Missing People', () => {
      quests.setStage('missing', 10);
      banner('THE MISSING PEOPLE<small>the lanterns are looking toward the marsh</small>', 3.2);
      saveGame();
    }))));
  }))));
}
// a title card between acts: black, two lines, tap (or wait) to go on
const actEl = document.createElement('div');
actEl.style.cssText = 'position:fixed;inset:0;z-index:45;background:#07050e;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity 1.2s;font-family:Georgia,serif;color:#e8dcff;text-align:center';
document.body.appendChild(actEl);
function actCard(head, sub, after) {
  actEl.innerHTML = `<div style="letter-spacing:.5em;font-size:clamp(14px,2.4vw,20px);opacity:.7">${head}</div><div style="font-style:italic;font-size:clamp(30px,6.5vw,60px);margin-top:14px">${sub}</div>`;
  const was = state.mode; state.mode = 'card'; actEl.style.pointerEvents = 'auto'; actEl.style.opacity = '1';
  let done = false;
  const go = () => { if (done) return; done = true; actEl.style.opacity = '0'; actEl.style.pointerEvents = 'none'; state.mode = was === 'card' ? 'play' : (was === 'dialogue' ? 'play' : was); setTimeout(after, 500); };
  setTimeout(() => actEl.addEventListener('pointerdown', go, { once: true }), 1800);
  setTimeout(go, 5200);
}

function respawn() {
  const back = ember.respawnAt() || road.respawnAt(); // lost a boss fight: wake nearby
  for (const e of enemies) despawn(e);
  for (const p of portals) POOL.ring.put(p.mesh); portals.length = 0;
  player.hp = player.maxHp; player.mp = player.maxMp; player.dead = false; player.iframes = 2;
  player.pos.set(back ? back.x : GEO.home.x, 0, back ? back.z : GEO.home.z); player.pos.y = groundAt(player.pos.x, player.pos.z); player.vel.set(0, 0, 0);
  wizard.visible = true; state.mode = 'play'; state.spawnT = 4;
  camTarget.copy(player.pos); village.cat.pos.set(player.pos.x - 1.5, 0, player.pos.z + 1);
  banner(back ? 'THE FIRE LETS YOU GO<small>it is still waiting</small>' : 'YOU WAKE IN BRAMBLEFORD<small>was it a dream?</small>', 3);
}

function hurtPlayer(amt, from) {
  if (player.iframes > 0 || player.dead) return;
  player.hp -= amt; player.iframes = 0.7; player.flash = 0.25;
  vignA = 1; shake(0.5); hitstop(0.05); sfx('hurt'); vibrate(60);
  if (from) { const d = new THREE.Vector3().subVectors(player.pos, from).setY(0).normalize(); player.vel.addScaledVector(d, 10); }
  P.burst(player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 30, 8, PAL.blood, 0.4, 0.5);
  if (player.hp <= 0) {
    player.hp = 0; player.dead = true; state.mode = 'over';
    juice.slowmo = 1.5;
    explode(player.pos, 3, 0, PAL.arcane, 1.2);
    wizard.visible = false;
    setTimeout(() => {
      document.getElementById('overStats').innerHTML = `<b>${state.kills}</b> creatures returned to the mist`;
      document.getElementById('over').classList.remove('hidden');
    }, 1400);
  }
}

// =====================================================================
//  HUD
// =====================================================================
function svgIcon(k) { const s = SPELLS[k]; return `<svg viewBox="0 0 26 26"><path d="${s.icon}" stroke="${s.glow}" style="filter:drop-shadow(0 0 3px ${s.glow})"/><path d="${s.icon}" stroke="${s.color}" stroke-width="1.4"/></svg>`; }
function legendHTML() { return Object.keys(SPELLS).map(k => `<div class="sp${SPELLS[k].ult ? ' ult' : ''}" data-k="${k}">${SPELLS[k].ult ? '<i class="fill"></i>' : ''}${svgIcon(k)}${SPELLS[k].ult ? 'ULT' : SPELLS[k].label.split(' ').pop()}<b>${SPELLS[k].ult ? 'spiral' : SPELLS[k].cost}</b></div>`).join(''); }
document.getElementById('legend').innerHTML = legendHTML();
document.getElementById('startLegend').innerHTML = legendHTML();
const legendEls = [...document.querySelectorAll('#legend .sp')];
const hpBar = document.querySelector('#hp > i'), mpBar = document.querySelector('#mp > i');
const scoreEl = document.getElementById('score'), comboEl = document.getElementById('combo');
if (!isTouch) document.getElementById('movehint').textContent = 'WASD MOVE · DRAG MOUSE TO CAST';

// ---- saving (local storage): position, health, story flags, terrain damage, broken props
const SAVE_KEY = 'runecaster-save-v1';
function saveGame() {
  if (state.mode === 'title' || player.dead) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      v: 1, ws: WS, pos: state.indoor ? [state.outside.x, state.outside.z] : [player.pos.x, player.pos.z], hp: player.hp, ult: player.ult, kills: state.kills, flags,
      terrain: world.serialize(), props: props.serialize(),
    }));
  } catch (err) { /* storage full or unavailable: keep playing */ }
}
function loadGame() {
  let d; try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { d = null; }
  if (!d || d.v !== 1) return false;
  Object.assign(flags, d.flags || {});
  if (flags.intro && !flags.quests?.glimmer) { (flags.quests ||= {}).glimmer = flags.emberRoad ? 20 : 10; flags.tracked ||= 'glimmer'; } // older saves
  if (flags.intro && !flags.quests?.lantern) flags.quests.lantern = 10; // older saves
  if (flags.emberRoad) learnSpell('fireball', true); if (flags.emberLava) learnSpell('nova', true); if (flags.kindle) learnSpell('ult', true); // older saves
  village.setTier(flags.corruption || 0); applyCorruptionLook();
  for (const id of Object.keys(flags.nudge || {})) setTimeout(() => nudge(id), 0);
  if (flags.lanternNight && !flags.quests?.missing) flags.quests.missing = 10; // saves from before Act 1 had an ending
  const lv = flags.level || 1; player.maxHp = 100 + LEVEL_HP * (lv - 1); player.maxMp = 100 + LEVEL_MP * (lv - 1);
  // and everything found along the way that made him a bit bigger
  player.maxHp += 10 * (!!flags.recipe + !!flags.stonesTouched); player.maxMp += 10 * ((flags.wicks || 0) + !!flags.chapelDone + !!flags.brambleRead);
  if (flags.lanternNight) village.hangLanterns();
  if (flags.emberRoad) { oldRoad.progress = ROAD_LENGTH; emberArea.grow = 1; shard.g.visible = false; world.redrawMask(); }
  if (d.ws !== WS) { d.terrain = null; d.props = null; d.pos = [GEO.home.x, GEO.home.z + 3]; } // saved before the world was stretched: start at home, fresh ground
  world.restore(d.terrain); props.restore(d.props);
  player.pos.set(d.pos[0], 0, d.pos[1]); player.pos.y = groundAt(player.pos.x, player.pos.z);
  player.hp = Math.max(30, d.hp | 0); player.ult = d.ult || 0; state.kills = d.kills || 0;
  camTarget.copy(player.pos); world.stream(player.pos.x, player.pos.z, true);
  return true;
}
let saveT = 0, storyT = 0;
addEventListener('pagehide', saveGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
const hasSave = !!localStorage.getItem(SAVE_KEY);
if (hasSave) { document.getElementById('goText').textContent = 'TAP TO CONTINUE'; document.getElementById('newGame').classList.remove('hidden'); }
function beginPlay(fresh) {
  audio()?.resume?.();
  document.getElementById('start').classList.add('hidden');
  const loaded = !fresh && loadGame();
  state.mode = 'play'; state.spawnT = 3;
  village.cat.pos.set(player.pos.x - 1.5, 0, player.pos.z + 1);
  if (!flags.intro) { const R = interiors.rooms.mote; placeIndoors('mote', R.wake, Math.PI / 2); } // a new game starts at home, just up
  storyT = flags.intro ? 0 : 2.6;
  if (flags.intro && flags.introOut !== false) banner(loaded ? 'WELCOME BACK<small>the mist hasn\'t moved. probably.</small>' : 'BRAMBLEFORD<small>the air smells of rain and old smoke</small>', 3);
}
document.getElementById('newGame').addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  localStorage.removeItem(SAVE_KEY); beginPlay(true);
});
document.getElementById('start').addEventListener('pointerdown', e => { e.preventDefault(); beginPlay(false); });
document.getElementById('over').addEventListener('pointerdown', e => { e.preventDefault(); document.getElementById('over').classList.add('hidden'); respawn(); });

// =====================================================================
//  RESIZE
// =====================================================================
let camDist = 15;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr);
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  camDist = w / h < 1 ? 22 : 16;
  overlay.width = w * Math.min(devicePixelRatio, 1.5); overlay.height = h * Math.min(devicePixelRatio, 1.5); overlayClean = false;
  octx.setTransform(overlay.width / w, 0, 0, overlay.height / h, 0, 0);
  P.mat.uniforms.uScale.value = (h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  mist.mat.uniforms.uScale.value = P.mat.uniforms.uScale.value;
}
addEventListener('resize', resize); resize();

// =====================================================================
//  UPDATE
// =====================================================================
const clock = new THREE.Clock();
const perf = { on: false, frames: [] };
let time = 0;
// ---- weather: wind that tugs at the hat, rain that soaks it, ash over Ember Hollow
const weather = createWeather({
  scene, P, groundAt, getAudio: () => actx, noiseBuf,
  onThunder: (near) => { hemi.intensity = near ? 4 : 2.4; if (near) { screenFlash('rgba(220,225,255,1)', 0.25); juice.shake = Math.max(juice.shake, 0.4); } },
});
const ROBE_DRY = new THREE.Color(0x4f55e0), ROBE_WET = new THREE.Color(0x2c2f8a), WX_FOG = new THREE.Color(0x3a4256), WX_BG = new THREE.Color(0x2a3040), WX_ASH = new THREE.Color(0x4a3634);
const lookFog = new THREE.Color(0x3a3062), lookBg = new THREE.Color(0x2b2452), DUSK = new THREE.Color(0x120e2a);
const camTarget = new THREE.Vector3();
let shadowT = 0;
const ORB_IDLE = new THREE.Color(2, 3.5, 8);
const want = new THREE.Vector3();
const toPlayer = new THREE.Vector3();

function update(dtReal) {
  // time scaling: hitstop + slow motion
  let ts = 1;
  juice.hitstopCd -= dtReal;
  if (juice.hitstop > 0) { juice.hitstop -= dtReal; ts = 0.06; }
  if (juice.slowmo > 0) { juice.slowmo -= dtReal; ts = Math.min(ts, 0.35); }
  juice.timeScale += (ts - juice.timeScale) * Math.min(1, dtReal * 20);
  if (ts < 0.1) juice.timeScale = ts;
  const dt = (state.mode === 'book' || state.mode === 'journal' || state.mode === 'map' || state.mode === 'card') ? 0 : dtReal * juice.timeScale; // the book and journal pause the world
  time += dt;

  // ---- player movement
  if (!player.dead && state.mode === 'play') {
    let mx = joy.dx, mz = joy.dy;
    if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
    const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    // screen-relative, using the camera's turn from when the stick went down, so a swinging camera never bends your path
    if (m < 0.05) cine.inYaw = cine.yaw;
    { const c = Math.cos(cine.inYaw), sn = Math.sin(cine.inYaw), ax = mx * c + mz * sn; mz = -mx * sn + mz * c; mx = ax; }
    const speed = 7.5;
    player.vel.x += (mx * speed - player.vel.x) * Math.min(1, dt * 12);
    player.vel.z += (mz * speed - player.vel.z) * Math.min(1, dt * 12);
    const ox = player.pos.x, oz = player.pos.z;
    player.pos.addScaledVector(player.vel, dt);
    if (state.indoor) { // inside a house: walls and furniture; out through the front door
      if (interiors.collide(interiors.rooms[state.indoor], player.pos, 0.45)) exitRoom();
      player.pos.y = 0;
    } else {
      // the mist: forgotten land can't be walked on (slide along the shore)
      if (world.knownAt(player.pos.x, player.pos.z) < 0.6) {
        if (world.knownAt(player.pos.x, oz) >= 0.6) player.pos.z = oz;
        else if (world.knownAt(ox, player.pos.z) >= 0.6) player.pos.x = ox;
        else { player.pos.x = ox; player.pos.z = oz; }
      }
      props.collide(player.pos, 0.45);
      village.collide(player.pos, 0.45);
      ember.block(player.pos, ox, oz); road.block(player.pos, ox, oz);
      player.pos.y = Math.max(groundAt(player.pos.x, player.pos.z), village.iceAt(player.pos.x, player.pos.z), road.deckAt(player.pos.x, player.pos.z));
    }
    if (m > 0.15 && player.castAnim <= 0) player.facing = Math.atan2(mx, mz);
    player.mp = Math.min(player.maxMp, player.mp + dt * 13);
    state.calmT = enemies.some(e => !e.dead && e.aggro) ? 0 : state.calmT + dt;
    player.hp = Math.min(player.maxHp, player.hp + dt * (state.calmT > 4 ? 6 : 0.8)); // heal up between fights
  }
  player.iframes -= dt; player.castAnim -= dt; player.flash -= dt;

  // wizard animation
  wizard.position.copy(player.pos);
  const moving = Math.min(1, player.vel.length() / 7.5);
  W.step += dt * 13 * moving;
  const hop = Math.abs(Math.sin(W.step)) * moving;
  wizard.position.y = player.pos.y + hop * 0.16;
  let dRot = player.facing - wizard.rotation.y;
  dRot = Math.atan2(Math.sin(dRot), Math.cos(dRot));
  wizard.rotation.y += dRot * Math.min(1, dt * 14);
  wizard.rotation.z = -player.vel.x * 0.01; wizard.rotation.x = player.vel.z * 0.01;
  const ca = Math.max(0, player.castAnim) / 0.35;
  // squash & stretch: breathe when idle, squish on landing, stretch on cast
  const land = (1 - hop) * moving, breathe = Math.sin(time * 2.6) * 0.025 * (1 - moving);
  const sq = breathe - land * 0.09 + hop * 0.05 + Math.min(1, ca) * 0.08;
  W.rig.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
  W.head.position.y = 1.36 + Math.sin(time * 2.6 - 0.6) * 0.02 * (1 - moving);
  W.head.rotation.z = Math.sin(W.step * 0.5) * 0.06 * moving;
  // little steps
  W.feet[0].position.z = 0.08 + Math.sin(W.step) * 0.16 * moving; W.feet[1].position.z = 0.08 - Math.sin(W.step) * 0.16 * moving;
  W.feet[0].position.y = 0.07 + Math.max(0, Math.sin(W.step)) * 0.08 * moving; W.feet[1].position.y = 0.07 + Math.max(0, -Math.sin(W.step)) * 0.08 * moving;
  W.hands[0].position.z = 0.12 - Math.sin(W.step) * 0.1 * moving;
  W.hands[1].position.z = 0.12 + ca * 0.4; W.hands[1].position.y = 0.5 + ca * 0.2 + hop * 0.03; // wand hand
  // floppy hat + scarf: a spring that lags behind the body's motion
  const cy = Math.cos(wizard.rotation.y), sy = Math.sin(wizard.rotation.y);
  const lvx = player.vel.x * cy - player.vel.z * sy, lvz = player.vel.x * sy + player.vel.z * cy;
  // the air moving past him is the wind minus his own run; the hat leans with it and flutters in the gusts
  const outdoors = !state.indoor, wS = outdoors ? weather.windS : 0, wet = weather.wet;
  const wwx = weather.wind.x * wS * 11, wwz = weather.wind.y * wS * 11;
  const lwx = wwx * cy - wwz * sy, lwz = wwx * sy + wwz * cy;
  const flut = wS * wS * 0.09, gust = outdoors ? weather.gust : 0;
  const tx = (lwz - lvz) * 0.05 * (1 - wet * 0.6) - hop * 0.15 + Math.sin(time * 13.7) * flut, tz = (lvx + lwx) * 0.05 * (1 - wet * 0.6) + Math.sin(time * 11.3 + 1) * flut;
  const stiff = 70 * (1 - wet * 0.55); // a soaked hat is heavy and slow
  W.hatV.x += ((tx - W.hatX.x) * stiff - W.hatV.x * 7) * dt; W.hatV.y += ((tz - W.hatX.y) * stiff - W.hatV.y * 7) * dt;
  W.hatX.x += W.hatV.x * dt; W.hatX.y += W.hatV.y * dt;
  const idleSway = 1 - wet * 0.8;
  bendHat(-1.15 - wet * 1.05 + W.hatX.x * 3.2 + Math.sin(time * 2) * 0.06 * idleSway, W.hatX.y * 3.2 + wet * 0.85 + Math.sin(time * 1.7) * 0.06 * idleSway); // soaked, it flops over to one side
  // a big gust tries to take the hat: it lifts and tips, and he clamps it down with his free hand
  W.hatLift = (W.hatLift || 0) + ((gust * (1 - wet * 0.7)) - (W.hatLift || 0)) * Math.min(1, dt * (gust > (W.hatLift || 0) ? 9 : 4));
  const hl = W.hatLift, jig = Math.sin(time * 31) * 0.03 * hl;
  W.hat.position.y = 0.36 + hl * 0.16 - wet * 0.05 + jig; W.hat.position.z = -0.1 + hl * 0.05;
  W.hat.rotation.x = -0.32 + wet * 0.24 + Math.max(-0.4, Math.min(0.4, lwz * 0.03)) * hl + jig;
  W.hat.rotation.z = Math.max(-0.4, Math.min(0.4, -lwx * 0.03)) * hl;
  W.hat.scale.set(1 + wet * 0.06, 1 - wet * 0.14, 1 + wet * 0.06);
  W.holdHat = (W.holdHat || 0) + ((hl > 0.25 && player.castAnim <= 0 ? 1 : 0) - (W.holdHat || 0)) * Math.min(1, dt * 10);
  if (W.holdHat > 0.01) { const k = W.holdHat; W.hands[0].position.x = -0.46 + k * 0.2; W.hands[0].position.y = 0.5 + k * 1.28; W.hands[0].position.z = W.hands[0].position.z * (1 - k) + 0.12 * k; }
  else { W.hands[0].position.x = -0.46; W.hands[0].position.y = 0.5; }
  W.charm.rotation.y += dt * (2 + wS * 6);
  const scarfFlap = Math.sin(time * (6 + wS * 14)) * (0.08 * (0.3 + moving) + wS * 0.22) * (1 - wet * 0.6);
  W.scarfTail.rotation.x = -0.25 - (lvz - lwz) * 0.06 * (1 - wet * 0.5) + scarfFlap + wet * 0.25;
  W.scarfTail.rotation.z = (lvx + lwx) * 0.05 + Math.sin(time * 9.1) * wS * 0.12;
  robeMat.color.copy(ROBE_DRY).lerp(ROBE_WET, wet);
  // drips off the brim
  if (wet > 0.25 && outdoors && Math.random() < dt * wet * 7) {
    const a = Math.random() * 6.28; W.hat.getWorldPosition(tmpV);
    P.spawn(tmpV.x + Math.cos(a) * 0.95, tmpV.y - 0.05, tmpV.z + Math.sin(a) * 0.95, 0, -0.5, 0, 0.14, 0.19, 0.3, 0.06, 0.6, { grav: 18, drag: 0 });
  }
  W.staffStar.rotation.y += dt * (1.5 + ca * 12);
  // face: blink, happy ^ ^ after a wave, > < when hurt, "o" mouth when casting
  W.blinkT -= dt; W.happy -= dt;
  if (W.blinkT < -0.12) W.blinkT = 1.8 + Math.random() * 3;
  const blink = W.blinkT < 0 ? 0.1 : 1;
  const hurt = player.flash > 0 || player.dead, happy = W.happy > 0 && !hurt;
  for (let i = 0; i < 2; i++) {
    W.eyes[i].visible = !hurt && !happy; W.eyes[i].scale.y = blink * (1 - weather.wet * 0.3);
    W.arcs[i].visible = hurt || happy;
    W.arcs[i].rotation.z = hurt ? (i ? Math.PI / 2 : -Math.PI / 2) : 0;
  }
  W.mouthO.visible = ca > 0.05 || hurt; W.mouth.visible = !W.mouthO.visible;
  const staff = wizard.userData.staff;
  staff.rotation.x = -ca * 0.9 + Math.sin(time * 2) * 0.05;
  staff.position.z = 0.16 + ca * 0.4;
  staff.position.y = ca * 0.2 + hop * 0.03;
  if (player.flash > 0) robeMat.emissive.setRGB(1.5, 0, 0); else robeMat.emissive.copy(ROBE_EMI);
  wizard.visible = !player.dead && !(player.iframes > 0 && Math.sin(time * 60) > 0.3);
  orbMat.color.lerp(ORB_IDLE, Math.min(1, dt * 3));
  staffLight.intensity += ((player.dead ? 0 : 8 + Math.sin(time * 5) * 2) - staffLight.intensity) * Math.min(1, dt * 4);
  staffTip.getWorldPosition(staffLight.position); staffLight.position.y += 1.3; // above the tip so it lights the ground, not the face
  wizard.userData.sigil.rotation.z += dt;
  // ambient sparkle around the staff
  if (Math.random() < 0.5 && !player.dead) { const t = tipWorld(); P.spawn(t.x + (Math.random() - .5) * .4, t.y, t.z + (Math.random() - .5) * .4, 0, 0.8, 0, 0.8, 1.4, 4, 0.2, 0.6, { drag: 1 }); }

  // ---- world: regions, roaming monsters, the memory shard
  if ((state.mode === 'play' || state.mode === 'cutscene') && !state.indoor) {
    const reg = regionAt(player.pos.x, player.pos.z);
    if (reg !== state.region) {
      const R = REGIONS[reg]; state.region = reg; state.threat = R.threat;
      document.getElementById('wave').textContent = R.name;
      if (state.mode === 'play') { banner(`${R.name}<small>${R.sub}</small>`, 2.4); if (state.region0) cineEstablish(reg); }
      state.region0 = true;
      if (reg === 'ember' && quests.stage('glimmer') >= 20) quests.setStage('glimmer', 30);
    }
    if (state.mode === 'play' && !state.festival) spawnerUpdate(dt);
  }
  if (shard.g.visible) {
    shard.gem.rotation.y += dt * 1.5; shard.gem.position.y = 1.3 + Math.sin(time * 2) * 0.2;
    shard.ring.rotation.z -= dt; shard.ring.scale.setScalar(1.6 + Math.sin(time * 3) * 0.15);
    if (Math.random() < 0.3) P.spawn(shard.pos.x + (Math.random() - .5), shard.pos.y + 0.6, shard.pos.z + (Math.random() - .5), 0, 1.5, 0, 1.5, 1.2, 4, 0.25, 0.9, { drag: 1 });
    if (state.mode === 'play' && Math.hypot(player.pos.x - shard.pos.x, player.pos.z - shard.pos.z) < 2.2) revealEmberRoad();
  }
  updateReveal(dt); props.tick(time);
  village.update(dt, time);
  if ((shadowT -= dt) <= 0) { shadowT = 1; shadowPass(state.indoor ? interiors.rooms[state.indoor].scene : scene); }
  followSun(camTarget.x, camTarget.y, camTarget.z);
  ember.update(dt);
  road.update(dt, time);
  side.update(dt, time);
  wilds.update(dt, time);
  quests.update(dtReal);
  if (state.mode === 'play' && (storyT -= dt) <= 0 && !reveal) storyBeat();
  if (state.mode === 'play' && (saveT += dt) > 10) { saveT = 0; saveGame(); }
  // the waystones guide you along the old road only while that's the quest you're following;
  // any other tracked quest gets a beacon standing over where it wants you to go
  const roadGuide = reveal || (flags.tracked === 'glimmer' && quests.stage('glimmer') >= 20 && quests.stage('glimmer') < 40);
  roadStones.update(dt, oldRoad.progress, time, !!roadGuide);
  questBeacon.update(dt, time, roadGuide ? null : quests.trackedAt());
  mist.update(player.pos.x, player.pos.z);
  state.comboT -= dt; if (state.comboT <= 0) state.combo = 0;

  // ---- portals
  for (let i = portals.length - 1; i >= 0; i--) {
    const p = portals[i]; p.t += dt;
    const k = p.t / p.dur;
    p.mesh.scale.setScalar(p.s * Math.min(1, k * 2)); p.mesh.rotation.z += dt * 4;
    if (Math.random() < 0.7) { const a = Math.random() * 6.28; P.spawn(p.x + Math.cos(a) * p.s, groundAt(p.x, p.z) + 0.1, p.z + Math.sin(a) * p.s, 0, 3 + Math.random() * 3, 0, ...PAL.void[(Math.random() * 3) | 0], 0.3, 0.5, { drag: 1 }); }
    if (k >= 1) {
      POOL.ring.put(p.mesh); portals.splice(i, 1);
      if (state.mode === 'play') {
        const e = makeEnemy(p.type, p.x, p.z, { elite: p.elite });
        P.burst(e.pos, 40, 8, PAL.void, 0.4, 0.5, { up: 1.5 });
        shockwave(e.pos, 3, new THREE.Color(3, 0.5, 5), 0.3);
      }
    }
  }

  // ---- enemies
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) { enemies.splice(i, 1); continue; }
    if (e.burn > 0) { e.burn -= dt; e.burnT -= dt; if (e.burnT <= 0) { e.burnT = 0.5; riding = true; damage(e, 7, { noUlt: true, numColor: '#ff9a3a' }); riding = false; P.burst(tmpV.set(e.pos.x, e.pos.y + 0.8, e.pos.z), 10, 3, PAL.fire, 0.4, 0.4, { up: 2 }); if (e.dead) continue; } }
    if (e.boss) { e.hitCd -= dt; e.boss.tick(e, dt, time); continue; }
    e.spawnT = Math.min(1, e.spawnT + dt * 4);
    e.frozen -= dt; e.slow -= dt; e.flash -= dt; e.hitCd -= dt;
    const frozen = e.frozen > 0;
    e.shell.visible = frozen;
    const to = toPlayer.subVectors(player.pos, e.pos).setY(0);
    const dist = to.length(); to.normalize();
    let spd = e.speed * (frozen ? 0 : e.slow > 0 ? 0.4 : 1);
    want.copy(to);
    if (!e.aggro) { if (dist < 15 || e.hp < e.maxHp) e.aggro = true; }
    else if (dist > 45) e.aggro = false;
    if (!e.aggro) { // potter about near home
      e.wanderT -= dt;
      if (e.wanderT <= 0 || !e.wander) { e.wanderT = 2 + Math.random() * 3; e.wander = { x: e.home.x + (Math.random() - .5) * 10, z: e.home.z + (Math.random() - .5) * 10 }; }
      want.set(e.wander.x - e.pos.x, 0, e.wander.z - e.pos.z);
      const wl = want.length(); if (wl < 0.6) want.set(0, 0, 0); else want.multiplyScalar(0.35 / wl);
    }
    if (e.type === 'caster' && e.aggro) {
      if (dist < 9) want.negate(); else if (dist < 13) want.set(-to.z, 0, to.x).multiplyScalar(Math.sin(e.phase) > 0 ? 1 : -1);
      if (!frozen && state.mode === 'play') {
        e.shootT -= dt;
        const charge = Math.max(0, 1 - e.shootT / 0.6);
        e.mesh.userData.core.scale.setScalar(1 + charge * 1.5);
        if (e.shootT <= 0 && dist < 22) { e.shootT = 2.6 + Math.random() * 1.5; enemyShoot(e); }
      }
    }
    // separation
    for (const o of enemies) {
      if (o === e || o.dead) continue;
      const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d2 = dx * dx + dz * dz, rr = e.radius + o.radius;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); want.x += dx / d * 1.5 * (rr - d); want.z += dz / d * 1.5 * (rr - d); }
    }
    e.vel.multiplyScalar(Math.exp(-6 * dt)); // knockback decay
    const eox = e.pos.x, eoz = e.pos.z;
    e.pos.x += (want.x * spd + e.vel.x) * dt;
    e.pos.z += (want.z * spd + e.vel.z) * dt;
    if (world.knownAt(e.pos.x, e.pos.z) < 0.6) { e.pos.x = eox; e.pos.z = eoz; }
    village.collide(e.pos, e.radius);
    e.phase += dt;
    const gy = groundAt(e.pos.x, e.pos.z);
    e.pos.y = gy + e.T.y;
    if (!frozen) {
      if (e.aggro) e.mesh.rotation.y = Math.atan2(to.x, to.z); else if (want.lengthSq() > 0.01) e.mesh.rotation.y = Math.atan2(want.x, want.z);
      if (e.type === 'caster') e.pos.y += Math.sin(e.phase * 2) * 0.3;
      e.anim(e.phase, Math.min(1, want.length()));
    }
    // Molten ground burns anything standing in it
    const heatHere = terrain.heatAt(e.pos.x, e.pos.z);
    e.burnT -= dt;
    if (heatHere > 0.3 && e.burnT <= 0 && e.type !== 'caster' && !e.T.fireproof) {
      e.burnT = 0.4;
      damage(e, 45 * heatHere * 0.4, { numColor: '#ff7a3a', noUlt: true });
      P.burst(tmpV.set(e.pos.x, gy + 0.3, e.pos.z), 8, 4, PAL.fire, 0.35, 0.5, { up: 2, lift: 2 });
      if (e.dead) continue;
    }
    e.mesh.scale.setScalar(e.spawnT * e.size * (e.flash > 0 ? 1.15 : 1));
    if (e.mesh.userData.halo) e.mesh.userData.halo.rotation.z += dt * 2;
    if (e.flash > 0) e.mat.emissive.setRGB(3, 3, 3); else if (frozen) e.mat.emissive.setRGB(0.1, 0.4, 0.8); else e.mat.emissive.copy(e.baseEmi);
    // contact damage
    if (!frozen && dist < e.radius + 0.55 && e.hitCd <= 0 && state.mode === 'play') {
      hurtPlayer(e.T.dmg, e.pos); e.hitCd = 0.8;
      e.vel.addScaledVector(to, -8);
    }
  }

  // ---- projectiles
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.steer?.(dt);
    p.pos.addScaledVector(p.vel, dt);
    p.trail?.(dt);
    let done = false;
    if (p.enemy) {
      if (!player.dead && Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) < 0.8 && p.pos.y - player.pos.y < 2.5) {
        hurtPlayer(p.dmg, p.pos);
        P.burst(p.pos, 30, 8, PAL.toxic, 0.4, 0.4); done = true;
      }
    } else {
      for (const e of enemies) {
        if (e.dead) continue;
        if (p.pos.distanceTo(e.pos) < p.radius + e.radius) { if (p.onEnemy(e)) { done = true; break; } }
      }
    }
    if (!done && p.onGround && p.pos.y <= groundAt(p.pos.x, p.pos.z) + 0.2) { p.onGround(); done = true; }
    if (!done && p.life <= 0) { p.onExpire?.(); done = true; }
    if (!done && Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) > 70) done = true;
    if (done) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
    }
  }

  // ---- mesh fx
  for (let i = fxList.length - 1; i >= 0; i--) {
    const f = fxList[i]; f.dt = dt; f.t += dt;
    const k = Math.min(1, f.t / f.dur);
    f.update(f, k);
    if (k >= 1) {
      f.onEnd?.();
      if (f.mesh.userData.pool) f.mesh.userData.pool.put(f.mesh); else scene.remove(f.mesh);
      fxList.splice(i, 1);
    }
  }

  // ---- lights
  for (const l of lightPool) {
    if (l.userData.t > 0) { l.userData.t -= dt; l.intensity = l.userData.peak * Math.max(0, l.userData.t / l.userData.dur); }
    else l.intensity = 0;
  }
  weather.update(dt, { region: state.region || 'crater', indoor: !!state.indoor, cam: camera.position, player: player.pos, playing: state.mode === 'play' });
  state.dusk = (state.dusk || 0) + ((state.duskTo || 0) - (state.dusk || 0)) * Math.min(1, dt * 0.15);
  const dusk = state.dusk;
  hemi.intensity += ((1.0 - weather.gloom * 0.3) * (1 - dusk * 0.45) - hemi.intensity) * Math.min(1, dt * 6);
  moon.intensity = 2.2 * (1 - weather.gloom * 0.55) * (1 - dusk * 0.6);
  if (!state.indoor) world.update(dt, time, camTarget.x, camTarget.z); // stream terrain around what the camera looks at
  stars.position.set(camera.position.x, 0, camera.position.z);
  mistSea.position.x = camera.position.x; mistSea.position.z = camera.position.z;
  // ambient life: fireflies in the meadows, embers in Ember Hollow
  if (Math.random() < 0.8) {
    const a = Math.random() * 6.28, r = 3 + Math.random() * 26, x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
    if (world.knownAt(x, z) > 0.7) {
      if (regionAt(x, z) === 'ember') P.spawn(x, groundAt(x, z) + 0.1, z, (Math.random() - .5) * 0.5, 0.6 + Math.random(), (Math.random() - .5) * 0.5, 3, 0.8, 0.2, 0.12, 3, { drag: 0.2 });
      else P.spawn(x, groundAt(x, z) + 0.4 + Math.random() * 1.5, z, (Math.random() - .5) * 0.6, 0.15, (Math.random() - .5) * 0.6, 1.4, 1.8, 0.4, 0.13, 3.5, { drag: 0.5 });
    }
  }

  updateDebris(dt);
  P.update(dt);

  // ---- camera: a director. It leads where you're going, swings round behind long runs,
  // drops low and wide to explore, rises to frame a fight, pushes in and drifts when you
  // stand still, leans into turns, and opens new places with an establishing shot.
  const cl = Math.min(1, dtReal * 6);
  camFocus.hold -= dtReal;
  camFocus.w += ((camFocus.hold > 0 ? 1 : 0) - camFocus.w) * Math.min(1, dtReal * (camFocus.hold > 0 ? 3 : 1.2));
  const spd = Math.hypot(player.vel.x, player.vel.z), playing = state.mode === 'play' && !player.dead;
  cine.idleT = spd > 0.6 || !playing ? 0 : cine.idleT + dtReal;
  cine.runT = spd > 5 ? cine.runT + dtReal : 0;
  // the fight: aggro'd enemies close by pull the frame toward them and the lens up and back
  let fN = 0, fx2 = 0, fz2 = 0, fr = 0;
  for (const e of enemies) if (!e.dead && e.aggro && e.pos.distanceToSquared(player.pos) < 22 * 22) { fN++; fx2 += e.pos.x; fz2 += e.pos.z; }
  if (fN) { fx2 /= fN; fz2 /= fN; for (const e of enemies) if (!e.dead && e.aggro && e.pos.distanceToSquared(player.pos) < 22 * 22) fr = Math.max(fr, Math.hypot(e.pos.x - fx2, e.pos.z - fz2)); }
  cine.fight += ((fN ? 1 : 0) - cine.fight) * Math.min(1, dtReal * (fN ? 1.6 : 0.5));
  cine.idle += ((cine.idleT > 3.5 && !fN ? 1 : 0) - cine.idle) * Math.min(1, dtReal * (cine.idleT > 3.5 ? 0.35 : 2.5));
  cine.travel += ((spd > 4 && !fN ? 1 : 0) - cine.travel) * Math.min(1, dtReal * 0.8);
  // look-ahead: lead the way you're heading
  cine.lead.x += (player.vel.x * 0.42 - cine.lead.x) * Math.min(1, dtReal * 2);
  cine.lead.z += (player.vel.z * 0.42 - cine.lead.z) * Math.min(1, dtReal * 2);
  // turn: on a long run the camera eases round behind the direction of travel (only so far);
  // standing still, it drifts slowly round Mote
  // doors on the far side of a building: walk up to one and the camera comes slowly round to its
  // side so you can see it, then eases back once you leave. Only near the door, never in a fight.
  const door = playing && !fN && !state.indoor ? doorFacingAway() : null;
  if (door) {
    let d = door.yaw - cine.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    cine.yaw += d * Math.min(1, dtReal * 1.1);
  } else if (cine.runT > 1.2 && playing) {
    const dirYaw = Math.atan2(-player.vel.x, -player.vel.z); // the yaw that would put the camera behind
    let d = dirYaw - cine.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    const want = Math.max(-0.75, Math.min(0.75, cine.yaw + d * 0.5));
    cine.yaw += (want - cine.yaw) * Math.min(1, dtReal * 0.28);
  } else if (cine.idle > 0.05) {
    cine.drift += dtReal * 0.06 * cine.idle;
    cine.yaw += (Math.sin(cine.drift) * 0.5 - cine.yaw) * Math.min(1, dtReal * 0.3 * cine.idle);
  }
  // lean into turns (a little roll from sideways acceleration), and a touch when hurt
  const lat = (player.vel.x - cine.pv.x) * Math.cos(cine.yaw) - (player.vel.z - cine.pv.z) * Math.sin(cine.yaw);
  cine.pv.copy(player.vel);
  cine.roll += (Math.max(-0.05, Math.min(0.05, -lat * 0.04)) - cine.roll) * Math.min(1, dtReal * 3);
  // framing: where we look, how far, how steep
  let fx = player.pos.x + cine.lead.x, fz = player.pos.z + cine.lead.z, fy = player.pos.y, extra = 0;
  if (cine.fight > 0.001 && fN) { const k = cine.fight * 0.38; fx += (fx2 - fx) * k; fz += (fz2 - fz) * k; }
  if (camFocus.w > 0.001) { // frame the player and the event together, backing off as they separate
    const w = camFocus.w, dx = camFocus.p.x - fx, dz = camFocus.p.z - fz;
    const share = camFocus.full ? 1 : 0.5;
    fx += dx * share * w; fz += dz * share * w; fy += (camFocus.p.y - fy) * share * w;
    extra = camFocus.full ? w * (camFocus.zoom || 9) : w * Math.min(30, 4 + camFocus.h * 0.4 + Math.hypot(dx, dz * 1.4) * 0.72);
  }
  let elev = 0.85 - cine.travel * 0.2 - cine.idle * 0.3 + cine.fight * 0.12; // radians above the horizon
  extra += cine.fight * (3 + fr * 0.45) - cine.idle * 5 + cine.travel * 1.5;
  // the establishing shot: up high and wide over the new place, a slow pan, then back down
  let estW = 0;
  if (cine.est) {
    cine.est.t += dtReal;
    const T = cine.est.t, D = cine.est.dur;
    estW = T < 1.2 ? T / 1.2 : T > D - 1.4 ? Math.max(0, (D - T) / 1.4) : 1; estW = estW * estW * (3 - 2 * estW);
    if (fN || !playing || T >= D) { if (T >= D || cine.est.cut) cine.est = null; else { cine.est.cut = true; cine.est.t = Math.max(T, D - 1.4); } }
    if (cine.est) {
      fx += (cine.est.x - fx) * estW * 0.6; fz += (cine.est.z - fz) * estW * 0.6;
      extra += estW * 16; elev += estW * 0.12;
      cine.yaw += cine.est.pan * dtReal * estW;
    }
  }
  camTarget.x += (fx - camTarget.x) * cl; camTarget.z += (fz - camTarget.z) * cl;
  camTarget.y += (fy - camTarget.y) * cl * 0.6;
  const cd = (camDist + extra + (window.__game?.camZoom || 0)) * 1.09, lift = camFocus.w * camFocus.h * 0.3;
  cine.elev += (elev - cine.elev) * Math.min(1, dtReal * 1.5);
  scene.fog.density = 0.02 * camDist * 1.09 / cd * (1 + weather.gloom * 0.7); // thin the fog as the camera pulls back; rain closes it in
  { const wx = weather.ash > weather.rain ? WX_ASH : WX_FOG; scene.fog.color.copy(lookFog).lerp(wx, weather.gloom * 0.6); scene.background.copy(lookBg).lerp(WX_BG, weather.gloom * 0.6);
    if (state.dusk > 0.01) { scene.fog.color.lerp(DUSK, state.dusk * 0.55); scene.background.lerp(DUSK, state.dusk * 0.6); } }
  const ce = Math.cos(cine.elev), se = Math.sin(cine.elev), syw = Math.sin(cine.yaw), cyw = Math.cos(cine.yaw);
  camera.position.set(camTarget.x + syw * ce * cd, camTarget.y + se * cd, camTarget.z + cyw * ce * cd);
  // don't let a low camera dip into a hillside
  { const gh = groundAt(camera.position.x, camera.position.z) + 1.2; if (camera.position.y < gh) camera.position.y = gh; }
  juice.shake *= Math.exp(-dtReal * 7);
  const s = juice.shake * juice.shake * 0.9;
  camera.position.x += (Math.random() - .5) * s; camera.position.y += (Math.random() - .5) * s; camera.position.z += (Math.random() - .5) * s;
  // a low camera looks up a little, so you see the horizon and the sky
  const ahead = 1.5 + (0.85 - cine.elev) * 4;
  gLook.set(camTarget.x - syw * ahead, camTarget.y + 0.5 + lift + Math.max(0, 0.85 - cine.elev) * 3.2, camTarget.z - cyw * ahead);
  if (state.indoor) { // Pokémon-style: steep, from the front, following down the room
    const R = interiors.rooms[state.indoor], k = inCam.snap ? 1 : Math.min(1, dtReal * 4); inCam.snap = false;
    inCam.x += (player.pos.x * 0.55 - inCam.x) * k; inCam.z += (Math.min(player.pos.z - 0.6, R.D / 2 - 3.2) - inCam.z) * k;
    camera.position.set(inCam.x, 12.5, inCam.z + 5.6); gLook.set(inCam.x, 0, inCam.z - 2.6);
    cine.roll = 0;
  }
  if (village.sceneCam.update(dtReal, camera.position, gLook)) {
    camera.position.copy(village.sceneCam.pos); camera.lookAt(village.sceneCam.look);
    // a lens right up against Mote would be all hat: hide him for that shot
    const near = camera.position.distanceTo(tmpV.set(player.pos.x, player.pos.y + 1.6, player.pos.z)) < 2.3;
    if (near) wizard.visible = false;
  } else { camera.lookAt(gLook); camera.rotateZ(cine.roll + juice.shake * 0.01 * Math.sin(time * 37)); }
  juice.fovKick *= Math.exp(-dtReal * 5);
  const fov = 50 + juice.fovKick + cine.travel * 5 - cine.idle * 6 + estW * 6;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }

  // ---- dom juice (each write is skipped when the value hasn't changed: style writes force style recalcs)
  flashA *= Math.exp(-dtReal * 9); vignA *= Math.exp(-dtReal * 3);
  castnameA -= dtReal * 1.4; bannerT -= dtReal;
  css(flashEl, 'opacity', flashA < 0.005 ? '0' : flashA.toFixed(2));
  const vig = vignA + (player.hp < 30 && !player.dead ? 0.35 + Math.sin(time * 6) * 0.15 : 0);
  css(vignetteEl, 'opacity', vig < 0.005 ? '0' : vig.toFixed(2));
  css(castnameEl, 'opacity', Math.max(0, Math.min(1, castnameA * 2)).toFixed(2));
  css(castnameEl, 'transform', `scale(${(1 + Math.max(0, castnameA - 0.8) * 1.5).toFixed(2)})`);
  css(bannerEl, 'opacity', Math.max(0, Math.min(1, bannerT * 2)).toFixed(2));
  css(hpBar, 'transform', `scaleX(${(player.hp / player.maxHp).toFixed(3)})`);
  css(mpBar, 'transform', `scaleX(${(player.mp / player.maxMp).toFixed(3)})`);
  text(scoreEl, state.score);
  text(comboEl, state.combo >= 3 ? `×${state.combo} COMBO` : '');
  css(comboEl, 'opacity', state.combo >= 3 ? '1' : '0');
  for (const el of legendEls) {
    const known = knows(el.dataset.k); if (el._known !== known) { el._known = known; el.style.display = known ? '' : 'none'; }
    if (SPELLS[el.dataset.k].ult) {
      const fill = `${Math.floor(player.ult)}%`, ready = player.ult >= 100;
      if (el._fill !== fill) { el._fill = fill; el.style.setProperty('--fill', fill); }
      if (el._ready !== ready) { el._ready = ready; el.classList.toggle('ready', ready); }
      continue;
    }
    const off = player.mp < SPELLS[el.dataset.k].cost; if (el._off !== off) { el._off = off; el.classList.toggle('off', off); }
  }
}

function css(el, prop, v) { const c = el._css || (el._css = {}); if (c[prop] !== v) { c[prop] = v; el.style[prop] = v; } }
function text(el, v) { if (el._t !== v) { el._t = v; el.textContent = v; } }

function enemyShoot(e) {
  const from = e.pos.clone().add(new THREE.Vector3(0, 0, 0));
  const dir = new THREE.Vector3().subVectors(player.pos, from).setY(0).normalize();
  const orb = orbMats[e.species] || (orbMats[e.species] = new THREE.MeshBasicMaterial({ color: new THREE.Color(...(e.sp.shot || [0.8, 6, 1.4])) }));
  const mesh = new THREE.Mesh(sphereGeo, orb), pal = e.T.pal;
  mesh.scale.setScalar(0.3); mesh.position.copy(from);
  P.burst(mesh.position, 20, 5, pal, 0.35, 0.4);
  addProjectile({
    mesh, pos: mesh.position, vel: dir.multiplyScalar(10), life: 3.5, radius: 0.3, enemy: true, dmg: 12,
    trail() { const c = pal[(Math.random() * pal.length) | 0]; P.spawn(this.pos.x, this.pos.y, this.pos.z, (Math.random() - .5), (Math.random() - .5), (Math.random() - .5), c[0], c[1], c[2], 0.35, 0.35); },
  });
}

// =====================================================================
//  OVERLAY: rune strokes, joystick, damage numbers
// =====================================================================
function strokePath(pts) { octx.beginPath(); octx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) octx.lineTo(pts[i].x, pts[i].y); }
// Canvas shadowBlur is very slow on mobile GPUs; glow is faked with stacked translucent strokes.
const numV = new THREE.Vector3();
function glowStroke(pts, glow, core, wide, alpha = 1) {
  strokePath(pts);
  octx.strokeStyle = glow;
  octx.globalAlpha = 0.18 * alpha; octx.lineWidth = wide * 2.2; octx.stroke();
  octx.globalAlpha = 0.4 * alpha; octx.lineWidth = wide; octx.stroke();
  octx.globalAlpha = alpha; octx.strokeStyle = core; octx.lineWidth = 4; octx.stroke();
}
function drawOverlay(dtReal) {
  const idle = draw.id === null && !fading.length && joy.id === null && !numbers.length && !enemies.some(e => e.elite && !e.dead);
  if (idle && overlayClean) return;
  const w = innerWidth, h = innerHeight;
  octx.clearRect(0, 0, w, h);
  overlayClean = idle;
  if (idle) return;
  octx.lineCap = 'round'; octx.lineJoin = 'round';
  // live stroke
  if (draw.id !== null && draw.pts.length > 1) {
    glowStroke(draw.pts, '#a57dff', '#f2ecff', 14);
    const last = draw.pts[draw.pts.length - 1];
    octx.fillStyle = '#a57dff'; octx.globalAlpha = 0.35; octx.beginPath(); octx.arc(last.x, last.y, 14, 0, 7); octx.fill();
    octx.fillStyle = '#fff'; octx.globalAlpha = 1; octx.beginPath(); octx.arc(last.x, last.y, 6, 0, 7); octx.fill();
  }
  // fading strokes (cast ones flare & expand)
  for (let i = fading.length - 1; i >= 0; i--) {
    const f = fading[i]; f.t += dtReal;
    const k = f.t / (f.cast ? 0.5 : 0.35);
    if (k >= 1) { fading.splice(i, 1); continue; }
    if (f.cx === undefined) { let cx = 0, cy = 0; for (const p of f.pts) { cx += p.x; cy += p.y; } f.cx = cx / f.pts.length; f.cy = cy / f.pts.length; }
    const sc = f.cast ? 1 + k * 0.35 : 1;
    octx.save(); octx.translate(f.cx, f.cy); octx.scale(sc, sc); octx.translate(-f.cx, -f.cy);
    glowStroke(f.pts, f.glow, f.color, f.cast ? 22 * (1 - k) + 8 : 10, 1 - k);
    octx.restore();
  }
  octx.globalAlpha = 1;
  // joystick
  if (joy.id !== null) {
    octx.strokeStyle = 'rgba(180,150,255,.55)'; octx.lineWidth = 3;
    octx.beginPath(); octx.arc(joy.ox, joy.oy, joy.R, 0, 7); octx.stroke();
    octx.fillStyle = 'rgba(200,180,255,.35)';
    octx.beginPath(); octx.arc(joy.ox + joy.dx * joy.R, joy.oy + joy.dy * joy.R, 26, 0, 7); octx.fill();
  }
  // elite names and health
  octx.textAlign = 'center';
  for (const e of enemies) {
    if (!e.elite || e.dead) continue;
    numV.copy(e.pos); numV.y += e.radius * 1.9 + 0.6; numV.project(camera);
    if (numV.z > 1) continue;
    const x = (numV.x + 1) / 2 * w, y = (1 - numV.y) / 2 * h;
    octx.font = '800 13px system-ui, sans-serif'; octx.lineWidth = 3; octx.strokeStyle = 'rgba(0,0,0,.7)';
    const label = `${e.name} · ${ELITE_MODS[e.mod]}`;
    octx.strokeText(label, x, y - 8); octx.fillStyle = '#ffd36b'; octx.fillText(label, x, y - 8);
    octx.fillStyle = 'rgba(0,0,0,.55)'; octx.fillRect(x - 36, y - 2, 72, 6);
    octx.fillStyle = '#ffb02a'; octx.fillRect(x - 35, y - 1, 70 * Math.max(0, e.hp / e.maxHp), 4);
  }
  // damage numbers
  octx.textAlign = 'center'; octx.lineWidth = 4; octx.strokeStyle = 'rgba(0,0,0,.7)';
  for (let i = numbers.length - 1; i >= 0; i--) {
    const n = numbers[i]; n.t += dtReal;
    if (n.t > 0.8) { numbers.splice(i, 1); continue; }
    numV.copy(n.p); numV.y += n.t * 2.2; numV.project(camera);
    const x = (numV.x + 1) / 2 * w, y = (1 - numV.y) / 2 * h;
    const pop = n.t < 0.1 ? 1 + (0.1 - n.t) * 8 : 1;
    octx.globalAlpha = Math.min(1, (0.8 - n.t) * 4);
    octx.font = `900 ${Math.round((n.big ? 26 : 18) * pop)}px system-ui, sans-serif`;
    octx.strokeText(n.v, x, y);
    octx.fillStyle = n.c; octx.fillText(n.v, x, y);
  }
  octx.globalAlpha = 1;
}

// =====================================================================
//  LOOP
// =====================================================================
function frame() {
  const dtReal = Math.min(0.05, clock.getDelta());
  const t0 = performance.now();
  update(dtReal);
  const t1 = performance.now();
  composer.render();
  const t2 = performance.now();
  drawOverlay(dtReal);
  const t3 = performance.now();
  if (perf.on) perf.frames.push({ u: t1 - t0, r: t2 - t1, o: t3 - t2, tot: t3 - t0 });
  adaptResolution(dtReal);
  requestAnimationFrame(frame);
}
// If the device can't hold ~45fps over two seconds of play, drop render resolution a notch.
const adapt = { t: 0, frames: 0 };
function adaptResolution(dtReal) {
  if (state.mode !== 'play' || document.hidden) { adapt.t = adapt.frames = 0; return; }
  adapt.t += dtReal; adapt.frames++;
  if (adapt.t < 2) return;
  const fps = adapt.frames / adapt.t;
  adapt.t = adapt.frames = 0;
  if (fps < 45 && dpr > 0.75) { dpr = Math.max(0.75, dpr - 0.25); resize(); }
}

// Warm-up: give every pool some instances and render them once (hidden behind the
// title screen) so all shaders compile at load instead of mid-fight on first cast.
function prewarm() {
  const take = [['ring', 24], ['ringThick', 3], ['sphere', 16], ['spike', 48], ['bolt', 12]]
    .map(([k, n]) => [k, Array.from({ length: n }, () => POOL[k].get())]);
  for (const [k, sp] of Object.entries(SPECIES)) if (sp.shot) orbMats[k] = new THREE.MeshBasicMaterial({ color: new THREE.Color(...sp.shot) });
  const extras = [MAT.boltCore, MAT.boltHalo, MAT.fireCore, MAT.fireShell, MAT.aura, MAT.orb, ...Object.values(orbMats)].map(m => new THREE.Mesh(sphereGeo, m));
  extras.push(new THREE.Mesh(rockGeo, MAT.rock), new THREE.Mesh(sphereGeo, iceMat), new THREE.Mesh(magmaGeo, magmaMat), new THREE.Mesh(sphereGeo, MAT.void));
  debrisMesh.count = 1; debrisMesh.setMatrixAt(0, new THREE.Matrix4().makeScale(0.001, 0.001, 0.001));
  for (const m of extras) scene.add(m);
  const all = [...take.flatMap(([, a]) => a), ...extras];
  // frustumCulled off for this one frame: culled objects would skip compilation
  for (const m of all) { m.position.set(0, 1, 0); m.scale.setScalar(0.001); m.traverse(o => { o.userData.fc = o.frustumCulled; o.frustumCulled = false; }); }
  for (const [, arr] of take) for (const g of arr) if (g.isGroup) for (const l of g.children) l.geometry.setDrawRange(0, 2);
  composer.render(); // real render path, so render-target shader variants compile too
  debrisMesh.count = 0;
  for (const m of all) m.traverse(o => { o.frustumCulled = o.userData.fc; });
  for (const [k, arr] of take) for (const m of arr) POOL[k].put(m);
  for (const m of extras) scene.remove(m);
}
player.pos.set(GEO.home.x, groundAt(GEO.home.x, GEO.home.z), GEO.home.z);
prewarm();
bendHat(-1.15, 0); village.makePortraits();
camTarget.copy(player.pos);
requestAnimationFrame(frame);

// Debug / test hook
window.__game = { camera, cine, DOORS, startLanternNight: () => startLanternNight(), W, wizard, weather, toScreen: (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, perf, state, player, enemies, terrain, world, flags, shard, GEO, props, village, quests, ember, road, side, wilds, tracer, book, wmap, damage: (e, a) => damage(e, a), setCorruption, saveGame, cast: (k, x, z) => (k === 'bolt' ? castBolt(new THREE.Vector3(x ?? player.pos.x, 0, z ?? player.pos.z - 12)) : CASTS[k]()), spawn: (t, x, z, o) => makeEnemy(t, x, z, o), stroke: (pts) => { draw.pts = pts; finishStroke(false); } };
