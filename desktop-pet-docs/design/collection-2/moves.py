"""What each character of collection 2 does its own way. Called for every frame after the shared pose (rig.row) is set:
name(pose, row, frame). The special's eight frames are here too: 0 and 7 are calm, 5 is the peak."""
import fx
import toy
from rig import sway
from mathutils import Matrix, Vector

UP = dict(armL=dict(raise_=62), armR=dict(raise_=62))


def arms(up): return dict(armL=dict(raise_=up), armR=dict(raise_=up))
def tuck(k): return dict(legL=dict(step=(0, k, 14)), legR=dict(step=(0, k, 14)))
def after(p, f): p.fx["after"] = f


def waddles(p, row, i):
    if row.startswith("running-"): p.set(lean=9 * (1 if i < 4 else -1) * (i % 4 != 0), limbs=arms(18), parts=sway(-20, "tail"))
    if row == "waving": p.set(lean=(0, 3, 7, 3)[i])
    if row == "jumping": p.set(limbs=arms((0, 40, 55, 40, 20)[i]))
    if row == "failed": p.set(squash=.90)
    if row == "special":
        [lambda: p,
         lambda: p.set(squash=.88, brows="focus", mouth="flat", limbs=dict(armL=dict(swing=-40), armR=dict(swing=-40))),
         lambda: p.set(turn=62, pitch=48, nod=-24, hop=.42, limbs=arms(40), mouth="o"),
         lambda: p.set(turn=66, pitch=80, nod=-34, hop=.60, limbs=arms(30), eyes="happy", mouth="big", parts=sway(-30, "tail")),
         lambda: p.set(turn=208, pitch=80, nod=-34, hop=.60, limbs=arms(45), eyes="happy", mouth="big"),
         lambda: p.set(lean=6, limbs=dict(**arms(38), legL=dict(step=(.10, .22, 18))), brows="up", mouth="big", eyes="happy"),
         lambda: p.set(lean=-7, squash=.95, mouth="grin", limbs=arms(20)), lambda: p][i]()


def mallow(p, row, i):
    p.set(turn=p.turn * .72)
    if row in ("running", "review"): p.set(fx=dict(hands=-0.14 if row == "running" else -0.3))   # the face stays free
    if row == "idle": p.set(squash=(1, .985, .96, .945, .96, .985)[i], lid=(.36, .45, .7, None, .7, .45)[i])
    if row == "waving": p.set(lean=(0, 3, -3, 3)[i])
    if row == "jumping": p.set(squash=(.76, 1.14, 1.08, 1.04, .80)[i])
    if row == "failed": p.set(squash=.86)
    if row == "waiting": p.set(eyes=("open", "open", "closed", "closed", "open", "open")[i], tilt=(0, 3, 7, 11, 0, 0)[i], brows="up" if i == 4 else None)
    if row == "special":
        def twinkle(): fx.sparkle((.60, -.42, 1.66), .24, "#FFF6C8", glow=1); fx.sparkle((.86, -.40, 1.38), .10, "#FFF6C8", glow=1)
        [lambda: p, lambda: p.set(brows="up", mouth="o", fx=dict(awake=1)), lambda: p.set(squash=1.05, mouth="o", eyes="closed"),
         lambda: p.set(squash=.97, mouth="smile", fx=dict(toast=.45, awake=1)), lambda: p.set(squash=.90, eyes="happy", mouth="grin", fx=dict(toast=.85), limbs=arms(20)),
         lambda: (p.set(squash=.92, eyes="happy", mouth="big", fx=dict(toast=1), limbs=arms(48)), after(p, twinkle)),
         lambda: p.set(squash=.96, eyes="closed", mouth="o", fx=dict(toast=.35)), lambda: p][i]()


def gilly(p, row, i):
    if row.startswith("running-"): p.set(turn=p.turn * .70, parts=sway(-34, "gill"))
    if row == "jumping": p.set(sizes=dict(gillL=(1, 1.1, 1.2, 1.1, 1)[i], gillR=(1, 1.1, 1.2, 1.1, 1)[i]))
    if row == "special":
        gills = lambda k: dict(gillL=k, gillR=k)
        def one(): fx.bubble((0, -.78, 1.10), .17)
        def three(): fx.bubble((0, -.70, 1.98), .15); fx.bubble((-.98, -.30, 1.72), .15, "#FFC4DC"); fx.bubble((.98, -.30, 1.72), .15, "#D5C4FF")
        def many():
            for k, q in enumerate(fx.around(7, (0, 1.32), 1.18, .95, 8, 172)): fx.bubble(q, .17 if k % 2 else .13, ("#BFE6FF", "#FFC4DC", "#D5C4FF", "#C6F2DE", "#FFE6A8")[k % 5])
        [lambda: p, lambda: p.set(squash=1.05, eyes="closed", mouth="o", parts=sway(-14, "gill")), lambda: p.set(squash=1.03, brows="up", mouth="o", sizes=gills(1.12), parts=sway(10, "gill")),
         lambda: (p.set(eyes="closed", mouth="o", sizes=gills(1.12), fwd=4), after(p, one)), lambda: (p.set(mouth="smile", brows="up", look=(0, .8), sizes=gills(1.15)), after(p, three)),
         lambda: (p.set(eyes="happy", mouth="big", sizes=gills(1.22), limbs=arms(55), parts=sway(8, "gill")), after(p, many)),
         lambda: (p.set(mouth="grin", sizes=gills(1.08)), after(p, lambda: fx.dots(fx.around(9, (0, 1.35), 1.10, .82, 0, 180), .055))), lambda: p][i]()


def lumi(p, row, i):
    flap = 14 * (1 if i % 2 else -1)
    if row == "idle": p.set(glow=(1, 1.2, 1.45, 1.3, 1.1, 1)[i], parts=sway(10 if i == 4 else 0, "wing"))
    if row.startswith("running-"): p.set(hop=.12, fwd=16, parts=sway(flap, "wing"), limbs={k: dict(step=(-.12, .02 + .03 * (i % 2), -30)) for k in ("legL", "legR")})
    if row in ("jumping", "waiting"): p.set(parts=sway(flap, "wing"))
    if row == "running": p.set(glow=1.5 if i % 2 else .9)
    if row == "special":
        path = [(-.62, .2, .55), (-.92, .2, 1.1), (-.70, .2, 1.85), (0, .2, 2.35), (.72, .2, 1.9), (.95, .2, 1.1), (.60, .2, .45)]
        trail = lambda n: (lambda: [o.__setitem__("free", 1) for o in [fx.ribbon(path[:n], .075)]])
        def ring():
            for k, q in enumerate(fx.around(12, (0, 1.12), 1.18, 1.12, 0, 360, y=.1)): fx.sparkle(q, .15 if k % 2 else .10, "#FFD24A", rot=k * 20, glow=.9)
        [lambda: p, lambda: p.set(squash=.88, glow=1.5, eyes="closed", mouth="flat"), lambda: (p.set(hop=.16, dx=-.26, lean=-10, glow=1.6, mouth="grin", parts=sway(14, "wing"), limbs=tuck(.05)), after(p, trail(3))),
         lambda: (p.set(hop=.38, glow=1.6, eyes="happy", mouth="big", parts=sway(-14, "wing"), limbs={**arms(40), **tuck(.05)}), after(p, trail(5))), lambda: (p.set(hop=.14, dx=.26, lean=10, glow=1.6, mouth="grin", parts=sway(14, "wing"), limbs=tuck(.05)), after(p, trail(7))),
         lambda: (p.set(glow=1.9, eyes="happy", mouth="big", limbs=arms(66), parts=sway(12, "wing")), after(p, ring)),
         lambda: (p.set(glow=1.4, mouth="grin"), after(p, lambda: fx.dots(fx.around(10, (0, 1.25), 1.12, .7, -20, 200, y=.1), .06, ("#FFD24A",)))), lambda: p][i]()


def prickles(p, row, i):
    if row.startswith("running-"): p.set(turn=p.turn * .8)
    if row in ("running", "review"): p.set(turn=p.turn * .7, fx=dict(hands=-.30 if row == "running" else -.34))   # the face stays free
    wave = (0, 14, -10, 14)
    if row == "idle": p.set(fx=dict(bloom=(1, .97, .92, .88, .92, .97)[i]))
    if row == "waving": p.limbs.clear(); p.set(limbs=dict(armL=dict(raise_=wave[i])), tilt=-p.tilt)
    if row.startswith("running-"): p.set(fwd=3, nod=0)
    if row == "failed": p.set(fx=dict(bloom=.25), parts=dict(hair=34))
    if row == "waiting": p.set(tilt=0, squash=1, parts=sway(0), limbs=dict(legR=dict(step=(0, 0, 0))), look=((0, .8, 1, 0, -.8, -1)[i], 0))
    if row == "review": p.set(fx=dict(bloom=.9))
    if row == "special":
        def small(full):
            def f():
                body = next(o for o in toy.bpy.context.scene.objects if o.type == "MESH" and len(o.data.vertices) > 9000); s = toy.Skin(body)
                for k, (x, z) in enumerate(((-.50, .52), (-.20, .40), (.24, .42), (.52, .56), (-.48, 1.24), (.44, 1.26), (0, 1.33), (-.62, .92), (.62, .94), (0, .56))):
                    q, n = s.at(x, z)
                    if full: [toy.fixed(o) for o in fx.flower(q, n, .115, ("#FF8FB8", "#FFD24A", "#FFFFFF")[k % 3], "#FF9C3D" if k % 3 == 1 else "#FFD24A")]
                    else: toy.ball(q, .05, toy.mat(("#FF8FB8", "#FFD24A", "#FFFFFF")[k % 3]))
            return f
        [lambda: p, lambda: p.set(look=(-1, 0), lid=.22, brows="up"), lambda: p.set(look=(1, 0), fx=dict(bloom=.30), brows="focus", mouth="flat"),
         lambda: p.set(squash=.91, eyes="closed", mouth="flat", fx=dict(bloom=.12), sizes=dict(hair=1.15)), lambda: p.set(squash=1.05, brows="up", mouth="o", sizes=dict(hair=1.3)),
         lambda: (p.set(eyes="happy", mouth="big", sizes=dict(hair=1.25), limbs=dict(armL=dict(raise_=8), armR=dict(raise_=62))), after(p, small(True))), lambda: (p.set(mouth="smile", look=(.8, 0)), after(p, small(False))), lambda: p][i]()


def ember(p, row, i):
    if row.startswith("running-"): p.set(turn=p.turn * .70, parts=sway(12 if i % 2 else -6, "wing"))
    if row == "jumping": p.set(parts=sway((0, 22, -14, 18, 0)[i], "wing"))
    if row == "waiting": p.set(parts=dict(tail=(0, 10, 10, 0, -8, -8)[i]))
    if row == "special":
        def spray(n, r):
            def f():
                for k in range(n):
                    a = (k + .5) / n; q = (-.28 + .56 * a + .06 * (k % 3), -.86 - .1 * (k % 2), 1.16 + (.10 + .30 * ((k * 7) % 5) / 4) * (1 if n < 6 else 1.9)); fx.sparkle(q, r * (1 + .3 * (k % 3)), fx.BRIGHT[k % 3], rot=k * 25, glow=.9)
            return f
        def crown():
            for k, q in enumerate(fx.around(9, (0, 1.38), 1.02, .92, 0, 180, y=-.1)): fx.sparkle(q, .17 if k % 2 else .12, ("#FF8FB8", "#FFD24A", "#7FE0C3")[k % 3], rot=k * 15, glow=.9)
        [lambda: p, lambda: p.set(squash=1.05, eyes="closed", mouth="o"), lambda: p.set(fwd=-11, eyes="closed", mouth="flat", brows="focus", sizes=dict(flame=1.25)),
         lambda: (p.set(fwd=8, mouth="o", brows="up"), after(p, spray(3, .08))), lambda: (p.set(nod=-10, mouth="big", eyes="closed", sizes=dict(flame=1.3)), after(p, spray(9, .10))),
         lambda: (p.set(eyes="happy", mouth="big", limbs=arms(60), parts=sway(16, "wing"), sizes=dict(flame=1.35)), after(p, crown)),
         lambda: (p.set(mouth="smile", brows="up", nod=-5), after(p, lambda: [fx.free(toy.ball((dx, -.95, 1.12 + dz), r, toy.mat("#E9EDF5", sss=0))) for dx, dz, r in ((.10, .04, .08), (.20, .10, .07), (.05, .14, .06))])), lambda: p][i]()


def sunny(p, row, i):
    if row == "idle": p.set(fx=dict(bloom=(1, .95, .88, .84, .88, .95)[i]))
    if row.startswith("running-"): p.set(turn=p.turn * .76, fx=dict(bloom=.9))
    if row == "jumping": p.set(fx=dict(bloom=(.8, 1, 1.05, 1, .85)[i]))
    if row == "failed": p.set(fx=dict(bloom=.42))
    if row == "waiting": p.set(yaw=(0, 14, 22, 14, 0, -12)[i], look=(0, .3))
    if row == "review": p.set(fx=dict(bloom=.72))
    if row == "special":
        glow = lambda: [fx.sparkle(q, .13, "#FFF1B0", glow=1) for q in ((-.98, -.2, 2.0), (.98, -.2, 2.0), (-1.05, -.2, .75), (1.05, -.2, .75))]
        [lambda: p, lambda: p.set(eyes="closed", mouth="smile", fx=dict(bloom=.45)), lambda: p.set(turn=-60, eyes="closed", fx=dict(bloom=.32)), lambda: p.set(turn=180, fx=dict(bloom=.30)),
         lambda: p.set(turn=45, fx=dict(bloom=.66), eyes="closed", mouth="smile"), lambda: (p.set(fx=dict(bloom=1.06), eyes="happy", mouth="big", limbs=arms(38), squash=1.03), after(p, glow)),
         lambda: p.set(fx=dict(bloom=.94), mouth="grin"), lambda: p][i]()


def moony(p, row, i):
    p.set(turn=p.turn * .45)
    if row == "idle": p.set(lean=(0, 2, 3, 2, 0, -2)[i], eyes="open", fx=dict(peek=0))
    if row.startswith("running-"): d = 1 if p.turn > 0 else -1; p.set(turn=16 * d, lean=9 * d, fwd=2, squash=1 + .03 * (i % 2), dx=0, eyes="open", parts=dict(hair=-10 * d - 5 * (i % 2)))
    if row == "waving": p.limbs.clear(); p.set(eyes="open", fx=dict(peek=1), limbs=dict(armR=dict(aim=((.9, .4, .1, .4)[i], -.5, .9), reach=1.7)))
    if row == "jumping": p.limbs.clear(); p.set(squash=(.86, 1.05, 1.03, 1.0, .88)[i], fx=dict(peek=2 if i in (1, 2) else 0), eyes="open")
    if row == "failed": p.limbs.clear(); p.set(parts=dict(hair=(-30 - i % 2)), fx=dict(peek=0), eyes="open", nod=5)
    if row == "waiting": p.limbs.clear(); p.set(mouth="o" if i in (2, 3, 4) else None, fx=dict(peek=0 if i in (2, 3) else 2), brows=None)
    if row in ("running", "review"): p.set(fx=dict(peek=2, hands=-.10 if row == "running" else -.34), lid=.45)   # the face stays free
    if row == "special":
        stars = lambda: [fx.sparkle(q, r, "#FFE9A0", glow=1) for q, r in (((-1.02, .1, 1.85), .15), ((1.22, .1, 1.35), .13), ((1.08, .1, .62), .10), ((-1.05, .1, .75), .09))]
        [lambda: p, lambda: p.set(squash=1.05, mouth="o", fx=dict(peek=1)), lambda: p.set(fx=dict(full=.35), glow=1.6, parts=dict(hair=6)), lambda: p.set(fx=dict(full=.68), glow=2.4, parts=dict(hair=10)),
         lambda: p.set(fx=dict(full=.88), glow=3, parts=dict(hair=10)), lambda: (p.set(fx=dict(full=1.), glow=3.6, mouth="grin", parts=dict(hair=8)), after(p, stars)), lambda: p.set(fx=dict(full=.45), glow=1.8, squash=.96), lambda: p][i]()


def echo(p, row, i):
    p.set(turn=p.turn * .72)
    if row in ("running", "review"): p.set(fx=dict(hands=-0.1 if row == "running" else -0.24))   # the face stays free
    if row == "idle": p.set(parts=dict(reel=10 * i))
    if row in ("running-right", "running-left"): p.set(parts=dict(reel=15 * i * (1 if p.turn > 0 else -1)), tilt=5 * (1 if i % 4 < 2 else -1))
    if row == "jumping": p.set(sizes=dict(tape=(.8, 1.0, 1.35, 1.2, .75)[i]))
    if row == "failed": p.set(sizes=dict(tape=.55), parts=dict(hair=-26), squash=.96)
    if row == "waiting": p.set(tilt=(0, 3, 0, -3, 0, 3)[i], limbs=dict(legR=dict(step=(.04, .07 * (i % 2), 14 * (i % 2)))), parts=dict(reel=10 * i))
    if row in ("running", "review"): p.set(parts=dict(reel=10 * i))
    if row == "special":
        [lambda: p, lambda: p.set(brows="up", mouth="o", limbs=dict(armR=dict(aim=(.5, -.4, 1), reach=1.0))), lambda: p.set(parts=dict(reel=-35), brows="focus", mouth="flat", sizes=dict(tape=.85)),
         lambda: p.set(fwd=-12, parts=dict(reel=-85), eyes="closed", mouth="flat", sizes=dict(tape=.5), limbs=arms(-20)), lambda: p.set(turn=196, sizes=dict(tape=.2), limbs=arms(30)),
         lambda: p.set(hop=.05, sizes=dict(tape=1.32), eyes="happy", mouth="big", limbs=dict(**arms(40), legL=dict(step=(0, -.04, -28)), legR=dict(step=(0, -.04, -28)))), lambda: p.set(squash=.93, sizes=dict(tape=1.08), mouth="grin"), lambda: p][i]()


def nib(p, row, i):
    if row in ("running", "review"): p.set(fx=dict(hands=-0.08 if row == "running" else -0.26))   # the face stays free
    if row == "failed": p.set(parts=dict(hair=30))
    if row == "waving": p.set(parts=dict(hair=(0, 6, -6, 6)[i]))
    if row == "waiting": a = i / 6 * 6.283; import math; p.set(limbs=dict(legR=dict(step=(.14 * math.sin(a), .05 + .03 * math.cos(a), 10))))
    if row == "special":
        ink = "#FFB52E"
        def line(n):
            def f(): fx.free(fx.ribbon([(.06 + .17 * k, -.10, .06 + .035 * (k % 2)) for k in range(n)], .065, ink, taper=False))
            return f
        def pal(eyes, wave):
            def f():
                m = toy.mat(ink, glow=.45, sss=0); c = Vector((1.02, -.25, .30)); toy.free([toy.ball(c, (.27, .22, .27), m), toy.ball(c + Vector((-.12, 0, -.25)), (.09, .11, .06), m), toy.ball(c + Vector((.12, 0, -.25)), (.09, .11, .06), m)])
                toy.free(toy.tube([(.80, -.28, .36, .05), (.70, -.32, .50 + wave, .055)], m)); k = toy.mat("#3A1B22", sss=0)
                for dx in (-.09, .09):
                    if eyes or dx < 0: toy.free(toy.ball(c + Vector((dx, -.20, .05)), (.040, .03, .052), k))
                    else: toy.free(toy.tube([(c.x + dx - .045, c.y - .21, c.z + .04, .016), (c.x + dx, c.y - .22, c.z + .07, .016), (c.x + dx + .045, c.y - .21, c.z + .04, .016)], k))
                toy.free(toy.tube([(c.x - .05, c.y - .215, c.z - .04, .014), (c.x, c.y - .225, c.z - .065, .014), (c.x + .05, c.y - .215, c.z - .04, .014)], k))
            return f
        [lambda: p, lambda: p.set(brows="up", mouth="o", squash=1.03, parts=dict(hair=-8), sizes=dict(hair=1.12), limbs=dict(armR=dict(raise_=20))),
         lambda: p.set(hop=-.02, limbs=dict(**tuck(.20), **arms(30)), mouth="grin"), lambda: (p.set(hop=-.02, lean=9, limbs=dict(**tuck(.20), armL=dict(raise_=40)), brows="focus", mouth="smile"), after(p, line(7))),
         lambda: (p.set(look=(.9, -.5), brows="up", mouth="o"), after(p, pal(True, -.06))), lambda: (p.set(look=(.9, -.4), eyes="happy", mouth="big", limbs=dict(armR=dict(at=(.72, -.34, .62)), armL=dict(raise_=50))), after(p, pal(True, .05))),
         lambda: (p.set(look=(.9, -.6), mouth="grin"), after(p, pal(False, .10))), lambda: p][i]()


def wobble(p, row, i):
    if row == "review": p.set(fx=dict(hands=-.16))   # the mouth stays free
    if row == "idle": p.set(lean=(0, 2, 3, 2, 0, -1)[i])
    if row.startswith("running-"): p.set(lean=(0, 7, 9, 5, 0, -5, -7, -4)[i])
    if row == "waving": p.limbs.clear(); p.set(limbs=dict(armL=dict(raise_=(-20, 10, 30, 10)[i])), tilt=-p.tilt)
    if row == "jumping": p.set(squash=(.82, 1.16, 1.06, 1.02, .84)[i])
    if row == "failed": p.set(squash=.87)
    if row == "waiting": p.set(lean=(0, 4, 8, 12, 15, -4)[i], mouth="o" if i == 4 else None, tilt=0)
    if row == "special":
        [lambda: p, lambda: p.set(squash=.76, mouth="big"), lambda: p.set(squash=1.22, brows="up", mouth="o"), lambda: p.set(roll=88, hop=.0, squash=.98, mouth="big"),
         lambda: p.set(roll=180, hop=.05, limbs=tuck(-.10)), lambda: p.set(roll=180, hop=.05, limbs=dict(legL=dict(step=(.12, -.16, 0)), legR=dict(step=(-.12, -.10, 0)), armL=dict(raise_=30), armR=dict(raise_=60)), look=(.9, .5), mouth="big"),
         lambda: p.set(squash=.84, lean=6, eyes="happy", mouth="big"), lambda: p][i]()
