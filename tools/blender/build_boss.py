"""Builds client/assets/boss.glb: Wicked Thunder, rigged, with one looping pose per tell.

    pip install bpy        (or run inside Blender: blender -b -P tools/blender/build_boss.py)
    python tools/blender/build_boss.py [--blend out.blend]

Units are metres at human scale and she faces -Y, which becomes +Z in glTF. The client scales her up.
"""
import math
import os
import random
import sys

import bpy
import bmesh  # needs bpy loaded first
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "client", "assets", "boss.glb")
random.seed(4)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30


# ---------------------------------------------------------------- materials
def material(name, color, metallic=0.0, rough=0.6, emit=None, strength=0.0, alpha=1.0, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    m.use_backface_culling = not double
    return m


M = {
    "skin": material("skin", (0.62, 0.47, 0.50), rough=0.55),
    "suit": material("suit", (0.022, 0.018, 0.035), metallic=0.25, rough=0.38),
    "plate": material("plate", (0.07, 0.055, 0.11), metallic=0.85, rough=0.3),
    "gold": material("gold", (0.85, 0.52, 0.16), metallic=1.0, rough=0.28),
    "hair": material("hair", (0.93, 0.72, 0.26), rough=0.42, emit=(0.9, 0.55, 0.12), strength=0.12),
    "cloth": material("cloth", (0.16, 0.02, 0.13), rough=0.7, double=True),
    "glow": material("glow", (0.5, 0.1, 0.8), emit=(0.72, 0.22, 1.0), strength=3.0),
    "lips": material("lips", (0.32, 0.03, 0.12), rough=0.35),
    "wing": material("wing", (0.35, 0.08, 0.75), emit=(0.55, 0.16, 1.0), strength=1.6, alpha=0.5, double=True),
}

# ---------------------------------------------------------------- skeleton
BONES = {  # name: (head, tail, parent)
    "hips": ((0, 0, 0.98), (0, 0, 1.10), None),
    "spine": ((0, 0, 1.10), (0, 0.005, 1.27), "hips"),
    "chest": ((0, 0.005, 1.27), (0, 0.01, 1.50), "spine"),
    "neck": ((0, 0.01, 1.50), (0, -0.005, 1.60), "chest"),
    "head": ((0, -0.005, 1.60), (0, -0.005, 1.84), "neck"),
    "hair": ((0, 0.09, 1.72), (0, 0.17, 1.30), "head"),
    "hairtip": ((0, 0.17, 1.30), (0, 0.24, 0.85), "hair"),
    "coat": ((0, 0.08, 1.02), (0, 0.26, 0.25), "hips"),
}
for side, s in (("L", 1), ("R", -1)):
    BONES.update({
        f"clav{side}": ((0.03 * s, 0.01, 1.46), (0.155 * s, 0.015, 1.455), "chest"),
        f"arm{side}": ((0.155 * s, 0.015, 1.455), (0.335 * s, 0.02, 1.235), f"clav{side}"),
        f"fore{side}": ((0.335 * s, 0.02, 1.235), (0.51 * s, -0.01, 1.03), f"arm{side}"),
        f"hand{side}": ((0.51 * s, -0.01, 1.03), (0.60 * s, -0.03, 0.91), f"fore{side}"),
        f"thigh{side}": ((0.092 * s, 0, 0.95), (0.105 * s, -0.012, 0.52), "hips"),
        f"shin{side}": ((0.105 * s, -0.012, 0.52), (0.112 * s, 0.02, 0.12), f"thigh{side}"),
        f"foot{side}": ((0.112 * s, 0.02, 0.12), (0.118 * s, -0.13, 0.025), f"shin{side}"),
        f"wing{side}": ((0.05 * s, 0.13, 1.38), (0.25 * s, 0.22, 1.50), "chest"),
    })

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
parts = []


def new_obj(name, verts, faces, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    if mat:
        me.materials.append(M[mat])
    for p in me.polygons:
        p.use_smooth = smooth
    return ob


def tube(name, pts, radii, mat, segs=10, up=(0, 1, 0), smooth=True, power=2.0):
    """Loft along pts. Each radius is r or (across, along-up). power > 2 squares the section off."""
    pts = [Vector(p) for p in pts]
    up = Vector(up)
    verts, faces = [], []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = d.cross(up)
        side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
        u = side.cross(d).normalized()
        r = radii[i]
        ra, rb = r if isinstance(r, tuple) else (r, r)
        for k in range(segs):
            a = 2 * math.pi * k / segs
            c, n = math.cos(a), math.sin(a)
            c = math.copysign(abs(c) ** (2 / power), c)
            n = math.copysign(abs(n) ** (2 / power), n)
            verts.append(p + side * (c * ra) + u * (n * rb))
    for i in range(len(pts) - 1):
        for k in range(segs):
            a, b = i * segs + k, i * segs + (k + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    faces.append(tuple(range(segs))[::-1])
    faces.append(tuple(range((len(pts) - 1) * segs, len(pts) * segs)))
    ob = new_obj(name, verts, faces, mat, smooth)
    fix_normals(ob)
    return ob


def fix_normals(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


def ball(name, at, r, mat, scale=(1, 1, 1), segs=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=max(6, segs // 2), radius=r, location=at)
    ob = bpy.context.object
    ob.name = name
    ob.scale = scale
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if mat:
        ob.data.materials.append(M[mat])
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def bind(ob, weight):
    """weight: a bone name, or a function from a vertex position to {bone: weight}."""
    for v in ob.data.vertices:
        w = {weight: 1.0} if isinstance(weight, str) else weight(v.co)
        for bone, val in w.items():
            g = ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)
            g.add([v.index], val, "REPLACE")
    parts.append(ob)
    return ob


def lerp(a, b, t):
    return Vector(a) + (Vector(b) - Vector(a)) * t


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n):
        t = i / (n - 1)
        a, b, c = lerp(p0, p1, t), lerp(p1, p2, t), lerp(p2, p3, t)
        d, e = lerp(a, b, t), lerp(b, c, t)
        out.append(lerp(d, e, t))
    return out


# ---------------------------------------------------------------- body, one fused skin
body = [
    tube("torso", [(0, 0.012, 0.88), (0, 0.012, 0.94), (0, 0.008, 1.00), (0, 0.0, 1.07), (0, -0.002, 1.14), (0, 0.0, 1.20),
                   (0, 0.0, 1.28), (0, 0.0, 1.35), (0, 0.008, 1.42), (0, 0.014, 1.47), (0, 0.014, 1.505)],
         [(0.115, 0.085), (0.165, 0.112), (0.172, 0.115), (0.142, 0.095), (0.112, 0.078), (0.112, 0.078),
          (0.135, 0.092), (0.152, 0.098), (0.155, 0.085), (0.115, 0.065), (0.055, 0.05)], None, 24),
    ball("bustL", (0.070, -0.075, 1.345), 0.070, None, (1, 0.95, 1.0)),
    ball("bustR", (-0.070, -0.075, 1.345), 0.070, None, (1, 0.95, 1.0)),
    tube("neckm", [(0, 0.014, 1.46), (0, 0.006, 1.53), (0, -0.002, 1.62)], [0.058, 0.045, 0.047], None, 16),
    ball("skull", (0, 0.004, 1.735), 0.098, None, (0.86, 1.03, 1.12), 24),
    tube("jaw", [(0, -0.02, 1.72), (0, -0.034, 1.672), (0, -0.05, 1.632), (0, -0.058, 1.612)],
         [(0.076, 0.072), (0.066, 0.062), (0.044, 0.042), (0.020, 0.020)], None, 18),
    tube("nose", [(0, -0.086, 1.735), (0, -0.103, 1.698), (0, -0.090, 1.688)], [0.008, 0.0105, 0.012], None, 8),
]
for side, s in (("L", 1), ("R", -1)):
    body += [
        ball("glute" + side, (0.075 * s, 0.055, 0.935), 0.095, None),
        ball("delt" + side, (0.152 * s, 0.014, 1.452), 0.053, None),
        tube("armm" + side, [(0.145 * s, 0.015, 1.465), (0.20 * s, 0.016, 1.40), (0.27 * s, 0.018, 1.315), (0.335 * s, 0.02, 1.235),
                             (0.39 * s, 0.012, 1.17), (0.46 * s, -0.002, 1.088), (0.51 * s, -0.01, 1.03)],
             [0.044, 0.047, 0.041, 0.034, 0.039, 0.031, 0.024], None, 14),
        tube("legm" + side, [(0.082 * s, 0.006, 0.95), (0.098 * s, 0.0, 0.84), (0.104 * s, -0.008, 0.68), (0.105 * s, -0.012, 0.54),
                             (0.107 * s, -0.004, 0.46), (0.110 * s, 0.018, 0.36), (0.112 * s, 0.018, 0.22), (0.112 * s, 0.02, 0.10)],
             [0.098, 0.092, 0.074, 0.053, 0.050, 0.057, 0.040, 0.034], None, 16),
        tube("footm" + side, [(0.112 * s, 0.035, 0.115), (0.113 * s, 0.0, 0.10), (0.116 * s, -0.06, 0.055), (0.118 * s, -0.115, 0.027), (0.118 * s, -0.155, 0.02)],
             [(0.034, 0.036), (0.036, 0.040), (0.038, 0.028), (0.036, 0.020), (0.012, 0.010)], None, 12, up=(0, 0, 1)),
    ]
bpy.ops.object.select_all(action="DESELECT")
for o in body:
    o.select_set(True)
bpy.context.view_layer.objects.active = body[0]
bpy.ops.object.join()
skin = bpy.context.object
skin.name = "body"
mod = skin.modifiers.new("remesh", "REMESH")
mod.mode, mod.voxel_size, mod.use_smooth_shade = "VOXEL", 0.0085, True
sm = skin.modifiers.new("smooth", "SMOOTH")
sm.factor, sm.iterations = 0.5, 5
dec = skin.modifiers.new("dec", "DECIMATE")
dec.ratio = 0.35
for mname in ("remesh", "smooth", "dec"):
    bpy.ops.object.modifier_apply(modifier=mname)

bm = bmesh.new()
bm.from_mesh(skin.data)
for z in (0.13, 1.515):  # clean edges where the material changes
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, z), plane_no=(0, 0, 1))
bm.to_mesh(skin.data)
bm.free()
for mname in ("suit", "skin", "plate"):
    skin.data.materials.append(M[mname])
for p in skin.data.polygons:
    p.use_smooth = True
    p.material_index = 1 if p.center.z > 1.515 else 2 if p.center.z < 0.13 else 0

bpy.ops.object.select_all(action="DESELECT")
skin.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
non_deform = [b for b in arm_data.bones if b.name in ("hair", "hairtip", "coat", "wingL", "wingR")]
for b in non_deform:
    b.use_deform = False
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
for b in non_deform:
    b.use_deform = True
missing = [v.index for v in skin.data.vertices if not v.groups]
assert not missing, f"{len(missing)} body vertices got no weights"
parts.append(skin)


# ---------------------------------------------------------------- mask, horns, hair
def head_shell(name, z0, z1, a0, a1, r, mat, thick=0.006):
    """A band wrapped round the face, for the mask."""
    verts, faces, n = [], [], 18
    for j, z in enumerate((z0, z1)):
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n)
            taper = 1 - 0.10 * abs(math.sin(a)) * (1 if j else 0)
            zz = z + (0.030 * abs(math.sin(a)) if j else 0.018 * abs(math.sin(a)))
            verts.append((math.sin(a) * r * 0.90 * taper, 0.002 - math.cos(a) * r * 1.09 * taper, zz))
    for i in range(n):
        faces.append((i, i + 1, i + n + 2, i + n + 1))
    ob = new_obj(name, verts, faces, mat)
    so = ob.modifiers.new("s", "SOLIDIFY")
    so.thickness, so.offset = thick, 1
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier="s")
    fix_normals(ob)
    return ob


bind(head_shell("mask", 1.704, 1.762, -84, 84, 0.099, "plate"), "head")
bind(head_shell("visor", 1.724, 1.736, -48, 48, 0.1055, "glow", 0.003), "head")
bind(head_shell("maskrim", 1.760, 1.768, -84, 84, 0.1005, "gold", 0.007), "head")
for z, r, dy in ((1.6575, 0.0042, 0.0), (1.6505, 0.0055, 0.001)):  # lips
    lip = [(x, -0.0985 + dy + abs(x) * 0.42, z + (0.0015 if z > 1.655 else 0.002) * (abs(x) / 0.02)) for x in (-0.021, -0.012, -0.004, 0.004, 0.012, 0.021)]
    bind(tube("lip", lip, [0.0008, r * 0.8, r, r, r * 0.8, 0.0008], "lips", 8, up=(0, 0, 1)), "head")
for s in (1, -1):
    pts = bezier((0.062 * s, -0.030, 1.81), (0.15 * s, -0.06, 1.87), (0.21 * s, 0.05, 1.96), (0.15 * s, 0.12, 2.12), 14)
    bind(tube("horn", pts, [0.026 * (1 - (i / 13) ** 1.3) + 0.002 for i in range(14)], "plate", 10), "head")
    ring = [pts[3], lerp(pts[3], pts[4], 0.5)]
    bind(tube("hornring", ring, [0.028, 0.027], "gold", 12), "head")
    bind(tube("horntip", pts[9:], [0.0125 * (1 - i / 4) + 0.003 for i in range(5)], "glow", 8), "head")


def hair_weight(co):
    if co.z > 1.62:
        t = min(1, (co.z - 1.62) / 0.12)
        return {"head": t, "hair": 1 - t}
    t = max(0, min(1, (1.40 - co.z) / 0.30))
    return {"hair": 1 - t, "hairtip": t}


cap = ball("haircap", (0, 0.018, 1.755), 0.108, "hair", (0.90, 1.04, 1.06), 20)
bm = bmesh.new()
bm.from_mesh(cap.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.045 + max(0, v.co.z - 1.80) * -1.1 or v.co.z < 1.68], context="VERTS")
bm.to_mesh(cap.data)
bm.free()
cap.data.materials[0] = M["hair"]
bind(cap, "head")

LOCKS = 46
for i in range(LOCKS):
    a = math.radians(-118 + 236 * i / (LOCKS - 1) + random.uniform(-4, 4))
    layer = i % 3
    sx, sy = math.sin(a), math.cos(a)
    root = Vector((sx * 0.088, 0.02 + sy * 0.10, 1.80 - 0.05 * layer + 0.02 * sy))
    front = max(0, -sy)
    length = random.uniform(0.62, 1.0) * (1 - 0.35 * front)
    flare = random.uniform(0.10, 0.30)
    end = root + Vector((sx * (0.16 + flare), 0.16 + 0.22 * max(0, sy) + flare * 0.5, -length))
    c1 = root + Vector((sx * 0.07, 0.03 + sy * 0.09, -0.06))
    c2 = root + Vector((sx * (0.02 + flare * 0.4), 0.09 + sy * 0.06, -length * 0.62))
    pts = bezier(root, c1, c2, end, 12)
    for k, p in enumerate(pts):
        t = k / 11
        p += Vector((math.sin(t * 7 + i) * 0.022 * t, math.cos(t * 6 + i * 2) * 0.016 * t, 0))
        if t < 0.35:  # keep the roots outside the skull
            d = Vector((p.x, p.y - 0.01, 0))
            if d.length < 0.093 and p.z > 1.62:
                d = d.normalized() * 0.097
                p.x, p.y = d.x, d.y + 0.01
    w = random.uniform(0.018, 0.028)
    prof = [w * (0.55 + 1.0 * math.sin(math.pi * min(1, 0.12 + t * 0.62))) * (1 - t ** 3) + 0.0015 for t in (k / 11 for k in range(12))]
    bind(tube("lock", pts, [(r, r * 0.42) for r in prof], "hair", 6, up=(sx, sy, 0.05)), hair_weight)
for s in (1, -1):  # swept fringe
    for j in range(5):
        r0 = Vector((0.012 * s * (j - 0.6), -0.062 + 0.012 * j, 1.862 - 0.004 * j))
        e = Vector(((0.108 + 0.012 * j) * s, -0.072 + 0.022 * j, 1.60 - 0.05 * j))
        pts = bezier(r0, r0 + Vector((0.045 * s, -0.052, 0.012)), e + Vector((0.006 * s, -0.03, 0.12)), e, 10)
        bind(tube("fringe", pts, [(0.016 * math.sin(math.pi * (0.2 + 0.78 * k / 9)) + 0.0015, 0.006) for k in range(10)], "hair", 6, up=(s * 0.7, -0.7, 0.2)), "head")

# ---------------------------------------------------------------- costume
bind(tube("collar", [(0, 0.012, 1.525), (0, 0.010, 1.555)], [(0.060, 0.060), (0.057, 0.057)], "plate", 20), "neck")
bind(tube("collarglow", [(0, 0.011, 1.537), (0, 0.011, 1.543)], [0.0605, 0.0605], "glow", 20), "neck")
bind(tube("belt", [(0, 0.004, 1.035), (0, 0.002, 1.062)], [(0.168, 0.115), (0.158, 0.108)], "gold", 24), "hips")
bind(ball("buckle", (0, -0.113, 1.045), 0.030, "glow", (1, 0.45, 1.25), 12), "hips")


def spine_blend(co):
    t = max(0, min(1, (co.z - 1.16) / 0.12))
    return {"spine": 1 - t, "chest": t}


for x in (-0.052, 0, 0.052):  # corset seams
    pts = [(x * 1.15, -0.106 + abs(x) * 0.18, 1.075), (x * 0.9, -0.088 + abs(x) * 0.16, 1.15), (x * 0.95, -0.092 + abs(x) * 0.16, 1.22), (x * 1.3, -0.120 + abs(x) * 0.35, 1.275)]
    bind(tube("seam", pts, [0.0035] * 4, "glow", 6), spine_blend)
bind(ball("core", (0, -0.112, 1.405), 0.020, "glow", (1, 0.5, 1.5), 10), "chest")

for side, s in (("L", 1), ("R", -1)):
    for j in range(3):  # layered shoulder blades
        base = Vector(((0.135 + 0.018 * j) * s, 0.012, 1.500 - 0.030 * j))
        tip = base + Vector(((0.185 - 0.035 * j) * s, 0.05, 0.105 - 0.075 * j))
        pts = [lerp(base, tip, k / 5) + Vector((0, 0, 0.032 * math.sin(math.pi * k / 5))) for k in range(6)]
        bind(tube("pauldron", pts, [(0.060, 0.013), (0.066, 0.017), (0.056, 0.016), (0.040, 0.012), (0.022, 0.008), (0.002, 0.002)], "plate", 10, up=(0, 0, 1)), f"clav{side}")
        edge = [p + Vector((0, -0.002, 0.016)) for p in pts[1:]]
        bind(tube("pauldronrim", edge, [0.0055, 0.0055, 0.005, 0.004, 0.002], "gold", 6), f"clav{side}")
    # clawed gauntlets, oversized so the arms read from across the arena
    e, w = Vector(BONES[f"fore{side}"][0]), Vector(BONES[f"fore{side}"][1])
    g = [lerp(e, w, t) for t in (0.12, 0.3, 0.55, 0.8, 1.0)]
    bind(tube("gauntlet", g, [0.052, 0.055, 0.050, 0.044, 0.050], "plate", 8, smooth=False), f"fore{side}")
    bind(tube("gauntletglow", [lerp(e, w, 0.70), lerp(e, w, 0.75)], [0.0515, 0.0515], "glow", 8, smooth=False), f"fore{side}")
    bind(tube("gauntletrim", [lerp(e, w, 0.10), lerp(e, w, 0.15)], [0.057, 0.058], "gold", 8, smooth=False), f"fore{side}")
    fin = [lerp(e, w, 0.45) + Vector((0.03 * s, 0.03, 0.02)), lerp(e, w, 0.2) + Vector((0.085 * s, 0.07, 0.06)), e + Vector((0.12 * s, 0.13, 0.16))]
    bind(tube("elbowfin", fin, [(0.022, 0.010), (0.018, 0.008), (0.002, 0.002)], "plate", 6), f"fore{side}")
    hd = (Vector(BONES[f"hand{side}"][1]) - w).normalized()
    across = hd.cross(Vector((0, 1, 0))).normalized()
    palm_n = hd.cross(across).normalized()
    bind(tube("palm", [w - hd * 0.01, w + hd * 0.03, w + hd * 0.075], [(0.034, 0.024), (0.044, 0.024), (0.040, 0.018)], "plate", 8, up=palm_n), f"hand{side}")
    for f in range(4):
        off = across * (-0.030 + 0.020 * f)
        b0 = w + hd * 0.070 + off
        ln = (0.085, 0.10, 0.098, 0.080)[f]
        spread = across * (-0.024 + 0.016 * f)
        curl = Vector((0, -1, 0)) * 0.028
        pts = [b0, b0 + hd * ln * 0.45 + spread * 0.5, b0 + hd * ln * 0.8 + spread + curl * 0.4, b0 + hd * ln * 1.25 + spread * 1.2 + curl]
        bind(tube("finger", pts, [0.0105, 0.0100, 0.0085, 0.001], "plate", 6), f"hand{side}")
        bind(tube("claw", pts[2:], [0.0090, 0.001], "glow", 6), f"hand{side}")
    t0 = w + hd * 0.02 - across * 0.030
    bind(tube("thumb", [t0, t0 + hd * 0.035 - across * 0.030 - Vector((0, 0.015, 0)), t0 + hd * 0.085 - across * 0.036 - Vector((0, 0.035, 0))], [0.012, 0.010, 0.001], "plate", 6), f"hand{side}")
    # boots
    bind(tube("bootcuff", [(0.103 * s, -0.006, 0.665), (0.103 * s, -0.007, 0.70)], [0.078, 0.082], "gold", 18), f"thigh{side}")
    bind(tube("knee", [(0.105 * s, -0.062, 0.62), (0.105 * s, -0.078, 0.53), (0.106 * s, -0.060, 0.42)], [(0.012, 0.006), (0.036, 0.018), (0.004, 0.004)], "plate", 8, up=(0, -1, 0)), f"shin{side}")
    bind(tube("shinglow", [(0.109 * s, -0.047, 0.40), (0.112 * s, -0.035, 0.30), (0.112 * s, -0.021, 0.17)], [0.005, 0.005, 0.003], "glow", 6), f"shin{side}")
    bind(tube("heel", [(0.112 * s, 0.062, 0.095), (0.112 * s, 0.070, 0.0)], [0.014, 0.006], "gold", 8), f"foot{side}")


# coat tails: strips from the belt, open at the front
def coat_weight(side):
    def f(co):
        t = max(0, min(1, (1.0 - co.z) / 0.35))
        leg = max(0, 0.45 * (abs(co.x) - 0.10) / 0.2) * t
        leg = min(0.45, leg)
        return {"hips": 1 - t, "coat": t - leg, f"thigh{side}": leg}
    return f


for i in range(9):
    a = math.radians(-112 + 224 * i / 8)
    sx, sy = math.sin(a), math.cos(a)
    ln = 0.92 if i % 2 == 0 else 0.76
    ln *= 1 - 0.22 * max(0, -sy)
    n = 9
    verts, faces = [], []
    for k in range(n):
        t = k / (n - 1)
        r = 0.02 + 0.30 * t ** 1.15
        z = 1.05 - ln * t
        cx, cy = sx * (0.158 + r), 0.004 + sy * (0.108 + r)
        wdt = 0.072 + 0.060 * math.sin(math.pi * min(1, t * 0.9)) if t < 0.999 else 0.004
        tx, ty = sy, -sx
        fold = 0.014 * math.sin(t * 5 + i * 1.7)
        for q in (-1, 0, 1):
            verts.append((cx + tx * wdt * q + sx * (fold - 0.012 * abs(q)), cy + ty * wdt * q + sy * (fold - 0.012 * abs(q)), z + (0.02 if q == 0 else 0)))
    for k in range(n - 1):
        for q in range(2):
            b = k * 3 + q
            faces.append((b, b + 1, b + 4, b + 3))
    strip = new_obj("coat", verts, faces, "cloth" if i % 2 else "suit")
    so = strip.modifiers.new("s", "SOLIDIFY")
    so.thickness = 0.006
    bpy.context.view_layer.objects.active = strip
    bpy.ops.object.modifier_apply(modifier="s")
    fix_normals(strip)
    side = "L" if sx > 0 else "R"
    bind(strip, coat_weight(side))
    if i % 2 == 0:
        rim = [Vector(verts[k * 3 + 1]) + Vector((sx, sy, 0)) * 0.006 for k in range(1, n)]
        bind(tube("coatrim", rim, [0.0045] * (n - 1), "gold", 5), coat_weight(side))

# fuse everything that bends into a single skinned mesh
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = skin
bpy.ops.object.join()
boss = bpy.context.object
boss.name = "boss"
boss.data.validate()
if not any(m.type == "ARMATURE" for m in boss.modifiers):
    boss.modifiers.new("rig", "ARMATURE").object = rig

# ---------------------------------------------------------------- wings, rigid pieces on their own bones
for side, s in (("L", 1), ("R", -1)):
    root = Vector(BONES[f"wing{side}"][0])
    verts, faces, spars = [], [], []
    tips = [(1.30, 0.34, 1.10), (1.62, 0.44, 0.62), (1.60, 0.50, 0.10), (1.28, 0.50, -0.38), (0.80, 0.42, -0.74)]
    for i, (x, y, z) in enumerate(tips):
        tip = root + Vector((x * s, y, z))
        pts = bezier(root, root + Vector((0.30 * s, 0.16, 0.30 - 0.10 * i)), lerp(root, tip, 0.65) + Vector((0, 0.05, 0.16 - 0.03 * i)), tip, 10)
        spars.append(pts)
    pieces = []
    for i, pts in enumerate(spars):
        pieces.append(tube("spar", pts, [0.024 * (1 - 0.88 * k / 9) for k in range(10)], "plate", 6, smooth=False))
        glow = [p + Vector((0, -0.014, 0)) for p in pts[1:]]
        pieces.append(tube("sparglow", glow, [0.009 * (1 - 0.7 * k / 8) for k in range(9)], "glow", 5))
        # ragged energy feather hanging off each spar
        fv, ff = [], []
        nxt = spars[i + 1] if i + 1 < len(spars) else [p + Vector((-0.10 * s * (k / 9), 0.0, -0.26 * (k / 9))) for k, p in enumerate(pts)]
        for k in range(10):
            t = k / 9
            cut = (0.86 - 0.42 * t) if k % 2 == 0 else (0.60 - 0.34 * t)
            fv += [pts[k], lerp(pts[k], nxt[max(0, k - 1)], cut)]
        for k in range(9):
            ff.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
        pieces.append(new_obj("feather", fv, ff, "wing", False))
    bpy.ops.object.select_all(action="DESELECT")
    for p in pieces:
        p.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    wing = bpy.context.object
    wing.name = f"wingmesh{side}"
    bone = arm_data.bones[f"wing{side}"]
    wing.data.transform((rig.matrix_world @ bone.matrix_local @ Matrix.Translation((0, bone.length, 0))).inverted())
    wing.parent, wing.parent_type, wing.parent_bone = rig, "BONE", f"wing{side}"

# ---------------------------------------------------------------- poses
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
for pb in rig.pose.bones:
    pb.rotation_mode = "QUATERNION"
ORDER = list(BONES)


def aim(pb, d):
    """Point a pose bone along d (armature space), keeping its roll as close to rest as possible."""
    rest = pb.bone.matrix_local.to_3x3()
    parent = pb.parent
    carried = (parent.matrix.to_3x3() @ parent.bone.matrix_local.to_3x3().inverted() @ rest) if parent else rest
    cur = carried @ Vector((0, 1, 0))
    rot = cur.rotation_difference(Vector(d).normalized()).to_matrix()
    head = pb.matrix.translation.copy()
    pb.matrix = Matrix.Translation(head) @ (rot @ carried).to_4x4()
    bpy.context.view_layer.update()


UP = (0, 0, 1)
STAND = {
    "legL": [(0.10, -0.05, -1), (0.05, 0.10, -1)], "legR": [(-0.13, 0.06, -1), (-0.05, 0.10, -1)],
    "spine": (0, -0.03, 1), "chest": (0, 0.02, 1), "head": (0, -0.05, 1),
    "armL": [(0.55, 0.05, -1), (0.35, -0.35, -1)], "armR": [(-0.55, 0.05, -1), (-0.35, -0.35, -1)],
}
WIDE = {"legL": [(0.38, -0.12, -1), (0.12, 0.16, -1)], "legR": [(-0.38, 0.05, -1), (-0.12, 0.16, -1)]}
LUNGE = {"legL": [(0.25, -0.60, -1), (0.05, 0.25, -1)], "legR": [(-0.28, 0.30, -1), (-0.10, 0.45, -1)]}


def mirror(d):
    return (-d[0], d[1], d[2])


POSES = {
    "idle": {},
    # both arms thrown up, head back
    "raidwide": {**WIDE, "chest": (0, 0.16, 1), "head": (0, 0.30, 1),
                 "armL": [(0.75, -0.05, 1), (0.25, -0.15, 1)], "armR": [(-0.75, -0.05, 1), (-0.25, -0.15, 1)]},
    # arms flung wide and low as the wings open
    "wings": {**WIDE, "chest": (0, 0.20, 1), "head": (0, 0.12, 1),
              "armL": [(1, 0.35, -0.30), (0.9, -0.1, -0.35)], "armR": [(-1, 0.35, -0.30), (-0.9, -0.1, -0.35)]},
    # leaning out over the arena, hands forward
    "flight": {**LUNGE, "spine": (0, -0.30, 1), "chest": (0, -0.35, 1), "head": (0, -0.10, 1),
               "armL": [(1, -0.35, 0.10), (0.35, -1, 0.05)], "armR": [(-1, -0.35, 0.10), (-0.35, -1, 0.05)]},
    # arms crossed over the chest before the clones go out
    "hunt": {**STAND, "chest": (0, -0.12, 1), "head": (0, -0.35, 1),
             "armL": [(0.45, -0.75, -0.45), (-0.85, -0.45, 0.55)], "armR": [(-0.45, -0.85, -0.45), (0.85, -0.45, 0.55)]},
    # hugging herself: in is safe
    "narrowing": {**STAND, "spine": (0, -0.18, 1), "chest": (0, -0.30, 1), "head": (0, -0.45, 1),
                  "armL": [(0.55, -0.60, -0.75), (-0.70, -0.70, 0.05)], "armR": [(-0.55, -0.60, -0.75), (0.70, -0.70, 0.05)]},
    # pushing everything away: out is safe
    "widening": {**WIDE, "chest": (0, 0.12, 1), "head": (0, 0.05, 1),
                 "armL": [(1, -0.10, 0.05), (1, -0.15, 0.12)], "armR": [(-1, -0.10, 0.05), (-1, -0.15, 0.12)]},
    # one hand raised, summoning
    "conjure": {**STAND, "head": (0, 0.06, 1),
                "armR": [(-0.60, -0.45, 0.55), (-0.10, -0.40, 1)], "armL": [(0.70, 0.15, -0.8), (0.15, -0.15, -1)]},
    # the raised hand comes down to point
    "gleam": {**STAND, "chest": (0, -0.12, 1), "armR": [(-0.45, -1, 0.10), (-0.10, -1, 0.02)], "armL": [(0.70, 0.35, -0.8), (0.3, 0.2, -1)]},
    # Sidewise Spark: the raised arm is on the side that gets hit
    "swipeL": {**WIDE, "spine": (0.10, 0, 1), "chest": (0.18, 0.05, 1), "head": (0.25, -0.05, 1),
               "armL": [(1, 0.05, 0.75), (0.75, -0.05, 1)], "armR": [(-0.55, 0.10, -1), (0.20, -0.45, -0.8)]},
    # thrust straight at the tank
    "jolt": {**LUNGE, "spine": (0, -0.12, 1), "chest": (0, -0.15, 1),
             "armL": [(0.35, -1, 0.0), (-0.12, -1, 0.05)], "armR": [(-0.35, -1, 0.0), (0.12, -1, 0.05)]},
    # palms pressed down at the floor
    "cage": {**WIDE, "spine": (0, -0.22, 1), "chest": (0, -0.30, 1), "head": (0, -0.55, 1),
             "armL": [(0.80, -0.55, -0.45), (0.25, -0.45, -1)], "armR": [(-0.80, -0.55, -0.45), (-0.25, -0.45, -1)]},
}
POSES["swipeR"] = {k: (tuple(map(mirror, v)) if isinstance(v, list) else mirror(v)) for k, v in POSES["swipeL"].items() if k not in ("armL", "armR", "legL", "legR")}
POSES["swipeR"].update({
    "armR": [mirror(d) for d in POSES["swipeL"]["armL"]], "armL": [mirror(d) for d in POSES["swipeL"]["armR"]],
    "legL": WIDE["legL"], "legR": WIDE["legR"],
})


def apply_pose(pose, phase):
    p = {**STAND, **pose}
    sway = math.sin(phase)
    drift = math.sin(phase + 0.9)
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    hips = rig.pose.bones["hips"]
    drop = max(1 - abs(Vector(p[l][0]).normalized().z) for l in ("legL", "legR")) * 0.45
    hips.location = (0.004 * sway, 0.010 * sway - drop, 0)  # bone space: y runs up the hips
    bpy.context.view_layer.update()

    def nudge(d, amt):
        n = Vector(d).normalized()
        return (n.x + amt * 0.6 * sway, n.y + amt * 0.4 * drift, n.z + amt * drift)

    aim(rig.pose.bones["spine"], nudge(p["spine"], 0.012))
    aim(rig.pose.bones["chest"], nudge(p["chest"], 0.018))
    aim(rig.pose.bones["neck"], lerp(p["chest"], p["head"], 0.5))
    aim(rig.pose.bones["head"], nudge(p["head"], 0.015))
    for side in "LR":
        s = 1 if side == "L" else -1
        lift = max(0, Vector(p[f"arm{side}"][0]).normalized().z)
        aim(rig.pose.bones[f"clav{side}"], (s, 0.03, 0.02 + 0.45 * lift))
        aim(rig.pose.bones[f"arm{side}"], nudge(p[f"arm{side}"][0], 0.030))
        aim(rig.pose.bones[f"fore{side}"], nudge(p[f"arm{side}"][1], 0.045))
        aim(rig.pose.bones[f"hand{side}"], nudge(p[f"arm{side}"][1], 0.090))
        aim(rig.pose.bones[f"thigh{side}"], p[f"leg{side}"][0])
        aim(rig.pose.bones[f"shin{side}"], p[f"leg{side}"][1])
        aim(rig.pose.bones[f"foot{side}"], (0.05 * s, -0.85, -0.52))
        aim(rig.pose.bones[f"wing{side}"], (0.80 * s, 0.36 + 0.10 * drift, 0.48 + 0.14 * sway))
    aim(rig.pose.bones["hair"], (0.05 * drift, 0.24 + 0.05 * sway, -1))
    aim(rig.pose.bones["hairtip"], (0.10 * sway, 0.34 + 0.10 * drift, -1))
    aim(rig.pose.bones["coat"], (0.03 * sway, 0.26 + 0.05 * drift, -1))


FRAMES = 60
if not rig.animation_data:
    rig.animation_data_create()
for name, pose in POSES.items():
    act = bpy.data.actions.new(name)
    rig.animation_data.action = act
    prev = {}
    for f in range(0, FRAMES + 1, 6):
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
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=os.path.abspath(OUT), export_format="GLB", export_animations=True, export_animation_mode="NLA_TRACKS",
    export_yup=True, export_skins=True, export_def_bones=False, export_force_sampling=True, export_frame_step=3,
)
tris = sum(len(p.vertices) - 2 for o in scene.objects if o.type == "MESH" for p in o.data.polygons)
print(f"boss.glb: {tris} triangles, {os.path.getsize(OUT) / 1e6:.2f} MB, {len(POSES)} animations")

if "--blend" in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(sys.argv[sys.argv.index("--blend") + 1]))
