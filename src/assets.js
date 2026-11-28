import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const loader = new GLTFLoader();
const load = (url) => new Promise((res) => loader.load(url, res, undefined, () => res(null)));

export const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
// swaying variant for vegetation
export const swayMat = propMat.clone();
export const windUniforms = { uTime: { value: 0 }, uWind: { value: 0.5 } };
const DITHER = `void main() {
  float camD = gl_FragCoord.z / gl_FragCoord.w;
  if (camD < 6.0) { float th = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (camD < 1.5 || th > (camD - 1.5) / 4.5) discard; }`;
propMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('void main() {', DITHER.replace('6.0', '3.2').replace('4.5', '1.7')); };
swayMat.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', DITHER);
  sh.uniforms.uTime = windUniforms.uTime; sh.uniforms.uWind = windUniforms.uWind;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
        float ph = ip.x * 0.13 + ip.z * 0.17;
        float sw = position.y * position.y * 0.004 * (0.4 + uWind);
        transformed.x += sin(uTime * 1.3 + ph) * sw + sin(uTime * 3.1 + ph * 2.0) * sw * 0.3;
        transformed.z += cos(uTime * 1.1 + ph * 1.3) * sw;
      #endif`);
};

function colored(geo, hex, jitter = 0.06) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(hex);
  for (let i = 0; i < n; i += 3) {
    const j = 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * jitter;
    for (let k = 0; k < 3 && i + k < n; k++) { col[(i + k) * 3] = c.r * j; col[(i + k) * 3 + 1] = c.g * j; col[(i + k) * 3 + 2] = c.b * j; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}
const part = (geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const g = colored(geo, hex);
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  return g;
};
const merge = (...gs) => mergeGeometries(gs, false);

// Simple procedural stand-ins, used only if a prop is missing from props.glb
function fallbackGeo(name) {
  const B = (w, h, d, c, y = h / 2) => part(new THREE.BoxGeometry(w, h, d), c, 0, y, 0);
  if (/^Pine|Larch|SpruceTips/.test(name)) {
    const s = name === 'SpruceTips' ? 0.12 : 1;
    const leaf = name === 'Larch' ? 0xd9962b : name === 'SpruceTips' ? 0x8fd14a : 0x2f6b3c;
    const g = merge(part(new THREE.CylinderGeometry(0.18, 0.28, 2, 6), 0x5b3d24, 0, 1, 0),
      part(new THREE.ConeGeometry(2.1, 3.2, 7), leaf, 0, 3, 0), part(new THREE.ConeGeometry(1.6, 2.8, 7), leaf, 0, 4.7, 0),
      part(new THREE.ConeGeometry(1.0, 2.4, 7), name === 'PineSnow' ? 0xf2f6fa : leaf, 0, 6.3, 0));
    g.scale(s, s, s); return g;
  }
  if (name === 'DeadTree') return merge(part(new THREE.CylinderGeometry(0.12, 0.3, 5, 6), 0x7a6a5a, 0, 2.5, 0), part(new THREE.CylinderGeometry(0.05, 0.1, 1.8, 5), 0x7a6a5a, 0.6, 3.4, 0, 0, 0, -1));
  if (/^Rock/.test(name)) { const g = part(new THREE.DodecahedronGeometry(1, 0), 0x86837e, 0, 0.5, 0); g.scale(1.2, 0.9, 1); return g; }
  if (name === 'Boulder') return part(new THREE.IcosahedronGeometry(0.9, 1), 0x8b8782);
  if (name === 'Crate') return part(new THREE.BoxGeometry(1, 1, 1), 0x9a6b3a);
  if (name === 'GrassTuft') return merge(part(new THREE.ConeGeometry(0.06, 0.35, 3), 0x6fae45, 0, 0.17, 0), part(new THREE.ConeGeometry(0.05, 0.28, 3), 0x7cba4d, 0.08, 0.14, 0.03, 0, 0, -0.3), part(new THREE.ConeGeometry(0.05, 0.3, 3), 0x64a03f, -0.07, 0.15, -0.04, 0, 0, 0.3));
  if (name === 'Bush' || name === 'Fern') return part(new THREE.IcosahedronGeometry(0.5, 0), 0x3f7a3a, 0, 0.4, 0);
  if (name === 'Stump') return part(new THREE.CylinderGeometry(0.35, 0.42, 0.5, 7), 0x6b4a2c, 0, 0.25, 0);
  if (name === 'Cairn') return merge(part(new THREE.CylinderGeometry(0.4, 0.5, 0.3, 6), 0x8a8782, 0, 0.15, 0), part(new THREE.CylinderGeometry(0.3, 0.38, 0.28, 6), 0x7d7a76, 0, 0.44, 0), part(new THREE.CylinderGeometry(0.2, 0.28, 0.26, 6), 0x93908b, 0, 0.71, 0));
  if (name === 'Brewery') return merge(B(6, 3, 5, 0x6b4a2c), part(new THREE.ConeGeometry(4.6, 2.4, 4), 0x7a3b2a, 0, 4.2, 0, 0, Math.PI / 4, 0), part(new THREE.BoxGeometry(1.1, 2, 0.2), 0x3a2616, 0, 1, 2.5), part(new THREE.CylinderGeometry(0.7, 0.8, 1.4, 8), 0xc77a3a, 3.8, 0.7, 1));
  if (/^Plate/.test(name)) return merge(part(new THREE.CylinderGeometry(0.9, 0.95, 0.12, 12), 0x8d8a85, 0, 0.06, 0), part(new THREE.CylinderGeometry(0.35, 0.35, 0.03, 8), name === 'PlatePaw' ? 0xd9a441 : name === 'PlateBoot' ? 0x4a90c2 : 0xb5523b, 0, 0.13, 0));
  if (name === 'Gate') return B(4, 3, 0.3, 0x5b3d24);
  if (name === 'GatePost') return B(0.8, 3.6, 0.8, 0x8a8782);
  if (name === 'FencePiece') return merge(part(new THREE.BoxGeometry(2, 0.1, 0.08), 0x8a6a45, 0, 0.9, 0), part(new THREE.BoxGeometry(2, 0.1, 0.08), 0x8a6a45, 0, 0.5, 0), part(new THREE.BoxGeometry(0.12, 1.1, 0.12), 0x7a5a38, -0.95, 0.55, 0));
  if (name === 'LogBridge') return part(new THREE.BoxGeometry(1.6, 0.3, 8), 0x8a6a45, 0, -0.15, 0);
  if (name === 'Bell') return merge(part(new THREE.BoxGeometry(0.15, 2, 0.15), 0x6b4a2c, -0.6, 1, 0), part(new THREE.BoxGeometry(0.15, 2, 0.15), 0x6b4a2c, 0.6, 1, 0), part(new THREE.BoxGeometry(1.5, 0.15, 0.15), 0x6b4a2c, 0, 2, 0), part(new THREE.ConeGeometry(0.35, 0.6, 8), 0xc9963a, 0, 1.5, 0));
  if (name === 'Mug') return merge(part(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 8), 0xd9a441, 0, 0.1, 0), part(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 8), 0xfffbe8, 0, 0.225, 0));
  if (name === 'Page') return part(new THREE.BoxGeometry(0.22, 0.3, 0.01), 0xf3e6c4, 0, 0.15, 0);
  if (name === 'Signpost' || name === 'TrailMarker' || name === 'Lantern' || name === 'Flag') return merge(B(0.12, name === 'TrailMarker' ? 1 : 2, 0.12, 0x7a5a38), part(new THREE.BoxGeometry(0.7, 0.2, 0.06), name === 'Flag' ? 0xc8402f : 0xe8e0c8, 0.3, name === 'TrailMarker' ? 0.85 : 1.7, 0));
  if (name === 'Cross') return merge(B(0.22, 3, 0.22, 0x6b4a2c), part(new THREE.BoxGeometry(1.5, 0.22, 0.22), 0x6b4a2c, 0, 2.2, 0));
  if (name === 'Bench' || name === 'Log') return part(new THREE.CylinderGeometry(0.25, 0.25, 2, 7), 0x7a5a38, 0, 0.3, 0, 0, 0, Math.PI / 2);
  if (name === 'Campfire') return merge(part(new THREE.TorusGeometry(0.6, 0.15, 5, 9), 0x7d7a76, 0, 0.1, 0, Math.PI / 2), part(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 5), 0x4a3320, 0, 0.2, 0, 0, 0, 1.2));
  if (name === 'Barrel') return part(new THREE.CylinderGeometry(0.33, 0.33, 0.9, 9), 0x8a5a30, 0, 0.45, 0);
  const cols = { Hops: 0xa6d36a, Gentian: 0x2a4fd6, Edelweiss: 0xf5f5ee, Juniper: 0x3a4f7a, Elderflower: 0xf4eecb, Chanterelle: 0xf2a53a, Cloudberry: 0xf0a030, Moonbloom: 0xa8f0ff, Barley: 0xe0c060, Bone: 0xf0ead8, Stick: 0x7a5a38 };
  return merge(part(new THREE.ConeGeometry(0.25, 0.5, 6), 0x4c8a3f, 0, 0.25, 0), part(new THREE.IcosahedronGeometry(0.16, 0), cols[name] ?? 0xff00ff, 0, 0.6, 0));
}

export class Assets {
  constructor() { this.props = {}; this.gltf = {}; }
  async load(onProgress) {
    const names = ['props', 'dog', 'hiker', 'sheep'];
    let done = 0;
    const res = await Promise.all(names.map((n) => load(`assets/${n}.glb`).then((g) => { onProgress?.(++done / names.length); return g; })));
    names.forEach((n, i) => (this.gltf[n] = res[i]));
    const pg = this.gltf.props;
    if (pg) {
      pg.scene.updateMatrixWorld(true);
      for (const child of pg.scene.children) {
        const geos = [];
        child.traverse((o) => {
          if (o.isMesh) {
            const g = o.geometry.clone();
            g.applyMatrix4(new THREE.Matrix4().copy(child.matrixWorld).invert().multiply(o.matrixWorld));
            // bake node rotation/scale but not translation
            const m = new THREE.Matrix4().extractRotation(child.matrixWorld); m.scale(child.scale);
            g.applyMatrix4(m);
            for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
            if (!g.attributes.color) { const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.7), 3)); }
            else if (g.attributes.color.itemSize === 4 || g.attributes.color.normalized) {
              const src = g.attributes.color, n = src.count, arr = new Float32Array(n * 3);
              for (let i = 0; i < n; i++) { arr[i * 3] = src.getX(i); arr[i * 3 + 1] = src.getY(i); arr[i * 3 + 2] = src.getZ(i); }
              g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
            }
            geos.push(g);
          }
        });
        if (geos.length) {
          const g = geos.length === 1 ? geos[0] : mergeGeometries(geos.map((x) => (x.index ? x.toNonIndexed() : x)), false);
          if (g) { g.computeBoundingBox(); g.computeBoundingSphere(); this.props[child.name] = g; }
        }
      }
    }
  }
  geo(name) {
    if (!this.props[name]) { const g = fallbackGeo(name); g.computeVertexNormals(); g.computeBoundingBox(); this.props[name] = g; }
    return this.props[name];
  }
  mesh(name, mat = propMat) {
    const m = new THREE.Mesh(this.geo(name), mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  actor(name) {
    const g = this.gltf[name];
    return g ? new GltfActor(g) : new BlockActor(name);
  }
}

class GltfActor {
  constructor(gltf) {
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(gltf.scene);
    this.root.add(this.model);
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.frustumCulled = false;
        o.material = o.material.clone(); o.material.flatShading = true; o.material.roughness = 0.85; o.material.metalness = 0;
        o.material.needsUpdate = true;
      }
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of gltf.animations) this.actions[clip.name] = this.mixer.clipAction(clip);
    this.current = null;
    this.rate = 1;
  }
  has(n) { return !!this.actions[n]; }
  play(name, { fade = 0.22, once = false } = {}) {
    if (!this.actions[name]) name = this.actions.Idle ? 'Idle' : Object.keys(this.actions)[0];
    if (!name || (this.current === name && !once)) return;
    const next = this.actions[name], prev = this.actions[this.current];
    next.reset(); next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); next.clampWhenFinished = once;
    next.enabled = true; next.setEffectiveWeight(1); next.fadeIn(fade).play();
    if (prev && prev !== next) prev.fadeOut(fade);
    this.current = name;
  }
  update(dt) { this.mixer.update(dt * this.rate); }
}

// Fallback articulated block figure (only used when a .glb is missing)
class BlockActor {
  constructor(kind) {
    this.root = new THREE.Group(); this.kind = kind; this.current = 'Idle'; this.t = 0; this.rate = 1;
    const M = (c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.9 });
    const box = (w, h, d, c, x, y, z, parent = this.root) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c)); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    this.legs = [];
    const leg = (x, y, z, len, w, c) => { const p = new THREE.Group(); p.position.set(x, y, z); this.body.add(p); box(w, len, w, c, 0, -len / 2, 0, p); this.legs.push(p); return p; };
    if (kind === 'hiker') {
      this.body = new THREE.Group(); this.body.position.y = 0.9; this.root.add(this.body);
      box(0.42, 0.6, 0.26, 0x2a9d8f, 0, 0.35, 0, this.body); box(0.3, 0.4, 0.16, 0xe76f51, 0, 0.38, -0.2, this.body);
      this.head = box(0.26, 0.26, 0.26, 0xf1c9a5, 0, 0.82, 0, this.body); box(0.28, 0.12, 0.28, 0xe9c46a, 0, 0.14, 0, this.head);
      leg(-0.11, 0.05, 0, 0.9, 0.15, 0x33415c); leg(0.11, 0.05, 0, 0.9, 0.15, 0x33415c);
      leg(-0.28, 0.62, 0, 0.6, 0.11, 0x2a9d8f); leg(0.28, 0.62, 0, 0.6, 0.11, 0x2a9d8f);
    } else {
      const sheep = kind === 'sheep', h = sheep ? 0.5 : 0.42;
      this.body = new THREE.Group(); this.body.position.y = h; this.root.add(this.body);
      box(sheep ? 0.5 : 0.3, sheep ? 0.45 : 0.3, sheep ? 0.8 : 0.75, sheep ? 0xf2ead8 : 0x1c1c1f, 0, 0.1, 0, this.body);
      if (!sheep) box(0.31, 0.2, 0.2, 0xf5f5f0, 0, 0.05, 0.3, this.body);
      this.head = new THREE.Group(); this.head.position.set(0, 0.28, 0.42); this.body.add(this.head);
      box(0.24, 0.22, 0.24, sheep ? 0x2b2622 : 0x1c1c1f, 0, 0.05, 0, this.head); box(0.12, 0.1, 0.18, sheep ? 0x2b2622 : 0xf5f5f0, 0, 0, 0.18, this.head);
      if (!sheep) { box(0.07, 0.12, 0.05, 0x1c1c1f, -0.09, 0.2, -0.04, this.head); box(0.07, 0.12, 0.05, 0x1c1c1f, 0.09, 0.2, -0.04, this.head); }
      this.tail = new THREE.Group(); this.tail.position.set(0, 0.2, -0.38); this.body.add(this.tail);
      if (!sheep) { box(0.08, 0.08, 0.34, 0x1c1c1f, 0, 0, -0.17, this.tail); box(0.09, 0.09, 0.1, 0xf5f5f0, 0, 0, -0.36, this.tail); }
      const lc = sheep ? 0x2b2622 : 0xf5f5f0, w = sheep ? 0.18 : 0.11;
      leg(-w, -0.02, 0.28, h, 0.09, lc); leg(w, -0.02, 0.28, h, 0.09, lc); leg(-w, -0.02, -0.28, h, 0.09, lc); leg(w, -0.02, -0.28, h, 0.09, lc);
    }
    this.baseY = this.body.position.y;
  }
  has() { return true; }
  play(name) { this.current = name; }
  update(dt) {
    this.t += dt * this.rate; const t = this.t, n = this.current, L = this.legs;
    const sw = n === 'Run' ? 0.9 : n === 'Walk' ? 0.5 : 0, f = n === 'Run' ? 14 : 8;
    const quad = this.kind !== 'hiker';
    for (let i = 0; i < L.length; i++) L[i].rotation.x = sw ? Math.sin(t * f + (quad ? (i === 0 || i === 3 ? 0 : Math.PI) : i % 2 ? Math.PI : 0) + (i >= 2 && !quad ? Math.PI : 0)) * sw : 0;
    this.body.position.y = this.baseY + (sw ? Math.abs(Math.sin(t * f)) * 0.04 * sw : Math.sin(t * 2) * 0.008);
    this.body.rotation.x = 0;
    if (quad) {
      this.head.rotation.x = 0; if (this.tail) this.tail.rotation.y = Math.sin(t * 9) * 0.5;
      if (n === 'Sit') { this.body.rotation.x = -0.5; L[2].rotation.x = L[3].rotation.x = 1.2; L[0].rotation.x = L[1].rotation.x = 0.5; }
      if (n === 'Sniff' || n === 'Dig') { this.head.rotation.x = 0.9; this.head.rotation.y = Math.sin(t * 5) * 0.4; if (n === 'Dig') { L[0].rotation.x = Math.sin(t * 20) * 0.8; L[1].rotation.x = -Math.sin(t * 20) * 0.8; } }
      if (n === 'Bark') this.head.rotation.x = -0.5 + Math.sin(t * 20) * 0.2;
    } else {
      if (n === 'Cheer') { L[2].rotation.x = L[3].rotation.x = Math.PI + Math.sin(t * 10) * 0.2; }
      if (n === 'Pet') { this.body.rotation.x = 0.6; L[3].rotation.x = -1 + Math.sin(t * 8) * 0.3; }
    }
  }
}
