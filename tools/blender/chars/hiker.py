"""Player hiker / trail runner. Run: blender -b -P tools/blender/chars/hiker.py"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib, charlib
importlib.reload(charlib)
from charlib import *

OUT = os.path.join(os.path.dirname(__file__), '../../../public/assets/hiker.glb')

SKIN = srgb('#d9a47e')
HAIR = srgb('#5a3826')
JACKET = srgb('#16a39b')
JACKET_D = srgb('#0f7a74')
ZIP = srgb('#f2e8d5')
SHORTS = srgb('#3a4150')
SOCK = srgb('#f1ece3')
SHOE = srgb('#e2503a')
SOLE = srgb('#f4f1ea')
PACK = srgb('#ee8a2c')
PACK_D = srgb('#b8601c')
STRAP = srgb('#2f3440')
HAT = srgb('#e9b23b')
HAT_D = srgb('#c98f22')
EYE = srgb('#1b1411')
CHEEK = srgb('#e48f7d')

reset()

BONES = [
    ('root', (0, 0, 0), (0, 0, 0.15), None),
    ('hips', (0, 0, 0.93), (0, 0, 1.08), 'root'),
    ('spine', (0, 0, 1.08), (0, 0, 1.28), 'hips'),
    ('chest', (0, 0, 1.28), (0, 0, 1.47), 'spine'),
    ('neck', (0, 0, 1.47), (0, 0, 1.55), 'chest'),
    ('head', (0, 0, 1.55), (0, 0, 1.75), 'neck'),
    ('upperarm.L', (0.205, 0, 1.43), (0.235, 0, 1.15), 'chest'),
    ('forearm.L', (0.235, 0, 1.15), (0.25, -0.02, 0.88), 'upperarm.L'),
    ('upperarm.R', (-0.205, 0, 1.43), (-0.235, 0, 1.15), 'chest'),
    ('forearm.R', (-0.235, 0, 1.15), (-0.25, -0.02, 0.88), 'upperarm.R'),
    ('thigh.L', (0.1, 0, 0.93), (0.1, 0, 0.51), 'hips'),
    ('shin.L', (0.1, 0, 0.51), (0.1, 0.01, 0.08), 'thigh.L'),
    ('thigh.R', (-0.1, 0, 0.93), (-0.1, 0, 0.51), 'hips'),
    ('shin.R', (-0.1, 0, 0.51), (-0.1, 0.01, 0.08), 'thigh.R'),
]

b = Builder('hiker')
# pelvis / shorts
b.box('hips', SHORTS, (0.31, 0.21, 0.17), (0, 0, 0.97), taper=(1.05, 1.0))
# torso
b.box('spine', JACKET, (0.33, 0.215, 0.24), (0, 0, 1.17), taper=(1.08, 1.05))
b.box('chest', JACKET, (0.40, 0.235, 0.22), (0, 0, 1.37), taper=(0.82, 0.9))
b.box('spine', JACKET_D, (0.335, 0.22, 0.04), (0, 0, 1.06))  # hem band
b.box('chest', ZIP, (0.018, 0.01, 0.40), (0, -0.117, 1.27))   # zipper
b.box('chest', JACKET_D, (0.20, 0.17, 0.06), (0, 0, 1.485), taper=(0.9, 0.9))  # collar
# backpack + straps
b.box('chest', PACK, (0.28, 0.13, 0.33), (0, 0.175, 1.29), taper=(0.9, 0.85))
b.box('chest', PACK_D, (0.20, 0.05, 0.13), (0, 0.255, 1.22))   # pocket
b.box('chest', PACK_D, (0.29, 0.14, 0.04), (0, 0.175, 1.13))   # bottom band
for sx in (1, -1):
    b.box('chest', STRAP, (0.04, 0.02, 0.30), (sx * 0.09, -0.118, 1.33), rot=(0, sx * 4, 0))
# neck & head
b.seg('neck', SKIN, (0, 0, 1.46), (0, 0, 1.57), 0.045, 0.045)
b.ico('head', SKIN, 0.125, (0, -0.005, 1.65), scale=(0.92, 0.95, 1.0))
b.ico('head', SKIN, 0.022, (0, -0.12, 1.635), scale=(0.8, 0.8, 1.0))  # nose
for sx in (1, -1):
    b.ico('head', EYE, 0.016, (sx * 0.042, -0.108, 1.665), scale=(1, 0.6, 1.3))
    b.ico('head', CHEEK, 0.016, (sx * 0.066, -0.094, 1.625), scale=(1, 0.5, 0.7))
    b.ico('head', SKIN, 0.025, (sx * 0.114, 0, 1.645), scale=(0.5, 0.8, 1.0))  # ears
b.box('head', HAIR, (0.22, 0.08, 0.11), (0, 0.065, 1.645), taper=(1, 1))      # hair at back
b.box('head', HAIR, (0.2, 0.04, 0.045), (0, -0.085, 1.71))                 # fringe
# beanie
b.seg('head', HAT, (0, 0, 1.69), (0, 0.012, 1.76), 0.122, 0.1, sides=8)
b.ico('head', HAT, 0.1, (0, 0.012, 1.755), scale=(1, 1, 0.55))
b.seg('head', HAT_D, (0, 0, 1.68), (0, 0, 1.715), 0.128, 0.126, sides=8)
b.ico('head', HAT_D, 0.032, (0, 0.02, 1.80))
# arms
for sx, s in ((1, 'L'), (-1, 'R')):
    b.ico(f'upperarm.{s}', JACKET, 0.07, (sx * 0.2, 0, 1.415), scale=(1, 1, 0.9))
    b.seg(f'upperarm.{s}', JACKET, (sx * 0.205, 0, 1.43), (sx * 0.235, 0, 1.14), 0.065, 0.056, sides=6)
    b.seg(f'forearm.{s}', JACKET, (sx * 0.235, 0, 1.16), (sx * 0.247, -0.015, 0.96), 0.056, 0.05, sides=6)
    b.seg(f'forearm.{s}', JACKET_D, (sx * 0.247, -0.015, 0.975), (sx * 0.248, -0.016, 0.945), 0.058, 0.058, sides=6)
    b.ico(f'forearm.{s}', SKIN, 0.042, (sx * 0.25, -0.02, 0.90), scale=(0.75, 0.95, 1.2))
# legs
for sx, s in ((1, 'L'), (-1, 'R')):
    x = sx * 0.1
    b.seg(f'thigh.{s}', SHORTS, (x, 0, 0.97), (x, 0, 0.76), 0.083, 0.078, sides=7)
    b.seg(f'thigh.{s}', SKIN, (x, 0, 0.78), (x, 0, 0.51), 0.066, 0.056)
    b.seg(f'shin.{s}', SKIN, (x, 0, 0.52), (x, 0.005, 0.20), 0.057, 0.045)
    b.seg(f'shin.{s}', SOCK, (x, 0.005, 0.21), (x, 0.01, 0.09), 0.05, 0.05)
    b.box(f'shin.{s}', SHOE, (0.105, 0.25, 0.085), (x, -0.035, 0.055), taper=(0.9, 0.75))
    b.box(f'shin.{s}', SOLE, (0.11, 0.26, 0.03), (x, -0.035, 0.015))

mesh = b.build_mesh()
arm = build_armature('hiker', BONES)
skin(mesh, arm)


def root_l(z=0.0, y=0.0):
    return (0, z, -y)


ARM_REST = 0  # arms hang straight in bind pose; animations add a relaxed A-pose


def relaxed(p, out=8, bend=-12):
    p.setdefault('upperarm.L', {'r': (0, 0, -out)})
    p.setdefault('upperarm.R', {'r': (0, 0, out)})
    p.setdefault('forearm.L', {'r': (bend, 0, 0)})
    p.setdefault('forearm.R', {'r': (bend, 0, 0)})
    return p


def idle(t):
    br = S(t, 2)
    p = {
        'root': {'l': root_l(0.004 * br)},
        'chest': {'r': (-1.5 * br, 0, 0), 's': (1 + 0.015 * br, 1, 1 + 0.02 * br)},
        'hips': {'r': (0, 0, 1.5 * S(t, 1))},
        'spine': {'r': (0, 0, -1.5 * S(t, 1))},
        'head': {'r': (2 * S(t, 1, 0.3), 12 * S(t, 1, 0.1) ** 3, 0)},
        'upperarm.L': {'r': (2 * S(t, 2, 0.1), 0, -8 - 1.5 * br)},
        'upperarm.R': {'r': (2 * S(t, 2, 0.1), 0, 8 + 1.5 * br)},
        'thigh.L': {'r': (0, 0, -2)}, 'thigh.R': {'r': (0, 0, 2)},
    }
    return relaxed(p)


def gait(t, amp_th, amp_kn, amp_arm, fore, lean, bob, twist):
    p = {}
    for s, ph, sa in (('L', 0.0, 1), ('R', 0.5, -1)):
        th = S(t, 1, ph)
        swing = pos(-C(t, 1, ph))
        p[f'thigh.{s}'] = {'r': (-amp_th * th + (-10 * swing if amp_th > 30 else 0), 0, 0)}
        p[f'shin.{s}'] = {'r': (amp_kn * pos(C(t, 1, ph + 0.05)) ** 1.2 + 6, 0, 0)}
        # arm swings opposite to same-side leg
        p[f'upperarm.{s}'] = {'r': (amp_arm * th, 0, -sa * 8)}
        p[f'forearm.{s}'] = {'r': (fore - 0.4 * amp_arm * pos(-th), 0, 0)}
    p['root'] = {'l': root_l(bob * C(t, 2))}
    p['spine'] = {'r': (lean, -twist * S(t, 1), 0)}
    p['chest'] = {'r': (0, -twist * S(t, 1), 0)}
    p['hips'] = {'r': (0, twist * S(t, 1), 0)}
    p['head'] = {'r': (-lean * 0.6, twist * 1.5 * S(t, 1), 0)}
    return p


def walk(t):
    return gait(t, 24, 50, 20, -15, 3, 0.018, 5)


def run(t):
    p = gait(t, 42, 95, 38, -75, 12, 0.045, 9)
    return p


def pet(t):
    stroke = S(t, 2)
    p = {
        'root': {'l': root_l(-0.42)},
        'hips': {'r': (0, 0, 0)},
        'thigh.L': {'r': (-62, 0, -12)}, 'shin.L': {'r': (118, 0, 0)},
        'thigh.R': {'r': (-40, 0, 14)}, 'shin.R': {'r': (100, 0, 0)},
        'spine': {'r': (24, 0, 9)},
        'chest': {'r': (8 + 2 * stroke, 0, 5)},
        'neck': {'r': (10, 0, 0)},
        'head': {'r': (12, -22, 0)},
        'upperarm.L': {'r': (-48, 0, -8)}, 'forearm.L': {'r': (-50, 0, 0)},
        'upperarm.R': {'r': (-38 + 10 * stroke, 0, 42)},
        'forearm.R': {'r': (-25 - 12 * stroke, 0, 0)},
    }
    return p


def cheer(t):
    e = smooth(0.0, 0.25, t) * (1 - smooth(0.75, 1.0, t))
    hop = math.sin(math.pi * smooth(0.3, 0.62, t)) if 0.3 < t < 0.62 else 0.0
    crouch = math.sin(math.pi * smooth(0.1, 0.35, t)) if 0.1 < t < 0.35 else 0.0
    wave = S(t, 3) * e
    return {
        'root': {'l': root_l(0.09 * hop - 0.06 * crouch)},
        'thigh.L': {'r': (-25 * crouch, 0, -3)}, 'thigh.R': {'r': (-25 * crouch, 0, 3)},
        'shin.L': {'r': (45 * crouch + 15 * hop, 0, 0)}, 'shin.R': {'r': (45 * crouch + 15 * hop, 0, 0)},
        'spine': {'r': (-6 * e, 0, 0)},
        'head': {'r': (-14 * e, 0, 0)},
        'upperarm.L': {'r': (-8 * e, 0, -8 - 140 * e + 6 * wave)},
        'upperarm.R': {'r': (-8 * e, 0, 8 + 140 * e - 6 * wave)},
        'forearm.L': {'r': (-12 - 20 * e, 0, 0)}, 'forearm.R': {'r': (-12 - 20 * e, 0, 0)},
    }


make_action(arm, 'Idle', 90, idle)
make_action(arm, 'Walk', 32, walk)
make_action(arm, 'Run', 20, run)
make_action(arm, 'Pet', 45, pet)
make_action(arm, 'Cheer', 30, cheer, loop=False)

export(os.path.abspath(OUT))
