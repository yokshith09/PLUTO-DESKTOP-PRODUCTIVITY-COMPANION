"""Poses for modelled characters. A pose is a small set of numbers; the model functions in cast.py read it
while they build, so every frame is a fresh sculpt and nothing tears.

Two mechanisms, on purpose:
  * limbs, eyes and mouths are posed WHILE the model is built (limb(), part(), toy.eye(), toy.smile()),
  * everything that bends the whole toy (breathing, nodding, leaning, turning, hopping) is done AFTER, by bend().
Characters face -Y, stand on z=0. "L" and "R" are the viewer's left (-x) and right (+x).
"""
import math
import bpy
import numpy as np
from mathutils import Matrix, Vector


class Pose:
    """Everything a frame can change. Unknown names are refused, so a typo cannot pass silently."""
    DEFAULTS = dict(
        turn=0., lean=0., fwd=0., roll=0., pitch=0., hop=0., dx=0., squash=1.,   # whole toy (degrees, units, factor)
        nod=0., tilt=0., yaw=0.,                                         # head (degrees)
        eyes="open", look=(0., 0.), lid=None, brows=None, tear=0.,      # open closed happy; brows: sad up focus
        mouth=None, blush=1.,                                            # smile grin big sad o flat
        limbs=None, parts=None, sizes=None, prop=None, glow=1., fx=None, t=0.)

    def __init__(self, **k):
        self.__dict__.update({n: v for n, v in self.DEFAULTS.items()})
        self.limbs, self.parts, self.sizes, self.fx = {}, {}, {}, {}
        self.set(**k)

    def set(self, **k):
        for n, v in k.items():
            if n not in self.DEFAULTS:
                raise ValueError(f"a pose has no '{n}'")
            if n in ("limbs", "parts", "sizes", "fx"):
                getattr(self, n).update(v)
            else:
                setattr(self, n, v)
        return self


now = Pose()
face = dict(tone="#FFFFFF", front=(-.62, .62, .20), brow="#3A1B22")


def pose(p):
    global now
    now = p


def about(tone=None, front=None, brow=None):
    """Called first in a cast function. tone: eyelid colour; front: (y, z, x) where hands work in front of the belly;
    a pose can move them up or down for one row with fx=dict(hands=-.2)."""
    if tone: face["tone"] = tone
    if front: face["front"] = (front[0], front[1] + now.fx.get("hands", 0), front[2])
    if brow: face["brow"] = brow


def side(name): return -1 if name.endswith("L") else 1


def _spin(pivot, deg, axis="Y"):
    return Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-Vector(pivot))


def move(M, pts):
    """Moves tube points (x, y, z, radius) by a matrix; radii stay."""
    return [(*(M @ Vector(p[:3])), *p[3:]) for p in pts]


def limb(name, pts):
    """An arm or leg given as tube points from the body outwards. Returns the posed points and a matrix for
    whatever is fixed to its end (hand, shoe). In a pose: at=(x, y, z) or "type"/"hold"; aim=(dx, dy, dz);
    raise_=degrees outward and up; swing=degrees forward; step=(forward, lift, toe degrees) for legs."""
    a = now.limbs.get(name)
    if not a: return list(pts), Matrix()
    P = [Vector(p[:3]) for p in pts]; S, E, sd = P[0], P[-1], side(name)
    length = sum((q - p).length for p, q in zip(P, P[1:]))
    if "step" in a:
        f, up, toe = a["step"]; k = [(p - S).length / max((E - S).length, 1e-6) for p in P]
        out = [(*(p + Vector((0, -f, up)) * w), *q[3:]) for p, w, q in zip(P, k, pts)]
        return out, Matrix.Translation((0, -f, up)) @ _spin(E, -toe, "X")
    if "at" in a or "aim" in a:
        y, z, x = face["front"]; t = a.get("at")
        if t == "type": T = Vector((sd * x, y, z + a.get("up", 0)))
        elif t == "hold": T = Vector((sd * (x + .09), y - .05, z + .10 + a.get("up", 0)))
        elif t is not None: T = Vector(t)
        else: T = S + Vector(a["aim"]).normalized() * length * a.get("reach", .95)
        d = T - S; far = length * 1.3
        if d.length > far: d = d.normalized() * far; T = S + d
        slack = math.sqrt(max(0, length ** 2 - d.length ** 2)) * .45
        mid = (S + T) / 2 + Vector(a.get("elbow", (sd * .7, 0, -.7))).normalized() * slack
        r = lambda f: pts[min(len(pts) - 1, round(f * (len(pts) - 1)))][3]
        q0 = (E - P[-2]).normalized(); q1 = (T - mid).normalized()
        H = Matrix.Translation(T) @ q0.rotation_difference(q1).to_matrix().to_4x4() @ Matrix.Translation(-E)
        return [(*S, r(0)), (*mid, r(.5)), (*T, r(1))], H
    M = _spin(S, sd * -a.get("raise_", 0), "Y") @ _spin(S, -a.get("swing", 0), "X")
    return move(M, pts), M


def leg(name, hip, foot, r=.1):
    """For a foot without a drawn leg: the matrix that moves it."""
    return limb(name, [(*hip, r), (*foot, r)])[1]


def put(M, *objects):
    """Moves finished objects by a matrix from limb(), leg() or part()."""
    for o in objects: o.matrix_world = M @ o.matrix_world
    return objects[0] if len(objects) == 1 else list(objects)


def part(name, pivot, axis="Y"):
    """A matrix for a tail, ear or plume: turned by the pose's parts[name] degrees about pivot. Names ending in L mirror."""
    d = now.parts.get(name, 0)
    M = _spin(Vector(pivot), d * (side(name) if axis != "X" else 1), axis)
    s = now.sizes.get(name, 1)
    return M @ Matrix.Translation(pivot) @ Matrix.Scale(s, 4) @ Matrix.Translation(-Vector(pivot)) if s != 1 else M


def tag(o, name, pivot, axis="Y"):
    """The same for finished objects (one or a list): moved after the build."""
    for x in (o if isinstance(o, (list, tuple)) else [o]):
        x["part"] = name; x["pivot"] = tuple(pivot); x["axis"] = axis
    return o


def fixed(o):
    """Things held in front (laptop, page) do not nod with the head."""
    for x in (o if isinstance(o, (list, tuple)) else [o]): x["fixed"] = 1
    return o


def free(o):
    """Effects that belong to the ground or the air: the pose does not move them at all."""
    for x in (o if isinstance(o, (list, tuple)) else [o]): x["free"] = 1
    return o


def smooth(v, a, z):
    t = np.clip((v - a) / (z - a), 0, 1); return t * t * (3 - 2 * t)


def _rot(co, deg, axis, pivot):
    """Turns points by an angle that may differ from point to point."""
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); v = co - pivot; x, y, z = v[:, 0].copy(), v[:, 1].copy(), v[:, 2].copy()
    if axis == "X": y, z = y * c - z * s, y * s + z * c
    elif axis == "Y": x, z = x * c + z * s, -x * s + z * c
    else: x, y = x * c - y * s, x * s + y * c
    return np.stack((x, y, z), 1) + pivot


def bend(top=2., neck=None, bake=None):
    """Remembers where every point rested (colours stick to that), then bends the finished toy into the pose."""
    p = now; n0, n1 = neck or (top * .30, top * .85); dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        if o.modifiers: bake(o)
        me = o.data
        if me.users > 1: me = o.data = me.copy()
        me.transform(o.matrix_world); o.matrix_world = Matrix()
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
        (me.attributes.get("rest") or me.attributes.new("rest", "FLOAT_VECTOR", "POINT")).data.foreach_set("vector", co.ravel())
        if "free" in o: me.vertices.foreach_set("co", co.ravel()); me.update(); continue
        co = co.astype(np.float64)
        if "part" in o:
            M = np.array(part(o["part"], tuple(o["pivot"]), o["axis"])); co = co @ M[:3, :3].T + M[:3, 3]
        if p.squash != 1:
            co[:, 2] *= p.squash; co[:, :2] /= math.sqrt(p.squash)
        if (p.nod or p.tilt or p.yaw) and "fixed" not in o:
            w = smooth(co[:, 2], n0, n1); piv = np.array((0, 0, n0))
            co = _rot(co, p.yaw * w, "Z", piv); co = _rot(co, p.nod * w, "X", piv); co = _rot(co, p.tilt * w, "Y", piv)
        if p.lean: co = _rot(co, p.lean * smooth(co[:, 2], 0, top), "Y", np.zeros(3))
        if p.fwd: co = _rot(co, p.fwd * smooth(co[:, 2], 0, top), "X", np.zeros(3))
        if p.roll: co = _rot(co, p.roll, "Y", np.array((0, 0, top * .46)))
        if p.pitch: co = _rot(co, p.pitch, "X", np.zeros(3))
        if p.turn: co = _rot(co, p.turn, "Z", np.zeros(3))
        co += (p.dx, 0, p.hop)
        me.vertices.foreach_set("co", co.astype(np.float32).ravel()); me.update()


# ---------- the nine regular rows ----------
FRAMES = {"idle": 6, "running-right": 8, "running-left": 8, "waving": 4, "jumping": 5, "failed": 8, "waiting": 6, "running": 6, "review": 6, "special": 8}
SOFT = ("ear", "tail", "hair", "wing", "gill", "leaf", "plume")   # parts that trail behind; model them with these names


def sway(deg, *names, suffix=("", "L", "R")):
    return {n + s: deg for n in (names or SOFT) for s in suffix}


def row(name, i):
    """The shared way to move, frame i of a row. A character changes it in moves.py, it never starts from nothing."""
    n = FRAMES[name]; a = 2 * math.pi * i / n; s, c = math.sin(a), math.cos(a); p = Pose(t=i / n)
    if name == "idle":
        up = (1 - c) / 2
        p.set(squash=1 + .028 * up, eyes="closed" if i == 3 else "open", parts=sway(4 * up))
    elif name.startswith("running-"):
        d = 1 if name.endswith("right") else -1; b = abs(s)
        leg = lambda q: dict(step=(.20 * math.sin(q), .17 * max(0, math.cos(q)), 24 * math.cos(q) * (math.cos(q) > 0) - 6))
        p.set(turn=50 * d, fwd=7, squash=1 + .03 * (b - .5), mouth="grin", parts=sway(-8 - 7 * b), nod=-3 + 4 * b,
              limbs=dict(legL=leg(a), legR=leg(a + math.pi), armL=dict(swing=34 * -s + 8), armR=dict(swing=34 * s + 8)))
    elif name == "waving":
        k = (0, 1, .5, 1.0)[i]; u = (-1, .4, 1, .2)[i]
        p.set(limbs=dict(armR=dict(aim=(1.2 - .25 * u, -.45, .66 + .36 * u), reach=1.12)), mouth="grin", tilt=(3, 5, 7, 5)[i], squash=1 + .012 * k, parts=sway(5 * u), eyes="happy" if i == 2 else "open")
    elif name == "jumping":
        h = (0, .20, .34, .17, 0)[i]
        arms = [dict(raise_=-6), dict(raise_=45), dict(raise_=70), dict(raise_=50), dict(raise_=8)][i]
        tuck = (0, .02, .07, .03, 0)[i]
        p.set(hop=h, squash=(.89, 1.06, 1.03, 1.02, .90)[i], eyes=("open", "open", "happy", "happy", "happy")[i], mouth="big" if i else "grin", parts=sway((-4, -12, 6, 16, 4)[i]),
              limbs=dict(armL=arms, armR=arms, legL=dict(step=(0, tuck, 12 * (i in (1, 2, 3)))), legR=dict(step=(0, tuck, 12 * (i in (1, 2, 3))))))
    elif name == "failed":
        p.set(squash=.955 - .012 * (1 - c) / 2, nod=11 + 3 * (1 - c) / 2, tilt=3.5 * s, look=(0, -.5), lid=.24, brows="sad", mouth="sad", tear=.15 + .85 * (i / (n - 1)), parts={**sway(-24 + 2 * s), **sway(-46 + 2 * s, "gill")}, glow=.45,
              limbs=dict(armL=dict(aim=(-.28, -.15, -1), reach=.9), armR=dict(aim=(.28, -.15, -1), reach=.9)), eyes="closed" if i == 6 else "open")
    elif name == "waiting":
        p.set(tilt=6 * s, look=(.55 * s, .1), squash=1 + .012 * (1 - c), parts=sway(7 * s), limbs=dict(legR=dict(step=(.04, .06 * (i % 2), 12 * (i % 2)))), brows="up" if i in (1, 2) else None)
    elif name == "running":   # typing; the name comes from the format
        k = i % 2
        p.set(turn=26, prop="laptop", nod=5 + 2 * k, lid=.30, look=(-.15 + .3 * ((i // 2) % 2), -.45), mouth="flat" if i < 3 else "smile", parts=sway(3 * (k * 2 - 1)),
              limbs=dict(armL=dict(at="type", up=.09 * k), armR=dict(at="type", up=.09 * (1 - k))))
    elif name == "review":
        p.set(turn=22, prop="page", nod=4, tilt=4 + 1.5 * s, look=((-.6, -.3, 0, .3, .6, 0)[i], -.4), lid=.24, eyes="closed" if i == 5 else "open", brows="up", mouth="flat", parts=sway(2 * s),
              limbs=dict(armL=dict(at="hold", up=.01 * s), armR=dict(at="hold", up=.01 * s)))
    elif name != "special":
        raise ValueError(f"no row called {name}")
    return p
