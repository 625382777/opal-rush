"""Render Apple App Store Connect assets & native iOS Assets.xcassets via headless Edge + Pillow.

All iOS icons and App Store Connect screenshots are strictly 24-bit RGB PNGs (no alpha channel)
to satisfy Apple ITMS-90717 / App Store Connect validation.
"""
import os
import subprocess
import tempfile
import time
from PIL import Image

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
ROOT = r"C:\Users\MI\.gemini\antigravity\scratch\opal-rush"
SRC = os.path.join(ROOT, "store-assets", "src")
OUT = os.path.join(ROOT, "store-assets", "app-store")
RAW = os.path.join(ROOT, "store-assets", "raw")
ASSETS_XCASSETS = os.path.join(ROOT, "ios", "App", "App", "Assets.xcassets")

os.makedirs(OUT, exist_ok=True)
os.makedirs(RAW, exist_ok=True)
PROFILE = tempfile.mkdtemp(prefix="opal_ios_edge_")


def to_url(path: str) -> str:
    return "file:///" + path.replace("\\", "/")


def shoot(url: str, out_png: str, w: int, h: int, scale: float = 1, transparent: bool = False, budget: int = 3000):
    if os.path.exists(out_png):
        os.remove(out_png)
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
    for _ in range(40):
        if os.path.exists(out_png):
            break
        time.sleep(0.2)
    if not os.path.exists(out_png):
        raise RuntimeError(f"Edge failed to render {url}")


# 1) 1024x1024 AppIcon (no alpha!) + 2732x2732 Splash (no alpha!)
icon_full_raw = os.path.join(RAW, "ios_icon_full_1024.png")
icon_fg_raw = os.path.join(RAW, "ios_icon_fg_1024.png")
shoot(to_url(os.path.join(SRC, "icon-full.svg")), icon_full_raw, 1024, 1024, scale=1)
shoot(to_url(os.path.join(SRC, "icon-foreground.svg")), icon_fg_raw, 1024, 1024, scale=1, transparent=True)

icon_rgb = Image.open(icon_full_raw).crop((0, 0, 1024, 1024)).resize((1024, 1024), Image.LANCZOS).convert("RGB")
icon_store_path = os.path.join(OUT, "icon-1024.png")
icon_xcode_path = os.path.join(ASSETS_XCASSETS, "AppIcon.appiconset", "AppIcon-512@2x.png")
icon_rgb.save(icon_store_path, format="PNG")
icon_rgb.save(icon_xcode_path, format="PNG")

fg_rgba = Image.open(icon_fg_raw).crop((0, 0, 1024, 1024)).convert("RGBA")
splash_canvas = Image.new("RGB", (2732, 2732), (11, 14, 23))
logo_sz = 1120
logo_resized = fg_rgba.resize((logo_sz, logo_sz), Image.LANCZOS)
offset = (2732 - logo_sz) // 2
splash_canvas.paste(logo_resized, (offset, offset), logo_resized)
for fname in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
    splash_canvas.save(os.path.join(ASSETS_XCASSETS, "Splash.imageset", fname), format="PNG")

# 2) App Store Connect Phone (6.9": 1320x2868) & iPad (13": 2048x2732) screenshots
app_url = to_url(os.path.join(ROOT, "Play_Opal_Rush.html"))
shots = ["market", "grind", "saw", "appraised", "museum"]

for idx, shot in enumerate(shots, 1):
    # iPhone 6.9" -> 520 x 1130 @ 2.54x (stays above Windows ~500px min window width so nothing clips) -> 1320 x 2868
    raw_phone = os.path.join(RAW, f"ios_iphone_{shot}.png")
    shoot(f"{app_url}?shot={shot}&lang=en", raw_phone, 520, 1130, scale=2.54, budget=4000)
    out_phone = os.path.join(OUT, f"iphone-69-{idx}-{shot}.png")
    Image.open(raw_phone).convert("RGB").resize((1320, 2868), Image.LANCZOS).save(out_phone, format="PNG")

    # iPad 13" -> 520 x 694 @ 4x -> 2048 x 2732
    raw_ipad = os.path.join(RAW, f"ios_ipad_{shot}.png")
    shoot(f"{app_url}?shot={shot}&lang=en", raw_ipad, 520, 694, scale=4, budget=4000)
    out_ipad = os.path.join(OUT, f"ipad-13-{idx}-{shot}.png")
    Image.open(raw_ipad).convert("RGB").resize((2048, 2732), Image.LANCZOS).save(out_ipad, format="PNG")

# 3) Strict verification of every generated iOS asset
expected = {
    icon_store_path: (1024, 1024),
    icon_xcode_path: (1024, 1024),
}
for fname in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
    expected[os.path.join(ASSETS_XCASSETS, "Splash.imageset", fname)] = (2732, 2732)
for idx, shot in enumerate(shots, 1):
    expected[os.path.join(OUT, f"iphone-69-{idx}-{shot}.png")] = (1320, 2868)
    expected[os.path.join(OUT, f"ipad-13-{idx}-{shot}.png")] = (2048, 2732)

for path, dims in expected.items():
    im = Image.open(path)
    assert im.mode == "RGB", f"{path} has mode {im.mode} (expected RGB without alpha)"
    assert im.size == dims, f"{path} has size {im.size} (expected {dims})"
    print(f"OK {os.path.relpath(path, ROOT)} -> {im.size} {im.mode}")
