"""Before/after contact sheet: pairs <before>/<area>/<row>-<seat>-<size>-<theme>-en.png with <after>/… side by side.
usage: python3 contact-sheet.py <before-dir> <after-dir> <out-dir>   (needs Pillow: pip3 install --user pillow)"""
import sys, os
from PIL import Image, ImageDraw
before, after, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
ROWS = [('home','P01-OUT'), ('register','P10-OWN'), ('market','P17-SO'), ('market','P17m-OWN'), ('prices','P09l-OUT'),
        ('series','P09-OUT'), ('settings','P20-OWN'), ('settings','S22-OWN'), ('market','S07-BO'), ('register','S25-OWN'),
        ('auth','P03-OUT'), ('desk','P21-DESK'), ('index','P34-IA')]
made = 0
for area, row in ROWS:
    for size in ('1440','390'):
        for theme in ('light','dark'):
            name = f'{row}-{size}-{theme}-en.png'
            b = os.path.join(before, area, name); a = os.path.join(after, area, name)
            if not (os.path.exists(b) and os.path.exists(a)):
                continue
            ib, ia = Image.open(b).convert('RGB'), Image.open(a).convert('RGB')
            h = max(ib.height, ia.height); gap = 40; pad = 60
            sheet = Image.new('RGB', (ib.width + ia.width + gap + 2*pad, h + pad + 40), (255,255,255) if theme=='light' else (20,20,20))
            d = ImageDraw.Draw(sheet); ink = (0,0,0) if theme=='light' else (240,240,240)
            d.text((pad, 16), f'{area} · {row} · {size} · {theme} — BEFORE', fill=ink)
            d.text((pad + ib.width + gap, 16), 'AFTER', fill=ink)
            sheet.paste(ib, (pad, 40)); sheet.paste(ia, (pad + ib.width + gap, 40))
            sheet.save(os.path.join(out, f'{area}-{row}-{size}-{theme}.png')); made += 1
print('sheets', made)
