const walk = async (x, z, run, r, max, stop) => { await ev((x, z, run, r) => G.debug.go(x, z, run, r), x, z, run, r); const t0 = Date.now(); while (Date.now() - t0 < max) { if (await ev(() => !G.auto)) return true; if (stop && (await ev(stop))) break; await sleep(150); } await ev(() => (G.auto = null)); return false; };
await ev(() => { G.state.pages.p1 = G.state.pages.p2 = true; G.state.flags.rev_b1 = true; });
const P = [96, 138], ga = 2.2 + (1.5 / 25) * Math.PI * 2, mouth = [P[0] + Math.cos(ga) * 16, P[1] + Math.sin(ga) * 16];
for (let round = 0; round < 8; round++) {
  const sh = await ev(() => G.world.sheep.filter((s) => !s.penned).map((s) => [s.x, s.z])[0]); if (!sh) break;
  const dx = sh[0] - mouth[0], dz = sh[1] - mouth[1], d = Math.hypot(dx, dz);
  await ev((x, z) => G.debug.tp(x, z), sh[0] + (dx / d) * 14, sh[1] + (dz / d) * 14); await sleep(300);
  const n0 = await ev(() => G.world.sheep.filter((s) => s.penned).length);
  await walk(mouth[0], mouth[1], false, 1.5, 40000, `G.world.sheep.filter((s) => s.penned).length > ${n0}`);
  console.log('round', round, await ev(() => G.world.sheep.map((s) => [Math.round(s.x), Math.round(s.z), !!s.penned])));
  if (round === 0) await shot('herding');
}
await sleep(1500); await shot('penned'); console.log(await ev(() => [JSON.stringify(G.state.flags), G.objective()[1]]));
const d1 = await ev(() => [G.world.brew.b1.door.x, G.world.brew.b1.door.z]);
await ev((x, z) => { G.debug.tp(x + 3, z + 3); G.debug.giveAll(4); }, d1[0], d1[1]); await sleep(300);
await walk(d1[0], d1[1], false, 1.5, 8000); await ev(() => G.input.actions.push('interact')); await sleep(700); await shot('brewery-ui');
await ev(() => G.brew('helles')); await sleep(500); await shot('brewed'); await ev(() => G.ui.close()); await sleep(1200); await shot('cheer');
await ev(() => { G.debug.look(G.player.yaw + 2.6, 0.25); }); await sleep(600); await shot('brewery-front');
