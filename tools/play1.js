// Chapter 1 play-through via real game logic (autopilot walking + action queue)
const act = (a) => ev((a) => G.input.actions.push(a), a);
const walk = async (x, z, run = true, r = 1, max = 60000) => { await ev((x, z, run, r) => G.debug.go(x, z, run, r), x, z, run, r); const t0 = Date.now(); while (Date.now() - t0 < max) { if (await ev(() => !G.auto)) return true; await sleep(150); } console.log('walk timeout', x, z, await ev(() => G.player.pos.toArray())); await ev(() => (G.auto = null)); return false; };
const st = () => ev(() => ({ pos: G.player.pos.toArray().map((v) => +v.toFixed(1)), dog: G.dog.pos.toArray().map((v) => +v.toFixed(1)), dstate: G.dog.state + '/' + G.dog.phase, inv: G.state.inv, flags: G.state.flags, pages: Object.keys(G.state.pages), obj: G.objective()[1], sheep: G.world.sheep.map((s) => [Math.round(s.x), Math.round(s.z), s.penned]) }));
await walk(2.2, 297, false, 1.6); await act('interact'); await sleep(500); await shot('page1'); await act('interact'); await sleep(300);
await act('sniff'); await sleep(2500); console.log('after sniff', (await st()).dstate);
// follow the dog until it points
for (let i = 0; i < 40; i++) { const s = await ev(() => ({ d: G.dog.pos.toArray(), ph: G.dog.phase, st: G.dog.state })); if (s.st !== 'track' || s.ph === 'point') break; await walk(s.d[0], s.d[2], true, 3, 3000); }
await shot('tracked'); await walk(...(await ev(() => { const t = G.dog.target || G.dog.pos; return [t.x, t.z]; })), false, 1.5, 8000);
await act('interact'); await sleep(400); console.log('picked?', (await st()).inv);
await walk(8, 250); await walk(-8.4, 185, true, 1.2); await act('interact'); await sleep(400); await act('interact'); await sleep(300);
console.log('p2', (await st()).pages, (await st()).obj);
await act('sniff'); await sleep(2000);
for (let i = 0; i < 80; i++) { const s = await ev(() => ({ d: G.dog.pos.toArray(), ph: G.dog.phase, st: G.dog.state })); if (s.st !== 'track' || s.ph === 'point') break; await walk(s.d[0], s.d[2], true, 4, 3000); }
await shot('brew1found'); console.log('brew1', (await st()).flags, (await st()).pos);
// herd: walk to far side of each sheep from the pen, then toward the pen
for (let round = 0; round < 12; round++) {
  const s = await st(); const sh = s.sheep.find((q) => !q[2]); if (!sh) break;
  const px = 96, pz = 138, dx = sh[0] - px, dz = sh[1] - pz, d = Math.hypot(dx, dz);
  await walk(sh[0] + (dx / d) * 9 + (dz / d) * 7, sh[1] + (dz / d) * 9 - (dx / d) * 7, true, 2, 20000);
  await walk(sh[0] + (dx / d) * 7, sh[1] + (dz / d) * 7, true, 2, 8000);
  await walk(sh[0], sh[1], false, 2, 6000);
  for (let k = 0; k < 6; k++) { const q = (await st()).sheep.find((q) => q[0] === sh[0] || !q[2]); if (!q) break; await walk(q[0], q[1], false, 3, 3000); }
}
await shot('herded'); const s2 = await st(); console.log('sheep', s2.sheep, s2.flags, s2.obj);
