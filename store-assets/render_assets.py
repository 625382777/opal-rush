# Renders Google Play store assets with local headless Microsoft Edge + Pillow.
import os
import subprocess
import tempfile
import time
from PIL import Image

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
ROOT = r"C:\Users\MI\.gemini\antigravity\scratch\opal-rush"
SRC = os.path.join(ROOT, "store-assets", "src")
OUT = os.path.join(ROOT, "store-assets", "play-store")
RAW = os.path.join(ROOT, "store-assets", "raw")
os.makedirs(OUT, exist_ok=True)
os.makedirs(RAW, exist_ok=True)
PROFILE = tempfile.mkdtemp(prefix="opal_edge_")


def to_url(path):
    return "file:///" + path.replace("\\", "/")


def shoot(url, out_png, w, h, scale=1, transparent=False, budget=2500):
    args = [
        EDGE,
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--no-first-run",
        "--mute-audio",
        f"--user-data-dir={PROFILE}",
        f"--window-size={w},{h}",
        f"--force-device-scale-factor={scale}",
        f"--virtual-time-budget={budget}",
        f"--screenshot={out_png}",
    ]
    if transparent:
        args.append("--default-background-color=00000000")
    args.append(url)
    subprocess.run(args, timeout=90, capture_output=True)
    for _ in range(30):
        if os.path.exists(out_png):
            break
        time.sleep(0.2)
    if not os.path.exists(out_png):
        raise RuntimeError(f"Edge failed to render {url}")
    print("rendered", os.path.basename(out_png), Image.open(out_png).size)


# 1) Icons
icon_full = os.path.join(RAW, "icon_full_1024.png")
icon_fg = os.path.join(RAW, "icon_fg_1024.png")
shoot(to_url(os.path.join(SRC, "icon-full.svg")), icon_full, 1024, 1024)
shoot(to_url(os.path.join(SRC, "icon-foreground.svg")), icon_fg, 1024, 1024, transparent=True)

full = Image.open(icon_full).convert("RGBA").crop((0, 0, 1024, 1024))
fg = Image.open(icon_fg).convert("RGBA").crop((0, 0, 1024, 1024))
full.resize((512, 512), Image.LANCZOS).convert("RGB").save(os.path.join(OUT, "icon-512.png"))

# Android launcher icons
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")
legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
fgsize = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}

def rounded(img, size, radius_ratio):
    im = img.resize((size, size), Image.LANCZOS)
    mask = Image.new("L", (size * 4, size * 4), 0)
    from PIL import ImageDraw
    d = ImageDraw.Draw(mask)
    if radius_ratio >= 0.5:
        d.ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=int(size * 4 * radius_ratio), fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out

for dens, px in legacy.items():
    d = os.path.join(RES, f"mipmap-{dens}")
    os.makedirs(d, exist_ok=True)
    rounded(full, px, 0.18).save(os.path.join(d, "ic_launcher.png"))
    rounded(full, px, 0.5).save(os.path.join(d, "ic_launcher_round.png"))
    fg.resize((fgsize[dens], fgsize[dens]), Image.LANCZOS).save(os.path.join(d, "ic_launcher_foreground.png"))

# Splash screens (replace Capacitor default logo)
for folder in os.listdir(RES):
    if folder.startswith("drawable"):
        sp = os.path.join(RES, folder, "splash.png")
        if os.path.exists(sp):
            w, h = Image.open(sp).size
            canvas = Image.new("RGB", (w, h), (11, 14, 23))
            logo_size = int(min(w, h) * 0.42)
            logo = fg.resize((logo_size, logo_size), Image.LANCZOS)
            canvas.paste(logo, ((w - logo_size) // 2, (h - logo_size) // 2), logo)
            canvas.save(sp)

# 2) Feature graphic 1024x500
fg_png = os.path.join(RAW, "feature_raw.png")
shoot(to_url(os.path.join(SRC, "feature-graphic.html")), fg_png, 1280, 720)
Image.open(fg_png).convert("RGB").crop((0, 0, 1024, 500)).save(os.path.join(OUT, "feature-graphic-1024x500.png"))

# 3) Phone screenshots 1080x1920 from the real game build (dist/)
index = to_url(os.path.join(ROOT, "Play_Opal_Rush.html"))
for i, shot in enumerate(["market", "grind", "saw", "appraised", "museum"], 1):
    raw = os.path.join(RAW, f"shot_{shot}.png")
    shoot(f"{index}?shot={shot}&lang=en", raw, 480, 854, scale=2.25, budget=4000)
    Image.open(raw).convert("RGB").resize((1080, 1920), Image.LANCZOS).save(
        os.path.join(OUT, f"phone-{i}-{shot}.png")
    )

print("ALL STORE ASSETS DONE ->", OUT)
