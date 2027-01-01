"""Small thick effects for specials: bubbles, sparkles, sparks, rings, dots. Nothing thinner than a fingertip, or it vanishes at 128 px."""
import math
from toy import ball, mat, plate, tube, tag
from rig import fixed, free
from mathutils import Matrix, Vector

BRIGHT = ("#FF8FB8", "#FFD24A", "#7FE0C3", "#8FB6FF", "#C59BFF")


def bubble(p, r, color="#BFE6FF"):
    o = ball(p, r, mat(color, rough=.05, sss=0, coat=1, alpha=.62, glow=.12)); q = Vector(p)
    return fixed([o, ball(q + Vector((-.38, -.80, .42)) * r, r * .18, mat("#FFFFFF", glow=1, sss=0))])


def sparkle(p, r, color="#FFE27A", points=4, inner=.36, rot=0., glow=.7):
    """A puffy star: 4 points for a twinkle, 5 for a star."""
    o = [(math.sin(a) * (r if k % 2 == 0 else r * inner), math.cos(a) * (r if k % 2 == 0 else r * inner)) for k in range(points * 2) for a in (math.pi * k / points + math.radians(rot),)]
    return fixed(plate(o[::-1], r * .28, mat(color, glow=glow, sss=0, rough=.3), Matrix.Translation(p), r=r * .10))


def dots(points, r, colors=BRIGHT, glow=.6):
    return fixed([ball(p, r, mat(colors[i % len(colors)], glow=glow, sss=0)) for i, p in enumerate(points)])


def around(n, c, rx, rz, a0=0., a1=360., y=-.35):
    """n places on an ellipse round c, from angle a0 to a1 (0 is the right, 90 the top)."""
    k = n if a1 - a0 >= 360 else max(n - 1, 1)
    return [(c[0] + rx * math.cos(math.radians(a0 + (a1 - a0) * i / k)), y, c[1] + rz * math.sin(math.radians(a0 + (a1 - a0) * i / k))) for i in range(n)]


def ribbon(points, r, color="#FFD24A", glow=.6, taper=True):
    n = len(points); return fixed(tube([(*p, r * ((i + 1) / n if taper else 1)) for i, p in enumerate(points)], mat(color, glow=glow, sss=0, rough=.3), n=6, seg=12))


def flower(p, n, r, color, middle="#FFD24A"):
    """A small open flower on a surface: p where, n which way it looks."""
    n = Vector(n).normalized(); a = n.orthogonal().normalized(); b = n.cross(a); p = Vector(p)
    return [ball(p + (a * math.cos(t) + b * math.sin(t)) * r * .62 + n * r * .15, r * .42, mat(color, rough=.5), seg=20) for t in (2 * math.pi * k / 5 for k in range(5))] + [ball(p + n * r * .3, r * .34, mat(middle, rough=.5), seg=20)]
