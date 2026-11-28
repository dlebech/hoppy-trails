// Headless test for src/audio.js:
//   node tools/audio/test.mjs            (full run)
//   node tools/audio/test.mjs --levels   (only print dry/limited levels of every sound, for calibration)
// Serves the project root, loads tools/audio-test.html in headless Chrome, plays everything,
// drives update() with varying state, and renders each sound offline to check levels.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const levelsOnly = process.argv.includes('--levels');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };

const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/tools/audio-test.html`;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--no-sandbox', '--mute-audio'],
});
const errors = [];
let failed = false;
const fail = (msg) => { failed = true; console.log('FAIL', msg); };
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction('window.testReady === true', { timeout: 10000 });

  // ---- offline level check: every one-shot rendered dry (no dynamics) and through the full chain
  const levels = await page.evaluate(async () => {
    const out = {};
    const stats = (buf) => {
      let peak = 0, sum = 0, n = 0;
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > peak) peak = x; sum += d[i] * d[i]; n++; }
      }
      return { peak, rms: Math.sqrt(sum / n) };
    };
    for (const name of window.SOUND_NAMES) {
      let dryPeak = 0, fullPeak = 0;
      for (let k = 0; k < 3; k++) { // randomised sounds: take the max of a few renders
        const d = stats(await AudioEngine.renderOffline((e) => e.play(name), 3.5, { dry: true }));
        const f = stats(await AudioEngine.renderOffline((e) => e.play(name), 3.5));
        dryPeak = Math.max(dryPeak, d.peak); fullPeak = Math.max(fullPeak, f.peak);
      }
      out[name] = { dryPeak, fullPeak };
    }
    for (const mood of window.MUSIC_MOODS.filter((m) => m !== 'none')) {
      const f = stats(await AudioEngine.renderOffline((e) => { e.setMusic(mood); e._musicTick(e.ctx.currentTime + 20); }, 20));
      out['music:' + mood] = { dryPeak: NaN, fullPeak: f.peak, rms: f.rms };
    }
    const amb = {
      wind: { wind: 1, altitude: 1 }, rain: { rain: 1 }, water: { water: 1 }, indoors: { indoors: 1 }, campfire: { fire: 1 },
      everything: { wind: 1, rain: 1, forest: 1, altitude: 1, water: 1, night: 0.5, snow: 0.5 },
    };
    for (const [k, st] of Object.entries(amb)) {
      const f = stats(await AudioEngine.renderOffline((e) => { for (let i = 0; i < 30; i++) e.update(0.5, st); }, 3));
      out['amb:' + k] = { dryPeak: NaN, fullPeak: f.peak, rms: f.rms };
    }
    return out;
  });
  const db = (x) => (x > 0 ? (20 * Math.log10(x)).toFixed(1) : '-inf').padStart(6);
  console.log('name'.padEnd(16), 'dry dBFS', ' full dBFS', ' rms dBFS');
  for (const [n, v] of Object.entries(levels)) {
    console.log(n.padEnd(16), db(v.dryPeak), '  ', db(v.fullPeak), '  ', v.rms != null ? db(v.rms) : '');
    if (!(v.fullPeak > 0.01)) fail(`${n} is silent (peak ${v.fullPeak})`);
    if (v.fullPeak >= 0.99) fail(`${n} clips (peak ${v.fullPeak})`);
  }
  if (levelsOnly) throw 'done';

  // ---- live run
  const live = await page.evaluate(async () => {
    const e = window.engine;
    const before = e.started;
    // safe before start
    e.play('bark'); e.update(0.016, { wind: 1 }); e.setMusic('meadow'); e.setVolume(0.9); e.setMuted(false); e.setMusicVolume(0.7);
    await e.start(); await e.start();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    e.play('does_not_exist'); e.play('bark', null); e.play('bell', { volume: 'x', pitch: NaN });
    e.update(NaN, null); e.update(0.016, { wind: 'a', rain: Infinity }); e.setMusic('bogus');
    const states = [
      { forest: 1, wind: 0.2 }, { wind: 1, altitude: 1 }, { rain: 1, wind: 0.6, thunder: true },
      { night: 1, forest: 0.6 }, { water: 1, forest: 0.5 }, { indoors: 1, rain: 0.5 }, { fire: 1, night: 1 }, { snow: 1, wind: 0.8, altitude: 0.6 },
    ];
    let si = 0;
    const moods = window.MUSIC_MOODS;
    const names = window.SOUND_NAMES;
    let peak = 0, nonzero = 0, samples = 0;
    const t0 = performance.now();
    let k = 0;
    while (performance.now() - t0 < 11000) {
      const el = performance.now() - t0;
      window.setAudioState(states[Math.floor(el / 1500) % states.length]);
      if (Math.floor(el / 1500) % states.length === 2 && si !== 2) { window.triggerThunder(); }
      si = Math.floor(el / 1500) % states.length;
      if (k < names.length) e.play(names[k], { pan: Math.random() * 2 - 1 });
      if (k % 4 === 0) e.setMusic(moods[(k / 4) % moods.length | 0]);
      if (k === names.length + 2) e.play('bark', { count: 2 });
      k++;
      await sleep(250);
      const p = e.getPeak(); peak = Math.max(peak, p); samples++; if (p > 0.001) nonzero++;
    }
    for (let i = 0; i < 60; i++) e.play('step_grass'); // voice cap stress
    await sleep(300);
    e.setMuted(true); await sleep(400); const mutedPeak = e.getPeak(); e.setMuted(false);
    e.setMusic('none');
    return { before, after: e.started, state: e.ctx.state, peak, nonzero, samples, mutedPeak, maxRaf: window.peakMax, voices: e._voices };
  });
  console.log('live:', JSON.stringify(live));
  if (live.before !== false) fail('started should be false before start()');
  if (!live.after) fail('started should be true after start()');
  if (live.state !== 'running') fail('context not running: ' + live.state);
  if (!(live.peak > 0.01)) fail('live output silent');
  if (live.maxRaf >= 1 || live.peak >= 1) fail('live output clipped');
  if (live.mutedPeak > 0.01) fail('mute did not silence output');
  if (live.voices.sfx > 28) fail('voice cap exceeded');
} catch (e) {
  if (e !== 'done') fail(String(e && e.stack || e));
} finally {
  await browser.close();
  server.close();
}
if (errors.length) { fail('console errors:\n' + errors.join('\n')); }
console.log(failed ? 'AUDIO TEST FAILED' : 'AUDIO TEST PASSED');
process.exit(failed ? 1 : 0);
