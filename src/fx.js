import * as THREE from 'three';

export class Fx {
  constructor(scene) { this.scene = scene; this.texs = {}; this.floaters = []; }
  tex(name) {
    if (this.texs[name]) return this.texs[name];
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    if (name === 'glow' || name === 'smoke') {
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    } else { x.font = '48px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 32, 36); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (this.texs[name] = t);
  }
  sprite(name, size = 1, color = 0xfff0b0) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(name), color: name === 'glow' || name === 'smoke' ? color : 0xffffff, transparent: true, depthWrite: false, blending: name === 'glow' ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.scale.setScalar(size); return s;
  }
  // rising, fading emoji / glow
  float(x, y, z, name = '❤️', { size = 0.5, life = 1.4, rise = 1.1, spread = 0.4, color = 0xfff0b0, vx, grow = 0, alpha = 1 } = {}) {
    const s = this.sprite(name, size, color);
    s.position.set(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread);
    this.scene.add(s); this.floaters.push({ s, life, t: 0, rise, vx: vx ?? (Math.random() - 0.5) * 0.4, grow, alpha });
  }
  burst(x, y, z, n = 8, color = 0xfff0b0) {
    for (let i = 0; i < n; i++) {
      const s = this.sprite('glow', 0.35, color); s.position.set(x, y, z); this.scene.add(s);
      const a = Math.random() * 6.28; this.floaters.push({ s, life: 0.9 + Math.random() * 0.5, t: 0, rise: 1 + Math.random() * 1.5, vx: Math.cos(a) * 1.2, vz: Math.sin(a) * 1.2 });
    }
  }
  update(dt) {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]; f.t += dt;
      f.s.position.y += f.rise * dt; f.s.position.x += (f.vx || 0) * dt; f.s.position.z += (f.vz || 0) * dt;
      f.s.material.opacity = Math.max(0, 1 - f.t / f.life) * (f.alpha ?? 1); if (f.grow) f.s.scale.addScalar(f.grow * dt);
      if (f.t >= f.life) { this.scene.remove(f.s); f.s.material.dispose(); this.floaters.splice(i, 1); }
    }
  }
}
