// Chapters 1(end)-3 play-through
const act = (a) => ev((a) => G.input.actions.push(a), a);
const walk = async (x, z, run = true, r = 1, max = 60000) => { await ev((x, z, run, r) => G.debug.go(x, z, run, r), x, z, run, r); const t0 = Date.now(); while (Date.now() - t0 < max) { if (await ev(() => !G.auto)) return true; await sleep(120); } console.log('  walk timeout ->', x, z, 'at', await ev(() => G.player.pos.toArray().map((v) => Math.round(v)))); await ev(() => (G.auto = null)); return false; };
const F = () => ev(() => JSON.stringify(G.state.flags));
const closeModal = () => ev(() => G.ui.close());
const follow = async (n = 90) => { for (let i = 0; i < n; i++) { const s = await ev(() => ({ d: G.dog.pos.toArray(), ph: G.dog.phase, st: G.dog.state })); if (s.st !== 'track' || s.ph === 'point') return true; await walk(s.d[0], s.d[2], true, 4, 2500); } return false; };
await ev(() => { G.state.pages.p1 = G.state.pages.p2 = true; G.debug.tp(0, 80); G.sky.dayLength = 1e7; });
await sleep(500);
// --- bridge
await walk(-3, 72, false, 1); console.log('aim err', await ev(() => G.debug.aimAt(8, 67))); await sleep(200); await act('go'); await sleep(4000);
console.log('dog on plate?', await ev(() => [G.dog.state, G.world.plates.paw.down]));
await walk(-8, 67, false, 0.5); await sleep(1500); await shot('bridge-opening'); await sleep(3500); console.log('bridge', await F()); await shot('bridge-down');
await walk(0, 64, false, 0.8); await walk(0, 34, true, 1.2); console.log('crossed', await ev(() => G.player.pos.toArray().map(Math.round)), 'dog', await ev(() => [G.dog.state, ...G.dog.pos.toArray().map(Math.round)]));
// --- forest
await walk(-17, -18.5, true, 1.2); await act('interact'); await sleep(300); await closeModal(); await sleep(200);
await act('sniff'); await sleep(2000); console.log('tracking b2', await follow(), await F());
await shot('brew2-found');
await walk(-90, -80, true, 2, 30000); await walk(-80, -108, true, 1.5, 30000); await shot('boulder-top');
await walk(-84, -100, false, 0.6, 8000); await walk(-92, -88, false, 1, 10000); await sleep(1500); await shot('boulder-rolling'); await sleep(6000);
console.log('boulder', await ev(() => [G.world.boulder.position.x, G.world.boulder.position.y, G.world.boulder.position.z].map(Math.round)), await F()); await shot('boulder-end');
// --- toll gate
await ev(() => G.debug.tp(4, -108)); await sleep(400); await walk(4.2, -116.5, false, 1.6); await act('interact'); await sleep(300); await closeModal();
console.log('ledge aim err', await ev(() => G.debug.aimAt(56, -112))); await sleep(200); await shot('ledge-aim'); await act('go');
for (let i = 0; i < 40 && !(await ev(() => G.state.inv.stein)); i++) await sleep(500);
console.log('stein', await ev(() => G.state.inv.stein), await ev(() => [G.dog.state, G.dog.phase]));
await walk(28.5, -131.5, true, 1.2); await act('interact'); await sleep(300); console.log(await F());
await ev(() => G.rest(21)); await sleep(4500); await shot('gate-night'); console.log('gate', await F());
await sleep(3000); await walk(20, -128, true, 1.5); await walk(20, -160, true, 2, 30000); console.log('through gate', await ev(() => G.player.pos.toArray().map(Math.round)));
// --- high country
await act('sniff'); await sleep(2000); await follow(); await sleep(4500); console.log('dug', await F()); await shot('dug');
await walk(8, -187, false, 1.5); await act('interact'); await sleep(300); await closeModal();
for (const k of ['bell1', 'bell2', 'bell3']) { const s = await ev((k) => { const S = G.world.inter; return null; }, k); }
const bells = [[-43, -186], [72, -212], [-74, -250]];
for (const [x, z] of bells) { const ok = await walk(x, z + 1.6, true, 1.4, 90000); await act('interact'); await sleep(1500); console.log('bell', x, z, ok, await ev(() => G.world.bellSeq)); }
await sleep(1500); console.log(await F()); await shot('bells');
await ev(() => G.debug.giveAll(5));
const d3 = await ev(() => [G.world.brew.b3.door.x, G.world.brew.b3.door.z]);
console.log('to hut', await walk(d3[0], d3[1], true, 1.6, 90000)); await act('interact'); await sleep(600); await shot('brewery-ui');
await ev(() => G.brew('gipfel')); await sleep(600); await shot('brewed'); await closeModal(); await sleep(1500);
console.log('to cross', await walk(40, -297.5, true, 1.8, 90000)); await shot('at-cross'); await act('interact');
await sleep(6000); await shot('end1'); await sleep(14000); await shot('end2'); await sleep(16000); await shot('end3');
console.log('mode', await ev(() => G.mode), await ev(() => G.sky.hourString()));
