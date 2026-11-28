import * as THREE from 'three';
import { clamp, damp, angDiff } from './util.js';
import { gorgeZ, GORGE_HALF, SITES, zoneOf } from './layout.js';

export class Dog {
  constructor(game) {
    this.game = game;
    this.actor = game.assets.actor('dog');
    this.actor.root.rotation.order = 'YXZ';
    game.scene.add(this.actor.root);
    this.pos = new THREE.Vector3(2.5, 0, 297); this.heading = Math.PI; this.speed = 0;
    this.state = 'follow'; this.phase = ''; this.target = null; this.timer = 0; this.idleT = 0; this.energy = 100;
    this.emote = null; this.emoteT = 0; this.trail = 0; this.carry = null; this.barkT = 0; this.pitch = 0; this.pantT = 6; this.lostT = 0;
  }
  get name() { return this.game.state.dogName; }
  get noseRange() { return this.game.state.perks.porter ? 130 : 65; }
  doEmote(name, t) { this.emote = name; this.emoteT = t; if (name === 'Bark') this.actor.play('Bark', { once: true, fade: 0.08 }); }
  bark(excited) { this.game.audio.play(excited ? 'bark2' : 'bark', { volume: this.vol(), count: excited ? 2 : 1 }); this.doEmote('Bark', 0.6); }
  vol() { return clamp(1.15 - this.pos.distanceTo(this.game.player.pos) / 60, 0.15, 1); }
  bubble(e) { this.game.fx.float(this.pos.x, this.pos.y + 1.15, this.pos.z, e, { size: 0.6, life: 1.8, rise: 0.5, spread: 0 }); }
  spend(n) { if (!this.game.state.perks.porter) this.energy = Math.max(0, this.energy - n); }
  tooTired() {
    if (this.energy >= 12) return false;
    this.game.audio.play('whine', { volume: 0.8 }); this.state = 'stay'; this.doEmote('Sit', 3); this.bubble('💤');
    this.game.ui.toast(`${this.name} flops down, tongue out. A good scratch behind the ears (E) or a rest would help.`);
    return true;
  }

  command(cmd) {
    const g = this.game, ui = g.ui;
    if (this.state === 'fetch') { if (cmd !== 'come' || !this.target?.isStick) ui.toast(`${this.name} is busy fetching — one job at a time.`, 2); return; }
    if (this.state === 'pet') return;
    if (cmd === 'come') {
      g.audio.play('whistle'); if (this.state === 'fetch' && this.target?.isStick && !this.carry) return; this.state = 'follow'; this.target = null; this.dropCarry();
      setTimeout(() => this.bark(false), 450);
      return;
    }
    if (cmd === 'stay') {
      if (this.state === 'stay') { this.state = 'follow'; ui.toast(`${this.name}: free!`, 1.6); }
      else { this.state = 'stay'; this.target = null; ui.toast(`${this.name}: stay.`, 1.6); }
      g.audio.play('ui_click');
      return;
    }
    if (cmd === 'sniff') {
      if (this.state === 'track') { this.state = 'follow'; this.target = null; ui.toast(`${this.name} lets the scent go.`, 1.8); return; }
      if (this.tooTired()) return;
      const t = g.world.sniffTarget(this.pos, this.noseRange);
      this.state = 'track'; this.phase = 'sniff'; this.timer = 1.3; this.target = t; this.speed = 0;
      g.audio.play('sniff', { volume: this.vol() });
      return;
    }
    if (cmd === 'go') {
      const a = g.aim; if (!a) { g.audio.play('error'); return; }
      if (this.tooTired()) return;
      const w = g.world, st = w.stein;
      g.audio.play('whistle', { pitch: 1.2, volume: 0.6 });
      g.pingAim();
      if (!st.taken && Math.hypot(a.x - st.x, a.z - st.z) < 7.5) { this.state = 'fetch'; this.phase = 'out'; this.target = st; this.fetchT = 0; this.spend(8); ui.toast(`${this.name} eyes the ledge… and scrambles up!`, 2.5); return; }
      const pp = w.plates.paw;
      if (Math.hypot(a.x - pp.x, a.z - pp.z) < 3) { this.state = 'goto'; this.target = { x: pp.x, z: pp.z }; this.spend(2); return; }
      const za = zoneOf(a.x, a.z), zd = zoneOf(this.pos.x, this.pos.z), fl = g.state.flags, lo = Math.min(za, zd), hi = Math.max(za, zd);
      if (za !== zd && !((lo > 1 || fl.bridgeDown) && (hi < 3 || fl.gateOpen))) { g.audio.play('whine'); ui.toast(`${this.name} can't get there from here.`, 2); return; }
      this.state = 'goto'; this.target = { x: a.x, z: a.z }; this.spend(2);
    }
  }
  dropCarry() { if (this.carry) { this.actor.root.remove(this.carry.mesh); this.game.scene.add(this.carry.mesh); this.carry.mesh.position.set(this.pos.x, this.pos.y, this.pos.z); this.carry.mesh.scale.setScalar(2.2); this.carry.x = this.pos.x; this.carry.z = this.pos.z; this.carry = null; } }

  // steer toward a point; returns remaining distance
  go(tx, tz, max, dt, stop = 0.5) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
    if (d < stop) { this.speed = damp(this.speed, 0, 12, dt); return d; }
    const want = Math.atan2(dx, dz);
    this.heading += angDiff(this.heading, want) * Math.min(1, dt * (d < 2 ? 14 : 8));
    this.speed = damp(this.speed, Math.min(max, 1.2 + (d - stop) * 2.4), 6, dt);
    const px = this.pos.x, pz = this.pos.z, k = d < 1.5 ? 1 : 0; // go straight in when close
    const hx = k ? dx / d : Math.sin(this.heading), hz = k ? dz / d : Math.cos(this.heading);
    this.pos.x += hx * this.speed * dt; this.pos.z += hz * this.speed * dt;
    const w = this.game.world;
    w.resolve(this.pos, 0.3); w.constrain(this.pos, px, pz);
    return d;
  }
  face(x, z, dt) { this.heading += angDiff(this.heading, Math.atan2(x - this.pos.x, z - this.pos.z)) * Math.min(1, dt * 7); }

  update(dt) {
    const g = this.game, w = g.world, pl = g.player, P = pl.pos, perks = g.state.perks;
    const dP = Math.hypot(P.x - this.pos.x, P.z - this.pos.z);
    const run = 9.6 * (perks.radler ? 1.15 : 1);
    let idleAnim = 'Idle';
    this.emoteT -= dt; if (this.emoteT <= 0) this.emote = null;
    if (this.state !== 'track' && this.state !== 'fetch') this.energy = Math.min(100, this.energy + dt * 1.2);

    if (this.state === 'follow') {
      const ph = pl.heading, fx = Math.sin(ph), fz = Math.cos(ph), rx = -Math.cos(ph), rz = Math.sin(ph);
      const inGorge = Math.abs(P.z - gorgeZ(P.x)) < GORGE_HALF + 2.5;
      const lead = inGorge ? -1.6 : pl.speed > 5.5 ? 2.6 : 0.3, side = inGorge ? 0 : 1.5;
      const tx = P.x + fx * lead + rx * side, tz = P.z + fz * lead + rz * side;
      if (pl.speed > 0.3) { this.idleT = 0; this.wander = null; this.wandered = false; } else this.idleT += dt;
      if (!this.wander && !this.wandered && this.idleT > 3 && Math.random() < dt * 0.35) { const a = Math.random() * 6.28; this.wander = { x: P.x + Math.cos(a) * 4.5, z: P.z + Math.sin(a) * 4.5, t: 2.6 }; this.wandered = true; }
      if (this.wander) {
        const d = this.go(this.wander.x, this.wander.z, 3.2, dt, 0.5); this.wander.t -= dt * (d < 0.7 ? 1 : 0.25);
        if (d < 0.7) idleAnim = 'Sniff';
        if (this.wander.t <= 0) this.wander = null;
      } else {
        const d = this.go(tx, tz, dP > 6 || pl.speed > 5 ? run : 4.5, dt, pl.speed > 0.5 ? 0.6 : 1.3);
        if (d < 1.4 && this.idleT > 0.4) { this.face(P.x, P.z, dt * 0.5); if (this.idleT > 9) idleAnim = 'Sit'; }
      }
      if (dP > 45) { this.lostT += dt; if (this.lostT > 2.5) { this.pos.set(P.x - fx * 3, 0, P.z - fz * 3); w.constrain(this.pos, P.x, P.z); this.lostT = 0; } } else this.lostT = 0;
      this.pantT -= dt * (pl.speed > 5.5 ? 1 : 0.15);
      if (this.pantT <= 0) { this.pantT = 7 + Math.random() * 6; g.audio.play('pant', { volume: 0.35 * this.vol() }); }
    } else if (this.state === 'goto') {
      const d = this.go(this.target.x, this.target.z, run, dt, 0.25);
      if (d < 0.3) { this.state = 'stay'; this.bark(false); }
    } else if (this.state === 'stay') {
      this.speed = damp(this.speed, 0, 12, dt); idleAnim = 'Sit';
      if (dP < 12) this.face(P.x, P.z, dt * 0.4);
    } else if (this.state === 'pet') {
      this.go(this.target.x, this.target.z, 7, dt, 0.12); idleAnim = 'Sit';
      this.heading += angDiff(this.heading, pl.heading) * Math.min(1, dt * 5);
      this.timer -= dt; if (this.timer <= 0) this.state = 'follow';
    } else if (this.state === 'track') {
      const t = this.target;
      if (this.phase === 'sniff') {
        idleAnim = 'Sniff'; this.speed = 0; this.timer -= dt;
        if (this.timer <= 0) {
          if (!t) { this.state = 'follow'; this.bubble('❓'); g.audio.play('whine', { volume: 0.6 }); g.ui.toast(g.sky.isNight ? `${this.name} sniffs in a slow circle… nothing new within nose-shot.` : `${this.name} sniffs in a slow circle… nothing new nearby. (Some things only bloom at night.)`); }
          else { this.phase = 'lead'; this.bubble('❗'); this.bark(true); this.spend(10); g.ui.toast(t.label ? `${this.name} has caught the scent of ${t.label}! Follow the golden trail.` : `${this.name}'s nose is onto something. Follow!`, 3); }
        }
      } else if (this.phase === 'lead') {
        const arrive = t.kind === 'brewery' ? 2.2 : t.kind === 'dig' ? 0.8 : 1.5;
        if (dP > 17) { // wait for the human
          this.speed = damp(this.speed, 0, 10, dt); this.face(P.x, P.z, dt);
          this.barkT -= dt; if (this.barkT <= 0) { this.barkT = 3.5; this.bark(false); }
        } else {
          const px = this.pos.x, pz = this.pos.z;
          const d = this.go(t.x, t.z, 8.2, dt, arrive);
          this.trail += Math.hypot(this.pos.x - px, this.pos.z - pz);
          if (this.trail > 2.2) { this.trail = 0; w.puff(this.pos.x, this.pos.y, this.pos.z); }
          if (d <= arrive + 0.1) {
            if (t.kind === 'dig') { this.phase = 'dig'; this.timer = 3.2; }
            else { this.phase = 'point'; this.timer = 25; this.bubble('⭐'); this.bark(true); g.onDogFound(t); }
          }
        }
      } else if (this.phase === 'dig') {
        idleAnim = 'Dig'; this.speed = 0; this.timer -= dt;
        this.barkT -= dt; if (this.barkT <= 0) { this.barkT = 0.45; g.audio.play('dig', { volume: this.vol() }); g.fx.burst(this.pos.x, this.pos.y + 0.2, this.pos.z, 3, 0xffffff); }
        if (this.timer <= 0) { this.phase = 'point'; this.timer = 25; this.bark(true); g.onDogFound(t); }
      } else { // point
        idleAnim = 'Sit'; this.speed = damp(this.speed, 0, 12, dt); this.face(P.x, P.z, dt);
        this.timer -= dt; if (dP < 4.5 || this.timer <= 0) { this.state = 'follow'; this.target = null; }
      }
    } else if (this.state === 'fetch') {
      const t = this.target;
      this.fetchT = (this.fetchT || 0) + dt;
      if (this.fetchT > 16) { // never get stuck on an unreachable throw
        this.fetchT = 0;
        if (this.carry) { const c = this.carry; this.actor.root.remove(c.mesh); this.carry = null; this.state = 'follow'; this.pos.set(P.x + 1, 0, P.z + 1); g.onFetched(c); }
        else { this.state = 'follow'; if (t.isStick) { g.scene.remove(t.mesh); g.stick = null; } }
        return;
      }
      if (this.phase === 'out') {
        const d = this.go(t.x, t.z, run, dt, 0.5);
        if (d < 0.7 && !t.flying) {
          this.phase = 'back'; this.carry = t; t.taken = true; g.scene.remove(t.mesh); this.actor.root.add(t.mesh);
          t.mesh.position.set(0, 0.42, 0.62); t.mesh.rotation.set(0, 0, 0); t.mesh.scale.setScalar(t.carryScale ?? 1.3); g.audio.play('pickup', { volume: 0.6 }); this.bark(true);
        }
      } else {
        const d = this.go(P.x, P.z, run, dt, 1.5);
        if (d < 1.7) { const c = this.carry; this.actor.root.remove(c.mesh); this.carry = null; this.state = 'follow'; this.fetchT = 0; g.onFetched(c); }
      }
    }

    // ground / water
    const depth = w.waterDepth(this.pos.x, this.pos.z), gy = w.groundAt(this.pos.x, this.pos.z);
    this.pos.y = depth > 0.45 ? gy + depth - 0.45 : gy;
    const hx = Math.sin(this.heading), hz = Math.cos(this.heading);
    const slope = depth > 0.45 ? 0 : Math.atan2(w.groundAt(this.pos.x + hx * 0.5, this.pos.z + hz * 0.5) - w.groundAt(this.pos.x - hx * 0.5, this.pos.z - hz * 0.5), 1.0);
    this.pitch = damp(this.pitch, clamp(-slope, -0.7, 0.7), 8, dt);
    const R = this.actor.root; R.position.copy(this.pos); R.rotation.y = this.heading; R.rotation.x = this.pitch;
    // animation
    const A = this.actor;
    if (this.speed > 4.2) { A.play('Run'); A.rate = clamp(this.speed / 5.2, 0.9, 2.0); }
    else if (this.speed > 0.35) { A.play('Walk'); A.rate = clamp(this.speed / 1.3, 0.8, 2.6); }
    else if (this.emote && this.emote !== 'Bark') { A.play(this.emote); A.rate = 1; }
    else if (this.emote === 'Bark') { A.rate = 1; }
    else { A.play(idleAnim); A.rate = 1; }
    A.update(dt);
  }
}
