"""Pixel-art pitch video. Art is drawn at 320x180 and scaled x6; captions are drawn crisp at 1080p.

python make_video.py            -> renders ../media/parm-pitch.mp4
python make_video.py sheet out.png [seconds ...]  -> writes a contact sheet for checking
"""
import math, random, subprocess, sys, wave
from functools import lru_cache
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

NAME = "PARM"
HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "media" / "parm-pitch.mp4"
W, H, S, FPS = 320, 180, 6, 30
CUTS = [0, 4, 8, 12, 16, 21, 26, 30]
FONTS = "C:/Windows/Fonts/"

BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16
BAY = np.tile(BAYER, (H // 4 + 1, W // 4 + 1))[:H, :W]
YY, XX = np.mgrid[0:H, 0:W]


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(int(round(x + (y - x) * t)) for x, y in zip(a, b))


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def seg(t, a, b):
    return clamp((t - a) / (b - a))


INK = rgb("#0d0b16")
WHITE = rgb("#f6f2ff")
GOLD = rgb("#f7c548")
SNOW, SNOW2 = rgb("#ddd4f7"), rgb("#c3b5ec")
NIGHT = [rgb(c) for c in ("#0a0714", "#150b2e", "#25124e", "#3a1b70", "#54288a", "#7a3a98")]
DEEP = [rgb(c) for c in ("#0d0820", "#1a0f38", "#2a1852", "#3a2168")]


# ---------- basic helpers ----------
def dither_bg(cols, y0=0, y1=H):
    v = np.clip((YY - y0) / max(1, y1 - y0), 0, 0.999) * (len(cols) - 1)
    idx = np.clip(np.floor(v + BAY), 0, len(cols) - 1).astype(int)
    return Image.fromarray(np.array(cols, dtype=np.uint8)[idx])


def glow(img, cx, cy, rx, ry, col, strength, steps=5):
    """Dithered additive light, so it stays pixel-art."""
    r = np.sqrt(((XX - cx) / rx) ** 2 + ((YY - cy) / ry) ** 2)
    v = np.clip(1 - r, 0, 1) * strength
    v = np.floor(v * steps + BAY) / steps
    a = np.asarray(img).astype(float)
    a = a + (np.array(col) - a) * np.clip(v, 0, 1)[..., None]
    img.paste(Image.fromarray(a.astype(np.uint8)))


@lru_cache(None)
def pfont(size, name="ariblk.ttf"):
    return ImageFont.truetype(FONTS + name, size)


@lru_cache(None)
def pmask(s, size, name="ariblk.ttf"):
    f = pfont(size, name)
    b = f.getbbox(s)
    m = Image.new("1", (b[2] - b[0] + 2, b[3] - b[1] + 2))
    d = ImageDraw.Draw(m)
    d.fontmode = "1"
    d.text((-b[0] + 1, -b[1] + 1), s, 1, f)
    return m.convert("L")


def ptext(img, cx, cy, s, size, fill=WHITE, outline=INK, grad=None):
    m = pmask(s, size)
    x, y = int(cx - m.width / 2), int(cy - m.height / 2)
    if outline:
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1, 2):
                img.paste(outline, (x + dx, y + dy), m)
    if grad:
        w, h = m.size
        u = np.linspace(0, len(grad) - 1.001, w)[None, :].repeat(h, 0)
        b = np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w]
        n = 4
        v = np.floor(u * n + b) / n
        i = np.clip(v.astype(int), 0, len(grad) - 2)
        fr = (v - i)[..., None]
        g = np.array(grad, float)
        a = g[i] * (1 - fr) + g[i + 1] * fr
        img.paste(Image.fromarray(a.astype(np.uint8)), (x, y), m)
    else:
        img.paste(fill, (x, y), m)


# ---------- scenery ----------
def mountains(d, base, seed, n, hmin, hmax, light, mid, dark):
    r = random.Random(seed)
    for i in range(n):
        cx = int((i + 0.5) * W / n + r.randint(-14, 14))
        h = r.randint(hmin, hmax)
        w = int(h * 1.35)
        top = base - h
        d.polygon([(cx - w, base), (cx, top), (cx + w, base)], fill=mid)
        d.polygon([(cx, top), (cx + w, base), (cx + w // 4, base)], fill=light)
        cap = h * 0.42
        for x in range(cx - w, cx + w):
            y = top + abs(x - cx) * h / w
            if y < top + cap:
                jag = (x * 7 % 5) + (x % 3)
                d.line([(x, y), (x, min(top + cap + jag - 3, base))], fill=WHITE if x > cx else SNOW)
        for x in range(cx - w, cx + w):
            y = max(top + abs(x - cx) * h / w, base - h * 0.28 - (x * 5 % 7))
            if y < base:
                d.line([(x, y), (x, base)], fill=dark)


def tree(d, x, y, s, t=0, lights=True):
    d.rectangle([x - 1, y - 3, x + 1, y], fill=rgb("#5a3524"))
    for i in range(3):
        w = int(s * (0.5 - i * 0.12))
        yy = y - 3 - i * s // 3
        d.polygon([(x - w, yy), (x + w, yy), (x, yy - s // 2)], fill=rgb("#1f5a50") if i % 2 else rgb("#184840"))
        d.line([(x - w // 2, yy - s // 5), (x, yy - s // 2)], fill=SNOW)
    if lights:
        r = random.Random(x * 31 + y)
        for k in range(s // 3):
            lx, ly = x + r.randint(-s // 4, s // 4), y - 4 - r.randint(0, s - 6)
            if (int(t * 3) + k) % 3:
                d.point((lx, ly), fill=r.choice([rgb("#ff5fa2"), rgb("#ffd34d"), rgb("#6fe0ff"), rgb("#ff9a3c")]))
        d.rectangle([x - 1, y - 3 - 2 * (s // 3) - s // 2 - 1, x, y - 3 - 2 * (s // 3) - s // 2], fill=rgb("#ffe27a"))


@lru_cache(None)
def night(ground=112, big=False):
    im = dither_bg(NIGHT, 0, ground + 6)
    d = ImageDraw.Draw(im)
    r = random.Random(4)
    for _ in range(90):
        x, y = r.randrange(W), r.randrange(ground - 20)
        d.point((x, y), fill=r.choice([WHITE, SNOW2, rgb("#8d78c9")]))
    for _ in range(6):
        x, y = r.randrange(W), r.randrange(60)
        d.rectangle([x, y, x + 1, y + 1], fill=WHITE)
    mountains(d, ground + 4, 7, 7, 26, 46, rgb("#a08ddb"), rgb("#7e69bd"), rgb("#43307c"))
    for x in range(W):
        y = ground + int(3 * math.sin(x / 38) + 2 * math.sin(x / 17 + 1))
        d.line([(x, y), (x, H)], fill=SNOW)
        d.point((x, y), fill=WHITE)
    a = np.asarray(im).copy()
    m = (YY > ground + 8) & ((XX + YY * 2) % 8 == 0) & (BAY > 0.3)
    a[m] = SNOW2
    return Image.fromarray(a)


def snowfall(im, t, n=70, seed=1):
    r = random.Random(seed)
    d = ImageDraw.Draw(im)
    for i in range(n):
        x0, y0, v, big = r.random() * W, r.random() * H, 10 + r.random() * 18, r.random() < 0.2
        y = (y0 + v * t) % H
        x = (x0 + 5 * math.sin(t * 1.2 + i) - v * 0.3 * t) % W
        d.rectangle([int(x), int(y), int(x) + big, int(y) + big], fill=WHITE)


# ---------- cheese ----------
YOUNG = dict(top=rgb("#fbe6a4"), side=rgb("#edc566"), dark=rgb("#b98334"), dot=rgb("#c99643"))
AGED = dict(top=rgb("#f3ae3d"), side=rgb("#d98520"), dark=rgb("#8a4810"), dot=rgb("#9c5614"))


def tones(age):
    return {k: mix(YOUNG[k], AGED[k], age) for k in YOUNG}


def wheel(im, cx, cy, rx, ry, h, age=0.4, squash=0):
    """3/4 view cheese wheel. cy is the middle of the top face."""
    c = tones(age)
    d = ImageDraw.Draw(im)
    cx, cy = int(cx), int(cy + squash)
    h = int(h - squash)
    for x in range(-rx, rx + 1):
        u = x / (rx + 0.5)
        ye = ry * math.sqrt(1 - u * u)
        for y in range(int(cy), int(cy + h + ye) + 1):
            if y < cy + ye - 1:
                continue
            shade = abs(u + 0.3) * 1.05 + 0.12 * ((y - cy - ye) / h)
            q = math.floor(shade * 4 + BAYER[y % 4][x % 4] * 0.9) / 4
            col = mix(c["side"], c["dark"], q * 0.8)
            if u < -0.2 and u > -0.42:
                col = mix(col, WHITE, 0.22)
            if 0 <= cx + x < W and 0 <= y < H:
                im.putpixel((cx + x, y), col)
    # dotted rind lettering, wrapped round the side
    for row in range(3, h - 2, 4):
        for k in range(-13, 14):
            a = k / 13.5 * math.pi / 2
            if (k * 5 + row * 3) % 7 in (0, 3):
                continue
            x = int(cx + rx * math.sin(a))
            y = int(cy + ry * math.cos(a) + row)
            d.point((x, y), fill=c["dot"])
            if rx > 40:
                d.point((x + 1, y), fill=c["dot"])
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=c["top"], outline=mix(c["top"], WHITE, 0.55))
    d.ellipse([cx - int(rx * .8), cy - int(ry * .78), cx + int(rx * .8), cy + int(ry * .78)],
              outline=mix(c["top"], c["side"], 0.7))
    r = random.Random(3)
    for _ in range(rx // 2):
        a, q = r.random() * 6.28, r.random() * 0.7
        d.point((int(cx + rx * q * math.cos(a)), int(cy + ry * q * math.sin(a))), fill=c["side"])


def drum(d, x, y, w, h, age, dim=0.0):
    """Side view wheel, as seen on a shelf."""
    c = tones(age)
    bg = DEEP[0]
    s, t, k, dot = (mix(c[n], bg, dim) for n in ("side", "top", "dark", "dot"))
    d.rounded_rectangle([x, y, x + w, y + h], 2, fill=s)
    d.line([(x + 2, y), (x + w - 2, y)], fill=t)
    d.line([(x + 1, y + 1), (x + w - 3, y + 1)], fill=t)
    d.line([(x + 2, y + h), (x + w - 2, y + h)], fill=k)
    d.line([(x + w, y + 2), (x + w, y + h - 2)], fill=k)
    if h > 6:
        for yy in range(y + 4, y + h - 1, 3):
            for xx in range(x + 3, x + w - 2, 3):
                if (xx * 3 + yy) % 5:
                    d.point((xx, yy), fill=dot)


def token(d, x, y, r=5, spin=1.0):
    x, y = int(x), int(y)
    w = max(1, int(round(r * abs(spin))))
    d.ellipse([x - w, y - r, x + w, y + r], fill=rgb("#ff5fa2"), outline=rgb("#7b1f63"))
    if w > 2:
        d.ellipse([x - w + 2, y - r + 2, x + w - 2, y + r - 2], fill=rgb("#3a1552"))
    if w > 3:
        d.polygon([(x - w + 3, y + 1), (x + w - 3, y - 2), (x + w - 3, y + 2), (x - w + 3, y + 2)], fill=GOLD)


def coin(d, x, y, r=3):
    x, y = int(x), int(y)
    d.ellipse([x - r, y - r, x + r, y + r], fill=rgb("#ffd94f"), outline=rgb("#a8660f"))
    d.line([(x, y - r + 2), (x, y + r - 2)], fill=rgb("#c98516"))
    d.point((x - 1, y - 1), fill=WHITE)


def jar(d, x, y, n, cap=30):
    """Glass money jar, x = centre, y = bottom."""
    d.rectangle([x - 13, y - 30, x + 13, y], fill=rgb("#2c2458"), outline=rgb("#b9c9f5"))
    for i in range(int(min(n, cap))):
        cx = x - 9 + (i % 5) * 4 + (i // 5 % 2)
        coin(d, cx, y - 4 - (i // 5) * 4, 3)
    d.line([(x - 10, y - 26), (x - 10, y - 8)], fill=WHITE)
    d.rectangle([x - 15, y - 33, x + 15, y - 30], fill=rgb("#8fa3dc"))


def person(d, x, y, skin, coat, hat, hatcol=WHITE, apron=None, mood="ok", armL=None, armR=None, hair=rgb("#3b2320")):
    """x = centre, y = feet. About 44px tall. arms are hand offsets from the shoulder."""
    x, y = int(x), int(y)
    dk = mix(coat, INK, 0.35)
    d.rectangle([x - 6, y - 10, x - 2, y - 2], fill=rgb("#2d2350"))
    d.rectangle([x + 2, y - 10, x + 6, y - 2], fill=rgb("#2d2350"))
    d.rectangle([x - 8, y - 2, x - 2, y], fill=INK)
    d.rectangle([x + 2, y - 2, x + 8, y], fill=INK)
    d.rounded_rectangle([x - 9, y - 28, x + 9, y - 9], 3, fill=coat)
    d.rectangle([x + 6, y - 25, x + 9, y - 11], fill=dk)
    if apron:
        d.rectangle([x - 6, y - 23, x + 5, y - 8], fill=apron)
        d.line([(x - 6, y - 16), (x + 5, y - 16)], fill=mix(apron, INK, 0.25))
    for side, arm in ((-1, armL), (1, armR)):
        ax, ay = arm or (side * 3, 13)
        sx, sy = x + side * 9, y - 25
        d.line([(sx, sy), (sx + ax, sy + ay)], fill=dk, width=4)
        hx, hy = sx + ax, sy + ay
        d.rectangle([hx - 2, hy - 2, hx + 1, hy + 1], fill=skin)
    d.rounded_rectangle([x - 7, y - 42, x + 7, y - 28], 3, fill=skin)
    d.rectangle([x - 7, y - 42, x + 7, y - 39], fill=hair)
    d.rectangle([x - 4, y - 36, x - 3, y - 34], fill=INK)
    d.rectangle([x + 3, y - 36, x + 4, y - 34], fill=INK)
    m = mix(skin, INK, 0.55)
    if mood == "sad":
        d.line([(x - 2, y - 31), (x + 2, y - 31)], fill=m)
        d.point((x - 3, y - 30), fill=m); d.point((x + 3, y - 30), fill=m)
        d.point((x - 5, y - 38), fill=INK); d.point((x + 5, y - 38), fill=INK)
    elif mood == "happy":
        d.line([(x - 2, y - 30), (x + 2, y - 30)], fill=m)
        d.point((x - 3, y - 31), fill=m); d.point((x + 3, y - 31), fill=m)
    else:
        d.line([(x - 2, y - 31), (x + 2, y - 31)], fill=m)
    if hat == "chef":
        d.rectangle([x - 6, y - 47, x + 6, y - 41], fill=hatcol)
        d.rounded_rectangle([x - 9, y - 55, x + 9, y - 46], 3, fill=hatcol)
        d.line([(x - 6, y - 42), (x + 6, y - 42)], fill=SNOW2)
    elif hat == "beanie":
        d.rounded_rectangle([x - 8, y - 48, x + 8, y - 40], 3, fill=hatcol)
        d.rectangle([x - 8, y - 42, x + 8, y - 39], fill=mix(hatcol, WHITE, 0.45))
        d.rectangle([x - 2, y - 51, x + 1, y - 48], fill=WHITE)
    elif hat == "straw":
        d.rectangle([x - 12, y - 42, x + 12, y - 40], fill=hatcol)
        d.rounded_rectangle([x - 7, y - 48, x + 7, y - 41], 2, fill=hatcol)
        d.line([(x - 7, y - 43), (x + 7, y - 43)], fill=rgb("#b0413e"))
    elif hat == "cap":
        d.rounded_rectangle([x - 8, y - 47, x + 8, y - 40], 3, fill=hatcol)
        d.rectangle([x + 4, y - 41, x + 13, y - 40], fill=mix(hatcol, INK, 0.3))


# ---------- scenes: each takes (t seconds into scene) and returns a 320x180 image ----------
def corridor(travel, bright=1.0):
    """One-point perspective aisle of cheese shelves."""
    im = Image.new("RGB", (W, H), DEEP[0])
    d = ImageDraw.Draw(im)
    cx, cy, f = 160, 62, 104
    pr = lambda X, Y, z: (cx + X * f / z, cy + Y * f / z)
    fog = rgb("#ffd27a")
    zs = 0.42
    first = math.floor(travel / zs)
    X = 1.0
    for i in range(first + 26, first - 1, -1):
        z0 = max(0.5, i * zs - travel + 0.55)
        z1 = i * zs - travel + 0.55 + zs
        if z1 <= 0.52:
            continue
        dep = clamp((z1 - 0.5) / 9)
        shade = lambda c: mix(mix(c, INK, 0.62 * dep ** 0.7 + (1 - bright)), fog, max(0, dep - 0.55) * 1.6)
        # floor and ceiling
        d.polygon([pr(-X, .78, z0), pr(X, .78, z0), pr(X, .78, z1), pr(-X, .78, z1)],
                  fill=shade(rgb("#4a3180") if i % 2 else rgb("#3f2a70")))
        d.polygon([pr(-X, -1.2, z0), pr(X, -1.2, z0), pr(X, -1.2, z1), pr(-X, -1.2, z1)],
                  fill=shade(rgb("#1c1138")))
        if i % 4 == 0:
            d.polygon([pr(-.16, -1.19, z0), pr(.16, -1.19, z0), pr(.16, -1.19, z1), pr(-.16, -1.19, z1)],
                      fill=shade(rgb("#ffe9a8")))
        for sgn in (-1, 1):
            d.polygon([pr(sgn * X, -1.2, z0), pr(sgn * X, .78, z0), pr(sgn * X, .78, z1), pr(sgn * X, -1.2, z1)],
                      fill=shade(rgb("#24123a")))
            rows = 6
            rh = 1.98 / rows
            for k in range(rows):
                y0 = -1.2 + k * rh
                yb = y0 + rh
                d.polygon([pr(sgn * X, yb - .045, z0), pr(sgn * X, yb, z0), pr(sgn * X, yb, z1), pr(sgn * X, yb - .045, z1)],
                          fill=shade(rgb("#8a5530")))
                c = tones(0.25 + 0.6 * ((i * 7 + k * 3 + (sgn > 0) * 2) % 5) / 4)
                a, b = z0 + (z1 - z0) * .06, z0 + (z1 - z0) * .94
                p, q = y0 + rh * .26, yb - .05
                iz, iy = (b - a) * .13, (q - p) * .2
                P = lambda z, y: pr(sgn * X, y, z)
                d.polygon([P(a + iz, p), P(b - iz, p), P(b, p + iy), P(b, q - iy), P(b - iz, q), P(a + iz, q), P(a, q - iy), P(a, p + iy)],
                          fill=shade(c["side"]))
                d.polygon([P(a + iz, p), P(b - iz, p), P(b, p + iy), P(a, p + iy)], fill=shade(c["top"]))
                d.polygon([P(a, q - iy), P(b, q - iy), P(b - iz, q), P(a + iz, q)], fill=shade(c["dark"]))
                if z0 < 2.6:
                    for m in range(1, 7):
                        for n in (.42, .6):
                            if (m + int(n * 10) + i) % 4:
                                d.point(P(a + (b - a) * m / 7, p + (q - p) * n), fill=shade(c["dot"]))
    return im


def vault_scene(t):
    openp = 0.52 + 0.48 * ease(seg(t, 0.35, 2.3))
    im = night(112).copy()
    d = ImageDraw.Draw(im)
    for x, s in ((18, 30), (42, 22), (284, 26), (306, 34)):
        tree(d, x, 122, s, t)
    # stone wall
    d.rectangle([72, 6, 248, 124], fill=rgb("#4d4279"))
    r = random.Random(2)
    for j, y in enumerate(range(6, 124, 10)):
        for x in range(72 - (j % 2) * 10, 248, 20):
            c = mix(rgb("#4d4279"), rgb("#6b5ea0"), r.random() * 0.6)
            d.rectangle([max(72, x + 1), y + 1, min(248, x + 18), y + 8], fill=c)
    for x in range(68, 253):
        d.line([(x, 3 - (x * 7 % 3)), (x, 8 + (x * 5 % 11 > 7) * 3 + (x % 3 == 0))], fill=WHITE)
    cx, cy, R = 160, 66, 50
    d.ellipse([cx - R - 6, cy - R - 6, cx + R + 6, cy + R + 6], fill=rgb("#2a2150"), outline=rgb("#9a8cd0"))
    # inside of the vault
    inside = corridor(0.6 + t * 0.15)
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse([cx - R, cy - R, cx + R, cy + R], fill=255)
    glow(inside, cx, cy, 60, 60, rgb("#ffe39a"), 0.45)
    im.paste(inside, (0, cy - 62), m)
    glow(im, cx, cy + 4, 60 + 110 * openp, 50 + 62 * openp, rgb("#ffcf66"), 0.42 * openp)
    # door: squashes toward its left hinge
    k = math.cos(openp * math.pi / 2 * 0.93)
    dw = max(5, 2 * R * k)
    x0, x1 = cx - R, cx - R + dw
    if openp > 0.5:
        x0 = cx - R - dw * 0.35 - 6
        x1 = x0 + dw + 5
    thick = 3 + 9 * openp
    steel = [rgb("#5f6f9e"), rgb("#8fa0cf"), rgb("#c5d2f3")]
    d.ellipse([x0 + thick * .5, cy - R, x1 + thick, cy + R], fill=rgb("#3a4470"))
    d.ellipse([x0, cy - R, x1, cy + R], fill=steel[1], outline=steel[2])
    mx, hw = (x0 + x1) / 2, (x1 - x0) / 2
    d.ellipse([mx - hw * .82, cy - R * .82, mx + hw * .82, cy + R * .82], fill=steel[0], outline=rgb("#46527f"))
    for i in range(12):
        a = i / 12 * 2 * math.pi
        px, py = mx + hw * .91 * math.cos(a), cy + R * .91 * math.sin(a)
        d.rectangle([px - (hw > 20), py - 1, px + (hw > 20), py + 1], fill=steel[2])
    spin = 5 * ease(seg(t, 0, 0.9))
    for i in range(5):
        a = i / 5 * 2 * math.pi + spin
        d.line([(mx, cy), (mx + hw * .5 * math.cos(a), cy + R * .5 * math.sin(a))], fill=steel[2], width=3 if hw > 20 else 1)
    d.ellipse([mx - hw * .5, cy - R * .5, mx + hw * .5, cy + R * .5], outline=steel[2], width=2)
    d.ellipse([mx - hw * .16, cy - R * .16, mx + hw * .16, cy + R * .16], fill=GOLD, outline=rgb("#a8660f"))
    # light spilling on the snow
    a = np.asarray(im).copy().astype(float)
    spread = 20 + 85 * openp
    mask = (YY > 114) & (np.abs(XX - cx) < spread * (0.45 + (YY - 114) / 50)) & (BAY < 0.62 * openp)
    a[mask] = a[mask] * .35 + np.array(rgb("#ffd06a")) * .65
    im = Image.fromarray(a.astype(np.uint8))
    snowfall(im, t)
    z = 1 + 2.6 * ease(seg(t, 3.0, 4.15)) ** 1.6
    if z > 1.01:
        w, h = W / z, H / z
        bx, by = cx - w * .5, cy - h * (cy / H)
        im = im.resize((W, H), Image.NEAREST, (bx, by, bx + w, by + h))
    return im


def shelves_scene(t):
    im = corridor(0.6 + t * 1.25)
    glow(im, 160, 62, 70, 50, rgb("#ffe39a"), 0.4)
    n = int(500000 * (1 - (1 - seg(t, 0.15, 2.1)) ** 3))
    pop = 1 if t < 2.1 else 1 + 0.18 * max(0, 1 - (t - 2.1) / 0.25)
    ptext(im, 160, 60, f"{n:,}", int(44 * pop), grad=[rgb("#fff3c4"), rgb("#ffd34d"), rgb("#ff9a3c")])
    if t > 2.1:
        d = ImageDraw.Draw(im)
        r = random.Random(8)
        for i in range(14):
            a, q = r.random() * 6.28, (t - 2.1) * (60 + 60 * r.random())
            if q < 90:
                x, y = 160 + 60 * math.cos(a) + q * math.cos(a), 60 + 20 * math.sin(a) + q * .6 * math.sin(a)
                d.line([(x - 1, y), (x + 1, y)], fill=WHITE); d.line([(x, y - 1), (x, y + 1)], fill=WHITE)
    return im


def barn(d, x, y, t):
    d.rectangle([x, y - 38, x + 62, y], fill=rgb("#7c3b32"))
    for k in range(x + 4, x + 62, 6):
        d.line([(k, y - 38), (k, y)], fill=rgb("#64302b"))
    d.polygon([(x - 6, y - 36), (x + 14, y - 60), (x + 48, y - 60), (x + 68, y - 36)], fill=SNOW)
    d.polygon([(x - 6, y - 36), (x + 68, y - 36), (x + 66, y - 40), (x - 4, y - 40)], fill=WHITE)
    d.rectangle([x + 22, y - 24, x + 40, y], fill=rgb("#3f1f22"), outline=rgb("#c9a27a"))
    d.line([(x + 22, y - 24), (x + 40, y)], fill=rgb("#c9a27a")); d.line([(x + 40, y - 24), (x + 22, y)], fill=rgb("#c9a27a"))
    for wx in (x + 6, x + 48):
        d.rectangle([wx, y - 28, wx + 9, y - 19], fill=rgb("#ffdf7e"), outline=rgb("#4a2624"))
        d.line([(wx + 4, y - 28), (wx + 4, y - 19)], fill=rgb("#4a2624"))
    cols = [rgb("#ff5fa2"), rgb("#ffd34d"), rgb("#6fe0ff"), rgb("#ff9a3c")]
    for i, k in enumerate(range(x - 4, x + 68, 5)):
        if (int(t * 3) + i) % 4:
            d.rectangle([k, y - 35 + (i % 2), k + 1, y - 34 + (i % 2)], fill=cols[i % 4])


def dairy_scene(t):
    im = night(112).copy()
    d = ImageDraw.Draw(im)
    tree(d, 14, 120, 30, t); tree(d, 306, 120, 32, t)
    barn(d, 28, 120, t)
    month = 1 + int(11.99 * seg(t, 0.35, 3.3))
    # farmer looking at the wheel
    blink = 1 if int(t * 2) % 2 else 0
    person(d, 134, 126, rgb("#e8b48c"), rgb("#3f6fae"), "straw", rgb("#e3bd62"), mood="sad", armL=(-1, 13), armR=(3, 12 + blink))
    d.rectangle([158, 114, 206, 117], fill=rgb("#8a5530")); d.rectangle([162, 117, 165, 127], fill=rgb("#5e3820")); d.rectangle([199, 117, 202, 127], fill=rgb("#5e3820"))
    wheel(im, 182, 98, 19, 5, 11, age=0.1 + 0.25 * seg(t, 0, 4))
    d = ImageDraw.Draw(im)
    # calendar
    cx, cy = 182, 44
    d.rectangle([cx - 27, cy - 24, cx + 27, cy + 26], fill=rgb("#cfc4ee"))
    d.rectangle([cx - 27, cy - 26, cx + 27, cy + 23], fill=WHITE)
    d.rectangle([cx - 27, cy - 26, cx + 27, cy - 12], fill=rgb("#e0457b"))
    ptext(im, cx, cy - 18, "MONTH", 10, outline=None)
    ptext(im, cx, cy + 6, str(month), 28, fill=INK, outline=None)
    for k in (-16, 16):
        d.rectangle([cx + k - 1, cy - 30, cx + k + 1, cy - 23], fill=rgb("#8d78c9"))
    for m in range(1, month):                     # torn-off pages blow away
        t0 = 0.35 + (3.3 - 0.35) * m / 11.99
        q = t - t0
        if 0 <= q < 0.8:
            x, y = cx + 20 + q * 130, cy - 4 - 46 * q + 80 * q * q
            w = 9 + 5 * math.cos(q * 14)
            d.polygon([(x - w, y - 9), (x + w, y - 12), (x + w, y + 8), (x - w, y + 11)], fill=WHITE, outline=rgb("#8d78c9"))
            d.line([(x - w + 2, y - 6), (x + w - 2, y - 8)], fill=rgb("#e0457b"), width=2)
    # money jar empties a bit every month
    jx = 246
    left = 24 - 2 * month
    jar(d, jx, 126, left)
    for m in range(1, month + 1):
        q = t - (0.35 + (3.3 - 0.35) * (m - 1) / 11.99)
        if 0 <= q < 0.7:
            for j in (0, 1):
                coin(d, jx + (24 + 40 * j) * q * 1.6, 92 - 70 * q + 95 * q * q + j * 3)
    snowfall(im, t + 5)
    return im


def age_scene(t):
    p = ease(seg(t, 0.4, 3.0))
    im = dither_bg(DEEP, 0, 130)
    d = ImageDraw.Draw(im)
    for row, y in enumerate((14, 44, 74)):
        for k in range(12):
            drum(d, k * 28 - 6 - row * 5, y, 24, 15, 0.3 + 0.5 * ((k * 3 + row) % 4) / 3, dim=0.68)
        d.rectangle([0, y + 17, W, y + 19], fill=rgb("#3b2440"))
    glow(im, 118, 66, 120, 80, rgb("#ffb93f"), 0.25 + 0.35 * p)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 108, W, 112], fill=rgb("#a0663a")); d.rectangle([0, 112, W, H], fill=rgb("#5e3820"))
    d.line([(0, 108), (W, 108)], fill=rgb("#d0915a"))
    for x in range(10, W, 46):
        d.line([(x, 114), (x + 26, 114)], fill=rgb("#4c2c1a"))
    wheel(im, 104, 50, 62, 17, 38, age=p)
    d = ImageDraw.Draw(im)
    if p > 0.2:
        r = random.Random(int(t * 6))
        for _ in range(5):
            x, y = 104 + r.randint(-60, 60), r.randint(26, 90)
            d.line([(x - 2, y), (x + 2, y)], fill=WHITE); d.line([(x, y - 2), (x, y + 2)], fill=WHITE)
    # price tag
    x0, y0 = 196, 26
    d.line([(158, 62), (x0 + 5, y0 + 20)], fill=rgb("#e9dfff"))
    pulse = 1 if p in (0, 1) else int(t * 12) % 2
    d.polygon([(x0, y0 + 20), (x0 + 13, y0), (x0 + 108, y0), (x0 + 108, y0 + 41), (x0 + 13, y0 + 41)], fill=WHITE, outline=INK)
    d.ellipse([x0 + 5, y0 + 17, x0 + 10, y0 + 22], fill=DEEP[1])
    price = 15.60 + (18.93 - 15.60) * p
    ptext(im, x0 + 61, y0 + 16 - (pulse if 0 < p < 1 else 0), f"€{price:.2f}", 22, fill=mix(rgb("#5b3aa0"), rgb("#1f9d5b"), p), outline=None)
    ptext(im, x0 + 61, y0 + 33, "per kg", 10, fill=rgb("#6d6390"), outline=None)
    # age bar
    bx0, bx1, by = 200, 302, 88
    ptext(im, (bx0 + bx1) / 2, by - 9, f"{12 + int(round(12 * p))} MONTHS", 12)
    d = ImageDraw.Draw(im)
    d.rectangle([bx0, by, bx1, by + 9], fill=INK, outline=SNOW2)
    fill = int((bx1 - bx0 - 4) * (0.5 + 0.5 * p))
    for x in range(fill):
        d.line([(bx0 + 2 + x, by + 2), (bx0 + 2 + x, by + 7)], fill=mix(rgb("#ffe08a"), rgb("#ff8a2a"), x / 98))
    return im


TAPS = (0.75, 1.45)
BURST = 2.75


def hammer_scene(t):
    im = dither_bg(DEEP, 0, 130)
    d = ImageDraw.Draw(im)
    for row, y in enumerate((14, 44, 74)):
        for k in range(12):
            drum(d, k * 28 - 14 + row * 6, y, 24, 15, 0.3 + 0.5 * ((k * 3 + row) % 4) / 3, dim=0.68)
        d.rectangle([0, y + 17, W, y + 19], fill=rgb("#3b2440"))
    glow(im, 188, 70, 110, 80, rgb("#ffb93f"), 0.45)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 122, W, H], fill=rgb("#3a2662")); d.line([(0, 122), (W, 122)], fill=rgb("#6a4fa3"))
    d.rectangle([134, 108, 244, 112], fill=rgb("#a0663a")); d.rectangle([140, 112, 146, 124], fill=rgb("#5e3820")); d.rectangle([232, 112, 238, 124], fill=rgb("#5e3820"))
    wx, wy = 189, 62
    # hammer swing
    ang = -1.25
    for tp in TAPS:
        if tp - 0.3 < t <= tp:
            ang = -1.25 + 1.35 * ((t - tp + 0.3) / 0.3) ** 3
        elif tp < t < tp + 0.3:
            ang = 0.1 - 1.35 * ease((t - tp) / 0.3)
    hit = max([1 - (t - tp) / 0.18 for tp in TAPS if 0 <= t - tp < 0.18] or [0])
    if t < BURST:
        shake = int(2 * math.sin(t * 70)) if t > BURST - 0.35 else 0
        wheel(im, wx + shake + round(hit), wy, 46, 13, 32, age=0.45)
    d = ImageDraw.Draw(im)
    px, py = 100, 106
    d.rectangle([84, 107, 118, 126], fill=rgb('#8a5530'), outline=rgb('#5e3820'))
    d.line([(85, 113), (117, 113)], fill=rgb('#5e3820')); d.line([(85, 119), (117, 119)], fill=rgb('#5e3820'))
    happy = t > 1.9
    hx, hy = 13 + 6 * math.cos(ang), 2 + 12 * math.sin(ang)
    if happy:
        hx, hy = 8, 11
    person(d, px, py, rgb("#c98d62"), rgb("#e9e4fb"), "cap", rgb("#2f8f6b"), mood="happy" if happy else "ok", armL=(-2, 13), armR=(hx, hy))
    sx, sy = px + 9 + hx, py - 25 + hy
    a2 = ang if not happy else 0.9
    ex, ey = sx + 26 * math.cos(a2), sy + 26 * math.sin(a2)
    d.line([(sx, sy), (ex, ey)], fill=rgb("#b57a45"), width=3)
    nx, ny = -math.sin(a2), math.cos(a2)
    d.line([(ex - 7 * nx, ey - 7 * ny), (ex + 7 * nx, ey + 7 * ny)], fill=rgb("#c5d2f3"), width=6)
    d.line([(ex - 7 * nx, ey - 7 * ny), (ex + 7 * nx, ey + 7 * ny)], fill=rgb("#8fa0cf"), width=2)
    for i, tp in enumerate(TAPS):
        q = t - tp
        if 0 <= q < 0.6:
            for k in (1, 2, 3):
                rr = 6 + 26 * q + k * 5
                if q < 0.4:
                    d.arc([146 - rr, 80 - rr, 146 + rr, 80 + rr], 150, 260, fill=mix(WHITE, DEEP[3], q * 2))
            ptext(im, 140 + i * 44, 34 - 12 * q, "TOK", 20, fill=GOLD)
            d = ImageDraw.Draw(im)
    if 1.9 < t < BURST + 0.04:
        q = seg(t, 1.9, 2.1)
        r = int(17 * (q + 0.25 * math.sin(q * math.pi)))
        cx, cy = wx, 34
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=rgb("#25b36b"), outline=WHITE)
        if q >= 1:
            d.line([(cx - 8, cy), (cx - 2, cy + 6), (cx + 8, cy - 6)], fill=WHITE, width=4)
    if t >= BURST:
        q = t - BURST
        if q < 0.12:
            glow(im, wx, wy + 16, 150, 110, WHITE, 1.0)
            d = ImageDraw.Draw(im)
        # exactly 40 tokens settle into a 10 x 4 grid
        for i in range(40):
            c, rw = i % 10, i // 10
            gx, gy = 142 + c * 17, 30 + rw * 19
            a = i * 2.4
            bx, by = wx + 74 * math.cos(a), wy + 14 + 44 * math.sin(a)
            u1, u2 = 1 - (1 - seg(q, 0, 0.45)) ** 3, ease(seg(q, 0.5 + i * 0.008, 1.0 + i * 0.008))
            x = wx + (bx - wx) * u1; y = wy + 14 + (by - wy - 14) * u1
            x, y = x + (gx - x) * u2, y + (gy - y) * u2
            token(d, x, y + (math.sin(t * 5 + c * .7) * 1.3 if u2 >= 1 else 0), 7, 1 if u2 >= 1 else math.cos(q * 9 + i))
    return im


def market_scene(t):
    im = night(112).copy()
    d = ImageDraw.Draw(im)
    tree(d, 104, 116, 22, t); tree(d, 309, 116, 26, t)
    # warm shop fronts behind the buyers
    for x, c, awn in ((136, "#5b3a7e", "#e0457b"), (194, "#3d4f8c", "#ff9a3c"), (252, "#4a3a86", "#35b38a")):
        d.rectangle([x, 62, x + 50, 118], fill=rgb(c))
        d.rectangle([x + 5, 78, x + 45, 104], fill=rgb("#ffdf8c"))
        for k in range(5):
            d.rectangle([x - 2 + k * 11, 62, x + 8 + k * 11, 74], fill=rgb(awn) if k % 2 == 0 else WHITE)
            d.pieslice([x - 2 + k * 11, 69, x + 8 + k * 11, 79], 0, 180, fill=rgb(awn) if k % 2 == 0 else WHITE)
        for q in range(x - 3, x + 54):
            d.line([(q, 58 - (q * 7 % 3)), (q, 62)], fill=WHITE)
    bob = lambda k: int(abs(math.sin(t * 5 + k)) * 2)
    got = seg(t, 0.9, 4.2)
    person(d, 34, 126 - (bob(0) if got > .3 else 0), rgb("#e8b48c"), rgb("#3f6fae"), "straw", rgb("#e3bd62"), mood="happy", armR=(9, -3 + bob(2)), armL=(-2, 13))
    person(d, 160, 126 - bob(1), rgb("#f0c39d"), rgb("#f1edff"), "chef", WHITE, apron=rgb("#d8cff3"), mood="happy", armL=(-8, -4))
    person(d, 219, 126 - bob(2), rgb("#8f5b3d"), rgb("#b8433f"), None, apron=rgb("#f4efe0"), mood="happy", armL=(-8, -4), hair=rgb("#1d1420"))
    person(d, 277, 126 - bob(3), rgb("#d9a077"), rgb("#7a4fd0"), "beanie", rgb("#ff7a59"), mood="happy", armL=(-6, 2))
    d.rectangle([259, 98, 264, 107], fill=INK, outline=rgb("#9fb4ff"))
    # chef and deli owner get a little cheese too
    jx = 72
    n = 0
    for i in range(30):
        t0 = 0.35 + i * 0.12
        q = (t - t0) / 0.75
        dst = (150, 209, 262)[i % 3]
        if 0 <= q < 1:
            x = jx + (dst - jx) * q
            token(d, x, 92 - (150 + 20 * (i % 3)) * q * (1 - q), 5, math.cos(q * 12))
        q2 = (t - t0 - 0.55) / 0.75
        if 0 <= q2 < 1:
            x = dst + (jx - dst) * q2
            coin(d, x, 92 - (75 + 15 * (i % 3)) * q2 * (1 - q2), 4)
        n += q2 >= 1
    jar(d, jx, 126, n)
    snowfall(im, t + 11)
    return im


def bounce(t):
    if t <= 0: return 0
    if t < 0.36: return (t / 0.36) ** 2
    if t < 0.60: return 1 - 0.16 * math.sin((t - 0.36) / 0.24 * math.pi)
    if t < 0.76: return 1 - 0.05 * math.sin((t - 0.60) / 0.16 * math.pi)
    return 1


def end_scene(t):
    im = dither_bg(NIGHT, 0, 160)
    d = ImageDraw.Draw(im)
    r = random.Random(4)
    for i in range(110):
        x, y = r.randrange(W), r.randrange(130)
        if (int(t * 2) + i) % 6:
            d.point((x, y), fill=r.choice([WHITE, SNOW2, rgb("#8d78c9")]))
    # cheese moon with a wedge missing
    p = 1 - (1 - seg(t, 0, 1.3)) ** 3
    mx, my, R = 160, int(150 - 112 * p), 32
    glow(im, mx, my, 96, 78, rgb("#ffb347"), 0.6)
    c = tones(0.55)
    d = ImageDraw.Draw(im)
    d.ellipse([mx - R, my - R + 3, mx + R, my + R + 3], fill=c["dark"])
    d.ellipse([mx - R, my - R, mx + R, my + R], fill=c["side"])
    d.ellipse([mx - R + 3, my - R + 3, mx + R - 3, my + R - 3], fill=c["top"])
    d.ellipse([mx - R + 8, my - R + 8, mx + R - 8, my + R - 8], outline=c["side"])
    for i in range(34):
        a = i / 34 * 6.283
        if i % 5:
            d.point((int(mx + 27 * math.cos(a)), int(my + 27 * math.sin(a))), fill=c["dot"])
    for _ in range(26):
        a, q = r.random() * 6.28, r.random() * 21
        d.point((int(mx + q * math.cos(a)), int(my + q * math.sin(a))), fill=c["side"])
    w1, w2 = -0.75, -0.12
    d.polygon([(mx + 1, my)] + [(mx + (R + 3) * math.cos(a), my + (R + 3) * math.sin(a)) for a in np.linspace(w1, w2, 8)], fill=NIGHT[2])
    d.line([(mx + 1, my), (mx + R * math.cos(w1), my + R * math.sin(w1))], fill=c["dark"], width=2)
    d.line([(mx + 1, my + 1), (mx + R * math.cos(w2), my + 1 + R * math.sin(w2))], fill=mix(c["top"], WHITE, .5), width=2)
    mountains(d, 166, 11, 6, 26, 44, rgb("#7f6cc0"), rgb("#5f4b9c"), rgb("#34235f"))
    for x in range(W):
        y = 160 + int(3 * math.sin(x / 38) + 2 * math.sin(x / 17 + 1))
        d.line([(x, y), (x, H)], fill=SNOW)
        d.point((x, y), fill=WHITE)
    for x, s in ((16, 34), (40, 24), (276, 26), (302, 36)):
        tree(d, x, 170, s, t)
    snowfall(im, t + 20)
    b = bounce(t - 0.9)
    if b > 0:
        ptext(im, 160, -20 + 112 * b, NAME, 52, grad=[rgb("#c55cff"), rgb("#ff5fa2"), rgb("#ff9a3c"), rgb("#ffd34d")])
    return im


SCENES = [vault_scene, shelves_scene, dairy_scene, age_scene, hammer_scene, market_scene, end_scene]
# *stars* = gold
CAPS = [
    ("This bank vault is *full* *of* *parmesan.*", None),
    ("*500,000* *wheels.* The bank lends dairies money against them.", None),
    ("Dairies pay farmers every *30* *days.* The cheese takes *12+* *months.*", None),
    ("12 months: *€15.60/kg*  ·  24 months: *€18.93/kg*", "Milan wholesale, Nov 2026. Prices can fall."),
    ("Passes the hammer test? *1* *kg* *=* *1* *token.*", None),
    ("The dairy gets *cash* *now.* You get cheese later, or sell anytime.", None),
    (None, None),
]


# ---------- crisp captions ----------
@lru_cache(None)
def cfont(size, bold=True):
    return ImageFont.truetype(FONTS + ("segoeuib.ttf" if bold else "segoeui.ttf"), size)


def rich_lines(words, f, maxw):
    sp = f.getlength(" ")
    ws = [f.getlength(w.strip("*")) for w in words]
    total = sum(ws) + sp * (len(ws) - 1)
    if total <= maxw:
        return [(words, total)]
    best = None
    for i in range(1, len(words)):
        a = sum(ws[:i]) + sp * (i - 1)
        b = sum(ws[i:]) + sp * (len(ws) - i - 1)
        score = max(a, b) - (500 if words[i - 1].strip("*")[-1] in ".?," else 0)
        if max(a, b) <= maxw and (best is None or score < best[0]):
            best = (score, [(words[:i], a), (words[i:], b)])
    return best[1] if best else None


CARD = (14, 131, 305, 175)


@lru_cache(None)
def caption_layer(i):
    main, small = CAPS[i]
    lay = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    x0, y0, x1, y1 = (v * S for v in CARD)
    maxw = x1 - x0 - 90
    size = 80
    while True:
        lines = rich_lines(main.split(), cfont(size), maxw)
        if lines and not (small and len(lines) > 1):
            break
        size -= 2
    lh = int(size * 1.18)
    block = lh * len(lines) + (58 if small else 0)
    y = (y0 + y1) / 2 + 8 - block / 2
    f = cfont(size)
    for words, w in lines:
        x = (x0 + x1) / 2 - w / 2
        for wd in words:
            d.text((x, y + lh / 2), wd.strip("*"), fill=GOLD if "*" in wd else WHITE, font=f, anchor="lm")
            x += f.getlength(wd.strip("*")) + f.getlength(" ")
        y += lh
    if small:
        d.text(((x0 + x1) / 2, y + 30), small, fill=rgb("#b9afd8"), font=cfont(42, False), anchor="mm")
    return lay


@lru_cache(None)
def card_layer():
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = CARD
    d.rounded_rectangle([x0, y0, x1, y1], 5, fill=INK + (255,), outline=rgb("#3a3358") + (255,))
    for x in range(x0 - 1, x1 + 2):
        e = min(x - x0 + 1, x1 + 1 - x)
        top = y0 - 2 - int(1.5 * math.sin(x / 9) + 1.2 * math.sin(x / 4.3)) + (2 if e < 2 else 0)
        bot = y0 + 1 + (5 if e < 3 else 0)
        d.line([(x, top), (x, bot)], fill=WHITE + (255,))
        d.point((x, bot), fill=SNOW2 + (255,))
    return im.resize((W * S, H * S), Image.NEAREST)


@lru_cache(None)
def end_layer():
    lay = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    d.text((960, 718), "The first token that gets better with age.", fill=WHITE, font=cfont(74), anchor="mm",
           stroke_width=7, stroke_fill=INK)
    t = "Concept for #Shipmas @MeteoraEco"
    f = cfont(46)
    w = f.getlength(t)
    d.rounded_rectangle([960 - w / 2 - 34, 792, 960 + w / 2 + 34, 866], 37, fill=INK)
    d.text((960, 827), t, fill=rgb("#d9cff5"), font=f, anchor="mm")
    return lay


def faded(lay, a):
    if a >= 1: return lay
    al = lay.getchannel("A").point(lambda v: int(v * a))
    lay = lay.copy(); lay.putalpha(al)
    return lay


FADE = 0.3


def frame(T):
    i = max(k for k in range(7) if CUTS[k] <= T + 1e-6)
    t = T - CUTS[i]
    low = SCENES[i](t)
    if i and t < FADE:                               # dithered dissolve from the previous scene
        prev = SCENES[i - 1](CUTS[i] - CUTS[i - 1] + t)
        m = (BAY < (t + 1 / FPS) / FADE)[..., None]
        low = Image.fromarray(np.where(m, np.asarray(low), np.asarray(prev)))
    im = low.resize((W * S, H * S), Image.NEAREST)
    if i < 6:
        im.paste(card_layer(), (0, 0), card_layer())
        lay = faded(caption_layer(i), 1 if i == 0 else seg(t, 0.05, 0.3))
        im.paste(lay, (0, 0), lay)
    else:
        a = ease(seg(t, 1.55, 1.9))
        if t < 0.25:
            dy = int(300 * (t / 0.25) ** 2)
            im.paste(card_layer(), (0, dy), card_layer())
        if a > 0:
            lay = faded(end_layer(), a)
            im.paste(lay, (0, 0), lay)
    return im


# ---------- sound: original chiptune + effects ----------
SR = 44100


def audio(path):
    n = SR * 30
    mixb = np.zeros(n)
    rng = np.random.default_rng(5)
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)

    def add(t, sig, g=1.0):
        a = int(t * SR); b = min(n, a + len(sig))
        if a < n: mixb[a:b] += sig[:b - a] * g

    def note(m, dur, kind="sq", duty=.5, decay=5, m2=None):
        t = np.arange(int(dur * SR)) / SR
        f = np.full_like(t, hz(m)) if m2 is None else hz(m) * (hz(m2) / hz(m)) ** (t / dur)
        ph = np.cumsum(f) / SR % 1
        s = np.where(ph < duty, 1., -1.) if kind == "sq" else 4 * np.abs(ph - .5) - 1
        env = np.exp(-decay * t) * np.minimum(1, t / .004) * np.minimum(1, (dur - t) / .01)
        return s * env

    def noise(dur, decay, hp=True):
        t = np.arange(int(dur * SR)) / SR
        s = rng.uniform(-1, 1, len(t))
        if hp: s = np.diff(s, prepend=0)
        return s * np.exp(-decay * t)

    C, Am, F, G, Em = (48, 52, 55), (45, 48, 52), (41, 45, 48), (43, 47, 50), (40, 43, 47)
    bars = [C, F, Am, G, Am, Em, F, G, C, C, F, G, F, C, C]
    mel = [
        [72, 0, 76, 79, 0, 76, 74, 72], [77, 0, 76, 74, 72, 0, 69, 0],
        [76, 0, 81, 79, 0, 76, 74, 76], [79, 0, 78, 79, 83, 0, 79, 0],
        [69, 0, 72, 0, 71, 0, 69, 0], [67, 0, 71, 0, 69, 0, 64, 0],
        [69, 72, 77, 0, 76, 77, 81, 0], [79, 83, 86, 0, 83, 86, 91, 0],
        [0] * 8, [0, 0, 0, 0, 0, 0, 79, 83],
        [81, 0, 84, 81, 77, 0, 81, 84], [83, 0, 86, 83, 79, 0, 83, 86],
        [84, 81, 77, 81, 84, 0, 86, 0], [88, 0, 84, 0, 91, 0, 0, 88], [96, 0, 0, 0, 0, 0, 0, 0]]
    for b, (ch, ml) in enumerate(zip(bars, mel)):
        t0 = b * 2
        quiet = b in (8, 9)
        last = b == 14
        for e in range(8):
            t = t0 + e * .25
            if last and e: break
            if not quiet or b == 9 and e > 5:
                add(t, noise(.05, 70), .10 if e % 2 else .06)
            if ml[e]:
                add(t, note(ml[e], 1.6 if last else .32, duty=.25, decay=2.2 if last else 6), .15)
                add(t + .125, note(ml[e], .2, duty=.25, decay=9), .035)
            if not quiet:
                add(t, note(ch[(e * 2) % 3] + 24, .14, duty=.125, decay=14), .05)
            if e % 2 == 0:
                add(t, note(ch[0] - (0 if e % 4 == 0 else -7), 1.4 if last else .4, "tri", decay=2 if last else 3), .30 if not quiet else .2)
        if not quiet and not last and b not in (4, 5):
            for e in (0, 4): add(t0 + e * .25, note(45, .14, "tri", decay=18, m2=24), .5)
            for e in (2, 6): add(t0 + e * .25, noise(.12, 32, False), .09)
    # effects
    for k in range(6): add(.08 + k * .13, note(38 + k % 2, .05, duty=.3, decay=30), .10)
    add(.7, note(33, 1.7, "tri", decay=.6, m2=45), .22)
    add(1.5, note(60, 1.0, duty=.5, decay=2, m2=84), .035)
    for k in range(22): add(4.15 + k * .09, note(84 + k // 2, .03, duty=.5, decay=40), .04)
    add(6.1, note(84, .5, duty=.25, decay=6), .10); add(6.1, note(91, .5, duty=.25, decay=6), .08)
    for m in range(1, 12): add(8.35 + 2.95 * m / 11.99, noise(.07, 45), .16)
    for tp in TAPS:
        add(16 + tp, note(64, .16, "tri", decay=26, m2=52), .95); add(16 + tp, noise(.03, 120, False), .4)
        add(16 + tp, note(76, .09, "tri", decay=40), .35)
    for k, m in enumerate((79, 84, 91)): add(17.9 + k * .07, note(m, .3, duty=.25, decay=8), .13)
    add(16 + BURST, noise(.5, 9, False), .22); add(16 + BURST, note(48, .45, duty=.5, decay=5, m2=86), .10)
    for k in range(12): add(19.35 + k * .045, note(84 + (k % 4) * 3, .06, duty=.25, decay=25), .05)
    for i in range(30):
        t = 21.35 + i * .12 + 1.3
        if t < 26: add(t, note(88 + (i % 3) * 2, .05, decay=25), .045); add(t + .04, note(95, .09, decay=20), .045)
    add(27.26, note(36, .35, "tri", decay=8, m2=24), .8); add(27.26, noise(.15, 22, False), .22)
    for k, m in enumerate((72, 76, 79, 84)): add(27.26 + k * .05, note(m, .6, duty=.25, decay=4), .09)
    k = 9                                            # soften the square-wave edges
    mixb = np.convolve(mixb, np.hanning(k + 2)[1:-1] / np.hanning(k + 2).sum(), "same")
    fade = np.ones(n); fade[-int(.5 * SR):] = np.linspace(1, 0, int(.5 * SR))
    mixb = np.tanh(mixb * fade * 1.5)
    mixb *= .84 / np.abs(mixb).max()
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((mixb * 32767).astype("<i2").tobytes())


def sheet(times, path, cols=3, w=640):
    h = w * 9 // 16
    rows = math.ceil(len(times) / cols)
    s = Image.new("RGB", (cols * w, rows * h))
    for k, T in enumerate(times):
        s.paste(frame(T).resize((w, h), Image.LANCZOS), (k % cols * w, k // cols * h))
    s.save(path)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "sheet":
        ts = [float(x) for x in sys.argv[3:]] or [0, 2, 3.4, 5, 6.6, 9, 11, 12.6, 15.4, 16.74, 18.3, 19, 20.6, 23, 25.5, 26.6, 27.4, 29]
        sheet(ts, sys.argv[2])
    else:
        wav = HERE / "sound.wav"
        audio(wav)
        p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W*S}x{H*S}",
                              "-r", str(FPS), "-i", "-", "-i", str(wav), "-c:v", "libx264", "-preset", "medium", "-crf", "17",
                              "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-movflags", "+faststart", "-t", "30", str(OUT)],
                             stdin=subprocess.PIPE)
        for k in range(30 * FPS):
            p.stdin.write(frame(k / FPS).tobytes())
        p.stdin.close()
        sys.exit(p.wait())
