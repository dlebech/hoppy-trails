import * as THREE from 'three';
import { clamp, damp, angDiff, smooth } from './util.js';
import { zoneOf } from './layout.js';

export class Player {
  constructor(game) {
    this.game = game;
    this.actor = game.assets.actor('hiker');
    game.scene.add(this.actor.root);
    this.pos = new THREE.Vector3(0, 0, 296); this.vel = new THREE.Vector3(); this.vy = 0; this.heading = Math.PI;
    this.grounded = true; this.stamina = 100; this.tired = 0; this.speed = 0; this.stepAcc = 0; this.busy = 0; this.busyAnim = null;
    this.yaw = 0; this.pitch = 0.32; this.camDist = 7; this.inWater = 0; this.cold = 0; this.safe = new THREE.Vector3(0, 0, 296);
  }
  get maxStamina() { return this.game.state.perks.helles ? 140 : 100; }
  act(anim, time) { this.busy = time; this.busyAnim = anim; this.actor.play(anim, { once: anim === 'Cheer' }); }
  update(dt, input, frozen) {
    const g = this.game, w = g.world, T = w.terrain, perks = g.state.perks;
    const f = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }, r = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
    let mx = input.move.x, my = input.move.y;
    if (frozen || this.busy > 0) { mx = my = 0; }
    this.busy = Math.max(0, this.busy - dt);
    const moving = Math.hypot(mx, my) > 0.05;
    let depth = w.waterDepth(this.pos.x, this.pos.z);
    if (depth > 0 && w.groundAt(this.pos.x, this.pos.z) > w.terrain.H(this.pos.x, this.pos.z) + depth) depth = 0;
    this.inWater = depth;
    const snow = T.snowAt(this.pos.x, this.pos.z);
    this.cold = damp(this.cold, snow > 0.4 && !perks.dunkel && w.nearFire < 0.2 ? 1 : 0, 0.5, dt);
    let sprint = input.sprint && moving && this.stamina > 0 && this.tired <= 0 && depth < 0.5;
    let sp = sprint ? 7.6 : 4.3;
    if (perks.radler) sp *= 1.15;
    if (depth > 0.5) sp *= 0.5;
    if (this.cold > 0.5) sp *= 0.88;
    // boulder is heavy
    const b = w.boulder.position, bd = Math.hypot(b.x - this.pos.x, b.z - this.pos.z);
    if (bd < 1.75) sp *= 0.55;
    const wx = (f.x * my + r.x * mx) * sp, wz = (f.z * my + r.z * mx) * sp;
    const acc = this.grounded ? 10 : 3;
    this.vel.x = damp(this.vel.x, wx, acc, dt); this.vel.z = damp(this.vel.z, wz, acc, dt);
    // stamina
    if (sprint) { this.stamina -= dt * (13 + this.cold * 9); if (this.stamina <= 0) { this.stamina = 0; this.tired = 2.2; g.audio.play('pant', { volume: 0.5 }); } }
    else this.stamina = Math.min(this.maxStamina, this.stamina + dt * (moving ? 7 : 13) * (1 - this.cold * 0.65));
    this.tired = Math.max(0, this.tired - dt);

    // horizontal move with slope + collider rules
    const px = this.pos.x, pz = this.pos.z, g0 = w.groundAt(px, pz);
    const tryMove = (dx, dz) => {
      const nx = this.pos.x + dx, nz = this.pos.z + dz, d = Math.hypot(dx, dz);
      if (d < 1e-5) return true;
      const ahead = w.groundAt(this.pos.x + (dx / d) * 0.7, this.pos.z + (dz / d) * 0.7), here = w.groundAt(this.pos.x, this.pos.z);
      if ((ahead - here) / 0.7 > 1.05 && this.pos.y < ahead - 0.3) return false;
      this.pos.x = nx; this.pos.z = nz; return true;
    };
    const dx = this.vel.x * dt, dz = this.vel.z * dt;
    if (!tryMove(dx, dz)) { if (!tryMove(dx, 0)) this.vel.x *= 0.5; if (!tryMove(0, dz)) this.vel.z *= 0.5; }
    w.resolve(this.pos, 0.4); w.constrain(this.pos, px, pz);
    // vertical
    const gr = Math.max(w.groundAt(this.pos.x, this.pos.z), depth > 1.1 ? T.H(this.pos.x, this.pos.z) + depth - 1.1 : -99);
    if (this.grounded) {
      if (this.pos.y - gr > 0.6) { this.grounded = false; this.vy = 0; }
      else this.pos.y = gr;
    }
    if (!this.grounded) {
      this.vy -= 24 * dt; this.pos.y += this.vy * dt;
      if (this.pos.y <= gr) { this.pos.y = gr; this.grounded = true; this.vy = 0; g.audio.play(this.surface(), { volume: 0.9, pitch: 0.8 }); }
    }
    this.speed = Math.hypot(this.pos.x - px, this.pos.z - pz) / Math.max(dt, 1e-4);
    if (this.grounded && T.slope(this.pos.x, this.pos.z) < 0.7 && depth < 0.3) this.safe.copy(this.pos);
    // facing + animation
    if (this.speed > 0.4 && moving) this.heading += angDiff(this.heading, Math.atan2(this.vel.x, this.vel.z)) * Math.min(1, dt * 12);
    this.actor.root.position.copy(this.pos); this.actor.root.rotation.y = this.heading;
    if (this.busy <= 0) {
      if (this.speed > 3.2) { this.actor.play('Run'); this.actor.rate = clamp(this.speed / 4.6, 0.85, 1.75); }
      else if (this.speed > 0.35) { this.actor.play('Walk'); this.actor.rate = clamp(this.speed / 1.6, 0.6, 2.1); }
      else { this.actor.play('Idle'); this.actor.rate = 1; }
    } else this.actor.rate = 1;
    this.actor.update(dt);
    // footsteps
    if (this.grounded && this.speed > 0.5) {
      this.stepAcc += this.speed * dt;
      const stride = this.speed > 5.6 ? 1.55 : 0.95;
      if (this.stepAcc > stride) { this.stepAcc = 0; if (depth > 0.15) g.audio.play('splash', { volume: 0.35, pitch: 1.3 }); else g.audio.play(this.surface(), { volume: this.speed > 5.6 ? 0.75 : 0.5, pitch: 0.9 + Math.random() * 0.2 }); }
    }
  }
  jump() {
    if (this.grounded && this.busy <= 0 && this.inWater < 0.5) { this.vy = 7.6; this.grounded = false; this.pos.y += 0.05; }
  }
  surface() {
    const w = this.game.world, T = w.terrain, x = this.pos.x, z = this.pos.z;
    if (this.pos.y > T.H(x, z) + 0.5) return 'step_wood';
    if (T.snowAt(x, z) > 0.5) return 'step_snow';
    if (T.slope(x, z) > 0.62 || (zoneOf(x, z) === 3 && T.H(x, z) > 66) || T.trailD(x, z) < 1.4) return 'step_rock';
    return 'step_grass';
  }
  updateCamera(dt, input, cam, cine) {
    const T = this.game.world.terrain;
    if (!cine) {
      const l = input.consumeLook(), sens = 0.0026;
      this.yaw -= l.x * sens; this.pitch = clamp(this.pitch + l.y * sens, -0.35, 1.25);
      const k = input.keys; // keyboard look fallback
      if (k.has('BracketLeft') || k.has('KeyZ')) this.yaw += dt * 1.8; if (k.has('BracketRight') || k.has('KeyC')) this.yaw -= dt * 1.8;
    }
    _t.set(this.pos.x, this.pos.y + 1.55, this.pos.z);
    const cp = Math.cos(this.pitch), dir = _d.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    let dist = 7.2;
    for (let s = 1; s <= 8; s++) {
      const d = (s / 8) * 7.2, x = _t.x + dir.x * d, y = _t.y + dir.y * d, z = _t.z + dir.z * d;
      if (y < T.H(x, z) + 0.45) { dist = Math.max(1.2, d - 0.9); break; }
    }
    this.camDist = dist < this.camDist ? dist : damp(this.camDist, dist, 3, dt);
    cam.position.copy(_t).addScaledVector(dir, this.camDist);
    const minY = T.H(cam.position.x, cam.position.z) + 0.5; if (cam.position.y < minY) cam.position.y = minY;
    cam.lookAt(_t); cam.rotateX(0.13);
  }
}
const _t = new THREE.Vector3(), _d = new THREE.Vector3();
