"""Shared helpers for scripted low-poly rigid-skinned characters (Blender 5.x).

Conventions (Blender space): character faces -Y, Z up, +X is the character's LEFT.
Every bone gets a roll so its local X axis == world +X in rest pose. Therefore:
  * rotation about local X = pitch.  For a bone pointing DOWN, +X rot swings its tip
    BACKWARD (+Y).  For a bone pointing FORWARD (-Y), +X rot tips it DOWN.
  * rotation about local Z (= X x boneDir): for a DOWN bone local Z = +Y world, +Z rot
    swings the tip toward -X (character's right).  For a forward bone local Z = -Z world.
    For a backward bone (+Y) local Z = +Z world (yaw).
"""
import bpy, bmesh, math
from mathutils import Vector, Matrix, Euler

FPS = 30


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS


def srgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)


class Builder:
    def __init__(self, name):
        self.name = name
        self.parts = []  # (bmesh, bone, colorfn)

    # --- primitive makers: return bmesh in local coords, then transformed ---
    def _add(self, bm, bone, color, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        m = Matrix.LocRotScale(Vector(loc), Euler([math.radians(a) for a in rot]), Vector(scale))
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
        self.parts.append((bm, bone, color))
        return bm

    def box(self, bone, color, size, loc, rot=(0, 0, 0), taper=None):
        """taper=(sx, sy) scales the +Z face (in local coords) for wedge-ish shapes."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            if taper and v.co.z > 0:
                v.co.x *= taper[0]
                v.co.y *= taper[1]
        return self._add(bm, bone, color, loc, rot, size)

    def ico(self, bone, color, radius, loc, scale=(1, 1, 1), rot=(0, 0, 0), sub=1):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        return self._add(bm, bone, color, loc, rot, tuple(radius * s for s in scale))

    def seg(self, bone, color, a, b, r1, r2=None, sides=6, cap_scale=None):
        """Tapered cylinder from point a to b (world)."""
        r2 = r1 if r2 is None else r2
        a, b = Vector(a), Vector(b)
        d = b - a
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=sides,
                              radius1=r1, radius2=r2, depth=d.length)
        # cone is centered, along Z; align Z to d
        rotq = Vector((0, 0, 1)).rotation_difference(d.normalized())
        m = Matrix.Translation((a + b) / 2) @ rotq.to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
        self.parts.append((bm, bone, color))
        return bm

    def cone(self, bone, color, a, b, r, sides=6):
        return self.seg(bone, color, a, b, r, 0.0005, sides)

    # --- build final mesh ---
    def build_mesh(self):
        me = bpy.data.meshes.new(self.name)
        bm = bmesh.new()
        groups = []
        face_info = []  # per face: (bone, color)
        for pbm, bone, color in self.parts:
            if bone not in groups:
                groups.append(bone)
            off = len(bm.verts)
            vmap = [bm.verts.new(v.co) for v in pbm.verts]
            for f in pbm.faces:
                try:
                    nf = bm.faces.new([vmap[v.index] for v in f.verts])
                except ValueError:
                    continue
                c = nf.calc_center_median()
                col = color(c) if callable(color) else color
                face_info.append((bone, col))
            pbm.free()
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(obj)
        # vertex groups (rigid)
        vg = {g: obj.vertex_groups.new(name=g) for g in groups}
        vbone = {}
        for pi, poly in enumerate(me.polygons):
            for vi in poly.vertices:
                vbone[vi] = face_info[pi][0]
        for vi, b in vbone.items():
            vg[b].add([vi], 1.0, 'REPLACE')
        # colours (face corner)
        attr = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
        for pi, poly in enumerate(me.polygons):
            col = face_info[pi][1]
            for li in poly.loop_indices:
                attr.data[li].color_srgb = col
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = 0
        for p in me.polygons:
            p.use_smooth = False
        # recalc normals outward
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free()
        # material
        mat = bpy.data.materials.new(self.name + '_mat')
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        ca = nt.nodes.new('ShaderNodeVertexColor')
        ca.layer_name = 'Color'
        nt.links.new(ca.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.85
        me.materials.append(mat)
        self.obj = obj
        print(f'[{self.name}] tris:', sum(len(p.vertices) - 2 for p in me.polygons))
        return obj


def build_armature(name, bones):
    """bones: list of (name, head, tail, parent)."""
    arm = bpy.data.armatures.new(name + '_rig')
    ob = bpy.data.objects.new(name + '_rig', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for bn, h, t, par in bones:
        eb = arm.edit_bones.new(bn)
        eb.head = Vector(h)
        eb.tail = Vector(t)
        d = (eb.tail - eb.head).normalized()
        z = Vector((1, 0, 0)).cross(d)
        if z.length < 1e-4:
            z = Vector((0, 0, 1))
        eb.align_roll(z)
        if par:
            eb.parent = arm.edit_bones[par]
        eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'XYZ'
    return ob


def skin(mesh_obj, arm_obj):
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm_obj


def make_action(arm_obj, name, nframes, posefn, loop=True):
    """posefn(t) -> {bone: dict(r=(x,y,z) degrees, l=(x,y,z), s=(x,y,z))}.
    Samples frames 0..nframes inclusive; t = i/nframes. For loops posefn must be periodic."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    arm_obj.animation_data.action = act
    for i in range(nframes + 1):
        t = i / nframes
        if loop and i == nframes:
            t = 0.0
        pose = posefn(t)
        for pb in arm_obj.pose.bones:
            p = pose.get(pb.name, {})
            r = p.get('r', (0, 0, 0))
            pb.rotation_euler = [math.radians(a) for a in r]
            pb.location = p.get('l', (0, 0, 0))
            pb.scale = p.get('s', (1, 1, 1))
            pb.keyframe_insert('rotation_euler', frame=i)
            pb.keyframe_insert('location', frame=i)
            pb.keyframe_insert('scale', frame=i)
    act.frame_range = (0, nframes)
    act.use_frame_range = True
    # linear interpolation (we key every frame anyway)
    try:
        for fc in act.fcurves:
            for k in fc.keyframe_points:
                k.interpolation = 'LINEAR'
    except AttributeError:
        pass
    # push to NLA so it's kept and named
    tr = arm_obj.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 0, act)
    st.name = name
    tr.mute = True
    arm_obj.animation_data.action = None
    return act


def export(path):
    for ob in bpy.context.scene.objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=False,
        export_animations=True, export_animation_mode='ACTIONS',
        export_vertex_color='MATERIAL', export_lights=False, export_cameras=False,
        export_force_sampling=True, export_frame_range=False,
        export_anim_slide_to_zero=True, export_reset_pose_bones=True,
        export_optimize_animation_size=False)
    print('exported', path)


# small math helpers for animation
def S(t, k=1.0, ph=0.0):
    return math.sin(2 * math.pi * (k * t + ph))


def C(t, k=1.0, ph=0.0):
    return math.cos(2 * math.pi * (k * t + ph))


def pos(x):
    return max(0.0, x)


def smooth(e0, e1, x):
    if e1 == e0:
        return 1.0 if x >= e1 else 0.0
    u = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return u * u * (3 - 2 * u)
