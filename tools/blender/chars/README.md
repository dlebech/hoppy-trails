# Animated characters (Blender 5.3, headless, Python-generated)

Regenerate (from the project root):
```
blender -b -P tools/blender/chars/dog.py      # -> public/assets/dog.glb
blender -b -P tools/blender/chars/hiker.py    # -> public/assets/hiker.glb
blender -b -P tools/blender/chars/sheep.py    # -> public/assets/sheep.glb
node tools/blender/chars/inspect_glb.mjs public/assets/*.glb        # clip names, attrs, tris
cd tools/blender/chars && blender -b -P preview.py -- ../../../public/assets/dog.glb previews/x.png Run:0.25 Sit:0:side
```
`charlib.py` is the shared builder: primitives are rigidly skinned to one bone each, then joined. It also sets vertex colours, the armature and the actions.

## Files
| File | Tris | Bones | Clips (seconds) |
|---|---|---|---|
| dog.glb (fluffy border collie mix, round 2) | 1868 | 19 | Idle 2.0 (loop), Walk 1.0 (loop), Run 0.5 (gallop, loop), Sit 1.0 (loop, tail wag), Sniff 2.0 (loop), Bark 0.6 (one-shot), Dig 0.5 (loop) |
| hiker.glb (player) | 848 | 14 | Idle 3.0 (loop), Walk 1.07 (loop), Run 0.67 (loop), Pet 1.5 (crouched petting, loop), Cheer 1.0 (one-shot) |
| sheep.glb | 768 | 11 | Idle 4.0 (loop, graze dip in the middle), Walk 1.2 (loop) |

## Conventions
- Units are metres, Y-up. The origin is on the ground between the feet, and every character faces **+Z** in glTF space.
- Sizes: the dog's shoulder is about 0.55 m (0.87 m to the ear tips), it is stocky with short legs and a deep chest, and it measures about 1.2 m from nose to tail tip (bounds z -0.68..+0.53). The hiker is 1.75 m to the top of the head and 1.83 m including the beanie pom-pom. The sheep's shoulder is about 0.7 m and its wool top is 0.87 m.
- Each file has one skinned mesh, one skin and one material with no textures. Colour comes from `COLOR_0` (sRGB-authored vertex colours, exported linear), so in three.js use `material.vertexColors = true` (GLTFLoader sets this automatically). Shading is flat (split normals).
- Clips are in place (no horizontal root motion). Small vertical bobs are on the `root` bone. The game must move the character and scale the walk/run playback rate to the ground speed. Suggested speeds at timeScale 1: dog walk ≈ 1.0 m/s, dog run ≈ 4 m/s, hiker walk ≈ 1.4 m/s, hiker run ≈ 3.5 m/s, sheep walk ≈ 0.6 m/s.
- Every clip keys every bone, so crossfades never leave stale bone poses. In looping clips the first frame equals the last. The one-shots (Bark, Cheer) start and end in the rest pose, so play them with `LoopOnce` + `clampWhenFinished` or crossfade back.
- Pet: the hiker crouches and strokes with the **right** hand toward -X (the character's right side). Put the dog about 0.45 m to the hiker's right, roughly facing the same way.
- 30 fps sampling, linear keys.
