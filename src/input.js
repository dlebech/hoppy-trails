// Keyboard + mouse (pointer lock or drag) + touch (virtual stick, look-drag, buttons)
export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.keys = new Set(); this.actions = []; this.move = { x: 0, y: 0 }; this.look = { x: 0, y: 0 };
    this.sprint = false; this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; this.enabled = false;
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 }; this.lookT = { id: null, x: 0, y: 0 }; this.touchSprint = false;
    const map = { KeyE: 'interact', KeyQ: 'sniff', KeyF: 'go', KeyR: 'come', KeyT: 'stay', KeyG: 'throw', Space: 'jump', KeyJ: 'journal', Tab: 'journal', KeyM: 'map', Escape: 'pause', KeyP: 'pause', KeyH: 'help', Enter: 'confirm' };
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (map[e.code]) { if (!e.repeat) this.actions.push(map[e.code]); if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); }
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('click', () => { if (this.enabled && !this.touch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
    let drag = false;
    canvas.addEventListener('mousedown', () => (drag = true)); addEventListener('mouseup', () => (drag = false));
    addEventListener('mousemove', (e) => { if (!this.enabled) return; if (document.pointerLockElement === canvas || drag) { this.look.x += e.movementX; this.look.y += e.movementY; } });
    // touch
    const stickEl = document.getElementById('stick'), knob = document.getElementById('knob');
    const onStart = (e) => {
      if (!this.enabled) return;
      for (const t of e.changedTouches) {
        if (t.target.closest('.tbtn, .ui-block')) continue;
        if (t.clientX < innerWidth * 0.42 && this.stick.id === null) {
          this.stick.id = t.identifier; this.stick.ox = t.clientX; this.stick.oy = t.clientY;
          stickEl.style.display = 'block'; stickEl.style.left = t.clientX - 60 + 'px'; stickEl.style.top = t.clientY - 60 + 'px'; knob.style.transform = 'translate(0,0)';
        } else if (this.lookT.id === null) { this.lookT.id = t.identifier; this.lookT.x = t.clientX; this.lookT.y = t.clientY; }
      }
      e.preventDefault();
    };
    const onMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) {
          let dx = t.clientX - this.stick.ox, dy = t.clientY - this.stick.oy; const d = Math.hypot(dx, dy), m = 55;
          if (d > m) { dx *= m / d; dy *= m / d; }
          this.stick.x = dx / m; this.stick.y = -dy / m; this.touchSprint = d > 95;
          knob.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (t.identifier === this.lookT.id) { this.look.x += (t.clientX - this.lookT.x) * 2.2; this.look.y += (t.clientY - this.lookT.y) * 2.2; this.lookT.x = t.clientX; this.lookT.y = t.clientY; }
      }
      if (this.enabled) e.preventDefault();
    };
    const onEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.stick.id) { this.stick.id = null; this.stick.x = this.stick.y = 0; this.touchSprint = false; stickEl.style.display = 'none'; }
        if (t.identifier === this.lookT.id) this.lookT.id = null;
      }
    };
    canvas.addEventListener('touchstart', onStart, { passive: false }); canvas.addEventListener('touchmove', onMove, { passive: false });
    canvas.addEventListener('touchend', onEnd); canvas.addEventListener('touchcancel', onEnd);
    document.querySelectorAll('.tbtn').forEach((b) => {
      const fire = (e) => { e.preventDefault(); e.stopPropagation(); this.actions.push(b.dataset.act); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 150); };
      b.addEventListener('touchstart', fire, { passive: false }); b.addEventListener('mousedown', fire);
    });
  }
  poll() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (this.stick.id !== null) { x = this.stick.x; y = this.stick.y; }
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    this.move.x = x; this.move.y = y;
    this.sprint = k.has('ShiftLeft') || k.has('ShiftRight') || this.touchSprint;
  }
  take() { const a = this.actions; this.actions = []; return a; }
  consumeLook() { const l = { x: this.look.x, y: this.look.y }; this.look.x = this.look.y = 0; return l; }
}
