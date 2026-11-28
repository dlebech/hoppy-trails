"""Round-2 props (imported by build_props.py; registers into BUILDERS)."""
import math

from mathutils import Vector

import plib
from plib import MB, R, S, T, lerpc


def lathe_dir(m, p0, p1, prof, n, colors, **kw):
    """Lathe along the segment p0->p1; prof z values are fractions of the length."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    m.lathe([(r, z * d.length) for r, z in prof], n, colors, M=plib.Matrix.Translation(p0) @ rot, **kw)


def stem(m, x, y, h, col='#4f8a34', w=0.012):
    m.twosided([(x - w, y, 0), (x + w, y, 0), (x, y, h)], [(0, 1, 2)], col)


def register(prop, stone_col, BARK, BARK_D, WOOD_END, IRON):

    @prop('FlowerA')
    def flower_a():
        """Yellow arnica/buttercup cups: 3 blooms (8 tris) + 3 stems (2 tris) = 30."""
        m = MB(301)
        for k, (x, y, h) in enumerate([(0, 0, 0.3), (0.08, 0.05, 0.22), (-0.07, 0.06, 0.25)]):
            stem(m, x * 0.3, y * 0.3, h + 0.01)
            m.lathe([(0.0, 0.0), (0.055, 0.03)], 5, '#e8b818', M=T(x, y, h) @ R(m.r(-15, 15), m.r(-15, 15), k * 25),
                    top_color='#ffd630', cap_bot=False)
        return m

    @prop('FlowerB')
    def flower_b():
        """Purple/pink alpine clover heads: 3 x (octa 8 + stem 2) = 30."""
        m = MB(302)
        cols = ['#a04ab8', '#c45aa8', '#8a44c0']
        for k, (x, y, h) in enumerate([(0, 0, 0.28), (0.08, -0.05, 0.2), (-0.07, 0.05, 0.23)]):
            stem(m, x * 0.3, y * 0.3, h)
            m.octa(0.045, cols[k], M=T(x, y, h + 0.02) @ R(0, 0, k * 30), h=0.05)
        return m

    @prop('FlowerC')
    def flower_c():
        """White daisies: 4 heads (hex top 4 + yellow eye 1 + underside 1) + 3 stems = 30."""
        m = MB(303)
        heads = [(0, 0, 0.27), (0.09, 0.04, 0.2), (-0.08, 0.05, 0.22), (0.02, -0.09, 0.16)]
        for k, (x, y, h) in enumerate(heads):
            if k < 3:
                stem(m, x * 0.3, y * 0.3, h)
            M = T(x, y, h) @ R(m.r(-15, 15), m.r(-15, 15), k * 20)
            r = 0.05
            hexv = [(math.cos(i * math.pi / 3) * r, math.sin(i * math.pi / 3) * r, 0) for i in range(6)]
            m.add(hexv, [list(range(6))], '#f6f6f0', M)
            m.add(hexv, [(4, 2, 0)], '#c8d0b8', M)
            e = 0.02
            m.add([(e, 0, 0.006), (-e * 0.5, e * 0.87, 0.006), (-e * 0.5, -e * 0.87, 0.006)], [(0, 1, 2)], '#f0c020', M)
        return m

    @prop('Reeds')
    def reeds():
        """Reed blades (5 x 2) + 3 cattails (stem 2 + 3-sided bipyramid 6) = 34."""
        m = MB(304)
        for k in range(5):
            a = k * 2 * math.pi / 5 + m.r(-0.3, 0.3)
            ca, sa = math.cos(a), math.sin(a)
            w = 0.04
            lean = m.r(0.1, 0.25)
            h = m.r(0.8, 1.15)
            m.twosided([(-sa * w, ca * w, 0), (sa * w, -ca * w, 0), (ca * lean, sa * lean, h)], [(0, 1, 2)],
                       lerpc('#5a8a3a', '#7aa048', m.rng.random()))
        for k, (x, y, h) in enumerate([(0.02, 0.0, 1.2), (0.08, 0.06, 1.0), (-0.07, 0.04, 1.08)]):
            stem(m, x * 0.5, y * 0.5, h, col='#6a8a40', w=0.01)
            hz = h - 0.12
            V = [(x + math.cos(i * 2.094) * 0.035, y + math.sin(i * 2.094) * 0.035, hz) for i in range(3)]
            V += [(x, y, hz + 0.11), (x, y, hz - 0.11)]
            m.add(V, [(0, 1, 3), (1, 2, 3), (2, 0, 3), (1, 0, 4), (2, 1, 4), (0, 2, 4)], '#6a4228')
        return m

    @prop('LilyPad')
    def lily_pad():
        """Notched pad (top + bottom) with a pink-white water lily. Origin = water surface."""
        m = MB(305)
        n = 9
        r = 0.25
        V = [(0, 0, 0.01)]
        for i in range(n + 1):
            a = 0.35 + (2 * math.pi - 0.7) * i / n
            V.append((math.cos(a) * r * m.r(0.95, 1.03), math.sin(a) * r * m.r(0.95, 1.03), 0.01))
        F = [(0, 1 + i, 2 + i) for i in range(n)]
        m.twosided(V, F, lerpc('#4a8a3a', '#5ea046', 0.5), back='#3a6a30')
        M = T(-0.05, 0.03, 0.01)
        for k in range(6):
            a = k * 60
            m.twosided([(0, 0, 0), (0.05, -0.025, 0.04), (0.09, 0, 0.07), (0.05, 0.025, 0.04)], [(0, 1, 2, 3)],
                       '#fbeef2' if k % 2 else '#f2b8cc', M=M @ R(0, 0, a))
        m.lathe([(0.02, 0.0), (0.0, 0.04)], 4, '#f0c830', M=M, cap_bot=False)
        return m

    @prop('Jetty')
    def jetty():
        """1.6 m wide, 6 m long along +Z (glTF). Deck top y=+0.35, posts to y=-2. Origin: centre of the
        footprint at water/ground level (y=0)."""
        m = MB(306)
        L, W, top = 6.0, 1.6, 0.35
        n = 10
        pl = L / n
        for i in range(n):
            y = -L / 2 + pl * (i + 0.5)
            m.box((W + m.r(-0.04, 0.04), pl - 0.04, 0.08), lerpc('#8a6240', '#a8784a', m.rng.random()),
                  center=(m.r(-0.03, 0.03), y, top - 0.04))
        for x in (-0.6, 0.6):
            m.box((0.14, L, 0.16), '#5a3e28', center=(x, 0, top - 0.16))
        for x in (-0.72, 0.72):
            for y in (-2.8, -0.9, 0.95, 2.8):
                tall = y < -2 and True  # far end (-Y Blender = +Z glTF) has taller mooring posts
                ztop = 0.9 if tall else top + 0.02
                m.lathe([(0.09, -2.0), (0.08, ztop)], 4, BARK_D, M=T(x, y, 0), cap_bot=False,
                        top_color=WOOD_END, phase=0.3)
        # rope coil on the end post
        m.lathe([(0.12, 0.7), (0.12, 0.76)], 6, '#c8b088', M=T(0.72, -2.8, 0), cap_bot=False, cap_top=False)
        return m

    @prop('Cow')
    def cow():
        """Brown-and-cream alpine cow grazing, brass bell on collar. Faces -Y (= +Z glTF)."""
        m = MB(307)
        BROWN, BROWN_D, CREAM = '#8a5a38', '#6e4630', '#efe2c4'

        def hide(c, n, rng):
            if n.z < -0.55:
                return CREAM
            if rng.random() < 0.07:
                return lerpc(CREAM, '#e2d2ae', rng.random())
            return lerpc(BROWN, '#9a6a44', rng.random())
        # body barrel, rear (+y) -> front (-y)
        m.lathe([(0.3, 0.0), (0.42, 0.2), (0.45, 0.8), (0.43, 1.2), (0.32, 1.5)], 8, hide,
                M=T(0, 0.75, 0.95) @ R(90, 0, 0), phase=math.pi / 8, sx=0.95, sy=0.95, bot_color=BROWN_D,
                top_color=BROWN)
        # legs: hoof + leg
        for x in (-0.22, 0.22):
            for y in (-0.48, 0.5):
                m.lathe([(0.09, 0.0), (0.09, 0.1), (0.1, 0.38), (0.13, 0.72)], 4,
                        ['#2e2622', CREAM, BROWN], M=T(x, y, 0), phase=math.pi / 4, cap_top=False)
        # neck down to grazing head
        neck0, neck1 = (0, -0.62, 1.05), (0, -0.95, 0.6)
        lathe_dir(m, neck0, neck1, [(0.3, 0), (0.2, 1.0)], 6, BROWN, cap_bot=False, cap_top=False)
        # collar + bell
        lathe_dir(m, (0, -0.8, 0.86), (0, -0.86, 0.78), [(0.265, 0), (0.255, 1.0)], 6, '#3a2418', cap_bot=False,
                  cap_top=False)
        bx, by, bz = 0, -0.86, 0.66
        m.lathe([(0.14, 0.0), (0.12, 0.05), (0.08, 0.2), (0.0, 0.24)], 6,
                ['#c8962e', '#e0b040', '#d4a238'], M=T(bx, by, bz - 0.2), bot_color='#5a3e18')
        # head (lowered, pointing down-forward)
        h0, h1 = (0, -0.98, 0.68), (0, -1.22, 0.24)
        lathe_dir(m, h0, h1, [(0.2, 0.0), (0.18, 0.5), (0.15, 0.75), (0.15, 1.0)], 4,
                  [BROWN, CREAM, CREAM], phase=math.pi / 4, sx=1.15, top_color='#4a3a36', bot_color=BROWN_D)
        # ears + horns + eyes
        for s in (-1, 1):
            m.box((0.2, 0.06, 0.12), BROWN_D, M=T(s * 0.27, -0.98, 0.64) @ R(0, s * -20, s * 15))
            lathe_dir(m, (s * 0.12, -0.98, 0.72), (s * 0.28, -0.92, 0.86), [(0.035, 0), (0.0, 1.0)], 3,
                      '#e8dcc0', cap_bot=False)
            m.octa(0.035, '#1e1a18', M=T(s * 0.17, -1.12, 0.52))
        # tail with tuft
        lathe_dir(m, (0, 0.78, 1.15), (0, 0.88, 0.5), [(0.03, 0), (0.025, 1.0)], 3, BROWN, cap_bot=False,
                  cap_top=False)
        m.octa(0.06, '#3a2a20', M=T(0, 0.88, 0.45), h=0.1)
        m.octa(0.1, '#f0b8a8', M=T(0, 0.42, 0.55), h=0.07)  # udder
        return m

    @prop('Marmot')
    def marmot():
        """Alpine marmot sitting upright, ~0.45 m, faces -Y (= +Z glTF)."""
        m = MB(308)
        FUR, BELLY = '#9a6a3e', '#d8b88a'

        def fur(c, n, rng):
            if n.y < -0.45 and c.z < 0.3:
                return BELLY
            return lerpc(FUR, '#86592f', rng.random())
        m.lathe([(0.1, 0.0), (0.135, 0.07), (0.12, 0.2), (0.075, 0.3)], 6, fur, M=S(1, 0.9, 1),
                cap_top=False, bot_color='#7a5230')
        # head
        H = T(0, -0.02, 0.29)
        m.lathe([(0.06, 0.0), (0.08, 0.05), (0.06, 0.11), (0.0, 0.135)], 5, fur, M=H, cap_bot=False, phase=math.pi / 2)
        # muzzle + nose
        m.octa(0.045, BELLY, M=H @ T(0, -0.075, 0.045) @ S(1, 0.9, 0.8))
        m.add([(-0.018, -0.118, 0.06), (0.018, -0.118, 0.06), (0, -0.124, 0.035)], [(0, 1, 2)], '#2a1e18', H)
        # ears + eyes
        for s in (-1, 1):
            m.twosided([(s * 0.035, 0, 0.1), (s * 0.075, 0, 0.1), (s * 0.06, 0.005, 0.14)], [(0, 1, 2)], '#6e4626', H)
            m.add([(s * 0.03, -0.068, 0.085), (s * 0.05, -0.058, 0.085), (s * 0.04, -0.066, 0.1)],
                  [(0, 1, 2) if s > 0 else (1, 0, 2)], '#1a1410', H)
            # arms tucked at chest
            lathe_dir(m, (s * 0.07, -0.08, 0.23), (s * 0.03, -0.13, 0.16), [(0.025, 0), (0.02, 1.0)], 3,
                      '#7a5230', cap_bot=False)
            # hind feet
            m.octa(0.04, '#6e4626', M=T(s * 0.07, -0.09, 0.015) @ S(0.8, 1.4, 0.4))
        lathe_dir(m, (0, 0.1, 0.03), (0, 0.24, 0.0), [(0.03, 0), (0.015, 1.0)], 3, '#5a3a22', cap_bot=False)
        m.ground()
        return m

    @prop('Woodpile')
    def woodpile():
        """Stacked split firewood, 1.5 m wide (X), ~0.45 m deep, ~0.9 m tall, with end stakes."""
        m = MB(309)
        L = 0.42
        rows = 5
        for r_ in range(rows):
            cnt = 7
            z = 0.06 + r_ * 0.16
            for i in range(cnt):
                x = -0.62 + i * (1.24 / (cnt - 1)) + (0.06 if r_ % 2 else 0) + m.r(-0.02, 0.02)
                if x > 0.66:
                    continue
                rr = m.r(0.085, 0.1)
                ph = m.r(0, 2 * math.pi)
                V = []
                for y in (L / 2, -L / 2):
                    for k in range(3):
                        a = ph + k * 2 * math.pi / 3
                        V.append((x + math.cos(a) * rr, y + m.r(-0.03, 0.03), z + 0.07 + math.sin(a) * rr * 0.9))
                sides = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
                m.add(V, sides[:1], BARK)
                m.add(V, sides[1:], lerpc('#c49460', '#b0804e', m.rng.random()))
                m.add(V, [(2, 1, 0), (3, 4, 5)], WOOD_END)
        for x in (-0.74, 0.74):
            for y in (-0.15, 0.15):
                m.lathe([(0.04, 0.0), (0.035, 0.95)], 4, BARK_D, M=T(x, y, 0), cap_bot=False)
        for y in (-0.12, 0.12):
            m.box((1.5, 0.08, 0.06), BARK_D, center=(0, y, 0.03))
        m.ground()
        return m

    @prop('RockSnow')
    def rock_snow():
        """~1.8 m boulder, snow on the upward faces."""
        m = MB(310)
        base = stone_col('#8a8e96', 0.0)

        def col(c, n, rng):
            if n.z > 0.62:
                return lerpc('#f2f6fa', '#e0e8f2', rng.random())
            if n.z > 0.4 and rng.random() < 0.4:
                return '#dfe6ee'
            return base(c, n, rng)
        m.rock(30, 1.05, 0.9, 1.25, col, dissolve=False)
        m.ground(); m.shift(dz=-0.08)
        return m

    @prop('Haystack')
    def haystack():
        """Alpine hay heap ('Heinze'): hay draped on a pole with cross-pegs, 1.8 m."""
        m = MB(311)

        def hay(c, n, rng):
            return lerpc('#d8b450', '#c09a3c', rng.random()) if rng.random() < 0.7 else '#e6c868'
        m.lathe([(0.22, 0.12), (0.46, 0.3), (0.5, 0.75), (0.42, 1.15), (0.24, 1.45), (0.07, 1.62)], 8, hay,
                rj=0.08, zj=0.03, bot_color='#9a7a30', top_color='#c8a448')
        m.lathe([(0.04, 0.0), (0.035, 1.8)], 4, BARK_D, cap_bot=False, top_color=WOOD_END)
        for k, z in enumerate((0.45, 0.95, 1.35)):
            a = k * 60 + 20
            ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
            L = 0.62 - k * 0.12
            m.tube((-ca * L, -sa * L, z), (ca * L, sa * L, z), 0.025, 0.025, 3, BARK)
        m.ground()
        return m
