"""What each character of collection 1 does its own way. Called for every frame after the shared pose (rig.row) is set:
name(pose, row, frame). The special's eight frames are here too: 0 and 7 are calm, 5 is the peak."""
import math
import fx
import toy
from rig import sway


def arms(up): return dict(armL=dict(raise_=up), armR=dict(raise_=up))
def tuck(k): return dict(legL=dict(step=(0, k, 14)), legR=dict(step=(0, k, 14)))
def after(p, f): p.fx["after"] = f


def astro(p, row, i):
    if row.startswith("running-"): p.set(turn=p.turn * .62, lean=(0, 6, 8, 5, 0, -6, -8, -5)[i], limbs=arms(8 * (1 if i % 2 else -1)))
    if row == "waving": p.limbs.clear(); p.set(limbs=dict(armR=dict(raise_=(2, 26, 46, 26)[i]), armL=dict(raise_=-10)))
    if row == "jumping": p.set(limbs=dict(**arms((-14, 16, 26, 16, -4)[i]), legL=dict(raise_=(0, 14, 22, 12, 0)[i]), legR=dict(raise_=(0, 14, 22, 12, 0)[i])))
    if row == "failed": p.limbs.clear(); p.set(limbs=arms(-40), parts=dict(hair=26), nod=4)
    if row == "waiting": p.set(lean=(0, 6, 8, 0, -6, -8)[i], tilt=0)
    if row == "special":
        curl = dict(armL=dict(raise_=-48), armR=dict(raise_=-48), legL=dict(raise_=-12), legR=dict(raise_=-12))
        def ring():
            for k, q in enumerate(fx.around(10, (0, 1.10), 1.22, 1.10, 18, 378, y=-.1)): fx.sparkle(q, .15 if k % 2 else .10, "#FFE27A", points=5, inner=.5, rot=k * 14, glow=1)
        [lambda: p, lambda: p.set(squash=.84, limbs=curl, parts=dict(hair=34), eyes="closed", mouth="flat"), lambda: p.set(turn=80, squash=.92, limbs=curl, parts=dict(hair=20), eyes="closed", hop=.06),
         lambda: p.set(turn=200, squash=1.0, limbs=arms(-20), glow=1.6, hop=.12), lambda: p.set(turn=320, squash=1.04, limbs=arms(6), glow=1.9, hop=.12, eyes="happy"),
         lambda: (p.set(hop=.12, squash=1.05, limbs=dict(**arms(20), legL=dict(raise_=24), legR=dict(raise_=24)), glow=2.4, eyes="happy", mouth="big"), after(p, ring)), lambda: p.set(squash=.88, mouth="grin", glow=1.3), lambda: p][i]()


def glitchbit(p, row, i):
    p.set(turn=p.turn * .62, squash=1)
    step = i % 4
    if row == "idle": p.set(fx=dict(shift=(0, 0)), hop=0, nod=(0, -1, -2, -2, -1, 0)[i], parts=dict(tail=(0, 4, 8, 8, 4, 0)[i]))
    if row.startswith("running-"):
        f = (1, .4, -1, -.4)[step]; s = lambda k: dict(step=(.13 * k, .09 * max(0, k * (1 if step % 2 == 0 else 2)), 0))
        p.limbs.clear(); p.set(hop=.05 * (step % 2), fwd=4, limbs=dict(armL=s(f), armR=s(-f), legL=s(-f), legR=s(f)), parts=dict(tail=8 * f, ear=0))
    if row == "waving": p.limbs.clear(); p.set(limbs=dict(armR=dict(at=((.56, .66, .78, .66)[i], -.56, (.80, 1.0, 1.10, 1.0)[i]))), tilt=p.tilt * .6)
    if row == "jumping": p.limbs.clear(); p.set(fx=dict(spread=(0, .03, .07, .03, 0)[i]), limbs=tuck((0, .04, .06, .03, 0)[i]))
    if row == "failed": p.limbs.clear(); p.set(parts=dict(tail=22), squash=.97)
    if row == "waiting": p.limbs.clear(); p.set(tilt=0, parts=dict(tail=(-16, 0, 16, 16, 0, -16)[i]), look=((-1, -1, 0, 1, 1, 0)[i], 0))
    if row == "special":
        [lambda: p, lambda: p.set(glow=.35, lid=.4), lambda: p.set(fx=dict(shift=(.28, 0))), lambda: p.set(fx=dict(shift=(.28, -.20)), mouth="o"), lambda: p.set(fx=dict(shift=(-.20, .14), swap=True), glow=1.5),
         lambda: p.set(fx=dict(spread=.13, swap=True), squash=1.06, glow=1.8, mouth="big", brows="up"), lambda: p.set(squash=.94, eyes="happy", mouth="grin"), lambda: p][i]()


def jelli(p, row, i):
    p.set(turn=p.turn * .5, squash=1); a = 2 * math.pi * p.t; b = math.sin(a)
    if row == "idle": p.set(fx=dict(open=1 + .035 * b), hop=.015 * (1 - b))
    if row.startswith("running-"): d = 1 if p.turn > 0 else -1; p.limbs.clear(); p.set(turn=26 * d, lean=13 * d, hop=.10 + .05 * b, fx=dict(open=1 + .07 * b), limbs=dict(legL=dict(step=(.05, 0, 0), ), legR=dict(step=(-.05, 0, 0)), armL=dict(raise_=20 * b), armR=dict(raise_=20 * b)))
    if row == "waving": p.limbs.clear(); u = (.0, .5, 1, .5)[i]; p.set(limbs=dict(armR=dict(raise_=20 + 48 * u)))
    if row == "jumping": p.limbs.clear(); p.set(fx=dict(open=(1.08, .90, .95, 1.06, 1.05)[i]), limbs=arms((0, -10, 30, 40, 8)[i]), squash=(.93, 1.06, 1.02, 1, .95)[i])
    if row == "failed": p.set(fx=dict(hang=1, open=.95), glow=.3); p.limbs.clear(); p.set(limbs=arms(-30))
    if row == "waiting": p.limbs.clear(); p.set(lean=5 * b)
    if row == "special":
        g, bl, pk = "#7CF0B4", "#5AA8FF", "#FF8FD6"
        [lambda: p, lambda: p.set(eyes="closed", squash=.95, fx=dict(open=.90)), lambda: p.set(fx=dict(aurora=((1.42, g),), open=.95), glow=1.5, brows="up", mouth="o"), lambda: p.set(fx=dict(aurora=((1.86, g), (1.62, bl), (1.38, pk)), open=1.0), glow=1.8),
         lambda: p.set(fx=dict(aurora=((1.94, pk), (1.72, g), (1.48, bl)), open=1.06), glow=2, limbs=arms(40), mouth="grin", hop=.05), lambda: p.set(fx=dict(aurora=((1.98, bl), (1.80, g), (1.60, pk), (1.40, "#FFE27A")), open=1.14), glow=2.6, limbs=arms(72), eyes="happy", mouth="big", hop=.08),
         lambda: p.set(fx=dict(aurora=((1.35, g),), open=1.03), glow=1.4, hop=.02, mouth="grin"), lambda: p][i]()


def linklings(p, row, i):
    p.set(turn=p.turn * .4)
    if row == "idle": p.set(tilt=0, lean=(-.8, 0, .8, .8, 0, -.8)[i])
    if row.startswith("running-"): p.set(lean=(0, 5, 6, 3, 0, -5, -6, -3)[i], limbs=arms(0)); p.limbs.pop("armL"); p.limbs.pop("armR")
    if row == "waving": p.limbs.clear(); p.set(tilt=0, limbs=dict(armL=dict(raise_=(60, 90, 125, 90)[i]), armR=dict(raise_=(125, 90, 60, 90)[i])))
    if row == "jumping": p.set(fx=dict(ring=(1, 1.15, 1.35, 1.15, 1)[i])); p.set(limbs=arms((0, 90, 120, 90, 30)[i]))
    if row == "failed": p.limbs.clear(); p.set(fx=dict(near=9), nod=0, tilt=0)
    if row == "waiting": p.limbs.clear(); p.set(tilt=0, fx=dict(near=(0, 0, 5, 5, 3, 0)[i]))
    if row in ("running", "review"): p.set(turn=0); k = i % 2; p.set(limbs=dict(armL=dict(at="type", up=.07 * k), armR=dict(at="type", up=.07 * (1 - k)))) if row == "running" else None
    if row == "special":
        def burst():
            for k, q in enumerate(fx.around(9, (0, .95), 1.15, .85, 10, 170, y=-.2)): fx.sparkle(q, .14 if k % 2 else .10, ("#FFD24A", "#C59BFF")[k % 2], rot=k * 15, glow=1)
        [lambda: p, lambda: p.set(look=(0, -1), fx=dict(bright=.3)), lambda: p.set(look=(0, -1), fx=dict(bright=1.0, ring=1.08), brows="up", mouth="o"), lambda: p.set(fx=dict(bright=1.0, ring=1.1, lit=(.5, 0)), mouth="grin"),
         lambda: p.set(fx=dict(bright=1.0, ring=1.1, lit=(.25, .5)), mouth="grin"), lambda: (p.set(fx=dict(bright=1.2, ring=1.45, lit=(.25, .25), near=5), limbs=arms(125), eyes="happy", mouth="big", hop=.05), after(p, burst)), lambda: p.set(fx=dict(bright=.5, ring=1.1), squash=.96, mouth="grin"), lambda: p][i]()


def mushi(p, row, i):
    c = (1 - math.cos(2 * math.pi * p.t)) / 2
    if row == "idle": p.set(fx=dict(lift=.03 * c))
    if row.startswith("running-"): p.set(turn=p.turn * .8, tilt=5 * math.sin(2 * math.pi * p.t))
    if row in ("running", "review"): p.set(fx=dict(hands=-.08 if row == "running" else -.26))   # the face stays free
    if row == "waving": p.set(limbs=dict(armR=dict(aim=(1.0, -.45, (.10, .45, .75, .45)[i]), reach=1.15)))
    if row == "jumping": p.set(fx=dict(lift=(0, .02, .12, .08, -.01)[i]))
    if row == "failed": p.set(parts=dict(cap=10), nod=7)
    if row == "running": p.set(fx=dict(lift=.02 * (i % 2)))
    if row == "waiting": p.set(yaw=(0, -12, -16, 0, 12, 16)[i], tilt=0, look=((0, -.8, -1, 0, .8, 1)[i], 0))
    if row == "special":
        two = lambda r: ((-.40, 1.50, r), (.38, 1.50, r))
        [lambda: p, lambda: p.set(squash=.86, fx=dict(lift=-.05), eyes="closed"), lambda: p.set(sizes=dict(bloom=1.08), mouth="o", brows="up"), lambda: p.set(sizes=dict(bloom=1.10), fx=dict(babies=two(.8)), mouth="grin"),
         lambda: p.set(sizes=dict(bloom=1.13), fx=dict(babies=two(1.05), flower=.75), mouth="grin"), lambda: p.set(sizes=dict(bloom=1.18), fx=dict(babies=two(1.25), flower=1.1), limbs=arms(70), eyes="happy", mouth="big"),
         lambda: p.set(squash=.94, fx=dict(babies=two(.6), flower=.6, lift=-.02), mouth="grin"), lambda: p][i]()


def patch(p, row, i):
    if row == "idle": p.set(parts=dict(earL=16 if i == 4 else 0))
    if row == "failed": p.set(parts=dict(earL=-34, earR=-34, tail=-6), limbs=dict(armR=dict(at=(.24, -.56, .66))))
    if row == "waiting": p.set(limbs=dict(armL=dict(at=(-.34, -.54, .70 + .04 * (i % 2)))))
    if row == "running": p.set(fx=dict(tongue=True))
    if row == "review": p.set(limbs=dict(armR=dict(at=(.12, -.62, 1.20)), armL=dict(at=(-.16, -.70, .80))))
    if row == "special":
        gm = lambda g: toy.mat("#F2B53C", metal=.5, rough=.25, sss=0, glow=g)
        def gear(c, r, turn, g):
            def f():
                o = [(r * (1 if (k // 2) % 2 == 0 else .74) * math.sin(a), r * (1 if (k // 2) % 2 == 0 else .74) * math.cos(a)) for k in range(32) for a in (2 * math.pi * k / 32 + turn,)]
                toy.fixed([toy.plate(o[::-1], .07, gm(g), toy.Matrix.Translation(c), r=.012), toy.ball((c[0], c[1] - .01, c[2]), (r * .30, .04, r * .30), toy.mat("#6B4A1E", sss=0))])
            return f
        def wrench(c, ang):
            m = toy.mat("#C9D1DC", metal=.7, rough=.25, sss=0); d = toy.Vector((math.sin(ang), 0, math.cos(ang))); c = toy.Vector(c)
            toy.fixed([toy.tube([(*(c - d * .20), .040), (*(c + d * .12), .040)], m), toy.tube([(*(c + d * .24 + toy.Vector((math.cos(ang) * .09 * math.sin(t), 0, -math.sin(ang) * .09 * math.sin(t))) - d * .09 * math.cos(t)), .038) for t in (k * .44 - 2.2 for k in range(11))], m, n=3)])
        work = lambda ang, z: (p.set(fx=dict(goggles=1, wrench=1), nod=6, mouth="flat", limbs=dict(armL=dict(at=(-.16, -.62, .78)), armR=dict(at=(.30, -.62, z)))), after(p, lambda: (gear((-.02, -.80, .80), .21, ang, .15)(), wrench((.24, -.84, z + .10), -.9 + ang))))
        def shine(): gear((.46, -.52, 1.86), .24, .2, .7)(); [fx.sparkle(q, r, "#FFF0A8", glow=1) for q, r in (((.80, -.55, 2.06), .13), ((.18, -.62, 2.14), .09), ((.80, -.55, 1.62), .08))]
        [lambda: p, lambda: p.set(fx=dict(goggles=.75), limbs=dict(armL=dict(at=(-.36, -.58, 1.46)), armR=dict(at=(.36, -.58, 1.46))), mouth="smile"), lambda: (p.set(fx=dict(goggles=1, wrench=1), limbs=dict(armL=dict(at=(-.42, -.56, .88))), mouth="grin"), after(p, lambda: wrench((-.42, -.70, 1.04), 0))),
         lambda: work(0, .82), lambda: work(.45, .92), lambda: (p.set(fx=dict(wrench=1), eyes="happy", mouth="big", limbs=dict(armR=dict(at=(.52, -.42, 1.62)), armL=dict(raise_=48))), after(p, shine)),
         lambda: (p.set(mouth="grin", limbs=dict(armR=dict(at=(-.10, -.64, .80)))), after(p, gear((-.24, -.72, .82), .16, 0, .15))), lambda: p][i]()


def puddle(p, row, i):
    c = (1 - math.cos(2 * math.pi * p.t)) / 2
    if row == "idle": p.set(squash=1 + .035 * c, fx=dict(cloud=.02 * c))
    if row.startswith("running-"): p.set(turn=p.turn * .85, fx=dict(cloud=.03 * (i % 2)))
    if row == "jumping": p.set(fx=dict(cloud=(-.02, 0, .10, .09, -.02)[i]))
    if row == "failed": p.set(fx=dict(cloud=-.14), squash=.92, sizes=dict(cloud=1.05))
    if row == "waiting": p.set(tilt=0, fwd=(0, -4, -5, 0, 4, 5)[i], limbs=dict(legL=dict(step=(0, 0, (0, 14, 16, 0, 0, 0)[i])), legR=dict(step=(0, 0, (0, 14, 16, 0, 0, 0)[i]))))
    if row == "review": p.set(lid=.35)
    if row == "special":
        three, big = (-.28, 0, .28), 1.18; kick = lambda k, d: dict(step=(.16, .20, 26)) if k == d else dict(step=(0, 0, 0))
        def splash(): fx.free([toy.ball(q, r, toy.mat("#6FB1FF", rough=.08, coat=1, sss=0, glow=.2)) for q, r in (((-.72, -.3, .10), .10), ((.72, -.3, .10), .10), ((-.94, -.25, .28), .07), ((.94, -.25, .28), .07), ((-.45, -.4, .06), .07), ((.45, -.4, .06), .07))])
        [lambda: p, lambda: p.set(nod=-7, look=(0, 1), brows="up", mouth="o"), lambda: p.set(sizes=dict(cloud=big), fx=dict(drops=three), look=(0, 1), mouth="grin"),
         lambda: p.set(sizes=dict(cloud=big), fx=dict(drops=three), lean=7, limbs=dict(**arms(60), legL=kick(0, 0)), mouth="big"), lambda: p.set(sizes=dict(cloud=big), fx=dict(drops=three), lean=-7, limbs=dict(**arms(60), legR=kick(0, 0)), mouth="big"),
         lambda: (p.set(hop=.17, sizes=dict(cloud=big), fx=dict(drops=three, cloud=.04), limbs=dict(**arms(72), **tuck(.05)), eyes="happy", mouth="big"), after(p, splash)), lambda: p.set(squash=.86, limbs=arms(20), eyes="happy", mouth="grin"), lambda: p][i]()


def scrib(p, row, i):
    c = (1 - math.cos(2 * math.pi * p.t)) / 2
    if row == "idle": p.set(sizes=dict(crest=1 + .06 * c), parts=sway(5 * c, "wing"))
    if row.startswith("running-"): p.set(turn=p.turn * .72, parts=sway(8 * (i % 2), "wing")); p.limbs["armL"] = p.limbs["armR"] = dict(raise_=-12)
    if row == "waving": p.limbs.clear(); p.set(limbs=dict(armR=dict(raise_=(-14, 8, 26, 8)[i])))
    if row == "jumping": p.set(sizes=dict(crest=(1, 1.05, 1.15, 1.1, 1)[i]), limbs=arms((-30, 18, 30, 14, -6)[i]))
    if row == "failed": p.set(sizes=dict(crest=.45), limbs=arms(-112), squash=.97)
    if row == "waiting": p.set(limbs=dict(legR=dict(step=(.04, .07 * (i % 2), 0))))
    if row == "special":
        [lambda: p, lambda: p.set(limbs=arms(-108), eyes="closed", mouth="flat", squash=.96), lambda: p.set(squash=.55, limbs=arms(-80), sizes=dict(crest=.5), eyes="closed", mouth="flat"),
         lambda: p.set(fx=dict(plane=1)), lambda: p.set(fx=dict(plane=1), roll=-14, hop=.12), lambda: (p.set(fx=dict(plane=1), roll=-24, hop=.42), after(p, lambda: fx.free([fx.sparkle(q, r, "#FFD27A", glow=.9) for q, r in (((-.95, -.1, .42), .11), ((-.62, -.1, .20), .08), ((.95, -.1, 1.75), .10))]))),
         lambda: p.set(squash=.90, limbs=arms(24), sizes=dict(crest=1.12), mouth="big"), lambda: p][i]()


def zip(p, row, i):
    b = i % 2
    if row == "idle": p.set(parts=dict(hair=(0, 5, 9, 5, 0, -4)[i]))
    if row.startswith("running-"): p.set(parts=dict(hair=-16, parcel=3 * b), fwd=11)
    if row == "failed": p.set(parts=dict(hair=-52))
    if row == "waiting": p.set(limbs=dict(armR=dict(at=(.20, -.52, .82)) if i < 4 else dict(raise_=0)), nod=6 if i < 4 else 0, look=(.3, -1) if i < 4 else (0, 0), tilt=0)
    if row == "special":
        run = lambda q: dict(legL=dict(step=(.26 * q, .14 * (q > 0), 20 * q)), legR=dict(step=(-.26 * q, .14 * (q < 0), -20 * q)))
        hold = dict(armL=dict(at=(-.24, -.56, .70)), armR=dict(at=(.24, -.56, .70))); out = dict(armL=dict(at=(-.24, -.66, .78)), armR=dict(at=(.24, -.66, .78)))
        dust = lambda x: (lambda: fx.free([toy.ball((x - .16 * k, .1, .09 + .07 * (k % 2)), .11 - .018 * k, toy.mat("#EEF1F7", sss=.3)) for k in range(3)]))
        [lambda: p, lambda: p.set(turn=40, fwd=10, brows="focus", lid=.12, mouth="flat"), lambda: (p.set(turn=55, fwd=18, limbs={**run(1), "armL": dict(swing=-30), "armR": dict(swing=40)}, brows="focus", lid=.12, mouth="flat", parts=dict(hair=-20)), after(p, dust(-.62))),
         lambda: (p.set(turn=55, fwd=18, limbs={**run(-1), **hold}, fx=dict(parcel="hands"), mouth="grin", parts=dict(hair=-20)), after(p, dust(-.62))), lambda: (p.set(turn=40, fwd=-12, limbs={"legL": dict(step=(.20, .05, 24)), "legR": dict(step=(.14, .02, 24)), **hold}, fx=dict(parcel="hands"), mouth="o", parts=dict(hair=20)), after(p, dust(.80))),
         lambda: (p.set(limbs=out, fx=dict(parcel="out"), eyes="happy", mouth="big", tilt=5), after(p, lambda: [fx.sparkle(q, r, "#9CF3FF", glow=1) for q, r in (((-.72, -.6, 1.02), .12), ((.74, -.6, .96), .14), ((.66, -.6, .42), .09))])),
         lambda: p.set(mouth="grin", limbs=dict(armL=dict(swing=-20)), turn=-14), lambda: p][i]()
