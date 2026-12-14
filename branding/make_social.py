# Draws the X and Bluesky profile pictures and banners as pixel art.
import random
from PIL import Image, ImageDraw, ImageFont

FONT_DIR = 'fonts'  # Silkscreen-Regular.ttf from Google Fonts (Open Font License)
OUT = '.'  # run from this folder: python3 make_social.py

# Dark theme colors from styles.css
BG = (20, 17, 43)          # --bg (dark)
SURFACE = (30, 26, 61)     # --surface (dark)
BORDER = (58, 52, 112)     # --border (dark)
PRIMARY = (183, 156, 255)  # --primary (dark)
LAVENDER = (47, 39, 102)   # --lavender (dark)
MUTED = (165, 159, 203)    # --text-muted (dark)
R = [(176, 42, 138), (224, 64, 176), (160, 102, 238), (91, 140, 255), (47, 208, 200), (75, 227, 154)]  # --r0..--r5 (dark)
CHECK = (40, 190, 130)     # --r5 (light), the logo's check
CHECK_HI = (120, 232, 178)
OUTLINE = tuple(int(c * 0.25) for c in CHECK)  # color-mix(r5 25%, black)

def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

def gradient(stops, t):
    t = max(0, min(1, t)) * (len(stops) - 1)
    i = min(int(t), len(stops) - 2)
    return lerp(stops[i], stops[i + 1], t - i)

# ---- The pixel checkmark: a 2-pixel-thick stroke, then a 1-pixel dark outline ----
def check_pixels():
    pts = set()
    # short leg going down-right, long leg going up-right
    path = [(0, 4), (1, 5), (2, 6), (3, 7), (4, 6), (5, 5), (6, 4), (7, 3), (8, 2), (9, 1), (10, 0)]
    for x, y in path:
        pts |= {(x, y), (x, y + 1), (x + 1, y + 1)}
    return pts

def draw_check(img, ox, oy, scale=1, fill=CHECK, hi=CHECK_HI, outline=OUTLINE):
    d = ImageDraw.Draw(img)
    body = check_pixels()
    ring = set()
    for x, y in body:
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if (x + dx, y + dy) not in body:
                    ring.add((x + dx, y + dy))
    def px(x, y, c):
        d.rectangle([ox + x * scale, oy + y * scale, ox + (x + 1) * scale - 1, oy + (y + 1) * scale - 1], fill=c)
    for x, y in ring:
        px(x, y, outline)
    for x, y in body:
        # a lighter top edge gives it a little shine
        px(x, y, hi if (x, y - 1) not in body else fill)
    w = 13 * scale
    return w

def sparkle(d, x, y, c, big=False):
    d.point((x, y), fill=c)
    if big:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            d.point((x + dx, y + dy), fill=c)

# ---------------- Profile picture ----------------
def make_pfp(size_px, name):
    N = 24  # pixel grid; the check takes up over half of it
    img = Image.new('RGB', (N, N), BG)
    d = ImageDraw.Draw(img)
    # soft round plate behind the check, in the lavender tone
    d.ellipse([1, 1, N - 2, N - 2], fill=LAVENDER)
    d.ellipse([3, 3, N - 4, N - 4], fill=SURFACE)
    # the check, centered (its box is 13 x 11 including the outline, drawn from -1)
    draw_check(img, (N - 13) // 2 + 1, (N - 11) // 2 + 1, 1)
    # a few twinkles, like the logo's sparkle when it completes
    sparkle(d, 6, 6, PRIMARY, big=True)
    sparkle(d, 18, 18, R[4])
    sparkle(d, 17, 5, R[1])
    img.resize((size_px, size_px), Image.NEAREST).save(f'{OUT}/{name}')

# ---------------- Banner ----------------
def make_banner(scale, name):
    W, H = 300, 100
    img = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(img)
    rnd = random.Random(7)

    # a faint starfield of single pixels
    for _ in range(70):
        x, y = rnd.randrange(W), rnd.randrange(H)
        d.point((x, y), fill=rnd.choice([BORDER, LAVENDER, (70, 62, 130)]))
    for x, y, c in [(40, 18, R[3]), (262, 16, PRIMARY), (250, 82, R[1]), (120, 12, R[4]), (205, 88, R[5])]:
        sparkle(d, x, y, c, big=True)

    # "completionist" in Silkscreen, two screen pixels per font pixel, without smoothing
    font = ImageFont.truetype(f'{FONT_DIR}/Silkscreen-Regular.ttf', 16)
    text = 'completionist'
    mask = Image.new('1', (W, H), 0)
    md = ImageDraw.Draw(mask)
    md.fontmode = '1'
    l, t, r, b = md.textbbox((0, 0), text, font=font)
    tw, th = r - l, b - t
    check_w = 13
    total = tw + 6 + check_w
    tx = (W - total) // 2 + 20  # nudged right, clear of the profile picture's corner
    ty = 34
    md.text((tx - l, ty - t), text, font=font, fill=1)

    # the word fills with the rating colors, like a finished progress bar
    for y in range(H):
        for x in range(W):
            if mask.getpixel((x, y)):
                img.putpixel((x, y), gradient([R[1], R[2], R[3], R[4], R[5]], (x - tx) / tw))
    # a dark drop shadow one pixel down, for a chunky arcade look
    out = img.copy()
    for y in range(H - 1):
        for x in range(W):
            if mask.getpixel((x, y)) and not mask.getpixel((x, y + 1)):
                out.putpixel((x, y + 1), (12, 10, 28))
    img = out
    d = ImageDraw.Draw(img)

    draw_check(img, tx + tw + 6, ty + (th - 11) // 2 - 2, 1)

    # a full progress bar underneath, in rating-color segments
    bx, by, bw, bh = tx, ty + th + 9, tw + 6 + check_w, 5
    d.rectangle([bx - 1, by - 1, bx + bw, by + bh], fill=BORDER)
    d.rectangle([bx, by, bx + bw - 1, by + bh - 1], fill=SURFACE)
    seg = 4
    for i in range(0, bw, seg + 1):
        c = gradient([R[1], R[2], R[3], R[4], R[5]], i / bw)
        d.rectangle([bx + i, by, min(bx + i + seg - 1, bx + bw - 1), by + bh - 1], fill=c)

    # tagline in the small pixel font, muted
    small = ImageFont.truetype(f'{FONT_DIR}/Silkscreen-Regular.ttf', 8)
    sd = ImageDraw.Draw(img)
    sd.fontmode = '1'
    # "track · rate · review", with little colored pixel dots between the words
    words = ['track', 'rate', 'review']
    gap = 9
    widths = []
    for w_ in words:
        l2, t2, r2, b2 = sd.textbbox((0, 0), w_, font=small)
        widths.append((r2 - l2, l2, t2, b2 - t2))
    line = sum(w for w, *_ in widths) + gap * (len(words) - 1)
    x = bx + (bw - line) // 2
    y = by + bh + 7
    for i, (w_, (ww, l2, t2, hh)) in enumerate(zip(words, widths)):
        sd.text((x - l2, y - t2), w_, font=small, fill=MUTED)
        x += ww
        if i < len(words) - 1:
            sd.point((x + gap // 2, y + hh // 2), fill=[R[2], R[4]][i])
            x += gap

    img.resize((W * scale, H * scale), Image.NEAREST).save(f'{OUT}/{name}')

make_pfp(400, 'pfp-x-400.png')
make_pfp(1000, 'pfp-bluesky-1000.png')
make_banner(5, 'banner-x-1500x500.png')
make_banner(10, 'banner-bluesky-3000x1000.png')
print('ok')
