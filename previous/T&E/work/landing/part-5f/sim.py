# Simulates components/ui/pixel-flow-field.tsx's sampler: the lockup drawn into a cols x rows bitmap (fit by
# min(cols/320, rows/49), centred), coverage = luma * alpha, mask = smoothstep((cov - .08) / .78), 7 tiers.
import re, sys, math
from PIL import Image, ImageDraw, ImageChops
SVG = sys.argv[1]
s = open(SVG).read()
paths = re.findall(r' d="([^"]+)"', s)
def subpaths(d):
    toks = re.findall(r'[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?', d)
    out = []; cur = []; x = y = 0; i = 0; cmd = None
    while i < len(toks):
        t = toks[i]
        if re.match(r'[A-Za-z]', t): cmd = t; i += 1
        if cmd == 'Z':
            if cur: out.append(cur); cur = []
            continue
        if cmd == 'M':
            if cur: out.append(cur)
            x, y = float(toks[i]), float(toks[i+1]); i += 2; cur = [(x, y)]; cmd = 'L'
        elif cmd == 'L':
            x, y = float(toks[i]), float(toks[i+1]); i += 2; cur.append((x, y))
        elif cmd == 'H':
            x = float(toks[i]); i += 1; cur.append((x, y))
        elif cmd == 'V':
            y = float(toks[i]); i += 1; cur.append((x, y))
        elif cmd == 'C':
            x1, y1, x2, y2, x3, y3 = map(float, toks[i:i+6]); i += 6
            x0, y0 = x, y
            for k in range(1, 13):
                u = k / 12; v = 1 - u
                cur.append((v**3*x0 + 3*v*v*u*x1 + 3*v*u*u*x2 + u**3*x3, v**3*y0 + 3*v*v*u*y1 + 3*v*u*u*y2 + u**3*y3))
            x, y = x3, y3
    if cur: out.append(cur)
    return out
SS = 16
def raster(cols, rows):
    # the derived file: the header's lockup inside a 40-unit margin each side, 400 x 49 (lib/landing/closing-matrix.ts fitLockup)
    scale = min(cols / 400, rows / 49)
    dw, dh = 400 * scale, 49 * scale
    ox, oy = (cols - dw) / 2 + 40 * scale, (rows - dh) / 2
    W, H = cols * SS, rows * SS
    full = Image.new('L', (W, H), 0)
    for d in paths:
        acc = Image.new('L', (W, H), 0)
        for sp in subpaths(d):
            m = Image.new('L', (W, H), 0)
            ImageDraw.Draw(m).polygon([((ox + px * scale) * SS, (oy + py * scale) * SS) for px, py in sp], fill=255)
            acc = ImageChops.logical_xor(acc.convert('1'), m.convert('1')).convert('L')
        full = ImageChops.lighter(full, acc)
    small = full.resize((cols, rows), Image.BOX)
    return small, scale, oy
def grid(width, height):
    step = min(9, max(4, width / 170))
    cols = math.ceil(width / step - 1e-9); rows = math.ceil(height / step - 1e-9)
    if cols * rows > 14000:
        step *= math.sqrt(cols * rows / 14000); cols = math.ceil(width / step - 1e-9); rows = math.ceil(height / step - 1e-9)
        while cols * rows > 14000:
            step *= 1.01; cols = math.ceil(width / step - 1e-9); rows = math.ceil(height / step - 1e-9)
    return step, cols, rows
width, height = map(float, sys.argv[2:4])
step, cols, rows = grid(width, height)
img, scale, oy = raster(int(cols), int(rows))
px = img.load()
lit = 0
lines = []
r0 = int(oy) - 1; r1 = int(oy + 49 * scale) + 2
for r in range(max(0, r0), min(int(rows), r1)):
    row = ''
    for c in range(int(cols)):
        on = (px[c, r] / 255) * (250 / 255) >= 0.5   # luma of #FAFAFA x alpha, MASK_THRESHOLD 0.5
        lit += on
        row += '#' if on else ' '
    lines.append(row.rstrip())
print(f'{width:.0f}x{height:.1f}: step {step:.3f}px cols {cols} rows {rows} = {cols*rows} cells; fit {scale:.4f} cells/unit; x-height {21.28*scale:.2f} cells; lit {lit}')
print('\n'.join(lines))
