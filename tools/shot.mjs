// usage: node tools/shot.mjs <out-prefix> [--url=...] [--w=1280 --h=720] [--touch] script.js|"inline js"
// The script is an async function body run in node with `page`, `shot(name)`, `sleep(ms)`, `ev(fn|str)` available.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const pos = args.filter((a) => !a.startsWith('--'));
const prefix = pos[0] || 'shots/s';
let body = pos[1] || 'await sleep(3000); await shot("a");';
if (fs.existsSync(body)) body = fs.readFileSync(body, 'utf8');
const W = +(opt.w || 1280), H = +(opt.h || 720);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', `--window-size=${W},${H}`, '--mute-audio'] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, hasTouch: !!opt.touch, isMobile: !!opt.touch });
const errs = [];
page.on('console', (m) => { const t = m.type(); if (t === 'error' || t === 'warning' || opt.log) console.log(`[${t}]`, m.text().slice(0, 400)); if (t === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => { console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); errs.push(e.message); });
await page.goto(opt.url || 'http://localhost:5173/?fresh&autostart&fps', { waitUntil: 'load' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => { fs.mkdirSync(prefix.replace(/\/[^/]*$/, ''), { recursive: true }); const p = `${prefix}-${name}.png`; await page.screenshot({ path: p }); console.log('shot', p); };
const ev = (f, ...a) => page.evaluate(f, ...a);
try {
  await page.waitForFunction('window.G && (G.mode === "play" || G.mode === "title")', { timeout: 30000 });
  await new (Object.getPrototypeOf(async function () {}).constructor)('page', 'shot', 'sleep', 'ev', body)(page, shot, sleep, ev);
} catch (e) { console.log('SCRIPT ERROR', e.message); try { await shot('error'); } catch {} }
console.log('errors:', errs.length);
await browser.close();
