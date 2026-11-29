"""G2 review sheets: one row per pick, six tiles (idle front, idle back, kick front; each Light then Medium), two picks
per sheet. Usage: python -I g2_sheets.py <g2 capture dir> <picks.json> <out dir> [scale]"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
src, picks, out = Path(sys.argv[1]), json.load(open(sys.argv[2])), Path(sys.argv[3])
S = float(sys.argv[4]) if len(sys.argv) > 4 else 0.55
CROP = (450, 130, 950, 1060)
TW, TH = int((CROP[2] - CROP[0]) * S), int((CROP[3] - CROP[1]) * S)
out.mkdir(parents=True, exist_ok=True)
shots = [("idle", "full"), ("idle", "back"), ("kick", "full")]
for n in range(0, len(picks), 2):
    rows = picks[n:n + 2]
    sheet = Image.new("RGB", (6 * TW, (TH + 18) * len(rows)), "white")
    d = ImageDraw.Draw(sheet)
    for r, p in enumerate(rows):
        y = r * (TH + 18)
        d.text((4, y + 3), f"{p['mesh']}  {p['id']}", fill=(0, 0, 0))
        for i, (pose, cam) in enumerate(shots):
            for j, a in enumerate(("light", "medium")):
                im = Image.open(src / f"{p['mesh']}.{p['id']}.{pose}.{cam}.{a}.png").convert("RGB").crop(CROP)
                x = (2 * i + j) * TW
                sheet.paste(im.resize((TW, TH)), (x, y + 18))
                d.text((x + 4, y + 20), f"{pose} {cam} {a[0].upper()}", fill=(0, 0, 0))
        d.line([(0, y), (sheet.width, y)], fill=(0, 0, 0), width=2)
    for i in (2, 4):
        d.line([(i * TW, 0), (i * TW, sheet.height)], fill=(0, 0, 0), width=2)
    sheet.save(out / f"g2-{n // 2:02d}.png")
print((len(picks) + 1) // 2, "sheets", sheet.size)
