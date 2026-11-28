"""Re-import a glb in a fresh scene and render a contact sheet of clip/frame shots.
blender -b -P preview.py -- in.glb out.png Clip:frame Clip:frame ...   (frame in seconds, e.g. Run:0.25)
Optional view suffix: Clip:0.25:side  (views: q = 3/4 front (default), side, back)"""
import bpy, sys, math, os
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, out, shots = argv[0], argv[1], argv[2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
arm = next(o for o in sc.objects if o.type == 'ARMATURE')
mesh = next(o for o in sc.objects if o.type == 'MESH')
# bounds in rest
ext = max(mesh.dimensions) if max(mesh.dimensions) > 0 else 1
height = mesh.dimensions.z

# ground
bpy.ops.mesh.primitive_plane_add(size=8)
g = sc.objects[-1] if sc.objects[-1].type == 'MESH' and sc.objects[-1] != mesh else bpy.context.active_object
gm = bpy.data.materials.new('ground'); gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.35, 0.5, 0.25, 1)
bpy.context.active_object.data.materials.append(gm)
# light
ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = 3.5
lo = bpy.data.objects.new('sun', ld); sc.collection.objects.link(lo)
lo.rotation_euler = (math.radians(50), 0, math.radians(30))
w = bpy.data.worlds.new('w'); sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.6, 0.75, 0.9, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
cd = bpy.data.cameras.new('cam'); cd.lens = 50
cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x, sc.render.resolution_y = 480, 400
sc.render.film_transparent = False
sc.view_settings.view_transform = 'Standard'

center = Vector((0, 0, height * 0.5))
dist = ext * 2.6
VIEWS = {'q': (-35, 18), 'side': (-90, 8), 'back': (150, 20), 'front': (0, 10)}


def place(view):
    # character faces -Y in Blender after import; azimuth 0 = in front
    az, el = VIEWS[view]
    az, el = math.radians(az), math.radians(el)
    pos = center + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist
    cam.location = pos
    cam.rotation_euler = (center - pos).to_track_quat('-Z', 'Y').to_euler()


tiles = []
tmp = out + '.tmp.png'
for sh in shots:
    parts = sh.split(':')
    clip, tsec = parts[0], float(parts[1])
    view = parts[2] if len(parts) > 2 else 'q'
    act = bpy.data.actions.get(clip) or next((a for a in bpy.data.actions if a.name.startswith(clip)), None)
    if arm.animation_data is None:
        arm.animation_data_create()
    for tr in arm.animation_data.nla_tracks:
        tr.mute = True
    arm.animation_data.action = act
    if hasattr(arm.animation_data, 'action_slot') and act.slots:
        arm.animation_data.action_slot = act.slots[0]
    sc.frame_set(int(round(tsec * sc.render.fps)) + int(act.frame_range[0]))
    place(view)
    sc.render.filepath = tmp
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(tmp)
    px = np.array(im.pixels[:]).reshape(im.size[1], im.size[0], 4)
    tiles.append(px)
    bpy.data.images.remove(im)
    print('shot', sh, act.name if act else None)

cols = min(3, len(tiles)); rows = math.ceil(len(tiles) / cols)
H, W = tiles[0].shape[:2]
sheet = np.ones((rows * H, cols * W, 4))
for i, t in enumerate(tiles):
    r, c = divmod(i, cols)
    r = rows - 1 - r
    sheet[r * H:(r + 1) * H, c * W:(c + 1) * W] = t
img = bpy.data.images.new('sheet', cols * W, rows * H)
img.pixels = sheet.ravel()
img.filepath_raw = out; img.file_format = 'PNG'; img.save()
os.remove(tmp)
print('wrote', out)
