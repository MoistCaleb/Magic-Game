// Weather: wind, rain, storms and ash, chosen per region from a few slow "moods".
// It owns the rain streaks, the wind lines, the ambient sound loops and lightning,
// and hands the rest of the game a few numbers to react to:
//   wind      unit vector the wind blows toward (x, z)
//   windS     strength now, gusts included (0 calm .. ~1.5 a hat-stealing gust)
//   gust      0..1 how close the current gust is to taking a hat
//   rain, ash 0..1
//   wet       0..1 how soaked Mote is (rises in the rain, dries off indoors)
//   gloom     0..1 how much the sky closes in (fog thicker and greyer, light lower)
import * as THREE from 'three';

const MOODS = {
  crater: [{ w: 3, wind: 0.25, rain: 0 }, { w: 2, wind: 0.5, rain: 0 }, { w: 1.2, wind: 0.35, rain: 0.55 }],
  road: [{ w: 3, wind: 0.85, rain: 0 }, { w: 2, wind: 1.05, rain: 0 }, { w: 1, wind: 0.9, rain: 0.7 }, { w: 1, wind: 0.5, rain: 0 }],
  wood: [{ w: 3, wind: 0.3, rain: 0.85 }, { w: 1.2, wind: 0.6, rain: 1, storm: 1 }, { w: 1, wind: 0.2, rain: 0.45 }],
  ember: [{ w: 1, wind: 0.5, ash: 1 }, { w: 1, wind: 0.8, ash: 0.65 }],
};
const RAIN_N = 1100, LINE_N = 36, BOX = 22, BOX_H = 18;

export function createWeather({ scene, P, groundAt, getAudio, noiseBuf, onThunder }) {
  const w = {
    wind: new THREE.Vector2(1, 0), windS: 0, gust: 0, rain: 0, ash: 0, wet: 0, gloom: 0, storm: 0,
    target: { wind: 0.3, rain: 0, ash: 0, storm: 0 }, mood: null, moodT: 0, region: null,
    angle: 0.6, t: 0, flashT: 0, thunderT: 8, forced: false,
  };

  // ---- rain: streaks that live in a box around the camera and wrap
  const rpos = new Float32Array(RAIN_N * 6), rseed = new Float32Array(RAIN_N * 3);
  for (let i = 0; i < RAIN_N; i++) { rseed[i * 3] = (Math.random() * 2 - 1) * BOX; rseed[i * 3 + 1] = Math.random() * BOX_H; rseed[i * 3 + 2] = (Math.random() * 2 - 1) * BOX; }
  const rgeo = new THREE.BufferGeometry(); rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3).setUsage(THREE.DynamicDrawUsage));
  const rmat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.62, 0.8), transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(rgeo, rmat); rain.frustumCulled = false; rain.renderOrder = 5; scene.add(rain);

  // ---- wind lines: long faint streaks that whip past on a strong wind
  const lpos = new Float32Array(LINE_N * 2 * 3), lcol = new Float32Array(LINE_N * 2 * 3);
  const lines = Array.from({ length: LINE_N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, len: 4 }));
  const lgeo = new THREE.BufferGeometry();
  lgeo.setAttribute('position', new THREE.BufferAttribute(lpos, 3).setUsage(THREE.DynamicDrawUsage));
  lgeo.setAttribute('color', new THREE.BufferAttribute(lcol, 3).setUsage(THREE.DynamicDrawUsage));
  const lmat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const wlines = new THREE.LineSegments(lgeo, lmat); wlines.frustumCulled = false; scene.add(wlines);

  // ---- sound: a wind loop and a rain loop, from the shared noise buffer
  let snd = null;
  function sound(ctx) {
    if (snd || !ctx || ctx.state !== 'running') return snd;
    const master = ctx.createGain(); master.gain.value = 1;
    const muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000;
    master.connect(muffle).connect(ctx.destination);
    const loop = (rate) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx); s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
    const ws = loop(0.73), wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.Q.value = 0.9; wf.frequency.value = 400;
    const wg = ctx.createGain(); wg.gain.value = 0; ws.connect(wf).connect(wg).connect(master);
    const rs = loop(1), rhp = ctx.createBiquadFilter(); rhp.type = 'highpass'; rhp.frequency.value = 1400;
    const rlp = ctx.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 7000;
    const rg = ctx.createGain(); rg.gain.value = 0; rs.connect(rhp).connect(rlp).connect(rg).connect(master);
    snd = { ctx, wf, wg, rg, muffle, master };
    return snd;
  }
  function thunder(ctx, near) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx); s.loop = true; s.playbackRate.value = 0.5;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(near ? 900 : 380, t); f.frequency.exponentialRampToValueAtTime(70, t + 3.5);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(near ? 0.9 : 0.45, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.8);
    s.connect(f).connect(g).connect(snd ? snd.muffle : ctx.destination); s.start(t); s.stop(t + 4);
  }

  function pickMood(region) {
    const list = MOODS[region] || MOODS.crater, tot = list.reduce((s, m) => s + m.w, 0);
    let r = Math.random() * tot, m = list[0];
    for (const x of list) { if ((r -= x.w) <= 0) { m = x; break; } }
    w.mood = m; w.moodT = 45 + Math.random() * 55;
    w.target.wind = m.wind; w.target.rain = m.rain || 0; w.target.ash = m.ash || 0; w.target.storm = m.storm || 0;
  }

  // smooth pseudo-random gusts: a few incommensurate sines, sharpened so gusts come in bursts
  const gustAt = (t) => { const a = Math.sin(t * 0.61) + Math.sin(t * 1.37 + 1.3) * 0.6 + Math.sin(t * 0.23 + 4.1) * 0.8 + Math.sin(t * 2.9) * 0.25; return Math.min(1, Math.max(0, (a + 0.7) / 2.9)) ** 1.6; };

  w.update = (dt, { region, indoor, cam, player, playing }) => {
    w.t += dt;
    if (!w.forced) {
      if (region !== w.region) { w.region = region; pickMood(region); }
      if ((w.moodT -= dt) <= 0) pickMood(region);
    }
    const ease = (cur, to, rate) => cur + (to - cur) * Math.min(1, dt * rate);
    w.rain = ease(w.rain, w.target.rain, 0.25); w.ash = ease(w.ash, w.target.ash, 0.3); w.storm = ease(w.storm, w.target.storm, 0.3);
    const base = ease(w.windBase ?? w.target.wind, w.target.wind, 0.3); w.windBase = base;
    w.angle += (Math.sin(w.t * 0.05) * 0.04 + Math.sin(w.t * 0.13 + 2) * 0.03) * dt * 3; // the wind veers slowly
    w.wind.set(Math.cos(w.angle), Math.sin(w.angle));
    const g = gustAt(w.t);
    w.windS = base * (0.55 + 0.95 * g);
    w.gust = Math.max(0, Math.min(1, (w.windS - 0.85) / 0.45));
    w.gloom = ease(w.gloom, Math.min(1, w.target.rain * 0.85 + w.target.storm * 0.25 + w.target.ash * 0.35), 0.3);
    // getting soaked, drying off
    if (indoor) w.wet = Math.max(0, w.wet - dt * 0.05);
    else if (w.rain > 0.15) w.wet = Math.min(1, w.wet + dt * w.rain * 0.07);
    else w.wet = Math.max(0, w.wet - dt * (0.012 + w.windS * 0.012));

    // ---- rain streaks
    const showRain = !indoor && w.rain > 0.02;
    rain.visible = showRain;
    if (showRain) {
      const fall = 26, vx = w.wind.x * w.windS * 9, vz = w.wind.y * w.windS * 9, L = 0.045;
      const cx = cam.x, cz = cam.z, cy = cam.y - 6;
      const n = Math.floor(RAIN_N * Math.min(1, w.rain * 1.1));
      for (let i = 0; i < RAIN_N; i++) {
        const k = i * 6;
        if (i >= n) { rpos[k] = rpos[k + 3] = 0; rpos[k + 1] = rpos[k + 4] = -999; rpos[k + 2] = rpos[k + 5] = 0; continue; }
        let sx = rseed[i * 3] + vx * dt, sy = rseed[i * 3 + 1] - fall * dt, sz = rseed[i * 3 + 2] + vz * dt;
        if (sy < 0) { sy += BOX_H; sx = (Math.random() * 2 - 1) * BOX; sz = (Math.random() * 2 - 1) * BOX; }
        if (sx > BOX) sx -= 2 * BOX; else if (sx < -BOX) sx += 2 * BOX;
        if (sz > BOX) sz -= 2 * BOX; else if (sz < -BOX) sz += 2 * BOX;
        rseed[i * 3] = sx; rseed[i * 3 + 1] = sy; rseed[i * 3 + 2] = sz;
        const x = cx + sx, y = cy + sy, z = cz + sz;
        rpos[k] = x; rpos[k + 1] = y; rpos[k + 2] = z;
        rpos[k + 3] = x - vx * L; rpos[k + 4] = y + fall * L; rpos[k + 5] = z - vz * L;
      }
      rgeo.attributes.position.needsUpdate = true;
      rmat.opacity = 0.18 + w.rain * 0.32;
      // splashes round Mote's feet
      const ns = w.rain * 26 * dt;
      for (let i = 0; i < ns || Math.random() < ns - i; i++) {
        if (i > 8) break;
        const a = Math.random() * 6.28, r = 1 + Math.random() * 13, x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
        P.spawn(x, groundAt(x, z) + 0.05, z, (Math.random() - .5) * 1.2, 1.6 + Math.random() * 1.4, (Math.random() - .5) * 1.2, 0.1, 0.13, 0.19, 0.06, 0.3, { grav: 14, drag: 1 });
      }
    }

    // ---- wind lines and things carried on the wind
    const showWind = !indoor && w.windS > 0.45;
    let anyLine = false;
    const lineK = Math.max(0, (w.windS - 0.45) / 0.6);
    for (let i = 0; i < LINE_N; i++) {
      const l = lines[i], k = i * 6;
      if (l.life <= 0 && showWind && Math.random() < dt * lineK * 1.2) {
        const side = (Math.random() * 2 - 1) * 16; // upwind of Mote, spread across the wind
        l.x = player.x - w.wind.x * 14 - w.wind.y * side; l.z = player.z - w.wind.y * 14 + w.wind.x * side;
        l.y = groundAt(l.x, l.z) + 0.6 + Math.random() * 3.5; l.max = l.life = 0.7 + Math.random() * 0.6; l.len = 3 + Math.random() * 4; l.ph = Math.random() * 6.28;
      }
      if (l.life > 0) {
        l.life -= dt; anyLine = true;
        const sp = 14 + w.windS * 14; l.x += w.wind.x * sp * dt; l.z += w.wind.y * sp * dt;
        const env = Math.sin(Math.PI * Math.max(0, l.life / l.max)), wob = Math.sin(w.t * 6 + l.ph) * 0.25, b = env * 0.16 * Math.min(1, lineK + 0.3);
        lpos[k] = l.x; lpos[k + 1] = l.y + wob; lpos[k + 2] = l.z;
        lpos[k + 3] = l.x - w.wind.x * l.len; lpos[k + 4] = l.y - wob * 0.5; lpos[k + 5] = l.z - w.wind.y * l.len;
        lcol[k] = lcol[k + 1] = lcol[k + 2] = b; lcol[k + 3] = lcol[k + 4] = lcol[k + 5] = 0;
      } else { lcol.fill(0, k, k + 6); }
    }
    wlines.visible = anyLine;
    if (anyLine) { lgeo.attributes.position.needsUpdate = true; lgeo.attributes.color.needsUpdate = true; }

    if (!indoor && playing) {
      // petals and leaves in the meadows, seed-fluff on the moor, ash in Ember Hollow
      const rate = (region === 'ember' ? 10 + w.ash * 30 : w.windS * (region === 'road' ? 14 : 9)) * dt;
      for (let i = 0; i < 6 && Math.random() < rate - i; i++) {
        const a = Math.random() * 6.28, r = 4 + Math.random() * 20;
        const x = player.x + Math.cos(a) * r - w.wind.x * 8, z = player.z + Math.sin(a) * r - w.wind.y * 8, y = groundAt(x, z) + 0.5 + Math.random() * 4;
        const sp = 2 + w.windS * 7;
        if (region === 'ember') {
          const ember = Math.random() < 0.25;
          if (ember) P.spawn(x, y, z, w.wind.x * sp * 0.6, 0.4 + Math.random(), w.wind.y * sp * 0.6, 3, 0.9, 0.2, 0.07, 3, { drag: 0.1 });
          else P.spawn(x, y + 3, z, w.wind.x * sp * 0.5, -0.7 - Math.random() * 0.5, w.wind.y * sp * 0.5, 0.12, 0.11, 0.11, 0.1, 5, { drag: 0.05 });
        } else if (region === 'road') {
          P.spawn(x, y, z, w.wind.x * sp, (Math.random() - 0.3) * 0.8, w.wind.y * sp, 0.26, 0.26, 0.21, 0.07, 4, { drag: 0.05 });
        } else if (region === 'wood') {
          if (Math.random() < 0.5) P.spawn(x, y + 2, z, w.wind.x * sp * 0.4, -0.8, w.wind.y * sp * 0.4, 0.1, 0.15, 0.05, 0.11, 4, { drag: 0.3 });
        } else {
          const pink = Math.random() < 0.5;
          P.spawn(x, y, z, w.wind.x * sp, (Math.random() - 0.4) * 0.8, w.wind.y * sp, pink ? 0.32 : 0.13, pink ? 0.16 : 0.24, pink ? 0.22 : 0.09, 0.09, 4, { drag: 0.05 });
        }
      }
      // storms: lightning, then thunder a beat later
      if (w.storm > 0.4 && (w.thunderT -= dt) <= 0) {
        w.thunderT = 7 + Math.random() * 14; w.flashT = 0.35;
        const near = Math.random() < 0.35;
        onThunder?.(near);
        setTimeout(() => thunder(getAudio(), near), (near ? 250 : 900 + Math.random() * 1400));
      }
    }
    w.flashT = Math.max(0, w.flashT - dt);

    // sound follows along
    const s = sound(getAudio());
    if (s) {
      const t = s.ctx.currentTime;
      s.wf.frequency.setTargetAtTime(260 + w.windS * 650, t, 0.2);
      s.wg.gain.setTargetAtTime(Math.min(0.22, Math.pow(w.windS, 1.6) * 0.14), t, 0.25);
      s.rg.gain.setTargetAtTime(w.rain * 0.09, t, 0.4);
      s.muffle.frequency.setTargetAtTime(indoor ? 420 : 20000, t, 0.15);
      s.master.gain.setTargetAtTime(indoor ? 0.6 : 1, t, 0.15);
    }
  };
  // for tests and story beats: pin the weather (pass null to let it roam again)
  w.force = (o) => {
    if (!o) { w.forced = false; w.region = null; return; }
    w.forced = true; Object.assign(w.target, { wind: 0.3, rain: 0, ash: 0, storm: 0 }, o);
    if (o.snap) { w.windBase = w.target.wind; w.rain = w.target.rain; w.ash = w.target.ash; w.storm = w.target.storm; w.gloom = Math.min(1, w.rain * 0.85 + w.storm * 0.25 + w.ash * 0.35); }
    if (o.wet !== undefined) w.wet = o.wet;
    if (o.angle !== undefined) w.angle = o.angle;
  };
  return w;
}
