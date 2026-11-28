import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { HALF, CELL, WATER_Y, gorgeZ, GORGE_HALF, BRIDGE, PASS, SITES, TRAIL, zoneOf, trailDist } from './layout.js';
import { INGREDIENTS, BREWERIES } from './data.js';
import { propMat, swayMat, windUniforms } from './assets.js';
import { mulberry32, clamp, lerp, smooth, damp, angDiff } from './util.js';

const S = SITES;
const TILE = 120;

export class World {
  constructor(game) {
    this.game = game; this.assets = game.assets; this.terrain = game.terrain; this.scene = game.scene;
    this.circles = new Map(); this.segs = []; this.inter = []; this.forage = []; this.pages = {}; this.beacons = [];
    this.rnd = mulberry32(2024); this.decks = []; this.marmots = []; this.cows = [];
    this.t = 0;
    this.scene.add((this.terrainMesh = this.terrain.buildMesh()));
    this._water();
    this._physics();
    this._vegetation();
    this._structures();
    this._forage();
    this._dressing();
    this._sheep();
    this._fx();
  }

  // ---------- helpers ----------
  H(x, z) { return this.terrain.H(x, z); }
  groundAt(x, z) {
    const h = this.terrain.H(x, z);
    if (this.game.state.flags.bridgeDown && Math.abs(x - BRIDGE.x) < BRIDGE.halfW && z > BRIDGE.zN - 0.5 && z < BRIDGE.zS + 0.5) return Math.max(h, BRIDGE.y);
    for (const d of this.decks) { const dx = x - d.x, dz = z - d.z, lz = dx * d.sx + dz * d.sz, lx = dx * d.sz - dz * d.sx; if (Math.abs(lx) < d.halfW && Math.abs(lz) < d.len) return Math.max(h, d.y); }
    return h;
  }
  place(name, x, z, rot = 0, scale = 1, yOff = 0, mat = propMat) {
    const m = this.assets.mesh(name, mat);
    m.position.set(x, this.H(x, z) + yOff, z); m.rotation.y = rot; m.scale.setScalar(scale);
    this.scene.add(m);
    return m;
  }
  addCircle(x, z, r) {
    const k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    let a = this.circles.get(k); if (!a) this.circles.set(k, (a = []));
    a.push(x, z, r);
  }
  addSeg(ax, az, bx, bz, r = 0.3) { const s = { ax, az, bx, bz, r, on: true }; this.segs.push(s); return s; }
  // push a circle (pos.x,pos.z,rad) out of static colliders
  resolve(pos, rad) {
    const cx = Math.floor(pos.x / 8), cz = Math.floor(pos.z / 8);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
      const a = this.circles.get(`${i},${j}`); if (!a) continue;
      for (let k = 0; k < a.length; k += 3) {
        const dx = pos.x - a[k], dz = pos.z - a[k + 1], rr = a[k + 2] + rad, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), p = (rr - d) / d; pos.x += dx * p; pos.z += dz * p; }
      }
    }
    for (const s of this.segs) {
      if (!s.on) continue;
      const ex = s.bx - s.ax, ez = s.bz - s.az;
      let t = ((pos.x - s.ax) * ex + (pos.z - s.az) * ez) / (ex * ex + ez * ez); t = clamp(t, 0, 1);
      const dx = pos.x - (s.ax + ex * t), dz = pos.z - (s.az + ez * t), rr = s.r + rad, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), p = (rr - d) / d; pos.x += dx * p; pos.z += dz * p; }
    }
  }
  // world rules: bounds, gorge, toll gate
  constrain(pos, px, pz) {
    const f = this.game.state.flags;
    pos.x = clamp(pos.x, -335, 335); pos.z = clamp(pos.z, -340, 334);
    const gz = gorgeZ(pos.x), dg = pos.z - gz;
    if (Math.abs(dg) < GORGE_HALF) {
      const onBridge = f.bridgeDown && Math.abs(pos.x - BRIDGE.x) < BRIDGE.halfW - 0.2;
      if (!onBridge) {
        const prevIn = Math.abs(pz - gorgeZ(px)) < GORGE_HALF;
        if (prevIn && f.bridgeDown && Math.abs(px - BRIDGE.x) < BRIDGE.halfW) pos.x = clamp(pos.x, BRIDGE.x - BRIDGE.halfW + 0.22, BRIDGE.x + BRIDGE.halfW - 0.22);
        else pos.z = gz + (pz - gorgeZ(px) >= 0 ? 1 : -1) * GORGE_HALF;
      }
    }
    if (!f.gateOpen && pos.z < PASS.z + 1.4) pos.z = PASS.z + 1.4;
  }
  excluded(x, z, pad = 3) {
    for (const k in S) { const s = S[k]; if (s.r && Math.hypot(x - s.x, z - s.z) < s.r + pad) return true; }
    if (Math.abs(z - gorgeZ(x)) < 12) return true;
    // chute
    const A = S.chuteA, B = S.chuteB, dx = B.x - A.x, dz = B.z - A.z;
    const t = clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz), -0.3, 1.25);
    if (Math.hypot(x - A.x - dx * t, z - A.z - dz * t) < 10 + pad) return true;
    if (Math.abs(x - PASS.x) < 14 && z < -112 && z > -176) return true;
    if (Math.hypot(x - S.niche.x, z - S.niche.z) < 4) return true;
    return false;
  }
  addInter(o) { this.inter.push(o); return o; }
  nearestInter(x, z) {
    let best = null, bd = 1e9;
    for (const o of this.inter) {
      if (o.off) continue;
      const d = Math.hypot(x - o.x, z - o.z);
      if (d < (o.r ?? 2.4) + 0.6 && d < bd) { const p = o.prompt(); if (p) { best = o; bd = d; o._p = p; } }
    }
    return best;
  }

  // ---------- water ----------
  _water() {
    const mat = (this.waterMat = new THREE.MeshStandardMaterial({ color: 0x3d93b5, transparent: true, opacity: 0.8, roughness: 0.12, metalness: 0.2 }));
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = windUniforms.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime;').replace('#include <color_fragment>', `#include <color_fragment>
        float wv = sin(vWp.x * 0.9 + uTime * 1.3) * sin(vWp.z * 1.1 - uTime * 1.1) + sin((vWp.x + vWp.z) * 2.3 + uTime * 2.0) * 0.5;
        diffuseColor.rgb += vec3(0.16, 0.2, 0.22) * smoothstep(0.7, 1.3, wv);
        diffuseColor.rgb *= 0.9 + 0.1 * sin(vWp.x * 0.23 + vWp.z * 0.17 + uTime * 0.6);`);
    };
    const disc = (x, z, r, y) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; this.scene.add(m); return m; };
    disc(S.lake.x, S.lake.z, S.lake.r + 10, WATER_Y);
    this.tarnY = this.terrain.siteH.tarn;
    disc(S.tarn.x, S.tarn.z, S.tarn.r + 1.2, this.tarnY);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(720, 40), mat); strip.rotation.x = -Math.PI / 2; strip.position.set(0, -1.8, 50); this.scene.add(strip);
  }
  waterDepth(x, z) {
    const h = this.terrain.H(x, z);
    if (Math.hypot(x - S.lake.x, z - S.lake.z) < S.lake.r + 10 && h < WATER_Y) return WATER_Y - h;
    if (Math.hypot(x - S.tarn.x, z - S.tarn.z) < S.tarn.r + 1.2 && h < this.tarnY) return this.tarnY - h;
    return 0;
  }
  nearWater(x, z) {
    const a = smooth(30, 4, Math.hypot(x - S.lake.x, z - S.lake.z) - S.lake.r);
    const b = smooth(26, 6, Math.abs(z - gorgeZ(x)));
    const c = smooth(20, 3, Math.hypot(x - S.tarn.x, z - S.tarn.z) - S.tarn.r);
    return Math.max(a, b, c);
  }

  // ---------- physics ----------
  _physics() {
    const w = (this.phys = new CANNON.World({ gravity: new CANNON.Vec3(0, -22, 0) }));
    w.allowSleep = true;
    w.defaultContactMaterial.friction = 0.5; w.defaultContactMaterial.restitution = 0.05;
    const hf = new CANNON.Heightfield(this.terrain.heightMatrix(), { elementSize: CELL });
    const ground = new CANNON.Body({ mass: 0, shape: hf });
    ground.position.set(-HALF, 0, HALF); ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    w.addBody(ground);
    // the boulder
    const A = S.chuteA, hA = this.terrain.siteH.chuteA;
    this.boulderHome = new CANNON.Vec3(A.x, hA + 1.0, A.z);
    const b = (this.boulder = new CANNON.Body({ mass: 80, shape: new CANNON.Sphere(0.9), linearDamping: 0.12, angularDamping: 0.25 }));
    b.position.copy(this.boulderHome); b.sleepSpeedLimit = 0.15; b.sleepTimeLimit = 1.0;
    if (this.game.state.flags.b2open) b.position.set(S.chuteB.x, this.terrain.siteH.chuteB + 0.6, S.chuteB.z);
    w.addBody(b);
    this.boulderMesh = this.assets.mesh('Boulder'); this.scene.add(this.boulderMesh);
    this.boulderRumble = 0;
    // a few loose "play" boulders/crates would go here
  }
  resetBoulder() {
    const b = this.boulder; b.position.copy(this.boulderHome); b.velocity.setZero(); b.angularVelocity.setZero(); b.wakeUp();
  }

  // ---------- vegetation (tiled instancing) ----------
  _vegetation() {
    const T = this.terrain, rnd = this.rnd, q = this.game.quality, fbm = T.noise.fbm;
    const buckets = new Map();
    const dummy = new THREE.Object3D();
    const add = (name, x, z, s, yOff = 0, tilt = 0) => {
      const key = `${name}|${Math.floor((x + HALF) / TILE)}|${Math.floor((z + HALF) / TILE)}`;
      let a = buckets.get(key); if (!a) buckets.set(key, (a = []));
      dummy.position.set(x, T.H(x, z) + yOff, z); dummy.rotation.set((rnd() - 0.5) * tilt, rnd() * Math.PI * 2, (rnd() - 0.5) * tilt);
      dummy.scale.set(s, s * (0.9 + rnd() * 0.25), s); dummy.updateMatrix();
      a.push(dummy.matrix.clone());
    };
    // trees
    for (let gz = -HALF + 4; gz < HALF - 4; gz += 5) for (let gx = -HALF + 4; gx < HALF - 4; gx += 5) {
      const x = gx + (rnd() - 0.5) * 4.6, z = gz + (rnd() - 0.5) * 4.6;
      const h = T.H(x, z), sl = T.slope(x, z);
      const zone = zoneOf(x, z), wallX = Math.abs(x) > 172 || z > 318 || z < -330;
      if (sl > 0.95 || h < 1.2 || h > 92) { rnd(); continue; }
      if (T.trailD(x, z) < 4.5 || this.excluded(x, z)) continue;
      const clump = fbm(x * 0.012 + 77, z * 0.012 + 3, 2);
      let p, type;
      const r = rnd();
      if (wallX) { p = h < 80 ? 0.55 : 0.15; type = h > 62 ? 'PineSnow' : r < 0.5 ? 'PineA' : 'PineB'; }
      else if (zone === 1) { p = clump > 0.3 ? 0.42 : 0.025; type = r < 0.42 ? 'PineA' : r < 0.84 ? 'PineB' : 'Bush'; }
      else if (zone === 2) {
        p = 0.34 + clump * 0.2; const autumn = smooth(-70, -125, z);
        type = r < autumn * 0.55 ? 'Larch' : r < 0.52 ? 'PineA' : r < 0.94 ? 'PineB' : r < 0.97 ? 'DeadTree' : 'Bush';
        // thicker around the hidden brewery
        if (Math.hypot(x - S.brewery2.x, z - S.brewery2.z) < 40) p = 0.6;
      } else { p = 0.22 * smooth(84, 56, h) + 0.012; type = h > 64 ? (r < 0.8 ? 'PineSnow' : 'DeadTree') : r < 0.4 ? 'Larch' : r < 0.9 ? 'PineSnow' : 'DeadTree'; }
      if (rnd() > p) continue;
      const s = type === 'Bush' ? 0.8 + rnd() * 0.8 : 0.75 + rnd() * 0.7;
      add(type, x, z, s, -0.15, 0.06);
      if (!wallX) this.addCircle(x, z, type === 'Bush' ? 0.5 * s : 0.42 * s);
    }
    // a hand-placed grove hiding brewery 1 from the trail
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2, r = 14 + rnd() * 16, x = S.brewery1.x + Math.cos(a) * r, z = S.brewery1.z + Math.sin(a) * r;
      if (this.excluded(x, z, 2) || T.H(x, z) < 2) continue;
      const s = 0.9 + rnd() * 0.6; add(rnd() < 0.5 ? 'PineA' : 'PineB', x, z, s, -0.15, 0.05); this.addCircle(x, z, 0.42 * s);
    }
    // rocks
    for (let gz = -HALF + 5; gz < HALF - 5; gz += 9) for (let gx = -HALF + 5; gx < HALF - 5; gx += 9) {
      const x = gx + (rnd() - 0.5) * 8, z = gz + (rnd() - 0.5) * 8, h = T.H(x, z), zone = zoneOf(x, z);
      const wallX = Math.abs(x) > 172;
      const p = wallX ? 0.3 : zone === 1 ? 0.035 : zone === 2 ? 0.07 : 0.3;
      const r = rnd(), r2 = rnd();
      if (r > p || h < 0.5 || T.trailD(x, z) < 5 || this.excluded(x, z, 4)) continue;
      const s = (zone === 3 || wallX ? 0.7 + r2 * 2.0 : 0.5 + r2 * 1.1);
      add(this.assets.props.RockSnow && h > 80 && r2 < 0.6 ? 'RockSnow' : r2 < 0.33 ? 'RockA' : r2 < 0.66 ? 'RockB' : 'RockC', x, z, s, -0.2 * s, 0.3);
      if (!wallX && s > 0.6) this.addCircle(x, z, 0.8 * s);
    }
    // gorge-side & pass dressing
    for (let i = 0; i < 40; i++) {
      const x = -160 + i * 8 + rnd() * 4, side = rnd() < 0.5 ? -1 : 1, z = gorgeZ(x) + side * (9.5 + rnd() * 3);
      if (Math.abs(x) < 9) continue;
      add(rnd() < 0.5 ? 'RockA' : 'RockC', x, z, 0.5 + rnd() * 0.9, -0.2, 0.3);
    }
    // ground cover
    const hasFl = !!this.assets.props.FlowerA;
    const step = 2.3 / q.grass;
    for (let gz = -HALF + 20; gz < HALF - 20; gz += step) for (let gx = -190; gx < 190; gx += step) {
      const x = gx + (rnd() - 0.5) * step, z = gz + (rnd() - 0.5) * step, r = rnd();
      const zone = zoneOf(x, z), h = T.H(x, z);
      const p = zone === 1 ? 0.42 : zone === 2 ? 0.1 : h < 74 ? 0.16 : 0;
      if (r > p || h < 0.9 || T.trailD(x, z) < 1.8 || T.slope(x, z) > 0.8 || Math.abs(z - gorgeZ(x)) < 9) continue;
      let name = zone === 2 ? (r < 0.05 ? 'Fern' : 'GrassTuft') : 'GrassTuft';
      if (hasFl && zone !== 2 && r < p * 0.3) name = fbm(x * 0.03, z * 0.03, 2) > 0 ? (r < p * 0.17 ? 'FlowerA' : 'FlowerC') : (r < p * 0.2 ? 'FlowerB' : 'FlowerA');
      add(name, x, z, name === 'Fern' ? 0.8 + rnd() * 0.6 : name[0] === 'F' ? 1.4 + rnd() * 0.9 : 0.9 + rnd() * 1.1, -0.03);
    }
    // trail blazes
    let acc = 0;
    for (let i = 0; i < TRAIL.length - 1; i++) {
      const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], L = Math.hypot(bx - ax, bz - az);
      for (let d = (40 - acc) % 40; d < L; d += 40) {
        const t = d / L, nx = -(bz - az) / L, nz = (bx - ax) / L, sd = ((i + Math.round(d)) & 1) ? 2.4 : -2.4;
        const x = ax + (bx - ax) * t + nx * sd, z = az + (bz - az) * t + nz * sd;
        if (Math.abs(z - gorgeZ(x)) > 12 && !this.excluded(x, z, 0)) add('TrailMarker', x, z, 1.15);
      }
      acc = (acc + L) % 40;
    }
    const noShadow = new Set(['GrassTuft', 'Fern', 'FlowerA', 'FlowerB', 'FlowerC']), sway = new Set(['PineA', 'PineB', 'PineSnow', 'Larch', 'GrassTuft', 'Fern', 'Bush']);
    this.instCount = 0;
    for (const [key, mats] of buckets) {
      const name = key.split('|')[0];
      const im = new THREE.InstancedMesh(this.assets.geo(name), sway.has(name) ? swayMat : propMat, mats.length);
      for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
      im.castShadow = !noShadow.has(name) && !q.low; im.receiveShadow = true;
      im.computeBoundingSphere();
      this.scene.add(im); this.instCount += mats.length;
    }
  }

  // ---------- structures & puzzle pieces ----------
  _structures() {
    const g = this.game, f = g.state.flags, T = this.terrain;
    // trailhead
    this.place('Signpost', 2.2, 296.5, 0.4, 1.1); this.addCircle(2.2, 296.5, 0.25);
    this._bench(-4, 297, 0.6);
    this._page('p1', 2.2, 295.6, 1.5);
    this.place('Signpost', -8, 184, -0.6, 1.1); this.addCircle(-8, 184, 0.25);
    this._page('p2', -8.6, 183.2, 1.5);
    this._page('p3', 0, 73.5, 0.9); this.place('Cairn', 0, 73.5, 0, 0.7);
    this.place('Stump', S.stump.x, S.stump.z, 0, 1.7); this.addCircle(S.stump.x, S.stump.z, 0.55);
    this._page('p4', S.stump.x, S.stump.z, 1.35);
    // breweries
    this.brew = {};
    for (const id of ['b1', 'b2', 'b3']) {
      const s = S['brewery' + id[1]], sc = 1.15;
      const m = this.place('Brewery', s.x, s.z, s.rot, sc);
      const fx = Math.sin(s.rot), fz = Math.cos(s.rot), rx = Math.cos(s.rot), rz = -Math.sin(s.rot);
      this.addCircle(s.x - rx * 1.4, s.z - rz * 1.4, 2.9); this.addCircle(s.x + rx * 1.4, s.z + rz * 1.4, 2.9); this.addCircle(s.x + rx * 3.9 + fx * 0.6, s.z + rz * 3.9 + fz * 0.6, 1.4);
      const door = { x: s.x + fx * 4.1, z: s.z + fz * 4.1 };
      const mug = this.assets.mesh('Mug'); mug.scale.setScalar(5); mug.castShadow = false;
      mug.position.set(s.x, m.position.y + 9.5, s.z); mug.visible = false; this.scene.add(mug);
      if (!this._chim) { const pa = this.assets.geo('Brewery').attributes.position; let my = -1e9; for (let i = 0; i < pa.count; i++) my = Math.max(my, pa.getY(i)); let cx = 0, cz = 0, n = 0; for (let i = 0; i < pa.count; i++) if (pa.getY(i) > my - 0.05) { cx += pa.getX(i); cz += pa.getZ(i); n++; } this._chim = new THREE.Vector3(cx / n, my, cz / n); }
      const chim = this._chim.clone().multiplyScalar(sc).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.rot).add(m.position);
      this.brew[id] = { id, site: s, door, mesh: m, mug, chim };
      this.place('Lantern', s.x + fx * 5.2 + rx * 2.4, s.z + fz * 5.2 + rz * 2.4, s.rot, 1.1);
      this.place('Barrel', s.x + fx * 3.6 - rx * 3.4, s.z + fz * 3.6 - rz * 3.4, 0.3, 1.1); this.addCircle(s.x + fx * 3.6 - rx * 3.4, s.z + fz * 3.6 - rz * 3.4, 0.5);
      this._bench(s.x + fx * 7.5 - rx * 3.5, s.z + fz * 7.5 - rz * 3.5, s.rot + Math.PI);
      this.addInter({ x: door.x, z: door.z, r: 2.6, prompt: () => (this.unlocked(id) ? `Step into ${BREWERIES[id].name}` : `Try the door of ${BREWERIES[id].name}`), act: () => g.enterBrewery(id) });
    }
    this._page('p7', this.brew.b3.door.x + 1.6, this.brew.b3.door.z + 0.6, 1.4);
    this._campfire(S.brewery3.x + 7, S.brewery3.z + 6);

    // sheep pen
    const P = S.pen, R = 8, n = 25, gap = 3, a0 = 2.2; // gap faces south-west-ish
    for (let i = gap; i < n; i++) {
      const a = a0 + ((i + 0.5) / n) * Math.PI * 2, x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R;
      this.place('FencePiece', x, z, -a - Math.PI / 2, 1.02);
      const b0 = a0 + (i / n) * Math.PI * 2, b1 = a0 + ((i + 1) / n) * Math.PI * 2;
      this.addSeg(P.x + Math.cos(b0) * R, P.z + Math.sin(b0) * R, P.x + Math.cos(b1) * R, P.z + Math.sin(b1) * R, 0.25);
    }
    this.penBell = this.place('Bell', P.x + Math.cos(a0 - 0.12) * (R + 1), P.z + Math.sin(a0 - 0.12) * (R + 1), 0.6, 0.8);

    // gorge bridge + plates
    this.bridge = new THREE.Group(); this.bridge.position.set(BRIDGE.x, BRIDGE.y, BRIDGE.zN);
    for (let i = 0; i < 3; i++) { const m = this.assets.mesh('LogBridge'); m.position.z = 3.85 + i * 7.7; m.scale.set(BRIDGE.halfW * 2 / 1.6, 1, 7.75 / 8); this.bridge.add(m); }
    this.bridgeAng = f.bridgeDown ? 0 : -1.22; this.bridge.rotation.x = this.bridgeAng; this.scene.add(this.bridge);
    for (const sx of [-2.4, 2.4]) { this.place('GatePost', sx, BRIDGE.zN - 1.2, 0, 0.8); this.addCircle(sx, BRIDGE.zN - 1.2, 0.5); this.place('GatePost', sx, BRIDGE.zS + 1.2, 0, 0.5); this.addCircle(sx, BRIDGE.zS + 1.2, 0.4); }
    this.plates = {
      boot: { mesh: this.place('PlateBoot', S.plateBoot.x, S.plateBoot.z), x: S.plateBoot.x, z: S.plateBoot.z, down: false },
      paw: { mesh: this.place('PlatePaw', S.platePaw.x, S.platePaw.z), x: S.platePaw.x, z: S.platePaw.z, down: false },
      rock: { mesh: this.place('PlateRock', S.chuteB.x, S.chuteB.z, 0, 1.5, 0.05), x: S.chuteB.x, z: S.chuteB.z, down: false },
    };
    for (const k in this.plates) this.plates[k].y0 = this.plates[k].mesh.position.y;
    { // log rails so the old chute reads as a chute
      const A = S.chuteA, B = S.chuteB, dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, rot = Math.atan2(-uz, ux);
      for (let d = 1; d < L - 3; d += 3.4) for (const sd of [-5.2, 5.2]) {
        const x = A.x + ux * d - uz * sd, z = A.z + uz * d + ux * sd;
        const m = this.place('Log', x, z, rot, 1.1, 0.15); m.rotation.z = Math.atan2(this.H(x + ux * 1.5, z + uz * 1.5) - this.H(x - ux * 1.5, z - uz * 1.5), 3) ;
      }
      this.place('Signpost', A.x - ux * 5 + uz * 3, A.z - uz * 5 - ux * 3, rot, 1);
    }
    this.bridgeHold = 0;

    // camp + toll gate
    this._campfire(S.camp.x, S.camp.z); this._page('p5', S.camp.x + 2.6, S.camp.z - 1.5, 1.2); this.place('Log', S.camp.x - 2.6, S.camp.z + 1, 0.5); this.addCircle(S.camp.x - 2.6, S.camp.z + 1, 0.6);
    const gy = T.H(PASS.x, PASS.z);
    this.gate = this.assets.mesh('Gate'); this.gate.scale.set(2.6, 2.4, 2); this.gate.position.set(PASS.x, gy - 0.3, PASS.z); this.scene.add(this.gate);
    this.gateY0 = gy - 0.3; this.gateDrop = f.gateOpen ? 1 : 0;
    for (const sx of [-6.2, 6.2]) { const p = this.assets.mesh('GatePost'); p.scale.set(2, 2.3, 2); p.position.set(PASS.x + sx, T.H(PASS.x + sx, PASS.z) - 0.5, PASS.z); this.scene.add(p); }
    for (const [dx, sc] of [[-11, 3.2], [-16, 3.8], [11, 3.4], [16.5, 4]]) { const r = this.place(dx < 0 ? 'RockA' : 'RockB', PASS.x + dx, PASS.z - 1, dx, sc, -1.2); r.scale.y *= 1.4; }
    const nx = S.niche.x, nz = S.niche.z;
    this.place('Stump', nx, nz, 0, 1.6); this.addCircle(nx, nz, 0.5);
    this.nicheMug = this.assets.mesh('Mug'); this.nicheMug.scale.setScalar(2.2); this.nicheMug.position.set(nx, T.H(nx, nz) + 0.8, nz); this.nicheMug.visible = !!f.steinPlaced; this.scene.add(this.nicheMug);
    this.addInter({ x: nx, z: nz, r: 2.6, prompt: () => (f.gateOpen ? null : f.steinPlaced ? 'The stein waits for moonlight' : g.state.inv.stein ? 'Set the stein in the niche' : 'A stein-shaped niche'), act: () => g.useNiche() });
    // the stein on its ledge
    const L = S.ledge, ly = T.H(L.x, L.z);
    this.stein = { id: 'stein', x: L.x, z: L.z, mesh: this.assets.mesh('Mug'), taken: !!(f.steinFetched) };
    this.stein.mesh.scale.setScalar(2.2); this.stein.mesh.position.set(L.x, ly, L.z); this.stein.mesh.visible = !this.stein.taken; this.scene.add(this.stein.mesh);
    this.place('Cairn', L.x + 1.8, L.z - 1.2, 0, 1);

    // alpine: dig spot, bells, cross
    const D = S.dig;
    this.digMound = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 1), new THREE.MeshStandardMaterial({ color: 0xf4f7fb, flatShading: true, roughness: 1 }));
    this.digMound.scale.set(1, 0.45, 1); this.digMound.position.set(D.x, T.H(D.x, D.z), D.z); this.digMound.castShadow = true; this.scene.add(this.digMound);
    this._page('p6', D.x, D.z, 0.9);
    this.pages.p6.hidden = !f.dug; this.pages.p6.mesh.visible = !!f.dug && !g.state.pages.p6; if (f.dug) this.digMound.scale.set(1.2, 0.15, 1.2);
    this.bells = [];
    const landmarks = [['bell1', null], ['bell2', 'DeadTree'], ['bell3', 'Cairn']];
    landmarks.forEach(([k, lm], i) => {
      const s = S[k]; const m = this.place('Bell', s.x, s.z, i * 1.3, 1.25); this.addCircle(s.x, s.z, 0.8);
      if (lm === 'DeadTree') { this.place('DeadTree', s.x + 3.2, s.z - 1.5, 1, 1.9); this.addCircle(s.x + 3.2, s.z - 1.5, 0.6); }
      if (lm === 'Cairn') { this.place('Cairn', s.x - 2.6, s.z - 1.2, 0, 2.6); this.addCircle(s.x - 2.6, s.z - 1.2, 1.1); }
      this.bells.push({ mesh: m, swing: 0 });
      this.addInter({ x: s.x, z: s.z, r: 2.6, prompt: () => 'Ring the bell', act: () => g.ringBell(i) });
    });
    this.bellSeq = [];
    const Cx = S.cross;
    this.place('Cross', Cx.x, Cx.z, 0.4, 1.5); this.addCircle(Cx.x, Cx.z, 0.4);
    this.place('Flag', Cx.x + 2.5, Cx.z + 1.5, 0, 1.2); this.place('Cairn', Cx.x - 2.5, Cx.z + 2, 0, 1.3);
    this._bench(Cx.x - 5, Cx.z + 3.5, Math.PI * 0.8);
    this.addInter({ x: Cx.x, z: Cx.z, r: 3, prompt: () => (g.state.perks.gipfel ? (f.ended ? 'Read the carving' : 'Raise a Gipfel Gold to the sunrise') : 'Read the carving on the cross'), act: () => g.useCross() });
  }
  _bench(x, z, rot) {
    this.place('Bench', x, z, rot, 1.1); this.addCircle(x, z, 0.7);
    this.addInter({ x, z, r: 2.3, prompt: () => 'Rest on the bench', act: () => this.game.ui.openRest() });
  }
  _campfire(x, z) {
    this.place('Campfire', x, z, 0, 1.2); this.addCircle(x, z, 0.8);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 6), new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.9 }));
    fl.position.set(x, this.H(x, z) + 0.6, z); this.scene.add(fl);
    (this.fires ??= []).push(fl);
    this.addInter({ x, z, r: 2.8, prompt: () => 'Rest by the fire', act: () => this.game.ui.openRest() });
  }
  _page(id, x, z, y) {
    const m = this.assets.mesh('Page'); m.scale.setScalar(1.7); m.castShadow = false;
    m.position.set(x, this.H(x, z) + y, z); this.scene.add(m);
    const glow = this.game.fx.sprite('glow', 1.6); glow.position.set(0, 0.1, 0); glow.material.opacity = 0.55; m.add(glow);
    const p = (this.pages[id] = { id, x, z, mesh: m, baseY: m.position.y, kind: 'page' });
    if (this.game.state.pages[id]) m.visible = false;
    this.addInter({ x, z, r: 2.4, prompt: () => (!p.hidden && !this.game.state.pages[id] ? 'Read the note' : null), act: () => this.game.readPage(id) });
    return p;
  }
  unlocked(id) { const f = this.game.state.flags; return !!(id === 'b1' ? f.sheepHome : id === 'b2' ? f.b2open : f.bellsDone); }

  // ---------- forage ----------
  _forage() {
    const T = this.terrain, rnd = mulberry32(555), taken = new Set(this.game.state.taken);
    const spots = [];
    const free = (x, z) => { _v.x = x; _v.z = z; this.resolve(_v, 0.8); return Math.hypot(_v.x - x, _v.z - z) < 0.01; };
    const ok = (x, z) => !this.excluded(x, z, 1) && free(x, z) && T.slope(x, z) < 0.5 && T.H(x, z) > 1.3 && Math.abs(x) < 150 && spots.every((s) => Math.hypot(s[0] - x, s[1] - z) > 7);
    const scatter = (type, n, test, fixed = []) => {
      const list = [...fixed]; let guard = 0;
      while (list.length < n && guard++ < 4000) {
        const x = (rnd() - 0.5) * 300, z = -325 + rnd() * 640;
        if (ok(x, z) && test(x, z, T.H(x, z), T.trailD(x, z))) { list.push([x, z]); spots.push([x, z]); }
      }
      list.forEach(([x, z], i) => this._plant(type, `${type}${i}`, x, z, taken));
    };
    const z1 = (x, z) => zoneOf(x, z) === 1 && z < 312, z2 = (x, z) => zoneOf(x, z) === 2, z3 = (x, z) => zoneOf(x, z) === 3 && z > -322;
    scatter('hops', 11, (x, z, h, td) => z1(x, z) && td < 60, [[12, 281], [-22, 240]]);
    scatter('barley', 11, (x, z, h, td) => z1(x, z) && td < 70, [[-13, 268], [30, 215]]);
    scatter('elderflower', 9, (x, z, h, td) => z1(x, z) && td > 12, [[-40, 215]]);
    scatter('juniper', 9, (x, z) => z2(x, z), [[-30, 5]]);
    scatter('sprucetips', 8, (x, z) => z2(x, z), [[14, -40]]);
    scatter('chanterelle', 9, (x, z, h, td) => z2(x, z) && td > 8, [[-45, -35]]);
    scatter('moonbloom', 12, (x, z, h, td) => (z2(x, z) || (z3(x, z) && h < 74)) && td < 45, [[-8, -104], [12, -60], [-38, -182], [34, -176]]);
    scatter('edelweiss', 9, (x, z, h) => z3(x, z) && h > 72, [[-30, -258]]);
    scatter('gentian', 9, (x, z, h) => z3(x, z) && h > 56 && h < 92, [[30, -185]]);
    scatter('cloudberry', 9, (x, z, h) => z3(x, z) && h < 84, [[-10, -205]]);
  }
  _plant(type, id, x, z, taken) {
    const def = INGREDIENTS[type];
    let mat = propMat;
    if (type === 'moonbloom') mat = this.moonMat ??= Object.assign(propMat.clone(), { emissive: new THREE.Color(0x7fe9ff), emissiveIntensity: 0 });
    const m = this.assets.mesh(def.prop, mat); m.scale.setScalar(type === 'elderflower' ? 1.1 : 1.35); m.rotation.y = x * 7;
    m.position.set(x, this.H(x, z) - 0.03, z); this.scene.add(m);
    const e = { id, type, x, z, mesh: m, taken: taken.has(id), kind: 'forage' };
    m.visible = !e.taken;
    this.forage.push(e);
    this.addInter({ x, z, r: 2.2, prompt: () => (e.taken ? null : def.night && !this.game.sky.isNight ? `${def.name} — closed tight until moonlight` : `Pick ${def.name}`), act: () => this.game.pick(e) });
  }

  // ---------- optional set dressing (only if the props exist in props.glb) ----------
  _dressing() {
    const has = (n) => !!this.assets.props[n], T = this.terrain, rnd = mulberry32(31), L = S.lake;
    const shore = (a) => { for (let r = L.r + 12; r > 5; r -= 0.5) { const x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r; if (T.H(x, z) < 0.12) return [x, z, r]; } return null; };
    if (has('Reeds')) for (let a = 0; a < 6.28; a += 0.11) { if (rnd() < 0.45 || (a > 5.9 || a < 0.4)) continue; const p = shore(a); if (p) { const m = this.place('Reeds', p[0] - Math.cos(a) * rnd() * 1.5, p[1] - Math.sin(a) * rnd() * 1.5, rnd() * 6, 0.9 + rnd() * 0.6); m.position.y = Math.max(m.position.y, -0.5); m.castShadow = false; } }
    if (has('LilyPad')) for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, r = L.r * (0.55 + rnd() * 0.4); const m = this.assets.mesh('LilyPad'); m.position.set(L.x + Math.cos(a) * r, 0.03, L.z + Math.sin(a) * r); m.rotation.y = rnd() * 6; m.scale.setScalar(1 + rnd()); m.castShadow = false; this.scene.add(m); }
    if (has('Jetty')) { const a = 0.05, p = shore(a); if (p) { const x = p[0] - Math.cos(a) * 2.4, z = p[1] - Math.sin(a) * 2.4, rot = Math.atan2(-Math.cos(a), -Math.sin(a)); const m = this.assets.mesh('Jetty'); m.position.set(x, 0, z); m.rotation.y = rot; this.scene.add(m); this.decks.push({ x, z, sx: Math.sin(rot), sz: Math.cos(rot), halfW: 0.8, len: 3.1, y: 0.35 }); } }
    if (has('Cow')) for (const [x, z, r] of [[-40, 255, 1], [-52, 248, 4], [48, 262, 2.5], [-70, 150, 0.5]]) { const m = this.place('Cow', x, z, r, 1); this.addCircle(x, z, 0.9); this.cows.push({ x, z, t: 4 + rnd() * 8 }); }
    if (has('Haystack') || has('HayBale')) for (const [x, z] of [[34, 236], [-30, 160], [70, 215], [40, 150], [-58, 262]]) { this.place(has('Haystack') ? 'Haystack' : 'HayBale', x, z, rnd() * 6, 1.1); this.addCircle(x, z, 0.9); }
    if (has('Woodpile')) for (const id in this.brew) { const s = this.brew[id].site, rx = Math.cos(s.rot), rz = -Math.sin(s.rot), fx = Math.sin(s.rot), fz = Math.cos(s.rot); this.place('Woodpile', s.x - rx * 4.6 - fx * 1.5, s.z - rz * 4.6 - fz * 1.5, s.rot + Math.PI / 2, 1); this.addCircle(s.x - rx * 4.6 - fx * 1.5, s.z - rz * 4.6 - fz * 1.5, 0.9); }
    if (has('Marmot')) for (const [x, z] of [[34, -172], [-14, -214], [-40, -240], [44, -236], [10, -262], [-30, -160]]) { if (T.slope(x, z) > 0.7) continue; const m = this.place('Marmot', x, z, rnd() * 6, 1.15); this.marmots.push({ m, x, z, y: m.position.y, up: 1, alerted: false }); }
  }
  _updateDressing(dt) {
    const g = this.game, P = g.player.pos, D = g.dog.pos;
    for (const k of this.marmots) {
      const d = Math.min(Math.hypot(P.x - k.x, P.z - k.z), Math.hypot(D.x - k.x, D.z - k.z));
      if (d < 26 && d > 11) k.m.rotation.y += angDiff(k.m.rotation.y, Math.atan2(P.x - k.x, P.z - k.z)) * Math.min(1, dt * 4);
      if (d < 11 && !k.alerted) { k.alerted = true; g.audio.play('whistle', { pitch: 2.1, volume: 0.5 }); }
      if (d > 30) k.alerted = false;
      k.up = damp(k.up, k.alerted ? 0 : 1, k.alerted ? 9 : 1.5, dt);
      k.m.position.y = k.y - (1 - k.up) * 0.7; k.m.visible = k.up > 0.04;
    }
    for (const c of this.cows) { c.t -= dt; if (c.t <= 0) { c.t = 6 + Math.random() * 12; const d = Math.hypot(P.x - c.x, P.z - c.z); if (d < 55) g.audio.play('cowbell', { volume: clamp(1 - d / 55, 0.05, 0.8), pitch: 0.9 + Math.random() * 0.2 }); } }
  }

  // ---------- sheep ----------
  _sheep() {
    this.sheep = [];
    const home = this.game.state.flags.sheepHome;
    const starts = [[62, 176], [128, 172], [40, 128]];
    starts.forEach(([x, z], i) => {
      const actor = this.assets.actor('sheep');
      const s = { actor, x: home ? S.pen.x + Math.cos(i * 2.1) * 3 : x, z: home ? S.pen.z + Math.sin(i * 2.1) * 3 : z, h: i * 2, vx: 0, vz: 0, penned: home, wanderT: i, wx: 0, wz: 0, baaT: 5 + i * 7 };
      actor.root.scale.setScalar(1.05); this.scene.add(actor.root); this.sheep.push(s);
    });
  }
  _updateSheep(dt) {
    const g = this.game, dog = g.dog.pos, pl = g.player.pos, P = S.pen;
    let penned = 0;
    for (const s of this.sheep) {
      let fx = 0, fz = 0, alarm = 0;
      const dPen = Math.hypot(s.x - P.x, s.z - P.z);
      if (!s.penned) {
        const flee = (p, R, w) => { const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz); if (d < R && d > 0.01) { const k = (1 - d / R) * w; fx += (dx / d) * k; fz += (dz / d) * k; alarm = Math.max(alarm, 1 - d / R); } };
        flee(dog, 13, 2.2); flee(pl, 6, 1.0);
        for (const o of this.sheep) if (o !== s) { const dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz); if (d < 1.6 && d > 0.01) { fx += (dx / d) * 0.8; fz += (dz / d) * 0.8; } }
        // gentle pull toward the pen gate when being driven nearby (keeps it friendly)
        if (alarm > 0 && dPen < 48) {
          const ga = 2.2 + (1.5 / 25) * Math.PI * 2, mx = P.x + Math.cos(ga) * 10.5, mz = P.z + Math.sin(ga) * 10.5;
          const dm = Math.hypot(mx - s.x, mz - s.z), inside = dPen < 7.6 || dm < 3.2;
          const tx = inside ? P.x : mx, tz = inside ? P.z : mz, dt2 = Math.hypot(tx - s.x, tz - s.z) || 1;
          const wgt = dPen < 22 ? 2.4 : 1.1; fx += ((tx - s.x) / dt2) * wgt; fz += ((tz - s.z) / dt2) * wgt;
        }
        if (dPen > 75) { fx += ((P.x - s.x) / dPen) * 3; fz += ((P.z - s.z) / dPen) * 3; alarm = Math.max(alarm, 0.3); }
        if (dPen < 5.8) { s.penned = true; g.onSheepPenned(s); }
      } else penned++;
      s.wanderT -= dt;
      if (s.wanderT <= 0) { s.wanderT = 3 + Math.random() * 5; const a = Math.random() * 6.28, go = Math.random() < 0.55; s.wx = go ? Math.cos(a) * 0.5 : 0; s.wz = go ? Math.sin(a) * 0.5 : 0; }
      let tx, tz;
      if (alarm > 0.02) { const m = Math.hypot(fx, fz) || 1, sp = 1.6 + alarm * 4.2; tx = (fx / m) * sp; tz = (fz / m) * sp; }
      else { tx = s.wx; tz = s.wz; if (s.penned && dPen > 4.2) { tx = (P.x - s.x) * 0.3; tz = (P.z - s.z) * 0.3; } }
      s.vx = damp(s.vx, tx, 4, dt); s.vz = damp(s.vz, tz, 4, dt);
      const px = s.x, pz = s.z;
      _v.x = s.x + s.vx * dt; _v.z = s.z + s.vz * dt;
      if (this.terrain.slope(_v.x, _v.z) > 0.8 || this.terrain.H(_v.x, _v.z) < 0.6) { _v.x = px; _v.z = pz; s.wanderT = 0; }
      this.resolve(_v, 0.45); this.constrain(_v, px, pz);
      s.x = _v.x; s.z = _v.z;
      const sp = Math.hypot(s.vx, s.vz);
      if (sp > 0.15) s.h += angDiff(s.h, Math.atan2(s.vx, s.vz)) * Math.min(1, dt * 6);
      s.actor.root.position.set(s.x, this.H(s.x, s.z), s.z); s.actor.root.rotation.y = s.h;
      s.actor.play(sp > 0.25 ? 'Walk' : 'Idle'); s.actor.rate = sp > 0.25 ? clamp(sp / 0.7, 0.8, 3.2) : 1;
      s.actor.update(dt);
      s.baaT -= dt * (1 + alarm * 3);
      if (s.baaT <= 0) { s.baaT = 9 + Math.random() * 14; const d = Math.hypot(s.x - pl.x, s.z - pl.z); if (d < 60) g.audio.play('sheep', { volume: clamp(1 - d / 60, 0.05, 1) * 0.8, pitch: 0.9 + Math.random() * 0.25 }); }
    }
  }

  // ---------- fx ----------
  _fx() {
    // scent trail
    const N = 140; this.puffN = N; this.puffI = 0; this.puffBorn = new Float32Array(N).fill(-999);
    const pos = new Float32Array(N * 3).fill(-999);
    this.puffGeo = new THREE.BufferGeometry(); this.puffGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.puffs = new THREE.Points(this.puffGeo, new THREE.PointsMaterial({ map: this.game.fx.tex('glow'), color: 0xffd76a, size: 0.9, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.puffs.frustumCulled = false; this.scene.add(this.puffs);
    this.fireLight = new THREE.PointLight(0xff9a3c, 0, 26, 1.6); this.scene.add(this.fireLight);
  }
  puff(x, y, z) {
    const i = this.puffI++ % this.puffN, a = this.puffGeo.attributes.position.array;
    a[i * 3] = x; a[i * 3 + 1] = y + 0.35; a[i * 3 + 2] = z; this.puffBorn[i] = this.t; this.puffGeo.attributes.position.needsUpdate = true;
  }
  beacon(ent, color = 0xffe08a) {
    if (ent.beacon) return;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 16, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    m.position.set(ent.x, this.H(ent.x, ent.z) + 8, ent.z); this.scene.add(m); ent.beacon = m; this.beacons.push(m);
  }
  clearBeacon(ent) { if (ent.beacon) { this.scene.remove(ent.beacon); this.beacons.splice(this.beacons.indexOf(ent.beacon), 1); ent.beacon = null; } }

  // what should the dog track?
  sniffTarget(pos, range) {
    const g = this.game, st = g.state, f = st.flags, zone = zoneOf(pos.x, pos.z);
    if (zone === 1 && st.pages.p2 && !f.rev_b1) return { kind: 'brewery', id: 'b1', x: this.brew.b1.door.x, z: this.brew.b1.door.z, label: 'warm malt' };
    if (zone === 2 && st.pages.p4 && !f.rev_b2) return { kind: 'brewery', id: 'b2', x: this.brew.b2.door.x, z: this.brew.b2.door.z, label: 'juniper smoke' };
    if (zone === 3 && !f.dug && Math.hypot(pos.x - S.dig.x, pos.z - S.dig.z) < Math.max(range, 90)) return { kind: 'dig', x: S.dig.x, z: S.dig.z, label: 'something buried' };
    let best = null, bd = range;
    const night = g.sky.isNight;
    for (const e of this.forage) {
      if (e.taken || e.revealed || zoneOf(e.x, e.z) !== zone) continue;
      if (INGREDIENTS[e.type].night && !night) continue;
      const d = Math.hypot(e.x - pos.x, e.z - pos.z); if (d < bd) { bd = d; best = e; }
    }
    for (const id in this.pages) {
      const p = this.pages[id]; if (st.pages[id] || p.hidden || p.revealed || zoneOf(p.x, p.z) !== zone) continue;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z) * 0.8; if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // ---------- per-frame ----------
  update(dt) {
    const g = this.game, f = g.state.flags, pl = g.player, dog = g.dog;
    this.t += dt;
    // physics
    {
      const b = this.boulder, bx = b.position.x - pl.pos.x, bz = b.position.z - pl.pos.z, bd = Math.hypot(bx, bz);
      if (!f.b2open && bd < 1.6 && bd > 0.01 && Math.abs(b.position.y - 0.9 - pl.pos.y) < 1.6) {
        b.wakeUp(); const nx = bx / bd, nz = bz / bd, vp = pl.vel.x * nx + pl.vel.z * nz, vb = b.velocity.x * nx + b.velocity.z * nz;
        if (vp > vb) { b.velocity.x += (vp - vb) * nx; b.velocity.z += (vp - vb) * nz; }
        const pen = (1.6 - bd) * 0.5; b.position.x += nx * pen; b.position.z += nz * pen;
      }
    }
    this.phys.step(1 / 60, dt, 3);
    const b = this.boulder, rk = this.plates.rock;
    const dPl = Math.hypot(b.position.x - rk.x, b.position.z - rk.z);
    if (!f.b2open && dPl < 2.3 && b.velocity.length() < 6) { f.b2open = true; g.onBoulderHome(); }
    if (f.b2open) { b.linearDamping = 0.9; if (dPl > 0.3) { b.velocity.x += (rk.x - b.position.x) * dt * 6; b.velocity.z += (rk.z - b.position.z) * dt * 6; } }
    else {
      const dHome = Math.hypot(b.position.x - S.chuteA.x, b.position.z - S.chuteA.z), dCh = Math.hypot(b.position.x - S.chuteB.x, b.position.z - S.chuteB.z);
      if (b.position.y < this.H(b.position.x, b.position.z) - 2 || (dHome > 48 && dCh > 14) || (b.sleepState === CANNON.Body.SLEEPING && dHome > 7)) {
        this.stuckT = (this.stuckT ?? 0) + dt;
        if (this.stuckT > 2.5) { this.resetBoulder(); this.stuckT = 0; if (Math.hypot(pl.pos.x - S.chuteA.x, pl.pos.z - S.chuteA.z) < 80) g.ui.toast('The boulder trundles back to the top of the chute. Stubborn thing.'); }
      } else this.stuckT = 0;
    }
    this.boulderMesh.position.copy(b.position); this.boulderMesh.quaternion.copy(b.quaternion);
    const bv = b.velocity.length();
    this.boulderRumble -= dt;
    if (bv > 2.5 && this.boulderRumble <= 0) { this.boulderRumble = 0.5; g.audio.play('boulder', { volume: clamp(bv / 10, 0.2, 1) * smooth(70, 10, Math.hypot(b.position.x - pl.pos.x, b.position.z - pl.pos.z)) }); }
    rk.down = f.b2open;

    // gorge plates → bridge
    const pb = this.plates.boot, pp = this.plates.paw;
    const bootNow = Math.hypot(pl.pos.x - pb.x, pl.pos.z - pb.z) < 1.0, pawNow = Math.hypot(dog.pos.x - pp.x, dog.pos.z - pp.z) < 1.0;
    if (bootNow !== pb.down) { pb.down = bootNow; g.audio.play(bootNow ? 'plate_down' : 'plate_up'); if (bootNow && !f.bridgeDown && !pawNow) g.ui.toast(`Click. The boot-stone sinks… but the bridge wants paws on the other stone too. Aim at it and press F to send ${g.state.dogName}.`); }
    if (pawNow !== pp.down) { pp.down = pawNow; g.audio.play(pawNow ? 'plate_down' : 'plate_up', { pitch: 1.2 }); }
    if (!f.bridgeDown && bootNow && pawNow) { this.bridgeHold += dt; if (this.bridgeHold > 0.8) { f.bridgeDown = true; g.onBridgeDown(); } } else this.bridgeHold = 0;
    for (const k in this.plates) { const p = this.plates[k]; p.mesh.position.y = damp(p.mesh.position.y, p.y0 - (p.down ? 0.09 : 0), 12, dt); }
    this.bridgeAng = damp(this.bridgeAng, f.bridgeDown ? 0 : -1.22, 1.6, dt); this.bridge.rotation.x = this.bridgeAng;

    // toll gate
    if (f.steinPlaced && !f.gateOpen && g.sky.isNight) { f.gateOpen = true; g.onGateOpen(); }
    this.gateDrop = damp(this.gateDrop, f.gateOpen ? 1 : 0, 0.9, dt);
    this.gate.position.y = this.gateY0 - this.gateDrop * 7.4;

    this._updateSheep(dt); this._updateDressing(dt);

    // ambience bits
    const night = g.sky.night, t = this.t;
    if (this.moonMat) this.moonMat.emissiveIntensity = night * (0.9 + Math.sin(t * 2) * 0.25);
    for (const id in this.pages) { const p = this.pages[id]; if (p.mesh.visible) { p.mesh.rotation.y = t * 1.2; p.mesh.position.y = p.baseY + Math.sin(t * 2 + p.x) * 0.08; } }
    for (const m of this.beacons) m.material.opacity = 0.2 + Math.sin(t * 3) * 0.08;
    for (const id in this.brew) { const bw = this.brew[id]; bw.mug.visible = !!this.unlocked(id); if (bw.mug.visible) { bw.mug.rotation.y = t * 0.8; bw.mug.position.y = bw.mesh.position.y + 9.5 + Math.sin(t * 1.5) * 0.25; } }
    this.smokeT = (this.smokeT ?? 0) - dt;
    if (this.smokeT <= 0) { this.smokeT = 0.45; for (const id in this.brew) { const bw = this.brew[id]; if (this.unlocked(id) && bw.chim.distanceTo(pl.pos) < 160) g.fx.float(bw.chim.x, bw.chim.y + 0.2, bw.chim.z, 'smoke', { size: 0.9, life: 5, rise: 1.3, spread: 0.2, color: 0xe8e4dc, vx: 0.5 + g.sky.wind, grow: 0.5, alpha: 0.5 }); } }
    for (const bl of this.bells) { bl.swing = Math.max(0, bl.swing - dt); bl.mesh.rotation.z = Math.sin(t * 14) * 0.12 * bl.swing; }
    let nf = null, nd = 70;
    for (const fl of this.fires) { fl.scale.set(1 + Math.sin(t * 13 + fl.position.x) * 0.15, 1 + Math.sin(t * 17) * 0.2, 1 + Math.cos(t * 11) * 0.15); const d = fl.position.distanceTo(pl.pos); if (d < nd) { nd = d; nf = fl; } }
    if (nf) { this.fireLight.position.copy(nf.position).y += 0.6; this.fireLight.intensity = (30 + Math.sin(t * 15) * 6) * (0.35 + night * 0.65); } else this.fireLight.intensity = 0;
    this.nearFire = nf && nd < 12 ? 1 - nd / 12 : 0;
    // expire scent puffs
    const a = this.puffGeo.attributes.position.array; let ch = false;
    for (let i = 0; i < this.puffN; i++) if (this.puffBorn[i] > -900 && t - this.puffBorn[i] > 28) { a[i * 3 + 1] = -999; this.puffBorn[i] = -999; ch = true; }
    if (ch) this.puffGeo.attributes.position.needsUpdate = true;
  }
}
const _v = { x: 0, z: 0 };
