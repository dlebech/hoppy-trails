import { INGREDIENTS, BREWERIES, RECIPES, PAGES, PAGE_ORDER } from './data.js';
import { HALF, CELL, SITES } from './layout.js';
import { GRID_N } from './terrain.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor(game) {
    this.game = game; this.modalOpen = false; this.onClose = null; this.acc = 0;
    this.el = { hud: $('#hud'), prompt: $('#prompt'), toasts: $('#toasts'), modal: $('#modal'), paper: $('#paper'), fade: $('#fade'), obj: $('#objective'), inv: $('#inv'), perks: $('#perks'),
      stam: $('#stambar'), dog: $('#dogbar'), time: $('#time'), wx: $('#wx'), mini: $('#minimap'), cold: $('#cold'), ending: $('#ending'), endline: $('#endline') };
    this.mctx = this.el.mini.getContext('2d');
    this.el.modal.addEventListener('click', (e) => { if (e.target === this.el.modal) this.close(); });
    this.el.paper.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]'); if (!b || b.disabled) return;
      const [cmd, arg] = b.dataset.do.split(':'); this.game.audio.play('ui_click');
      this.handlers[cmd]?.(arg);
    });
    this.handlers = {
      close: () => this.close(),
      tab: (t) => this.openJournal(t),
      page: (id) => this.showPage(id, true),
      brew: (rid) => this.game.brew(rid),
      rest: (h) => { this.close(); this.game.rest(h === 'sit' ? null : +h); },
      resume: () => this.close(),
      mute: () => { this.game.toggleMute(); this.openHelp(); },
      reset: () => { if (confirm('Erase your save and start over?')) { this.game.clearSave(); location.reload(); } },
    };
    this._prompt = null;
  }
  buildMapBase() {
    const c = document.createElement('canvas'); c.width = c.height = GRID_N;
    c.getContext('2d').putImageData(new ImageData(this.game.terrain.mapColors, GRID_N, GRID_N), 0, 0);
    this.mapBase = c;
  }
  toast(text, secs = 5, big = false) {
    const last = this.el.toasts.firstElementChild;
    if (last && last.textContent === text && !last.classList.contains('out')) return;
    const d = document.createElement('div'); d.className = 'toast' + (big ? ' big' : ''); d.textContent = text;
    this.el.toasts.prepend(d);
    while (this.el.toasts.children.length > 3) this.el.toasts.lastElementChild.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 600); }, secs * 1000);
  }
  setPrompt(text) {
    if (text === this._prompt) return; this._prompt = text;
    const p = this.el.prompt;
    if (!text) { p.style.opacity = 0; return; }
    p.innerHTML = (this.game.input.touch ? '<span>✋</span>' : '<kbd>E</kbd>') + `<span>${esc(text)}</span>`; p.style.opacity = 1;
  }
  open(html, onClose) {
    this.el.paper.innerHTML = html; this.el.paper.scrollTop = 0; this.el.modal.classList.remove('hidden');
    this.modalOpen = true; this.onClose = onClose || null;
    document.exitPointerLock?.();
  }
  close() {
    if (!this.modalOpen) return;
    this.el.modal.classList.add('hidden'); this.modalOpen = false; this.game.audio.play('ui_close');
    const f = this.onClose; this.onClose = null; f?.();
  }
  fade(on) { this.el.fade.classList.toggle('on', on); return new Promise((r) => setTimeout(r, 850)); }

  showPage(id, fromJournal) {
    const p = PAGES[id];
    this.open(`<div class="sub">${esc(p.title)}</div><div class="letter">${esc(p.text)}</div>
      <div class="foot">${fromJournal ? '<button class="btn ghost" style="color:#2b2a22;border-color:#b9a678" data-do="tab:pages">Back</button>' : ''}<button class="btn dark" data-do="close">Fold it away</button></div>`,
      fromJournal ? null : () => this.game.afterPage(id));
  }
  openBrewery(id) {
    const g = this.game, B = BREWERIES[id], inv = g.state.inv;
    const rec = B.recipes.map((rid) => {
      const r = RECIPES[rid], done = !!g.state.perks[rid];
      let can = !done;
      const needs = Object.entries(r.needs).map(([k, n]) => { const have = inv[k] || 0; if (have < n) can = false; return `<span class="${have >= n ? 'ok' : ''}">${INGREDIENTS[k].icon} ${INGREDIENTS[k].name} ${Math.min(have, n)}/${n}</span>`; }).join('');
      return `<div class="recipe ${done ? 'done' : ''}"><div class="ic">${r.icon}</div><div><h3>${esc(r.name)}</h3><div class="style">${esc(r.style)} — ${esc(r.flavor)}</div></div>
        <button class="btn dark" data-do="brew:${rid}" ${can ? '' : 'disabled'}>${done ? 'Brewed ✓' : 'Brew'}</button>
        <div class="needs">${needs}</div><div class="perk"><b>${esc(r.perk)}</b> — ${esc(r.perkDesc)}</div></div>`;
    }).join('');
    this.open(`<h2>${esc(B.name)}</h2><div class="sub">${esc(B.sub)}</div>${rec}
      <div class="foot"><span style="flex:1;font:italic 14px var(--serif);color:#7a6a4a;align-self:center">The copper kettle is still warm, somehow.</span><button class="btn ghost" style="color:#2b2a22;border-color:#b9a678" data-do="close">Back outside</button></div>`);
    this.brewId = id;
  }
  openRest() {
    const g = this.game;
    this.open(`<h2>Take a breather</h2><div class="sub">${esc(g.state.dogName)} turns three circles and lies down on your feet.</div>
      <div class="letter" style="font-size:16px">It is ${g.sky.hourString()}. How long will you sit?</div>
      <div class="foot" style="justify-content:flex-start"><button class="btn dark" data-do="rest:sit">Just a moment</button><button class="btn dark" data-do="rest:21">Until nightfall 🌙</button><button class="btn dark" data-do="rest:6.5">Until morning ☀️</button><button class="btn ghost" style="color:#2b2a22;border-color:#b9a678" data-do="close">Never mind</button></div>`);
  }
  tabs(cur) {
    return `<div class="tabs">${[['pages', 'Letters'], ['satchel', 'Satchel'], ['brews', 'Brews'], ['map', 'Map'], ['help', 'Help']].map(([k, n]) => `<button class="${k === cur ? 'on' : ''}" data-do="tab:${k}">${n}</button>`).join('')}</div>`;
  }
  openJournal(tab = 'pages') {
    const g = this.game, st = g.state;
    let body = '';
    if (tab === 'pages') {
      body = `<div class="pagelist">${PAGE_ORDER.map((id, i) => `<button data-do="page:${id}" ${st.pages[id] ? '' : 'disabled'}>${i + 1}. ${st.pages[id] ? esc(PAGES[id].title) : '— not yet found —'}</button>`).join('')}</div>`;
    } else if (tab === 'satchel') {
      body = `<div class="grid">${Object.entries(INGREDIENTS).map(([k, d]) => { const seen = st.seen[k]; return `<div class="card ${seen ? '' : 'unknown'}"><b>${d.icon} ${seen ? esc(d.name) : '???'} ${st.inv[k] ? '× ' + st.inv[k] : ''}</b>${seen ? esc(d.desc) : 'Not found yet. Ask the nose.'}</div>`; }).join('')}</div>
        <p style="font:14px var(--sans);color:#6a5d40">Ear-scratches given: <b>${st.pets}</b>${st.inv.stein ? ' · Carrying: Wim’s lucky stein 🍺' : ''}</p>`;
    } else if (tab === 'brews') {
      body = Object.entries(RECIPES).map(([rid, r]) => { const done = st.perks[rid]; return `<div class="recipe ${done ? 'done' : ''}" style="grid-template-columns:auto 1fr"><div class="ic">${r.icon}</div><div><h3>${esc(r.name)} ${done ? '✓' : ''}</h3><div class="style">${esc(r.style)}</div></div>
        <div class="needs">${Object.entries(r.needs).map(([k, n]) => `<span class="${(st.inv[k] || 0) >= n ? 'ok' : ''}">${INGREDIENTS[k].icon} ${st.seen[k] ? INGREDIENTS[k].name : '???'} ×${n}</span>`).join('')}</div><div class="perk"><b>${esc(r.perk)}</b> — ${esc(r.perkDesc)}</div></div>`; }).join('');
    } else if (tab === 'map') {
      body = `<canvas id="bigmap" width="578" height="578"></canvas><p style="font:13px var(--sans);color:#6a5d40;text-align:center">North is up. The trail is the pale line. Breweries appear once ${esc(st.dogName)} has sniffed them out.</p>`;
    } else {
      body = `<table class="help">
        <tr><td>WASD / stick</td><td>Walk. Hold <b>Shift</b> (or push the stick far) to run — it costs stamina.</td></tr>
        <tr><td>Mouse / drag</td><td>Look around. Click the view to capture the mouse.</td></tr>
        <tr><td>E · ✋</td><td>Use, pick, read, ring… or, with nothing else in reach, scratch ${esc(st.dogName)} behind the ears.</td></tr>
        <tr><td>Q · 👃</td><td>Ask ${esc(st.dogName)} to sniff something out. Follow the golden scent trail.</td></tr>
        <tr><td>F · 👉</td><td>Send ${esc(st.dogName)} to the spot you’re looking at (the ring on the ground). She’ll sit and wait there.</td></tr>
        <tr><td>R / T</td><td>Come back / stay put.</td></tr>
        <tr><td>G · 🦴</td><td>Throw a stick. Entirely optional. Entirely essential.</td></tr>
        <tr><td>Space</td><td>Hop.</td></tr><tr><td>J / M</td><td>Journal / map.</td></tr></table>
        <div class="foot" style="justify-content:flex-start"><button class="btn dark" data-do="mute">${g.muted ? 'Unmute sound' : 'Mute sound'}</button><button class="btn ghost" style="color:#2b2a22;border-color:#b9a678" data-do="reset">Erase save</button></div>`;
    }
    this.open(`<h2>Trail Journal</h2>${this.tabs(tab)}${body}<div class="foot"><button class="btn dark" data-do="close">Close</button></div>`);
    if (tab === 'map') this.drawBigMap();
    this.game.audio.play('ui_open');
  }
  openHelp() { this.openJournal('help'); }

  marks() {
    const g = this.game, st = g.state, f = st.flags, w = g.world, m = [];
    for (const id of ['b1', 'b2', 'b3']) if (f['rev_' + id] || w.unlocked(id)) m.push([w.brew[id].door.x, w.brew[id].door.z, '🍺']);
    if (st.pages.p6) for (const k of ['bell1', 'bell2', 'bell3']) m.push([SITES[k].x, SITES[k].z, '🔔']);
    if (st.pages.p5 && !f.gateOpen) m.push([SITES.niche.x, SITES.niche.z, '🌙']);
    if (st.perks.gipfel) m.push([SITES.cross.x, SITES.cross.z, '✝️']);
    for (const e of w.forage) if (e.revealed && !e.taken) m.push([e.x, e.z, '✨']);
    return m;
  }
  drawBigMap() {
    const c = document.getElementById('bigmap'); if (!c) return; const x = c.getContext('2d'), g = this.game, s = c.width / GRID_N;
    x.imageSmoothingEnabled = true; x.drawImage(this.mapBase, 0, 0, c.width, c.height);
    const P = (wx, wz) => [((wx + HALF) / CELL) * s, ((wz + HALF) / CELL) * s];
    x.font = '20px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [mx, mz, ic] of this.marks()) { const [a, b] = P(mx, mz); x.fillText(ic, a, b); }
    const [a, b] = P(g.player.pos.x, g.player.pos.z);
    x.fillStyle = '#c8402f'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); x.stroke();
    const [da, db] = P(g.dog.pos.x, g.dog.pos.z); x.fillStyle = '#111'; x.beginPath(); x.arc(da, db, 4.5, 0, 7); x.fill(); x.stroke();
  }
  drawMini() {
    const g = this.game, x = this.mctx, W = 264, view = 105; // metres radius
    const p = g.player.pos, sc = W / (2 * view), cell = CELL * sc;
    x.fillStyle = '#2c3b44'; x.fillRect(0, 0, W, W);
    x.imageSmoothingEnabled = true;
    const ox = W / 2 - ((p.x + HALF) / CELL) * cell, oy = W / 2 - ((p.z + HALF) / CELL) * cell;
    x.drawImage(this.mapBase, ox, oy, GRID_N * cell, GRID_N * cell);
    const P = (wx, wz) => [W / 2 + (wx - p.x) * sc, W / 2 + (wz - p.z) * sc];
    x.font = '26px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [mx, mz, ic] of this.marks()) {
      let [a, b] = P(mx, mz); const dx = a - W / 2, dy = b - W / 2, d = Math.hypot(dx, dy), R = W / 2 - 18;
      if (d > R) { a = W / 2 + (dx / d) * R; b = W / 2 + (dy / d) * R; x.globalAlpha = 0.7; }
      x.fillText(ic, a, b); x.globalAlpha = 1;
    }
    const [da, db] = P(g.dog.pos.x, g.dog.pos.z);
    x.fillStyle = '#16161a'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(da, db, 6, 0, 7); x.fill(); x.stroke();
    // player arrow (camera heading)
    x.save(); x.translate(W / 2, W / 2); x.rotate(-g.player.yaw);
    x.fillStyle = '#e0a43a'; x.beginPath(); x.moveTo(0, -13); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10); x.closePath(); x.fill(); x.stroke(); x.restore();
    x.fillStyle = '#fff'; x.font = '700 20px sans-serif'; x.fillText('N', W / 2, 18);
  }

  update(dt) {
    const g = this.game, st = g.state, pl = g.player, d = g.dog;
    const sf = this.el.stam.querySelector('.fill'); sf.style.width = (pl.stamina / pl.maxStamina) * 100 + '%';
    this.el.stam.querySelector('.track').style.width = (this.game.input.touch ? 84 : 140) * (pl.maxStamina / 100) + 'px';
    this.el.stam.classList.toggle('low', pl.tired > 0);
    this.el.dog.querySelector('.fill').style.width = d.energy + '%'; this.el.dog.classList.toggle('low', d.energy < 12);
    this.el.cold.style.opacity = pl.cold * 0.9;
    this.acc += dt; if (this.acc < 0.25) return; this.acc = 0;
    this.el.time.textContent = g.sky.hourString();
    const s = g.sky; this.el.wx.textContent = s.rain > 0.4 ? (s.snow > 0.5 ? '🌨️' : '🌧️') : s.fog > 0.5 ? '🌫️' : s.isNight ? '🌙' : s.cloud > 0.45 ? '⛅' : '☀️';
    const o = g.objective();
    const chap = this.el.obj.querySelector('.chap'), txt = this.el.obj.querySelector('.text');
    if (txt.textContent !== o[1]) { chap.textContent = o[0]; txt.textContent = o[1]; }
    const inv = Object.entries(st.inv).filter(([k, n]) => n > 0 && INGREDIENTS[k]).map(([k, n]) => `<span>${INGREDIENTS[k].icon}${n}</span>`).join('') + (st.inv.stein ? '<span>🍺</span>' : '');
    if (this._inv !== inv) { this._inv = inv; this.el.inv.innerHTML = inv; }
    const perks = Object.keys(st.perks).map((k) => `<span title="${esc(RECIPES[k].perk)}">${RECIPES[k].icon}</span>`).join('');
    if (this._perks !== perks) { this._perks = perks; this.el.perks.innerHTML = perks; }
    this.drawMini();
  }
}
