# Bug-hunt review: game code (read-only pass)

Files reviewed: main.js, world.js, dog.js, player.js, ui.js, input.js, data.js, layout.js (+ greps of sky/assets/index.html).
Line numbers are from the current tree. Ranked by severity.

## HIGH

1. **"Erase save" doesn't erase.** `ui.js:28` calls `clearSave()` then `location.reload()`. The reload fires `pagehide` and `visibilitychange` (`main.js:86-87`). At that point `mode === 'play'`, so `save()` writes the whole state straight back.
   *Fix:* set a flag before reloading (e.g. `this.mode = 'reset'` inside `clearSave()`) so `save()` becomes a no-op.

2. **Stein soft-lock: pressing R (come) while the dog is carrying the stein.** `dog.js:31` calls `dropCarry()` (`dog.js:62`). That leaves the stein mesh on the ground with `stein.taken === true`, and nothing can pick it up. F only targets the stein if `!st.taken` (`dog.js:55`), so the quest can't progress this session. A reload fixes it, because `steinFetched` is still false. This is very likely to happen: R is the natural thing to press while the dog trots back.
   *Fix:* in `dropCarry()` set `this.carry.taken = false`. `x`/`z` are already updated, so F at the dropped stein works. Better still, make `come` while carrying just continue the return (`phase = 'back'`).

3. **Stein soft-lock: pressing T, Q or F while the dog is carrying.** In `dog.js:36-60`, `stay`, `sniff` and `go` change `state` but leave `this.carry` parented to the dog. `onFetched` never fires, the stein stays `taken`, and you can't re-fetch it.
   *Fix:* at the top of `command()`, `if (this.state === 'fetch' && this.carry && cmd !== 'come') return;`. Alternatively, drop the item (with fix #2) before switching state.

## MEDIUM

4. **Stick fetch can break for the rest of the session.** `throwStick` returns early while `game.stick` is set (`main.js:212`). `game.stick` is only cleared in `onFetched`. Several things leave it set forever:
   - pressing T, Q or F during a stick fetch
   - pressing R while the dog is carrying the stick (`dropCarry`)
   - the stick landing where the dog can't get within 0.7 m: inside a collider circle (rocks up to about 2.4 m, brewery walls 2.9 m, trunks)

   Also, R is ignored while the dog is out for the stick (`dog.js:31`), so the dog looks stuck until you press T.
   *Fix:* whenever the dog leaves `fetch` without `onFetched`, remove `stick.mesh` and set `game.stick = null`. Add a give-up timer (about 12 s) to the fetch `out` phase.

5. **Dug page invisible after reload.** `world.js:323` always sets `pages.p6.mesh.visible = false`. With `flags.dug` set and p6 not yet read, the note is readable (`hidden = false`) but invisible and has no beacon. The objective says "Read what the dog dug up", but there's nothing to see.
   *Fix:* `this.pages.p6.mesh.visible = !!f.dug && !g.state.pages.p6;`, and add `this.beacon(this.pages.p6)` in that case.

6. **Boulder after reload with `b2open`.** The body always spawns at the top of the chute (`world.js:134-137`). Then `world.js:509` pulls it with `velocity += (plate - pos) * dt * 6` from about 36 m away. It rockets down the chute with loud rumbles, can bowl into the player, and could tunnel through the heightfield. No reset runs while `b2open` is set.
   *Fix:* in `_physics()`, if `flags.b2open`, put the body at `(chuteB.x, H + 0.9, chuteB.z)` and call `b.sleep()`.

7. **Audio never resumes after a suspend (phones).** `audio.start()` is only called in `begin()` (`main.js:92`). With `?autostart` (no gesture), or after iOS/Android suspends or interrupts the AudioContext (app backgrounded, phone call), it stays silent for the rest of the session.
   *Fix:* `addEventListener('pointerdown', () => this.audio.start())` and the same for `keydown`. `start()` is idempotent and resumes a suspended context.

## LOW

8. **Can't send the dog between zones 2 and 3 after the gate opens.** In `dog.js:58`, only the bridge case is exempted from the "different zone" refusal. After `gateOpen`, F from the forest side to alpine (or back) whines "can't get there".
   *Fix:* also allow the send when `g.state.flags.gateOpen` and both zones are ≥ 2.

9. **Audio state mismatches.**
   - `main.js:385` passes `fire: w.nearFire`. That isn't an AudioEngine field and is ignored, so campfire crackle only plays inside breweries (`indoors`). Passing it as `indoors` would wrongly muffle the outdoors, so the right fix is to add `fire` support to audio.js (about 3 lines; I can do it).
   - `thunder` is never passed (sky has no storm weather), so the thunder layer never plays. Optional: `thunder: this.sky.weather === 'rain' && Math.random() < dt / 40`.
   - All `play()` names and options used in the game are valid. `count` for bark/bark2 is supported.

10. **Dog can "lead" forever to a forage plant inside a rock collider.** `_forage` `ok()` (`world.js:366`) doesn't check collider circles. A zone-3 rock circle (0.8·s, up to about 2.2 m, plus the dog's 0.3) is larger than `arrive = 1.5` (`dog.js:125`), so the dog never arrives and keeps pushing against the rock. Q cancels it, but the same plant is chosen next time.
    *Fix:* reject spots with `resolve`-style circle overlap in `ok()`, or mark the target revealed when the dog stalls for more than 3 s.

11. **Touchscreen laptops get the phone UI.** `input.js:296` treats `'ontouchstart' in window` as touch. The touch HUD is shown, key hints are hidden, and pointer lock is never requested (`input.js:306`).
    *Fix:* use only `(pointer: coarse)`, or switch mode on the first `touchstart` vs `mousemove`.

12. **Carried item can stay stuck to the dog in the ending.** `startEnding` (`main.js:303`) forces `d.state = 'stay'` without `dropCarry()`. If the dog was carrying the stick, it stays parented to the dog (cosmetic).
    *Fix:* call `d.dropCarry()` (with fix #2/#4).

## Checked and OK
- Save/reload of `bridgeDown`, `gateOpen`, `steinFetched`/`inv.stein`, `steinPlaced` (niche mug), sheep (`sheepHome` → spawned penned; partial pens reset but stay solvable), forage `taken` ids (deterministic RNG), `ended`.
- Ingredient totals: every recipe is achievable. Moonbloom needs 2 of 12, barley 4 of 11, hops 4 of 11, elderflower 3 of 9.
- Bell sequence, rest-until-night → `isNight` (21 ≥ 20.25) → gate opens, `onClose` chaining in brewery/brew/cross, null targets in dog states.
- Touch buttons: each `data-act` maps to a handled action; map/help are reachable through the journal tabs.
