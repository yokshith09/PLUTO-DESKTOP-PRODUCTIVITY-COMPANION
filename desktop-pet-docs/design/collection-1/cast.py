"""The nine characters of collection 1 as 3D models, built after the approved pictures in base/.
One function per character, named by its id. How they move: moves.py.

Animate: python .claude/skills/pluto-character-studio/scripts/model/animate.py desktop-pet-docs/design/collection-1 out [id ...]
"""
import rig
from builtins import zip as pairs   # and another is called zip
from toy import *
from toy import patch as sticker   # one of the characters is called patch

S5 = math.pi / 5


# ---------- shared small parts ----------
def ell(rx, rz): return lambda t: (rx * math.cos(t), rz * math.sin(t))


def star(r, inner=.52):
    """Edge of a five-point star for sticker()."""
    def f(t):
        a = (t - math.pi / 2) % (2 * S5); a = min(a, 2 * S5 - a); q = r * inner
        k = r * q * math.sin(S5) / (r * math.sin(a) + q * math.sin(S5 - a)); return k * math.cos(t), k * math.sin(t)
    return f


def soft_try(f, *a, **k):
    """Stickers on a limb that has turned away are simply not there."""
    try: return f(*a, **k)
    except ValueError: return None


def along(pts, t, off=0.):
    """A place (x, z) on a posed limb: t from its root to its end, off to the side of it."""
    P = spline(pts, 10); i = min(len(P) - 2, int(t * (len(P) - 1))); d = Vector((P[i + 1][0] - P[i][0], P[i + 1][2] - P[i][2])); d = d.normalized() if d.length else Vector((0, 1))
    return P[i][0] - d.y * off, P[i][2] + d.x * off


def hoop(c, R, r, m, normal=(0, 0, 1), sy=1., n=28, seg=16):
    """A ring round c; sy squashes it across its second direction."""
    q = Vector((0, 0, 1)).rotation_difference(Vector(normal).normalized())
    return tube([(*(Vector(c) + q @ Vector((R * math.cos(a), R * sy * math.sin(a), 0))), r) for a in (2 * math.pi * k / n for k in range(n + 1))], m, n=2, seg=seg, caps=False)


def strap(skin, pts, r, m, off=.02, flat=.45):
    """A band that lies on the body through (x, z) points."""
    return tube([(*skin.at(x, z, off)[0], r) for x, z in spline(pts, 5)], m, n=2, seg=14, flat=flat, up=(0, -1, 0))


def cuffed(name, pts, m, end, share=.42, grow=1.10):
    """A limb with a hand or paw in another colour. Returns the matrix at its end."""
    P, H = limb(name, pts); tube(P, m); Q = spline(P, 10); Q = Q[int(len(Q) * (1 - share)):]
    tube([(*q[:3], q[3] * grow) for q in Q], end, n=1); return H


def blocks(cells, m, r=.013):
    """Many small rounded boxes as one object: cells are (centre, size)."""
    me = bpy.data.meshes.new("v"); bm = bmesh.new()
    for c, s in cells:
        s = s if hasattr(s, "__len__") else (s, s, s); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); b.transform(Matrix.Diagonal((*s, 1)))
        bmesh.ops.bevel(b, geom=b.edges[:] + b.verts[:], offset=min(r, min(s) * .4), segments=2, profile=.5, affect="EDGES"); b.transform(Matrix.Translation(c))
        t = bpy.data.meshes.new("t"); b.to_mesh(t); b.free(); bm.from_mesh(t); bpy.data.meshes.remove(t)
    bm.to_mesh(me); bm.free(); return link(me, m)


def sheet(pts, m, thick=.022):
    """A stiff piece of paper: a flat polygon with thickness and sharp folds."""
    P = [Vector(p) for p in pts]; n = (P[1] - P[0]).cross(P[2] - P[0]).normalized() * thick / 2
    me = bpy.data.meshes.new("s"); bm = bmesh.new(); a = [bm.verts.new(p + n) for p in P]; b = [bm.verts.new(p - n) for p in P]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(P)): j = (i + 1) % len(P); bm.faces.new((a[j], a[i], b[i], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return link(me, m, smooth=False)


def solid(verts, faces, m):
    """A closed folded shape with flat faces."""
    me = bpy.data.meshes.new("f"); me.from_pydata(verts, [], faces); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return link(me, m, smooth=False)


# ---------- the nine ----------
def astro():
    about(tone="#F6A62B", front=(-.60, .50, .24), brow="#8A3F12"); e = rig.now; lit = .15 + .5 * max(0, e.glow - 1)
    al, ar = (limb(n, [(sx * .16, 0, 1.06, .48), (sx * .54, 0, 1.15, .37), (sx * .82, -.01, 1.24, .225)])[0] for n, sx in (("armL", -1), ("armR", 1)))
    ll, lr = (limb(n, [(sx * .14, 0, .84, .50), (sx * .35, 0, .50, .375), (sx * .48, -.01, .25, .245)])[0] for n, sx in (("legL", -1), ("legR", 1)))
    top = move(part("hair", (0, 0, 1.2)), [(0, 0, 1.10, .48), (0, 0, 1.52, .37), (0, -.01, 1.82, .225)])
    b = melt([tube(p, None, flat=.80, up=(0, -1, 0)) for p in (al, ar, ll, lr, top)] + [ball((0, 0, 1.0), (.56, .42, .56))], mat("#F5A12C"), smooth=12); s = Skin(b)
    b.data.materials[0] = mat("#F97F0E", rough=.22, sss=.3, coat=.8, spots=[((0, -.35, 1.04), (1.0, .9, 1.05), "#FFB21E", 1.0), ((0, -.5, 1.02), (.6, .8, .62), "#FFC22E", 1.0), blush(s, -.43, .92, .10, "#FF7F74"), blush(s, .43, .92, .10, "#FF7F74")])
    for x in (-.31, .31): eye(s, x, 1.13, .135, .145, color="#2A140E", iris="#7A3B1E")
    grin(s, 0, 1.02, .17, .20)
    y = mat("#FFD95A", rough=.3, glow=lit, sss=.2)
    for p, t, r in ((al, .80, .085), (ar, .80, .085), (top, .84, .085), (ll, .72, .085), (lr, .72, .085)):
        x, z = along(p, t); soft_try(sticker, s, x, z, star(r), y, off=.02, seg=50)
        for dt, off in ((-.24, .15), (-.24, -.15)):
            q = along(p, t + dt, off); h = soft_try(s.at, *q, .004) if abs(q[0]) > .5 or q[1] > 1.36 or q[1] < .62 else None
            if h: ball(h[0], .034, y, seg=16)
    for z in (.72, .58): h = soft_try(s.at, 0, z, .004); h and ball(h[0], .034, y, seg=16)
    return dict(top=2.05, wide=2.1, neck=(.45, 1.7))


def glitchbit():
    night, cy, mg, pk = "#24346A", "#22E4F5", "#FF3BE0", "#F584C4"; about(front=(-.66, .56, .16)); e = rig.now; g = .14
    shift, swap, spread = e.fx.get("shift", (0, 0)), e.fx.get("swap"), 1 + e.fx.get("spread", 0.)
    if swap: cy, mg = mg, cy
    navy = [mat(c, rough=.32, sss=0, coat=.5) for c in ("#1E2C5C", "#263872", "#304684")]; C, M = (mat(c, glow=1.1 * e.glow, sss=0) for c in (cy, mg)); P = mat(pk, sss=0, glow=.15)
    hx, hy, hz = lambda i: (i - 4.5) * g + shift[0], lambda k: (k - 2.5) * g * 1.06, lambda j: .84 + j * g
    bag = {0: [], 1: [], 2: [], "C": [], "M": [], "P": []}; hsh = lambda *a: (sum(v * w for v, w in pairs(a, (7, 13, 5))) * 2654435761 >> 7) % 7
    for i in range(10):
        for j in range(7):
            for k in range(6):
                edge = (i in (0, 9)) + (j in (0, 6)) + (k in (0, 5))
                if edge == 0 or edge > 1 and (i in (0, 9)) and (j in (0, 6)) or edge > 2: continue
                n = hsh(i, j, k); bag[2 if edge > 1 and n < 3 else 1 if n < 3 else 0].append(((hx(i) * spread, hy(k) - (.012 if n == 5 and k == 0 else 0), hz(j) * spread - .84 * (spread - 1)), g))
    ear = []   # each ear steps up to the outside; the tip is lit
    for sd in (0, 1):
        for j, cols in ((7, (0, 1, 2, 3)), (8, (0, 1, 2)), (9, (0, 1))):
            for i in cols:
                ii = i if sd == 0 else 9 - i; tip = j == 9 and i == 0
                for k in (2, 3): ear.append((sd, "CM"[sd] if tip else "P" if k == 2 and (i, j) in ((1, 7), (2, 7), (1, 8)) else hsh(ii, j, k) % 2, ((hx(ii) * spread, hy(k) - .10, hz(j) * spread - .84 * (spread - 1)), g)))
    mats = {0: navy[0], 1: navy[1], 2: navy[2], "C": C, "M": M, "P": P}
    for sd, n in ((0, "earL"), (1, "earR")):
        for key in mats:
            c = [q for s_, k_, q in ear if s_ == sd and k_ == key]
            if c: tag(blocks(c, mats[key]), n, ((-.55 if sd == 0 else .55) + shift[0], 0, 1.80))
    for key, c in bag.items():
        if c: blocks(c, mats[key])
    lo = shift[1]
    blocks([((lo, .04, .44), (.70, .56, .70)), ((lo, .02, .76), (.52, .46, .14))], navy[1], .03); blocks([((lo, -.26, .52), (.34, .10, .42))], navy[2], .03)
    for sx, n, L in ((-1, "L", C), (1, "R", M)):
        put(leg("leg" + n, (sx * .40, .1, .4), (sx * .44, .0, .10)), blocks([((sx * .44 + lo, .10, .22), (.24, .52, .30)), ((sx * .40 + lo, .12, .42), (.20, .36, .16))], navy[0], .03), blocks([((sx * .48 + lo, -.16, .10), (.20, .20, .18))], navy[1], .03))
        A, _ = limb("arm" + n, [(sx * .20 + lo, -.30, .58, .1), (sx * .21 + lo, -.33, .34, .1), (sx * .22 + lo, -.36, .13, .1)]); Q = [A[0], A[len(A) // 2], A[-1]]
        blocks([(Q[0][:3], (.24, .22, .26)), (Q[1][:3], (.25, .23, .26))], navy[1], .03); blocks([(Q[2][:3], (.28, .28, .24))], navy[2], .03)
        blocks([((Q[2][0], Q[2][1] - .13, Q[2][2] + .0), (.16, .06, .16))], L, .02)
    tl = part("tail", (.42, .25, .2)); T = [(.52, .24, .16), (.66, .24, .24), (.76, .24, .37), (.86, .24, .50), (.92, .24, .64), (1.0, .24, .78)]
    for i, p in enumerate(T): put(tl, blocks([((p[0] + lo, *p[1:]), .19)], navy[i % 2], .03))
    put(tl, blocks([((1.06 + lo, .24, .93), .17)], M, .03))
    # the face is made of the same cubes, smaller
    u, fy = .064, hy(0) - g / 2 - .012; dark = mat("#0C1230", sss=0, rough=.15, coat=1); W = mat("#FFFFFF", glow=1, sss=0)
    def px(cells, m, x0, z0, d=.05): return cells and blocks([((x0 + shift[0] + x * u, fy - d / 2, z0 + z * u), (u * 1.02, d, u * 1.02)) for x, z in cells], m, .012)
    for sd, L in ((-1, C), (1, M)):
        x0, z0 = sd * .335, 1.27; ring = [(x, z) for x in (-2, -1, 0, 1, 2) for z in (-2.5, -1.5, -.5, .5, 1.5, 2.5) if (abs(x) == 2) != (abs(z) == 2.5)]; lx = round(e.look[0]) * .5
        if e.eyes == "closed": px([(x, -.5) for x in (-2, -1, 0, 1, 2)], L, x0, z0)
        elif e.eyes == "happy": px([(-2, -1), (-2, 0), (-1, 1), (0, 1), (1, 1), (2, 0), (2, -1)], L, x0, z0)
        elif e.lid and e.brows == "sad": px([(x, z) for x, z in ring if z < .6], L, x0, z0); px([(x, 1 + (.45 if x * sd < 0 else -.15) * abs(x)) for x in (-2, -1, 0, 1, 2)], L, x0, z0); px([(x, z) for x in (-1, 0, 1) for z in (-1.5, -.5, .5)], dark, x0, z0, .02); px([(0, -.2)], W, x0, z0, .04)
        elif e.lid: px([(x, z) for x, z in ring if z < .6] + [(x, .6) for x in (-2, -1, 0, 1, 2)], L, x0, z0); px([(x, z) for x in (-1, 0, 1) for z in (-1.5, -.5)], dark, x0, z0, .02); px([(lx, -.6)], W, x0, z0, .04)
        else: px(ring, L, x0, z0); px([(x, z) for x in (-1, 0, 1) for z in (-1.5, -.5, .5, 1.5)], dark, x0, z0, .02); px([(.7 + lx, 1.2)], W, x0, z0, .04)
        if e.tear and sd > 0: px([(1.6, -2.6 - e.tear)], mat("#6CC4F5", glow=.4, sss=0), x0, z0)
    k = {None: [(-1.4, 0), (-.7, -.8), (.7, -.8), (1.4, 0), (0, -.3)], "smile": [(-1.4, 0), (-.7, -.8), (.7, -.8), (1.4, 0), (0, -.3)], "sad": [(-1.3, -.9), (-.5, -.2), (.5, -.2), (1.3, -.9)], "flat": [(-1, -.4), (0, -.4), (1, -.4)], "o": [(-.5, -.5), (.5, -.5), (-.5, .4), (.5, .4)]}.get(e.mouth, [(-1.4, 0), (-.5, 0), (.5, 0), (1.4, 0), (-.5, -1), (.5, -1)] + ([(-.5, -1.9), (.5, -1.9)] if e.mouth == "big" else []))
    px(k, P, 0, 1.08, .04)
    return dict(top=2.2, wide=1.9, neck=(.74, .84))


def jelli():
    blue, lilac, pink = "#72B0F8", "#B28BEF", "#FF9BD2"; about(tone="#A9B8F5", front=(-.70, .60, .20), brow="#4A56A8"); e = rig.now; k = e.fx.get("open", 1.); lit = .22 * e.glow
    pr = [(.02, 1.10), (.45, 1.08), (.70, .98), (.80, .92), (.875, .93), (.885, 1.02), (.86, 1.20), (.79, 1.47), (.66, 1.74), (.47, 1.95), (.24, 2.06), (.02, 2.09)]
    pr = [(r * (1 + (k - 1) * max(0, 1 - (z - .95) / 1.2)), .95 + (z - .95) / math.sqrt(k)) for r, z in spline(pr, 8)]
    rim = lambda t, r, z: (r * (1 + .012 * math.cos(9 * t) * max(0, 1 - (z - .9) / .25)), z + (.030 * math.cos(9 * t) * max(0, 1 - (z - .9) / .35) if r > .5 else 0))
    b = lathe(pr, mat(blue), seg=144, wave=rim); s = Skin(b); dim = e.glow < .7
    bands = [((0, -.1, z), (1.3, 1.3, .13), c, .9) for z, c in e.fx.get("aurora", ())]
    b.data.materials[0] = mat(blue, rough=.16, sss=.35, coat=1, glow=lit, grad=(.96, pink if not dim else "#A98AD8", 1.20, blue if not dim else "#7F86D8"), spots=[((.02, -.80, 1.46), (.62, 1.2, .56), "#FBD3F8" if not dim else "#A99BE6", 1.0), *bands, blush(s, -.56, 1.10, .11, "#FF7FB2"), blush(s, .56, 1.10, .11, "#FF7FB2")])
    for x in (-.41, .41): eye(s, x, 1.26, .135, .145, color="#0E1A4E", iris="#2F63E6")
    smile(s, 0, 1.17, .085, .5, r=.018, color="#1C2566")
    bm, lm, pm = (mat(c, rough=.2, sss=.4, coat=.8, glow=lit * .6) for c in (blue, lilac, pink)); hang = e.fx.get("hang", 0.)
    for x, m, n, ph in ((-.46, bm, "legL", 0), (-.155, pm, "legR", 1.2), (.155, lm, "legL", 2.2), (.46, bm, "legR", 3.2)):
        w = (.055 - .045 * hang) ; a = e.t * 2 * math.pi
        tube(limb(n, [(x * k * .95, -.10, 1.02, .115), *((x * (1 - .06 * i) + w * math.sin(1.9 * i + ph + a) - .02 * (x < 0), -.12, 1.02 - .225 * i, .118) for i in (1, 2, 3)), (x * .98 + (.08 if x > 0 else -.02) * (1 - hang), -.14, .115, .115)])[0], m)
    for sx, m, n in ((-1, lm, "armL"), (1, pm, "armR")):
        tube(limb(n, [(sx * .50 * k, -.12, 1.0, .115), (sx * .56, -.16, .78, .115), (sx * .72, -.20, .67, .11), (sx * .87, -.20, .74, .10), (sx * .86, -.20, .88, .075)])[0], m)
    return dict(top=2.12, wide=2.0, neck=(.95, 1.9))


def linklings():
    e = rig.now; cream, ind = "#F8ECDB", "#5A47B8"; about(front=(-.78, .31, .17), brow="#4A3426")
    ring, bright, near = e.fx.get("ring", 1.), e.fx.get("bright", .12), e.fx.get("near", 0.); lit = e.fx.get("lit", (0, 0))
    skins = []
    for sx, base in ((-1, cream), (1, ind)):
        b = ball((0, 0, 0), (.575, .54, .555), mat(base), seg=96); b.matrix_world = Matrix.Translation((sx * .545, 0, .66)) @ Matrix.Rotation(math.radians(-sx * near), 4, "Y"); s = Skin(b); skins.append(s); on = lit[sx > 0]
        sp = [] if sx < 0 else [((.47, -.60, .70), (.42, .62, .33), "#AE90F0", .05)]
        ch = [blush(s, x, z, .10, "#FF9AA8") for x, z in ((sx * .80, .60), (sx * .16, .71))]
        b.data.materials[0] = mat(base, rough=.5, sss=.35, glow=.9 * on, spots=[*sp, *ch, *([((sx * .3, -.5, .5), (.5, .6, .5), "#FFE27A", 1.)] if on else [])])
        am, bob = mat("#5B3528" if sx < 0 else "#4A3AA0", rough=.45), mat("#FFC93A" if sx < 0 else "#A875F5", rough=.3, glow=.10 + .6 * on)
        for d, n in ((-1, "earL"), (1, "earR")):
            H = part(n, (sx * .545 + d * .2, 0, 1.15)) @ Matrix.Translation((sx * .545, 0, .66)) @ Matrix.Rotation(math.radians(-sx * near), 4, "Y") @ Matrix.Translation((-sx * .545, 0, -.66))
            x0 = sx * .545 + d * .19; put(H, tube([(x0, 0, 1.16, .062), (x0 + d * .05, -.01, 1.30, .055), (x0 + d * .13, -.02, 1.42, .05)], am), ball((x0 + d * .15, -.02, 1.47), .125, bob))
        rig.face["tone"] = "#EBD9BF" if sx < 0 else "#8F74DC"; rig.face["brow"] = "#8A6A4E" if sx < 0 else "#35277E"; mid = sx * .44
        for x, z in ((sx * .69, .76), (sx * .20, .84)): eye(s, x, z, .118, .135, middle=mid, color="#1A1018", iris="#3A2A4A")
        smile(s, sx * .425, .71, .062, .55, r=.016)
        fm = mat(base, rough=.5)
        for x, n in ((sx * .545 - .17, "legL"), (sx * .545 + .17, "legR")): put(leg(n, (x, 0, .3), (x, -.10, .09)), ball((x, -.10, .09), (.155, .20, .09), fm))
        n = "armL" if sx < 0 else "armR"; A = e.limbs.get(n); hand = (sx * .30, -.62, .40)
        if A and ("raise_" in A or "aim" in A): tube(limb(n, [(sx * 1.02, -.10, .70, .10), (sx * 1.16, -.14, .58, .10), (sx * 1.20, -.16, .44, .105)])[0], fm)
        if A and "at" in A: tube(limb(n, [(sx * .66, -.44, .48, .11), (sx * .50, -.55, .42, .11), (*hand, .115)])[0], fm)
        else: tube([(sx * .56, -.44, .47, .12), (sx * .42, -.56, .42, .12), (*(Vector(hand) + Vector((sx * .17 * (ring - 1), 0, .05 * (ring - 1)))), .115)], fm)
    if e.prop is None:
        z = .40 + .12 * (ring - 1); hoop((0, -.60, z), .20 * ring, .058, mat("#FFCB3D" if e.glow > .6 else "#C9A35A", rough=.18, coat=1, sss=0, metal=.25, glow=bright), normal=(0, 1, 0))
    return dict(top=1.62, wide=2.3, neck=(.3, 1.2))


CAP = .09   # the cap sits this much higher than the first sketch, so it never covers the eyes


def mushi():
    cream, red, olive = "#F6E7CB", "#E2552A", "#6E7F33"; about(tone="#E9D3AE", front=(-.56, .52, .17), brow="#8A5B3E"); e = rig.now; big = e.sizes.get("bloom", 1.); lift = CAP + e.fx.get("lift", 0.)
    b = melt([ball((0, .02, .99), (.50, .44, .36)), ball((0, 0, .46), (.41, .35, .36)), ball((0, 0, .70), (.34, .29, .20))] +
             [tube(limb(n, [(sx * .30, 0, .70, .10), (sx * .47, -.05, .54, .125), (sx * .52, -.10, .40, .12)])[0], None) for n, sx in (("armL", -1), ("armR", 1))] +
             [tube(limb(n, [(sx * .19, 0, .38, .17), (sx * .20, -.03, .15, .15)])[0], None) for n, sx in (("legL", -1), ("legR", 1))] +
             [put(leg(n, (sx * .2, 0, .38), (sx * .2, -.08, .09)), ball((sx * .21, -.08, .095), (.16, .19, .095))) for n, sx in (("legL", -1), ("legR", 1))], mat(cream), smooth=9)
    s = Skin(b); b.data.materials[0] = mat(cream, rough=.6, sss=.45, coat=.05, spots=[blush(s, -.36, .85, .10, "#FF9A86"), blush(s, .36, .85, .10, "#FF9A86")])
    for x in (-.25, .25): eye(s, x, .985, .13, .14, color="#24130E", iris="#6A3A22")
    grin(s, 0, .905, .075, .10)
    # the cap leans back a little so the gills show from the front
    G = part("cap", (0, .05, 1.12), "X") @ Matrix.Translation((0, 0, 1.16 + lift)) @ Matrix.Rotation(math.radians(-13), 4, "X") @ Matrix.Scale(big, 4) @ Matrix.Translation((0, 0, -1.16))
    pr = [(.02, 1.12), (.50, 1.10), (.70, 1.06), (.765, 1.09), (.775, 1.16), (.73, 1.30), (.60, 1.50), (.40, 1.64), (.18, 1.71), (.02, 1.72)]
    cap = put(G, lathe([tuple(p) for p in spline(pr, 8)], mat(red, rough=.38, sss=.3, grad=(1.05, "#C9431F", 1.45, "#EE6630")), seg=112)); sk = Skin(cap)
    put(G, lathe([(.40, 1.02), (.56, 1.035), (.69, 1.075), (.60, 1.12), (.40, 1.12)], mat("#F3DDB8", rough=.7), seg=168, wave=lambda t, r, z: (r, z + .012 * math.cos(42 * t) * (r > .45 and z < 1.1))))
    dot = mat("#FBEFD5", rough=.6); up = lift + (big - 1) * .5
    for x, z, rx, rz in ((0, 1.60, .24, .10), (-.52, 1.39, .15, .10), (.52, 1.37, .14, .10), (-.27, 1.245, .06, .035), (.30, 1.25, .05, .03)): soft_try(sticker, sk, x * big, 1.16 + lift + (z - 1.16) * big, ell(rx * big, rz * big), dot, off=.022)
    gm = mat("#5E8E3C", rough=.45, sss=.2); sprig = [tube([(0, .05, 1.70, .035), (.01, .05, 1.80, .028), (.02, .04, 1.90, .024)], gm)]; fl = e.fx.get("flower", 0.)
    if fl:
        c = Vector((.02, .0, 1.93)); sprig += [petal(c, (math.cos(a), -.35, math.sin(a) * .85 + .1), .27 * fl, .20 * fl, mat("#FF9FC0", rough=.45, sss=.3), thick=.35) for a in (math.pi * (2 * i + .5) / 6 for i in range(6))] + [ball(c + Vector((0, -.06, 0)), .075 * fl, mat("#FFD24A"))]
    else: sprig += [petal((.01, .04, 1.86), (-.85, -.12, .62), .46, .27, gm, thick=.22, curl=-.12), petal((.02, .04, 1.86), (.90, -.12, .42), .34, .20, gm, thick=.22, curl=-.12)]
    put(G, *tag(sprig, "hair", tuple(G @ Vector((0, .05, 1.70)))))
    for x, z, r in e.fx.get("babies", ()):
        q, n = sk.at(x, z); tube([(*q, .05 * r), (*(q + Vector((0, -.02, .12 * r))), .05 * r)], mat(cream)); ball(q + Vector((0, -.02, .15 * r)), (.11 * r, .10 * r, .075 * r), mat("#F0713E"))
    ol, od = mat(olive, rough=.7, grain=.4), mat("#56652A", rough=.7)
    strap(s, [(.30, .70), (.12, .60), (-.10, .48), (-.24, .42)], .034, od)
    box((-.34, -.42, .34), (.29, .13, .27), .05, ol, rot=(0, 6, -14)); box((-.34, -.455, .405), (.31, .11, .15), .05, od, rot=(0, 6, -14)); ball((-.335, -.525, .345), (.032, .02, .032), mat("#D9A441", metal=.6, rough=.3, sss=0))
    return dict(top=2.1, wide=1.7, neck=(.60, .85))


def patch():
    fur, cream, dark, brown = "#9A7C66", "#F3E3CB", "#4A332A", "#7A4A2A"; about(tone="#5B4034", front=(-.60, .76, .18), brow="#F3E3CB"); e = rig.now
    k = dict(rough=.85, sss=.1, coat=0, sheen=.7, grain=.55)
    b = melt([ball((0, 0, 1.54), (.60, .50, .45)), ball((-.42, -.05, 1.43), (.23, .30, .22)), ball((.42, -.05, 1.43), (.23, .30, .22)), ball((0, -.36, 1.38), (.24, .22, .16)),
              ball((0, 0, .66), (.43, .37, .42)), ball((0, 0, .96), (.33, .29, .28))], mat(fur), smooth=8); s = Skin(b)
    b.data.materials[0] = mat(fur, **k, spots=[((0, -.42, .64), (.30, .40, .40), cream, .35), ((0, -.40, 1.30), (.62, .60, .20), cream, .25), *[q for x in (-1, 1) for q in (((x * .50, -.2, 1.40), (.24, .6, .16), cream, .3), ((x * .33, -.50, 1.70), (.27, .5, .10), cream, .2), ((x * .25, -.60, 1.53), (.17, .6, .135), dark, .15), ((x * .40, -.50, 1.44), (.19, .6, .12), dark, .15))],
                                                          ((0, -.62, 1.36), (.18, .4, .13), "#FBF0DC", .3), ((0, -.60, 1.70), (.055, .5, .22), dark, .5)])
    for x in (-.245, .245): eye(s, x, 1.545, .10, .115, color="#160C0A", iris="#6B3E22", face=.7)
    p, _ = s.at(0, 1.43); ball(p + Vector((0, -.03, .0)), (.075, .06, .055), mat("#1C1213", rough=.15, coat=1, sss=0)); smile(s, 0, 1.33, .085, .40, r=.014)
    if e.fx.get("tongue"): soft_try(sticker, s, .05, 1.285, ell(.035, .04), mat("#F0708A"), off=.02)
    fm, dm, cm = mat(fur, **k), mat(dark, **k), mat(cream, **k)
    for sx, n in ((-1, "earL"), (1, "earR")): tag([ball((sx * .43, .05, 1.90), (.18, .10, .18), fm), ball((sx * .435, -.03, 1.895), (.125, .06, .125), cm)], n, (sx * .36, 0, 1.80))
    for sx, n in ((-1, "armL"), (1, "armR")): cuffed(n, [(sx * .30, -.02, 1.00, .12), (sx * .47, -.08, .80, .135), (sx * .52, -.16, .60, .115)], fm, dm)
    for sx, n in ((-1, "legL"), (1, "legR")): lp, H = limb(n, [(sx * .22, 0, .40, .19), (sx * .24, -.02, .16, .15)]); tube(lp, fm); put(H, melt([ball((sx * .245, -.11, .095), (.17, .22, .095))] + [ball((sx * .245 + d, -.29, .07), (.06, .07, .06)) for d in (-.09, 0, .09)], dm, voxel=.016, smooth=4))
    # ringed tail, out to the viewer's right
    T = spline(move(part("tail", (.22, .26, .32)), [(.18, .26, .30, .13), (.46, .34, .24, .19), (.76, .30, .40, .215), (.84, .24, .72, .195), (.74, .20, .96, .12), (.66, .19, 1.03, .05)]), 12); n = 8; L = len(T) - 1
    for i in range(n): a, z = i * L // n, (i + 1) * L // n + 1; tube(T[a:z], cm if i % 2 == 0 else dm, n=1, caps=i in (0, n - 1))
    # goggles: up on the head, or pulled down over the eyes
    br, lens, le = mat("#C9973F", metal=.75, rough=.25, sss=0), mat("#141821", rough=.05, coat=1, sss=0), mat(brown, rough=.55); down = e.fx.get("goggles", 0.); gz, gy = 1.90 - .36 * down, -.36 - .22 * down
    for x in (-.19, .19):
        q = (x, gy, gz); nrm = (x * .5, -1, .55 * (1 - down)); hoop(q, .135, .036, br, normal=nrm); ball(q, (.115, .05, .115), lens, rot=Vector((0, -1, 0)).rotation_difference(Vector(nrm)).to_matrix().to_4x4()); u = Vector(nrm).normalized() * .055; ball(Vector(q) + u + Vector((-.04, 0, .04)), (.028, .012, .028), mat("#FFFFFF", glow=.9, sss=0))
    ball((0, gy - .02, gz), (.07, .035, .035), le); hoop((0, .02, gz - .03), .585 - .10 * (1 - down), .034, le, normal=(0, .30 * (1 - down), 1), sy=.84)
    sc = mat("#C4503A", rough=.9, sheen=.5, grain=.6, coat=0); hoop((0, -.02, 1.13), .375, .095, sc, sy=.92); hoop((0, -.04, 1.04), .39, .08, sc, normal=(.05, 0, 1), sy=.92)
    tag([tube([(.20, -.40, 1.05, .10), (.25, -.46, .88, .105), (.27, -.48, .70, .11), (.28, -.48, .58, .105)], sc, flat=.32, up=(0, -1, 0))] + [tube([(.28 + d, -.485, .56, .022), (.28 + d, -.49, .49, .016)], sc) for d in (-.07, -.023, .023, .07)], "tail", (.2, -.4, 1.05))
    strap(s, [(.26, .98), (.10, .86), (-.10, .74), (-.24, .67)], .036, le); q, _ = s.at(.12, .875, .035); box(q, (.10, .03, .08), .012, br, rot=(0, 35, 0))
    B = Matrix.Translation((-.36, -.40, .52)) @ Matrix.Rotation(math.radians(-16), 4, "Z"); lt = mat("#96602F", rough=.5)
    put(B, box((0, 0, 0), (.33, .15, .30), .05, le), box((0, -.035, .06), (.35, .14, .18), .05, lt), plate([(v[0] * 1., v[1]) for v in (star(.055)(2 * math.pi * i / 20) for i in range(20))], .02, br, Matrix.Translation((0, -.125, .065)), r=0), ball((0, -.10, -.045), (.028, .02, .028), br))
    if not e.fx.get("wrench"): st = mat("#BFC7D2", metal=.8, rough=.25, sss=0); put(B, box((.03, 0, .20), (.055, .035, .18), .015, st), hoop((.03, 0, .30), .045, .022, st, normal=(0, 1, 0), n=16))
    return dict(top=2.12, wide=1.9, neck=(1.0, 1.25))


def puddle():
    about(tone="#D9CDF3", front=(-.76, .62, .22), brow="#7E6BC0"); e = rig.now
    B = [((0, 0, 1.03), (.62, .50, .52)), ((-.44, .0, 1.24), .34), ((.44, .0, 1.24), .34), ((-.56, 0, .95), .30), ((.56, 0, .95), .30), ((0, .02, 1.40), (.42, .38, .34)), ((-.30, -.02, .72), .30), ((.30, -.02, .72), .30), ((0, -.04, .68), .30), ((-.25, .25, 1.1), .38), ((.25, .25, 1.1), .38)]
    b = melt([ball(c, r) for c, r in B], mat("#F1EDFC"), smooth=7); s = Skin(b)
    b.data.materials[0] = mat("#F1EDFC", rough=.5, sss=.5, grad=(.50, "#AD98EC", 1.10, "#F5F1FE"), spots=[blush(s, -.42, .99, .145, "#FF8FB4"), blush(s, .42, .99, .145, "#FF8FB4")])
    for x in (-.32, .32): eye(s, x, 1.19, .125, .13, color="#141433", iris="#34408F")
    grin(s, 0, 1.13, .125, .145)
    lm = mat("#D5C8F6", rough=.5, sss=.4); boot, sole = mat("#FBB917", rough=.2, coat=1, sss=.1), mat("#E39A0C", rough=.35)
    for sx, n in ((-1, "armL"), (1, "armR")):
        A, H = limb(n, [(sx * .62, -.02, .88, .13), (sx * .76, -.08, .78, .13), (sx * .86, -.12, .68, .13)]); E = Vector((sx * .86, -.12, .68))
        melt([tube(A, None)] + [put(H, ball(E + Vector(d), r)) for d, r in (((0, 0, 0), .15), ((sx * .09, 0, .05), .11), ((sx * .05, 0, -.09), .11), ((-sx * .05, -.02, -.07), .11))], lm, smooth=5)
    for sx, n in ((-1, "legL"), (1, "legR")):
        lp, H = limb(n, [(sx * .25, 0, .60, .155), (sx * .26, 0, .30, .15)]); tube(lp, lm)
        put(H, melt([tube([(sx * .26, .02, .14, .165), (sx * .26, .02, .42, .175)], None), ball((sx * .27, -.12, .145), (.185, .27, .14))], boot, voxel=.016, smooth=6), hoop((sx * .26, .02, .435), .165, .038, boot), ball((sx * .27, -.09, .045), (.205, .31, .045), sole))
    k, dz = e.sizes.get("cloud", 1.), e.fx.get("cloud", 0.); C = Matrix.Translation((0, -.04 - .10 * (dz < 0), 1.62 + dz)) @ Matrix.Scale(k, 4)
    cl = put(C, melt([ball(c, r) for c, r in (((0, 0, .24), .26), ((-.27, 0, .10), .20), ((.28, 0, .10), .20), ((0, -.04, .06), .21), ((.13, .02, .20), .20), ((-.14, .02, .18), .20), ((0, .0, .12), .24))], mat("#77AEF5", rough=.35, sss=.35, coat=.4), voxel=.018, smooth=14)); tag(cl, "hair", (0, 0, 1.6))
    dm = mat("#4E93F0", rough=.08, coat=1, sss=.1, glow=.12)
    for x in e.fx.get("drops", (-.26, .26)): tag(put(C, tube([(x, -.21, .03, .012), (x, -.225, -.06, .045), (x, -.225, -.11, .055)], dm)), "hair", (0, 0, 1.6))
    return dict(top=2.12, wide=2.0, neck=(.7, 1.4))


def scrib():
    paper = dict(rough=.85, sss=.12, coat=0, grain=.12); C, P, S_, L, G = (mat(c, **paper) for c in ("#FBEBD3", "#F9C09A", "#F08F72", "#DCC6E0", "#F0A42E")); about(tone="#F3DDBD", front=(-.60, .33, .20), brow="#A8623A"); e = rig.now
    if e.fx.get("plane"):   # folded into a paper plane, eyes on its near side
        up = e.fx["plane"]; o = [sheet([(-.98, -.10, .62), (.80, -.42, .74), (.62, .0, .60)], P), sheet([(-.98, -.10, .62), (.62, .0, .60), (.80, .46, .86)], C), sheet([(-.98, -.10, .62), (.62, -.02, .60), (.56, -.06, .26)], S_), sheet([(.62, .0, .60), (.80, -.42, .74), (.72, -.20, .80)], L)]
        s = Skin(o[0], o[2]); m = mat("#1A1018", sss=0, rough=.1, coat=1); W = mat("#FFFFFF", glow=1, sss=0)
        body = [ball((x, -.36, z), (.085, .05, .10), m) for x, z in ((-.02, .74), (.30, .78))] + [ball((x - .028, -.41, z + .035), (.030, .012, .034), W) for x, z in ((-.02, .74), (.30, .78))] + [ball((x, -.34, .62), (.06, .02, .035), mat("#FF9E8A")) for x in (-.14, .44)]
        put(Matrix.Translation((0, 0, .06)) , *(o + body)); return dict(top=1.65, wide=2.1, neck=(5, 6))
    V = [(0, -.06, 1.23), (-.54, -.04, .74), (0, -.02, .24), (.54, -.04, .74), (0, -.44, .50), (0, .34, .74), (0, -.26, 1.0)]
    b = solid(V, [(0, 1, 6), (0, 6, 3), (6, 1, 4), (6, 4, 3), (1, 2, 4), (3, 4, 2), (0, 5, 1), (0, 3, 5), (1, 5, 2), (3, 2, 5)], C); s = Skin(b)
    b.data.materials[0] = mat("#FBEBD3", **paper, spots=[blush(s, -.30, .70, .075, "#FF9C8C"), blush(s, .30, .70, .075, "#FF9C8C")])
    for x in (-.205, .205): eye(s, x, .84, .095, .105, color="#24120E", iris="#6A3620", face=.8)
    grin(s, 0, .775, .085, .115)
    for sx, n in ((-1, "armL"), (1, "armR")):
        A, _ = limb(n, [(sx * .42, .0, .84, .1), (sx * .70, .03, 1.00, .1), (sx * .98, .06, 1.20, .1)]); r0, r1 = Vector((sx * .56, .06, .36)), Vector(A[-1][:3]) - Vector(A[0][:3]); q = r0.rotation_difference(r1); fold = min(1.1, r1.length / r0.length)
        M = part("wingL" if sx < 0 else "wingR", (sx * .42, 0, .84)) @ Matrix.Translation(A[0][:3]) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((fold, 1, fold, 1)) @ Matrix.Translation((-sx * .42, 0, -.84)); X = lambda x, y, z: (sx * x, y, z)
        put(M, sheet([X(.98, .06, 1.20), X(.24, .05, 1.00), X(.44, -.02, .78)], P), sheet([X(.98, .06, 1.20), X(.44, -.02, .78), X(.52, .04, .62)], S_), sheet([X(.86, .09, 1.00), X(.48, .03, .80), X(.66, .06, .58)], L), sheet([X(.72, .11, .68), X(.44, .04, .76), X(.50, .05, .50)], P))
    k = e.sizes.get("crest", 1.); H = part("hair", (0, .02, 1.08), "X") @ Matrix.Translation((0, 0, 1.08)) @ Matrix.Diagonal((k, 1, max(.25, k), 1)) @ Matrix.Translation((0, 0, -1.08))
    put(H, sheet([(0, -.04, 1.62), (-.13, .02, 1.28), (0, -.04, .95)], C), sheet([(0, -.04, 1.62), (0, -.04, .95), (.13, .02, 1.28)], C), sheet([(-.30, .04, 1.44), (-.32, .06, .90), (-.02, .04, 1.0)], S_), sheet([(-.30, .04, 1.44), (-.02, .04, 1.0), (-.06, .05, 1.32)], P),
        sheet([(.36, .04, 1.46), (.05, .04, 1.0), (.17, .03, .98)], S_), sheet([(.36, .04, 1.46), (.17, .03, .98), (.33, .06, .90)], P), sheet([(.50, .07, 1.22), (.16, .07, 1.05), (.40, .07, .84)], C),
        *(sheet([(a[0], .06 + .02 * i, a[1]), (b_[0], .06 + .02 * i, b_[1]), (c[0], .0 + .02 * i, c[1]), (d[0], .0 + .02 * i, d[1])], G) for i, (a, b_, c, d) in enumerate((((-.14, 1.0), (-.30, .94), (-.52, 1.26), (-.41, 1.28)), ((-.41, 1.28), (-.52, 1.26), (-.51, 1.46), (-.42, 1.42)), ((-.42, 1.42), (-.51, 1.46), (-.36, 1.56), (-.34, 1.49)), ((-.34, 1.49), (-.36, 1.56), (-.27, 1.52), (-.30, 1.47))))))
    sheet([(.44, .06, .24), (.10, .06, .44), (.30, .06, .62)], P); sheet([(.44, .06, .24), (.30, .06, .62), (.46, .07, .52)], S_)
    wood, lead, og = mat("#F0C892", rough=.7), mat("#3E3A44", rough=.4, sss=0), mat("#EE9A2E", rough=.5)
    for sx, n in ((-1, "legL"), (1, "legR")):
        put(leg(n, (sx * .17, 0, .40), (sx * .22, -.04, .03)), tube([(sx * .16, 0, .42, .062), (sx * .20, -.03, .17, .062)], og, seg=6, n=3, caps=False), tube([(sx * .20, -.03, .175, .062), (sx * .218, -.04, .055, .020)], wood, n=3, caps=False), tube([(sx * .217, -.04, .062, .022), (sx * .222, -.042, .012, .010)], lead, n=3))
    return dict(top=1.65, wide=2.1, neck=(.35, 1.1))


def zip():
    shell, dark, og, cy = "#F4F1EC", "#3C4557", "#EE8434", "#36E0F2"; about(tone="#0E1526", front=(-.56, .64, .17)); e = rig.now
    W, D, O, St = mat(shell, rough=.28, coat=.6, sss=.15), mat(dark, rough=.35, sss=0, coat=.3), mat(og, rough=.45), mat("#8C97A8", rough=.3, sss=0, metal=.3)
    h = box((0, 0, 1.44), (1.08, .90, .86), .36, W, seg=16); s0 = Skin(h)
    v = sticker(s0, 0, 1.43, lambda t: (.405 * math.copysign(abs(math.cos(t)) ** .55, math.cos(t)), .275 * math.copysign(abs(math.sin(t)) ** .55, math.sin(t))), mat("#0B1224", rough=.06, coat=1, sss=0), off=.035, rings=14, seg=72); s = Skin(h, v)
    soft_try(sticker, s, -.25, 1.60, ell(.09, .035), mat("#2B3A5C", rough=.1, sss=0), off=.004)
    C, C2 = mat(cy, glow=1.0 * (.4 + .6 * e.glow), sss=0), mat("#0AA0E8", glow=.7 * (.4 + .6 * e.glow), sss=0)
    for sd in (-1, 1):
        x, z = sd * .215 + e.look[0] * .045, 1.45 + e.look[1] * .04
        if e.eyes in ("closed", "happy"): k = 1 if e.eyes == "happy" else -.15; line(s, [(x + .085 * t, z + k * (.09 * (1 - t * t) - .03)) for t in (-1, -.5, 0, .5, 1)], .024, C, off=.012); continue
        lid = e.lid or 0; tip = .30 * sd if e.brows == "sad" else -.30 * sd if e.brows == "focus" else 0
        f = lambda rx, rz: (lambda t: (rx * math.cos(t), min(rz * math.sin(t), rz * (1 - 2 * lid) - tip * rx * math.cos(t) - (.02 if tip else 0))))
        sticker(s, x, z, f(.082, .125), C, off=.012); soft_try(sticker, s, x, z - .01, f(.045, .078), C2, off=.018)
    if e.tear: q, _ = s.at(.30, 1.31 - .07 * e.tear, .02); ball(q, (.030, .02, .036), mat("#6CC4F5", glow=.5, sss=0))
    if e.mouth in ("grin", "big"): w = .085 if e.mouth == "grin" else .11; sticker(s, 0, 1.30, lambda t: (w * math.cos(t), w * .8 * math.sin(t) if math.sin(t) < 0 else w * .1 * math.sin(t)), C, off=.012)
    elif e.mouth == "o": hoop(s.at(0, 1.275, .012)[0], .032, .012, C, normal=(0, -1, 0), n=16)
    else: line(s, [(.07 * t, 1.27 + (dict(sad=.035, flat=0).get(e.mouth, -.04)) * (1 - t * t)) for t in (-1, -.5, 0, .5, 1)], .015, C, off=.012)
    for sx in (-1, 1): ball((sx * .545, .0, 1.44), (.07, .19, .20), St); ball((sx * .585, .0, 1.44), (.05, .13, .14), mat("#A9B3C2", rough=.3, sss=0))
    tag([tube([(-.30, 0, 1.80, .055), (-.34, 0, 1.88, .035), (-.37, 0, 1.97, .032)], D), ball((-.385, 0, 2.03), .088, D)], "hair", (-.29, 0, 1.82))
    b = melt([ball((0, 0, .73), (.325, .27, .33)), ball((0, 0, .88), (.27, .23, .17))], W, smooth=6); sb = Skin(b); hoop((0, 0, 1.02), .17, .05, D); hoop((0, 0, .835), .285, .022, O, sy=.84)
    for sx, n in ((-1, "legL"), (1, "legR")):
        lp, H = limb(n, [(sx * .15, 0, .52, .115), (sx * .18, -.01, .36, .125), (sx * .20, -.02, .20, .115)]); tube(lp, W); ball(lp[0][:3], .125, D); put(H, hoop((sx * .20, -.02, .245), .10, .03, D), melt([ball((sx * .215, -.11, .125), (.185, .27, .125)), ball((sx * .21, -.02, .17), (.15, .16, .13))], D, voxel=.018, smooth=5), ball((sx * .215, -.10, .035), (.195, .285, .035), mat("#2A3142", rough=.5, sss=0)))
    hold = {"armL": [(-.30, -.02, .93, .10), (-.47, -.10, .72, .11), (-.27, -.32, .74, .10)], "armR": [(.30, -.02, .93, .10), (.43, -.06, .74, .11), (.47, -.12, .54, .10)]}
    for sx, n in ((-1, "armL"), (1, "armR")): A = hold[n]; P_, H = limb(n, A); tube(P_, W); ball(P_[0][:3], .118, D); E = Vector(A[-1][:3]); put(H, melt([ball(E, .115), ball(E + Vector((-sx * .08, -.05, .03)), .05)], D, voxel=.016, smooth=4))
    pc = e.fx.get("parcel", "back"); at = {"back": (-.44, .24, .80), "hands": (0, -.62, .74), "out": (0, -.80, .82)}[pc]; M = Matrix.Translation(at) @ Matrix.Rotation(math.radians(8 if pc == "back" else 0), 4, "Y")
    k = (.40, .30, .60) if pc == "back" else (.40, .30, .34); o = put(M, box((0, 0, 0), k, .035, mat("#E8913F", rough=.6)), box((0, 0, .03), (k[0] + .015, k[1] + .015, .07), .02, D), box((.0, 0, 0), (.07, k[1] + .015, k[2] + .015), .02, D))
    tag(o, "parcel", at)
    if pc == "back": tube([(-.24, .16, .98, .035), (-.25, -.08, 1.01, .036), (-.22, -.25, .88, .036), (-.24, -.27, .70, .036), (-.32, -.05, .58, .035)], D, flat=.6)
    return dict(top=2.13, wide=1.8, neck=(.98, 1.08))
