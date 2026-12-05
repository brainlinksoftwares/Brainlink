import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
out, logo_path = sys.argv[1], sys.argv[2]
W, H = 3508, 2480  # A4 landscape @300dpi
BG = (247, 252, 251, 255)
TEAL = (15, 118, 110); AQUA = (14, 116, 144); DEEP = (45, 212, 191); GLOW = (45, 212, 191); SKY = (34, 211, 238)

img = Image.new("RGBA", (W, H), BG)

def glow(cx, cy, r, color, alpha):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (alpha,))
    return layer.filter(ImageFilter.GaussianBlur(r * 0.55))

for g in [glow(250, 150, 1050, GLOW, 60), glow(W - 150, H - 200, 950, SKY, 45), glow(W * 0.55, H + 250, 800, GLOW, 50)]:
    img = Image.alpha_composite(img, g)

# engineering grid, faded toward the bottom
grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(grid)
step = 120
for x in range(0, W, step): gd.line([(x, 0), (x, H)], fill=(15, 118, 110, 14), width=2)
for y in range(0, H, step): gd.line([(0, y), (W, y)], fill=(15, 118, 110, 14), width=2)
mask = Image.new("L", (W, H), 0)
md = ImageDraw.Draw(mask)
md.ellipse([-W * 0.3, -H * 0.9, W * 1.3, H * 0.9], fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(300))
img.paste(Image.alpha_composite(img, grid), (0, 0), mask)

# glass panel
M = 110
panel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
pd = ImageDraw.Draw(panel)
pd.rounded_rectangle([M, M, W - M, H - M], radius=90, fill=(255, 255, 255, 170), outline=(15, 118, 110, 60), width=4)
img = Image.alpha_composite(img, panel)

# glowing teal hairline across the panel top + bottom
def hairline(y, alpha_max):
    hl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    x0, x1 = int(W * 0.15), int(W * 0.85)
    for x in range(x0, x1):
        t = (x - x0) / (x1 - x0)
        a = int(alpha_max * (1 - abs(t - 0.5) * 2) ** 0.8)
        hd.line([(x, y - 2), (x, y + 2)], fill=TEAL + (a,))
    return Image.alpha_composite(hl.filter(ImageFilter.GaussianBlur(6)), hl)
img = Image.alpha_composite(img, hairline(M, 255))

# corner brackets
cd = ImageDraw.Draw(img)
L, inset, w = 170, M + 45, 7
for (x, y, sx, sy) in [(inset, inset, 1, 1), (W - inset, inset, -1, 1), (inset, H - inset, 1, -1), (W - inset, H - inset, -1, -1)]:
    cd.line([(x, y), (x + sx * L, y)], fill=TEAL + (230,), width=w)
    cd.line([(x, y), (x, y + sy * L)], fill=TEAL + (230,), width=w)

# orbit rings behind the recipient name
rings = Image.new("RGBA", (W, H), (0, 0, 0, 0))
rd = ImageDraw.Draw(rings)
cx, cy = W // 2, int(H * 0.47)
rd.ellipse([cx - 900, cy - 900, cx + 900, cy + 900], outline=TEAL + (30,), width=4)
import math
r2 = 650
for k in range(0, 360, 3):
    a0 = math.radians(k); a1 = math.radians(k + 1.4)
    rd.line([(cx + r2 * math.cos(a0), cy + r2 * math.sin(a0)), (cx + r2 * math.cos(a1), cy + r2 * math.sin(a1))], fill=AQUA + (38,), width=3)
img = Image.alpha_composite(img, rings)

# outlined BRAINLINK wordmark along the bottom (as in the site footer)
wm = Image.new("RGBA", (W, H), (0, 0, 0, 0))
wd = ImageDraw.Draw(wm)
font = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 380)
text = "BRAINLINK"
bbox = wd.textbbox((0, 0), text, font=font, stroke_width=3)
tw = bbox[2] - bbox[0]
wd.text(((W - tw) / 2 - bbox[0], H - M - 40 - bbox[3]), text, font=font, fill=(15, 118, 110, 5), stroke_width=3, stroke_fill=TEAL + (30,))
img = Image.alpha_composite(img, wm)

# logo on a light tile with a teal glow, top centre
tile = 250
tx, ty = (W - tile) // 2, 215
g = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ImageDraw.Draw(g).rounded_rectangle([tx - 30, ty - 30, tx + tile + 30, ty + tile + 30], radius=90, fill=GLOW + (110,))
img = Image.alpha_composite(img, g.filter(ImageFilter.GaussianBlur(45)))
d = ImageDraw.Draw(img)
d.rounded_rectangle([tx, ty, tx + tile, ty + tile], radius=70, fill=(255, 255, 255, 255), outline=GLOW + (255,), width=5)
logo = Image.open(logo_path).convert("RGBA")
bb = logo.getbbox(); logo = logo.crop(bb) if bb else logo
s = int(tile * 0.7)
logo.thumbnail((s, s), Image.LANCZOS)
img.alpha_composite(logo, (tx + (tile - logo.width) // 2, ty + (tile - logo.height) // 2))

img.convert("RGB").save(out, "PNG", optimize=True)
print("ok", img.size)
