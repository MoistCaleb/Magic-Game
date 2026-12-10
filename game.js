import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { recognize } from './recognizer.js';

// =====================================================================
//  CONFIG
// =====================================================================
const ARENA_R = 26;
const SPELLS = {
  bolt:     { label: 'ARCANE BOLT',     cost: 6,  color: '#8fd8ff', glow: '#3d7bff', icon: 'M4 22 L22 4' },
  fireball: { label: 'FIREBALL',        cost: 20, color: '#ffb347', glow: '#ff4500', icon: 'M3 5 L13 22 L23 5' },
  nova:     { label: 'FROST NOVA',      cost: 28, color: '#c9f6ff', glow: '#3fd7ff', icon: 'M13 3 A10 10 0 1 1 12.9 3' },
  chain:    { label: 'CHAIN LIGHTNING', cost: 32, color: '#f4eaff', glow: '#b05cff', icon: 'M4 4 L22 4 L4 22 L22 22' },
  meteor:   { label: 'METEOR STORM',    cost: 60, color: '#ff8c5a', glow: '#ff1e00', icon: 'M13 3 L23 21 L3 21 Z' },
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
const BG = new THREE.Color(0x06030d);
scene.background = BG.clone();
scene.fog = new THREE.FogExp2(0x06030d, 0.02);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.45, 0.82);
// On touch devices run bloom from a quarter-res source: it's a blur anyway, and its
// mip chain is the most expensive part of the frame on mobile GPUs.
if (isTouch) {
  const setSize = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => setSize(w / 2, h / 2);
  bloom.radius = 0.1; bloom.strength = 0.7; // lower-res mips spread wider; tighten to keep the same look
}
composer.addPass(bloom);
composer.addPass(new OutputPass());

const hemi = new THREE.HemisphereLight(0x7a66cc, 0x120818, 1.4);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xa9b8ff, 1.6);
moon.position.set(8, 20, 6);
scene.add(moon);

// Pool of point lights (fixed count avoids shader recompiles)
const lightPool = [];
for (let i = 0; i < 3; i++) { // every point light costs per-pixel on all lit surfaces
  const l = new THREE.PointLight(0xffffff, 0, 16, 2);
  l.userData = { t: 0, dur: 1, peak: 0 };
  scene.add(l); lightPool.push(l);
}
function flashLight(pos, color, intensity, dur, dist = 16) {
  let l = lightPool.find(l => l.userData.t <= 0) || lightPool.reduce((a, b) => (a.userData.t < b.userData.t ? a : b));
  l.position.copy(pos); l.position.y = Math.max(pos.y, 1.5);
  l.color.set(color); l.distance = dist;
  l.userData.t = dur; l.userData.dur = dur; l.userData.peak = intensity;
  l.intensity = intensity;
}

// =====================================================================
//  ARENA
// =====================================================================
function makeGroundTextures() {
  const S = 1024;
  const base = document.createElement('canvas'); base.width = base.height = S;
  const g = base.getContext('2d');
  g.fillStyle = '#1a1424'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) { // stone noise
    const v = 20 + Math.random() * 30;
    g.fillStyle = `rgba(${v},${v * 0.85},${v * 1.25},${Math.random() * 0.5})`;
    const s = 4 + Math.random() * 28;
    g.fillRect(Math.random() * S, Math.random() * S, s, s);
  }
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; // tile cracks
  for (let i = 0; i < 16; i++) {
    g.beginPath(); g.moveTo(Math.random() * S, Math.random() * S);
    for (let k = 0; k < 5; k++) g.lineTo(Math.random() * S, Math.random() * S);
    g.stroke();
  }
  const emi = document.createElement('canvas'); emi.width = emi.height = S;
  const e = emi.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  e.translate(S / 2, S / 2);
  e.strokeStyle = '#8a5bff'; e.shadowColor = '#b48bff'; e.shadowBlur = 12;
  const ring = (r, w) => { e.lineWidth = w; e.beginPath(); e.arc(0, 0, r, 0, Math.PI * 2); e.stroke(); };
  ring(490, 5); ring(470, 2); ring(300, 3); ring(285, 1.5); ring(90, 3);
  e.lineWidth = 2.5;
  for (let k = 0; k < 2; k++) { // two interlocking triangles
    e.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = -Math.PI / 2 + k * Math.PI + i * (Math.PI * 2 / 3);
      e[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 285, Math.sin(a) * 285);
    }
    e.stroke();
  }
  e.font = 'bold 26px serif'; e.fillStyle = '#a57dff'; e.textAlign = 'center';
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    e.save(); e.rotate(a); e.fillText(runes[i % runes.length], 0, -476); e.restore();
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    e.save(); e.rotate(a); e.fillText(runes[(i * 7) % runes.length], 0, -295 + 26); e.restore();
  }
  const t1 = new THREE.CanvasTexture(base); t1.colorSpace = THREE.SRGBColorSpace;
  const t2 = new THREE.CanvasTexture(emi); t2.colorSpace = THREE.SRGBColorSpace;
  t1.anisotropy = t2.anisotropy = 4;
  return [t1, t2];
}
const [groundMap, groundEmi] = makeGroundTextures();
const groundMat = new THREE.MeshStandardMaterial({ map: groundMap, emissiveMap: groundEmi, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.9, metalness: 0.1 });
const ground = new THREE.Mesh(new THREE.CircleGeometry(ARENA_R + 4, 96), groundMat);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const outer = new THREE.Mesh(new THREE.RingGeometry(ARENA_R + 4, 120, 64), new THREE.MeshStandardMaterial({ color: 0x0c0814, roughness: 1 }));
outer.rotation.x = -Math.PI / 2; outer.position.y = -0.01;
scene.add(outer);

// Pillars with floating crystals
const crystals = [];
{
  const pillarGeo = new THREE.CylinderGeometry(0.9, 1.2, 6, 6);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x2a2236, roughness: 0.85, flatShading: true });
  const crysGeo = new THREE.OctahedronGeometry(0.7, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(Math.cos(a) * (ARENA_R + 6), 3, Math.sin(a) * (ARENA_R + 6));
    scene.add(p);
    const c = new THREE.Mesh(crysGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.6, 3.2) }));
    c.position.copy(p.position); c.position.y = 7.4; c.scale.y = 1.6;
    c.userData.phase = Math.random() * 6;
    scene.add(c); crystals.push(c);
  }
}
// Stars
{
  const n = 600, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 80 + Math.random() * 60;
    pos.set([Math.cos(a) * r, 20 + Math.random() * 60, Math.sin(a) * r], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfaaff, size: 0.5, fog: false })));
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
      if (pos[k + 1] < 0.05) { pos[k + 1] = 0.05; vel[k + 1] *= -0.3; }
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
const radialTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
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
  glow: makePool(() => { const m = flat(new THREE.Mesh(circleGeo, addMat(new THREE.Color(3, 0.7, 0.1)))); m.material.map = radialTex; return m; }),
  scorch: makePool(() => flat(new THREE.Mesh(circleGeo, new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: radialTex, transparent: true, depthWrite: false })))),
  spike: makePool(() => new THREE.Mesh(spikeGeo, MAT.spike)),
};

function shockwave(pos, radius, color, dur = 0.45, y = 0.08, thick = 1) {
  const m = POOL[thick === 1 ? 'ring' : 'ringThick'].get();
  m.material.color.copy(color); m.position.set(pos.x, y, pos.z);
  addFx(m, dur, (fx, k) => { const e = 1 - Math.pow(1 - k, 3); m.scale.setScalar(0.2 + radius * e); m.material.opacity = 1 - k; });
}
function flashSphere(pos, radius, color, dur = 0.3) {
  const m = POOL.sphere.get();
  m.material.color.copy(color); m.position.copy(pos);
  addFx(m, dur, (fx, k) => { m.scale.setScalar(radius * (0.3 + 0.9 * Math.pow(k, 0.4))); m.material.opacity = (1 - k) * (1 - k); });
}
function scorch(pos, r) {
  const m = POOL.scorch.get(); m.position.set(pos.x, 0.02, pos.z); m.scale.setScalar(r);
  const glow = POOL.glow.get(); glow.position.set(pos.x, 0.03, pos.z);
  addFx(m, 4, (fx, k) => { m.material.opacity = 0.6 * (1 - k); });
  addFx(glow, 1.6, (fx, k) => { glow.material.opacity = 0.9 * (1 - k); glow.scale.setScalar(r * (0.7 - 0.3 * k)); });
}

// =====================================================================
//  SCREEN JUICE
// =====================================================================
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
    case 'wave': tone(220, 440, 0.6, 'triangle', 0.12); tone(330, 660, 0.7, 'sine', 0.08); break;
  }
}

// =====================================================================
//  WIZARD
// =====================================================================
const player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), facing: 0, hp: 100, maxHp: 100, mp: 100, maxMp: 100,
  iframes: 0, castAnim: 0, flash: 0, dead: false,
};
const wizard = new THREE.Group();
const staffTip = new THREE.Object3D();
let orbMat, staffLight, robeMat;
{
  robeMat = new THREE.MeshStandardMaterial({ color: 0x2b2a8c, roughness: 0.7, flatShading: true, emissive: 0x000000 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xd4b25a, roughness: 0.4, metalness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe8c6a6, roughness: 0.8 });
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.9, 8, 1, true), robeMat); robe.position.y = 0.95;
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 16), trim); belt.rotation.x = Math.PI / 2; belt.position.y = 1.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), skin); head.position.y = 2.05;
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.7, 8), new THREE.MeshStandardMaterial({ color: 0xeeeeff, roughness: 1 }));
  beard.position.set(0, 1.72, 0.2); beard.rotation.x = Math.PI + 0.25;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 16), robeMat); brim.position.y = 2.25;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.3, 10), robeMat); hat.position.set(0, 2.9, -0.08); hat.rotation.x = -0.25;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.1, 16), trim); band.position.y = 2.33;
  const eyeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 3, 6) });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), eyeM); e.position.set(0.11 * s, 2.1, 0.28); wizard.add(e); }
  const staff = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), new THREE.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 0.9 }));
  shaft.position.y = 1.3;
  orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 3.5, 8) });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), orbMat); orb.position.y = 2.75;
  const prongs = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 12, Math.PI * 1.4), trim); prongs.position.y = 2.72; prongs.rotation.z = Math.PI * 0.8;
  staffTip.position.y = 2.75;
  // The staff light lives in the scene, not under the wizard: hiding the wizard (hit flicker, death)
  // would otherwise drop it from the light count and force every lit shader to recompile.
  staffLight = new THREE.PointLight(0x6fb3ff, 8, 9, 2); scene.add(staffLight);
  staff.add(shaft, orb, prongs, staffTip);
  staff.position.set(0.62, 0, 0.15);
  wizard.userData.staff = staff;
  wizard.add(robe, belt, head, beard, brim, hat, band, staff);
  scene.add(wizard);
  // Glowing ground sigil under the wizard
  const sig = new THREE.Mesh(ringGeo, addMat(new THREE.Color(0.6, 0.9, 3), 0.6));
  sig.rotation.x = -Math.PI / 2; sig.position.y = 0.04; sig.scale.setScalar(1.1);
  wizard.add(sig); wizard.userData.sigil = sig;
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

function makeEnemy(type, x, z) {
  const T = TYPES[type];
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: T.color, roughness: 0.55, flatShading: true, emissive: 0x000000 });
  const body = new THREE.Mesh(geo[type], mat);
  g.add(body);
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...T.eye) });
  const r = T.radius;
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(geo.eye, eyeMat); e.position.set(0.22 * s * r / 0.6, 0.12 * r, 0.52 * r); e.scale.setScalar(r / 0.6); g.add(e);
    if (type !== 'caster') { const h = new THREE.Mesh(geo.horn, mat); h.position.set(0.35 * s * r / 0.6, 0.5 * r, 0); h.rotation.z = -0.5 * s; h.scale.setScalar(r / 0.6); g.add(h); }
  }
  if (type === 'caster') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 4, 1) }));
    core.position.z = 0.65; g.add(core); g.userData.core = core;
  }
  const shell = new THREE.Mesh(geo.shell, iceMat); shell.scale.setScalar(r * 1.45); shell.visible = false; g.add(shell);
  g.position.set(x, T.y, z);
  scene.add(g);
  const wave = state.wave;
  const e = {
    type, T, mesh: g, body, mat, shell, pos: g.position, vel: new THREE.Vector3(),
    hp: T.hp * (1 + 0.1 * (wave - 1)), maxHp: T.hp * (1 + 0.1 * (wave - 1)), radius: r,
    speed: T.speed * (1 + 0.025 * (wave - 1)), flash: 0, frozen: 0, slow: 0, dead: false, spawnT: 0,
    shootT: 2 + Math.random() * 2, phase: Math.random() * 10, hitCd: 0, baseEmi: new THREE.Color(T.color).multiplyScalar(0.25),
  };
  enemies.push(e);
  return e;
}

function spawnPortal(type) {
  let a, x, z, tries = 0;
  do {
    a = Math.random() * Math.PI * 2;
    const r = ARENA_R * (0.55 + Math.random() * 0.4);
    x = Math.cos(a) * r; z = Math.sin(a) * r; tries++;
  } while (Math.hypot(x - player.pos.x, z - player.pos.z) < 9 && tries < 20);
  const m = POOL.ring.get();
  m.material.color.setRGB(3, 0.4, 5); m.material.opacity = 0.9; m.scale.setScalar(0.01); m.position.set(x, 0.06, z);
  const s = TYPES[type].radius * 1.8;
  const p = { type, x, z, t: 0, dur: 0.9, mesh: m, s };
  portals.push(p);
}

function damage(e, amt, opts = {}) {
  if (e.dead) return;
  if (e.frozen > 0) amt *= 1.25; // shatter bonus
  e.hp -= amt; e.flash = 0.09;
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
  state.kills++;
  sfx('die');
}

// =====================================================================
//  PROJECTILES
// =====================================================================
const projectiles = [];
function addProjectile(o) { scene.add(o.mesh); projectiles.push(o); return o; }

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
  const land = player.pos.clone().addScaledVector(dir, dist).setY(0.3);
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
  mark.material.color.setRGB(1, 2, 5); mark.position.set(land.x, 0.06, land.z);
  addFx(mark, travel, (fx, k) => { mark.scale.setScalar(BOLT.popR * (1.6 - 0.9 * k)); mark.material.opacity = 0.35 + 0.5 * k; });
  const pop = (p) => {
    for (const e of enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < BOLT.popR + e.radius) damage(e, BOLT.popDmg, { knock: 6, from: p, numColor: '#9fdcff', pal: PAL.arcane });
    }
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
      shockwave(e.pos, 1.8, new THREE.Color(1, 2, 5), 0.25, e.pos.y);
      sfx('hit'); hitstop(0.025);
      if (this.hit.size >= BOLT.pierce) { pop(this.pos); return true; }
      return false;
    },
    onExpire() { pop(land); },
  });
  sfx('bolt');
}

function explode(pos, radius, dmg, pal, big = 1, numColor = '#ffb347') {
  const p = pos.clone(); p.y = Math.max(0.6, p.y);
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
  scorch(p, radius * 0.75);
  flashLight(p, 0xff6a1a, 75 * big, 0.5, 22);
  shake(0.55 * big); hitstop(0.07 * big); juice.fovKick = Math.max(juice.fovKick, 4 * big);
  screenFlash('rgba(255,140,40,1)', 0.12 * big);
  sfx('boom'); vibrate(40);
}

function castFireball() {
  const target = nearestEnemy(player.pos, 40);
  const dir = target ? tmpV.subVectors(target.pos, player.pos).setY(0).normalize().clone()
    : new THREE.Vector3(Math.sin(player.facing), 0, Math.cos(player.facing));
  faceTowards(dir);
  const start = tipWorld();
  const mesh = new THREE.Group();
  const core = new THREE.Mesh(sphereGeo, MAT.fireCore); core.scale.setScalar(0.38);
  const shellM = new THREE.Mesh(sphereGeo, MAT.fireShell); shellM.scale.setScalar(0.7);
  mesh.add(core, shellM); mesh.position.copy(start);
  P.burst(start, 50, 10, PAL.fire, 0.5, 0.4);
  flashLight(start, 0xff7a1a, 24, 0.25);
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
      const want = goal.sub(this.pos); want.y = (this.target && !this.target.dead) ? want.y : -this.pos.y + 0.6;
      want.normalize().multiplyScalar(Math.min(32, 8 + this.age * 45));
      this.vel.lerp(want, Math.min(1, dt * 6));
    },
    onEnemy() { explode(this.pos, 4, 60, PAL.fire, 1); return true; },
    onGround() { explode(this.pos, 4, 60, PAL.fire, 1); },
    onExpire() { explode(this.pos, 4, 60, PAL.fire, 1); },
  });
  sfx('fireball');
}

function castNova() {
  const c = player.pos.clone(); const R = 8.5;
  player.castAnim = 0.35;
  shockwave(c, R, new THREE.Color(2, 5, 8), 0.5, 0.1, 2);
  shockwave(c, R * 0.75, new THREE.Color(4, 7, 9), 0.4, 0.4);
  shockwave(c, R * 1.15, new THREE.Color(0.8, 2, 5), 0.7, 0.06);
  flashSphere(c.clone().setY(1), 2.6, new THREE.Color(0.6, 1.4, 2.4), 0.25);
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
      s.position.set(x, 0, z);
      s.rotation.set((Math.random() - .5) * 0.6, 0, (Math.random() - .5) * 0.6);
      const h = 0.6 + Math.random() * 0.8 - ring * 0.12, delay = ring * 0.07;
      addFx(s, 0.95 + delay, fx => {
        const tt = fx.t - delay;
        if (tt < 0) { s.visible = false; return; }
        s.visible = true;
        const up = Math.min(1, tt / 0.08);
        s.scale.set(1, Math.max(0.01, h * (1 - Math.pow(1 - up, 3))), 1);
        s.position.y = s.scale.y;
      }, () => {
        tmpV.set(x, 1, z);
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
  let cur = nearestEnemy(player.pos, 16);
  player.castAnim = 0.4;
  if (!cur) {
    // No target: call lightning down around yourself
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const p = player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 4, 0, Math.sin(a) * 4));
      lightningBolt(p.clone().setY(22), p, 0.35, 2.5);
      shockwave(p, 3, new THREE.Color(3, 2, 8), 0.3);
    }
  }
  let delay = 0, dmg = 40;
  while (cur && hit.size < 5) {
    hit.add(cur);
    const target = cur, src = from.clone(), d = dmg;
    setTimeout(() => {
      const to = target.pos.clone(); to.y = Math.max(0.8, to.y);
      lightningBolt(src, to, 0.4, 1.4);
      lightningBolt(to.clone().setY(24).add(new THREE.Vector3((Math.random() - .5) * 4, 0, (Math.random() - .5) * 4)), to, 0.35, 3); // sky strike
      flashSphere(to, 1.3, new THREE.Color(1.5, 1, 3), 0.18);
      shockwave(to, 3.4, new THREE.Color(1.2, 0.6, 3), 0.3);
      P.burst(to, 45, 14, PAL.bolt, 0.4, 0.4, { up: 1.2 });
      flashLight(to, 0xb48bff, 48, 0.25, 18);
      if (!target.dead) { damage(target, d, { knock: 4, from: src, numColor: '#e6d6ff', pal: PAL.bolt }); target.slow = Math.max(target.slow, 1); }
      shake(0.22); hitstop(0.035); vibrate(15);
    }, delay);
    from = cur.pos.clone(); from.y = Math.max(0.8, from.y);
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
      const goal = t.pos.clone().setY(0);
      goal.x += (Math.random() - .5) * 1.2; goal.z += (Math.random() - .5) * 1.2;
      const start = goal.clone().add(new THREE.Vector3(-9 + Math.random() * 4, 30, -12 + Math.random() * 4));
      const rock = new THREE.Group();
      const core = new THREE.Mesh(rockGeo, MAT.rock);
      const aura = new THREE.Mesh(sphereGeo, MAT.aura); aura.scale.setScalar(1.4);
      rock.add(core, aura); rock.position.copy(start);
      // Ground target marker
      const mark = POOL.ring.get();
      mark.material.color.setRGB(4, 0.6, 0.1); mark.position.set(goal.x, 0.07, goal.z);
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
        explode(goal, 3.2, 50, PAL.fire, 0.85, '#ff8c5a');
        // debris
        P.burst(goal.clone().setY(0.5), 30, 14, [[1.2, 0.5, 0.3], [2, 0.6, 0.2]], 0.35, 1.2, { up: 2.5, grav: 25, drag: 0.5 });
      });
    }, 120 + i * 110);
  });
  sfx('meteor');
}

const CASTS = { bolt: castBolt, fireball: castFireball, nova: castNova, chain: castChain, meteor: castMeteor };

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
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function screenToGround(x, y) {
  raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  const p = new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane, p) ? p : null;
}

function finishStroke(cancelled) {
  const pts = draw.pts;
  if (cancelled || pts.length < 2) return;
  const res = recognize(pts);
  if (!res) return; // tap
  if (res.name === 'fizzle') {
    fading.push({ pts, t: 0, color: '#776a99', glow: '#3a2e5a' });
    showCastName('fizzle…', '#9a8fbf', '#3a2e5a'); sfx('fizzle');
    P.burst(tipWorld(), 15, 3, [[0.6, 0.5, 0.9]], 0.3, 0.5, { up: 2 });
    return;
  }
  const spell = SPELLS[res.name];
  if (player.mp < spell.cost) {
    fading.push({ pts, t: 0, color: '#555', glow: '#222' });
    showCastName('NOT ENOUGH MANA', '#8aa0ff', '#2233aa'); sfx('fizzle');
    return;
  }
  player.mp -= spell.cost;
  fading.push({ pts, t: 0, color: spell.color, glow: spell.glow, cast: true });
  showCastName(spell.label, spell.color, spell.glow);
  orbMat.color.set(spell.glow).multiplyScalar(6);
  staffLight.color.set(spell.glow); staffLight.intensity = 60;
  if (res.name === 'bolt') {
    const a = screenToGround(pts[0].x, pts[0].y), b = screenToGround(pts[pts.length - 1].x, pts[pts.length - 1].y);
    const swipe = a && b ? b.clone().sub(a) : new THREE.Vector3(res.dir.x, 0, res.dir.y);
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
const state = { mode: 'title', wave: 0, queue: [], spawnT: 0, betweenT: 0, score: 0, kills: 0, combo: 0, comboT: 0 };
const bannerEl = document.getElementById('banner');
let bannerT = 0;
function banner(html, dur = 2) { bannerEl.innerHTML = html; bannerT = dur; }

function startWave(n) {
  state.wave = n;
  const q = [];
  const grunts = 4 + n * 2, casters = n >= 2 ? Math.floor((n - 1) * 1.3) : 0, brutes = n >= 3 ? Math.floor((n - 2) * 0.9) : 0;
  for (let i = 0; i < grunts; i++) q.push('grunt');
  for (let i = 0; i < casters; i++) q.push('caster');
  for (let i = 0; i < brutes; i++) q.push('brute');
  for (let i = q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [q[i], q[j]] = [q[j], q[i]]; }
  state.queue = q; state.spawnT = 1.2;
  banner(`WAVE ${n}<small>${n === 1 ? 'DRAW TO CAST' : 'THEY GROW STRONGER'}</small>`, 2.2);
  document.getElementById('wave').textContent = `WAVE ${n}`;
  sfx('wave');
}

function hurtPlayer(amt, from) {
  if (player.iframes > 0 || player.dead) return;
  player.hp -= amt; player.iframes = 0.7; player.flash = 0.25;
  vignA = 1; shake(0.5); hitstop(0.05); sfx('hurt'); vibrate(60);
  if (from) { const d = new THREE.Vector3().subVectors(player.pos, from).setY(0).normalize(); player.vel.addScaledVector(d, 10); }
  P.burst(player.pos.clone().setY(1.2), 30, 8, PAL.blood, 0.4, 0.5);
  if (player.hp <= 0) {
    player.hp = 0; player.dead = true; state.mode = 'over';
    juice.slowmo = 1.5;
    explode(player.pos, 3, 0, PAL.arcane, 1.2);
    wizard.visible = false;
    setTimeout(() => {
      document.getElementById('overStats').innerHTML = `Wave <b>${state.wave}</b> · <b>${state.kills}</b> kills · <b>${state.score}</b> points`;
      document.getElementById('over').classList.remove('hidden');
    }, 1400);
  }
}

// =====================================================================
//  HUD
// =====================================================================
function svgIcon(k) { const s = SPELLS[k]; return `<svg viewBox="0 0 26 26"><path d="${s.icon}" stroke="${s.glow}" style="filter:drop-shadow(0 0 3px ${s.glow})"/><path d="${s.icon}" stroke="${s.color}" stroke-width="1.4"/></svg>`; }
function legendHTML() { return Object.keys(SPELLS).map(k => `<div class="sp" data-k="${k}">${svgIcon(k)}${SPELLS[k].label.split(' ').pop()}<b>${SPELLS[k].cost}</b></div>`).join(''); }
document.getElementById('legend').innerHTML = legendHTML();
document.getElementById('startLegend').innerHTML = legendHTML();
const legendEls = [...document.querySelectorAll('#legend .sp')];
const hpBar = document.querySelector('#hp > i'), mpBar = document.querySelector('#mp > i');
const scoreEl = document.getElementById('score'), comboEl = document.getElementById('combo');
if (!isTouch) document.getElementById('movehint').textContent = 'WASD MOVE · DRAG MOUSE TO CAST';

document.getElementById('start').addEventListener('pointerdown', e => {
  e.preventDefault(); audio()?.resume?.();
  document.getElementById('start').classList.add('hidden');
  state.mode = 'play'; startWave(1);
});
document.getElementById('over').addEventListener('pointerdown', e => { e.preventDefault(); location.reload(); });

// =====================================================================
//  RESIZE
// =====================================================================
let camDist = 15;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr);
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  camDist = w / h < 1 ? 25 : 19;
  overlay.width = w * Math.min(devicePixelRatio, 1.5); overlay.height = h * Math.min(devicePixelRatio, 1.5); overlayClean = false;
  octx.setTransform(overlay.width / w, 0, 0, overlay.height / h, 0, 0);
  P.mat.uniforms.uScale.value = (h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
}
addEventListener('resize', resize); resize();

// =====================================================================
//  UPDATE
// =====================================================================
const clock = new THREE.Clock();
const perf = { on: false, frames: [] };
let time = 0;
const camTarget = new THREE.Vector3();
const ORB_IDLE = new THREE.Color(2, 3.5, 8);
const want = new THREE.Vector3();

function update(dtReal) {
  // time scaling: hitstop + slow motion
  let ts = 1;
  juice.hitstopCd -= dtReal;
  if (juice.hitstop > 0) { juice.hitstop -= dtReal; ts = 0.06; }
  if (juice.slowmo > 0) { juice.slowmo -= dtReal; ts = Math.min(ts, 0.35); }
  juice.timeScale += (ts - juice.timeScale) * Math.min(1, dtReal * 20);
  if (ts < 0.1) juice.timeScale = ts;
  const dt = dtReal * juice.timeScale;
  time += dt;

  // ---- player movement
  if (!player.dead && state.mode === 'play') {
    let mx = joy.dx, mz = joy.dy;
    if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
    const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    const speed = 7.5;
    player.vel.x += (mx * speed - player.vel.x) * Math.min(1, dt * 12);
    player.vel.z += (mz * speed - player.vel.z) * Math.min(1, dt * 12);
    player.pos.addScaledVector(player.vel, dt);
    const r = Math.hypot(player.pos.x, player.pos.z);
    if (r > ARENA_R) { player.pos.x *= ARENA_R / r; player.pos.z *= ARENA_R / r; }
    if (m > 0.15 && player.castAnim <= 0) player.facing = Math.atan2(mx, mz);
    player.mp = Math.min(player.maxMp, player.mp + dt * 13);
    player.hp = Math.min(player.maxHp, player.hp + dt * 0.8);
  }
  player.iframes -= dt; player.castAnim -= dt; player.flash -= dt;

  // wizard animation
  wizard.position.copy(player.pos);
  const moving = player.vel.length() / 7.5;
  wizard.position.y = Math.abs(Math.sin(time * 10)) * 0.12 * moving;
  let dRot = player.facing - wizard.rotation.y;
  dRot = Math.atan2(Math.sin(dRot), Math.cos(dRot));
  wizard.rotation.y += dRot * Math.min(1, dt * 14);
  wizard.rotation.z = -player.vel.x * 0.012; wizard.rotation.x = player.vel.z * 0.012;
  const staff = wizard.userData.staff;
  const ca = Math.max(0, player.castAnim) / 0.35;
  staff.rotation.x = -ca * 0.9 + Math.sin(time * 2) * 0.05;
  staff.position.z = 0.15 + ca * 0.4;
  robeMat.emissive.setRGB(player.flash > 0 ? 1.5 : 0, 0, 0);
  wizard.visible = !player.dead && !(player.iframes > 0 && Math.sin(time * 60) > 0.3);
  orbMat.color.lerp(ORB_IDLE, Math.min(1, dt * 3));
  staffLight.intensity += ((player.dead ? 0 : 8 + Math.sin(time * 5) * 2) - staffLight.intensity) * Math.min(1, dt * 4);
  staffTip.getWorldPosition(staffLight.position);
  wizard.userData.sigil.rotation.z += dt;
  // ambient sparkle around the staff
  if (Math.random() < 0.5 && !player.dead) { const t = tipWorld(); P.spawn(t.x + (Math.random() - .5) * .4, t.y, t.z + (Math.random() - .5) * .4, 0, 0.8, 0, 0.8, 1.4, 4, 0.2, 0.6, { drag: 1 }); }

  // ---- waves
  if (state.mode === 'play') {
    if (state.queue.length) {
      state.spawnT -= dt;
      if (state.spawnT <= 0) { spawnPortal(state.queue.shift()); state.spawnT = Math.max(0.35, 1.25 - state.wave * 0.08); }
    } else if (!enemies.length && !portals.length) {
      if (state.betweenT <= 0) { state.betweenT = 2.5; banner(`WAVE ${state.wave} CLEARED<small>+25 HEALTH</small>`, 2); player.hp = Math.min(player.maxHp, player.hp + 25); }
      state.betweenT -= dt;
      if (state.betweenT <= 0) startWave(state.wave + 1);
    }
  }
  state.comboT -= dt; if (state.comboT <= 0) state.combo = 0;

  // ---- portals
  for (let i = portals.length - 1; i >= 0; i--) {
    const p = portals[i]; p.t += dt;
    const k = p.t / p.dur;
    p.mesh.scale.setScalar(p.s * Math.min(1, k * 2)); p.mesh.rotation.z += dt * 4;
    if (Math.random() < 0.7) { const a = Math.random() * 6.28; P.spawn(p.x + Math.cos(a) * p.s, 0.1, p.z + Math.sin(a) * p.s, 0, 3 + Math.random() * 3, 0, ...PAL.void[(Math.random() * 3) | 0], 0.3, 0.5, { drag: 1 }); }
    if (k >= 1) {
      POOL.ring.put(p.mesh); portals.splice(i, 1);
      if (state.mode === 'play') {
        const e = makeEnemy(p.type, p.x, p.z);
        P.burst(e.pos, 40, 8, PAL.void, 0.4, 0.5, { up: 1.5 });
        shockwave(e.pos, 3, new THREE.Color(3, 0.5, 5), 0.3);
      }
    }
  }

  // ---- enemies
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) { enemies.splice(i, 1); continue; }
    e.spawnT = Math.min(1, e.spawnT + dt * 4);
    e.frozen -= dt; e.slow -= dt; e.flash -= dt; e.hitCd -= dt;
    const frozen = e.frozen > 0;
    e.shell.visible = frozen;
    const to = tmpV.subVectors(player.pos, e.pos).setY(0);
    const dist = to.length(); to.normalize();
    let spd = e.speed * (frozen ? 0 : e.slow > 0 ? 0.4 : 1);
    want.copy(to);
    if (e.type === 'caster') {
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
    e.pos.x += (want.x * spd + e.vel.x) * dt;
    e.pos.z += (want.z * spd + e.vel.z) * dt;
    const r = Math.hypot(e.pos.x, e.pos.z);
    if (r > ARENA_R + 2) { e.pos.x *= (ARENA_R + 2) / r; e.pos.z *= (ARENA_R + 2) / r; }
    e.phase += dt;
    if (!frozen) {
      e.mesh.rotation.y = Math.atan2(to.x, to.z);
      e.pos.y = e.T.y + (e.type === 'caster' ? Math.sin(e.phase * 2) * 0.3 : Math.abs(Math.sin(e.phase * 8)) * 0.15);
      e.body.rotation.x = e.type === 'caster' ? e.phase * 2 : Math.sin(e.phase * 8) * 0.15;
    }
    e.mesh.scale.setScalar(e.spawnT * (e.flash > 0 ? 1.15 : 1));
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
      if (!player.dead && Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) < 0.8 && p.pos.y < 2.5) {
        hurtPlayer(p.dmg, p.pos);
        P.burst(p.pos, 30, 8, PAL.toxic, 0.4, 0.4); done = true;
      }
    } else {
      for (const e of enemies) {
        if (e.dead) continue;
        if (p.pos.distanceTo(e.pos) < p.radius + e.radius) { if (p.onEnemy(e)) { done = true; break; } }
      }
    }
    if (!done && p.pos.y <= 0.2 && p.onGround) { p.onGround(); done = true; }
    if (!done && p.life <= 0) { p.onExpire?.(); done = true; }
    if (!done && Math.hypot(p.pos.x, p.pos.z) > ARENA_R + 12) done = true;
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
  hemi.intensity += (1.4 - hemi.intensity) * Math.min(1, dt * 6);
  groundMat.emissiveIntensity = 0.5 + Math.sin(time * 1.5) * 0.12;
  for (const c of crystals) { c.rotation.y += dt; c.position.y = 7.4 + Math.sin(time * 1.3 + c.userData.phase) * 0.35; }
  // ambient embers floating through the arena
  for (let i = 0; i < 2; i++) {
    const a = Math.random() * 6.28, r = Math.random() * ARENA_R;
    P.spawn(Math.cos(a) * r, 0.1, Math.sin(a) * r, (Math.random() - .5) * 0.5, 0.6 + Math.random(), (Math.random() - .5) * 0.5, 1.2, 0.5, 2.4, 0.12, 3, { drag: 0.2 });
  }

  P.update(dt);

  // ---- camera
  const cl = Math.min(1, dtReal * 6);
  camTarget.x += (player.pos.x - camTarget.x) * cl; camTarget.z += (player.pos.z - camTarget.z) * cl;
  camera.position.set(camTarget.x, camDist * 0.82, camTarget.z + camDist * 0.72);
  juice.shake *= Math.exp(-dtReal * 7);
  const s = juice.shake * juice.shake * 0.9;
  camera.position.x += (Math.random() - .5) * s; camera.position.y += (Math.random() - .5) * s; camera.position.z += (Math.random() - .5) * s;
  camera.lookAt(camTarget.x, 0.5, camTarget.z - 1.5);
  juice.fovKick *= Math.exp(-dtReal * 5);
  const fov = 50 + juice.fovKick;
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
  for (const el of legendEls) { const off = player.mp < SPELLS[el.dataset.k].cost; if (el._off !== off) { el._off = off; el.classList.toggle('off', off); } }
}

function css(el, prop, v) { const c = el._css || (el._css = {}); if (c[prop] !== v) { c[prop] = v; el.style[prop] = v; } }
function text(el, v) { if (el._t !== v) { el._t = v; el.textContent = v; } }

function enemyShoot(e) {
  const from = e.pos.clone().add(new THREE.Vector3(0, 0, 0));
  const dir = new THREE.Vector3().subVectors(player.pos, from).setY(0).normalize();
  const mesh = new THREE.Mesh(sphereGeo, MAT.orb);
  mesh.scale.setScalar(0.3); mesh.position.copy(from); mesh.position.y = 1.2;
  P.burst(mesh.position, 20, 5, PAL.toxic, 0.35, 0.4);
  addProjectile({
    mesh, pos: mesh.position, vel: dir.multiplyScalar(10), life: 3.5, radius: 0.3, enemy: true, dmg: 12,
    trail() { const c = PAL.toxic[(Math.random() * 3) | 0]; P.spawn(this.pos.x, this.pos.y, this.pos.z, (Math.random() - .5), (Math.random() - .5), (Math.random() - .5), c[0], c[1], c[2], 0.35, 0.35); },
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
  const idle = draw.id === null && !fading.length && joy.id === null && !numbers.length;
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
  const take = [['ring', 24], ['ringThick', 3], ['sphere', 16], ['glow', 12], ['scorch', 12], ['spike', 48], ['bolt', 12]]
    .map(([k, n]) => [k, Array.from({ length: n }, () => POOL[k].get())]);
  const extras = [MAT.boltCore, MAT.boltHalo, MAT.fireCore, MAT.fireShell, MAT.aura, MAT.orb].map(m => new THREE.Mesh(sphereGeo, m));
  extras.push(new THREE.Mesh(rockGeo, MAT.rock), new THREE.Mesh(sphereGeo, iceMat));
  for (const m of extras) scene.add(m);
  const all = [...take.flatMap(([, a]) => a), ...extras];
  // frustumCulled off for this one frame: culled objects would skip compilation
  for (const m of all) { m.position.set(0, 1, 0); m.scale.setScalar(0.001); m.traverse(o => { o.userData.fc = o.frustumCulled; o.frustumCulled = false; }); }
  for (const [, arr] of take) for (const g of arr) if (g.isGroup) for (const l of g.children) l.geometry.setDrawRange(0, 2);
  composer.render(); // real render path, so render-target shader variants compile too
  for (const m of all) m.traverse(o => { o.frustumCulled = o.userData.fc; });
  for (const [k, arr] of take) for (const m of arr) POOL[k].put(m);
  for (const m of extras) scene.remove(m);
}
prewarm();
camTarget.set(0, 0, 0);
requestAnimationFrame(frame);

// Debug / test hook
window.__game = { toScreen: (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, perf, state, player, enemies, cast: (k, x, z) => (k === 'bolt' ? castBolt(new THREE.Vector3(x ?? player.pos.x, 0, z ?? player.pos.z - 12)) : CASTS[k]()), spawn: (t, x, z) => makeEnemy(t, x, z) };
