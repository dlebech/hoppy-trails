"""Re-import props.glb in a fresh scene and render contact sheets.
blender -b -P tools/blender/props/render_previews.py [-- sheetname ...]
"""
import math, os, sys
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GLB = os.path.join(HERE, '..', '..', '..', 'public', 'assets', 'props.glb')
OUTDIR = os.path.join(HERE, 'previews')
SHEETS = {
    'trees': (['PineA', 'PineB', 'PineSnow', 'Larch', 'DeadTree'], 6.0, 35),
    'veg_rocks': (['Stump', 'Bush', 'GrassTuft', 'Fern', 'RockA', 'RockB', 'RockC', 'Boulder', 'Cairn', 'Log'], 3.2, 30),
    'forage': (['Hops', 'Gentian', 'Edelweiss', 'Juniper', 'Elderflower', 'SpruceTips', 'Chanterelle', 'Cloudberry', 'Moonbloom', 'Barley'], 1.4, 30),
    'structures': (['Gate', 'GatePost', 'FencePiece', 'LogBridge', 'Bell', 'Cross', 'Signpost', 'Flag'], 5.0, 30),
    'items': (['Barrel', 'Mug', 'TrailMarker', 'Bench', 'Campfire', 'Lantern', 'Crate', 'Page', 'Bone', 'Stick'], 2.2, 30),
    'plates': (['PlatePaw', 'PlateBoot', 'PlateRock'], 2.2, 55),
    'round2': (['FlowerA', 'FlowerB', 'FlowerC', 'Reeds', 'LilyPad', 'Marmot', 'Woodpile', 'RockSnow', 'Haystack', 'Cow'], 2.2, 30),
    'jetty': (['Jetty', 'Cow'], 5.0, 30),
    'brewery': (['Brewery'], 9.0, 25),
    'brewery_back': (['Brewery'], 9.0, 25),
}

def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=GLB)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    w = bpy.data.worlds.new('W'); sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.65, 0.8, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(35))
    sc.collection.objects.link(sun)
    for m in bpy.data.materials:
        m.use_backface_culling = True
    # ground
    bpy.ops.mesh.primitive_plane_add(size=400)
    g = bpy.context.object; g.name = '_ground'
    gm = bpy.data.materials.new('G'); gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.25, 0.32, 0.2, 1)
    g.data.materials.append(gm)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    sc.collection.objects.link(cam); sc.camera = cam
    return sc, cam

def render(sc, cam, sheet):
    names, spacing, elev = SHEETS[sheet]
    obs = {o.name: o for o in bpy.data.objects if o.type == 'MESH' and o.name != '_ground'}
    for o in obs.values():
        o.hide_render = True
    for t in [o for o in bpy.data.objects if o.type == 'FONT']:
        bpy.data.objects.remove(t)
    cols = min(5, len(names))
    for i, n in enumerate(names):
        o = obs[n]
        o.hide_render = False
        r, c = divmod(i, cols)
        o.location = Vector(((c - (cols - 1) / 2) * spacing, r * spacing * 1.1, 0))
        o.rotation_euler.z = math.radians(180) if sheet == 'brewery_back' else 0
        if n == 'LogBridge':
            o.location.z = 0.6
        if n == 'Jetty':
            o.location.z = 2.0
        if n in ('Boulder', 'Crate'):
            o.location.z = 0.9 if n == 'Boulder' else 0.5
        bpy.ops.object.text_add(location=o.location + Vector((0, -spacing * 0.42, 0.01)))
        t = bpy.context.object; t.data.body = n; t.data.size = spacing * 0.09; t.data.align_x = 'CENTER'
    rows = (len(names) - 1) // cols + 1
    cy = (rows - 1) * spacing * 1.1 / 2
    hmax = max(obs[n].dimensions.z for n in names)
    e = math.radians(elev); az = math.radians(-25 if sheet != 'brewery_back' else 155)
    target = Vector((0, cy, hmax * 0.4))
    cam.location = target + Vector((math.sin(az) * math.cos(e), -math.cos(az) * math.cos(e), math.sin(e))) * 100
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type = 'ORTHO'; cam.data.clip_end = 500
    cam.data.ortho_scale = max(cols * spacing * 1.05, (rows * spacing * 1.1 + hmax) * 1.85) * (0.6 if 'brewery' in sheet else 1)
    sc.render.filepath = os.path.join(OUTDIR, sheet + '.png')
    bpy.ops.render.render(write_still=True)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(SHEETS)
os.makedirs(OUTDIR, exist_ok=True)
sc, cam = setup()
for s in argv:
    render(sc, cam, s)
