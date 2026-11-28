import * as THREE from 'three';
import { WORLD, HALF, CELL, WATER_Y, gorgeZ, PASS, PEAK, SITES, BRIDGE, trailDist, zoneOf } from './layout.js';
import { makeNoise, clamp, lerp, smooth } from './util.js';

const N = WORLD.seg + 1;

export class Terrain {
  constructor(seed = 7) {
    this.noise = makeNoise(seed);
    this.data = new Float32Array(N * N);
    this.trail = new Float32Array(N * N);
    this.siteH = {};
    this._build();
  }

  _base(x, z, td) {
    const { fbm, ridged } = this.noise;
    const calm = lerp(0.18, 1, smooth(3, 16, td)); // calmer near the trail
    let h = 6 + 3 * fbm(x * 0.012, z * 0.012, 3) * calm + 1.0 * fbm(x * 0.05 + 9, z * 0.05, 2) * calm;
    // forest rise
    h += 24 * smooth(45, -130, z);
    h += 4.5 * fbm(x * 0.02 + 40, z * 0.02 + 11, 3) * smooth(40, 0, z) * calm;
    // cliff between forest and alpine, with a ramped pass
    const wPass = smooth(PASS.halfW + 9, PASS.halfW, Math.abs(x - PASS.x));
    h += 22 * lerp(smooth(-126, -146, z), smooth(-108, -172, z), wPass);
    // the mountain
    const d = Math.hypot(x - PEAK.x, z - PEAK.z);
    h += 83 * Math.pow(clamp(1 - d / 205, 0, 1), 1.35);
    h += (ridged(x * 0.018 + 3, z * 0.018 + 7, 3) - 0.5) * 9 * smooth(-150, -200, z) * calm;
    // valley walls
    const ax = Math.abs(x - 12 * Math.sin(z / 110));
    const hi = lerp(1, 0.4, smooth(-170, -250, z)); // keep the summit the highest thing around
    const wall = (smooth(165, 232, ax) * 85 + smooth(232, 360, ax) * 55) * hi
      + smooth(318, 352, z) * 75 + smooth(-328, -360, z) * 22;
    h += wall + ridged(x * 0.012 + 20, z * 0.012 + 31, 4) * 26 * clamp(wall / 60, 0, 1);
    // gorge
    const dg = Math.abs(z - gorgeZ(x));
    h = lerp(h, -4.5, smooth(9, 3.5, dg));
    return h;
  }

  _build() {
    const D = this.data;
    for (let j = 0; j < N; j++) {
      const z = -HALF + j * CELL;
      for (let i = 0; i < N; i++) {
        const x = -HALF + i * CELL;
        const td = trailDist(x, z);
        this.trail[j * N + i] = td;
        D[j * N + i] = this._base(x, z, td);
      }
    }
    const S = SITES;
    const op = (x, z, R, fn) => {
      const i0 = Math.max(0, Math.floor((x - R + HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((x + R + HALF) / CELL));
      const j0 = Math.max(0, Math.floor((z - R + HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((z + R + HALF) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = -HALF + i * CELL, pz = -HALF + j * CELL;
        D[j * N + i] = fn(D[j * N + i], px, pz, Math.hypot(px - x, pz - z));
      }
    };
    const flat = (key, { h, raise = 0, blend = 6, r } = {}) => {
      const s = S[key]; const R = r ?? s.r;
      const target = h ?? this.H(s.x, s.z) + raise;
      this.siteH[key] = target;
      op(s.x, s.z, R + blend, (cur, px, pz, d) => lerp(cur, target, smooth(R + blend, R, d)));
    };
    const pond = (key, depth, level) => {
      const s = S[key];
      const lv = level ?? this.H(s.x, s.z) - 0.6;
      this.siteH[key] = lv;
      op(s.x, s.z, s.r + 12, (cur, px, pz, d) => {
        let h = lerp(cur, lv + 0.5, smooth(s.r + 12, s.r + 1, d));
        if (d < s.r + 1) h = Math.min(h, lv + 0.5 - (depth + 0.5) * (1 - Math.pow(d / (s.r + 1), 2)));
        return h;
      });
    };
    pond('lake', 4, WATER_Y);
    pond('tarn', 2.5);
    flat('trailhead'); flat('junction'); flat('brewery1'); flat('pen');
    flat('bridgeS', { h: BRIDGE.y, blend: 8 }); flat('bridgeN', { h: BRIDGE.y, blend: 8 });
    // keep the gorge open between the two bridge landings
    op(0, 50, 30, (cur, px, pz) => lerp(cur, -4.5, smooth(9, 3.5, Math.abs(pz - gorgeZ(px))) * 1));
    flat('stump'); flat('brewery2'); flat('camp');
    flat('ledge', { raise: 7, blend: 3.2 });
    flat('dig'); flat('bell1'); flat('bell2'); flat('bell3'); flat('brewery3'); flat('cross', { raise: -5.5, blend: 9 });

    // boulder chute A -> B
    const A = S.chuteA, B = S.chuteB;
    const hB = this.H(B.x, B.z) - 0.4;
    const hA = Math.max(this.H(A.x, A.z), hB + 4.2);
    this.siteH.chuteA = hA; this.siteH.chuteB = hB;
    const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const halfW = 4.5;
    op((A.x + B.x) / 2, (A.z + B.z) / 2, L / 2 + 16, (cur, px, pz) => {
      const rx = px - A.x, rz = pz - A.z;
      const along = rx * ux + rz * uz, lat = Math.abs(rx * -uz + rz * ux);
      const t = clamp(along / L, 0, 1);
      const prof = lerp(hA, hB, smooth(0.16, 0.92, t));
      let h = cur;
      if (along > -7 && along < L + 1) {
        const rim = 1.5 * Math.pow(lat / halfW, 2);
        const w = smooth(halfW + 3.5, halfW, lat) * smooth(-7, -3, along);
        h = lerp(h, prof + Math.min(rim, 2.2), w);
      }
      // catch cup + berm at B
      const dB = Math.hypot(px - B.x, pz - B.z);
      if (dB < 10) {
        const fwd = dB > 0.01 ? ((px - B.x) * ux + (pz - B.z) * uz) / dB : 0;
        const cup = hB - 0.6 * (1 - Math.min(1, dB / 4) ** 2) + 3.2 * smooth(3.2, 7.5, dB) * smooth(-0.35, 0.35, fwd);
        h = lerp(h, cup, smooth(10, 7, dB) * Math.max(smooth(-0.35, 0.35, fwd), smooth(4.5, 3, dB)));
      }
      return h;
    });
  }

  // bilinear height
  H(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, D = this.data;
    const a = D[j * N + i], b = D[j * N + i + 1], c = D[(j + 1) * N + i], d = D[(j + 1) * N + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  slope(x, z) {
    const e = 1.25;
    return Math.hypot(this.H(x + e, z) - this.H(x - e, z), this.H(x, z + e) - this.H(x, z - e)) / (2 * e);
  }
  // unit-ish gradient
  grad(x, z, out) {
    const e = 1.25;
    out.x = (this.H(x + e, z) - this.H(x - e, z)) / (2 * e);
    out.z = (this.H(x, z + e) - this.H(x, z - e)) / (2 * e);
    return out;
  }
  trailD(x, z) {
    const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1);
    return this.trail[j * N + i];
  }

  colorAt(x, z, h, s, td, out) {
    const { fbm } = this.noise;
    const n = fbm(x * 0.03, z * 0.03, 2), n2 = fbm(x * 0.11 + 5, z * 0.11, 2);
    const zone = zoneOf(x, z);
    const c = out;
    if (zone === 1) {
      c.setRGB(0.36, 0.60, 0.25).lerp(_c.setRGB(0.55, 0.72, 0.30), n * 0.5 + 0.5);
      if (n2 > 0.45) c.lerp(_c.setRGB(0.80, 0.78, 0.36), (n2 - 0.45) * 1.2); // buttercup patches
    } else if (zone === 2) {
      c.setRGB(0.22, 0.40, 0.20).lerp(_c.setRGB(0.36, 0.44, 0.22), n * 0.5 + 0.5);
      if (n2 > 0.3) c.lerp(_c.setRGB(0.40, 0.33, 0.20), (n2 - 0.3) * 0.9); // needle litter
    } else {
      c.setRGB(0.47, 0.55, 0.30).lerp(_c.setRGB(0.60, 0.60, 0.42), n * 0.5 + 0.5);
    }
    // altitude: thin grass -> scree
    c.lerp(_c.setRGB(0.52, 0.51, 0.48), smooth(58, 82, h + n * 6) * 0.85);
    // steep rock
    const rock = smooth(0.62, 1.0, s);
    c.lerp(_c.setRGB(0.47 + n2 * 0.05, 0.45 + n2 * 0.04, 0.44), rock);
    // trail
    if (td < 2.6 && s < 0.9) c.lerp(_c.setRGB(0.66, 0.52, 0.34), smooth(2.6, 1.1, td) * 0.9);
    // snow
    const snow = smooth(70, 84, h + n * 7 - s * 14) ;
    c.lerp(_c.setRGB(0.95, 0.97, 1.0), snow * (td < 2 ? 0.75 : 1));
    // shores / under water
    if (zone < 3) {
      if (h < 1.0) c.lerp(_c.setRGB(0.80, 0.74, 0.52), smooth(1.0, 0.3, h));
      if (h < -0.3) c.lerp(_c.setRGB(0.25, 0.36, 0.38), smooth(-0.3, -3, h));
    }
    const j = 0.96 + n2 * 0.06;
    c.r *= j; c.g *= j; c.b *= j;
    return c.convertSRGBToLinear();
  }

  snowAt(x, z) {
    const h = this.H(x, z);
    return smooth(70, 84, h - this.slope(x, z) * 14);
  }

  buildMesh() {
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3);
    const c = new THREE.Color();
    this.mapColors = new Uint8ClampedArray(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -HALF + i * CELL, z = -HALF + j * CELL, h = this.data[k];
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      this.colorAt(x, z, h, this.slope(x, z), this.trail[k], c);
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
      // minimap colour (sRGB-ish) with simple hill shading
      const sh = clamp(1 + (this.H(x - 2, z - 2) - this.H(x + 2, z + 2)) * 0.09, 0.6, 1.35);
      const water = (h < WATER_Y && zoneOf(x, z) < 3) || (Math.hypot(x - SITES.tarn.x, z - SITES.tarn.z) < SITES.tarn.r);
      const m = this.mapColors;
      if (water) { m[k * 4] = 96; m[k * 4 + 1] = 170; m[k * 4 + 2] = 200; }
      else { m[k * 4] = Math.pow(c.r, 0.4545) * 255 * sh; m[k * 4 + 1] = Math.pow(c.g, 0.4545) * 255 * sh; m[k * 4 + 2] = Math.pow(c.b, 0.4545) * 255 * sh; }
      m[k * 4 + 3] = 255;
    }
    const idx = new Uint32Array(WORLD.seg * WORLD.seg * 6);
    let q = 0;
    for (let j = 0; j < WORLD.seg; j++) for (let i = 0; i < WORLD.seg; i++) {
      const a = j * N + i, b = a + 1, d = a + N, e = d + 1;
      if ((i + j) & 1) { idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e; }
      else { idx[q++] = a; idx[q++] = d; idx[q++] = e; idx[q++] = a; idx[q++] = e; idx[q++] = b; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  // cannon heightfield matrix: data[i][j] at x=-HALF+i*CELL, z=HALF-j*CELL
  heightMatrix() {
    const m = [];
    for (let i = 0; i < N; i++) {
      const row = new Array(N);
      for (let j = 0; j < N; j++) row[j] = this.data[(N - 1 - j) * N + i];
      m.push(row);
    }
    return m;
  }

  // march a ray against the terrain; returns distance or -1
  raycast(o, d, maxT = 120) {
    let t = 1, prev = 0;
    for (; t < maxT; t += 0.75) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < this.H(x, z)) {
        let a = prev, b = t;
        for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (o.y + d.y * m < this.H(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        return b;
      }
      prev = t;
    }
    return -1;
  }
}
const _c = new THREE.Color();
export const GRID_N = N;
