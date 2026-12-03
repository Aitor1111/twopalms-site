#!/usr/bin/env python3
"""Build the web assets for /creative/ from the twopalms portfolio.

Usage: python3 tools/build-creative-assets.py "<path to twopalms Portfolio 2026-12>" "<path to the-creative-stack/brands>"

Writes into creative/assets/:
  work/s-NN.webp    statics, 640w (4:5)
  work/v-NN.webp    video posters, 480w (9:16)
  video/*.mp4       lightbox videos (540x960, H.264, faststart) + loops/*.mp4 (GIF loops, 360w, no audio)
  img/mosaic-*.webp pricing mosaics: one tile = one ad (Launch 112, Grow 224, Scale 336)
  img/wall.webp     1,000-tile wall for the volume section
  logos/*.png|svg   client logos, PNGs whitened for the black band
Re-run it whenever the portfolio changes. Needs Pillow and ffmpeg.
"""
import glob, os, random, re, shutil, subprocess, sys, unicodedata
from PIL import Image, ImageDraw

PORT, BRANDS = sys.argv[1], sys.argv[2]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "creative", "assets")
OUT = {k: os.path.join(ROOT, k) for k in ("work", "video", "img", "logos")}
for d in list(OUT.values()) + [os.path.join(OUT["video"], "loops")]:
    os.makedirs(d, exist_ok=True)

def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def ff(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)

# ---- statics + posters ------------------------------------------------------
statics = sorted(glob.glob(os.path.join(PORT, "01 Statics", "*.png")))
videos = sorted(glob.glob(os.path.join(PORT, "04 Vídeos Animación", "*.mp4"))) + \
         sorted(glob.glob(os.path.join(PORT, "03 Vídeos UGC", "*.mp4")))
gifs = sorted(glob.glob(os.path.join(PORT, "02 GIFs", "*.mp4")))

st_out, v_out = [], []
for p in statics:
    name = slug(os.path.splitext(os.path.basename(p))[0])
    dst = os.path.join(OUT["work"], f"s-{name}.webp")
    im = Image.open(p).convert("RGB"); im.thumbnail((640, 10000), Image.LANCZOS)
    im.save(dst, "WEBP", quality=80, method=6); st_out.append(dst)

for p in videos + gifs:
    name = slug(os.path.splitext(os.path.basename(p))[0])
    jpg = os.path.join(OUT["work"], f"v-{name}.jpg")
    try:
        ff("-ss", "2.5", "-i", p, "-frames:v", "1", "-vf", "scale=480:-2", "-q:v", "3", jpg)
    except subprocess.CalledProcessError:
        print("skip (unreadable):", p); continue
    dst = jpg[:-4] + ".webp"
    Image.open(jpg).convert("RGB").save(dst, "WEBP", quality=78, method=6); os.remove(jpg)
    v_out.append(dst)

# ---- lightbox videos + GIF loops -------------------------------------------
LIGHTBOX = ["Anora - Laboratorio", "Daily Bio Labs - Perfume Rant", "GlowDrop - Golden Hour Live",
            "Histrips Onyx - Caveman", "Histrips Onyx - Mom Texted", "ZZEN - Adictos al Café",
            "Daily Bio Labs - That Girl", "Histrips Sleep Gummies - Ingredient Crew"]
for p in videos:
    base = os.path.splitext(os.path.basename(p))[0]
    if base not in LIGHTBOX: continue
    dst = os.path.join(OUT["video"], slug(base) + ".mp4")
    if os.path.exists(dst): continue
    ff("-i", p, "-vf", "scale=540:-2", "-c:v", "libx264", "-preset", "slow", "-crf", "30",
       "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", dst)
for p in gifs:
    dst = os.path.join(OUT["video"], "loops", slug(os.path.splitext(os.path.basename(p))[0]) + ".mp4")
    if os.path.exists(dst): continue
    ff("-i", p, "-vf", "scale=360:-2", "-c:v", "libx264", "-preset", "slow", "-crf", "30", "-an",
       "-movflags", "+faststart", dst)

# ---- mosaics: one tile = one ad ----------------------------------------------
SC, COLS, GAP, BAND = 3, 30, 2, 8
cache = {}
def tile(path, w, h, r):
    k = (path, w, h)
    if k not in cache:
        im = Image.open(path).convert("RGB"); iw, ih = im.size; t = w / h
        if iw / ih > t: nw = int(ih * t); im = im.crop(((iw - nw) // 2, 0, (iw - nw) // 2 + nw, ih))
        else: nh = int(iw / t); im = im.crop((0, (ih - nh) // 2, iw, (ih - nh) // 2 + nh))
        im = im.resize((w, h), Image.LANCZOS)
        m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), radius=r, fill=255)
        o = Image.new("RGBA", (w, h)); o.paste(im, (0, 0), m); cache[k] = o
    return cache[k]

def band(n, srcs, tw, th, rnd):
    rows = (n + COLS - 1) // COLS
    b = Image.new("RGBA", ((COLS * tw + (COLS - 1) * GAP) * SC, (rows * th + (rows - 1) * GAP) * SC))
    for i in range(n):
        r, c = divmod(i, COLS)
        b.alpha_composite(tile(rnd.choice(srcs), tw * SC, th * SC, 2 * SC), (c * (tw + GAP) * SC, r * (th + GAP) * SC))
    return b

for name, v, s, g in [("launch", 36, 64, 12), ("grow", 72, 128, 24), ("scale", 108, 192, 36)]:
    rnd = random.Random(name)
    bands = [band(v, v_out, 9, 16, rnd), band(s, st_out, 9, 11, rnd), band(g, v_out, 9, 9, rnd)]
    W = max(x.width for x in bands); H = sum(x.height for x in bands) + BAND * SC * 2
    out = Image.new("RGBA", (W, H)); y = 0
    for x in bands: out.alpha_composite(x, (0, y)); y += x.height + BAND * SC
    out.save(os.path.join(OUT["img"], f"mosaic-{name}.webp"), "WEBP", quality=82, method=6)
    print("mosaic", name, "css", W // SC, "x", H // SC)

# wall: 40 x 25 = 1,000 tiles (4:5), 2x density
rnd = random.Random("wall"); tw, th, gap, s2 = 26, 32, 4, 2
wall = Image.new("RGBA", ((40 * tw + 39 * gap) * s2, (25 * th + 24 * gap) * s2))
pool = st_out + v_out
for i in range(1000):
    r, c = divmod(i, 40)
    wall.alpha_composite(tile(rnd.choice(pool), tw * s2, th * s2, 4 * s2), (c * (tw + gap) * s2, r * (th + gap) * s2))
wall.save(os.path.join(OUT["img"], "wall.webp"), "WEBP", quality=62, method=6)
print("wall css", wall.width // s2, "x", wall.height // s2)

# ---- logos -------------------------------------------------------------------
LOGOS = {
    "histrips": "histrips/intelligence/logos/logo-histrips.svg",
    "zzen": "zzen-labs/intelligence/logos/logo.svg",
    "anora": "anora/intelligence/logos/logo-anora-white.svg",
    "monk": "monk/intelligence/logos/logo-white.png",
    "dailybiolabs": "dailybiolabs/intelligence/logos/logo.png",
    "edel": "edel/intelligence/logos/logo.svg",
    "emery": "emery-optics/intelligence/logos/logo-white.png",
    "capychews": "capychews/intelligence/logos/logo.svg",
}
for k, rel in LOGOS.items():
    src = os.path.join(BRANDS, rel)
    if src.endswith(".svg"):
        shutil.copy(src, os.path.join(OUT["logos"], k + ".svg")); continue
    im = Image.open(src).convert("RGBA")
    a = im.getchannel("A")
    if a.getextrema() == (255, 255):  # no transparency: derive alpha from darkness
        a = Image.eval(im.convert("L"), lambda v: 255 - v)
    white = Image.new("RGBA", im.size, (255, 255, 255, 0)); white.putalpha(a)
    bbox = white.getbbox(); white = white.crop(bbox) if bbox else white
    white.thumbnail((600, 160), Image.LANCZOS)
    white.save(os.path.join(OUT["logos"], k + ".png"), optimize=True)
# GlowDrop has no usable wordmark file (only a 128px icon): the page renders it as text.
print("done")
