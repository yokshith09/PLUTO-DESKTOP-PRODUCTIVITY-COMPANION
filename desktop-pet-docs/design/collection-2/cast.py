"""The eleven characters of collection 2 as 3D models. One function per character, named by its id.

Render: python .claude/skills/pluto-character-studio/scripts/model/render.py desktop-pet-docs/design/collection-2 out [id ...]
"""
import rig
from toy import *

EYE = dict(color="#1A1018")


def waddles():
    navy, white = "#2F3854", "#FBF6EE"; about(tone=white, front=(-.76, .74, .24), brow=navy)
    b = melt([ball((0, 0, .80), (.66, .58, .72)), ball((0, -.01, 1.40), (.60, .54, .52))], None or mat(navy), smooth=10)
    s = Skin(b)
    # one white bib: two face lobes and the belly
    k = dict(rough=.45, sss=.35)
    face = [((x, -.52, 1.42), (.30, .50, .30), white, .06) for x in (-.21, .21)]
    k["sss"] = .12; b.data.materials[0] = mat(navy, spots=[((0, -.60, .72), (.50, .52, .60), white, .05), ((0, -.55, 1.22), (.40, .4, .20), white, .05), *face,
                                           blush(s, -.36, 1.27, .13), blush(s, .36, 1.27, .13)], **k)
    for x in (-.235, .235): eye(s, x, 1.47, .115, .14, **EYE)
    beak = mat("#F79A2E", rough=.35)
    p, _ = s.at(0, 1.33)
    ball(p + Vector((0, -.05, .012)), (.125, .13, .055), beak); ball(p + Vector((0, -.03, -.035)), (.085, .09, .035), mat("#E07F1C"))
    fl = mat(navy, sss=0)
    k["sss"] = .1
    tube(limb("armL", [(-.56, -.02, 1.08, .13), (-.80, -.06, .90, .19), (-.93, -.10, .66, .13)])[0], fl, flat=.4, up=(.4, -1, 0))
    tube(limb("armR", [(.56, -.02, 1.08, .13), (.82, -.06, 1.20, .19), (1.00, -.10, 1.42, .13)])[0], fl, flat=.45, up=(-.4, -1, 0))
    for x in (-.27, .27):
        ft = [ball((x * 1.1 + dx, -.38 - .10 * (dx == 0), .075), (.095, .17, .075)) for dx in (-.11, 0, .11)] + [ball((x, -.24, .09), (.19, .20, .09))]
        put(leg("legR" if x > 0 else "legL", (x, 0, .3), (x, -.24, .09)), melt(ft, beak, voxel=.014, smooth=5))
    for a, h in ((-26, .16), (4, .22), (30, .15)):
        t = math.radians(a); tag(tube([(0, .02, 1.88, .045), (math.sin(t) * h * .6, .0, 1.90 + h * .55, .035), (math.sin(t) * h * 1.3, -.03, 1.90 + h, .012)], fl), "hair", (0, 0, 1.88))
    # scarf: a ring of knitted stripes and one tail on the left
    cols = ["#2BB3A3", "#FFC845", "#F2607D"]; ms = [mat(c, rough=.8, sheen=.4, grain=.5, coat=0) for c in cols]
    n = 21
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1.12) / n
        tube([(.60 * math.cos(a), .55 * math.sin(a) - .01, 1.075 + .015 * math.sin(3 * a), .115) for a in (a0, (a0 + a1) / 2, a1)], ms[i % 3], n=4, flat=1.0, up=(0, 0, 1), caps=False)
    px, pz = -.24, 1.02
    for i in range(6):
        z0, z1 = pz - i * .085, pz - (i + 1.1) * .085
        tag(tube([(px - .010 * i, -.66 + .004 * i, z0, .115 + .006 * i), (px - .010 * (i + 1), -.66 + .004 * i, z1, .121 + .006 * i)], ms[i % 3], n=3, flat=.42, up=(0, -1, 0), caps=i in (0, 5)), "tail", (px, -.6, pz + .05))
    return dict(top=2.15, wide=2.2, neck=(.95, 1.45))


def mallow():
    cream = "#FFF3E0"; k = rig.now.fx.get("toast", 0.); about(tone="#F7E2C4", front=(-.82, .74, .22), brow="#B98A5E")
    pr = [(.02, .30), (.40, .30), (.56, .335), (.63, .42), (.66, .60), (.665, 1.0), (.65, 1.42), (.61, 1.62), (.52, 1.73), (.36, 1.775), (.02, 1.785)]
    pr = [tuple(p) for p in spline(pr, 8)]
    b = lathe(pr, mat(cream), seg=128, wave=lambda t, r, z: (r * (1 + .015 * math.sin(2 * t + 1)), z + .012 * math.sin(3 * t)))
    s = Skin(b)
    b.data.materials[0] = mat(cream, rough=.6, sss=.5, coat=.05, grad=(1.18 - 1.7 * k, "#E9AE66" if k > .9 else cream, 1.80 - 1.15 * k, "#D98E45"), spots=[blush(s, -.34, .90, .13, "#FF9E9A"), blush(s, .34, .90, .13, "#FF9E9A")])
    awake = rig.now.fx.get("awake") or k > .9; lid = mat("#F7E2C4", rough=.6, sss=.4, coat=.05)
    for x in (-.24, .24): eye(s, x, 1.07, .12, .135, lid=0 if awake else .36, lid_mat=lid, **EYE)
    smile(s, 0, .93, .075, .5)
    lm = mat("#E9AE66" if k > .9 else cream, rough=.6, sss=.5, coat=.05)
    for x, n in ((-.25, "legL"), (.25, "legR")): put(leg(n, (x, 0, .5), (x, -.10, .17)), ball((x, -.10, .17), (.19, .24, .17), lm))
    for sx, n in ((-1, "armL"), (1, "armR")): tube(limb(n, [(sx * .60, -.10, .86, .10), (sx * .76, -.20, .70, .115), (sx * .78, -.26, .60, .10)])[0], lm)
    return dict(top=1.85, wide=1.9, neck=(.4, 1.7))


def gilly():
    pink, deep, cream = "#F9BCC8", "#EE6A86", "#FFE9E4"; about(tone="#F3A9B8", front=(-.62, .66, .20), brow="#C04F6C")
    legs = [limb(n, [(x, -.02, .34, .17), (x * 1.09, -.08, .15, .16)]) for x, n in ((-.22, "legL"), (.22, "legR"))]; tail = part("tail", (.10, .28, .42))
    b = melt([ball((0, 0, 1.30), (.72, .56, .54)), ball((0, .02, .58), (.42, .37, .44)), ball((0, 0, .90), (.34, .32, .24)),
              tube(limb("armL", [(-.36, -.06, .80, .12), (-.50, -.22, .62, .115), (-.44, -.36, .50, .10)])[0], None), tube(limb("armR", [(.36, -.06, .80, .12), (.60, -.24, .74, .115), (.74, -.34, .88, .11)])[0], None),
              tube(legs[0][0], None), tube(legs[1][0], None),
              put(legs[0][1], ball((-.25, -.18, .10), (.16, .20, .10))), put(legs[1][1], ball((.25, -.18, .10), (.16, .20, .10))),
              tube(move(tail, [(.10, .28, .42, .24), (.46, .42, .30, .20), (.80, .36, .40, .13), (.98, .28, .62, .05)]), None)], mat(pink), smooth=9)
    s = Skin(b)
    fr = [((x, -.55, z), (.035, .3, .032), deep, .5) for x, z in ((-.10, 1.66), (.02, 1.72), (.13, 1.65))]
    b.data.materials[0] = mat(pink, rough=.38, sss=.4, spots=[((0, -.40, .56), (.27, .40, .34), cream, .3), blush(s, -.48, 1.12, .14, "#F2708C"), blush(s, .48, 1.12, .14, "#F2708C"), *fr])
    # a soft fin along the tail
    fin = mat("#C9A3EC", rough=.4, sss=.4)
    tube(move(tail, [(.34, .40, .52, .05), (.66, .42, .62, .13), (.96, .32, .86, .12), (1.06, .26, .98, .03)]), fin, flat=.3)
    eye(s, -.36, 1.33, .125, .15, **EYE); eye(s, .36, 1.33, .125, .15, **EYE)
    smile(s, 0, 1.17, .12, .5)
    br = mat("#C04F6C", sss=0)
    if not rig.now.brows: line(s, [(-.46, 1.555), (-.37, 1.595), (-.28, 1.575)], .016, br); line(s, [(.27, 1.60), (.36, 1.66), (.46, 1.64)], .016, br)
    # gills: three soft plumes on each side
    g = mat(deep, rough=.5, sss=.4)
    for sx in (-1, 1):
        for a, z, l in ((52, 1.62, .46), (14, 1.40, .52), (-22, 1.17, .42)):
            t = math.radians(a); d = Vector((sx * math.cos(t), 0, math.sin(t))); n = Vector((-sx * math.sin(t), 0, math.cos(t)))
            p0 = Vector((sx * (.60 if a != 52 else .50), .04, z)); parts = []
            pts = [p0 + d * l * f + n * .06 * math.sin(math.pi * f) for f in (0, .35, .7, 1)]
            parts.append(tube([(*p, r) for p, r in zip(pts, (.075, .06, .05, .035))], None))
            for f in (.30, .50, .70, .88, 1.0):
                q = p0 + d * l * f + n * .06 * math.sin(math.pi * f); w = .17 * (1 - .45 * abs(f - .55) / .55)
                for sd in ((-1, 1) if f < 1 else (0,)):
                    e = (d * .75 + n * sd).normalized() if sd else d
                    parts.append(tube([(*q, .034), (*(q + e * w * .55), .045), (*(q + e * w), .036)], None, n=4, seg=14))
            tag(melt(parts, g, voxel=.013, smooth=4), "gillL" if sx < 0 else "gillR", p0)
    return dict(top=2.0, wide=2.5, neck=(.75, 1.05))


def lumi():
    gold, brown, glow = "#FFCF6B", "#4B3A63", "#FFE45C"; about(tone="#F2BE55", front=(-.66, .74, .20), brow=brown); lit = rig.now.glow
    ab = melt([ball((0, .04, .66), (.47, .43, .50))], mat(brown), smooth=3)
    ab.data.materials[0] = mat("#FFC61E", rough=.35, sss=.4, glow=.62 * lit, spots=[((0, -.42, .46), (.46, .5, .36), "#FFFAC8", 1.0)])
    for z, r, h in ((1.0, .37, .09), (.86, .455, .045)):   # shell bands over the lamp
        lathe([(r * .9, z - h - .02), (r + .03, z - h), (r + .035, z), (r * .93 + .02, z + h), (r * .7, z + h + .03)], mat(brown, rough=.35), loc=(0, .04, 0))
    b = melt([ball((0, 0, 1.40), (.62, .53, .52))], mat(gold), smooth=3); s = Skin(b)
    b.data.materials[0] = mat(brown, rough=.45, spots=[((-.20, -.56, 1.34), (.40, .52, .42), gold, .05), ((.20, -.56, 1.34), (.40, .52, .42), gold, .05), blush(s, -.40, 1.18, .12), blush(s, .40, 1.18, .12)])
    eye(s, -.255, 1.37, .15, .18, **EYE); eye(s, .255, 1.37, .15, .18, **EYE)
    grin(s, 0, 1.15, .085, .085)
    bm = mat(brown, rough=.4)
    for sx in (-1, 1):
        an = "gillL" if sx < 0 else "gillR"; tag(tube([(sx * .20, -.02, 1.84, .035), (sx * .27, -.05, 2.02, .03), (sx * .42, -.08, 2.13, .028)], bm), an, (sx * .20, 0, 1.84))
        tag(ball((sx * .45, -.08, 2.15), .075, mat("#FFE45C", glow=.7 * lit, sss=0)), "gillL" if sx < 0 else "gillR", (sx * .20, 0, 1.84))
        tube(limb("armL" if sx < 0 else "armR", [(sx * .36, -.18, .98, .055), (sx * .52, -.34, .88, .055), (sx * (.46 if sx < 0 else .66), -.44, .96 if sx < 0 else 1.02, .06)])[0], bm)
        lp, H = limb("legL" if sx < 0 else "legR", [(sx * .17, -.06, .28, .07), (sx * .20, -.14, .12, .07)]); put(H, ball((sx * .20, -.20, .10), (.15, .19, .10), bm)); tube(lp, bm)
        w = mat("#D9F3FF", rough=.2, sss=.1, coat=.6, alpha=.80)
        for d, l, wd, y in (((sx * .95, .25, .42), .86, .50, .34), ((sx * .95, .2, -.22), .62, .38, .30)):
            wn = "wingL" if sx < 0 else "wingR"; tag(tube([(*(Vector((sx * .20, y, 1.0)) + Vector(d).normalized() * l * t), wd / 2 * k) for t, k in ((0, .2), (.25, .6), (.55, .95), (.82, .9), (1, .5))], w, flat=.12, up=(0, -1, .0)), wn, (sx * .20, y, 1.0))
            v = mat("#8CC4DC", sss=0)
            for off in (-.10, .10):
                D = Vector(d).normalized(); nn = Vector((-D.z, 0, D.x))
                tag(tube([(*(Vector((sx * .20, y - .045, 1.0)) + D * l * t + nn * off * t), .008) for t in (.35, .6, .92)], v, n=4, seg=8), wn, (sx * .20, y, 1.0))
    return dict(top=2.25, wide=2.2, neck=(.95, 1.3))


def prickles():
    green, dark, light = "#6CC06E", "#3F9455", "#9ADB87"; about(tone="#86CE7C", front=(-.86, .66, .22), brow="#2F6E42")
    R = [tuple(p) for p in spline([(.03, .16), (.36, .20), (.60, .42), (.70, .82), (.64, 1.24), (.42, 1.52), (.03, 1.60)], 10)]
    N = 11
    def rib(t, r, z):
        front = max(0, -math.sin(t)); f = 1 - .75 * front ** 4
        return r * (1 + .055 * f * (abs(math.cos(N * t / 2 + math.pi * (N % 2) / 4)) ** .7 - .6)), z
    b = lathe(R, mat(green), seg=240, wave=rib); s = Skin(b)
    b.data.materials[0] = mat(green, rough=.45, sss=.25, grad=(.15, dark, 1.25, green), spots=[((0, -.62, .86), (.58, .5, .50), light, .9), blush(s, -.40, .80, .12, "#FF9C6E"), blush(s, .40, .80, .12, "#FF9C6E")])
    lm = mat(green, rough=.45, grad=(.0, dark, .9, green))
    al, HL = limb("armL", [(-.60, -.04, .78, .15), (-.88, -.08, .76, .15), (-.96, -.10, .96, .14), (-.95, -.10, 1.10, .12)]); ar, HR = limb("armR", [(.60, -.04, .72, .15), (.80, -.14, .58, .15), (.84, -.20, .46, .13)])
    melt([tube(al, None)], lm, smooth=4); melt([tube(ar, None)], lm, smooth=4)
    for x, k in ((-.27, "legL"), (.27, "legR")): put(leg(k, (x, 0, .4), (x, -.14, .13)), ball((x, -.14, .13), (.20, .25, .13), lm))
    sp = mat("#FFF3D0", rough=.5)
    def spike(p, n, r=.026, l=.062, H=Matrix()): ball((0, 0, 0), (r, r, l), sp, seg=16).matrix_world = H @ Matrix.Translation(p + n * l * .55) @ Vector((0, 0, 1)).rotation_difference(n).to_matrix().to_4x4()
    for x, z in ((-.58, 1.10), (-.62, .50), (-.36, 1.36), (.36, 1.34), (.58, 1.12), (.63, .55), (-.30, .42), (.28, .40), (0, .36), (-.12, 1.26), (.16, 1.20), (-.655, .80), (.665, .86)): spike(*s.at(x, z, -.01))
    for p, n in (((-1.10, -.12, .86), (-1, -.3, .1)), ((-.95, -.24, .98), (0, -1, .1)), ((-1.0, -.1, 1.21), (-.2, -.2, 1)), ((.95, -.24, .56), (.8, -.6, 0)), ((.80, -.32, .60), (0, -1, .1))): spike(Vector(p), Vector(n).normalized(), l=.05, H=HL if p[0] < 0 else HR)
    eye(s, -.25, .98, .115, .14, **EYE); eye(s, .25, .98, .115, .14, **EYE)
    smile(s, 0, .80, .08, .5)
    # flower
    bloom = rig.now.fx.get("bloom", 1.); c = Vector((.10, -.10, 1.60)); up = Vector((.15, -.45, 1)).normalized(); a = up.orthogonal().normalized(); e = up.cross(a)
    for ring, (l, w, lift, col) in enumerate(((.40, .25, .30, "#F77FA8"), (.27, .19, .85, "#FFABC6"))):
        for k in range(8 - ring * 2):
            t = 2 * math.pi * (k + .5 * ring) / (8 - ring * 2); d = a * math.cos(t) + e * math.sin(t) + up * lift
            d = (d + up * (1 - bloom) * 2.2).normalized(); tag(petal(c, d, l * (.75 + .25 * bloom), w * (.7 + .3 * bloom), mat(col, sss=.4), thick=.28, up=up, curl=.12 - .5 * (1 - bloom)), "hair", c)
    tag(ball(c + up * .07, .085, mat("#FFD24A", rough=.6, grain=.4)), "hair", c)
    return dict(top=2.0, wide=2.2, neck=(.3, 1.5))


def ember():
    teal, lilac, belly = "#74D3C2", "#B49BEE", "#D9C8FA"; about(tone="#5FBFAE", front=(-.72, .62, .20), brow="#3E9C8E"); tail = part("tail", (.12, .28, .36))
    legs = [leg(n, (x, 0, .45), (x, -.16, .16)) for x, n in ((-.29, "legL"), (.29, "legR"))]
    b = melt([ball((0, 0, 1.38), (.61, .53, .50)), ball((0, -.40, 1.18), (.30, .23, .17)), ball((0, .02, .58), (.45, .41, .46)), ball((0, 0, .92), (.33, .31, .25)),
              tube(limb("armL", [(-.34, -.08, .82, .13), (-.50, -.26, .66, .12), (-.42, -.42, .58, .11)])[0], None), tube(limb("armR", [(.34, -.08, .82, .13), (.52, -.26, .68, .12), (.44, -.42, .60, .11)])[0], None),
              put(legs[0], ball((-.29, -.16, .16), (.21, .28, .16))), put(legs[1], ball((.29, -.16, .16), (.21, .28, .16))),
              tube(move(tail, [(.12, .28, .36, .24), (.52, .36, .22, .18), (.84, .22, .28, .12), (.98, .10, .50, .08)]), None)], mat(teal), smooth=9)
    s = Skin(b)
    b.data.materials[0] = mat(teal, rough=.5, sss=.3, coat=.15, spots=[((0, -.42, .62), (.29, .32, .42), belly, .06), blush(s, -.45, 1.17, .11, "#F39AB5"), blush(s, .45, 1.17, .11, "#F39AB5")])
    ln = mat("#A88FE0", sss=0)
    for z, w in ((.86, .17), (.71, .24), (.55, .26), (.40, .22)): line(s, [(-w, z + .015), (0, z - .015), (w, z + .015)], .011, ln)
    eye(s, -.29, 1.475, .135, .155, face=.75, **EYE); eye(s, .29, 1.475, .135, .155, face=.75, **EYE)
    for x in (-.09, .09): p, n = s.at(x, 1.255); ball(p, (.022, .012, .028), mat("#3E8C82", sss=0))
    smile(s, 0, 1.10, .13, .42)
    br = mat("#3E9C8E", sss=0)
    if not rig.now.brows: line(s, [(-.38, 1.70), (-.29, 1.735), (-.20, 1.71)], .016, br); line(s, [(.20, 1.71), (.29, 1.735), (.38, 1.70)], .016, br)
    hm, em = mat(lilac, rough=.4), mat(teal, rough=.5, sss=.3)
    for sx in (-1, 1):
        tube([(sx * .27, .02, 1.78, .12), (sx * .33, .02, 1.94, .09), (sx * .33, -.01, 2.08, .035)], hm)
        tag([petal((sx * .54, .05, 1.52), (sx * 1, .05, .35), .40, .26, em, thick=.5), petal((sx * .58, -.02, 1.535), (sx * 1, .0, .35), .27, .15, mat(belly), thick=.4)], "earL" if sx < 0 else "earR", (sx * .5, .05, 1.5))
        # wing: a scalloped skin on a bent arm
        o = [(0, 0), (.16, .30), (.46, .46), (.74, .34), (.70, .16), (.60, .06), (.48, .10), (.40, -.04), (.28, .0), (.18, -.12)]
        o = [(sx * x, z) for x, z in spline(o, 6)]
        wn, wp = "wingL" if sx < 0 else "wingR", (sx * .26, .35, .84); tag(plate(o[::sx], .05, hm, Matrix.Translation((sx * .26, .36, .84)), r=.022), wn, wp)
        tag(tube([(sx * .26, .35, .84, .05), (sx * .42, .34, 1.15, .055), (sx * .72, .34, 1.31, .05), (sx * 1.01, .35, 1.18, .035)], em), wn, wp)
    for x, y, z, r in ((0, -.02, 1.87, .10), (0, .22, 1.80, .10)): ball((x, y, z), (.05, .10, r), hm)
    fl = [tube([(.98, .08, .50, .09), (1.02, .06, .66, .15), (.98, .04, .82, .10), (1.06, .02, .97, .02)], None), tube([(1.05, .06, .62, .09), (1.14, .04, .76, .06), (1.15, .03, .86, .015)], None)]
    sad = rig.now.glow < .7
    fm = melt(fl, mat("#FF8A3D", glow=.35 * rig.now.glow, sss=.2, grad=(.52, "#BFE3FF" if sad else "#FFD65A", .92, "#5E8FD6" if sad else "#FF6A3D")), voxel=.012, smooth=4)
    k = .55 if sad else rig.now.sizes.get("flame", 1); put(tail @ Matrix.Translation((.98, .08, .46)) @ Matrix.Diagonal((k, k, k * (1 + .10 * math.sin(4 * math.pi * rig.now.t)), 1)) @ Matrix.Translation((-.98, -.08, -.46)), fm)
    return dict(top=2.15, wide=2.35, neck=(.80, 1.10))


def sunny():
    gold, face, green, dk = "#FFB81C", "#FFE08C", "#6DB84C", "#4C9440"; about(tone="#F2C95E", front=(-.60, .62, .18), brow="#8A5327"); op = rig.now.fx.get("bloom", 1.)
    cz = 1.32
    pm = [mat(gold, rough=.5, sss=.3, spots=[((0, .05, cz), (.62, .5, .62), "#F28A17", .8)]), mat("#FFCB3A", rough=.5, sss=.3, spots=[((0, .0, cz), (.60, .5, .60), "#F79C1C", .8)])]
    for ring, (n, l, w, y, ph) in enumerate(((15, .46, .30, .16, 0), (15, .40, .27, .04, .5))):
        for k in range(n):
            t = 2 * math.pi * (k + ph) / n; d = (math.cos(t), -.12 - 1.5 * (1 - op), math.sin(t))
            petal((.44 * math.cos(t), y, cz + .44 * math.sin(t)), d, l, w, pm[ring], thick=.25, curl=.06)
    tube([(.50 * math.cos(t), -.10, cz + .50 * math.sin(t), .085) for t in (2 * math.pi * k / 24 + 1.5 for k in range(26))], mat("#8A5327", rough=.8, grain=.9, coat=0), n=4, caps=False)
    b = ball((0, -.06, cz), (.49, .30, .49), mat(face), seg=96); s = Skin(b)
    b.data.materials[0] = mat(face, rough=.5, sss=.4, spots=[blush(s, -.30, cz - .12, .10), blush(s, .30, cz - .12, .10)])
    eye(s, -.20, cz + .06, .10, .125, **EYE); eye(s, .20, cz + .06, .10, .125, **EYE)
    grin(s, 0, cz - .10, .10, .11)
    gm = mat(green, rough=.5, sss=.25, grad=(.1, dk, .9, green)); legs = [limb(n, [(x * .15, .02, .26, .11), (x * .17, -.02, .10, .11)]) for x, n in ((-1, "legL"), (1, "legR"))]
    melt([ball((0, .06, .50), (.31, .28, .34)), tube([(0, .06, .70, .20), (0, .06, .95, .13)], None), tube(legs[0][0], None), tube(legs[1][0], None),
          put(legs[0][1], ball((-.19, -.10, .085), (.14, .19, .085))), put(legs[1][1], ball((.19, -.10, .085), (.14, .19, .085)))], gm, smooth=6)
    lf = mat("#7CC957", rough=.45, sss=.3); vein = mat(dk, sss=0)
    for k in range(7):   # a skirt of leaves
        t = math.pi * (1.0 + k / 6); petal((.20 * math.cos(t), .06 + .20 * math.sin(t), .74), (math.cos(t) * .8, math.sin(t) * .8, -.75), .36, .22, lf, thick=.25, up=(math.cos(t), math.sin(t), .6))
    for sx, d, l in ((-1, (-1, -.25, -.45), .52), (1, (1, -.25, .55), .54)):
        D = Vector(d).normalized(); S = Vector((sx * .22, -.02, .66)); H = limb("armL" if sx < 0 else "armR", [(*(S + D * l * t), .1) for t in (0, .5, 1)])[0]; D = (Vector(H[-1][:3]) - S).normalized(); l = max(l * .8, (Vector(H[-1][:3]) - S).length)
        petal(S, D, l, .25, lf, thick=.35, up=(0, -1, .1))
        tube([(*(Vector((sx * .22, -.075, .66)) + D * l * t), .010) for t in (.2, .5, .85)], vein, n=4, seg=8)
    return dict(top=2.25, wide=2.0, neck=(.60, .95))


def moony():
    c, R, ox = 1.04, .60, .16; about(tone="#F5D88A", front=(-.62, .62, .20), brow="#5A3A2C"); e = rig.now; lit = e.glow; full = e.fx.get("full", 0.)
    ang = (108, 135, 178, 222, 262, 296, 324, 348); rad = (.22, .32, .43, .45, .37, .24, .12, .035)
    P = [(ox + R * math.cos(math.radians(a)), .0, c + R * math.sin(math.radians(a)), r) for a, r in zip(ang, rad)]
    m = tube(P, None, n=16, seg=64, flat=.85); b = melt([m] + ([ball((ox - .34 * (1 - full), 0, c - .26 * (1 - full)), (.36 + .46 * full, .30 + .16 * full, .36 + .46 * full))] if full else []), mat("#FFE9A6"), voxel=.02, smooth=6); s = Skin(b)
    fx, fz = ox + (R + .02) * math.cos(math.radians(214)), c + (R - .02) * math.sin(math.radians(214))
    b.data.materials[0] = mat("#FFE59A", rough=.5, sss=.45, glow=.16 * lit, spots=[blush(s, fx - .25, fz - .06, .095), blush(s, fx + .29, fz - .10, .095)])
    ink = mat("#5A3A2C", sss=0)
    for x in (-.17, .21):
        ex, ez = fx + x, fz + .09 - .02 * (x > 0)
        if e.eyes == "open" and e.fx.get("peek", 0) and (x > 0 or e.fx["peek"] > 1): eye(s, ex, ez, .078, .10, middle=fx, lid=max(.30, e.lid or 0), color="#1A1018"); continue
        if e.brows == "sad": line(s, [(ex - .09, ez + (.10 if x < 0 else .16)), (ex + .09, ez + (.16 if x < 0 else .10))], .014, ink)
        if e.tear and x > 0: q, _ = s.at(ex + .06, ez - .07 - .06 * e.tear, .02); ball(q, (.030, .02, .036), mat("#6CC4F5", rough=.08, sss=0, coat=1, glow=.25))
        line(s, [(ex - .10, ez + .02), (ex - .05, ez - .028), (ex + .05, ez - .028), (ex + .10, ez + .02)], .021, ink)
        for q in (-1, 1): line(s, [(ex + q * .085, ez + .0), (ex + q * .125, ez - .035)], .012, ink)
    smile(s, fx + .02, fz - .06, .065, .55, r=.015)
    # nightcap on the upper horn
    lil = mat("#A894EA", rough=.75, sheen=.5, grain=.25, coat=0); wool = mat("#FFFFFF", rough=.9, sheen=.6, grain=.8, coat=0)
    cap = melt([tube([(ox - .26, .0, 1.56, .37), (ox - .16, .0, 1.76, .30), (ox + .06, -.02, 1.93, .20), (ox + .36, -.05, 1.90, .13), (ox + .54, -.08, 1.68, .07)], None)], lil, smooth=6)
    ax = Vector((.45, 0, .89)).normalized(); u = ax.orthogonal().normalized(); v = ax.cross(u); q = Vector((ox - .30, 0, 1.50))
    band = melt([ball(q + (u * math.cos(t) + v * math.sin(t)) * .37 + Vector((0, 0, .012 * math.sin(5 * t))), .095, seg=20) for t in (2 * math.pi * k / 22 for k in range(22))], wool, voxel=.02, smooth=3)
    lift = Matrix.Translation((.16 * full, -.10 * full, .20 * full)) if full > .5 else Matrix(); hat = [cap, band, ball((ox + .57, -.10, 1.56), .125, wool)]; put(lift, *hat)
    tag(hat, "hair", (ox - .28, 0, 1.52))
    hand = mat("#FFE59A", rough=.5, sss=.4, glow=.10)
    for n, q in (("armL", (fx + .02, -.44, .42)), ("armR", (fx + .36, -.40, .40))):
        sh = (q[0] + .06 * side(n), -.22, .66); hp, H = limb(n, [(*sh, .08), (*q, .09)])
        if n in e.limbs: tube(hp, hand)
        put(H, ball(q, (.10, .10, .085), hand))
    cl = mat("#EDE6FF", rough=.7, sss=.5, coat=0, grad=(0, "#C9BDF5", .42, "#FFFFFF"))
    melt([ball((x, y, z), r) for x, y, z, r in ((-.72, 0, .20, .20), (-.50, -.16, .22, .22), (-.18, -.22, .19, .20), (.10, -.18, .22, .22), (.42, -.12, .21, .21), (.70, 0, .18, .18), (-.35, .15, .24, .24), (.05, .16, .24, .24), (.45, .14, .22, .22))], cl, smooth=4)
    return dict(top=2.1, wide=2.0, neck=(.30, 1.2))


def echo():
    shell, dk, label = "#F26D5B", "#C94A41", "#FFF1D6"; about(tone="#4A2C3A", front=(-.62, .72, .26), brow="#7A2A28"); e = rig.now
    z0 = 1.10
    ms = mat(shell, rough=.35)
    box((0, 0, z0), (1.62, .40, 1.08), .11, ms)
    box((0, -.045, z0 + .075), (1.38, .36, .78), .07, mat(label, rough=.5)); lab = box((0, -.05, z0 + .075), (1.36, .37, .76), .07, mat(label, rough=.5))
    s = Skin(lab); yf = s.at(0, z0 + .1)[0].y
    for i, col in enumerate(("#2FB5AC", "#FFC23C")): box((0, yf, z0 + .385 - i * .075), (1.36 - .02, .02, .055), .008, mat(col))
    plate([(-.50, 0), (-.42, .17), (.42, .17), (.50, 0)], .10, mat(dk, rough=.35), Matrix.Translation((0, -.255, z0 - .535)), r=.02)
    for x in (-.28, .28): ball((x, -.26, z0 - .455), (.032, .012, .032), mat("#7A2A28", sss=0))
    for x, z in ((-.735, .465), (.735, .465), (-.735, -.465), (.735, -.465)): ball((x, -.20, z0 + z), (.036, .02, .036), mat("#FFD9A0", metal=.6, rough=.3, sss=0))
    # the window and two reels that are its eyes
    box((0, yf - .005, z0 + .055), (1.10, .04, .40), .10 * .19, mat("#4A2C3A", rough=.25, coat=.8, sss=0))
    for x in (-.33, .33):
        def teeth(t, r, z): return (r * (1 + (.10 if r > .15 else 0) * max(0, math.cos(6 * t)) ** 3), z)
        d = lathe([(.02, 0), (.19, 0), (.205, .015), (.20, .035), (.17, .05), (.02, .055)], mat("#FFFFFF", rough=.3, sss=.1), wave=teeth)
        d.matrix_world = Matrix.Translation((x, yf - .02, z0 + .055)) @ Matrix.Rotation(math.radians(e.parts.get("reel", 0)), 4, "Y") @ Matrix.Rotation(math.radians(90), 4, "X")
        ink = mat("#1A1018", sss=0, rough=.2); ez = z0 + .055; sd = -1 if x < 0 else 1
        if e.brows: tube([(x - sd * .16 , yf - .07, z0 + (.40 if e.brows == "sad" else .33 if e.brows == "focus" else .40), .020), (x + sd * .16, yf - .07, z0 + (.31 if e.brows == "sad" else .40), .020)], mat("#7A2A28", sss=0))
        if e.tear and sd > 0: ball((x + .10, yf - .10, z0 - .10 - .10 * e.tear), (.035, .025, .045), mat("#6CC4F5", rough=.08, sss=0, coat=1, glow=.25))
        if e.eyes in ("closed", "happy"):
            k = 1 if e.eyes == "happy" else -1; tube([(x + .13 * t, yf - .085, ez + k * (.085 * (1 - t * t) - .035), .026) for t in (-1, -.5, 0, .5, 1)], ink); ball((x * 1.72, yf - .004, z0 - .205), (.085, .012, .055), mat("#F9929C")); continue
        lx, lz = e.look[0] * .035, e.look[1] * .03
        ball((x, yf - .075, z0 + .055), (.125, .05, .135), mat("#1A1018", rough=.08, coat=1, sss=0, spots=[((x, yf - .1, z0 - .05), (.12, .2, .09), "#5A3326", 1)]))
        if e.lid: box((x, yf - .085, ez + .16 - .10 * min(1, e.lid * 1.4)), (.30, .10, .16), .03, mat("#FFFFFF", rough=.4))
        ball((x - .042 + lx, yf - .118, z0 + .105 + lz - (.05 if e.lid else 0)), (.043, .012, .047), mat("#FFFFFF", glow=1, sss=0)); ball((x + .045 + lx, yf - .118, z0 + .0 + lz), (.018, .01, .02), mat("#FFFFFF", glow=1, sss=0))
        ball((x * 1.72, yf - .004, z0 - .205), (.085, .012, .055), mat("#F9929C"))
    sk = Skin(lab); grin(sk, 0, z0 - .175, .095, .085)
    skin, shoe = mat("#2FB5AC", rough=.4), mat("#FFC23C", rough=.4)
    for x in (-.32, .32):
        lp, H = limb("legL" if x < 0 else "legR", [(x, 0, .60, .085), (x * 1.04, -.02, .36, .08), (x * 1.06, -.02, .14, .08)]); tube(lp, skin); put(H, ball((x * 1.12, -.12, .11), (.16, .25, .11), shoe))
    hand = mat("#FFFFFF", rough=.5)
    ap, H = limb("armL", [(-.78, 0, 1.02, .075), (-.98, -.06, .88, .07), (-.94, -.18, .70, .07)]); tube(ap, skin); put(H, ball((-.92, -.22, .62), (.12, .11, .12), hand))
    ap, H = limb("armR", [(.78, 0, 1.06, .075), (1.0, -.05, 1.14, .07), (1.06, -.10, 1.36, .07)]); tube(ap, skin); put(H, melt([ball((1.07, -.12, 1.47), (.12, .10, .13)), tube([(1.0, -.13, 1.45, .045), (.90, -.14, 1.51, .045)], None)], hand, voxel=.012, smooth=3))
    # the tape: a loose ribbon on top, like a cowlick
    rb = mat("#7D5BE0", rough=.25, coat=.6)
    ts = e.sizes.get("tape", 1.); tag(tube([(x, y, 1.56 + (z - 1.56) * ts, r) for x, y, z, r in ((-.34, .10, 1.58, .07), (-.34, .08, 1.78, .075), (-.14, .05, 1.96, .075), (.12, .02, 1.94, .075), (.18, -.02, 1.78, .075), (.02, -.05, 1.72, .075), (-.05, -.08, 1.86, .075), (.12, -.11, 2.05, .075), (.38, -.13, 2.06, .07), (.56, -.14, 1.92, .055))], rb, flat=.16, up=(0, 1, 0), n=12), "hair", (-.1, 0, 1.6))
    return dict(top=2.15, wide=2.45, neck=(.3, 1.6))


def nib():
    blue, wood, pinkc = "#45AEEF", "#F3CDA0", "#F77F98"; about(tone="#3A9BD9", front=(-.70, .80, .20), brow="#1F5F94")
    def hexa(k):
        def f(t, r, z):
            a = (t + math.pi / 2 + math.pi / 6) % (math.pi / 3) - math.pi / 6; h = math.cos(math.pi / 6) / math.cos(a) * 1.07
            return r * (1 + (h - 1) * k), z
        return f
    H = hexa(.85)
    b = lathe([(.30, .88), (.497, .70), (.503, .705), (.505, .72)] + [(.505, .72 + .8 * i / 40) for i in range(1, 41)] + [(.44, 1.53)], mat(blue), seg=192, wave=lambda t, r, z: (H(t, r, z)[0], z + .055 * math.cos(6 * (t + math.pi / 2)) * max(0, 1 - (z - .70) / .2)))
    s = Skin(b)
    st = [((x, -.5, 1.1), (.035, .4, 9), "#8FD2FA", .5) for x in (-.285, .285)]
    b.data.materials[0] = mat(blue, rough=.35, spots=[*st, blush(s, -.30, 1.02, .10), blush(s, .30, 1.02, .10)])
    lathe([(.12, .17), (.16, .22)] + [(.16 + .333 * i / 20, .22 + .44 * i / 20) for i in range(1, 21)] + [(.494, .70), (.494, .86)], mat(wood, rough=.7, sss=.3, coat=0), seg=192, wave=lambda t, r, z: (r + (H(t, r, z)[0] - r) * min(1, max(0, (r - .16) / .30)), z))
    lathe([(.01, .03), (.05, .04), (.09, .09), (.135, .17), (.165, .225), (.15, .24)], mat("#3A3A48", rough=.35, sss=0), wave=lambda t, r, z: (r, z + (.018 * math.cos(6 * t) if z > .2 else 0)))
    lathe([(.46, 1.50), (.53, 1.51), (.545, 1.535), (.53, 1.56), (.515, 1.575), (.53, 1.59), (.545, 1.615), (.53, 1.64), (.515, 1.655), (.53, 1.67), (.54, 1.69), (.52, 1.715), (.46, 1.72)], mat("#FFD257", metal=.55, rough=.28, sss=0, coat=.4))
    pk = mat(pinkc, rough=.6, sss=.4)
    tag(melt([ball((0, 0, 1.70), (.47, .47, .24)), tube([(-.22, -.05, 1.84, .19), (-.10, -.10, 2.00, .17), (.16, -.14, 2.12, .13), (.36, -.16, 2.12, .07)], None), tube([(.12, -.05, 1.84, .18), (.32, -.08, 1.90, .14), (.50, -.10, 1.93, .07)], None), tube([(-.28, .0, 1.80, .16), (-.42, -.02, 1.90, .11), (-.45, -.04, 2.03, .06)], None)], pk, smooth=6), "hair", (0, 0, 1.68))
    eye(s, -.185, 1.19, .115, .14, face=.8, **EYE); eye(s, .185, 1.19, .115, .14, face=.8, **EYE)
    grin(s, 0, 1.015, .09, .095)
    lm, sh = mat(blue, rough=.4), mat("#FFD257", rough=.4)
    for x, n in ((-1, "legL"), (1, "legR")): lp, H = limb(n, [(x * .27, -.02, .46, .075), (x * .36, -.03, .30, .07), (x * .37, -.03, .14, .07)]); tube(lp, lm); put(H, ball((x * .40, -.12, .11), (.15, .24, .11), sh))
    ap, H = limb("armL", [(-.50, 0, 1.00, .075), (-.70, -.10, .86, .07), (-.70, -.22, .72, .07)]); tube(ap, lm); put(H, ball((-.70, -.25, .66), .105, lm))
    ap, H = limb("armR", [(.50, 0, 1.00, .075), (.72, -.06, 1.06, .07), (.82, -.12, 1.26, .07)]); tube(ap, lm); put(H, ball((.83, -.13, 1.34), .105, lm))
    return dict(top=2.25, wide=1.9, neck=(.5, 1.6))


def wobble():
    base, lime = "#E0529C", "#D6F25A"; about(tone="#C9468B", front=(-.76, .62, .24), brow="#8E2460")
    legs = [leg("legL", (-.38, 0, .4), (-.38, -.12, .13)), leg("legR", (.30, 0, .4), (.30, -.12, .11))]; fl, fr = part("gillL", (-.02, 0, 1.60)), part("gillR", (.40, 0, 1.60))
    b = melt([ball((-.08, 0, .62), (.68, .55, .52)), ball((.10, 0, 1.12), (.53, .46, .48)), ball((.20, 0, 1.40), (.40, .36, .34)),
              tube(move(fl, [(-.02, .0, 1.60, .15), (-.18, .0, 1.86, .11), (-.38, -.02, 1.94, .10)]), None), tube(move(fr, [(.40, .0, 1.60, .12), (.50, .0, 1.76, .10)]), None),
              tube(limb("armL", [(-.62, -.04, .80, .14), (-.90, -.10, .92, .13), (-1.02, -.14, 1.18, .15)])[0], None), tube(limb("armR", [(.55, -.04, .74, .13), (.78, -.14, .52, .14), (.82, -.20, .36, .16)])[0], None),
              put(legs[0], ball((-.38, -.12, .13), (.27, .30, .13))), put(legs[1], ball((.30, -.12, .11), (.20, .25, .11)))], mat(base), smooth=10)
    s = Skin(b)
    sp = [((x, y, z), (r, .4, r * .9), "#F7A8D0", .12) for x, y, z, r in ((-.52, -.42, .40, .11), (-.36, -.48, .28, .06), (.40, -.42, .52, .08), (-.66, -.25, .66, .05), (.44, -.3, 1.48, .06))]
    b.data.materials[0] = mat(base, rough=.3, sss=.3, coat=.5, spots=[*sp, blush(s, -.30, .93, .11, "#FF8A6B"), blush(s, .47, 1.02, .10, "#FF8A6B")])
    put(fl, ball((-.42, -.02, 1.95), .125, mat(lime, rough=.35))); put(fr, ball((.52, .0, 1.80), .10, mat(lime, rough=.35)))
    p, _ = s.at(-.12, 1.24); ball(p + Vector((0, .06, 0)), (.245, .20, .255), mat("#FFFFFF", rough=.15, sss=.2, coat=1), seg=64); w = ball((0, 0, -9), .01); sk = Skin(ball(p + Vector((0, .06, 0)), (.245, .20, .255), mat("#FFFFFF", rough=.15, sss=.2, coat=1), seg=64))
    eye(sk, -.10, 1.23, .15, .165, face=.8, color="#1A1018", iris="#2F8E7D")
    eye(s, .37, 1.30, .095, .115, middle=.2, **EYE)
    br = mat("#8E2460", sss=0)
    if not rig.now.brows: line(s, [(.26, 1.47), (.36, 1.53), (.46, 1.50)], .022, br)
    grin(s, .06, .90, .27, .19)
    p, _ = s.at(.16, .87); box(p + Vector((0, -.022, .0)), (.135, .06, .17), .028, mat("#FFFDF2", rough=.25, sss=.3), rot=(-6, 0, 4))
    return dict(top=2.1, wide=2.4, neck=(.55, 1.1))
