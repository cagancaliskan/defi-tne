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
    scale = min(cols / 320, rows / 49)
    dw, dh = 320 * scale, 49 * scale
    ox, oy = (cols - dw) / 2, (rows - dh) / 2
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
    return small, scale, ox, oy
def mask(cov):
    c = cov * 0.98  # #FAFAFA luma
    t = max(0, min(1, (c - 0.08) / 0.78))
    return t * t * (3 - 2 * t)
def grid(width, height, cell, gap):
    step = max(cell + gap, 3); cols = math.ceil(width / step); rows = math.ceil(height / step)
    leg = max(width / 44, 3)
    if width >= 44 and leg < step:
        step = leg; cols = math.ceil(width / step); rows = math.ceil(height / step)
    if cols * rows > 14000:
        k = math.sqrt(cols * rows / 14000); step *= k; cols = math.ceil(width / step); rows = math.ceil(height / step)
    return step, cols, rows
width, height, cell, gap = map(float, sys.argv[2:6])
step, cols, rows = grid(width, height, cell, gap)
img, scale, ox, oy = raster(int(cols), int(rows))
px = img.load()
print(f'{width:.0f}x{height:.0f} cell {cell:g} gap {gap:g}: step {step:.2f}px cols {cols} rows {rows} cells {cols*rows} fit {scale:.4f} cell/unit; lockup {320*scale:.1f} x {49*scale:.1f} cells = {320*scale*step:.0f} x {49*scale*step:.0f} px; x-height {21.28*scale:.2f} cells; stem {5.7*scale:.2f}; mark {44*scale:.1f} cells wide, bar {9*scale:.2f}, gap {6*scale:.2f}')
r0 = int(oy) - 1; r1 = int(oy + 49 * scale) + 2
ch = ' .:-=+*#'
for r in range(max(0, r0), min(int(rows), r1)):
    print(''.join(ch[min(7, int(mask(px[c, r] / 255) * 7) + (1 if mask(px[c, r]/255) > 0 else 0))] for c in range(int(cols))))
