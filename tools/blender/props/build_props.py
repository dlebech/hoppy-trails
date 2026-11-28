"""Build public/assets/props.glb.

Run:  blender -b -P tools/blender/props/build_props.py
All modelling is in Blender space (Z up, front = -Y) and exported Y-up, so
-Y here becomes +Z in glTF.
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib  # noqa: E402
import plib  # noqa: E402
importlib.reload(plib)
from plib import MB, R, S, T, hexc, lerpc, make_material  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'props.glb')

BUILDERS = {}


def prop(name):
    def deco(fn):
        BUILDERS[name] = fn
        return fn
    return deco


# ------------------------------------------------------------------ palette
BARK = '#6b4a32'
BARK_D = '#4e3524'
WOOD = '#9a6a42'
WOOD_L = '#c4935e'
WOOD_END = '#d9b07a'
TIMBER = '#4f3324'
TIMBER_L = '#6e4a32'
STONE = '#8d8f93'
STONE_W = '#9c958a'
STONE_C = '#7d8690'
MOSS = '#6f8f3c'
IRON = '#3b3b42'
SNOW = '#eef3f8'
CREAM = '#f1e4c2'
RED = '#c8322a'
WHITE = '#f2f0ea'


def stone_col(base=STONE, moss=0.45):
    """Grey with warm/cool variation, darker undersides, mossy on upward faces."""
    def f(c, n, rng):
        if n.z > 0.8 and rng.random() < moss:
            return lerpc('#6a8a38', '#8aa64a', rng.random())
        col = lerpc('#7a8490', '#a89e8e', rng.random())
        col = lerpc(col, base, 0.35)
        if n.z < -0.2:
            col = lerpc(col, '#4e525a', 0.4)
        elif n.z > 0.5:
            col = lerpc(col, '#c4c2bc', 0.15)
        return col
    return f


def leaf_col(a, b):
    def f(c, n, rng):
        return lerpc(a, b, rng.random())
    return f


# ------------------------------------------------------------------ conifers
def tier(m, z0, h, r, n, up, lo, under, phase=0.0, drop=0.35, M=None, tipcol=None):
    """under=None skips the underside fan (saves 2n tris on high tiers)."""
    """One chunky conifer tier: apex fan + jagged branchy skirt + hollow underside."""
    M = M or plib.I4
    apex = (m.r(-0.04, 0.04) * r, m.r(-0.04, 0.04) * r, z0 + h)
    zm = z0 + h * 0.42
    mid = []
    for i in range(n):
        a = phase + 2 * math.pi * i / n
        rr = r * 0.58 * m.r(0.9, 1.1)
        mid.append((math.cos(a) * rr, math.sin(a) * rr, zm + m.r(-0.05, 0.05) * h))
    bot = []
    for j in range(2 * n):
        a = phase + math.pi * j / n
        if j % 2:  # branch tip, long and drooping
            rr = r * m.r(0.92, 1.1)
            z = z0 - drop * m.r(0.7, 1.2) * h * 0.5
        else:
            rr = r * m.r(0.68, 0.78)
            z = z0 + h * 0.06
        bot.append((math.cos(a) * rr, math.sin(a) * rr, z))
    cen = (0, 0, z0 + h * 0.22)
    V = mid + bot + [apex, cen]
    A, C = len(V) - 2, len(V) - 1
    B = lambda j: n + (j % (2 * n))  # noqa: E731
    top = [(i, (i + 1) % n, A) for i in range(n)]
    band = []
    for i in range(n):
        i1 = (i + 1) % n
        band += [(B(2 * i), B(2 * i + 1), i), (B(2 * i + 1), i1, i), (B(2 * i + 1), B(2 * i + 2), i1)]
    und = [(B(j + 1), B(j), C) for j in range(2 * n)]
    m.add(V, top, tipcol or up, M)
    m.add(V, band, lo, M)
    if under:
        m.add(V, und, under, M)


@prop('PineA')
def pine_a(m=None, snow=False):
    m = m or MB(11)
    m.lathe([(0.26, -0.1), (0.13, 2.0)], 5, BARK, cap_bot=False, cap_top=False)
    tiers = [(0.9, 1.6, 2.15), (2.1, 1.55, 1.8), (3.3, 1.5, 1.45), (4.45, 1.4, 1.1), (5.5, 1.35, 0.75), (6.5, 1.5, 0.45)]
    for k, (z0, h, r) in enumerate(tiers):
        g = k / (len(tiers) - 1)
        up = lerpc('#3f7444', '#5b9150', g)
        lo = lerpc('#2c5638', '#3f7444', g)
        if snow:
            up = SNOW
        tier(m, z0, h, r, 6, up, lo, '#1f3d2a' if k < len(tiers) - 1 else None, phase=k * 0.55 + m.r(-0.2, 0.2), drop=0.45)
    return m


@prop('PineB')
def pine_b():
    """Fir: fewer, broader, flatter tiers; slightly lopsided, blue-green, bushier top."""
    m = MB(23)
    m.lathe([(0.3, -0.1), (0.14, 2.2)], 5, BARK_D, cap_bot=False, cap_top=False)
    tiers = [(1.0, 1.35, 2.6, 0.0), (2.15, 1.3, 2.15, 0.08), (3.2, 1.25, 1.65, -0.06), (4.15, 1.3, 1.15, 0.1), (5.05, 1.45, 0.62, 0.0)]
    for k, (z0, h, r, ox) in enumerate(tiers):
        g = k / (len(tiers) - 1)
        up = lerpc('#3d6b5a', '#5f8f6a', g)
        lo = lerpc('#2a4d44', '#3d6b5a', g)
        tier(m, z0, h, r, 7, up, lo, '#1c3630' if k < len(tiers) - 1 else None, phase=k * 0.9, drop=0.6, M=T(ox * 3, 0, 0))
    return m


@prop('PineSnow')
def pine_snow():
    return pine_a(MB(11), snow=True)


@prop('Larch')
def larch():
    m = MB(31)
    m.lathe([(0.22, -0.1), (0.16, 2.5), (0.09, 5.0), (0.0, 7.1)], 5, [BARK, BARK_D, BARK_D], cap_bot=False)
    golds = ['#e6a33a', '#d98a2a', '#f0bc52', '#cf7f26']
    tiers = [(1.8, 0.9, 1.7), (2.9, 0.85, 1.45), (3.9, 0.8, 1.2), (4.85, 0.75, 0.95), (5.7, 0.75, 0.7), (6.4, 0.75, 0.42)]
    for k, (z0, h, r) in enumerate(tiers):
        # sparse: each tier is 3-4 separate drooping tufts around the trunk
        cnt = 3 if k < 3 else 2
        for t in range(cnt):
            a = 2 * math.pi * t / cnt + k * 1.1 + m.r(-0.3, 0.3)
            off = r * 0.5
            M = T(math.cos(a) * off, math.sin(a) * off, z0) @ R(0, 0, math.degrees(a)) @ S(1.3, 0.85, 1)
            c1, c2 = golds[(k + t) % 4], golds[(k + t + 1) % 4]
            m.lathe([(r * 0.6, 0), (r * 0.36, h * 0.55), (0, h)], 4, [c1, c2], M=M,
                    rj=0.15, bot_color='#9a5e1e', phase=m.r(0, 1))
    return m


@prop('DeadTree')
def dead_tree():
    m = MB(41)
    col = '#8f8070'
    dark = '#6c5f52'
    pts = [(0, 0, -0.1), (0.05, 0, 1.4), (-0.08, 0.06, 2.9), (0.06, -0.04, 4.1), (0.15, 0.0, 5.0)]
    rs = [0.3, 0.22, 0.15, 0.09, 0.03]
    for i in range(len(pts) - 1):
        m.tube(pts[i], pts[i + 1], rs[i], rs[i + 1] * 1.05, 5, col if i % 2 == 0 else dark, cap=False, phase=i * 0.3)
    br = [((0.04, 0, 2.0), (1.3, 0.3, 3.0), 0.09), ((-0.06, 0.05, 2.6), (-1.1, -0.4, 3.6), 0.08),
          ((0.02, -0.03, 3.5), (0.5, -0.9, 4.3), 0.06), ((0.0, 0.04, 1.2), (-0.7, 0.6, 1.7), 0.07)]
    for p0, p1, r in br:
        m.tube(p0, p1, r, r * 0.3, 4, dark)
        # twig fork
        mid = tuple(a + (b - a) * 0.7 for a, b in zip(p0, p1))
        m.tube(mid, (p1[0] * 0.8, p1[1] * 0.8 + 0.3, p1[2] + 0.5), r * 0.5, 0.01, 3, col, cap=False)
    # root flare
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        m.tube((0, 0, 0.35), (math.cos(a) * 0.65, math.sin(a) * 0.65, -0.05), 0.14, 0.04, 4, dark, cap=False)
    return m


@prop('Stump')
def stump():
    m = MB(51)
    m.lathe([(0.4, -0.05), (0.36, 0.2), (0.33, 0.5)], 8, [BARK, BARK_D], rj=0.06, top_color=WOOD_END, cap_bot=False)
    m.lathe([(0.24, 0.501), (0.24, 0.51)], 8, WOOD_L, cap_bot=False, top_color='#c79a62')
    for k in range(4):
        a = k * math.pi / 2 + 0.3
        m.tube((math.cos(a) * 0.2, math.sin(a) * 0.2, 0.3), (math.cos(a) * 0.58, math.sin(a) * 0.58, -0.02), 0.11, 0.03, 4, BARK_D, cap=False)
    return m


@prop('Bush')
def bush():
    m = MB(61)
    col = leaf_col('#3f7a3a', '#5e9a46')
    for (x, y, z, s) in [(0, 0, 0.45, 0.55), (0.35, 0.1, 0.35, 0.4), (-0.3, -0.15, 0.32, 0.42), (0.05, -0.35, 0.3, 0.35), (-0.05, 0.32, 0.33, 0.36)]:
        m.rock(16, s, s, s * 0.9, col, M=T(x, y, z), flat_bottom=False)
    m.ground()
    return m


@prop('GrassTuft')
def grass():
    m = MB(71)
    cols = ['#6a9a3a', '#82ad45', '#5a8a34']
    for k in range(6):
        a = k * math.pi / 3 + m.r(-0.3, 0.3)
        lean = m.r(0.08, 0.16)
        h = m.r(0.26, 0.36)
        w = 0.035
        ca, sa = math.cos(a), math.sin(a)
        px, py = -sa * w, ca * w
        V = [(px, py, 0), (-px, -py, 0), (ca * lean, sa * lean, h)]
        m.twosided(V, [(0, 1, 2)], cols[k % 3], M=T(ca * 0.03, sa * 0.03, 0))
    return m


@prop('Fern')
def fern():
    m = MB(81)
    for k in range(5):
        a = k * 2 * math.pi / 5 + m.r(-0.2, 0.2)
        L = m.r(0.45, 0.55)
        w = 0.11
        V = [(0, 0, 0.02), (L * 0.45, -w, 0.24), (L, 0, 0.12), (L * 0.45, w, 0.24), (L * 0.5, 0, 0.27)]
        F = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
        top = lerpc('#4f8a3a', '#6aa848', m.rng.random())
        m.twosided(V, F, top, M=R(0, 0, math.degrees(a)), back='#3c6b2e')
    return m


# ------------------------------------------------------------------ rocks
@prop('RockA')
def rock_a():
    """Wide, low slab boulder with a smaller buddy."""
    m = MB(91)
    m.rock(26, 1.2, 0.85, 0.75, stone_col(STONE, 0.6), M=R(0, 0, 10), dissolve=False)
    m.rock(12, 0.5, 0.45, 0.45, stone_col(STONE_W, 0.5), M=T(0.95, -0.45, 0.05) @ R(0, 0, 40), dissolve=False)
    m.ground(); m.shift(dz=-0.08)
    return m


@prop('RockB')
def rock_b():
    """Tall leaning crag/menhir-ish shard."""
    m = MB(92)
    pts = []
    for i in range(28):
        t = m.r(0, 1)
        w = 0.6 * (1 - t * 0.55)
        a = m.r(0, 2 * math.pi)
        pts.append((math.cos(a) * w + t * 0.25, math.sin(a) * w * 0.8, t * 2.2))
    pts += [(0.35, 0.05, 2.25), (0.1, -0.1, 2.15)]
    m.hull(pts, stone_col(STONE_C, 0.35), dissolve=False)
    m.ground(); m.shift(dz=-0.08)
    return m


@prop('RockC')
def rock_c():
    """Chunky blocky boulder with a flat mossy top."""
    m = MB(93)
    pts = []
    for _ in range(22):
        pts.append((m.r(-0.8, 0.8), m.r(-0.7, 0.7), m.r(0, 1.0)))
    pts += [(-0.6, -0.5, 1.0), (0.6, 0.5, 1.05), (0.5, -0.55, 0.95), (-0.55, 0.6, 0.98)]
    m.hull(pts, stone_col(STONE_W, 0.85), dissolve=False)
    m.ground(); m.shift(dz=-0.06)
    return m


@prop('Boulder')
def boulder():
    m = MB(94)
    m.ico(2, 0.9, stone_col(STONE, 0.35))
    return m


@prop('Cairn')
def cairn():
    m = MB(95)
    z = 0
    for k, (sx, sz) in enumerate([(0.55, 0.3), (0.46, 0.26), (0.38, 0.24), (0.3, 0.22), (0.22, 0.2), (0.14, 0.18)]):
        ox, oy = m.r(-0.04, 0.04), m.r(-0.04, 0.04)
        m.rock(10, sx, sx * 0.85, sz * 0.6, stone_col(STONE_W, 0.25), M=T(ox, oy, z + sz * 0.45) @ R(m.r(-6, 6), m.r(-6, 6), m.r(0, 180)), flat_bottom=False)
        z += sz * 0.82
    m.ground()
    return m


# ------------------------------------------------------------------ forageables
@prop('Hops')
def hops():
    m = MB(101)
    m.box((0.05, 0.05, 0.95), '#8a6a48', center=(0, 0, 0.475))
    # spiralling bine
    prev = None
    for k in range(5):
        a = k * 1.7
        p = (math.cos(a) * 0.07, math.sin(a) * 0.07, 0.05 + k * 0.2)
        if prev:
            m.tube(prev, p, 0.015, 0.015, 3, '#4f7a2e', cap=False)
        prev = p
    # leaves
    for k, z in enumerate([0.3, 0.55, 0.8]):
        a = k * 2.1
        V = [(0, 0, 0), (0.12, -0.07, 0.03), (0.2, 0, 0.0), (0.12, 0.07, 0.03)]
        m.twosided(V, [(0, 1, 2, 3)], '#4c8a32', M=T(math.cos(a) * 0.06, math.sin(a) * 0.06, z) @ R(0, -15, math.degrees(a)), back='#3a6a28')
    # pale green cones (chunky so they read)
    cones = [(0.17, 0.0, 0.85), (-0.12, 0.13, 0.75), (0.05, -0.16, 0.62), (-0.15, -0.08, 0.5), (0.15, 0.12, 0.42), (0.0, 0.17, 0.95), (-0.12, -0.05, 0.98)]
    for k, (x, y, z) in enumerate(cones):
        col = leaf_col('#b8e07a', '#d2ee96')
        m.lathe([(0.0, 0.0), (0.075, 0.07), (0.0, 0.17)], 5, [col, col], M=T(x, y, z - 0.13) @ R(m.r(-10, 10), m.r(-10, 10), k * 40))
    return m


@prop('Gentian')
def gentian():
    m = MB(102)
    # leaf rosette
    for k in range(5):
        a = k * 2 * math.pi / 5
        V = [(0, 0, 0.01), (0.1, -0.05, 0.05), (0.2, 0, 0.03), (0.1, 0.05, 0.05)]
        m.twosided(V, [(0, 1, 2, 3)], '#3d7a3a', M=R(0, 0, math.degrees(a)), back='#2d5a2c')
    flowers = [(0, 0, 0.32), (0.11, 0.05, 0.25), (-0.1, 0.07, 0.27), (0.03, -0.11, 0.24), (-0.07, -0.08, 0.2)]
    for k, (x, y, h) in enumerate(flowers):
        m.tube((x * 0.3, y * 0.3, 0), (x, y, h - 0.12), 0.012, 0.012, 3, '#4a7a34', cap=False)
        tilt = R(math.degrees(-y * 2.5), math.degrees(x * 2.5), k * 30)
        # trumpet: narrow base, flaring deep blue cup, darker throat on top
        m.lathe([(0.0, 0.0), (0.045, 0.1), (0.09, 0.155)], 5,
                ['#1d3ab0', '#2a4fd6'], M=T(x, y, h - 0.14) @ tilt, top_color='#0f1f6a')
    return m


@prop('Edelweiss')
def edelweiss():
    m = MB(103)
    for k in range(4):
        a = k * math.pi / 2 + 0.2
        V = [(0, 0, 0.01), (0.07, -0.03, 0.04), (0.15, 0, 0.02), (0.07, 0.03, 0.04)]
        m.twosided(V, [(0, 1, 2, 3)], '#a9b79c', M=R(0, 0, math.degrees(a)), back='#8a9a80')
    heads = [(0, 0, 0.3, 0.11), (0.12, 0.04, 0.22, 0.09), (-0.09, 0.09, 0.24, 0.09), (0.0, -0.12, 0.19, 0.085)]
    for k, (x, y, h, r) in enumerate(heads):
        m.tube((x * 0.2, y * 0.2, 0), (x, y, h), 0.012, 0.012, 3, '#9aab8a', cap=False)
        n = 6
        V = [(0, 0, 0.012)]
        for i in range(2 * n):
            a = math.pi * i / n + k
            rr = r if i % 2 == 0 else r * 0.38
            V.append((math.cos(a) * rr, math.sin(a) * rr, 0.0 if i % 2 == 0 else 0.008))
        F = [(0, 1 + i, 1 + (i + 1) % (2 * n)) for i in range(2 * n)]
        M = T(x, y, h) @ R(m.r(-12, 12), m.r(-12, 12), 0)
        m.twosided(V, F, leaf_col('#f6f6ef', '#e6e8dc'), M=M, back='#c9cdbf')
        m.lathe([(0.035, 0.0), (0.0, 0.045)], 3, '#e8cc48', M=M, cap_bot=False)
    return m


@prop('Juniper')
def juniper():
    m = MB(104)
    col = leaf_col('#3f7058', '#5a8a66')
    for (x, y, z, sx, sz) in [(0, 0, 0.22, 0.36, 0.28), (0.24, 0.1, 0.15, 0.25, 0.2), (-0.22, -0.08, 0.14, 0.26, 0.2)]:
        m.rock(12, sx, sx * 0.85, sz, col, M=T(x, y, z), flat_bottom=False)
    for k in range(10):
        a = k * 2.4
        rr = m.r(0.2, 0.34)
        z = m.r(0.22, 0.4)
        m.octa(0.055, leaf_col('#2c3866', '#3c4a80'), M=T(math.cos(a) * rr, math.sin(a) * rr, z) @ R(0, 0, k * 20))
    m.ground()
    return m


@prop('Elderflower')
def elderflower():
    m = MB(105)
    for (a, h) in [(0, 1.0), (2.1, 0.9), (4.2, 0.95)]:
        m.tube((0, 0, 0), (math.cos(a) * 0.15, math.sin(a) * 0.15, h * 0.6), 0.04, 0.03, 4, '#7a6a52', cap=False)
    col = leaf_col('#4a7d38', '#5e9444')
    for (x, y, z, s) in [(0, 0, 0.6, 0.38), (0.25, 0.1, 0.5, 0.3), (-0.2, -0.15, 0.55, 0.32), (0.0, 0.25, 0.75, 0.26)]:
        m.rock(9, s, s, s * 0.8, col, M=T(x, y, z), flat_bottom=False)
    umb = [(0.15, -0.2, 1.0), (-0.25, 0.05, 0.95), (0.3, 0.2, 0.9), (-0.05, 0.25, 1.12), (0.0, -0.02, 1.15), (-0.2, -0.28, 0.85)]
    for k, (x, y, z) in enumerate(umb):
        M = T(x, y, z) @ R(m.r(-15, 15), m.r(-15, 15), k * 17)
        m.lathe([(0.0, -0.05), (0.16, 0.0), (0.0, 0.05)], 6, ['#cfc6a0', '#fbf6e2'], M=M)
    return m


@prop('SpruceTips')
def spruce_tips():
    m = MB(106)
    m.lathe([(0.06, -0.02), (0.04, 0.25)], 4, BARK, cap_bot=False, cap_top=False)
    for k, (z0, h, r) in enumerate([(0.12, 0.25, 0.34), (0.3, 0.24, 0.26), (0.47, 0.22, 0.18), (0.62, 0.2, 0.1)]):
        tier(m, z0, h, r, 6, '#b2ea4a', '#3a6e3c', '#22422a' if k < 2 else None, phase=k * 0.6, drop=0.4, tipcol='#c4f25a')
    return m


@prop('Chanterelle')
def chanterelle():
    m = MB(107)
    shrooms = [(0, 0, 0.3, 0.16), (0.18, 0.07, 0.21, 0.12), (-0.15, 0.12, 0.23, 0.12), (0.04, -0.18, 0.17, 0.1)]
    for k, (x, y, h, r) in enumerate(shrooms):
        M = T(x, y, 0) @ R(m.r(-12, 12), m.r(-12, 12), k * 33)
        m.lathe([(r * 0.3, 0), (r * 1.0, h), (r * 0.85, h * 1.12), (r * 0.25, h * 1.02)], 5,
                ['#f5a623', '#f2b13a', '#fbc04a'], M=M, rj=0.1, cap_bot=False, top_color='#e8901a')
    return m


@prop('Cloudberry')
def cloudberry():
    m = MB(108)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        n = 6
        V = [(0, 0, 0)] + [(0.11 + math.cos(2 * math.pi * i / n) * 0.11 * (1 if i % 2 else 0.8),
                            math.sin(2 * math.pi * i / n) * 0.11 * (1 if i % 2 else 0.8), 0.02) for i in range(n)]
        F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        m.twosided(V, F, leaf_col('#4f8a3a', '#62a046'), M=T(0, 0, 0.08) @ R(0, -12, math.degrees(a)), back='#3a6a2c')
    for k, (x, y, h) in enumerate([(0.0, 0.0, 0.25), (0.1, 0.07, 0.2), (-0.08, -0.08, 0.21)]):
        m.tube((x * 0.3, y * 0.3, 0), (x, y, h), 0.012, 0.012, 3, '#5a7a34', cap=False)
        m.ico(0, 0.055, leaf_col('#f29a2e', '#f7b443'), M=T(x, y, h + 0.04))
        m.octa(0.035, '#5a8a34', M=T(x, y, h - 0.005) @ S(1, 1, 0.3))
    return m


@prop('Moonbloom')
def moonbloom():
    m = MB(109)
    m.tube((0, 0, 0), (0.02, 0, 0.5), 0.02, 0.015, 4, '#4a7a6a', cap=False)
    for k in range(3):
        a = k * 2.1
        V = [(0, 0, 0), (0.12, -0.06, 0.06), (0.25, 0, 0.04), (0.12, 0.06, 0.06)]
        m.twosided(V, [(0, 1, 2, 3)], '#3f7a6a', M=T(0, 0, 0.1 + k * 0.08) @ R(0, -20, math.degrees(a)), back='#2e5a50')
    head = T(0.02, 0, 0.5)
    for k in range(6):
        a = k * math.pi / 3
        V = [(0, 0, 0), (0.09, -0.06, 0.06), (0.22, 0, 0.13), (0.09, 0.06, 0.06), (0.11, 0, 0.065)]
        F = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
        m.twosided(V, F, leaf_col('#a8f2f2', '#c8ffff'), M=head @ R(0, 0, math.degrees(a)), back='#7ad0d8')
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6
        V = [(0, 0, 0.02), (0.06, -0.035, 0.08), (0.13, 0, 0.17), (0.06, 0.035, 0.08)]
        m.twosided(V, [(0, 1, 2, 3)], '#e4ffff', M=head @ R(0, 0, math.degrees(a)), back='#9ae6ea')
    m.lathe([(0.035, 0.0), (0.03, 0.05), (0.0, 0.07)], 5, ['#f4ffd8', '#ffffff'], M=head, cap_bot=False)
    return m


@prop('Barley')
def barley():
    m = MB(110)
    for k in range(7):
        a = k * 2.4
        rr = 0.02 + (k % 3) * 0.03
        x, y = math.cos(a) * rr, math.sin(a) * rr
        tx, ty = x * 3.2, y * 3.2
        h = m.r(0.62, 0.75)
        m.tube((x, y, 0), (tx, ty, h), 0.012, 0.01, 3, '#c9a24e', cap=False)
        d = (tx - x, ty - y, 0)
        M = T(tx, ty, h) @ R(math.degrees(-ty * 1.2), math.degrees(tx * 1.2), k * 40)
        m.lathe([(0.0, 0.0), (0.04, 0.07), (0.0, 0.2)], 4, ['#e8c060', '#f2d784'], M=M, phase=k * 0.3)
        # awns
        V = [(-0.01, 0, 0.17), (0.01, 0, 0.17), (0, 0.0, 0.3)]
        m.twosided(V, [(0, 1, 2)], '#f0dc98', M=M)
    m.lathe([(0.085, 0.24), (0.085, 0.3)], 6, '#9a6a30', cap_bot=False, cap_top=False)
    return m


# ------------------------------------------------------------------ small items
def barrel_into(m, M=plib.I4, h=0.9, r=0.33, n=10):
    hoop = IRON
    w1, w2 = '#8a5a34', '#9c6a3e'
    prof = [(r * 0.84, 0), (r * 0.9, h * 0.1), (r * 0.93, h * 0.16), (r, h * 0.4), (r, h * 0.6),
            (r * 0.93, h * 0.84), (r * 0.9, h * 0.9), (r * 0.84, h)]
    m.lathe(prof, n, [w1, hoop, w2, w1, w2, hoop, w1], M=M, top_color='#b0844e', bot_color='#6a4428')


@prop('Barrel')
def barrel():
    m = MB(120)
    barrel_into(m)
    return m


@prop('Mug')
def mug():
    m = MB(121)
    h = 0.2
    m.lathe([(0.075, 0), (0.08, 0.01), (0.07, 0.02), (0.07, h * 0.85), (0.075, h)], 8,
            ['#6a5040', '#c9b48a', '#d8c49a', '#c9b48a'], top_color='#e2a63a')
    # foam head overflowing
    m.lathe([(0.083, h - 0.01), (0.09, h + 0.02), (0.07, h + 0.045), (0.0, h + 0.055)], 8,
            ['#fbf6e8', '#fffaf0', '#f4ecd8'], cap_bot=True, bot_color='#eadfc8', rj=0.06)
    # handle at +X
    pts = [(0.07, 0, 0.16), (0.13, 0, 0.155), (0.14, 0, 0.1), (0.125, 0, 0.05), (0.07, 0, 0.045)]
    for a, b in zip(pts, pts[1:]):
        m.tube(a, b, 0.016, 0.016, 4, '#8a7050')
    m.lathe([(0.072, 0.06), (0.072, 0.075)], 8, '#a88a5a', cap_bot=False, cap_top=False)
    m.lathe([(0.072, 0.13), (0.072, 0.145)], 8, '#a88a5a', cap_bot=False, cap_top=False)
    m.shift(dz=0)
    return m


def arrow(m, length, color, M, tip='#2a2a2a'):
    L, H, D = length, 0.2, 0.05
    V = [(0, -D, -H / 2), (L - 0.15, -D, -H / 2), (L, -D, 0), (L - 0.15, -D, H / 2), (0, -D, H / 2),
         (0, D, -H / 2), (L - 0.15, D, -H / 2), (L, D, 0), (L - 0.15, D, H / 2), (0, D, H / 2)]
    F = [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5), (0, 5, 6, 1), (1, 6, 7, 2), (2, 7, 8, 3), (3, 8, 9, 4), (4, 9, 5, 0)]
    m.add(V, F, color, M)
    # painted tip band
    m.box((0.08, D * 2 + 0.01, H + 0.01), '#e8e4da', M=M, center=(L - 0.3, 0, 0))


@prop('Signpost')
def signpost():
    m = MB(122)
    m.box((0.12, 0.12, 2.0), '#7a5a3a', center=(0, 0, 1.0))
    m.lathe([(0.1, 2.0), (0.0, 2.1)], 4, '#5a3e28', phase=math.pi / 4, cap_bot=True)
    arrow(m, 0.85, '#e8b830', T(0.04, 0, 1.72) @ R(0, 0, -15))
    arrow(m, 0.75, '#e8b830', T(-0.04, 0, 1.42) @ R(0, 0, 160))
    m.rock(8, 0.2, 0.18, 0.12, stone_col(STONE), M=T(0.12, -0.08, 0))
    m.rock(8, 0.16, 0.16, 0.1, stone_col(STONE), M=T(-0.12, 0.1, 0))
    return m


@prop('TrailMarker')
def trail_marker():
    m = MB(123)
    m.box((0.14, 0.14, 1.0), '#8a6a48', center=(0, 0, 0.5))
    m.lathe([(0.1, 1.0), (0.0, 1.06)], 4, '#6a4e34', phase=math.pi / 4)
    for side in (-1, 1):
        y = side * 0.074
        m.box((0.142, 0.006, 0.1), RED, center=(0, y, 0.86))
        m.box((0.142, 0.006, 0.1), WHITE, center=(0, y, 0.76))
        m.box((0.142, 0.006, 0.1), RED, center=(0, y, 0.66))
    return m


@prop('Bench')
def bench():
    m = MB(124)
    # seat: half log along X, flat top at z=0.45
    n = 8
    prof_v = []
    r = 0.2
    for i in range(n // 2 + 1):
        a = math.pi + math.pi * i / (n // 2)
        prof_v.append((math.cos(a) * r, math.sin(a) * r * 0.7))
    L = 1.8
    V = [(-L / 2, y, z + 0.45) for (y, z) in prof_v] + [(L / 2, y, z + 0.45) for (y, z) in prof_v]
    k = len(prof_v)
    F = [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)]
    m.add(V, F, BARK)
    m.add(V, [list(reversed(range(k)))], WOOD_END)
    m.add(V, [list(range(k, 2 * k))], WOOD_END)
    m.add(V, [(0, k, 2 * k - 1, k - 1)], WOOD_L)  # flat top
    # legs: stumps
    for x in (-0.65, 0.65):
        m.lathe([(0.16, 0), (0.14, 0.32)], 6, BARK_D, M=T(x, 0, 0), top_color=WOOD_END, cap_bot=False)
    # back rest: log on two posts at +Y
    for x in (-0.65, 0.65):
        m.tube((x, 0.2, 0.3), (x, 0.28, 0.95), 0.05, 0.045, 4, BARK_D)
    m.tube((-0.85, 0.27, 0.85), (0.85, 0.27, 0.85), 0.09, 0.09, 6, BARK, top_color=WOOD_END)
    # remove the broken first cap face (kept simple): nothing
    return m


@prop('Campfire')
def campfire():
    m = MB(125)
    for k in range(9):
        a = 2 * math.pi * k / 9
        m.rock(8, 0.16, 0.13, 0.14, stone_col(STONE_C, 0.1), M=T(math.cos(a) * 0.55, math.sin(a) * 0.55, 0) @ R(0, 0, math.degrees(a)))
    m.lathe([(0.42, 0.0), (0.4, 0.03)], 8, '#2a2622', cap_bot=False, top_color='#3a3028')
    for k in range(5):
        a = 2 * math.pi * k / 5 + 0.3
        m.tube((math.cos(a) * 0.38, math.sin(a) * 0.38, 0.04), (math.cos(a) * 0.05, math.sin(a) * 0.05, 0.42), 0.06, 0.045, 5, BARK if k % 2 else BARK_D, top_color='#2a2018')
    # embers
    for k in range(4):
        m.octa(0.05, '#e0602a', M=T(m.r(-0.12, 0.12), m.r(-0.12, 0.12), 0.04) @ S(1, 1, 0.5))
    m.ground()
    return m


@prop('Lantern')
def lantern():
    m = MB(126)
    m.box((0.1, 0.1, 1.5), '#6a4a30', center=(0, 0, 0.75))
    # arm towards front (-Y)
    m.box((0.06, 0.45, 0.06), '#6a4a30', center=(0, -0.22, 1.42))
    m.tube((0, -0.05, 1.2), (0, -0.25, 1.4), 0.02, 0.02, 4, '#6a4a30')
    lx, ly, top = 0, -0.38, 1.38
    m.tube((lx, ly, top), (lx, ly, top - 0.08), 0.008, 0.008, 3, IRON)
    hz = top - 0.08
    m.lathe([(0.0, hz), (0.11, hz - 0.07)], 4, IRON, M=T(lx, ly, 0), phase=math.pi / 4, cap_bot=True)
    m.box((0.14, 0.14, 0.2), '#ffd27a', center=(lx, ly, hz - 0.17))
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box((0.02, 0.02, 0.21), IRON, center=(lx + sx * 0.07, ly + sy * 0.07, hz - 0.17))
    m.box((0.17, 0.17, 0.03), IRON, center=(lx, ly, hz - 0.28))
    return m


# ------------------------------------------------------------------ plates
def plate_base(m, emb):
    m.lathe([(0.9, 0), (0.9, 0.07), (0.84, 0.1)], 16, [stone_col('#8a8a86', 0.0), '#9a9890'],
            top_color='#a6a39a', cap_bot=False)
    # carved rim ring
    m.lathe([(0.84, 0.1), (0.78, 0.1)], 16, '#7e7b74', cap_bot=False, cap_top=False)
    return emb


EMB = '#e2a23a'  # warm amber emblem
EMB_S = '#b97a24'


def emblem_disc(m, x, y, rx, ry, n=8, h=0.02, z=0.1, rot=0):
    m.lathe([(1.0, z), (1.0, z + h)], n, EMB_S, M=T(x, y, 0) @ R(0, 0, rot) @ S(rx, ry, 1), cap_bot=False, top_color=EMB)


@prop('PlatePaw')
def plate_paw():
    m = MB(130)
    plate_base(m, None)
    emblem_disc(m, 0, 0.12, 0.3, 0.25, 10)
    for (x, y, rx) in [(-0.33, -0.18, 0.11), (-0.12, -0.36, 0.11), (0.12, -0.36, 0.11), (0.33, -0.18, 0.11)]:
        emblem_disc(m, x, y, rx, rx * 1.25, 7)
    return m


@prop('PlateBoot')
def plate_boot():
    m = MB(131)
    plate_base(m, None)
    # forefoot + heel, toe toward -Y (front)
    emblem_disc(m, 0.02, -0.25, 0.24, 0.32, 10)
    emblem_disc(m, -0.02, 0.38, 0.17, 0.18, 8)
    m.box((0.22, 0.26, 0.02), EMB, center=(0, 0.1, 0.11))
    # tread grooves (dark bars on top)
    for y in (-0.42, -0.3, -0.18, -0.06):
        m.box((0.34, 0.035, 0.006), EMB_S, center=(0.02, y, 0.122))
    for y in (0.3, 0.42):
        m.box((0.24, 0.035, 0.006), EMB_S, center=(-0.02, y, 0.122))
    return m


@prop('PlateRock')
def plate_rock():
    m = MB(132)
    plate_base(m, None)
    # ring
    n = 14
    ro, ri, z, h = 0.5, 0.4, 0.1, 0.02
    V, F = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        V += [(c * ro, s * ro, z + h), (c * ri, s * ri, z + h), (c * ro, s * ro, z), (c * ri, s * ri, z)]
    for i in range(n):
        j = (i + 1) % n
        a, b = 4 * i, 4 * j
        F += [(a, b, b + 1, a + 1), (a + 2, b + 2, b, a), (a + 1, b + 1, b + 3, a + 3)]
    m.add(V, F, EMB)
    # boulder dot
    emblem_disc(m, 0, 0, 0.24, 0.24, 9)
    return m


# ------------------------------------------------------------------ puzzle structures
@prop('Gate')
def gate():
    m = MB(140)
    W, H = 4.0, 3.0
    n = 9
    pw = W / n
    for i in range(n):
        x = -W / 2 + pw * (i + 0.5)
        h = H - (0.12 if i % 2 else 0.0)
        col = lerpc(TIMBER_L, '#7c5638', m.rng.random())
        m.box((pw - 0.02, 0.18, h - 0.2), col, center=(x, 0.06, (h - 0.2) / 2 + 0.2))
        # pointed top
        m.lathe([(pw * 0.7, h - 0.2), (0.0, h)], 4, col, M=T(x, 0.06, 0), phase=math.pi / 4, cap_bot=False, sy=0.36)
        m.box((pw - 0.02, 0.18, 0.2), col, center=(x, 0.06, 0.1))
    # front cross beams + brace (on -Y face)
    for z in (0.55, 2.3):
        m.box((W - 0.1, 0.12, 0.32), TIMBER, center=(0, -0.09, z))
    import mathutils
    L = math.hypot(W - 0.6, 2.3 - 0.55)
    ang = math.degrees(math.atan2(2.3 - 0.55, W - 0.6))
    m.box((L, 0.1, 0.24), TIMBER, M=T(0, -0.08, 1.42) @ R(0, -ang, 0))
    # iron straps + studs on front
    for z in (0.55, 2.3):
        for x in (-1.6, -0.55, 0.55, 1.6):
            m.box((0.1, 0.02, 0.36), IRON, center=(x, -0.15, z))
    _ = mathutils
    return m


@prop('GatePost')
def gate_post():
    m = MB(141)
    z = 0
    rows = [0.55, 0.5, 0.6, 0.5, 0.55, 0.5]
    for k, h in enumerate(rows):
        inset = 0.0 if k == 0 else m.r(0.01, 0.03)
        s = 0.8 - inset * 2
        m.box((s, s, h - 0.02), stone_col(lerpc(STONE, STONE_W, k / 5), 0.0), center=(m.r(-0.01, 0.01), m.r(-0.01, 0.01), z + h / 2))
        z += h
    # cap stone (fits in 0.8 footprint: slightly tapered pyramid)
    m.lathe([(0.56, z), (0.56, z + 0.12), (0.18, z + 0.3)], 4, ['#9a968e', stone_col('#8e8c86', 0.6)], phase=math.pi / 4, cap_bot=True, sx=1, sy=1)
    return m


@prop('FencePiece')
def fence():
    m = MB(142)
    for x in (-0.95, 0.95):
        m.lathe([(0.07, -0.05), (0.065, 1.05), (0.0, 1.1)], 5, [BARK, BARK_D], M=T(x, 0, 0), cap_bot=False)
    m.tube((-1.0, 0.0, 0.85), (1.0, 0.0, 0.9), 0.055, 0.05, 5, '#8a6440', top_color=WOOD_END)
    m.tube((-1.0, 0.0, 0.45), (1.0, 0.0, 0.42), 0.05, 0.055, 5, '#7e5a3a', top_color=WOOD_END)
    return m


@prop('LogBridge')
def log_bridge():
    m = MB(143)
    L, W = 8.0, 1.6
    n = 20
    pl = L / n
    for i in range(n):
        y = -L / 2 + pl * (i + 0.5)
        col = lerpc('#8a6240', '#a8784a', m.rng.random())
        dz = m.r(-0.01, 0.0)
        m.box((W, pl - 0.03, 0.12), col, center=(m.r(-0.04, 0.04), y, -0.06 + dz))
    for x in (-0.55, 0.55):
        m.tube((x, -L / 2 - 0.1, -0.35), (x, L / 2 + 0.1, -0.35), 0.22, 0.22, 7, BARK, top_color=WOOD_END)
    # low edge logs (rails), kept below deck height so walking is unaffected
    for x in (-0.82, 0.82):
        m.tube((x, -L / 2, -0.09), (x, L / 2, -0.09), 0.08, 0.08, 5, BARK_D, top_color=WOOD_END)
    # rope posts at the ends
    for x in (-0.82, 0.82):
        for y in (-L / 2 + 0.1, L / 2 - 0.1):
            m.lathe([(0.07, -0.4), (0.07, 0.5), (0.0, 0.56)], 5, BARK_D, M=T(x, y, 0), cap_bot=False)
    return m


@prop('Log')
def log():
    m = MB(144)
    m.tube((-1.5, 0, 0.3), (1.5, 0, 0.3), 0.3, 0.28, 8, [BARK, ], top_color=WOOD_END)
    m.tube((0.4, 0.1, 0.5), (0.6, 0.45, 0.85), 0.07, 0.04, 4, BARK_D)
    m.rock(8, 0.25, 0.2, 0.06, leaf_col(MOSS, '#88a24a'), M=T(-0.5, 0.05, 0.56))
    m.ground()
    return m


@prop('Crate')
def crate():
    m = MB(145)
    m.box((0.92, 0.92, 0.92), '#b0804e')
    fr = '#7a5232'
    e = 0.08
    for a in (-1, 1):
        for b in (-1, 1):
            o = 0.5 - e / 2
            m.box((1.0, e, e), fr, center=(0, a * o, b * o))
            m.box((e, 1.0 - 2 * e, e), fr, center=(a * o, 0, b * o))
            m.box((e, e, 1.0 - 2 * e), fr, center=(a * o, b * o, 0))
    d = math.degrees(math.atan2(1, 1))
    for s in (-1, 1):
        m.box((1.1, 0.06, 0.1), fr, M=T(0, s * 0.475, 0) @ R(0, d, 0))
        m.box((0.06, 1.1, 0.1), fr, M=T(s * 0.475, 0, 0) @ R(d, 0, 0))
        m.box((1.1, 0.1, 0.06), fr, M=T(0, 0, s * 0.475) @ R(0, 0, d))
    return m


@prop('Bell')
def bell():
    m = MB(146)
    for x in (-0.6, 0.6):
        m.box((0.14, 0.14, 1.95), TIMBER_L, center=(x, 0, 0.975))
        m.box((0.4, 0.4, 0.1), TIMBER, center=(x, 0, 0.05))
    m.box((1.5, 0.16, 0.16), TIMBER_L, center=(0, 0, 1.88))
    m.lathe([(0.0, 1.96), (0.85, 2.0), (0.0, 2.0)], 4, '#4a2e20', phase=math.pi / 4, cap_bot=False, sy=0.2)
    m.tube((0, 0, 1.8), (0, 0, 1.68), 0.03, 0.03, 4, IRON)
    m.lathe([(0.3, 1.0), (0.27, 1.05), (0.2, 1.25), (0.17, 1.5), (0.13, 1.62), (0.0, 1.68)], 10,
            ['#a87a2a', '#c8963a', '#b88a34', '#c8963a', '#d4a648'], bot_color='#5a3e18', cap_bot=True)
    m.lathe([(0.04, 0.92), (0.0, 1.0)], 5, '#6a4e22', cap_bot=True)
    m.tube((0, 0, 1.0), (0, 0, 1.2), 0.012, 0.012, 3, IRON, cap=False)
    # rope pull
    m.tube((0.15, 0, 1.1), (0.25, -0.05, 0.4), 0.015, 0.015, 3, '#c8b088', cap=False)
    return m


@prop('Page')
def page():
    m = MB(147)
    W, Hh = 0.22, 0.3
    nx, ny = 4, 5
    V = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x = -W / 2 + W * i / nx
            y = -Hh / 2 + Hh * j / ny
            z = 0.02 * (2 * i / nx - 1) ** 2 + 0.03 * (j / ny) ** 2
            V.append((x, y, z))
    F = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i)
         for j in range(ny) for i in range(nx)]
    m.twosided(V, F, leaf_col('#f3e6c4', '#eadab0'), back='#dccca0')
    # ink lines: thin strips just above the surface
    for j in range(1, ny):
        y = -Hh / 2 + Hh * j / ny
        z = 0.03 * (j / ny) ** 2 + 0.004
        L = W * (0.8 if j != 1 else 0.55)
        x0 = -W / 2 + 0.02
        segs = 4
        for s in range(segs):
            xa = x0 + L * s / segs
            xb = x0 + L * (s + 1) / segs - 0.004
            za = z + 0.02 * (2 * (xa + W / 2) / W - 1) ** 2
            zb = z + 0.02 * (2 * (xb + W / 2) / W - 1) ** 2
            m.add([(xa, y - 0.006, za), (xb, y - 0.006, zb), (xb, y + 0.006, zb), (xa, y + 0.006, za)], [(0, 1, 2, 3)], '#3a2a20')
    m.ground()
    return m


@prop('Bone')
def bone():
    m = MB(148)
    m.tube((-0.11, 0, 0.035), (0.11, 0, 0.035), 0.025, 0.025, 6, '#efe6d2', cap=False)
    for x in (-0.12, 0.12):
        for y in (-0.03, 0.03):
            m.ico(1, 0.04, leaf_col('#f4ecda', '#e6dcc4'), M=T(x, y, 0.04))
    m.ground()
    return m


@prop('Stick')
def stick():
    m = MB(149)
    pts = [(-0.3, 0, 0.025), (-0.05, 0.02, 0.03), (0.3, -0.01, 0.022)]
    m.tube(pts[0], pts[1], 0.025, 0.022, 5, BARK, top_color=WOOD_END)
    m.tube(pts[1], pts[2], 0.022, 0.016, 5, '#7a5638', top_color=WOOD_END)
    m.tube((0.05, 0.0, 0.03), (0.15, 0.09, 0.03), 0.01, 0.005, 3, BARK)
    m.ground()
    return m


@prop('Flag')
def flag():
    m = MB(150)
    m.lathe([(0.03, 0), (0.025, 2.5), (0.04, 2.52), (0.0, 2.58)], 5, ['#9a8a74', '#d4b040', '#d4b040'], cap_bot=False)
    # pennant along +X, slight wave
    V, F = [], []
    nx = 4
    for i in range(nx + 1):
        t = i / nx
        x = 0.03 + 0.9 * t
        hh = 0.25 * (1 - t) + 0.02
        y = 0.04 * math.sin(t * math.pi * 1.5)
        V += [(x, y, 2.45 - 0.25 + 0.25 - hh), (x, y, 2.45 - 0.25 + 0.25 + hh * 0 + 0.0)]
    # build as strips: stripe colours red / white / red top-to-bottom
    m2 = []
    for i in range(nx):
        t0, t1 = i / nx, (i + 1) / nx
        for b, col in enumerate([RED, WHITE, RED]):
            def pt(t, f):
                x = 0.03 + 0.9 * t
                hh = 0.26 * (1 - t) + 0.015
                y = 0.05 * math.sin(t * math.pi * 1.5)
                return (x, y, 2.45 - hh + 2 * hh * f)
            f0, f1 = b / 3, (b + 1) / 3
            m2.append(([pt(t0, f0), pt(t1, f0), pt(t1, f1), pt(t0, f1)], col))
    for quad, col in m2:
        m.twosided(quad, [(0, 1, 2, 3)], col)
    m.rock(8, 0.25, 0.22, 0.15, stone_col(STONE), M=T(0, 0, 0))
    _ = (V, F)
    return m


@prop('Cross')
def cross():
    m = MB(151)
    m.box((0.18, 0.14, 3.0), '#7a5634', center=(0, 0, 1.5))
    m.box((1.3, 0.14, 0.16), '#7a5634', center=(0, 0, 2.2))
    # small peaked roof cap
    m.lathe([(0.0, 3.0), (0.16, 2.92)], 4, '#4a3020', phase=math.pi / 4, cap_bot=True, sy=0.8)
    # metal sunburst disk at crossing (front)
    m.lathe([(0.0, 0.0), (0.14, 0.0)], 8, '#c8a040', M=T(0, -0.075, 2.2) @ R(90, 0, 0), cap_bot=False)
    for k in range(4):
        a = k * 90 + 45
        m.rock(8, 0.3, 0.25, 0.18, stone_col(STONE, 0.3), M=T(math.cos(math.radians(a)) * 0.3, math.sin(math.radians(a)) * 0.3, 0))
    m.rock(10, 0.4, 0.4, 0.25, stone_col(STONE, 0.3))
    return m


# ------------------------------------------------------------------ brewery
@prop('Brewery')
def brewery():
    m = MB(200)
    W, D = 4.8, 4.0       # hut body footprint (x, y)
    base_h = 0.8
    wall_h = 2.2
    x0, y0 = -0.45, 0.2   # body offset: leaves room for lean-to at +X, barrels at front-left
    fy = y0 - D / 2       # front wall plane (-Y)
    # stone plinth from individual chunky blocks
    def stone_strip(xa, xb, ya, yb, horizontal_x):
        L = (xb - xa) if horizontal_x else (yb - ya)
        x = 0
        while x < L - 0.01:
            w = min(m.r(0.45, 0.8), L - x)
            for row in (0, 1):
                off = 0.0 if row == 0 else 0.22
                pass
            h = base_h
            col = stone_col(lerpc(STONE, STONE_W, m.rng.random()), 0.0)
            if horizontal_x:
                m.box((w - 0.03, (yb - ya), h), col, center=(xa + x + w / 2, (ya + yb) / 2, h / 2))
            else:
                m.box(((xb - xa), w - 0.03, h), col, center=((xa + xb) / 2, ya + x + w / 2, h / 2))
            x += w
    t = 0.3
    stone_strip(x0 - W / 2 - 0.1, x0 + W / 2 + 0.1, fy - 0.1, fy - 0.1 + t, True)
    stone_strip(x0 - W / 2 - 0.1, x0 + W / 2 + 0.1, y0 + D / 2 + 0.1 - t, y0 + D / 2 + 0.1, True)
    stone_strip(x0 - W / 2 - 0.1, x0 - W / 2 - 0.1 + t, fy - 0.1 + t, y0 + D / 2 + 0.1 - t, False)
    stone_strip(x0 + W / 2 + 0.1 - t, x0 + W / 2 + 0.1, fy - 0.1 + t, y0 + D / 2 + 0.1 - t, False)
    m.box((W, D, 0.1), '#6a6560', center=(x0, y0, base_h - 0.05))  # floor (closes the top)
    # timber log walls (horizontal logs, corners crossing)
    nlogs = 6
    lh = wall_h / nlogs
    for k in range(nlogs):
        z = base_h + lh * (k + 0.5)
        ext = 0.18 if k % 2 == 0 else 0.0
        ext2 = 0.0 if k % 2 == 0 else 0.18
        c = lambda: lerpc(TIMBER, TIMBER_L, m.rng.random())  # noqa: E731
        m.box((W + 2 * ext, 0.22, lh - 0.02), c(), center=(x0, fy + 0.11, z))
        m.box((W + 2 * ext, 0.22, lh - 0.02), c(), center=(x0, y0 + D / 2 - 0.11, z))
        m.box((0.22, D + 2 * ext2, lh - 0.02), c(), center=(x0 - W / 2 + 0.11, y0, z))
        m.box((0.22, D + 2 * ext2, lh - 0.02), c(), center=(x0 + W / 2 - 0.11, y0, z))
    top = base_h + wall_h
    # gable ends (front and back), ridge along Y
    ridge = top + 1.9
    for (yy, sgn) in ((fy + 0.11, -1), (y0 + D / 2 - 0.11, 1)):
        V = [(x0 - W / 2, yy - 0.1, top), (x0 + W / 2, yy - 0.1, top), (x0, yy - 0.1, ridge),
             (x0 - W / 2, yy + 0.1, top), (x0 + W / 2, yy + 0.1, top), (x0, yy + 0.1, ridge)]
        F = [(0, 1, 2), (4, 3, 5), (0, 3, 4, 1)]
        m.add(V, F, '#6e4a30')
        # vertical boards on gable face
        for i in (-2, 2):
            if i == 0:
                continue
            bx = x0 + i * 0.75
            hgt = (ridge - top) * (1 - abs(i * 0.75) / (W / 2)) - 0.1
            if hgt > 0.1:
                m.box((0.08, 0.04, hgt), TIMBER, center=(bx, yy + sgn * 0.12, top + hgt / 2))
    # roof: two thick slabs with wide eaves
    span = W / 2 + 0.8
    slope = math.atan2(ridge - top, W / 2)
    rl = span / math.cos(slope)
    RD = D + 1.4
    for s in (-1, 1):
        cx = x0 + s * (rl / 2) * math.cos(slope)
        cz = ridge - (rl / 2) * math.sin(slope) + 0.12
        M = T(cx, y0, cz) @ R(0, s * math.degrees(slope), 0)
        m.box((rl, RD, 0.18), '#5a3a2e', M=M)
        # shingle rows
        for r_ in range(5):
            u = -rl / 2 + rl * (r_ + 0.5) / 5
            m.box((0.12, RD + 0.02, 0.06), lerpc('#6e4434', '#7e4e38', m.rng.random()), M=M @ T(u, 0, 0.11))
    m.box((0.22, RD + 0.1, 0.22), '#3e2a20', center=(x0, y0, ridge + 0.17))  # ridge beam
    # chimney (stone) through back-left roof
    cxh, cyh = x0 - 1.2, y0 + 0.9
    m.box((0.6, 0.6, 2.6), stone_col(STONE_C, 0.0), center=(cxh, cyh, top + 1.3 + 0.4))
    m.box((0.72, 0.72, 0.15), '#6e6a66', center=(cxh, cyh, top + 2.75))
    m.box((0.4, 0.4, 0.06), '#2a2522', center=(cxh, cyh, top + 2.84))
    # door (front, -Y): frame + planks + handle
    dw, dh = 1.1, 1.85
    m.box((dw + 0.24, 0.1, dh + 0.14), TIMBER, center=(x0, fy - 0.03, base_h + (dh + 0.14) / 2))
    for i in range(4):
        m.box((dw / 4 - 0.02, 0.06, dh), lerpc('#8a5a34', '#9c6a3e', m.rng.random()), center=(x0 - dw / 2 + dw / 8 + i * dw / 4, fy - 0.1, base_h + dh / 2))
    m.box((dw, 0.04, 0.1), IRON, center=(x0, fy - 0.14, base_h + 0.4))
    m.box((dw, 0.04, 0.1), IRON, center=(x0, fy - 0.14, base_h + 1.45))
    m.box((0.06, 0.06, 0.16), '#c8963a', center=(x0 + 0.38, fy - 0.17, base_h + 0.95))
    # doorstep
    m.box((dw + 0.5, 0.5, 0.2), stone_col(STONE, 0.0), center=(x0, fy - 0.35, 0.1))
    m.box((dw + 0.3, 0.4, 0.2), stone_col(STONE_W, 0.0), center=(x0, fy - 0.3, 0.3))
    m.box((dw + 0.1, 0.3, 0.2), stone_col(STONE_W, 0.0), center=(x0, fy - 0.2, 0.5))
    # windows: glowing panes w/ shutters
    def window(cx, cy, cz, axis):
        GL = '#ffcf6a'
        if axis == 'y':
            m.box((0.7, 0.06, 0.6), '#3a2418', center=(cx, cy, cz))
            m.box((0.56, 0.08, 0.46), GL, center=(cx, cy, cz))
            m.box((0.04, 0.1, 0.46), '#3a2418', center=(cx, cy, cz))
            for s in (-1, 1):
                m.box((0.3, 0.05, 0.62), '#7a3a2a', center=(cx + s * 0.52, cy - 0.01, cz))
            m.box((0.8, 0.22, 0.14), '#7a5032', center=(cx, cy - 0.08, cz - 0.38))  # flower box
            for i in range(4):
                m.octa(0.07, ['#d84a3a', '#f0c040', '#d84a3a', '#e070a0'][i], M=T(cx - 0.27 + i * 0.18, cy - 0.1, cz - 0.27))
        else:
            m.box((0.06, 0.7, 0.6), '#3a2418', center=(cx, cy, cz))
            m.box((0.08, 0.56, 0.46), GL, center=(cx, cy, cz))
            m.box((0.1, 0.04, 0.46), '#3a2418', center=(cx, cy, cz))
    window(x0 - 1.45, fy - 0.02, base_h + 1.2, 'y')
    window(x0 + 1.45, fy - 0.02, base_h + 1.2, 'y')
    window(x0 + W / 2 + 0.02, y0 - 0.6, base_h + 1.2, 'x')
    window(x0 - W / 2 - 0.02, y0 + 0.3, base_h + 1.2, 'x')
    # gable window (round-ish)
    m.lathe([(0.0, 0), (0.3, 0)], 8, '#3a2418', M=T(x0, fy - 0.24, top + 0.8) @ R(90, 0, 0), cap_bot=False)
    m.lathe([(0.0, 0), (0.22, 0)], 8, '#ffcf6a', M=T(x0, fy - 0.26, top + 0.8) @ R(90, 0, 0), cap_bot=False)
    # hanging sign bracket (front-right of door)
    sx = x0 + 0.95
    m.box((0.08, 0.9, 0.08), IRON, center=(sx, fy - 0.45, top - 0.25))
    m.tube((sx, fy - 0.05, top - 0.75), (sx, fy - 0.6, top - 0.28), 0.025, 0.025, 4, IRON)
    for dy in (-0.25, -0.75):
        m.tube((sx, fy + dy, top - 0.28), (sx, fy + dy, top - 0.5), 0.012, 0.012, 3, IRON, cap=False)
    m.box((0.06, 0.75, 0.48), '#c89048', center=(sx, fy - 0.5, top - 0.74))
    m.box((0.08, 0.6, 0.34), '#4a2c1a', center=(sx, fy - 0.5, top - 0.74))
    # mug icon on sign (both faces)
    for s in (-1, 1):
        m.box((0.02, 0.16, 0.2), '#e8b23a', center=(sx + s * 0.045, fy - 0.5, top - 0.76))
        m.box((0.02, 0.18, 0.06), '#fbf4e0', center=(sx + s * 0.045, fy - 0.5, top - 0.63))
        m.box((0.02, 0.05, 0.12), '#e8b23a', center=(sx + s * 0.045, fy - 0.62, top - 0.76))
    # lean-to at +X with copper kettle
    lx0 = x0 + W / 2 + 0.1
    lw = 1.35
    for py in (fy - 0.05, y0 + D / 2 - 0.4):
        m.box((0.16, 0.16, 2.3), TIMBER_L, center=(lx0 + lw - 0.08, py, 1.15))
    m.box((0.2, D - 0.5, 0.18), TIMBER, center=(lx0 + lw - 0.08, y0 - 0.05, 2.35))
    lslope = math.atan2(2.75 - 2.35, lw)
    llen = (lw + 0.4) / math.cos(lslope)
    m.box((llen, D - 0.1, 0.12), '#5a3a2e', M=T(lx0 + lw / 2 + 0.15, y0 - 0.05, 2.6) @ R(0, math.degrees(lslope), 0))
    kx, ky = lx0 + 0.62, fy + 0.75
    m.lathe([(0.5, 0.0), (0.5, 0.25)], 8, stone_col(STONE_C, 0.0), M=T(kx, ky, 0), top_color='#4a4440')  # firebox
    m.box((0.3, 0.08, 0.18), '#e0602a', center=(kx, ky - 0.47, 0.12))
    m.lathe([(0.42, 0.25), (0.5, 0.5), (0.52, 0.85), (0.48, 1.1), (0.3, 1.3), (0.12, 1.42), (0.12, 1.62)], 10,
            ['#b86a34', '#d4844a', '#c8743c', '#e0955a', '#c8743c', '#b86a34'], M=T(kx, ky, 0), top_color='#8a4a22')
    m.lathe([(0.535, 0.62), (0.535, 0.7)], 10, '#8a4a22', M=T(kx, ky, 0), cap_bot=False, cap_top=False)
    # swan-neck pipe into the hut wall
    m.tube((kx, ky, 1.6), (kx - 0.3, ky + 0.3, 1.9), 0.06, 0.06, 5, '#c8743c')
    m.tube((kx - 0.3, ky + 0.3, 1.9), (lx0 - 0.12, ky + 0.6, 1.9), 0.06, 0.06, 5, '#d4844a')
    # small mash tun barrel under lean-to
    barrel_into(m, T(lx0 + 0.55, y0 + 0.75, 0), h=0.9, r=0.35, n=8)
    # stacked barrels at front-left
    bx, by = x0 - W / 2 + 0.2, fy - 0.85
    Mb = lambda x, y, z: T(x, y, z) @ R(90, 0, 0) @ T(0, 0, -0.45)  # noqa: E731  lying along Y
    barrel_into(m, T(bx - 0.4, by, 0.34) @ R(90, 0, 0) @ T(0, 0, -0.45), r=0.33, n=8)
    barrel_into(m, T(bx + 0.3, by, 0.34) @ R(90, 0, 0) @ T(0, 0, -0.45), r=0.33, n=8)
    barrel_into(m, T(bx - 0.05, by, 0.94) @ R(90, 0, 0) @ T(0, 0, -0.45), r=0.33, n=8)
    _ = Mb
    # wedge blocks
    for x in (bx - 0.75, bx + 0.65):
        m.box((0.12, 0.6, 0.12), TIMBER, center=(x, by, 0.06))
    # firewood pile at back-left
    for i in range(3):
        for j in range(3 - i):
            m.tube((x0 - W / 2 - 0.55, y0 + 0.4 + j * 0.25 + i * 0.12, 0.11 + i * 0.2), (x0 - W / 2 - 0.05, y0 + 0.4 + j * 0.25 + i * 0.12, 0.11 + i * 0.2), 0.1, 0.1, 5, BARK, top_color=WOOD_END)
    # hop bine climbing the front corner
    for k in range(6):
        z = 0.3 + k * 0.45
        m.octa(0.12, leaf_col('#5aa040', '#7ab850'), M=T(x0 - W / 2 - 0.05, fy - 0.12, z) @ R(0, 0, k * 30))
        if k % 2:
            m.lathe([(0.0, 0), (0.07, 0.06), (0.0, 0.16)], 5, '#c4e88a', M=T(x0 - W / 2 - 0.12, fy - 0.2, z - 0.15))
    # centre the whole thing in x (footprint ~6m) and keep ground at z=0
    (mnx, mny, _), (mxx, mxy, _) = m.bounds()
    m.shift(dx=-(mnx + mxx) / 2, dy=-(mny + mxy) / 2)
    return m


# ------------------------------------------------------------------ round 2
import round2  # noqa: E402
importlib.reload(round2)
round2.register(prop, stone_col, BARK, BARK_D, WOOD_END, IRON)


# ------------------------------------------------------------------ main
def main(only=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mat = make_material()
    for name, fn in BUILDERS.items():
        if only and name not in only:
            continue
        mb = fn()
        mb.to_object(name, mat)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format='GLB', export_yup=True, export_apply=False,
        export_normals=True, export_vertex_color='MATERIAL', export_all_vertex_colors=False,
        export_lights=False, export_cameras=False, export_materials='EXPORT',
        export_texcoords=False, export_tangents=False, export_extras=False,
    )
    print('WROTE', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    main(argv or None)
