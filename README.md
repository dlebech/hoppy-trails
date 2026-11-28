# Hoppy Trails 🍺🐕

An alpine ramble for two legs, four paws, and three hidden breweries.
A 3D browser game (three.js + cannon-es) — a narrative puzzle hike with your border collie.

**Play it in the browser: https://hoppy-trails.netlify.app**

[![Hoppy Trails title screen: the hiker and the collie at the trailhead signpost in an alpine meadow](docs/title-screen.jpg)](https://hoppy-trails.netlify.app)

## Play

```sh
npm install
npm run dev        # http://localhost:5173  (also on your LAN – open the Network URL on a phone)
npm run build      # static site in dist/ (any static host works)
```

Desktop: **WASD** move · **mouse** look (click to capture) · **Shift** run · **Space** hop
**E** use / pick / read / pet the dog · **Q** dog sniffs something out · **F** send dog to where you look
**R** come · **T** stay · **G** throw a stick · **J** journal · **M** map · **H** help

Phone/tablet: left thumb = move (push far to run), right thumb = look, on-screen buttons for everything else.
Progress autosaves to localStorage.

## The walk

1. **The Meadow** – follow the blazes, let the dog track the smell of malt to the Almstube, herd three sheep
   home to open it, then cross the gorge (one stone for boots, one for paws).
2. **The Forest** – track juniper smoke to the Hollow Root, roll a boulder down the old chute to unlock it,
   send the dog up a ledge for Wim's stein, and wait for moonlight at the Toll Gate.
3. **The High Country** – the dog digs a clue out of the snow, three bells in the right order open the
   Gipfelstube, and the last brew gets carried to the summit cross for sunrise.

Forage ten ingredients (one only opens at night) and brew six beers, each with a perk.

## Code map

| file | what |
| --- | --- |
| `src/main.js` | game loop, story events, save, ending |
| `src/terrain.js` / `layout.js` | procedural heightfield, biomes, trail, site coordinates |
| `src/world.js` | vegetation instancing, structures, puzzles, sheep, physics (cannon-es), forage |
| `src/dog.js` / `player.js` | companion AI (follow, track, go-to, fetch, dig) and the hiker controller |
| `src/sky.js` | day/night, weather, fog, precipitation, fireflies |
| `src/audio.js` | fully procedural WebAudio (ambience, one-shots, generative music) |
| `src/ui.js`, `index.html` | HUD, journal, brewing, minimap, touch controls |
| `tools/blender/` | headless-Blender generators for `public/assets/*.glb` |
| `tools/shot.mjs` + `tools/*.js` | headless-Chrome screenshot / scripted play-test harness |

Debug: add `?fps` for a counter, `?fresh` to ignore the save, `?q=low|high` to force quality. `window.G.debug` has
`tp(x,z)`, `time(h)`, `weather(name)`, `giveAll()`.
