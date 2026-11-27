"""paint.py: turns procedural noise and the sculpt.cpp renders into the site's artwork.

Usage (from the project root; art/render.sh does this for you):
    python3 art/paint.py <renders_dir> art/source/profile.png art/source/pantheon [groups]

<renders_dir> holds head.raw, helmet.raw ... written by sculpt.cpp (see art/README.md).
groups is a comma-separated list of: hero,sunset,labours,about,pantheon,card (default: all).
Everything is written to public/ as WebP (the social card as JPEG). Needs numpy, Pillow and opencv-python.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "art")

SIZES = {  # width, height of each raw render
    "head": (1200, 1500), "helmet": (900, 900), "column": (700, 900), "drum": (600, 520),
    "wreath": (800, 800), "temple": (1200, 620), "ship": (1100, 720), "apples": (1300, 950),
    "hydra": (1000, 1000), "amphora": (800, 1000),
}


def rgb(hex_):
    h = hex_.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


MIDNIGHT, LAPIS, TERRA, GOLD = rgb("112F40"), rgb("315D83"), rgb("B95738"), rgb("D4A653")
IVORY, OBSIDIAN, TYRIAN, TEAL = rgb("F0E4C9"), rgb("1C2025"), rgb("56384F"), rgb("3D8586")
OLIVE, BRONZE, MARBLE, VERMIL = rgb("65734F"), rgb("92653C"), rgb("D8C7A7"), rgb("CC5238")


# ---------------------------------------------------------------- helpers
def noise(w, h, scale_x, scale_y, seed):
    rng = np.random.default_rng(seed)
    gw, gh = max(2, int(w / scale_x) + 3), max(2, int(h / scale_y) + 3)
    g = rng.random((gh, gw)).astype(np.float32)
    big = cv2.resize(g, (int(gw * scale_x), int(gh * scale_y)), interpolation=cv2.INTER_CUBIC)
    return big[:h, :w] if big.shape[0] >= h and big.shape[1] >= w else cv2.resize(big, (w, h))


def fbm(w, h, sx, sy, seed, octaves=5, gain=0.55):
    out, amp, tot = np.zeros((h, w), np.float32), 1.0, 0.0
    for i in range(octaves):
        out += amp * noise(w, h, max(1.5, sx / 2 ** i), max(1.5, sy / 2 ** i), seed + i * 17)
        tot += amp
        amp *= gain
    return out / tot


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ramp(t, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(t, xs, [s[1][c] for s in stops]) for c in range(3)], -1).astype(np.float32)


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def over(base, layer, x=0, y=0, opacity=1.0):
    """Alpha-composite RGBA float layer onto an RGB(A) float canvas at x, y."""
    H, W = base.shape[:2]
    h, w = layer.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x0 >= x1 or y0 >= y1:
        return base
    src = layer[y0 - y:y1 - y, x0 - x:x1 - x]
    a = src[..., 3:4] / 255.0 * opacity
    dst = base[y0:y1, x0:x1]
    if base.shape[2] == 4:
        da = dst[..., 3:4] / 255.0
        oa = a + da * (1 - a)
        dst[..., :3] = (src[..., :3] * a + dst[..., :3] * da * (1 - a)) / np.maximum(oa, 1e-5)
        dst[..., 3:4] = oa * 255
    else:
        dst[..., :3] = src[..., :3] * a + dst[..., :3] * (1 - a)
    return base


def brush(img, seed=3, sizes=(15, 8, 4), strength=0.78, flow_scale=260, jitter=7.0):
    """Stroke-based rendering: dab oriented bristle strokes that follow the forms."""
    rng = np.random.default_rng(seed)
    src = np.clip(img[..., :3], 0, 255).astype(np.float32)
    h, w = src.shape[:2]
    gray = cv2.GaussianBlur(cv2.cvtColor(src.astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32), (0, 0), 4)
    gx, gy = cv2.Sobel(gray, cv2.CV_32F, 1, 0), cv2.Sobel(gray, cv2.CV_32F, 0, 1)
    gx, gy = cv2.GaussianBlur(gx, (0, 0), 9), cv2.GaussianBlur(gy, (0, 0), 9)
    mag = np.sqrt(gx * gx + gy * gy)
    flow = (fbm(w, h, flow_scale, flow_scale, seed + 50, 3) - 0.5) * 3.0
    canvas = src.copy()
    for li, r in enumerate(sizes):
        ref = cv2.GaussianBlur(src, (0, 0), r * 0.28)
        layer = canvas.copy()
        step = max(2, int(r * 0.82))
        ys, xs = np.mgrid[0:h:step, 0:w:step]
        xs = (xs + rng.integers(-step // 2, step // 2 + 1, xs.shape)).clip(0, w - 1).ravel()
        ys = (ys + rng.integers(-step // 2, step // 2 + 1, ys.shape)).clip(0, h - 1).ravel()
        order = rng.permutation(len(xs))
        for i in order:
            x, y = int(xs[i]), int(ys[i])
            ang = np.arctan2(gy[y, x], gx[y, x]) + np.pi / 2 if mag[y, x] > 18 else float(flow[y, x])
            L = r * (1.4 + rng.random() * 1.6)
            dx, dy = np.cos(ang) * L / 2, np.sin(ang) * L / 2
            col = ref[y, x] + rng.normal(0, jitter) + rng.normal(0, jitter * 0.35, 3)
            col = tuple(float(c) for c in np.clip(col, 0, 255))
            bend = (rng.random() - 0.5) * r * 0.8
            pts = np.array([[x - dx, y - dy], [x - dy / L * bend, y + dx / L * bend], [x + dx, y + dy]], np.int32)
            cv2.polylines(layer, [pts], False, col, max(1, int(r * 0.85)), cv2.LINE_AA)
        keep = strength if li == 0 else strength * (0.9 if li == 1 else 0.72)
        canvas = canvas * (1 - keep) + layer * keep
    # weave of the canvas, raised by a side light
    weave = (np.sin(np.arange(w) * 1.9)[None, :] + np.sin(np.arange(h) * 1.9)[:, None]).astype(np.float32)
    grain = fbm(w, h, 3, 3, seed + 99, 2) - 0.5
    relief = cv2.Sobel(cv2.cvtColor(np.clip(canvas, 0, 255).astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32), cv2.CV_32F, 1, 1, ksize=3)
    canvas += (weave * 0.9 + grain * 9 + np.clip(relief, -40, 40) * 0.06)[..., None]
    out = img.copy()
    out[..., :3] = np.clip(canvas, 0, 255)
    return out


def save(img, name, quality=82, width=None):
    path = os.path.join(OUT, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    a = np.clip(img, 0, 255).astype(np.uint8)
    im = Image.fromarray(a, "RGBA" if a.shape[2] == 4 else "RGB")
    if width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=90)
    print(f"{name:28s} {im.width}x{im.height} {os.path.getsize(path) // 1024} KB")


def trim(img, pad=4):
    ys, xs = np.where(img[..., 3] > 6)
    return img[max(0, ys.min() - pad):ys.max() + pad, max(0, xs.min() - pad):xs.max() + pad]


def load_render(folder, name):
    w, h = SIZES[name]
    return np.fromfile(os.path.join(folder, name + ".raw"), np.uint8).reshape(h, w, 4).astype(np.float32)


def varnish(obj, seed=11, strength=0.4):
    """A light painterly pass so 3D renders sit in the same picture as the skies."""
    soft = obj.copy()
    soft[..., :3] = cv2.bilateralFilter(obj[..., :3].astype(np.uint8), 5, 22, 3).astype(np.float32)
    # bleed colour outwards so strokes never drag black into the silhouette
    a = (obj[..., 3] > 0).astype(np.float32)
    blur = cv2.GaussianBlur(soft[..., :3] * a[..., None], (0, 0), 6)
    norm = cv2.GaussianBlur(a, (0, 0), 6)[..., None]
    soft[..., :3] = np.where(a[..., None] > 0, soft[..., :3], blur / np.maximum(norm, 1e-4))
    painted = brush(soft, seed, sizes=(6, 3), strength=strength, jitter=4.0)
    painted[..., 3] = obj[..., 3]
    return painted


def resize(img, w=None, h=None):
    ih, iw = img.shape[:2]
    if w is None:
        w = round(iw * h / ih)
    if h is None:
        h = round(ih * w / iw)
    return cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)


def tint(obj, color, amount):
    out = obj.copy()
    out[..., :3] = obj[..., :3] * (1 - amount) + color * amount
    return out


# ---------------------------------------------------------------- skies, clouds, sea
def cumulus(w, h, banks, seed, lit, shade, rim, sun=(-0.8, -0.35)):
    """Billowing clouds built from overlapping discs, distorted and lit along the sun direction."""
    rng = np.random.default_rng(seed)
    dens = np.zeros((h, w), np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    for (cx, cy, bw, bh, n) in banks:
        for i in range(n):
            u = rng.random() * 2 - 1
            px = cx + u * bw / 2 + rng.normal(0, bw * 0.03)
            dome = (1 - u * u) ** 0.7
            py = cy - rng.random() * bh * dome
            r = bh * (0.14 + 0.30 * rng.random()) * (0.45 + 0.55 * dome)
            x0, x1 = int(max(0, px - r * 1.2)), int(min(w, px + r * 1.2))
            y0, y1 = int(max(0, py - r * 1.2)), int(min(h, py + r * 1.2))
            if x0 >= x1 or y0 >= y1:
                continue
            d = np.sqrt((xx[y0:y1, x0:x1] - px) ** 2 + (yy[y0:y1, x0:x1] - py) ** 2) / r
            blob = smooth(1.06, 0.72, d)
            blob *= smooth(cy + bh * 0.20, cy - bh * 0.06, yy[y0:y1, x0:x1])  # flat bases
            dens[y0:y1, x0:x1] = np.maximum(dens[y0:y1, x0:x1], blob)
    dx = ((fbm(w, h, 120, 100, seed + 1) - 0.5) * 74 + (fbm(w, h, 30, 28, seed + 2) - 0.5) * 22).astype(np.float32)
    dy = ((fbm(w, h, 120, 100, seed + 3) - 0.5) * 60 + (fbm(w, h, 30, 28, seed + 4) - 0.5) * 20).astype(np.float32)
    dens = cv2.remap(dens, xx + dx, yy + dy, cv2.INTER_LINEAR, borderValue=0)
    dens = cv2.GaussianBlur(dens, (0, 0), 2.2)
    # light: how much cloud lies between each point and the sun
    occl = np.zeros_like(dens)
    soft = cv2.GaussianBlur(dens, (0, 0), 7)
    for k in range(1, 15):
        M = np.float32([[1, 0, -sun[0] * k * 9], [0, 1, -sun[1] * k * 9]])
        occl += cv2.warpAffine(soft, M, (w, h)) * (1 - k / 17)
    light = np.exp(-occl * 0.34)
    puff = cv2.GaussianBlur(dens, (0, 0), 16)
    M = np.float32([[1, 0, -sun[0] * 20], [0, 1, -sun[1] * 20]])
    relief = np.clip((puff - cv2.warpAffine(puff, M, (w, h))) * 3.0, -0.5, 0.8)
    t = np.clip(light * 0.9 + relief * 0.55 + (fbm(w, h, 60, 50, seed + 9) - 0.5) * 0.35, 0, 1)
    col = ramp(t, [(0, shade * 0.82), (0.3, shade), (0.62, (shade + lit) / 2 + 8), (0.86, lit), (1.0, rim)])
    alpha = smooth(0.04, 0.62, dens) * (0.9 + 0.1 * fbm(w, h, 90, 60, seed + 12))
    return np.dstack([col, alpha * 255]).astype(np.float32)


def gradient_sky(w, h, stops, sun=None, sun_col=None, sun_r=0, glow=0.0, seed=1):
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None] * np.ones((1, w), np.float32)
    t = np.clip(t + (fbm(w, h, 500, 90, seed) - 0.5) * 0.11, 0, 1)
    img = ramp(t, stops)
    if sun:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        d = np.sqrt((xx - sun[0]) ** 2 + (yy - sun[1]) ** 2)
        img = mix(img, np.broadcast_to(sun_col, img.shape), np.exp(-(d / (sun_r * 7.0)) ** 2) * glow)
        img = mix(img, np.broadcast_to(sun_col + 14, img.shape), np.exp(-(d / (sun_r * 2.2)) ** 2) * glow)
        img = mix(img, np.broadcast_to(rgb("FFF2D2"), img.shape), smooth(sun_r * 1.04, sun_r * 0.94, d))
    return np.clip(img, 0, 255)


def streaks(w, h, y0, y1, color, seed, amount=0.8):
    n = fbm(w, h, 340, 13, seed, 4)
    band = smooth(y0, y0 + (y1 - y0) * 0.4, np.arange(h)) * smooth(y1, y1 - (y1 - y0) * 0.4, np.arange(h))
    a = smooth(0.54, 0.76, n) * band[:, None].astype(np.float32) * amount
    return np.dstack([np.broadcast_to(color, (h, w, 3)), a * 255]).astype(np.float32)


def sea(w, h, near, far, reflect, glint, sun_x, seed=21):
    """Perspective sea: row = distance, wave bands tighten toward the horizon."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    v = (yy + 1) / h  # 0 at horizon
    depth = 1.0 / (v + 0.07)
    wx = (xx - w / 2) * depth * 0.34 + 3000
    wz = depth * 150
    tex = fbm(2048, 2048, 38, 11, seed, 4)
    n1 = cv2.remap(tex, (wx % 2047).astype(np.float32), (wz % 2047).astype(np.float32), cv2.INTER_LINEAR)
    n2 = cv2.remap(tex, ((wx * 2.3 + 500) % 2047).astype(np.float32), ((wz * 2.1 + 900) % 2047).astype(np.float32), cv2.INTER_LINEAR)
    wave = (n1 - 0.5) * 1.5 + (n2 - 0.5) * 0.8
    base = ramp(v, [(0, far), (0.22, far * 0.35 + near * 0.65 + 10), (0.65, near), (1, near * 0.62)])
    crest = smooth(0.06, 0.34, wave)
    img = mix(base, np.broadcast_to(reflect, base.shape), crest * (0.82 - 0.5 * v))
    img = mix(img, np.broadcast_to(near * 0.5, base.shape), smooth(-0.04, -0.34, wave) * 0.65)
    col = np.exp(-((xx - sun_x) / (w * (0.035 + 0.12 * v))) ** 2)
    spark = smooth(0.12, 0.30, wave) * col
    img = mix(img, np.broadcast_to(glint, base.shape), np.clip(spark * 1.25, 0, 1))
    img = mix(img, np.broadcast_to(reflect, base.shape), np.exp(-(yy / (h * 0.025)) ** 2) * 0.8)
    alpha = smooth(0, 3.5, yy + (fbm(w, h, 40, 6, seed + 3) - 0.5) * 3)
    return np.dstack([np.clip(img, 0, 255), alpha * 255]).astype(np.float32)


def island(w, h, peaks, color, haze, seed):
    x = np.arange(w, dtype=np.float32)
    top = np.full(w, h + 10.0, np.float32)
    n = fbm(w, 64, 90, 64, seed, 6, 0.6)[30]
    for cx, half, height in peaks:
        u = (x - cx) / half
        prof = np.clip(1 - np.abs(u) ** 1.5, 0, None)
        ridge = h - prof * height * (0.62 + 0.85 * n)
        top = np.where(prof > 0, np.minimum(top, ridge), top)
    yy = np.arange(h, dtype=np.float32)[:, None]
    a = smooth(-1.2, 1.2, yy - top[None, :])
    t = np.clip((yy - top[None, :]) / 90, 0, 1)
    col = mix(np.broadcast_to(color, (h, w, 3)).astype(np.float32), np.broadcast_to(haze, (h, w, 3)), smooth(h - 40, h, yy * np.ones((1, w))) * 0.75)
    col += ((fbm(w, h, 26, 9, seed + 5) - 0.5) * 38 * (1 - t * 0.4))[..., None]
    return np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.float32)


def foam(w, h, color, seed):
    """Broken water that hides where something meets the sea."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    n = fbm(w, h, 36, 9, seed, 4)
    n2 = fbm(w, h, 11, 5, seed + 4, 3)
    cx = np.abs(xx - w / 2) / (w / 2)
    band = np.exp(-(((yy - h * 0.5) + (fbm(w, h, 140, 40, seed + 7) - 0.5) * h * 0.4) / (h * 0.17)) ** 2)
    a = smooth(0.42, 0.7, n * 0.7 + n2 * 0.55 - 0.1 + band * 0.18) * band * smooth(1.0, 0.55, cx)
    col = mix(np.broadcast_to(color, (h, w, 3)).astype(np.float32), np.broadcast_to(rgb("FFF4DC"), (h, w, 3)), smooth(0.5, 0.75, n2))
    return np.dstack([col, np.clip(a * 1.35, 0, 1) * 255]).astype(np.float32)


# ---------------------------------------------------------------- compositions
def hero(R):
    W, H = 2200, 1240
    sun = (W * 0.17, H * 0.80)
    sky = gradient_sky(W, H, [(0, rgb("0B2233")), (0.22, MIDNIGHT + 6), (0.45, LAPIS), (0.62, rgb("6D7D8E")), (0.74, rgb("C98C6A")), (0.86, rgb("E8AE66")), (1.0, rgb("F3C77A"))],
                       sun=sun, sun_col=rgb("FFD58A"), sun_r=46, glow=0.82, seed=4)
    over(sky, streaks(W, H, H * 0.30, H * 0.56, rgb("7F8FA6"), 8, 0.55))
    over(sky, streaks(W, H, H * 0.52, H * 0.80, rgb("E79770"), 9, 0.7))
    over(sky, streaks(W, H, H * 0.64, H * 0.92, rgb("F7CF8E"), 10, 0.7))
    rng = np.random.default_rng(5)
    for _ in range(190):
        x, y = int(rng.random() * W), int(rng.random() ** 1.7 * H * 0.34)
        cv2.circle(sky, (x, y), 1 if rng.random() < 0.9 else 2, tuple(float(c) for c in IVORY * (0.55 + 0.45 * rng.random())), -1, cv2.LINE_AA)
    save(brush(sky, 3, sizes=(17, 9, 5), strength=0.72), "hero/sky.webp", 80, width=2000)

    far = cumulus(2200, 700, [(260, 640, 640, 220, 90), (900, 668, 520, 130, 55), (1640, 640, 900, 420, 190), (2120, 650, 420, 240, 60)],
                  31, rgb("F4C49A"), rgb("77647C"), rgb("FFE9BE"), sun=(-0.9, 0.15))
    far = brush(far, 5, sizes=(9, 5), strength=0.6, jitter=4)
    save(far, "hero/clouds-far.webp", 78, width=1800)
    near = cumulus(1500, 720, [(560, 560, 1000, 430, 210), (1130, 600, 520, 190, 60)], 77, rgb("EBC3A6"), rgb("4F566F"), rgb("FFEBC4"), sun=(-0.85, -0.2))
    save(brush(near, 6, sizes=(9, 5), strength=0.6, jitter=4), "hero/clouds-near.webp", 78, width=1200)

    isl = island(2200, 150, [(210, 330, 96), (470, 200, 56), (1180, 260, 40), (1760, 420, 66), (2080, 260, 104)], rgb("5B5470"), rgb("D99A74"), 13)
    save(brush(isl, 7, sizes=(5, 3), strength=0.5, jitter=4), "hero/islands.webp", 80, width=1800)

    water = sea(2200, 640, rgb("0C2C3B"), rgb("8E7E7C"), rgb("D99C6E"), rgb("FFE3A0"), sun[0])
    save(brush(water, 8, sizes=(8, 4), strength=0.55, flow_scale=900, jitter=4), "hero/sea.webp", 76, width=1600)

    temple = varnish(load_render(R, "temple"), 12, 0.45)
    temple = tint(temple, rgb("B98A86"), 0.16)
    save(trim(temple), "hero/temple.webp", 80, width=860)
    save(trim(varnish(load_render(R, "ship"), 13, 0.4)), "hero/ship.webp", 82, width=640)

    head = varnish(load_render(R, "head"), 14, 0.34)
    h = head.shape[0]
    fade = smooth(h * 0.99, h * 0.93, np.arange(h))[:, None]
    head[..., 3] *= fade.astype(np.float32)
    shadow = smooth(h * 0.74, h * 0.97, np.arange(h))[:, None] * np.ones((1, head.shape[1]))
    head[..., :3] = mix(head[..., :3], np.broadcast_to(rgb("1B4553"), head[..., :3].shape), (shadow * 0.55).astype(np.float32))
    save(head, "hero/colossus.webp", 86, width=960)

    save(brush(foam(1400, 230, rgb("B8C7BE"), 19), 9, sizes=(5, 3), strength=0.5, jitter=3), "hero/foam.webp", 80, width=1100)
    save(trim(varnish(load_render(R, "drum"), 15)), "obj/drum.webp", 84, width=420)
    save(trim(varnish(load_render(R, "column"), 16)), "obj/column.webp", 84, width=520)
    save(trim(varnish(load_render(R, "wreath"), 17, 0.25)), "obj/wreath.webp", 86, width=520)
    save(trim(varnish(load_render(R, "helmet"), 18, 0.3)), "obj/helmet.webp", 86, width=720)


def sunset(R):
    W, H = 2200, 1400
    hz = int(H * 0.66)
    sun = (W * 0.50, hz - 66)
    sky = gradient_sky(W, H, [(0, rgb("1B2038")), (0.2, TYRIAN - 8), (0.38, rgb("8B4A5C")), (0.52, VERMIL), (0.62, rgb("E88A4E")), (0.67, rgb("F6C166")), (1, rgb("F6C166"))],
                       sun=sun, sun_col=rgb("FFC46A"), sun_r=84, glow=0.75, seed=40)
    over(sky, streaks(W, H, H * 0.12, H * 0.44, rgb("2E2946"), 41, 0.75))
    over(sky, streaks(W, H, H * 0.34, H * 0.62, rgb("F29A66"), 42, 0.7))
    bank = cumulus(2200, 760, [(200, 712, 640, 230, 90), (2050, 712, 620, 260, 100)], 43,
                   rgb("F59A6A"), rgb("4D3558"), rgb("FFD08A"), sun=(0.0, 0.9))
    over(sky, bank, 0, hz - 720)
    isl = island(2200, 130, [(540, 300, 60), (850, 170, 34), (1500, 330, 52)], rgb("4B2D4A"), rgb("E5865A"), 44)
    over(sky, isl, 0, hz - 129)
    water = sea(W, H - hz, rgb("161F33"), rgb("9C5258"), rgb("E9814F"), rgb("FFD88A"), sun[0], seed=45)
    over(sky, water, 0, hz)
    sky = brush(sky, 49, sizes=(16, 9, 5), strength=0.7)
    temple = tint(varnish(load_render(R, "temple"), 46, 0.4), rgb("251530"), 0.6)
    temple = resize(temple, w=880)
    over(sky, temple, W - 840, hz - 300)
    rocks = island(900, 300, [(640, 520, 215), (880, 300, 250)], rgb("22172A"), rgb("33223A"), 47)
    over(sky, rocks, W - 900, H - 290)
    rocks2 = island(760, 220, [(40, 460, 180), (330, 270, 70)], rgb("1A1423"), rgb("2B1E33"), 48)
    over(sky, rocks2, 0, H - 214)
    save(brush(sky, 50, sizes=(5, 3), strength=0.35), "contact/sunset.webp", 80, width=1900)


def sprig(canvas, x, y, ang, length, color, seed):
    rng = np.random.default_rng(seed)
    pts = []
    for i in range(22):
        t = i / 21
        a = ang + np.sin(t * 3) * 0.35
        x += np.cos(a) * length / 22
        y += np.sin(a) * length / 22
        pts.append((x, y, a))
    cv2.polylines(canvas, [np.array([(p[0], p[1]) for p in pts], np.int32)], False, color, 4, cv2.LINE_AA)
    for i, (px, py, a) in enumerate(pts[2::2]):
        for s in (-1, 1):
            la = a + s * (0.7 + rng.random() * 0.3)
            L = length * 0.085 * (1 - i / 16)
            c = (int(px + np.cos(la) * L), int(py + np.sin(la) * L))
            cv2.ellipse(canvas, c, (int(L), int(L * 0.27) + 1), np.degrees(la), 0, 360, color, -1, cv2.LINE_AA)


def shadow_of(obj, blur, alpha):
    s = np.zeros_like(obj)
    s[..., :3] = OBSIDIAN * 0.4
    s[..., 3] = cv2.GaussianBlur(obj[..., 3], (0, 0), blur) * alpha
    return s


def labours(R):
    W, H = 1200, 1380
    # I. golden apples against a terracotta dusk with an olive-dark horizon
    bg = gradient_sky(W, H, [(0, rgb("5E2E2E")), (0.35, TERRA), (0.66, rgb("E39A5C")), (0.8, rgb("F2C777")), (1, rgb("F2C777"))], sun=(W * 0.87, H * 0.71), sun_col=rgb("FFDD95"), sun_r=112, glow=0.7, seed=60)
    over(bg, streaks(W, H, H * 0.1, H * 0.6, rgb("7C3A38"), 61, 0.6))
    over(bg, cumulus(W, 520, [(240, 470, 560, 270, 90), (1060, 480, 420, 200, 60)], 62, rgb("F3B57C"), rgb("8C4646"), rgb("FFE0A8"), sun=(0.4, 0.8)), 0, int(H * 0.42))
    over(bg, island(W, 240, [(140, 520, 150), (760, 380, 80), (1180, 360, 170)], rgb("3F4A36"), rgb("7A5A40"), 63), 0, int(H * 0.8) - 238)
    over(bg, sea(W, H - int(H * 0.8), rgb("2C2A33"), rgb("A8654E"), rgb("EE9C60"), rgb("FFE1A0"), W * 0.87, seed=64), 0, int(H * 0.8))
    bg = brush(bg, 65, sizes=(15, 8, 4), strength=0.75)
    ap = resize(varnish(load_render(R, "apples"), 66, 0.35), w=1450)
    over(bg, shadow_of(ap, 22, 0.35), -90, 190)
    over(bg, ap, -120, 120)
    save(bg, "labours/apples.webp", 80, width=960)

    # II. the bronze hydra rising from a teal sea
    bg = gradient_sky(W, H, [(0, rgb("0D2531")), (0.35, rgb("1F4F57")), (0.62, TEAL), (0.74, rgb("9DBFA9")), (1, rgb("9DBFA9"))], sun=(W * 0.22, H * 0.55), sun_col=rgb("F4E3B0"), sun_r=70, glow=0.55, seed=70)
    over(bg, cumulus(W, 640, [(920, 600, 780, 440, 150), (180, 610, 420, 160, 50)], 71, rgb("CDD8BF"), rgb("2A5964"), rgb("F6EBC2"), sun=(-0.8, 0.0)), 0, int(H * 0.72) - 630)
    hz = int(H * 0.72)
    over(bg, island(W, 160, [(1080, 360, 110), (60, 300, 70)], rgb("1E454E"), rgb("6C9A92"), 72), 0, hz - 158)
    over(bg, sea(W, H - hz, rgb("0A2630"), rgb("4F8C87"), rgb("9AC6AE"), rgb("F7E7AE"), W * 0.22, seed=73), 0, hz)
    bg = brush(bg, 74, sizes=(15, 8, 4), strength=0.75)
    hy = resize(varnish(load_render(R, "hydra"), 75, 0.3), w=1180)
    over(bg, shadow_of(hy, 26, 0.4), 40, 240)
    over(bg, hy, 10, 190)
    over(bg, brush(foam(1300, 210, rgb("5E9C96"), 76), 77, sizes=(5, 3), strength=0.5), -50, 1140, 0.85)
    over(bg, foam(900, 150, rgb("86B9AE"), 78), 170, 1225, 0.6)
    save(bg, "labours/hydra.webp", 80, width=960)

    # III. a painted amphora on a plinth before a lapis night
    bg = gradient_sky(W, H, [(0, rgb("0B1B2D")), (0.45, rgb("1E3F63")), (0.72, LAPIS), (0.82, rgb("B9906F")), (1, rgb("B9906F"))], sun=(W * 0.78, H * 0.19), sun_col=rgb("E9DDB8"), sun_r=62, glow=0.42, seed=80)
    rng = np.random.default_rng(81)
    for _ in range(160):
        cv2.circle(bg, (int(rng.random() * W), int(rng.random() * H * 0.55)), 1 if rng.random() < 0.85 else 2, tuple(float(c) for c in IVORY * (0.5 + 0.5 * rng.random())), -1, cv2.LINE_AA)
    over(bg, cumulus(W, 560, [(150, 520, 520, 300, 100), (1050, 540, 560, 220, 80)], 82, rgb("55719A"), rgb("1A304F"), rgb("8E9DB4"), sun=(0.7, -0.5)), 0, int(H * 0.8) - 540)
    over(bg, island(W, 190, [(260, 420, 90), (900, 460, 130)], rgb("15263A"), rgb("5A5568"), 83), 0, int(H * 0.8) - 188)
    over(bg, sea(W, H - int(H * 0.8), rgb("0B1D30"), rgb("5F6377"), rgb("93867F"), rgb("E9DDB8"), W * 0.78, seed=91), 0, int(H * 0.8))
    bg = brush(bg, 84, sizes=(15, 8, 4), strength=0.75)
    plinth = np.zeros((H, W, 4), np.float32)
    grain = fbm(W, H, 80, 60, 85)
    stone = ramp(grain, [(0, rgb("8F7F72")), (0.5, MARBLE), (1, IVORY)])
    for (x0, y0, x1, y1, shade) in [(285, 1112, 915, 1160, 1.02), (320, 1160, 880, 1380, 0.8), (250, 1330, 950, 1380, 0.95)]:
        side = smooth(x0, x1, np.arange(W, dtype=np.float32))[None, :]
        plinth[y0:y1, x0:x1, :3] = (stone * (shade * (1.12 - 0.5 * side))[..., None])[y0:y1, x0:x1]
        plinth[y0:y1, x0:x1, 3] = 255
        plinth[y0:y0 + 4, x0:x1, :3] = IVORY
    over(bg, brush(plinth, 86, sizes=(6, 3), strength=0.5) * 1.0)
    leaves = np.zeros((H, W, 3), np.float32)
    sprig(leaves, 40, 1330, -1.25, 620, (255.0, 0.0, 0.0), 87)
    sprig(leaves, 110, 1400, -0.85, 430, (170.0, 0.0, 0.0), 88)
    sprig(leaves, 1170, 1350, -1.95, 560, (215.0, 0.0, 0.0), 89)
    shade_ = leaves[..., 0] / 255
    foliage = ramp(fbm(W, H, 24, 24, 92), [(0.25, OLIVE * 0.45), (0.55, OLIVE), (0.8, rgb("A9AE72"))])
    olive = np.dstack([foliage * (0.55 + 0.45 * shade_[..., None]), (shade_ > 0.05) * 255.0]).astype(np.float32)
    over(bg, brush(olive, 93, sizes=(5, 3), strength=0.45) * 1.0)
    am = resize(varnish(load_render(R, "amphora"), 90, 0.25), h=1120)
    over(bg, shadow_of(am, 20, 0.5), 190, 70)
    over(bg, am, 152, 60)
    save(bg, "labours/amphora.webp", 80, width=960)


# Share of the photo's height trimmed from the top (empty ceiling). Sides and bottom are never cropped.
# Set to 0 to keep every pixel.
PHOTO_TOP = 0.27


def about(photo):
    """The photograph as it is, plus an engraver's plate of the same frame. Nothing is cut out."""
    im = Image.open(photo).convert("RGB")
    im = im.crop((0, int(im.height * PHOTO_TOP), im.width, im.height))
    w = 960
    h = round(im.height * w / im.width)
    img = np.array(im.resize((w, h), Image.LANCZOS))
    save(img.astype(np.float32), "about/photo.webp", 86)

    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    gray = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
    gray = cv2.bilateralFilter(gray, 7, 40, 5)
    tone = cv2.GaussianBlur(gray, (0, 0), 1.0).astype(np.float32) / 255
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    wob = cv2.GaussianBlur(gray.astype(np.float32), (0, 0), 8) / 255 * 10
    lines = (np.sin((yy + wob * 2.2 + xx * 0.12) * (2 * np.pi / 7.4)) + 1) / 2
    hatch = smooth(-0.16, 0.16, np.clip((tone - 0.06) * 1.12, 0, 1) - lines)
    edges = cv2.GaussianBlur(cv2.Canny(cv2.GaussianBlur(gray, (0, 0), 1.3), 34, 92).astype(np.float32), (0, 0), 0.6) / 255
    ink = np.clip(hatch * 0.85 + edges * 0.85, 0, 1)
    plate = np.broadcast_to(MIDNIGHT * 0.7, (h, w, 3)).astype(np.float32)
    plate = mix(plate, np.broadcast_to(rgb("E8C379"), plate.shape), ink.astype(np.float32))
    save(plate, "about/engraved.webp", 58)


def pantheon(folder):
    """The six supplied vase paintings, re-encoded."""
    for name in ["athena", "zeus", "odysseus", "poseidon", "hermes", "circe"]:
        im = np.array(Image.open(os.path.join(folder, name + ".webp")).convert("RGB")).astype(np.float32)
        save(im, f"pantheon/{name}.webp", 82)


def social_card(R):
    sky = np.array(Image.open(os.path.join(OUT, "hero/sky.webp")).convert("RGB").resize((1200, 677))).astype(np.float32)[40:670]
    water = np.array(Image.open(os.path.join(OUT, "hero/sea.webp")).convert("RGBA").resize((1200, 350))).astype(np.float32)
    head = np.array(Image.open(os.path.join(OUT, "hero/colossus.webp")).convert("RGBA")).astype(np.float32)
    over(sky, water, 0, 430)
    over(sky, resize(head, h=600), 640, 60)
    Image.fromarray(np.clip(sky, 0, 255).astype(np.uint8)).save(os.path.join(ROOT, "public", "social-card.jpg"), quality=84)


if __name__ == "__main__":
    renders, photo, vases = sys.argv[1], sys.argv[2], sys.argv[3]
    only = sys.argv[4].split(",") if len(sys.argv) > 4 else ["hero", "sunset", "labours", "about", "pantheon", "card"]
    if "hero" in only:
        hero(renders)
    if "sunset" in only:
        sunset(renders)
    if "labours" in only:
        labours(renders)
    if "about" in only:
        about(photo)
    if "pantheon" in only:
        pantheon(vases)
    if "card" in only:
        social_card(renders)
