// real input path: title -> start button -> keyboard
await sleep(1500); await shot('title');
await page.click('#start'); await sleep(1500);
const p0 = await ev(() => G.player.pos.toArray());
await page.keyboard.down('KeyW'); await sleep(1500); await page.keyboard.down('ShiftLeft'); await sleep(1500); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
await page.keyboard.press('Space'); await sleep(300); const air = await ev(() => G.player.grounded);
console.log('moved', p0.map(Math.round), await ev(() => G.player.pos.toArray().map(Math.round)), 'airborne', !air, 'stam', await ev(() => Math.round(G.player.stamina)));
await page.keyboard.down('KeyS'); await sleep(2600); await page.keyboard.up('KeyS'); await sleep(400);
await ev(() => G.debug.tp(1.5, 294.5)); await sleep(300);
await page.keyboard.press('KeyE'); await sleep(500); console.log('modal', await ev(() => G.ui.modalOpen)); await page.keyboard.press('Escape'); await sleep(300);
await page.keyboard.press('KeyG'); await sleep(700); await shot('throw'); await sleep(5000); console.log('fetches', await ev(() => [G.state.fetches, G.dog.state]));
await ev(() => G.debug.tp(30, 280)); await sleep(1500); await page.keyboard.press('KeyE'); await sleep(900); await shot('pet'); console.log('pets', await ev(() => G.state.pets));
await page.keyboard.press('KeyJ'); await sleep(400); await page.click('[data-do="tab:map"]'); await sleep(400); await shot('map'); await page.click('[data-do="tab:brews"]'); await sleep(300); await shot('brews'); await page.keyboard.press('Escape');
await ev(() => { G.debug.weather('rain'); G.debug.tp(-60, 215); G.debug.look(1.2, 0.3); }); await sleep(2500); await shot('rain');
await ev(() => { G.debug.weather('fog'); }); await sleep(1500); await shot('fog');
await ev(() => { G.debug.weather('rain'); G.debug.tp(0, -230); G.debug.look(0.5, 0.2);}); await sleep(2500); await shot('snow');
await ev(() => G.save()); console.log('save', await ev(() => localStorage.getItem('hoppy-trails-save-v1').length));
