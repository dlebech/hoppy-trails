"""Tiny low-poly mesh builder for Hoppy Trails props.

Geometry is accumulated in Python (Blender Z-up coordinates), each face gets a
flat colour (with seeded +-5% value jitter) and is written to a CORNER colour
attribute so the glTF exporter emits COLOR_0.
"""
import math
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lerpc(a, b, t):
    a, b = (hexc(a) if isinstance(a, str) else a), (hexc(b) if isinstance(b, str) else b)
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def s2l(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def T(x=0, y=0, z=0):
    return Matrix.Translation(Vector((x, y, z)))


def R(rx=0, ry=0, rz=0):
    return Euler((math.radians(rx), math.radians(ry), math.radians(rz))).to_matrix().to_4x4()


def S(x=1, y=None, z=None):
    y = x if y is None else y
    z = x if z is None else z
    return Matrix.Diagonal((x, y, z, 1))


I4 = Matrix.Identity(4)


class MB:
    def __init__(self, seed):
        self.v, self.f, self.c = [], [], []
        self.rng = random.Random(seed)

    def r(self, a, b):
        return self.rng.uniform(a, b)

    # ------------------------------------------------------------ core
    def add(self, verts, faces, color, M=I4, jitter=0.05):
        base = len(self.v)
        pts = [M @ Vector(p) for p in verts]
        self.v += pts
        for f in faces:
            idx = [base + i for i in f]
            self.f.append(idx)
            col = color
            if callable(color):
                ps = [self.v[i] for i in idx]
                cen = sum(ps, Vector()) / len(ps)
                n = Vector()
                for i in range(len(ps)):
                    a, b = ps[i], ps[(i + 1) % len(ps)]
                    n.x += (a.y - b.y) * (a.z + b.z)
                    n.y += (a.z - b.z) * (a.x + b.x)
                    n.z += (a.x - b.x) * (a.y + b.y)
                if n.length > 0:
                    n.normalize()
                col = color(cen, n, self.rng)
            if isinstance(col, str):
                col = hexc(col)
            k = 1 + self.rng.uniform(-jitter, jitter)
            self.c.append(tuple(min(1.0, max(0.0, x * k)) for x in col))
        return base

    def twosided(self, verts, faces, color, M=I4, back=None):
        self.add(verts, faces, color, M)
        self.add(verts, [list(reversed(f)) for f in faces], back or color, M)

    # ------------------------------------------------------------ primitives
    def box(self, size, color, M=I4, center=(0, 0, 0)):
        sx, sy, sz = (s / 2 for s in size)
        cx, cy, cz = center
        v = [(cx + x * sx, cy + y * sy, cz + z * sz)
             for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
        # indices: 0(-,-,-) 1(+,-,-) 2(-,+,-) 3(+,+,-) 4..7 same at +z
        f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (1, 3, 7, 5), (3, 2, 6, 7), (2, 0, 4, 6)]
        self.add(v, f, color, M)

    def lathe(self, prof, n, colors, M=I4, phase=0.0, rj=0.0, zj=0.0, cap_bot=True, cap_top=True,
              top_color=None, bot_color=None, sx=1.0, sy=1.0):
        """prof: list of (radius, z) bottom->top. colors: one per segment or single."""
        if not isinstance(colors, (list, tuple)) or isinstance(colors[0], float):
            colors = [colors] * (len(prof) - 1)
        rings = []
        for (r, z) in prof:
            if r <= 1e-6:
                rings.append([(0, 0, z)])
                continue
            ring = []
            for i in range(n):
                a = phase + 2 * math.pi * i / n
                rr = r * (1 + self.r(-rj, rj))
                ring.append((math.cos(a) * rr * sx, math.sin(a) * rr * sy, z + self.r(-zj, zj)))
            rings.append(ring)
        for s in range(len(prof) - 1):
            lo, hi = rings[s], rings[s + 1]
            verts, faces = [], []
            if len(lo) == 1 and len(hi) == 1:
                continue
            if len(hi) == 1:
                verts = lo + hi
                faces = [(i, (i + 1) % n, n) for i in range(n)]
            elif len(lo) == 1:
                verts = hi + lo
                faces = [((i + 1) % n, i, n) for i in range(n)]
            else:
                verts = lo + hi
                faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
            self.add(verts, faces, colors[s], M)
        if cap_bot and len(rings[0]) > 1:
            self.add(rings[0], [list(reversed(range(n)))], bot_color or colors[0], M)
        if cap_top and len(rings[-1]) > 1:
            self.add(rings[-1], [list(range(n))], top_color or colors[-1], M)

    def tube(self, p0, p1, r0, r1, n, color, cap=True, phase=0.0, top_color=None, M=I4):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        self.lathe([(r0, 0), (r1, d.length)], n, color, M @ Matrix.Translation(p0) @ rot,
                   phase=phase, cap_bot=cap, cap_top=cap, top_color=top_color)

    def hull(self, pts, color, M=I4, dissolve=True):
        bm = bmesh.new()
        for p in pts:
            bm.verts.new(p)
        bmesh.ops.convex_hull(bm, input=bm.verts[:])
        if dissolve:
            bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(2), verts=bm.verts[:], edges=bm.edges[:])
        bm.verts.ensure_lookup_table()
        used = [v for v in bm.verts if v.link_faces]
        idx = {v: i for i, v in enumerate(used)}
        verts = [tuple(v.co) for v in used]
        faces = [[idx[v] for v in f.verts] for f in bm.faces]
        bm.free()
        self.add(verts, faces, color, M)

    def rock(self, n, sx, sy, sz, color, M=I4, flat_bottom=True, dissolve=True):
        pts = []
        for _ in range(n):
            u = self.r(-1, 1)
            a = self.r(0, 2 * math.pi)
            s = math.sqrt(1 - u * u)
            k = self.r(0.8, 1.0)
            z = u * k
            if flat_bottom:
                z = max(z, -0.35)
            pts.append((math.cos(a) * s * k * sx, math.sin(a) * s * k * sy, z * sz))
        self.hull(pts, color, M, dissolve)

    def ico(self, subdiv, radius, color, M=I4):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
        bm.verts.ensure_lookup_table()
        verts = [tuple(v.co) for v in bm.verts]
        faces = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        self.add(verts, faces, color, M)

    def octa(self, r, color, M=I4, h=None):
        h = h or r
        v = [(r, 0, 0), (0, r, 0), (-r, 0, 0), (0, -r, 0), (0, 0, h), (0, 0, -h)]
        f = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
        self.add(v, f, color, M)

    # ------------------------------------------------------------ output
    def bounds(self):
        xs = [p.x for p in self.v]; ys = [p.y for p in self.v]; zs = [p.z for p in self.v]
        return (min(xs), min(ys), min(zs)), (max(xs), max(ys), max(zs))

    def shift(self, dx=0, dy=0, dz=0):
        for p in self.v:
            p.x += dx; p.y += dy; p.z += dz

    def ground(self):
        """Move so the lowest point sits at z=0 (x/y unchanged)."""
        (_, _, z0), _ = self.bounds()
        self.shift(dz=-z0)

    def to_object(self, name, mat):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in self.v], [], [list(f) for f in self.f])
        me.validate(clean_customdata=False)
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        cols = []
        for poly in me.polygons:
            c = self.c[poly.index]
            lin = (s2l(c[0]), s2l(c[1]), s2l(c[2]), 1.0)
            for _ in poly.loop_indices:
                cols.extend(lin)
        attr.data.foreach_set('color', cols)
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = 0
        for p in me.polygons:
            p.use_smooth = False
        me.materials.append(mat)
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def make_material():
    mat = bpy.data.materials.new('PropsMat')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.9
    bsdf.inputs['Metallic'].default_value = 0.0
    return mat
