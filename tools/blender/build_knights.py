"""Builds client/assets/knights.glb: one armoured figure with every weapon, for King Thordan and his knights.

    pip install bpy        (or run inside Blender: blender -b -P tools/blender/build_knights.py)
    python tools/blender/build_knights.py [--blend out.blend]

The client clones it per enemy, shows only that enemy's pieces (see KNIGHTS in client/actors.js) and tints
the plate, trim and cloth. Units are metres at human scale, facing -Y, which becomes +Z in glTF.
"""
import math
import os
import sys

import bpy
import bmesh  # needs bpy loaded first
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "client", "assets", "knights.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30


def material(name, color, metallic=0.0, rough=0.6, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    m.use_backface_culling = False
    return m


M = {
    "plate": material("plate", (0.55, 0.58, 0.66), 0.75, 0.35),
    "trim": material("trim", (0.80, 0.56, 0.20), 0.9, 0.3),
    "under": material("under", (0.03, 0.03, 0.045), 0.3, 0.6),
    "cloth": material("cloth", (0.10, 0.12, 0.38), 0.0, 0.8),
    "steel": material("steel", (0.78, 0.82, 0.90), 0.9, 0.22),
    "glow": material("glow", (0.35, 0.65, 1.0), emit=(0.35, 0.65, 1.0), strength=2.5),
}

# ---------------------------------------------------------------- skeleton
BONES = {
    "hips": ((0, 0, 0.98), (0, 0, 1.12), None),
    "spine": ((0, 0, 1.12), (0, 0, 1.28), "hips"),
    "chest": ((0, 0, 1.28), (0, 0, 1.52), "spine"),
    "head": ((0, 0, 1.56), (0, 0, 1.86), "chest"),
    "cape": ((0, 0.13, 1.50), (0, 0.22, 0.85), "chest"),
    "capetip": ((0, 0.22, 0.85), (0, 0.32, 0.12), "cape"),
}
for side, s in (("L", 1), ("R", -1)):
    BONES.update({
        f"arm{side}": ((0.23 * s, 0, 1.47), (0.33 * s, 0, 1.20), "chest"),
        f"fore{side}": ((0.33 * s, 0, 1.20), (0.40 * s, -0.02, 0.93), f"arm{side}"),
        f"thigh{side}": ((0.11 * s, 0, 0.96), (0.13 * s, 0, 0.52), "hips"),
        f"shin{side}": ((0.13 * s, 0, 0.52), (0.14 * s, 0, 0.10), f"thigh{side}"),
        f"foot{side}": ((0.14 * s, 0, 0.10), (0.14 * s, -0.20, 0.03), f"shin{side}"),
    })
BONES["weapon"] = ((-0.41, -0.03, 0.90), (-0.41, -1.03, 0.90), "foreR")

arm_data = bpy.data.armatures.new("rig")
rig = bpy.data.objects.new("rig", arm_data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for name, (h, t, parent) in BONES.items():
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = h, t
    if parent:
        b.parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")

# ---------------------------------------------------------------- mesh helpers
groups = {}  # exported object name -> its pieces


def piece(group, bone, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(group)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(group, me)
    scene.collection.objects.link(ob)
    me.materials.append(M[mat])
    for p in me.polygons:
        p.use_smooth = smooth
    for v in me.vertices:
        for b, w in ({bone: 1.0} if isinstance(bone, str) else bone(v.co)).items():
            (ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)).add([v.index], w, "REPLACE")
    groups.setdefault(group, []).append(ob)


def loft(group, bone, pts, radii, mat, segs=10, up=(0, 1, 0), smooth=True):
    """A tube along pts. Each radius is r, or (across, along up)."""
    pts, up = [Vector(p) for p in pts], Vector(up)
    verts, faces = [], []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = d.cross(up)
        side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
        u = side.cross(d).normalized()
        ra, rb = radii[i] if isinstance(radii[i], tuple) else (radii[i], radii[i])
        for k in range(segs):
            a = 2 * math.pi * k / segs
            verts.append(p + side * (math.cos(a) * ra) + u * (math.sin(a) * rb))
    for i in range(len(pts) - 1):
        for k in range(segs):
            a, b = i * segs + k, i * segs + (k + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    faces += [tuple(range(segs)), tuple(range((len(pts) - 1) * segs, len(pts) * segs))]
    piece(group, bone, verts, faces, mat, smooth)


def spike(group, bone, base, tip, r, mat):
    loft(group, bone, [base, (Vector(base) + Vector(tip)) / 2, tip], [r, r * 0.6, 0.002], mat, 6, smooth=False)


def blade(group, y0, y1, width, thick, mat="steel", tip=0.16):
    """A double-edged blade along the weapon bone, standing on edge."""
    x, z = -0.41, 0.90
    verts, faces = [], []
    for y, w in ((y0, width), (y1 + tip, width * 0.82), (y1, 0.004)):
        verts += [(x, y, z + w), (x - thick, y, z), (x, y, z - w), (x + thick, y, z)]
    for i in (0, 4):
        for k in range(4):
            faces.append((i + k, i + (k + 1) % 4, i + 4 + (k + 1) % 4, i + 4 + k))
    piece(group, "weapon", verts, faces + [(0, 1, 2, 3), (8, 9, 10, 11)], mat)


# ---------------------------------------------------------------- the figure
B = "body"
loft(B, "hips", [(0, 0, 0.90), (0, 0, 1.00), (0, 0, 1.13)], [(0.17, 0.13), (0.20, 0.15), (0.155, 0.12)], "under", 16)
loft(B, "spine", [(0, 0, 1.08), (0, 0, 1.20), (0, 0, 1.30)], [(0.16, 0.12), (0.17, 0.125), (0.19, 0.14)], "plate", 16)
loft(B, "chest", [(0, 0, 1.24), (0, -0.01, 1.34), (0, -0.01, 1.44), (0, 0, 1.53), (0, 0, 1.56)],
     [(0.19, 0.14), (0.235, 0.175), (0.24, 0.17), (0.16, 0.12), (0.10, 0.09)], "plate", 18)
loft(B, "chest", [(0, 0, 1.525), (0, 0, 1.60)], [(0.125, 0.115), (0.115, 0.11)], "trim", 16)
loft(B, "hips", [(0, 0, 1.06), (0, 0, 1.105)], [(0.18, 0.14), (0.175, 0.138)], "trim", 16)
for x in (-0.10, 0, 0.10):  # chest ridges
    loft(B, "chest", [(x * 0.7, -0.150 + abs(x) * 0.25, 1.28), (x, -0.186 + abs(x) * 0.35, 1.37), (x * 0.6, -0.165 + abs(x) * 0.3, 1.48)], [0.010, 0.013, 0.008], "trim", 6)
# skirt plates and tabard
for i in range(8):
    a = math.radians(-157 + i * 45)
    c, n = math.sin(a), -math.cos(a)
    top, bot = Vector((c * 0.17, n * 0.135, 1.06)), Vector((c * 0.27, n * 0.22, 0.76))
    t = Vector((math.cos(a), math.sin(a), 0))
    piece(B, "hips", [top - t * 0.07, top + t * 0.07, bot + t * 0.095, bot + Vector((c, n, -1)) * 0.05, bot - t * 0.095], [(0, 1, 2, 3, 4)], "plate")
piece(B, "hips", [(-0.07, -0.165, 1.07), (0.07, -0.165, 1.07), (0.09, -0.27, 0.55), (0, -0.28, 0.48), (-0.09, -0.27, 0.55)], [(0, 1, 2, 3, 4)], "cloth")
# helm
loft(B, "head", [(0, 0, 1.55), (0, -0.01, 1.62), (0, -0.01, 1.72), (0, 0, 1.82), (0, 0.01, 1.88)], [(0.08, 0.09), (0.105, 0.125), (0.115, 0.135), (0.095, 0.115), (0.02, 0.03)], "plate", 16)
piece(B, "head", [(-0.095, -0.108, 1.735), (0, -0.158, 1.722), (0.095, -0.108, 1.735), (0.09, -0.112, 1.715), (0, -0.160, 1.700), (-0.09, -0.112, 1.715)], [(0, 1, 4, 5), (1, 2, 3, 4)], "glow")
loft(B, "head", [(0, -0.145, 1.62), (0, -0.165, 1.69)], [0.012, 0.008], "trim", 6)
for side, s in (("L", 1), ("R", -1)):
    for j in range(3):  # layered pauldrons
        z = 1.545 - 0.055 * j
        loft(B, f"arm{side}", [(0.17 * s, 0, z), (0.27 * s, 0, z + 0.012 - 0.012 * j), (0.345 * s, 0, z - 0.075)], [(0.10, 0.03), (0.115, 0.055), (0.085, 0.015)], "plate", 10, up=(0, 0, 1))
    loft(B, f"arm{side}", [(0.285 * s, -0.09, 1.565), (0.305 * s, 0, 1.58), (0.285 * s, 0.09, 1.565)], [0.010, 0.013, 0.010], "trim", 6)
    a0, a1 = Vector(BONES[f"arm{side}"][0]), Vector(BONES[f"arm{side}"][1])
    f0, f1 = Vector(BONES[f"fore{side}"][0]), Vector(BONES[f"fore{side}"][1])
    loft(B, f"arm{side}", [a0, a0.lerp(a1, 0.5), a1], [0.065, 0.066, 0.055], "under", 10)
    loft(B, f"fore{side}", [f0 + (f0 - f1) * 0.08, f0.lerp(f1, 0.25), f0.lerp(f1, 0.95)], [0.066, 0.076, 0.052], "plate", 10)
    loft(B, f"fore{side}", [f0.lerp(f1, 0.90), f0.lerp(f1, 0.99)], [0.060, 0.062], "trim", 10)
    loft(B, f"fore{side}", [f1, f1 + (f1 - f0) * 0.20, f1 + (f1 - f0) * 0.36], [0.046, 0.060, 0.034], "under", 8)
    spike(B, f"fore{side}", f0 + Vector((0.04 * s, 0.03, 0)), f0 + Vector((0.09 * s, 0.13, 0.07)), 0.032, "trim")
    t0, t1 = Vector(BONES[f"thigh{side}"][0]), Vector(BONES[f"thigh{side}"][1])
    k1 = Vector(BONES[f"shin{side}"][1])
    loft(B, f"thigh{side}", [t0, t0.lerp(t1, 0.4), t1], [0.105, 0.105, 0.070], "plate", 12)
    loft(B, f"shin{side}", [t1, t1.lerp(k1, 0.3), t1.lerp(k1, 0.8), k1], [0.068, 0.085, 0.060, 0.062], "plate", 12)
    loft(B, f"shin{side}", [t1 + Vector((0, -0.05, 0.08)), t1 + Vector((0, -0.095, 0)), t1 + Vector((0, -0.07, -0.10))], [0.02, 0.055, 0.012], "trim", 8)
    loft(B, f"foot{side}", [(0.14 * s, 0.07, 0.05), (0.14 * s, -0.02, 0.07), (0.14 * s, -0.14, 0.045), (0.14 * s, -0.25, 0.015)], [(0.045, 0.045), (0.058, 0.062), (0.052, 0.040), (0.008, 0.010)], "plate", 10, up=(0, 0, 1))


def cape(group, half_top, half_bottom, bottom):
    rows, cols = 9, 8
    verts, faces = [], []
    for r in range(rows):
        t = r / (rows - 1)
        for c in range(cols + 1):
            u = c / cols * 2 - 1
            w = half_top + (half_bottom - half_top) * t
            z = 1.53 + (bottom - 1.53) * t - (0.05 * (c % 2) if r == rows - 1 else 0)
            verts.append((u * w, 0.135 + 0.19 * t - 0.05 * u * u * (1 - t) + 0.025 * math.cos(u * 9) * t, z))
    for r in range(rows - 1):
        for c in range(cols):
            a = r * (cols + 1) + c
            faces.append((a, a + 1, a + cols + 2, a + cols + 1))

    def weight(co):
        t = max(0, min(1, (1.53 - co.z) / 1.4))
        return {"cape": 1.0} if t < 0.25 else {"cape": 1 - min(1, (t - 0.25) * 2), "capetip": min(1, (t - 0.25) * 2)} if t < 0.75 else {"capetip": 1.0}
    piece(group, weight, verts, faces, "cloth", True)


cape("knightcape", 0.20, 0.40, 0.25)
# helm horns for the knights
for s in (1, -1):
    loft("knighthelm", "head", [(0.09 * s, 0.02, 1.80), (0.17 * s, 0.05, 1.88), (0.18 * s, 0.09, 2.02)], [0.030, 0.022, 0.003], "trim", 8)

# ---------------------------------------------------------------- the king
K = "king"
cape(K, 0.30, 0.72, 0.03)
for i in range(9):  # crown
    a = math.radians(-160 + i * 40)
    h = 0.24 if i == 4 else 0.17 if i % 2 else 0.12
    base = Vector((math.sin(a) * 0.108, -math.cos(a) * 0.128, 1.80))
    spike(K, "head", base, base + Vector((math.sin(a) * 0.05, -math.cos(a) * 0.05, h)), 0.026, "trim")
loft(K, "head", [(0, 0, 1.785), (0, 0, 1.815)], [(0.120, 0.138), (0.118, 0.136)], "trim", 18)
loft(K, "head", [(0, -0.12, 1.63), (0, -0.16, 1.52), (0, -0.17, 1.38)], [(0.075, 0.03), (0.07, 0.03), (0.004, 0.004)], "steel", 8)
for s, side in ((1, "L"), (-1, "R")):
    for j in range(3):
        b = Vector((0.27 * s, -0.07 + 0.07 * j, 1.57))
        spike(K, f"arm{side}", b, b + Vector((0.15 * s, -0.05 + 0.05 * j, 0.20 - 0.03 * j)), 0.045, "plate")
    loft(K, "chest", [(0.07 * s, 0.10, 1.55), (0.22 * s, 0.17, 1.72), (0.34 * s, 0.20, 1.98)], [(0.05, 0.02), (0.06, 0.02), (0.003, 0.003)], "trim", 6)
loft(K, "chest", [(0, -0.195, 1.36), (0, -0.215, 1.42), (0, -0.195, 1.48)], [0.005, 0.034, 0.005], "glow", 6, smooth=False)

# ---------------------------------------------------------------- weapons, along the weapon bone
def grip(group, y0, y1, r=0.018):
    loft(group, "weapon", [(-0.41, y0, 0.90), (-0.41, y1, 0.90)], [r, r], "under", 8, up=(0, 0, 1))


grip("greatsword", 0.30, -0.12, 0.022)  # Ascalon
for s in (1, -1):
    loft("greatsword", "weapon", [(-0.41, -0.12, 0.90), (-0.41, -0.15, 0.90 + 0.14 * s), (-0.41, -0.26, 0.90 + 0.25 * s)], [0.034, 0.028, 0.003], "trim", 8, up=(1, 0, 0))
blade("greatsword", -0.12, -1.75, 0.075, 0.018)
loft("greatsword", "weapon", [(-0.41, -0.20, 0.90), (-0.41, -1.45, 0.90)], [(0.021, 0.020), (0.019, 0.006)], "glow", 6, up=(0, 0, 1))

grip("sword", 0.09, -0.06)
loft("sword", "weapon", [(-0.41, -0.06, 0.78), (-0.41, -0.07, 0.90), (-0.41, -0.06, 1.02)], [0.012, 0.024, 0.012], "trim", 8, up=(1, 0, 0))
blade("sword", -0.06, -1.05, 0.045, 0.014)

grip("spear", 1.0, -1.05, 0.020)
blade("spear", -1.02, -1.62, 0.060, 0.018, tip=0.30)
for s in (1, -1):
    loft("spear", "weapon", [(-0.41, -1.00, 0.90), (-0.41, -1.06, 0.90 + 0.10 * s), (-0.41, -1.24, 0.90 + 0.13 * s)], [0.030, 0.024, 0.003], "trim", 8, up=(1, 0, 0))

grip("axe", 0.55, -0.95, 0.022)
for s in (1, -1):
    verts, x = [], -0.41
    for y, z in ((-0.62, 0.02), (-0.52, 0.30), (-0.76, 0.37), (-1.02, 0.30), (-0.92, 0.02)):
        verts += [(x - (0.022 if z < 0.1 else 0.004), y, 0.90 + z * s), (x + (0.022 if z < 0.1 else 0.004), y, 0.90 + z * s)]
    faces = [tuple(range(0, 10, 2)), tuple(range(1, 10, 2))] + [(2 * i, 2 * i + 1, (2 * i + 3) % 10, (2 * i + 2) % 10) for i in range(5)]
    piece("axe", "weapon", verts, faces, "steel")
spike("axe", "weapon", (-0.41, -0.93, 0.90), (-0.41, -1.14, 0.90), 0.03, "trim")

# shield on the left forearm, facing out
sv = []
OUTLINE = [(0, 0.42), (0.17, 0.36), (0.23, 0.20), (0.21, -0.10), (0.12, -0.36), (0, -0.52)]
OUTLINE += [(-x, z) for x, z in OUTLINE[-2:0:-1]]
for dx, k in ((0.055, 1.0), (0.10, 0.86)):
    sv += [(0.40 + dx - abs(y) * 0.16, y * k, 1.05 + z * k) for y, z in OUTLINE]
n = len(OUTLINE)
piece("shield", "foreL", sv, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], "plate")
loft("shield", "foreL", [(0.51, 0, 1.36), (0.515, 0, 1.05), (0.51, 0, 0.66)], [0.012, 0.018, 0.010], "trim", 6)
loft("shield", "foreL", [(0.505, -0.15, 1.17), (0.515, 0, 1.17), (0.505, 0.15, 1.17)], [0.010, 0.016, 0.010], "trim", 6, up=(0, 0, 1))

for name, obs in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    ob.parent = rig
    ob.modifiers.new("rig", "ARMATURE").object = rig

# ---------------------------------------------------------------- poses
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
for pb in rig.pose.bones:
    pb.rotation_mode = "QUATERNION"


def aim(name, d):
    """Point a pose bone along d (armature space), keeping its roll as close to rest as possible."""
    pb = rig.pose.bones[name]
    rest = pb.bone.matrix_local.to_3x3()
    parent = pb.parent
    carried = (parent.matrix.to_3x3() @ parent.bone.matrix_local.to_3x3().inverted() @ rest) if parent else rest
    rot = (carried @ Vector((0, 1, 0))).rotation_difference(Vector(d).normalized()).to_matrix()
    pb.matrix = Matrix.Translation(pb.matrix.translation.copy()) @ (rot @ carried).to_4x4()
    bpy.context.view_layer.update()


STAND = {
    "legL": [(0.16, -0.10, -1), (0.06, 0.10, -1)], "legR": [(-0.18, 0.10, -1), (-0.06, 0.12, -1)],
    "spine": (0, 0, 1), "chest": (0, 0, 1), "head": (0, -0.03, 1),
    "armL": [(0.40, 0.05, -1), (0.15, -0.25, -1)], "armR": [(-0.45, 0, -1), (-0.20, -0.50, -1)],
    "weapon": (-0.18, -0.65, -0.75),
}
LUNGE = {"legL": [(0.20, -0.85, -0.75), (0.02, 0.10, -1)], "legR": [(-0.30, 0.65, -0.75), (-0.10, 0.75, -0.65)]}
WIDE = {"legL": [(0.42, -0.20, -1), (0.12, 0.18, -1)], "legR": [(-0.42, 0.10, -1), (-0.12, 0.20, -1)]}
POSES = {
    "idle": {},
    # weapon straight up
    "raise": {**WIDE, "chest": (0, 0.10, 1), "head": (0, 0.12, 1), "armR": [(-0.45, -0.15, 1), (-0.05, -0.20, 1)], "weapon": (0.05, -0.12, 1),
              "armL": [(0.60, 0.10, -0.9), (0.50, -0.20, -0.9)]},
    # Ascalon's Mercy: sword drawn back over the right shoulder
    "mercy": {**WIDE, "spine": (-0.06, 0.04, 1), "chest": (-0.10, 0.06, 1), "armR": [(-0.85, 0.25, 0.45), (-0.10, -0.15, 1)], "weapon": (-0.35, 0.75, 0.75),
              "armL": [(0.55, -0.70, 0.15), (-0.25, -1, 0.15)]},
    # and cut through
    "swing": {**LUNGE, "spine": (0, -0.22, 1), "chest": (0.05, -0.30, 1), "armR": [(-0.10, -1, -0.10), (0.30, -1, -0.15)], "weapon": (0.35, -1, -0.12),
              "armL": [(0.80, 0.30, -0.6), (0.60, 0.30, -0.9)]},
    # dragoon, coiled and aiming down the line
    "crouch": {"legL": [(0.35, -0.95, -0.45), (0.05, 0.40, -1)], "legR": [(-0.45, 0.35, -0.85), (-0.15, 0.95, -0.40)],
               "spine": (0, -0.45, 1), "chest": (0, -0.55, 1), "head": (0, -0.15, 1),
               "armR": [(-0.45, 0.70, -0.5), (-0.10, -0.30, -1)], "weapon": (0.06, -1, 0.02), "armL": [(0.50, -0.85, -0.45), (-0.10, -1, 0.10)]},
    "dash": {**LUNGE, "spine": (0, -0.55, 1), "chest": (0, -0.75, 1), "head": (0, -0.30, 1),
             "armR": [(-0.25, -0.75, -0.35), (0.05, -1, 0.05)], "weapon": (0.02, -1, 0.0), "armL": [(0.60, 0.60, -0.4), (0.40, 0.70, -0.5)]},
    # weapon buried in the floor
    "slam": {**WIDE, "spine": (0, -0.55, 1), "chest": (0, -0.90, 0.8), "head": (0, -0.55, 1),
             "armR": [(-0.20, -0.75, -0.75), (0.10, -0.55, -1)], "weapon": (0.02, -0.70, -0.75), "armL": [(0.25, -0.75, -0.75), (-0.20, -0.55, -1)]},
    # shield forward, sword levelled over it
    "guard": {**LUNGE, "legL": [(0.22, -0.60, -0.9), (0.03, 0.15, -1)], "legR": [(-0.28, 0.40, -0.9), (-0.10, 0.50, -0.85)],
              "spine": (0, -0.12, 1), "chest": (0, -0.15, 1), "armL": [(0.45, -0.95, 0.05), (-0.45, -0.30, -1)],
              "armR": [(-0.80, 0.25, 0.10), (-0.15, -0.45, 0.75)], "weapon": (0.15, -1, 0.05)},
    # landed on the spear
    "land": {"legL": [(0.45, -0.85, -0.55), (0.10, 0.35, -1)], "legR": [(-0.50, 0.15, -0.85), (-0.15, 0.95, -0.35)],
             "spine": (0, -0.35, 1), "chest": (0, -0.55, 1), "head": (0, -0.65, 1),
             "armR": [(-0.35, -0.75, 0.10), (0.15, -0.85, 0.25)], "weapon": (0.05, -0.15, -1), "armL": [(0.85, 0.20, 0.1), (0.75, 0.10, 0.4)]},
}


def apply_pose(pose, phase):
    p = {**STAND, **pose}
    sway, drift = math.sin(phase), math.sin(phase + 0.9)
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()

    def foot_z(side):
        a, b = (Vector(d).normalized() for d in p[f"leg{side}"])
        return a.z * 0.44 + b.z * 0.42
    drop = 0.858 + min(foot_z("L"), foot_z("R"))
    rig.pose.bones["hips"].location = (0, 0.008 * sway - drop, 0)  # bone space: y runs up the hips
    bpy.context.view_layer.update()

    def nudge(d, amt):
        n = Vector(d).normalized()
        return (n.x + amt * 0.5 * sway, n.y + amt * 0.4 * drift, n.z + amt * drift)

    aim("spine", nudge(p["spine"], 0.010))
    aim("chest", nudge(p["chest"], 0.014))
    aim("head", p["head"])
    for side in "LR":
        aim(f"arm{side}", nudge(p[f"arm{side}"][0], 0.020))
        aim(f"fore{side}", nudge(p[f"arm{side}"][1], 0.030))
        aim(f"thigh{side}", p[f"leg{side}"][0])
        aim(f"shin{side}", p[f"leg{side}"][1])
        aim(f"foot{side}", (0, -0.95, -0.30))
    aim("weapon", p["weapon"])
    lean = max(0, -Vector(p["chest"]).normalized().y)
    aim("cape", (0.02 * sway, 0.16 + 0.6 * lean + 0.03 * drift, -1))
    aim("capetip", (0.05 * drift, 0.24 + 0.7 * lean + 0.06 * sway, -1))


FRAMES = 60
rig.animation_data_create()
for name, pose in POSES.items():
    act = bpy.data.actions.new(name)
    rig.animation_data.action = act
    prev = {}
    for f in range(0, FRAMES + 1, 10):
        apply_pose(pose, 2 * math.pi * f / FRAMES)
        for pb in rig.pose.bones:
            q = pb.rotation_quaternion.copy()
            if pb.name in prev and prev[pb.name].dot(q) < 0:
                q.negate()
            pb.rotation_quaternion = q
            prev[pb.name] = q
            pb.keyframe_insert("rotation_quaternion", frame=f)
            if pb.name == "hips":
                pb.keyframe_insert("location", frame=f)
    act.use_fake_user = True
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, act)
    track.mute = True
rig.animation_data.action = None
bpy.ops.object.mode_set(mode="OBJECT")

# ---------------------------------------------------------------- output
bpy.ops.export_scene.gltf(
    filepath=os.path.abspath(OUT), export_format="GLB", export_animations=True, export_animation_mode="NLA_TRACKS",
    export_yup=True, export_skins=True, export_def_bones=False, export_force_sampling=True, export_frame_step=5,
)
tris = sum(len(p.vertices) - 2 for o in scene.objects if o.type == "MESH" for p in o.data.polygons)
print(f"knights.glb: {tris} triangles, {os.path.getsize(OUT) / 1e6:.2f} MB, {len(POSES)} animations, pieces: {', '.join(groups)}")

if "--blend" in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(sys.argv[sys.argv.index("--blend") + 1]))
