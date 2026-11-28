const TR = [[0,300],[8,250],[-10,185],[12,125],[0,76],[0,24],[-18,-20],[22,-68],[12,-112],[20,-138],[20,-168],[-28,-200],[-52,-235],[-22,-262],[-10,-266],[15,-288],[40,-300]];
await ev(() => { const f = G.state.flags; f.bridgeDown = f.gateOpen = true; G.state.pages.p1 = true; G.state.perks.dunkel = true; });
await sleep(4000); // let bridge/gate settle
const t0 = Date.now();
for (const [x, z] of TR.slice(1)) {
  await ev((x, z) => G.debug.go(x, z, true, 2.5), x, z); const t = Date.now(); let ok = false;
  while (Date.now() - t < 45000) { if (await ev(() => !G.auto)) { ok = true; break; } await sleep(200); }
  console.log(ok ? 'ok ' : 'STUCK', x, z, await ev(() => G.player.pos.toArray().map(Math.round)), 'dog', await ev(() => Math.round(G.dog.pos.distanceTo(G.player.pos))));
  if (!ok) { await shot('stuck' + z); await ev((x, z) => G.debug.tp(x, z), x, z); }
}
console.log('trail time s', (Date.now() - t0) / 1000);
