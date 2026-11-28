import * as THREE from 'three';
import { Terrain } from './terrain.js';
import { Assets } from './assets.js';
import { Sky } from './sky.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Dog } from './dog.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Fx } from './fx.js';
import { AudioEngine } from './audio.js';
import { INGREDIENTS, BREWERIES, RECIPES } from './data.js';
import { SITES, zoneOf, gorgeZ } from './layout.js';
import { clamp, damp, smooth } from './util.js';

const SAVE_KEY = 'hoppy-trails-save-v1';
const params = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);

class Game {
  constructor() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const low = params.get('q') === 'low' || (coarse && params.get('q') !== 'high');
    this.quality = low ? { low: true, shadow: 1024, particles: 500, grass: 0.62, pr: Math.min(devicePixelRatio, 1.5) } : { shadow: 2048, particles: 1500, grass: 1, pr: Math.min(devicePixelRatio, 2) };
    this.mode = 'loading'; this.timeScale = 1; this.muted = false; this.aim = null; this.saveT = 0; this.t = 0; this.musicMood = '';
    this.state = this.loadSave() || this.freshState();
  }
  freshState() { return { v: 1, dogName: 'Juno', inv: {}, seen: {}, perks: {}, pages: {}, flags: {}, taken: [], pets: 0, time: 9, pos: null, started: false }; }
  loadSave() {
    if (params.has('fresh')) return null;
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.v === 1 ? s : null; } catch { return null; }
  }
  save() {
    if (this.mode !== 'play' || this.noSave) return;
    const s = this.state; s.time = this.sky.time; s.pos = [this.player.safe.x, this.player.safe.z, this.player.yaw];
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* private mode */ }
  }
  clearSave() { this.noSave = true; try { localStorage.removeItem(SAVE_KEY); } catch { /* */ } }

  async init() {
    const canvas = $('#game');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(this.quality.pr); r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.25, 2600);
    addEventListener('resize', () => { r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); });
    this.input = new Input(canvas);
    document.body.classList.toggle('touch', this.input.touch);
    this.audio = new AudioEngine();
    this.fx = new Fx(this.scene);
    this.assets = new Assets();
    const loading = $('#loading');
    await this.assets.load((p) => (loading.textContent = `Packing the rucksack… ${Math.round(p * 100)}%`));
    loading.textContent = 'Raising mountains…'; await new Promise((res) => setTimeout(res, 30));
    this.terrain = new Terrain(7);
    this.ui = new UI(this);
    this.sky = new Sky(this);
    this.sky.time = this.state.time ?? 9;
    this.world = new World(this);
    this.ui.buildMapBase();
    this.player = new Player(this); this.dog = new Dog(this);
    if (this.state.pos) { const [x, z, yaw] = this.state.pos; this.player.pos.set(x, 0, z); this.player.yaw = yaw || 0; this.dog.pos.set(x + 1.5, 0, z + 1); }
    this.player.pos.y = this.world.groundAt(this.player.pos.x, this.player.pos.z); this.player.safe.copy(this.player.pos);
    // aim ring
    this.aimRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 28), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.aimRing.rotation.x = -Math.PI / 2; this.aimRing.renderOrder = 5; this.scene.add(this.aimRing);

    // title wiring
    loading.textContent = ''; this.mode = 'title';
    const start = $('#start'), cont = $('#continue'), name = $('#dogname');
    start.disabled = false;
    if (this.state.started) { cont.classList.remove('hidden'); start.textContent = 'Start a new walk'; start.classList.add('ghost'); name.value = this.state.dogName; }
    start.onclick = () => {
      const nm = (name.value.trim() || 'Juno').slice(0, 14);
      if (this.state.started) { this.clearSave(); sessionStorage.setItem('hoppy-new', nm); location.reload(); return; }
      this.state.dogName = nm; this.begin(true);
    };
    cont.onclick = () => this.begin(false);
    const pending = sessionStorage.getItem('hoppy-new');
    if (pending) { sessionStorage.removeItem('hoppy-new'); this.state.dogName = pending; name.value = pending; }
    if (params.has('autostart')) this.begin(!this.state.started);
    this.clock = new THREE.Clock();
    r.setAnimationLoop(() => this.frame());
    addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    addEventListener('pagehide', () => this.save());
    const wake = () => { if (this.mode !== 'loading' && this.mode !== 'title') this.audio.start().catch(() => {}); };
    addEventListener('pointerdown', wake); addEventListener('keydown', wake); addEventListener('touchend', wake);
    if (params.has('fps')) $('#fps').classList.remove('hidden');
  }

  begin(isNew) {
    this.audio.start().catch(() => {});
    $('#title').style.opacity = 0; setTimeout(() => $('#title').classList.add('hidden'), 1000);
    $('#hud').classList.add('on'); document.body.classList.add('playing');
    this.mode = 'play'; this.input.enabled = true; this.state.started = true;
    this.player.yaw = this.state.pos ? this.player.yaw : 0;
    if (isNew) {
      setTimeout(() => this.ui.toast(`Morning. Boots laced, ${this.state.dogName} vibrating with joy. There's a note on the signpost.`, 6), 1200);
      if (!this.input.touch) setTimeout(() => this.ui.toast('Click the view to look around with the mouse.', 4), 5200);
    } else this.ui.toast(`Back on the trail. ${this.state.dogName} never left.`, 4);
  }

  // ---------- story events ----------
  get dn() { return this.state.dogName; }
  objective() {
    const st = this.state, f = st.flags, p = st.pages, d = this.dn, P = this.player.pos;
    if (!p.p1) return ['Trailhead', 'Read the note pinned to the signpost.'];
    if (!f.bridgeDown) {
      const C = 'I · The Meadow';
      if (!p.p2) return [C, `Follow the red-and-white blazes north. Press Q and let ${d} sniff out wild ingredients on the way.`];
      if (!f.rev_b1) return [C, `Ask ${d} to track the smell of warm malt (Q), and follow the golden trail.`];
      if (!f.sheepHome) return [C, `Bring the three stray sheep home to the fold (${this.world.sheep.filter((s) => s.penned).length}/3). They run from ${d} — get behind them, or send ${d} with F.`];
      if (!st.perks.helles && !st.perks.radler && P.z > 85) return [C, 'Brew something at the Almstube — hops, barley and elderflower all grow in the meadow. Then head north to the gorge.'];
      return [C, P.z < 80 ? `The bridge wants two stones pressed at once: boots on one, paws on the other. Look at the paw-stone and press F to send ${d}.` : 'Find a way across the gorge to the north.'];
    }
    if (!f.gateOpen) {
      const C = 'II · The Forest';
      if (!p.p4) return [C, 'Follow the trail into the forest.'];
      if (!f.rev_b2) return [C, `Ask ${d} to track the juniper smoke (Q).`];
      if (!f.b2open) return [C, 'The Hollow Root’s lock wants weight. Find the boulder at the top of the old chute (uphill, east of the brewery) and give it a shove.'];
      if (!p.p5) return [C, 'Brew at the Hollow Root if you like — a Wacholder Dunkel keeps out the cold. Then follow the trail up to the Toll Gate.'];
      if (!f.steinFetched) return [C, `Wim’s stein is on the rock ledge east of the campfire. Look at the ledge and press F to send ${d} up.`];
      if (!f.steinPlaced) return [C, 'Set the stein in the niche beside the Toll Gate.'];
      return [C, 'The gatekeeper only works nights. Rest by the fire until nightfall.'];
    }
    if (!f.ended) {
      const C = 'III · The High Country';
      if (!f.dug) return [C, `Something is buried up here under the snow. Ask ${d}'s nose (Q).`];
      if (!p.p6) return [C, `Read what ${d} dug up.`];
      if (!f.bellsDone) return [C, 'Ring the three bells in order: where the water sleeps, where the old tree stands, beside the stone man.'];
      if (!st.perks.gipfel) return [C, 'Brew Gipfel Gold at the Gipfelstube: 2 edelweiss, 1 gentian, 1 cloudberry, 1 moonbloom (it only opens at night).'];
      return [C, 'Carry the Gipfel Gold up to the summit cross.'];
    }
    return ['Epilogue', `The valley is yours. Wander, forage, brew what's left — and scratch ${d} behind the ears.`];
  }
  give(k, n = 1) { this.state.inv[k] = (this.state.inv[k] || 0) + n; }
  pick(e) {
    const def = INGREDIENTS[e.type];
    if (def.night && !this.sky.isNight) { this.audio.play('error'); this.ui.toast('The moonbloom is shut tight as a fist. It only opens by moonlight.', 3.5); return; }
    e.taken = true; e.mesh.visible = false; this.world.clearBeacon(e); this.state.taken.push(e.id); this.give(e.type);
    this.audio.play('pickup'); this.fx.burst(e.x, this.world.H(e.x, e.z) + 0.6, e.z, 7);
    if (!this.state.seen[e.type]) { this.state.seen[e.type] = true; this.ui.toast(`${def.icon} ${def.name} — ${def.desc}`, 5.5); this.audio.play('discover', { volume: 0.6 }); }
    this.save();
  }
  readPage(id) {
    const p = this.world.pages[id];
    this.state.pages[id] = true; if (p) { p.mesh.visible = false; this.world.clearBeacon(p); }
    this.audio.play('page'); this.ui.showPage(id);
  }
  afterPage(id) {
    if (id === 'p1') this.ui.toast(`Tip: press ${this.input.touch ? '👃' : 'Q'} any time — ${this.dn} will sniff out the nearest interesting thing and lead you to it.`, 7);
    if (id === 'p2') this.ui.toast(`${this.dn}'s nose is already twitching. ${this.input.touch ? '👃' : 'Q'} — track the malt!`, 5);
    this.save();
  }
  enterBrewery(id) {
    if (!this.world.unlocked(id)) { this.audio.play('error'); this.ui.toast(BREWERIES[id].locked, 6); if (!this.state.flags['rev_' + id]) this.state.flags['rev_' + id] = true; return; }
    this.state.flags['rev_' + id] = true;
    this.audio.play('ui_open'); this.indoors = true; this.ui.openBrewery(id); this.ui.onClose = () => { this.indoors = false; };
  }
  brew(rid) {
    const r = RECIPES[rid], inv = this.state.inv;
    if (this.state.perks[rid] || !Object.entries(r.needs).every(([k, n]) => (inv[k] || 0) >= n)) return;
    for (const [k, n] of Object.entries(r.needs)) inv[k] -= n;
    this.state.perks[rid] = true;
    this.audio.play('brew'); setTimeout(() => this.audio.play('pour'), 1500); setTimeout(() => this.audio.play('sip_cheers'), 2700);
    this.ui.openBrewery(this.ui.brewId); this.ui.onClose = () => { this.indoors = false; this.player.act('Cheer', 1.1); this.dog.bark(true); };
    this.ui.toast(`${r.icon} You brewed ${r.name}! ${r.perk}: ${r.perkDesc}`, 7, true);
    if (rid === 'porter') this.dog.energy = 100;
    if (rid === 'helles') this.player.stamina = 140;
    this.save();
  }
  onSheepPenned() {
    const n = this.world.sheep.filter((s) => s.penned).length;
    this.audio.play('cowbell');
    if (n < 3) this.ui.toast(`Sheep ${n} of 3 is home. ${this.dn} looks unbearably pleased.`, 3.5);
    else {
      this.state.flags.sheepHome = true; this.state.flags.rev_b1 = true; this.world.bells && (this.world.penBell.rotation.z = 0.2);
      this.audio.play('bell'); setTimeout(() => this.audio.play('quest'), 600);
      this.ui.toast('All three sheep are home. Somewhere a bolt slides back — the Almstube is open!', 6, true);
      this.dog.bark(true); this.save();
    }
  }
  onBoulderHome() {
    this.audio.play('plate_down'); this.audio.play('gate'); setTimeout(() => this.audio.play('quest'), 900);
    this.ui.toast('THUNK. The boulder settles onto the stone and the Hollow Root’s door swings open.', 6, true); this.save();
  }
  onBridgeDown() {
    this.audio.play('gate'); setTimeout(() => this.audio.play('quest'), 1200);
    this.ui.toast('Two stones, two friends. The bridge creaks down across the gorge.', 6, true);
    setTimeout(() => { if (this.dog.state === 'stay') this.dog.state = 'follow'; }, 2500); this.save();
  }
  onGateOpen() {
    this.audio.play('gate'); setTimeout(() => this.audio.play('quest'), 1300);
    this.ui.toast('Moonlight pools in the stein. Something clanks, and the Toll Gate grinds open.', 7, true); this.save();
  }
  onDogFound(t) {
    const f = this.state.flags, w = this.world;
    if (t.kind === 'brewery') {
      f['rev_' + t.id] = true; this.audio.play('discover');
      this.ui.toast(`${this.dn} found it — ${BREWERIES[t.id].name}! Good dog.`, 5, true);
    } else if (t.kind === 'dig') {
      f.dug = true; const p = w.pages.p6; p.hidden = false; p.mesh.visible = true; w.digMound.scale.set(1.2, 0.15, 1.2); w.beacon(p);
      this.audio.play('discover'); this.ui.toast(`${this.dn} has dug something out of the snow!`, 5, true);
    } else {
      t.revealed = true; w.beacon(t, t.kind === 'page' ? 0xfff2c0 : t.type === 'moonbloom' ? 0x9eeaff : 0xffe08a);
      this.audio.play('discover', { volume: 0.5 });
    }
    this.save();
  }
  throwStick() {
    const pl = this.player, d = this.dog;
    if (this.stick || pl.busy > 0 || !['follow', 'stay'].includes(d.state)) return;
    const m = this.assets.mesh('Stick'); m.scale.setScalar(1.3);
    const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    m.position.set(pl.pos.x + fx * 0.5, pl.pos.y + 1.7, pl.pos.z + fz * 0.5); this.scene.add(m);
    pl.heading = Math.atan2(fx, fz); pl.act('Cheer', 0.7);
    this.stick = { isStick: true, mesh: m, x: m.position.x, z: m.position.z, flying: true, carryScale: 1.1, vx: fx * 12 + pl.vel.x, vy: 6.5, vz: fz * 12 + pl.vel.z };
    this.audio.play('whistle', { pitch: 1.4, volume: 0.4 });
    d.state = 'fetch'; d.phase = 'out'; d.target = this.stick; d.fetchT = 0; d.bark(true);
  }
  updateStick(dt) {
    const s = this.stick; if (!s || !s.flying) return;
    const m = s.mesh, px = m.position.x, pz = m.position.z;
    s.vy -= 20 * dt; m.position.x += s.vx * dt; m.position.y += s.vy * dt; m.position.z += s.vz * dt;
    m.rotation.x += dt * 9; m.rotation.y += dt * 4;
    this.world.constrain(m.position, px, pz);
    const g = Math.max(this.world.groundAt(m.position.x, m.position.z), this.world.waterDepth(m.position.x, m.position.z) > 0 ? this.world.H(m.position.x, m.position.z) + this.world.waterDepth(m.position.x, m.position.z) : -99);
    if (m.position.y <= g + 0.08) { m.position.y = g + 0.08; s.flying = false; m.rotation.set(0, m.rotation.y, 0); this.audio.play(this.world.waterDepth(m.position.x, m.position.z) > 0 ? 'splash' : 'step_grass', { volume: 0.5 }); }
    s.x = m.position.x; s.z = m.position.z;
  }
  onFetched(c) {
    if (c && c.isStick) {
      this.scene.remove(c.mesh); this.stick = null; this.state.fetches = (this.state.fetches || 0) + 1;
      this.dog.energy = Math.min(100, this.dog.energy + 12); this.fx.float(this.dog.pos.x, this.dog.pos.y + 0.9, this.dog.pos.z, '❤️'); this.audio.play('pant', { volume: 0.5 });
      const n = this.state.fetches;
      if (n === 1) this.ui.toast(`${this.dn} drops the stick on your foot and stares at it. Then at you. Then at it.`, 4.5);
      else if (n % 8 === 0) this.ui.toast(`Fetch number ${n}. ${this.dn} could do this until the mountains wear down.`, 4);
      return;
    }
    this.state.inv.stein = 1; this.state.flags.steinFetched = true;
    this.audio.play('discover'); this.ui.toast(`${this.dn} drops Wim’s lucky stein at your feet, only slightly slobbered. Good dog!`, 6, true);
    this.fx.float(this.dog.pos.x, this.dog.pos.y + 1, this.dog.pos.z, '❤️'); this.save();
  }
  useNiche() {
    const st = this.state, f = st.flags;
    if (st.inv.stein) {
      st.inv.stein = 0; f.steinPlaced = true; this.world.nicheMug.visible = true; this.audio.play('plate_down', { pitch: 1.4 });
      if (!this.sky.isNight) this.ui.toast('The stein fits the niche perfectly. Nothing happens. The gatekeeper only works nights — the campfire is a fine place to wait.', 7);
      this.save();
    } else if (!f.steinPlaced) { this.audio.play('error'); this.ui.toast('A niche shaped exactly like a beer stein. Of course it is.', 4); }
    else this.ui.toast('The stein waits patiently for the moon.', 3);
  }
  ringBell(i) {
    const w = this.world, f = this.state.flags;
    w.bells[i].swing = 1.6; this.audio.play('bell', { pitch: [1, 1.19, 0.84][i] });
    if (f.bellsDone) return;
    w.bellSeq.push(i);
    const ok = w.bellSeq.every((v, k) => v === k);
    if (!ok) { w.bellSeq = i === 0 ? [0] : []; if (i !== 0) setTimeout(() => { this.audio.play('error'); this.ui.toast('The echo dies away. Not that order… the bells forget, and wait.', 4); }, 900); }
    else if (w.bellSeq.length === 3) {
      f.bellsDone = true; setTimeout(() => { this.audio.play('quest'); this.ui.toast('Three bells answer each other across the snow — and up the slope, ice cracks off a door. The Gipfelstube is open.', 7, true); }, 1200); this.save();
    } else this.ui.toast(['The first bell rolls out across the tarn…', 'The second answers from the old tree…'][w.bellSeq.length - 1], 3);
  }
  useCross() {
    const st = this.state;
    if (st.perks.gipfel && !st.flags.ended) return this.startEnding();
    if (!st.pages.p8) { st.pages.p8 = true; this.audio.play('page'); }
    this.ui.showPage('p8', false);
    this.ui.onClose = () => { if (!st.perks.gipfel) this.ui.toast('It feels like there should be a beer in your hand for this. The Gipfelstube’s last recipe…', 5); };
  }
  pet() {
    const pl = this.player, d = this.dog, h = pl.heading;
    const far = pl.pos.distanceTo(d.pos) > 2.2; pl.busy = far ? 0.5 : 0; d.wander = null;
    setTimeout(() => pl.act('Pet', 1.6), far ? 450 : 0); d.state = 'pet'; d.timer = far ? 2.5 : 1.9;
    d.target = { x: pl.pos.x - Math.cos(h) * 0.5 + Math.sin(h) * 0.12, z: pl.pos.z + Math.sin(h) * 0.5 + Math.cos(h) * 0.12 };
    d.energy = Math.min(100, d.energy + 45); this.state.pets++;
    for (let i = 0; i < 3; i++) setTimeout(() => this.fx.float(d.pos.x, d.pos.y + 0.8, d.pos.z, '❤️'), 300 + i * 350);
    setTimeout(() => this.audio.play('pant', { volume: 0.6 }), 400);
    const n = this.state.pets;
    if (n === 1) this.ui.toast(`${this.dn} leans her whole weight into your hand. Energy restored.`, 4);
    else if (n % 10 === 0) this.ui.toast(`${n} ear-scratches and counting. ${this.dn} would like the record to show this is not enough.`, 4);
  }
  async rest(hour) {
    this.resting = true;
    await this.ui.fade(true);
    if (hour != null) { this.sky.time = hour; this.sky.setWeather('clear'); this.sky.cloud = 0.1; this.sky.rain = 0; this.sky.fog = 0; }
    this.player.stamina = this.player.maxStamina; this.dog.energy = 100;
    await new Promise((r) => setTimeout(r, 500));
    await this.ui.fade(false);
    this.resting = false;
    this.ui.toast(hour == null ? 'A moment’s peace. You both feel better.' : hour > 12 ? 'Night settles over the valley. The stars come out all at once.' : 'Dawn. Dew on everything. A dog nose in your ear.', 4.5);
    this.save();
  }
  toggleMute() { this.muted = !this.muted; this.audio.setMuted(this.muted); }
  pingAim() { if (this.aim) this.fx.burst(this.aim.x, this.aim.y + 0.3, this.aim.z, 6, 0xffe08a); }

  async startEnding() {
    this.mode = 'cine'; this.input.enabled = false; document.exitPointerLock?.();
    await this.ui.fade(true);
    $('#hud').classList.remove('on');
    const C = SITES.cross, w = this.world, pl = this.player, d = this.dog;
    this.sky.time = 5.5; this.sky.setWeather('clear'); this.sky.weatherT = 999; this.sky.cloud = 0.25; this.sky.rain = 0; this.sky.fog = 0; this.timeScale = 0.85;
    pl.pos.set(C.x + 2.2, 0, C.z + 1.2); pl.pos.y = w.groundAt(pl.pos.x, pl.pos.z); pl.heading = Math.PI / 2; pl.vel.set(0, 0, 0);
    d.pos.set(C.x + 2.3, 0, C.z + 0.55); d.heading = Math.PI / 2; d.state = 'stay'; d.speed = 0;
    this.cineT = 0; this.state.pages.p8 = true;
    this.audio.setMusic('finale'); this.musicMood = 'finale';
    await this.ui.fade(false);
    const el = $('#ending'), line = $('#endline'); el.classList.remove('hidden');
    const say = async (html, hold) => { line.innerHTML = html; line.classList.add('on'); await new Promise((r) => setTimeout(r, hold)); line.classList.remove('on'); await new Promise((r) => setTimeout(r, 1500)); };
    await new Promise((r) => setTimeout(r, 1500));
    await say('You carried it all the way up.', 4500);
    this.audio.play('pour');
    await say(`Edelweiss. Gentian. A cloudberry. One flower that only opens by moonlight.`, 5000);
    pl.act('Cheer', 1.2); this.audio.play('sip_cheers'); setTimeout(() => d.bark(true), 700);
    await say('“The best beer is the one you had to hike to.”', 5000);
    for (let i = 0; i < 4; i++) setTimeout(() => this.fx.float(d.pos.x, d.pos.y + 0.8, d.pos.z, '❤️'), i * 500);
    await say(`“The best company is the one that hiked with you.”<br>— Greta, Wim &amp; Bramble`, 6000);
    line.innerHTML = `<h1>Hoppy <i style="color:#e0a43a">Trails</i></h1>Thank you for walking with us.<br><span style="font-size:.6em">For two hikers and one very good border collie mix.</span><br><button class="btn" id="endbtn">Keep wandering with ${this.dn}</button>`;
    line.classList.add('on');
    $('#endbtn').onclick = async () => {
      await this.ui.fade(true); el.classList.add('hidden'); line.classList.remove('on');
      this.state.flags.ended = true; this.timeScale = 1; this.sky.weatherT = 60; this.mode = 'play'; this.input.enabled = true; d.state = 'follow'; $('#hud').classList.add('on');
      this.save(); await this.ui.fade(false);
    };
  }

  // ---------- frame ----------
  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.t += dt;
    const { input, player: pl, dog, world: w, ui, camera: cam } = this;
    input.poll();
    if (this.auto) { const dx = this.auto.x - pl.pos.x, dz = this.auto.z - pl.pos.z; if (Math.hypot(dx, dz) < (this.auto.r || 1)) this.auto = null; else { pl.yaw = Math.atan2(-dx, -dz); input.move.x = 0; input.move.y = 1; input.sprint = !!this.auto.run; } }
    const acts = input.take();
    if (this.mode === 'play') {
      for (const a of acts) {
        if (ui.modalOpen) { if (['pause', 'interact', 'confirm', 'journal'].includes(a)) ui.close(); continue; }
        if (this.resting) continue;
        if (a === 'interact') { const it = w.nearestInter(pl.pos.x, pl.pos.z); if (it) it.act(); else if (pl.pos.distanceTo(dog.pos) < 5.5 && pl.busy <= 0 && dog.state !== 'fetch') this.pet(); }
        else if (a === 'jump') pl.jump();
        else if (a === 'throw') this.throwStick();
        else if (a === 'journal') ui.openJournal('pages');
        else if (a === 'map') ui.openJournal('map');
        else if (a === 'help' || a === 'pause') ui.openHelp();
        else if (['sniff', 'go', 'come', 'stay'].includes(a)) dog.command(a);
      }
      const frozen = ui.modalOpen || this.resting;
      pl.update(dt, input, frozen); dog.update(dt); w.update(dt); this.updateStick(dt);
      pl.updateCamera(dt, input, cam, frozen);
      // aim point for "send dog"
      cam.getWorldDirection(_dir);
      const hit = this.terrain.raycast(cam.position, _dir, 75);
      if (hit > 0) {
        _aim.copy(cam.position).addScaledVector(_dir, hit);
        const dPl = Math.hypot(_aim.x - pl.pos.x, _aim.z - pl.pos.z);
        this.aim = dPl > 2.5 && dPl < 65 ? _aim : null;
      } else this.aim = null;
      this.aimRing.visible = !!this.aim && !frozen;
      if (this.aim) { this.aimRing.position.set(_aim.x, w.groundAt(_aim.x, _aim.z) + 0.12, _aim.z); const s = 1 + Math.sin(this.t * 5) * 0.08; this.aimRing.scale.set(s, s, s); }
      // prompt
      if (!frozen) {
        const it = w.nearestInter(pl.pos.x, pl.pos.z);
        ui.setPrompt(it ? it._p : pl.pos.distanceTo(dog.pos) < 5.5 && dog.state !== 'fetch' && pl.busy <= 0 ? `Scratch ${this.dn} behind the ears` : null);
      } else ui.setPrompt(null);
      this.saveT += dt; if (this.saveT > 12) { this.saveT = 0; this.save(); }
    } else if (this.mode === 'title') {
      pl.update(dt, { move: { x: 0, y: 0 }, sprint: false, keys: new Set() }, true); dog.update(dt); w.update(dt);
      const a = this.t * 0.06 + 0.5, cx = 1, cz = 297, cy = w.H(cx, cz);
      cam.position.set(cx + Math.sin(a) * 8.5, cy + 2.6 + Math.sin(this.t * 0.2) * 0.3, cz + Math.cos(a) * 8.5);
      cam.position.y = Math.max(cam.position.y, w.H(cam.position.x, cam.position.z) + 1);
      cam.lookAt(cx, cy + 1.5, cz - 1.5);
      this.aimRing.visible = false;
    } else if (this.mode === 'cine') {
      this.cineT += dt;
      pl.update(dt, { move: { x: 0, y: 0 }, sprint: false, keys: new Set() }, true); dog.update(dt); w.update(dt);
      const C = SITES.cross, a = Math.PI + 0.5 - this.cineT * 0.022, R = 10.5 - Math.min(3.5, this.cineT * 0.06);
      cam.position.set(C.x + 2 + Math.cos(a) * R, pl.pos.y + 2.1 + this.cineT * 0.012, C.z + 1 - Math.sin(a) * R);
      cam.lookAt(C.x + 10, pl.pos.y + 2.0, C.z + 2.5);
      this.aimRing.visible = false;
    }
    const snow = this.terrain ? this.terrain.snowAt(pl.pos.x, pl.pos.z) : 0;
    this.sky.update(dt, pl.pos, cam, Math.max(snow, smooth(56, 68, pl.pos.y)));
    this.fx.update(dt);
    // audio
    const zone = zoneOf(pl.pos.x, pl.pos.z);
    this.audio.update(dt, { wind: clamp(this.sky.wind * 0.8, 0, 1), rain: this.sky.rain * (snow > 0.5 ? 0.15 : 1), forest: zone === 2 ? 1 : zone === 1 ? 0.5 : 0.12, altitude: clamp((pl.pos.y - 20) / 100, 0, 1), night: this.sky.night, water: w.nearWater(pl.pos.x, pl.pos.z), snow, indoors: this.indoors ? 1 : 0, fire: w.nearFire || 0 });
    if (this.mode !== 'cine') {
      const mood = this.mode === 'title' ? 'meadow' : this.indoors ? 'brewery' : this.sky.night > 0.6 ? 'night' : zone === 1 ? 'meadow' : zone === 2 ? 'forest' : 'summit';
      if (mood !== this.musicMood) { this.musicMood = mood; this.audio.setMusic(mood); }
    }
    if (this.mode === 'play') ui.update(dt);
    this.renderer.render(this.scene, cam);
    // adaptive quality: if the device struggles, shed pixels first, then shadows
    if (this.mode === 'play') {
      this._pa = (this._pa ?? 0.016) * 0.97 + dt * 0.03; this._pt = (this._pt || 0) + dt;
      if (this._pt > 6 && this._pa > 1 / 27 && (this._deg || 0) < 2) {
        this._deg = (this._deg || 0) + 1; this._pt = 0; this._pa = 0.016;
        if (this._deg === 1) this.renderer.setPixelRatio(Math.min(this.quality.pr, 1));
        else { this.sky.sun.castShadow = false; this.renderer.setPixelRatio(0.75); }
      }
    }
    if (params.has('fps')) { this._fa = (this._fa || 0) * 0.95 + dt * 0.05; if ((this._fc = (this._fc || 0) + 1) % 20 === 0) $('#fps').textContent = `${(1 / this._fa).toFixed(0)} fps · ${this.renderer.info.render.triangles} tris · ${this.renderer.info.render.calls} calls`; }
  }
}
const _dir = new THREE.Vector3(), _aim = new THREE.Vector3();

const game = new Game();
window.G = game;
// debug helpers for automated play-testing
game.debug = {
  tp: (x, z) => { game.player.pos.set(x, game.world.groundAt(x, z), z); game.dog.pos.set(x + 1.5, 0, z + 1.5); game.dog.state = 'follow'; },
  time: (h) => { game.sky.time = h; },
  weather: (w) => { game.sky.setWeather(w); const t = game.sky.target; game.sky.cloud = t.cloud; game.sky.rain = t.rain; game.sky.fog = t.fog; },
  giveAll: (n = 5) => { for (const k in INGREDIENTS) { game.give(k, n); game.state.seen[k] = true; } },
  go: (x, z, run = true, r = 1) => { game.auto = { x, z, run, r }; },
  aimAt: (x, z) => {
    const pl = game.player, cam = game.camera, d = new THREE.Vector3(); let best = 0.3, be = 1e9;
    pl.yaw = Math.atan2(-(x - pl.pos.x), -(z - pl.pos.z));
    for (let p = -0.2; p < 1.1; p += 0.01) {
      pl.pitch = p; pl.camDist = 7.2; pl.updateCamera(0.016, { consumeLook: () => ({ x: 0, y: 0 }), keys: new Set() }, cam, false);
      cam.getWorldDirection(d); const h = game.terrain.raycast(cam.position, d, 75); if (h < 0) continue;
      const e = Math.hypot(cam.position.x + d.x * h - x, cam.position.z + d.z * h - z); if (e < be) { be = e; best = p; }
    }
    pl.pitch = best; return be;
  },
  look: (yaw, pitch = 0.3) => { game.player.yaw = yaw; game.player.pitch = pitch; },
};
game.init().catch((e) => { console.error(e); $('#loading').textContent = 'Something went wrong: ' + e.message; });
