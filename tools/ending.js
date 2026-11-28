await ev(() => { const f = G.state.flags; f.bridgeDown = f.gateOpen = f.bellsDone = f.dug = true; G.state.perks.gipfel = true; G.state.pages.p1 = true; G.debug.tp(41, -297); });
await sleep(800); await ev(() => G.input.actions.push('interact'));
for (const [n, t] of [['e1', 5500], ['e2', 9000], ['e3', 14000]]) { await sleep(t); await shot(n); }
