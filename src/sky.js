import * as THREE from 'three';
import { clamp, lerp, smooth, damp, mulberry32 } from './util.js';
import { windUniforms } from './assets.js';

const C = (h) => new THREE.Color(h);
const NIGHT_TOP = C(0x0b1433), NIGHT_HOR = C(0x2a4070), NIGHT_AMB = C(0x6f8fe0), DAY_TOP = C(0x2f7fd0), DAY_HOR = C(0xbfe1f4), DUSK_HOR = C(0xff9156), DUSK_TOP = C(0x4a5a9a);
const GREY_TOP = C(0x7d8894), GREY_HOR = C(0xb9c2c9);

export class Sky {
  constructor(game) {
    this.game = game;
    const scene = game.scene;
    this.time = 9; // hours
    this.dayLength = 720; // seconds per 24h
    this.weather = 'clear'; this.weatherT = 50; this.cloud = 0.1; this.rain = 0; this.fog = 0; this.snow = 0; this.wind = 0.3;
    this.target = { cloud: 0.1, rain: 0, fog: 0 };
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.night = 0;

    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5a6b3a, 1.0);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2dd, 3);
    this.sun.castShadow = true;
    const q = game.quality;
    this.sun.shadow.mapSize.set(q.shadow, q.shadow);
    const sc = this.sun.shadow.camera; sc.left = -65; sc.right = 65; sc.top = 65; sc.bottom = -65; sc.near = 10; sc.far = 420;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.FogExp2(0xbfe1f4, 0.003);

    // sky dome
    this.uni = { top: { value: C(0) }, hor: { value: C(0) }, sunDir: { value: this.sunDir }, sunCol: { value: C(0xffffff) }, moonDir: { value: new THREE.Vector3() }, night: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 24, 14), new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 moonDir; uniform float night;
        void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.0);
          vec3 col = mix(hor, top, pow(h, 0.55));
          col = mix(col, hor * 0.85, smoothstep(0.0, -0.25, d.y));
          float s = max(dot(d, sunDir), 0.0);
          col += sunCol * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.22 + pow(s, 3.0) * 0.08) * (1.0 - night);
          float m = max(dot(d, moonDir), 0.0);
          col += vec3(0.85, 0.9, 1.0) * (smoothstep(0.9992, 0.9995, m) * 1.2 + pow(m, 40.0) * 0.12) * night;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false;
    scene.add(this.dome);

    // stars
    const rnd = mulberry32(99), sp = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      sp[i * 3] = r * Math.cos(a) * 1700; sp[i * 3 + 1] = Math.abs(u) * 1700 + 20; sp[i * 3 + 2] = r * Math.sin(a) * 1700;
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9;
    scene.add(this.stars);

    // clouds
    this.clouds = new THREE.Group(); scene.add(this.clouds);
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.92, fog: false });
    const cg = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 22; i++) {
      const g = new THREE.Group();
      const n = 3 + ((rnd() * 4) | 0);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(cg, this.cloudMat);
        m.position.set((k - n / 2) * 22 + rnd() * 10, rnd() * 8, rnd() * 16);
        const s = 16 + rnd() * 16; m.scale.set(s * 1.3, s * 0.55, s);
        g.add(m);
      }
      g.position.set((rnd() - 0.5) * 1800, 230 + rnd() * 120, (rnd() - 0.5) * 1800);
      g.userData.rank = i / 22;
      this.clouds.add(g);
    }

    // distant peaks backdrop
    const pk = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rnd() * 0.1, r = 760 + rnd() * 420, h = 160 + rnd() * 300 + (Math.cos(a - Math.PI / 2) < -0.2 ? 0 : 120);
      const cone = new THREE.ConeGeometry(180 + rnd() * 160, h, 5 + ((rnd() * 3) | 0), 1).toNonIndexed();
      cone.rotateY(rnd() * 3); cone.translate(Math.cos(a) * r, h / 2 - 30, Math.sin(a) * r);
      const n = cone.attributes.position.count, col = new Float32Array(n * 3);
      for (let v = 0; v < n; v++) {
        const y = cone.attributes.position.getY(v), sn = y > h * 0.45 ? 1 : 0, j = 0.9 + rnd() * 0.2;
        col[v * 3] = (sn ? 0.93 : 0.36) * j; col[v * 3 + 1] = (sn ? 0.95 : 0.42) * j; col[v * 3 + 2] = (sn ? 1 : 0.46) * j;
      }
      cone.setAttribute('color', new THREE.BufferAttribute(col, 3)); cone.deleteAttribute('uv');
      pk.push(cone);
    }
    import('three/addons/utils/BufferGeometryUtils.js').then(({ mergeGeometries }) => {
      const m = new THREE.Mesh(mergeGeometries(pk), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false }));
      m.name = 'backdrop'; scene.add(m); this.backdrop = m;
    });

    // sea of cloud beyond the valley rim
    this.seaMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const sea = new THREE.Mesh(new THREE.RingGeometry(352, 2400, 48, 1), this.seaMat); sea.rotation.x = -Math.PI / 2; sea.position.y = 42; scene.add(sea);
    // precipitation
    const PN = q.particles;
    this.pN = PN; this.pPos = new Float32Array(PN * 3); this.pSeed = new Float32Array(PN);
    for (let i = 0; i < PN; i++) { this.pPos[i * 3] = (rnd() - 0.5) * 50; this.pPos[i * 3 + 1] = rnd() * 30; this.pPos[i * 3 + 2] = (rnd() - 0.5) * 50; this.pSeed[i] = rnd(); }
    const lineP = new Float32Array(PN * 6);
    this.rainGeo = new THREE.BufferGeometry(); this.rainGeo.setAttribute('position', new THREE.BufferAttribute(lineP, 3));
    this.rainMesh = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: 0xbcd4e6, transparent: true, opacity: 0.45, depthWrite: false }));
    this.rainMesh.frustumCulled = false; scene.add(this.rainMesh);
    this.snowGeo = new THREE.BufferGeometry(); this.snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3), 3));
    this.snowMesh = new THREE.Points(this.snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, map: game.fx.tex('glow'), transparent: true, opacity: 0.95, depthWrite: false }));
    this.snowMesh.frustumCulled = false; scene.add(this.snowMesh);

    // fireflies
    const FN = 60; this.fN = FN; this.fPos = new Float32Array(FN * 3); this.fSeed = [];
    for (let i = 0; i < FN; i++) this.fSeed.push([rnd() * 40 - 20, rnd() * 2.5 + 0.4, rnd() * 40 - 20, rnd() * 6]);
    this.flyGeo = new THREE.BufferGeometry(); this.flyGeo.setAttribute('position', new THREE.BufferAttribute(this.fPos, 3));
    this.flies = new THREE.Points(this.flyGeo, new THREE.PointsMaterial({ color: 0xe8ff8a, size: 0.4, map: game.fx.tex('glow'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.flies.frustumCulled = false; scene.add(this.flies);
    this._c1 = C(0); this._c2 = C(0); this._fogC = C(0);
  }

  get isNight() { return this.time >= 20.25 || this.time < 4.75; }
  hourString() { const h = Math.floor(this.time), m = Math.floor((this.time - h) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  setWeather(w) {
    this.weather = w; this.weatherT = 70 + Math.random() * 80;
    this.target = { clear: { cloud: 0.12, rain: 0, fog: 0 }, cloudy: { cloud: 0.7, rain: 0, fog: 0.1 }, fog: { cloud: 0.5, rain: 0, fog: 1 }, rain: { cloud: 1, rain: 1, fog: 0.3 } }[w];
  }

  update(dt, focus, cam, altitudeSnow) {
    const g = this.game;
    this.time = (this.time + (dt * 24) / this.dayLength * (g.timeScale ?? 1)) % 24;
    this.weatherT -= dt;
    if (this.weatherT <= 0) {
      const r = Math.random();
      this.setWeather(r < 0.5 ? 'clear' : r < 0.7 ? 'cloudy' : r < 0.83 ? 'fog' : 'rain');
    }
    this.cloud = damp(this.cloud, this.target.cloud, 0.12, dt);
    this.rain = damp(this.rain, this.target.rain, 0.15, dt);
    this.fog = damp(this.fog, this.target.fog, 0.12, dt);
    this.snow = altitudeSnow; // 0..1 : precipitation falls as snow up high
    this.wind = 0.25 + this.cloud * 0.4 + this.rain * 0.3 + altitudeSnow * 0.3;
    windUniforms.uTime.value += dt; windUniforms.uWind.value = this.wind;

    const a = ((this.time - 6) / 12) * Math.PI;
    const el = Math.sin(a);
    this.sunDir.set(Math.cos(a), el * 0.92, 0.38).normalize();
    const day = smooth(-0.14, 0.24, el), dusk = 1 - smooth(0.0, 0.42, Math.abs(el));
    this.night = 1 - day;
    const moonEyes = g.state?.perks?.weisse ? 1 : 0;

    const top = this._c1.copy(NIGHT_TOP).lerp(DAY_TOP, day).lerp(DUSK_TOP, dusk * 0.6 * (1 - this.night * 0.6));
    const hor = this._c2.copy(NIGHT_HOR).lerp(DAY_HOR, day).lerp(DUSK_HOR, dusk * 0.8 * smooth(-0.25, 0.05, el));
    const grey = this.cloud * 0.75 * (0.35 + day * 0.65);
    top.lerp(GREY_TOP, grey * day).multiplyScalar(1 - this.cloud * 0.25 * this.night);
    hor.lerp(GREY_HOR, grey * day);
    this.uni.top.value.copy(top); this.uni.hor.value.copy(hor);
    this.uni.sunCol.value.setRGB(1, lerp(0.95, 0.55, dusk), lerp(0.85, 0.3, dusk)).multiplyScalar(1 - this.cloud * 0.8);
    this.uni.moonDir.value.copy(this.sunDir).multiplyScalar(-1); this.uni.moonDir.value.y = Math.abs(this.uni.moonDir.value.y) * 0.8 + 0.25; this.uni.moonDir.value.normalize();
    this.uni.night.value = this.night;
    this.stars.material.opacity = this.night * (1 - this.cloud * 0.9);

    // lights
    const dim = 1 - this.cloud * 0.55;
    if (day > 0.02) {
      this.sun.color.setRGB(1, lerp(0.95, 0.62, dusk), lerp(0.86, 0.38, dusk));
      this.sun.intensity = 3.1 * day * dim;
      this._ld = this.sunDir;
    } else {
      this.sun.color.setRGB(0.62, 0.74, 1.0);
      this.sun.intensity = (1.25 + moonEyes * 0.9) * (1 - this.cloud * 0.4);
      this._ld = this.uni.moonDir.value;
    }
    const ld = this._ld;
    this.sun.position.set(focus.x + ld.x * 180, focus.y + Math.max(ld.y, 0.12) * 180, focus.z + ld.z * 180);
    this.sun.target.position.copy(focus);
    this.hemi.color.copy(top).lerp(hor, 0.6).lerp(NIGHT_AMB, this.night * 0.85); this.hemi.groundColor.setRGB(0.36, 0.40, 0.24).multiplyScalar(0.4 + day * 0.6);
    this.hemi.intensity = lerp(1.35 + moonEyes * 0.8, 1.4, day) * (1 - this.cloud * 0.15);

    // fog
    const fogC = this._fogC.copy(hor).lerp(top, 0.15);
    g.scene.fog.color.copy(fogC);
    g.scene.fog.density = 0.0026 + this.fog * 0.016 + this.rain * 0.004 + this.night * 0.0012;
    g.renderer.setClearColor(fogC);
    this.cloudMat.color.copy(hor).lerp(_white, 0.55 * day + 0.1).multiplyScalar(1 - this.cloud * 0.35);
    this.cloudMat.emissive.copy(hor).multiplyScalar(0.25);

    if (this.backdrop) { const k = Math.min(1, 0.72 + this.fog * 0.28 + this.rain * 0.2); this.backdrop.material.color.setScalar(1 - k); this.backdrop.material.emissive.copy(fogC).multiplyScalar(k); }
    this.seaMat.color.copy(fogC).lerp(_white, 0.25 * day);
    this.dome.position.copy(cam.position); this.stars.position.copy(cam.position);
    this.stars.rotation.y = this.time * 0.05;
    for (const c of this.clouds.children) {
      c.position.x += dt * (4 + this.wind * 10);
      if (c.position.x > 900) c.position.x = -900;
      c.visible = c.userData.rank < 0.25 + this.cloud * 0.9;
    }

    // precipitation around the camera
    const pr = this.rain, cp = cam.position, P = this.pPos, N = this.pN;
    const rainOn = pr > 0.03 && this.snow < 0.5, snowOn = (pr > 0.03 && this.snow >= 0.5) || this.snow > 0.85;
    this.rainMesh.visible = rainOn; this.snowMesh.visible = snowOn;
    if (rainOn || snowOn) {
      const fall = rainOn ? 26 : 2.2, wx = (rainOn ? 5 : 3) * this.wind;
      const count = Math.floor(N * (rainOn ? pr : Math.max(pr, (this.snow - 0.8) * 2)));
      const lp = this.rainGeo.attributes.position.array, spp = this.snowGeo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        y -= fall * dt * (0.8 + this.pSeed[i] * 0.4); x += wx * dt + (snowOn ? Math.sin(y * 2 + this.pSeed[i] * 30) * dt * 0.8 : 0);
        if (y < -4) y += 30; if (x > 25) x -= 50;
        // keep box centred on the camera
        const rx = ((((x - cp.x + 25) % 50) + 50) % 50) - 25, rz = ((((z - cp.z + 25) % 50) + 50) % 50) - 25;
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
        const X = cp.x + rx, Y = cp.y + y - 8, Z = cp.z + rz;
        if (rainOn) { lp[i * 6] = X; lp[i * 6 + 1] = Y; lp[i * 6 + 2] = Z; lp[i * 6 + 3] = X + wx * 0.03; lp[i * 6 + 4] = Y + 0.75; lp[i * 6 + 5] = Z; }
        else { spp[i * 3] = X; spp[i * 3 + 1] = Y; spp[i * 3 + 2] = Z; }
      }
      if (rainOn) { this.rainGeo.setDrawRange(0, count * 2); this.rainGeo.attributes.position.needsUpdate = true; }
      else { this.snowGeo.setDrawRange(0, count); this.snowGeo.attributes.position.needsUpdate = true; }
    }

    // fireflies near the player on calm nights below the snow
    const fo = this.night * (1 - this.rain) * (1 - smooth(0.0, 0.3, altitudeSnow)) * (focus.y < 60 ? 1 : 0);
    this.flies.material.opacity = damp(this.flies.material.opacity, fo * 0.9, 1, dt);
    if (this.flies.material.opacity > 0.01) {
      const t = windUniforms.uTime.value;
      for (let i = 0; i < this.fN; i++) {
        const s = this.fSeed[i];
        const x = focus.x + s[0] + Math.sin(t * 0.3 + s[3]) * 3, z = focus.z + s[2] + Math.cos(t * 0.23 + s[3] * 2) * 3;
        this.fPos[i * 3] = x; this.fPos[i * 3 + 1] = g.world.terrain.H(x, z) + s[1] + Math.sin(t + s[3]) * 0.4; this.fPos[i * 3 + 2] = z;
      }
      this.flyGeo.attributes.position.needsUpdate = true;
    }
  }
}
const _white = new THREE.Color(1, 1, 1);
