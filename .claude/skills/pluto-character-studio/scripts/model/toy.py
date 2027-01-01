"""A small toy-modelling kit on top of Blender's bpy: soft bodies, faces that sit on them, one studio light.
Characters face -Y, stand on z=0 and are about 2 units tall."""
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
import rig
from rig import about, fixed, free, leg, limb, move, part, put, side, tag  # noqa: F401  (for cast.py)


def lin(h):
    h = h.lstrip("#")
    return tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))) + (1.0,)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------- materials ----------
def mat(color, rough=.42, sss=.25, coat=.25, sheen=0., glow=0., glow_color=None, spots=(), grad=None, metal=0., grain=0., alpha=1., bands=None):
    """spots: (centre, radii, colour, softness 0..1); grad: (z0, colour0, z1, colour1); grain: fine cloth bump."""
    m = bpy.data.materials.new("m"); m.use_nodes = True
    nt = m.node_tree; N, L = nt.nodes, nt.links
    b = next(n for n in N if n.type == "BSDF_PRINCIPLED")
    geo = N.new("ShaderNodeAttribute"); geo.attribute_name = "rest"   # where the point was before posing, so colours never slide
    col = None

    def rgb(c):
        n = N.new("ShaderNodeRGB"); n.outputs[0].default_value = lin(c); return n.outputs[0]

    def ramp(value, a, z):
        n = N.new("ShaderNodeMapRange"); n.interpolation_type = "SMOOTHERSTEP"
        n.inputs["From Min"].default_value = a; n.inputs["From Max"].default_value = z
        L.new(value, n.inputs["Value"]); return n.outputs["Result"]

    def mix(f, x, y):
        n = N.new("ShaderNodeMix"); n.data_type = "RGBA"
        L.new(f, n.inputs["Factor"]); L.new(x, n.inputs[6]); L.new(y, n.inputs[7]); return n.outputs[2]
    col = rgb(color)
    if grad:
        sep = N.new("ShaderNodeSeparateXYZ"); L.new(geo.outputs["Vector"], sep.inputs[0])
        col = mix(ramp(sep.outputs[2], grad[0], grad[2]), rgb(grad[1]), rgb(grad[3]))
    for c, r, colour, soft in spots:
        sub = N.new("ShaderNodeVectorMath"); sub.operation = "SUBTRACT"; sub.inputs[1].default_value = c; L.new(geo.outputs["Vector"], sub.inputs[0])
        div = N.new("ShaderNodeVectorMath"); div.operation = "DIVIDE"; div.inputs[1].default_value = r; L.new(sub.outputs[0], div.inputs[0])
        ln = N.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"; L.new(div.outputs[0], ln.inputs[0])
        col = mix(ramp(ln.outputs["Value"], 1.0, 1.0 - max(soft, .02)), col, rgb(colour))
    L.new(col, b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Radius"].default_value = (1, .5, .35)
    b.inputs["Subsurface Scale"].default_value = .07
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = .22
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["Sheen Roughness"].default_value = .4
    b.inputs["Alpha"].default_value = alpha
    if glow:
        if glow_color: b.inputs["Emission Color"].default_value = lin(glow_color)
        else: L.new(col, b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = glow
    if grain:
        no = N.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 60; no.inputs["Detail"].default_value = 4
        L.new(geo.outputs["Vector"], no.inputs["Vector"])
        bu = N.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = grain; bu.inputs["Distance"].default_value = .02
        L.new(no.outputs[0], bu.inputs["Height"]); L.new(bu.outputs[0], b.inputs["Normal"])
    return m


# ---------- shapes ----------
def link(me, m=None, name="o", smooth=True):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if m: me.materials.append(m)
    if smooth and hasattr(me, "polygons"):
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return o


def ball(loc, r, m=None, rot=(0, 0, 0), seg=48):
    if not hasattr(r, "__len__"): r = (r, r, r)
    me = bpy.data.meshes.new("b"); bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=1)
    q = rot if isinstance(rot, Matrix) else __import__("mathutils").Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    bm.transform(Matrix.Translation(loc) @ q @ Matrix.Diagonal((*r, 1)))
    bm.to_mesh(me); bm.free()
    return link(me, m)


def spline(pts, n=14):
    """Catmull-Rom through points of any dimension."""
    P = [list(map(float, p)) for p in pts]
    P = [[2 * a - b for a, b in zip(P[0], P[1])]] + P + [[2 * a - b for a, b in zip(P[-1], P[-2])]]
    out = []
    for i in range(1, len(P) - 2):
        for k in range(n):
            t = k / n
            out.append([.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(*P[i - 1:i + 3])])
    return out + [P[-2]]


def tube(pts, m=None, n=14, seg=24, flat=1.0, up=(0, 1, 0), caps=True):
    """pts: (x, y, z, radius). flat < 1 squashes it along `up`."""
    S = spline(pts, n) if len(pts) > 2 else [[a + (b - a) * k / n for a, b in zip(pts[0], pts[1])] for k in range(n + 1)]
    if caps:   # round ends: extra rings on a half circle
        def end(p, q):
            d = (Vector(p[:3]) - Vector(q[:3])).normalized(); r = p[3]
            return [[*(Vector(p[:3]) + d * r * math.sin(a)), max(r * math.cos(a), .0005)] for a in (math.pi * k / 12 for k in range(1, 7))]
        S = end(S[0], S[1])[::-1] + S + end(S[-1], S[-2])
    me = bpy.data.meshes.new("t"); bm = bmesh.new(); rings = []
    U = Vector(up)
    for i, p in enumerate(S):
        a, b = Vector(S[max(i - 1, 0)][:3]), Vector(S[min(i + 1, len(S) - 1)][:3])
        d = (b - a).normalized() if (b - a).length > 1e-9 else Vector((0, 0, 1))
        v = U - d * U.dot(d); v = v.normalized() if v.length > 1e-4 else d.orthogonal().normalized()
        U = v; w = d.cross(v)
        rings.append([bm.verts.new(Vector(p[:3]) + (w * math.cos(t) + v * math.sin(t) * flat) * p[3]) for t in (2 * math.pi * k / seg for k in range(seg))])
    for r, s in zip(rings, rings[1:]):
        for k in range(seg): bm.faces.new((r[k], r[(k + 1) % seg], s[(k + 1) % seg], s[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    return link(me, m)


def box(loc, size, r, m=None, rot=(0, 0, 0), seg=6):
    """A rounded box: size is the full width, depth, height."""
    me = bpy.data.meshes.new("x"); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bm.transform(Matrix.Diagonal((*size, 1)))
    bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=r, segments=seg, profile=.5, affect="EDGES")
    e = __import__("mathutils").Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    bm.transform(Matrix.Translation(loc) @ e); bm.to_mesh(me); bm.free()
    return link(me, m)


def lathe(profile, m=None, seg=96, loc=(0, 0, 0), wave=None):
    """profile: (radius, z) from bottom to top. wave(angle, radius, z) -> (radius, z) bends it."""
    me = bpy.data.meshes.new("l"); bm = bmesh.new(); rings = []
    for r, z in profile:
        ring = []
        for k in range(seg):
            t = 2 * math.pi * k / seg; rr, zz = wave(t, r, z) if wave else (r, z)
            ring.append(bm.verts.new((loc[0] + rr * math.cos(t), loc[1] + rr * math.sin(t), loc[2] + zz)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    return link(me, m)


def plate(outline, thick, m=None, matrix=Matrix(), dome=.0, r=.02):
    """A flat shape (x, z outline, closed) with thickness and soft edges; dome puffs its middle."""
    me = bpy.data.meshes.new("p"); bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in outline])
    ext = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, thick, 0), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.transform(matrix); bm.to_mesh(me); bm.free()
    o = link(me, m)
    if r:
        b = o.modifiers.new("b", "BEVEL"); b.width = r; b.segments = 4; b.limit_method = "ANGLE"; b.angle_limit = math.radians(50)
    return o


def petal(base, direction, length, width, m, thick=.35, tip=.6, up=(0, -1, 0), curl=0.):
    """A pointed, puffy leaf from base along direction; `up` is the side you look at."""
    d = Vector(direction).normalized(); u = Vector(up); u = (u - d * u.dot(d)).normalized()
    prof = [(0, .30), (.18, .72), (.42, 1.0), (.68, .86), (.88, .46), (1, .06)]
    return tube([(*(Vector(base) + d * length * t + u * curl * t * t * length), width / 2 * w) for t, w in prof], m, flat=thick, up=u, n=8)


def bake(o):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); mats = list(o.data.materials)
    o.modifiers.clear(); o.data = me
    if not me.materials:
        for x in mats: me.materials.append(x)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); return o


def melt(objs, m, voxel=.022, smooth=8):
    """Joins shapes into one seamless soft body."""
    bm = bmesh.new()
    for o in objs:
        bake(o); bm.from_mesh(o.data); bpy.data.objects.remove(o)
    me = bpy.data.meshes.new("melt"); bm.to_mesh(me); bm.free(); me.materials.clear()
    o = link(me, m)
    r = o.modifiers.new("r", "REMESH"); r.mode = "VOXEL"; r.voxel_size = voxel; r.use_smooth_shade = True
    s = o.modifiers.new("s", "SMOOTH"); s.factor = .5; s.iterations = smooth
    bake(o); o.data.materials.clear(); o.data.materials.append(m); 
    o.data.polygons.foreach_set("material_index", [0] * len(o.data.polygons)); return o


# ---------- faces ----------
class Skin:
    """The front of one or more bodies, to put eyes and mouths on."""
    def __init__(self, *objs):
        bm = bmesh.new()
        for o in objs:
            t = o.data.copy(); t.transform(o.matrix_world); bm.from_mesh(t)
        self.t = BVHTree.FromBMesh(bm); bm.free()

    def at(self, x, z, off=0.):
        p, n, *_ = self.t.ray_cast(Vector((x, -9, z)), Vector((0, 1, 0)))
        if p is None: raise ValueError(f"nothing at {x:.2f}, {z:.2f}")
        return p + n * off, n


def eye(skin, x, z, w, h=None, look=(0, 0), color="#1B1220", iris="#5A3326", lid=0., lid_mat=None, face=.55, tilt=0, shine=1., middle=None):
    """A glossy oval eye, or what the pose makes of it. face: how much it turns to the viewer instead of
    following the body; middle: the x between this eye and its partner, when it is not 0."""
    h = h or w * 1.18; e = rig.now; sd = -1 if x < (middle or 0) else 1
    if e.brows:
        a, b = dict(sad=(.95, 1.45), focus=(1.35, 1.05), up=(1.62, 1.55))[e.brows]   # height at the outer and the inner end
        try: line(skin, [(x + sd * w * k, z + h * (a + (b - a) * (1 - k) / 2 + .10 * (1 - k * k))) for k in (1, .3, -.4, -1)], w * .15, mat(rig.face["brow"], sss=0), off=.012)
        except ValueError: pass
    if e.tear and sd > 0:
        try:
            q, _ = skin.at(x + w * .55, z - h * (1.05 + .55 * e.tear), .02); r = w * .27
            ball(q, (r, r * .7, r * 1.15), mat("#6CC4F5", rough=.08, sss=0, coat=1, glow=.25)); tube([(*(q + Vector((0, 0, r * .6))), r * .72), (*(q + Vector((0, 0, r * 1.9))), r * .12)], mat("#6CC4F5", rough=.08, sss=0, coat=1, glow=.25))
        except ValueError: pass
    if e.eyes in ("closed", "happy"):
        k = 1 if e.eyes == "happy" else -1
        line(skin, [(x + w * t, z + k * h * (.42 * (1 - t * t) - .16)) for t in (-1, -.5, 0, .5, 1)], w * .19, mat(color, sss=0, rough=.3), off=.010); return None
    if e.lid is not None: lid = max(lid, e.lid)
    if lid and lid_mat is None: lid_mat = mat(rig.face["tone"], rough=.45)
    x, z = x + e.look[0] * w * .30, z + e.look[1] * h * .16; look = (look[0] + e.look[0] * .22, look[1] + e.look[1] * .18)
    p, n = skin.at(x, z); n = (n.lerp(Vector((0, -1, 0)), face)).normalized()
    q = Vector((0, -1, 0)).rotation_difference(n) @ Quaternion((0, 1, 0), math.radians(tilt))
    M = Matrix.Translation(p - n * w * .10) @ q.to_matrix().to_4x4()
    mt = mat(color, rough=.08, sss=0, coat=1, spots=[(tuple(M @ Vector((0, -w * .3, -h * .62))), (w * 1.0, w * 1.4, h * .75), iris, 1.0)])
    ball((0, 0, 0), (w, w * .42, h), mt).matrix_world = M
    for (dx, dz, s) in ((-.32 + look[0], .36 + look[1], .36), (.36 + look[0], -.42 + look[1], .15)):
        yy = -w * .42 * math.sqrt(max(0, 1 - dx * dx - dz * dz))
        ball((0, 0, 0), (w * s, w * .05, w * s * 1.12), mat("#FFFFFF", sss=0, coat=0, glow=1.0 * shine)).matrix_world = M @ Matrix.Translation((dx * w, yy, dz * h)) @ Vector((0, -1, 0)).rotation_difference(Vector((dx * .42, -1, dz * .42))).to_matrix().to_4x4()
    if lid:   # a soft eyelid covering the top part
        o = ball((0, 0, 0), (w * 1.12, w * .56, h * 1.10), lid_mat, seg=64); bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, h * (1 - 2 * lid)), plane_no=(0, .0, -1), clear_outer=True)
        bm.to_mesh(o.data); bm.free(); so = o.modifiers.new("s", "SOLIDIFY"); so.thickness = w * .10; so.offset = -1
        be = o.modifiers.new("b", "BEVEL"); be.width = w * .04; be.segments = 3
        o.matrix_world = M
    return M


def line(skin, pts, r, m, off=.004, n=10):
    """A thin soft line on the skin through (x, z) points: smiles, brows, closed eyes."""
    S = spline(pts, n) if len(pts) > 2 else pts
    k = len(S) - 1
    return tube([(*skin.at(x, z, off)[0], r * (.55 + .45 * math.sin(math.pi * i / k))) for i, (x, z) in enumerate(S)], m, n=2, seg=12)


def patch(skin, cx, cz, shape, m, off=.012, rings=10, seg=48):
    """A puffy sticker on the skin; shape(angle) -> (dx, dz) of the edge."""
    me = bpy.data.meshes.new("d"); bm = bmesh.new(); rows = []
    for i in range(1, rings + 1):
        f = i / rings; e = off * (1 - f ** 4) - .002 * (i == rings)
        rows.append([bm.verts.new(skin.at(cx + shape(t)[0] * f, cz + shape(t)[1] * f, e)[0]) for t in (2 * math.pi * k / seg for k in range(seg))])
    c = bm.verts.new(skin.at(cx, cz, off)[0])
    for k in range(seg): bm.faces.new((c, rows[0][(k + 1) % seg], rows[0][k]))
    for a, b in zip(rows, rows[1:]):
        for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return link(me, m)


MOUTH, TONGUE = "#5B1526", "#F2788A"


def smile(skin, x, z, w, depth=.35, r=.018, color="#3A1B22"):
    if rig.now.mouth: return mouth(skin, x, z, w * 1.05, r, color)
    line(skin, [(x + w * t, z - w * depth * (1 - t * t)) for t in (-1, -.6, 0, .6, 1)], r, mat(color, sss=0, rough=.3))


def grin(skin, x, z, w, h, tongue=True, asked=False):
    """An open, happy mouth: flat on top, round below."""
    if rig.now.mouth and not asked: return mouth(skin, x, z, w)
    def d(t): c, s = math.cos(t), math.sin(t); return (w * c * (1 if s < 0 else .96), h * s if s < 0 else h * .16 * s)
    patch(skin, x, z, d, mat(MOUTH, sss=0, rough=.35, coat=.4), off=.010)
    if tongue: patch(skin, x, z - h * .66, lambda t: (w * .52 * math.cos(t), h * .25 * math.sin(t)), mat(TONGUE, rough=.35), off=.020)


def mouth(skin, x, z, w, r=.018, color="#3A1B22"):
    """The mouth the pose asks for, in the place and size of the character's own."""
    k, ink = rig.now.mouth, mat(color, sss=0, rough=.3)
    if k == "smile": line(skin, [(x + w * t, z - w * .38 * (1 - t * t)) for t in (-1, -.6, 0, .6, 1)], r, ink)
    elif k == "sad": line(skin, [(x + w * .8 * t, z - w * .45 + w * .42 * (1 - t * t)) for t in (-1, -.6, 0, .6, 1)], r, ink)
    elif k == "flat": line(skin, [(x + w * .6 * t, z - w * .12) for t in (-1, 0, 1)], r, ink)
    elif k == "grin": grin(skin, x, z, w, w * .95, asked=True)
    elif k == "big": grin(skin, x, z + w * .1, w * 1.25, w * 1.35, asked=True)
    elif k == "o": patch(skin, x, z - w * .2, lambda t: (w * .42 * math.cos(t), w * .5 * math.sin(t)), mat(MOUTH, sss=0, rough=.35), off=.010)
    else: raise ValueError(f"no mouth called {k}")


def blush(skin, x, z, r, color="#F58A9A", soft=.95):
    p, _ = skin.at(x, z); return (tuple(p), (r * 1.15, r * 1.6, r * .85), color, soft)


# ---------- studio ----------
def laptop():
    """Held in front of the belly: the lid's back faces the viewer."""
    y, z, _ = rig.face["front"]; body, inside = mat("#C9D2E3", rough=.3, metal=.25, sss=0), mat("#BFE3FF", glow=.9, sss=0)
    tilt = 22; hinge = Vector((0, y - .25, z - .10)); R = Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(tilt), 4, "X")
    lid = [box((0, 0, .20), (.66, .035, .40), .016, body), box((0, .020, .205), (.60, .006, .33), .002, inside), ball((0, -.020, .21), (.045, .010, .045), mat("#5B78F0", sss=0, glow=.3))]
    for o in lid: o.matrix_world = R
    fixed(lid + [box((0, y - .05, z - .115), (.66, .42, .04), .016, body), box((0, y - .03, z - .093), (.56, .26, .006), .002, mat("#5A6480", sss=0))])


def page():
    """A clipboard: coloured back, white sheet showing round the edge."""
    y, z, x = rig.face["front"]; w = 2 * x + .10
    M = Matrix.Translation((0, y - .10, z + .13)) @ Matrix.Rotation(math.radians(-14), 4, "X")
    o = [box((0, 0, 0), (w, .03, .52), .03, mat("#5B78F0", rough=.4, sss=0)), box((0, .022, .035), (w - .05, .012, .52), .006, mat("#FFFDF5", sss=0, glow=.15)),
         box((0, -.01, .27), (.18, .06, .07), .02, mat("#D5DBEA", metal=.5, rough=.3, sss=0))] + [box((0, -.017, .10 - .11 * k), (w * (.55 - .12 * k), .008, .035), .003, mat("#A9BAFA", sss=0)) for k in range(3)]
    for q in o: q.matrix_world = M
    fixed(o)


PROPS = dict(laptop=laptop, page=page)
WINDOW = (3.5, 3.4)   # units seen in every animation frame; the feet are .22 above its lower edge


def shoot(path, size=(720, 780), samples=72, top=2.05, wide=None, cam_z=None, look_z=None, neck=None, window=None):
    """One picture. window: (width, height) in units, the same for all frames of an animation."""
    if rig.now.prop: PROPS[rig.now.prop]()
    rig.bend(top=top, neck=neck, bake=bake)
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6; sc.cycles.transparent_max_bounces = 8
    sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Khronos PBR Neutral"; sc.view_settings.look = "None"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (.86, .90, 1, 1); bg.inputs[1].default_value = .60; sc.view_settings.exposure = .06

    def area(loc, energy, size_, color, mirror=True):
        l = bpy.data.lights.new("a", "AREA"); l.energy = energy; l.size = size_; l.color = color; l.shape = "DISK"
        o = bpy.data.objects.new("a", l); o.location = loc; o.rotation_euler = (Vector((0, 0, 1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(o); o.visible_glossy = mirror
    area((-3.2, -4.6, 5.2), 330, 3.0, (1, .965, .92)); area((3.6, -3.6, 1.0), 75, 4.0, (.94, .95, 1), False); area((0, -4.2, -2.2), 45, 4.0, (1, .96, .93), False)
    area((3.4, 2.6, 3.2), 420, 1.6, (1, .80, .58)); area((-3.2, 3.0, 2.6), 130, 2.0, (.85, .9, 1))
    c = bpy.data.cameras.new("c"); c.lens = 110; o = bpy.data.objects.new("c", c); sc.collection.objects.link(o); sc.camera = o
    mid = look_z if look_z is not None else top / 2; dist = 1.12 * top / (36 / 110 * size[1] / max(size)) if wide is None else 1.12 * wide / (36 / 110 * size[0] / max(size))
    dist = max(dist, 1.12 * top / (36 / 110 * size[1] / max(size)))
    if window: mid = window[1] / 2 - .22; dist = max(window[0] / (36 / 110 * size[0] / max(size)), window[1] / (36 / 110 * size[1] / max(size)))
    o.location = (0, -dist, mid + dist * .10); o.rotation_euler = (Vector((0, 0, mid)) - o.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
