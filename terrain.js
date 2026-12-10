import * as THREE from 'three';

// Destructible heightfield terrain.
//
// The ground is a grid of heights. Spells call deform() to dig craters (with
// raised rims), heat the ground (glowing lava that cools over time), scorch it
// (burns away the rune paint) or frost it. Only the grid rows a change touches
// are recomputed and re-uploaded to the GPU.
//
// Limitation by design: a heightfield has one height per (x, z), so no tunnels
// or overhangs. It is cheap enough for phones, which full voxel terrain is not.
export class Terrain {
  constructor({ size = 72, seg = 144, map, emissiveMap, minH = -6, maxH = 3 }) {
    const n = seg + 1;
    Object.assign(this, { size, seg, n, cell: size / seg, half: size / 2, minH, maxH });
    const count = n * n;
    this.h = new Float32Array(count);
    this.heat = new Float32Array(count);
    this.scorch = new Float32Array(count);
    this.frost = new Float32Array(count);
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      pos[k * 3] = -this.half + i * this.cell; pos[k * 3 + 2] = -this.half + j * this.cell;
      nor[k * 3 + 1] = 1;
      uv[k * 2] = i / seg; uv[k * 2 + 1] = 1 - j / seg;
    }
    const index = [];
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
    const g = this.geo = new THREE.BufferGeometry();
    const dyn = (arr, size) => new THREE.BufferAttribute(arr, size).setUsage(THREE.DynamicDrawUsage);
    this.aPos = dyn(pos, 3); this.aNor = dyn(nor, 3);
    this.aHeat = dyn(this.heat, 1); this.aScorch = dyn(this.scorch, 1); this.aFrost = dyn(this.frost, 1);
    g.setAttribute('position', this.aPos); g.setAttribute('normal', this.aNor);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('heat', this.aHeat); g.setAttribute('scorch', this.aScorch); g.setAttribute('frost', this.aFrost);
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), size); // stays valid as heights change

    this.uTime = { value: 0 };
    const mat = this.material = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.9, metalness: 0.1 });
    mat.customProgramCacheKey = () => 'terrain-v1';
    mat.onBeforeCompile = shader => {
      shader.uniforms.uTime = this.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float heat; attribute float scorch; attribute float frost;
          varying float vHeat; varying float vScorch; varying float vFrost; varying float vH; varying vec2 vWp;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vHeat = heat; vScorch = scorch; vFrost = frost; vH = position.y; vWp = position.xz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uTime;
          float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float tNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + 1.0), f.x), f.y);
          }
          varying float vHeat; varying float vScorch; varying float vFrost; varying float vH; varying vec2 vWp;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float tDepth = clamp(-vH / 2.5, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.04), clamp(vScorch, 0.0, 1.0) * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.12, 0.1), tDepth * 0.85);   // exposed bedrock
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.8, 1.0), clamp(vFrost, 0.0, 1.0) * 0.6);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance *= (1.0 - clamp(vScorch, 0.0, 1.0)) * (1.0 - tDepth);    // rune paint burns/digs away
          float hh = clamp(vHeat, 0.0, 1.0);
          // Ridged value noise: thin glowing veins between dark cooling crust.
          vec2 wp = vWp + vec2(sin(uTime * 0.3), cos(uTime * 0.25)) * 0.15;
          float r1 = 1.0 - abs(tNoise(wp * 0.9) * 2.0 - 1.0);
          float r2 = 1.0 - abs(tNoise(wp * 2.3 + 7.1) * 2.0 - 1.0);
          float cracks = pow(max(r1, r2 * 0.85), 7.0) * (0.8 + 0.2 * sin(uTime * 3.0 + vWp.x));
          vec3 lava = mix(vec3(1.0, 0.12, 0.02), vec3(4.0, 1.5, 0.25), hh);
          lava = mix(lava, vec3(6.0, 4.2, 2.0), smoothstep(0.8, 1.0, hh));
          totalEmissiveRadiance += lava * hh * hh * (mix(0.12, 0.9, smoothstep(0.75, 1.0, hh)) + 1.3 * cracks);
          totalEmissiveRadiance += vec3(0.25, 0.6, 1.0) * clamp(vFrost, 0.0, 1.0) * 0.3;`);
    };
    this.mesh = new THREE.Mesh(g, mat);
    this.dirty0 = Infinity; this.dirty1 = -Infinity;   // grid rows needing re-upload
    this.hot0 = Infinity; this.hot1 = -Infinity;       // rows that still have heat/frost to decay
  }

  _col(x) { return Math.max(0, Math.min(this.seg, Math.floor((x + this.half) / this.cell))); }
  _markDirty(j0, j1) {
    this.dirty0 = Math.min(this.dirty0, j0); this.dirty1 = Math.max(this.dirty1, j1);
  }
  _markHot(j0, j1) { this.hot0 = Math.min(this.hot0, j0); this.hot1 = Math.max(this.hot1, j1); }

  heightAt(x, z) {
    const fx = (x + this.half) / this.cell, fz = (z + this.half) / this.cell;
    if (fx < 0 || fz < 0 || fx >= this.seg || fz >= this.seg) return 0;
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, n = this.n, k = j * n + i, h = this.h;
    return (h[k] * (1 - tx) + h[k + 1] * tx) * (1 - tz) + (h[k + n] * (1 - tx) + h[k + n + 1] * tx) * tz;
  }
  heatAt(x, z) {
    const i = Math.round((x + this.half) / this.cell), j = Math.round((z + this.half) / this.cell);
    if (i < 0 || j < 0 || i > this.seg || j > this.seg) return 0;
    return this.heat[j * this.n + i];
  }

  // Ray -> ground point, refining the flat-plane hit against the real heights.
  raycast(ray, out = new THREE.Vector3()) {
    let y = 0;
    for (let it = 0; it < 5; it++) {
      if (Math.abs(ray.direction.y) < 1e-5) return null;
      const t = (y - ray.origin.y) / ray.direction.y;
      if (t < 0) return null;
      out.copy(ray.origin).addScaledVector(ray.direction, t);
      y = this.heightAt(out.x, out.z);
    }
    out.y = y;
    return out;
  }

  /**
   * Dig a crater at (x, z).
   * r: crater radius, depth: how far the centre sinks (negative raises),
   * rim: height of the pushed-up lip, heat/scorch: 0..1 applied around it.
   */
  deform(x, z, r, depth, { rim = 0, heat = 0, scorch = 0, heatR = r * 1.15 } = {}) {
    const R = Math.max(r * 1.5, heatR, r * 1.3);
    const i0 = this._col(x - R), i1 = this._col(x + R) + 1, j0 = this._col(z - R), j1 = this._col(z + R) + 1;
    const { n, h, cell, half } = this;
    for (let j = j0; j <= Math.min(j1, this.seg); j++) {
      const pz = -half + j * cell;
      for (let i = i0; i <= Math.min(i1, this.seg); i++) {
        const px = -half + i * cell, dist = Math.hypot(px - x, pz - z), d = dist / r, k = j * n + i;
        let dh = 0;
        if (d < 1) { const q = 1 - d * d; dh -= depth * q * q; }
        if (rim && d > 0.55 && d < 1.6) dh += rim * Math.exp(-((d - 1.05) ** 2) / 0.05);
        if (dh) h[k] = Math.max(this.minH, Math.min(this.maxH, h[k] + dh));
        if (heat && dist < heatR) { const v = heat * (1 - (dist / heatR) ** 2); if (v > this.heat[k]) this.heat[k] = v; }
        if (scorch && dist < r * 1.3) { const v = scorch * (1 - (dist / (r * 1.3)) ** 4); this.scorch[k] = Math.min(1, this.scorch[k] + v); }
      }
    }
    this._markDirty(j0, j1);
    if (heat) this._markHot(j0, j1);
  }

  // Frost: chills an area (quenches lava, tints the ground icy).
  chill(x, z, r, amount = 1) {
    const i0 = this._col(x - r), i1 = this._col(x + r) + 1, j0 = this._col(z - r), j1 = this._col(z + r) + 1;
    const { n, cell, half } = this;
    for (let j = j0; j <= Math.min(j1, this.seg); j++) for (let i = i0; i <= Math.min(i1, this.seg); i++) {
      const d = Math.hypot(-half + i * cell - x, -half + j * cell - z) / r;
      if (d >= 1) continue;
      const k = j * n + i, v = amount * (1 - d * d);
      this.heat[k] *= 1 - v; this.frost[k] = Math.max(this.frost[k], v);
    }
    this._markDirty(j0, j1); this._markHot(j0, j1);
  }

  update(dt, time) {
    this.uTime.value = time;
    const { n, h } = this;
    // Cool lava and thaw frost on rows that still have some.
    if (this.hot1 >= this.hot0) {
      const cool = Math.exp(-dt * 0.22), thaw = Math.exp(-dt * 0.5);
      let nh0 = Infinity, nh1 = -Infinity;
      for (let j = this.hot0; j <= Math.min(this.hot1, this.seg); j++) {
        let any = false;
        for (let i = 0, k = j * n; i < n; i++, k++) {
          if (this.heat[k] > 0.004) { this.heat[k] *= cool; any = true; } else this.heat[k] = 0;
          if (this.frost[k] > 0.004) { this.frost[k] *= thaw; any = true; } else this.frost[k] = 0;
        }
        if (any) { nh0 = Math.min(nh0, j); nh1 = Math.max(nh1, j); }
      }
      if (nh1 >= nh0) {
        for (const a of [this.aHeat, this.aFrost]) { a.addUpdateRange(this.hot0 * n, (Math.min(this.hot1, this.seg) - this.hot0 + 1) * n); a.needsUpdate = true; }
      }
      this.hot0 = nh0; this.hot1 = nh1;
    }
    if (this.dirty1 < this.dirty0) return;
    // Rebuild positions + normals for the changed rows (one row of margin for normals).
    const j0 = Math.max(0, this.dirty0 - 1), j1 = Math.min(this.seg, this.dirty1 + 1);
    const pos = this.aPos.array, nor = this.aNor.array, c2 = 2 * this.cell, s = this.seg;
    for (let j = j0; j <= j1; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      pos[k * 3 + 1] = h[k];
      const hl = h[k - (i > 0 ? 1 : 0)], hr = h[k + (i < s ? 1 : 0)];
      const hd = h[k - (j > 0 ? n : 0)], hu = h[k + (j < s ? n : 0)];
      const nx = hl - hr, ny = c2, nz = hd - hu, inv = 1 / Math.hypot(nx, ny, nz);
      nor[k * 3] = nx * inv; nor[k * 3 + 1] = ny * inv; nor[k * 3 + 2] = nz * inv;
    }
    const start = j0 * n, cnt = (j1 - j0 + 1) * n;
    for (const [a, size] of [[this.aPos, 3], [this.aNor, 3], [this.aHeat, 1], [this.aScorch, 1], [this.aFrost, 1]]) {
      a.addUpdateRange(start * size, cnt * size); a.needsUpdate = true;
    }
    this.dirty0 = Infinity; this.dirty1 = -Infinity;
  }
}
