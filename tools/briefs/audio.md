# Brief: procedural audio engine (WebAudio, zero asset files)
Read tools/briefs/common.md first (the Blender parts don't apply to you).
Create `src/audio.js` (ES module, no dependencies) + a manual test page `tools/audio-test.html` (+ any test scripts in tools/audio/). Do not edit other files in src/.

Exact API the game will call:
```js
export class AudioEngine {
  constructor()                 // must NOT create an AudioContext yet
  async start()                 // call from a user gesture: creates/resumes AudioContext, builds graph. Idempotent.
  get started()                 // boolean
  setVolume(master01)           // 0..1 master, smooth
  setMuted(bool)
  update(dt, state)             // called every frame; all fields 0..1 floats unless noted, any may be missing (default 0):
     // state = { wind, rain, forest, altitude, night, water, snow, indoors, thunder(optional trigger bool) }
     // -> crossfades continuous ambience layers: wind (filtered noise w/ slow gusting, stronger & more whistly w/ altitude), rain (hiss + drips), forest birdsong by day (random procedural chirps/trills, varied species), crickets + occasional owl at night, stream/water burble by proximity, cosy fire crackle + muffling when indoors.
  play(name, opts)              // one-shots; opts = { volume=1, pitch=1, pan=0 }. names:
     // 'bark' (medium dog, friendly double-capable), 'bark2' (excited higher), 'whine', 'pant', 'sniff', 'dig',
     // 'step_grass', 'step_rock', 'step_snow', 'step_wood', 'pickup' (soft pluck + sparkle), 'page' (paper rustle + gentle chime),
     // 'plate_down' (stone clunk), 'plate_up', 'gate' (heavy wood/stone grinding ~1.5 s), 'boulder' (low rumble thud), 'splash',
     // 'sheep' (baa, randomised), 'bell' (alpine bronze bell, long tail), 'cowbell', 'brew' (bubbling + hiss ~2 s), 'pour', 'sip_cheers' (glass clink + ahh-like filtered noise),
     // 'ui_click', 'ui_open', 'ui_close', 'error' (soft, not harsh), 'discover' (warm rising 3-note motif), 'quest' (bigger fanfare, ~2 s, alpine-horn-ish), 'whistle' (human two-note dog whistle)
  setMusic(mood)                // 'none' | 'meadow' | 'forest' | 'summit' | 'night' | 'brewery' | 'finale' — generative, sparse, gentle ambient music (e.g. soft plucked/hammered-dulcimer or kalimba-like tones + warm pad, pentatonic/dorian, slow; accordion-ish drone for 'brewery'; hopeful and fuller for 'finale'). ~2–4 s crossfade between moods. Must never be annoying over a 30-minute session: sparse, quiet, lots of silence, randomised phrases.
  setMusicVolume(v01)
}
```
Quality bar: sounds must be pleasant and recognisable, mixed sensibly (master limiter/compressor, no clipping, one-shots around -12 dBFS, ambience quieter, music quietest). Unknown names must not throw. Everything must be safe to call before start() (no-ops). Keep CPU light (reuse noise buffers, cap concurrent voices, clean up nodes after they end).
Verify: (1) `node --check src/audio.js`; (2) a headless Chrome test (puppeteer-core is installed in the project; chrome at /usr/bin/google-chrome; launch with --autoplay-policy=no-user-gesture-required) that loads the test page, starts the engine, fires every one-shot and every music mood, runs update() with varied state for ~10 s and asserts no console errors/exceptions; (3) ideally render a few sounds through an OfflineAudioContext (or an AnalyserNode in the live context) and assert non-silent, non-clipping peak levels. The test page should have buttons for every sound/mood and sliders for the state fields so a human can audition.
