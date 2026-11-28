const spots = [
  ['meadow', 20, 220, 0.4, 0.25, 10], ['lake', -60, 215, 1.2, 0.3, 14], ['pen', 96, 160, 0, 0.35, 11], ['brew1', 119, 116, -0.6, 0.2, 10],
  ['bridge', 0, 74, 0, 0.35, 12], ['forest', -18, -10, 0.5, 0.2, 13], ['brew2', -112, -44, 1.9+3.14, 0.2, 14], ['chute', -80, -106, 0.6, 0.45, 12],
  ['camp', 4, -108, -0.3, 0.2, 21.5], ['gate', 20, -128, 0, 0.1, 12], ['alpine', 0, -180, 0.3, 0.15, 9], ['tarn', -40, -182, 1.2, 0.25, 16], ['hut', -6, -266, 0.5+3.14, 0.15, 10],
  ['summit', 42, -296, 3.3, 0.2, 6.2], ['summitN', 40, -297, 0, 0.3, 18.5],
];
const only = (process.env.SPOTS || '').split(',').filter(Boolean);
await ev(() => { G.state.flags.gateOpen = true; G.state.flags.bridgeDown = true; G.state.pages.p1 = true; });
for (const [name, x, z, yaw, pitch, hour] of spots) {
  if (only.length && !only.includes(name)) continue;
  await ev((x, z, yaw, pitch, hour) => { G.debug.tp(x, z); G.debug.look(yaw, pitch); G.debug.time(hour); G.debug.weather('clear'); }, x, z, yaw, pitch, hour);
  await sleep(1300); await shot(name);
}
console.log(await ev(() => document.querySelector('#fps').textContent));
