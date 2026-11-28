"""Border collie mix. Run: blender -b -P tools/blender/chars/dog.py"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib, charlib
importlib.reload(charlib)
from charlib import *

OUT = os.path.join(os.path.dirname(__file__), '../../../public/assets/dog.glb')

BLK = srgb('#22201f')
BLK2 = srgb('#2c2826')   # slightly lighter black for fluff variety
WHT = srgb('#f3ede2')
RED = srgb('#d63a2f')
NOSE = srgb('#0e0c0c')
EYE = srgb('#140f0c')
TONGUE = srgb('#e8717a')
PINK = srgb('#b0645f')

reset()

# ---------------- skeleton ----------------
FX, HX = 0.088, 0.092   # front / hind leg half-spacing
BONES = [
    ('root', (0, 0, 0), (0, 0, 0.15), None),
    ('hips', (0, 0.32, 0.44), (0, 0.04, 0.44), 'root'),
    ('chest', (0, 0.04, 0.44), (0, -0.20, 0.46), 'hips'),
    ('neck', (0, -0.21, 0.49), (0, -0.31, 0.64), 'chest'),
    ('head', (0, -0.31, 0.66), (0, -0.45, 0.66), 'neck'),
    ('jaw', (0, -0.39, 0.62), (0, -0.52, 0.61), 'head'),
    ('ear.L', (0.06, -0.32, 0.74), (0.07, -0.32, 0.84), 'head'),
    ('ear.R', (-0.06, -0.32, 0.74), (-0.07, -0.32, 0.84), 'head'),
    ('fleg_up.L', (FX, -0.16, 0.36), (FX, -0.16, 0.19), 'chest'),
    ('fleg_lo.L', (FX, -0.16, 0.19), (FX, -0.16, 0.02), 'fleg_up.L'),
    ('fleg_up.R', (-FX, -0.16, 0.36), (-FX, -0.16, 0.19), 'chest'),
    ('fleg_lo.R', (-FX, -0.16, 0.19), (-FX, -0.16, 0.02), 'fleg_up.R'),
    ('hleg_up.L', (HX, 0.22, 0.36), (HX, 0.27, 0.20), 'hips'),
    ('hleg_lo.L', (HX, 0.27, 0.20), (HX, 0.23, 0.02), 'hleg_up.L'),
    ('hleg_up.R', (-HX, 0.22, 0.36), (-HX, 0.27, 0.20), 'hips'),
    ('hleg_lo.R', (-HX, 0.27, 0.20), (-HX, 0.23, 0.02), 'hleg_up.R'),
    ('tail1', (0, 0.36, 0.48), (0, 0.46, 0.41), 'hips'),
    ('tail2', (0, 0.46, 0.41), (0, 0.55, 0.30), 'tail1'),
    ('tail3', (0, 0.55, 0.30), (0, 0.62, 0.22), 'tail2'),
]

IRIS = srgb('#9a5a1e')
from mathutils import Vector as V

# ---------------- mesh ----------------
b = Builder('dog')


def tuft(bone, col, base, d, length, r, sides=4):
    """pointed fur tuft: cone from base along direction d."""
    d = V(d).normalized()
    b.cone(bone, col, base, tuple(V(base) + d * length), r, sides=sides)


# torso: deep chest, thick body
b.ico('chest', BLK, 0.19, (0, -0.09, 0.405), scale=(0.95, 1.05, 0.92), sub=2)
b.ico('hips', BLK, 0.165, (0, 0.20, 0.41), scale=(0.92, 1.2, 0.88))
b.seg('hips', BLK2, (0, 0.22, 0.41), (0, -0.04, 0.41), 0.15, 0.165, sides=8)
b.ico('chest', BLK2, 0.11, (0, 0.0, 0.53), scale=(1.15, 1.6, 0.55))     # back fluff
# white chest / belly
b.ico('chest', WHT, 0.14, (0, -0.21, 0.37), scale=(1.05, 0.8, 1.25))
b.ico('chest', WHT, 0.11, (0, -0.10, 0.27), scale=(0.95, 1.2, 0.55))
# belly fringe (feathering) hanging down/back
for i, y in enumerate((-0.16, -0.10, -0.04, 0.03, 0.10, 0.17)):
    bone = 'chest' if y < 0.04 else 'hips'
    for x in (-0.075, 0.0, 0.075):
        col = WHT if y < -0.02 else (BLK2 if (i + int(x * 100)) % 2 else BLK)
        z = 0.255 if y < 0.12 else 0.29
        tuft(bone, col, (x, y, z + 0.03), (0, 0.6, -1), 0.075, 0.035)
# neck + mane
b.seg('neck', BLK, (0, -0.19, 0.46), (0, -0.32, 0.66), 0.09, 0.08, sides=7)
b.ico('neck', WHT, 0.155, (0, -0.25, 0.53), scale=(1.05, 0.85, 1.0))
b.ico('neck', BLK2, 0.10, (0, -0.17, 0.56), scale=(1.2, 1.1, 0.6))     # black mane behind head
for k in range(10):
    a = 2 * math.pi * k / 10
    d = (math.sin(a), -0.35, math.cos(a) * 0.9 - 0.25)
    col = BLK2 if math.cos(a) > 0.55 else WHT
    tuft('neck', col, (math.sin(a) * 0.1, -0.25, 0.53 + math.cos(a) * 0.09), d, 0.085 if abs(math.sin(a)) > 0.6 else 0.11, 0.05, sides=5)
for k, x in enumerate((-0.06, 0.0, 0.06)):   # bib tufts down the chest
    tuft('chest', WHT, (x, -0.28, 0.34), (0, -0.2, -1), 0.1, 0.045, sides=5)
# red bandana (collar ring + knot triangle)
b.seg('neck', RED, (0, -0.265, 0.585), (0, -0.285, 0.625), 0.098, 0.093, sides=8)
b.box('neck', RED, (0.12, 0.03, 0.11), (0, -0.355, 0.555), rot=(-28, 0, 180), taper=(0.08, 1.0))
# head: round skull + fluffy cheeks
b.ico('head', BLK, 0.112, (0, -0.355, 0.70), scale=(1.02, 0.95, 0.92), sub=2)
for sx in (1, -1):
    b.ico('head', BLK2, 0.065, (sx * 0.07, -0.35, 0.655), scale=(0.75, 0.9, 0.9))
    tuft('head', BLK2, (sx * 0.09, -0.33, 0.64), (sx, 0.5, -0.5), 0.06, 0.03)
# white blaze
b.box('head', WHT, (0.04, 0.10, 0.03), (0, -0.405, 0.765), rot=(-34, 0, 0), taper=(1.0, 0.7))
# short muzzle (white) + nose
b.box('head', WHT, (0.10, 0.09, 0.08), (0, -0.455, 0.655), rot=(6, 0, 0), taper=(0.8, 0.8))
b.ico('head', WHT, 0.045, (0, -0.44, 0.64), scale=(1.2, 1.0, 0.8))
b.ico('head', NOSE, 0.03, (0, -0.505, 0.678), scale=(1.15, 0.85, 0.8))
# eyes: amber iris, dark pupil, highlight
for sx in (1, -1):
    b.ico('head', IRIS, 0.024, (sx * 0.047, -0.43, 0.72), scale=(1, 0.6, 1.05))
    b.ico('head', EYE, 0.014, (sx * 0.048, -0.443, 0.72), scale=(1, 0.5, 1.1))
    b.ico('head', WHT, 0.006, (sx * 0.053, -0.449, 0.729))
    b.box('head', BLK, (0.04, 0.012, 0.012), (sx * 0.05, -0.43, 0.748), rot=(0, sx * -12, 0))  # brow
# jaw + tongue (tongue lolls out over the lower lip)
b.box('jaw', WHT, (0.075, 0.085, 0.03), (0, -0.45, 0.612))
b.box('jaw', TONGUE, (0.045, 0.085, 0.012), (0, -0.475, 0.632))
b.box('jaw', TONGUE, (0.042, 0.012, 0.045), (0, -0.515, 0.61), taper=(1.0, 1.0))
# ears: upright wedge + tipped-over point
for sx, bn in ((1, 'ear.L'), (-1, 'ear.R')):
    b.box(bn, BLK, (0.08, 0.035, 0.095), (sx * 0.068, -0.32, 0.79), rot=(0, sx * -16, 0), taper=(0.45, 0.6))
    b.box(bn, PINK, (0.05, 0.005, 0.065), (sx * 0.067, -0.338, 0.786), rot=(0, sx * -16, 0), taper=(0.4, 1))
    b.box(bn, BLK, (0.04, 0.026, 0.05), (sx * 0.08, -0.342, 0.838), rot=(-125, sx * -16, 0), taper=(0.25, 0.5))
# legs: sturdy, feathered backs, big white paws
for sx, s in ((1, 'L'), (-1, 'R')):
    x = sx * FX
    b.ico(f'fleg_up.{s}', BLK, 0.075, (x, -0.15, 0.34), scale=(0.8, 1.0, 1.2))
    b.seg(f'fleg_up.{s}', BLK, (x, -0.16, 0.36), (x, -0.16, 0.18), 0.06, 0.05, sides=7)
    tuft(f'fleg_up.{s}', BLK2, (x, -0.125, 0.30), (0, 1, -0.9), 0.08, 0.035)
    tuft(f'fleg_up.{s}', BLK2, (x, -0.13, 0.23), (0, 1, -1.2), 0.07, 0.03)
    b.seg(f'fleg_lo.{s}', BLK, (x, -0.16, 0.19), (x, -0.16, 0.12), 0.05, 0.046, sides=7)
    b.seg(f'fleg_lo.{s}', WHT, (x, -0.16, 0.125), (x, -0.16, 0.035), 0.048, 0.046, sides=7)
    b.box(f'fleg_lo.{s}', WHT, (0.088, 0.105, 0.05), (x, -0.175, 0.025), taper=(0.85, 0.8))
    x = sx * HX
    b.ico(f'hleg_up.{s}', BLK, 0.1, (x, 0.24, 0.32), scale=(0.7, 1.0, 1.2))
    b.seg(f'hleg_up.{s}', BLK, (x, 0.22, 0.36), (x, 0.27, 0.20), 0.065, 0.048, sides=7)
    tuft(f'hleg_up.{s}', BLK2, (x, 0.31, 0.32), (0, 1, -0.7), 0.09, 0.04)   # breeches
    tuft(f'hleg_up.{s}', BLK2, (x, 0.30, 0.24), (0, 1, -1.0), 0.08, 0.035)
    b.seg(f'hleg_lo.{s}', BLK, (x, 0.27, 0.20), (x, 0.255, 0.12), 0.046, 0.043, sides=7)
    b.seg(f'hleg_lo.{s}', WHT, (x, 0.256, 0.125), (x, 0.235, 0.035), 0.045, 0.043, sides=7)
    b.box(f'hleg_lo.{s}', WHT, (0.088, 0.105, 0.05), (x, 0.225, 0.025), taper=(0.85, 0.8))
# big bushy plumed tail
b.seg('tail1', BLK, (0, 0.34, 0.49), (0, 0.46, 0.41), 0.05, 0.06)
b.ico('tail1', BLK, 0.08, (0, 0.42, 0.44), scale=(0.95, 1.5, 0.95), rot=(-35, 0, 0))
b.ico('tail2', BLK2, 0.105, (0, 0.505, 0.355), scale=(0.95, 1.4, 0.95), rot=(-50, 0, 0))
b.ico('tail3', WHT, 0.085, (0, 0.585, 0.26), scale=(0.9, 1.5, 0.95), rot=(-50, 0, 0))
for i, (bn, base, col) in enumerate((('tail1', (0, 0.43, 0.40), BLK2), ('tail2', (0, 0.50, 0.30), BLK),
                                     ('tail2', (0.05, 0.52, 0.33), BLK2), ('tail2', (-0.05, 0.52, 0.33), BLK2),
                                     ('tail3', (0, 0.58, 0.21), WHT))):
    tuft(bn, col, base, (0, 0.6, -1), 0.08, 0.045, sides=5)
# rump fluff
b.ico('hips', BLK2, 0.09, (0, 0.33, 0.40), scale=(1.35, 0.8, 1.2))
mesh = b.build_mesh()
arm = build_armature('dog', BONES)
skin(mesh, arm)


def root_l(z=0.0, y=0.0):
    # root points +Z: local Y = world Z, local Z = world -Y
    return (0, z, -y)


# ---------------- animations ----------------
def idle(t):
    br = S(t, 1)
    return {
        'root': {'l': root_l(0.003 * br)},
        'chest': {'s': (1 + 0.02 * br, 1, 1 + 0.025 * br), 'r': (0.8 * br, 0, 0)},
        'neck': {'r': (-1.5 * br, 0, 0)},
        'head': {'r': (2 * S(t, 1, 0.2), 4 * S(t, 1, 0.1), 3 * S(t, 1))},
        'jaw': {'r': (10 + 4 * S(t, 6), 0, 0)},
        'ear.L': {'r': (4 * pos(S(t, 1, 0.3)) ** 4 * 3, 0, 0)},
        'ear.R': {'r': (0, 0, 0)},
        'tail1': {'r': (0, 0, 12 * S(t, 2))},
        'tail2': {'r': (0, 0, 14 * S(t, 2, -0.08))},
        'tail3': {'r': (0, 0, 14 * S(t, 2, -0.16))},
    }


def legs_cycle(t, ph, amp_up, amp_lo, bias_up=0.0):
    a = S(t, 1, ph)
    lift = pos(-C(t, 1, ph))  # swing (foot moving forward)
    return a * amp_up + bias_up, lift * amp_lo


def walk(t):
    p = {}
    for name, ph, au, al in (('fleg', 0.25, 22, 40), ('hleg', 0.0, 22, 28)):
        for s, off in (('L', 0.0), ('R', 0.5)):
            up, lo = legs_cycle(t, ph + off, au, al)
            if name == 'hleg':
                up, lo = up, lo * 0.8
            p[f'{name}_up.{s}'] = {'r': (up, 0, 0)}
            p[f'{name}_lo.{s}'] = {'r': (lo, 0, 0)}
    p['root'] = {'l': root_l(0.012 * C(t, 2))}
    p['hips'] = {'r': (0, 3 * S(t, 1), 0)}
    p['chest'] = {'r': (0, -3 * S(t, 1, 0.25), 0)}
    p['neck'] = {'r': (2 * C(t, 2, 0.1), 0, 0)}
    p['head'] = {'r': (-2 * C(t, 2, 0.1), 0, 3 * S(t, 1))}
    p['tail1'] = {'r': (4, 0, 16 * S(t, 1))}
    p['tail2'] = {'r': (2, 0, 16 * S(t, 1, -0.1))}
    p['tail3'] = {'r': (0, 0, 16 * S(t, 1, -0.2))}
    p['ear.L'] = {'r': (3 * C(t, 2, 0.2), 0, 0)}
    p['ear.R'] = {'r': (3 * C(t, 2, 0.2), 0, 0)}
    return p


def run(t):
    p = {}
    # rotary gallop: fronts nearly together, hinds half a cycle later
    for name, ph, au, al, bias in (('fleg', 0.0, 48, 70, -5), ('hleg', 0.5, 42, 55, 5)):
        for s, off in (('L', 0.0), ('R', 0.09)):
            up, lo = legs_cycle(t, ph + off, au, al, bias)
            p[f'{name}_up.{s}'] = {'r': (up, 0, 0)}
            p[f'{name}_lo.{s}'] = {'r': (lo, 0, 0)}
    flex = S(t, 1, 0.25)   # spine gather / extend
    p['root'] = {'l': root_l(0.05 * pos(S(t, 1, 0.1)) - 0.02)}
    p['hips'] = {'r': (7 * flex, 0, 0)}
    p['chest'] = {'r': (-9 * flex, 0, 0)}
    p['neck'] = {'r': (18 + 8 * flex, 0, 0)}
    p['head'] = {'r': (-8 - 6 * flex, 0, 0)}
    p['jaw'] = {'r': (16 + 4 * S(t, 1), 0, 0)}
    p['ear.L'] = {'r': (35, 0, -10)}
    p['ear.R'] = {'r': (35, 0, 10)}
    p['tail1'] = {'r': (45 + 6 * flex, 0, 0)}
    p['tail2'] = {'r': (10 + 8 * S(t, 1, -0.1), 0, 0)}
    p['tail3'] = {'r': (10 + 10 * S(t, 1, -0.2), 0, 0)}
    return p


SIT_TILT = 38


def sit_base():
    T = SIT_TILT
    return {
        'root': {'l': root_l(-0.325, 0.0)},
        'hips': {'r': (-T, 0, 0)},
        'fleg_up.L': {'r': (T, 0, 0)}, 'fleg_up.R': {'r': (T, 0, 0)},
        'fleg_lo.L': {'r': (0, 0, 0)}, 'fleg_lo.R': {'r': (0, 0, 0)},
        'hleg_up.L': {'r': (-50, 0, -10)}, 'hleg_up.R': {'r': (-50, 0, 10)},
        'hleg_lo.L': {'r': (140, 0, 0)}, 'hleg_lo.R': {'r': (140, 0, 0)},
        'neck': {'r': (2, 0, 0)},
        'head': {'r': (T - 8, 0, 0)},
        'jaw': {'r': (12, 0, 0)},
        'ear.L': {'r': (-8, 0, 0)}, 'ear.R': {'r': (-8, 0, 0)},
        'tail1': {'r': (55, 0, 0)},
        'tail2': {'r': (12, 0, 0)},
        'tail3': {'r': (8, 0, 0)},
    }


def sit(t):
    p = sit_base()
    br = S(t, 1)
    p['chest'] = {'s': (1 + 0.015 * br, 1, 1 + 0.02 * br)}
    p['tail1']['r'] = (55, 0, 10 * S(t, 2))
    p['tail2']['r'] = (12, 0, 18 * S(t, 2, -0.1))
    p['tail3']['r'] = (8, 0, 20 * S(t, 2, -0.2))
    p['jaw']['r'] = (12 + 4 * S(t, 4), 0, 0)
    p['root']['l'] = root_l(-0.325 + 0.003 * br)
    p['head']['r'] = (p['head']['r'][0] + 2 * S(t, 1), 0, 5 * S(t, 1, 0.3))
    return p


def sniff(t):
    sweep = S(t, 1)
    bob = S(t, 6)
    return {
        'root': {'l': root_l(-0.015)},
        'hips': {'r': (9, 0, 0)},
        'chest': {'r': (4, 0, 0)},
        'fleg_up.L': {'r': (-14, 0, 0)}, 'fleg_up.R': {'r': (-14, 0, 0)},
        'fleg_lo.L': {'r': (10, 0, 0)}, 'fleg_lo.R': {'r': (10, 0, 0)},
        'hleg_up.L': {'r': (-6, 0, 0)}, 'hleg_up.R': {'r': (-6, 0, 0)},
        'hleg_lo.L': {'r': (6, 0, 0)}, 'hleg_lo.R': {'r': (6, 0, 0)},
        'neck': {'r': (62 + 3 * bob, 0, -14 * sweep)},
        'head': {'r': (28 + 3 * bob, 0, -18 * sweep)},
        'ear.L': {'r': (15, 0, 0)}, 'ear.R': {'r': (15, 0, 0)},
        'tail1': {'r': (30, 0, 18 * S(t, 3))},
        'tail2': {'r': (5, 0, 18 * S(t, 3, -0.1))},
        'tail3': {'r': (0, 0, 18 * S(t, 3, -0.2))},
    }


def bark(t):
    e = math.sin(math.pi * smooth(0.0, 1.0, t))          # 0 -> 1 -> 0 envelope
    snap = math.sin(math.pi * smooth(0.25, 0.75, t))      # mouth open pulse
    return {
        'root': {'l': root_l(0.03 * snap)},
        'hips': {'r': (-6 * e, 0, 0)},
        'fleg_up.L': {'r': (6 * e - 8 * snap, 0, 0)}, 'fleg_up.R': {'r': (6 * e - 8 * snap, 0, 0)},
        'fleg_lo.L': {'r': (10 * snap, 0, 0)}, 'fleg_lo.R': {'r': (10 * snap, 0, 0)},
        'hleg_up.L': {'r': (6 * e, 0, 0)}, 'hleg_up.R': {'r': (6 * e, 0, 0)},
        'neck': {'r': (-14 * e, 0, 0)},
        'head': {'r': (-4 * e - 8 * snap, 0, 0)},
        'jaw': {'r': (32 * snap, 0, 0)},
        'ear.L': {'r': (-12 * e, 0, 0)}, 'ear.R': {'r': (-12 * e, 0, 0)},
        'tail1': {'r': (35 * e, 0, 0)},
        'tail2': {'r': (10 * e, 0, 0)},
    }


def dig(t):
    p = {
        'root': {'l': root_l(-0.04)},
        'hips': {'r': (12, 0, 0)},
        'hleg_up.L': {'r': (-14, 0, 0)}, 'hleg_up.R': {'r': (-14, 0, 0)},
        'hleg_lo.L': {'r': (8, 0, 0)}, 'hleg_lo.R': {'r': (8, 0, 0)},
        'neck': {'r': (8, 0, 0)},
        'head': {'r': (22 + 3 * S(t, 2), 0, 0)},
        'ear.L': {'r': (20, 0, 0)}, 'ear.R': {'r': (20, 0, 0)},
        'tail1': {'r': (40, 0, 20 * S(t, 2))},
        'tail2': {'r': (10, 0, 20 * S(t, 2, -0.1))},
        'tail3': {'r': (0, 0, 20 * S(t, 2, -0.2))},
    }
    for s, off in (('L', 0.0), ('R', 0.5)):
        a = S(t, 1, off)
        lift = pos(-C(t, 1, off))
        p[f'fleg_up.{s}'] = {'r': (-30 + 40 * a, 0, 0)}
        p[f'fleg_lo.{s}'] = {'r': (20 + 70 * lift, 0, 0)}
    return p


make_action(arm, 'Idle', 60, idle)
make_action(arm, 'Walk', 30, walk)
make_action(arm, 'Run', 15, run)
make_action(arm, 'Sit', 30, sit)
make_action(arm, 'Sniff', 60, sniff)
make_action(arm, 'Bark', 18, bark, loop=False)
make_action(arm, 'Dig', 15, dig)

export(os.path.abspath(OUT))
