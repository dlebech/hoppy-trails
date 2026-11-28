"""Fluffy alpine sheep. Run: blender -b -P tools/blender/chars/sheep.py"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib, charlib
importlib.reload(charlib)
from charlib import *

OUT = os.path.join(os.path.dirname(__file__), '../../../public/assets/sheep.glb')

WOOL = srgb('#f1e6cf')
WOOL2 = srgb('#e6d7ba')
WOOL3 = srgb('#faf3e3')
FACE = srgb('#2e2622')
LEG = srgb('#2a221e')
HOOF = srgb('#151110')
EYE = srgb('#0b0908')
EYEW = srgb('#f6f0e4')
INNER = srgb('#8a5a50')

reset()
random.seed(7)

BONES = [
    ('root', (0, 0, 0), (0, 0, 0.15), None),
    ('body', (0, 0.26, 0.56), (0, -0.22, 0.56), 'root'),
    ('neck', (0, -0.24, 0.62), (0, -0.34, 0.74), 'body'),
    ('head', (0, -0.34, 0.76), (0, -0.50, 0.70), 'neck'),
    ('ear.L', (0.06, -0.37, 0.78), (0.15, -0.37, 0.75), 'head'),
    ('ear.R', (-0.06, -0.37, 0.78), (-0.15, -0.37, 0.75), 'head'),
    ('fleg.L', (0.1, -0.16, 0.44), (0.1, -0.16, 0.0), 'body'),
    ('fleg.R', (-0.1, -0.16, 0.44), (-0.1, -0.16, 0.0), 'body'),
    ('hleg.L', (0.1, 0.18, 0.44), (0.1, 0.18, 0.0), 'body'),
    ('hleg.R', (-0.1, 0.18, 0.44), (-0.1, 0.18, 0.0), 'body'),
    ('tail', (0, 0.32, 0.58), (0, 0.38, 0.48), 'body'),
]

b = Builder('sheep')
# wool body: core + puffs
b.ico('body', WOOL, 0.24, (0, 0.02, 0.56), scale=(0.95, 1.35, 0.9))
puffs = [
    (0.15, -0.14, 0.64, 0.12), (-0.15, -0.14, 0.64, 0.12), (0.17, 0.12, 0.62, 0.13), (-0.17, 0.12, 0.62, 0.13),
    (0, -0.05, 0.76, 0.13), (0, 0.18, 0.73, 0.12), (0.12, 0.28, 0.55, 0.12), (-0.12, 0.28, 0.55, 0.12),
    (0.18, -0.02, 0.50, 0.12), (-0.18, -0.02, 0.50, 0.12), (0, -0.25, 0.60, 0.13), (0.1, 0.0, 0.42, 0.12),
    (-0.1, 0.0, 0.42, 0.12), (0, 0.32, 0.66, 0.1), (0.1, -0.22, 0.48, 0.1), (-0.1, -0.22, 0.48, 0.1),
]
for i, (x, y, z, r) in enumerate(puffs):
    col = (WOOL, WOOL2, WOOL3)[i % 3]
    b.ico('body', col, r, (x, y, z), rot=(random.uniform(0, 90), random.uniform(0, 90), 0))
# neck wool
b.ico('neck', WOOL2, 0.11, (0, -0.30, 0.69), scale=(1, 1, 1.2))
# head (dark, slightly long) + wool cap
b.ico('head', FACE, 0.09, (0, -0.42, 0.74), scale=(0.8, 1.25, 0.9), rot=(-18, 0, 0))
b.box('head', FACE, (0.08, 0.08, 0.07), (0, -0.5, 0.70), rot=(-14, 0, 0), taper=(0.9, 0.8))
b.ico('head', WOOL3, 0.075, (0, -0.38, 0.81), scale=(1.1, 1, 0.7))
for sx in (1, -1):
    b.ico('head', EYEW, 0.019, (sx * 0.055, -0.45, 0.765), scale=(0.7, 1, 1))
    b.ico('head', EYE, 0.012, (sx * 0.064, -0.455, 0.767), scale=(0.6, 1, 1.1))
# ears
for sx, bn in ((1, 'ear.L'), (-1, 'ear.R')):
    b.box(bn, FACE, (0.09, 0.05, 0.022), (sx * 0.11, -0.37, 0.765), rot=(0, sx * 15, 0), taper=(1, 0.5))
    b.box(bn, INNER, (0.06, 0.03, 0.006), (sx * 0.11, -0.372, 0.752), rot=(0, sx * 15, 0))
# legs
for sx, s in ((1, 'L'), (-1, 'R')):
    for nm, y in (('fleg', -0.16), ('hleg', 0.18)):
        x = sx * 0.1
        b.seg(f'{nm}.{s}', LEG, (x, y, 0.46), (x, y, 0.06), 0.034, 0.028)
        b.ico(f'{nm}.{s}', LEG, 0.034, (x, y, 0.24), scale=(1, 1, 1.2))
        b.box(f'{nm}.{s}', HOOF, (0.06, 0.07, 0.06), (x, y - 0.006, 0.03))
# tail
b.ico('tail', WOOL, 0.06, (0, 0.36, 0.52), scale=(0.9, 0.8, 1.3))

mesh = b.build_mesh()
arm = build_armature('sheep', BONES)
skin(mesh, arm)


def root_l(z=0.0):
    return (0, z, 0)


def idle(t):
    # 4 s loop: graze dip in the middle
    g = smooth(0.30, 0.42, t) * (1 - smooth(0.68, 0.80, t))
    chew = S(t, 12) * g
    br = S(t, 2)
    return {
        'root': {'l': root_l(0.003 * br)},
        'body': {'s': (1 + 0.012 * br, 1, 1 + 0.015 * br), 'r': (3 * g, 0, 0)},
        'neck': {'r': (72 * g, 0, 6 * S(t, 1) * (1 - g))},
        'head': {'r': (30 * g + 3 * chew, 0, -8 * S(t, 1, 0.2) * (1 - g))},
        'fleg.L': {'r': (-3 * g, 0, 0)}, 'fleg.R': {'r': (-3 * g, 0, 0)},
        'ear.L': {'r': (0, 0, -12 * pos(S(t, 1, 0.85)) ** 6)},
        'ear.R': {'r': (0, 0, 8 * S(t, 2))},
        'tail': {'r': (0, 0, 15 * pos(S(t, 1, 0.6)) ** 4 * S(t, 8))},
    }


def walk(t):
    p = {}
    for nm, ph in (('fleg', 0.25), ('hleg', 0.0)):
        for s, off in (('L', 0.0), ('R', 0.5)):
            p[f'{nm}.{s}'] = {'r': (20 * S(t, 1, ph + off), 0, 0)}
    p['root'] = {'l': root_l(0.012 * pos(C(t, 2)) - 0.006)}
    p['body'] = {'r': (0, 3 * S(t, 1), 0)}
    p['neck'] = {'r': (4 * C(t, 2, 0.1), 0, 0)}
    p['head'] = {'r': (3 * C(t, 2, 0.15), 0, 2 * S(t, 1))}
    p['ear.L'] = {'r': (0, 0, 6 * C(t, 2))}
    p['ear.R'] = {'r': (0, 0, -6 * C(t, 2))}
    p['tail'] = {'r': (0, 0, 12 * S(t, 1))}
    return p


make_action(arm, 'Idle', 120, idle)
make_action(arm, 'Walk', 36, walk)

export(os.path.abspath(OUT))
