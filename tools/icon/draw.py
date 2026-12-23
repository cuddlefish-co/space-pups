"""Draws the app icon and the launch picture: a pup with the face of a seal, in its helmet.

Run from the project folder on a Mac: python3 tools/icon/draw.py
"""
import math, os, subprocess, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "../../ios/App/App/Assets.xcassets")

def stars():
    seed, out = 11, ""
    def r():
        nonlocal seed
        seed = seed * 16807 % 2147483647
        return seed / 2147483647
    for _ in range(46):
        out += f'<circle cx="{r()*1024:.0f}" cy="{r()*1024:.0f}" r="{1.5+r()*4:.1f}" fill="#fff" fill-opacity="{.35+r()*.6:.2f}"/>'
    return out

def both(draw):
    return "".join(draw(s) for s in (-1, 1))

# One smooth shape: a high round skull that widens into full cheeks, with no ears.
HEAD = "M0,-190 C96,-190 150,-126 166,-44 C178,14 222,48 222,112 C222,186 128,226 0,226 C-128,226 -222,186 -222,112 C-222,48 -178,14 -166,-44 C-150,-126 -96,-190 0,-190Z"

antennae = both(lambda s: f'''
<path d="M{s*66},-160 Q{s*70},-224 {s*92},-262" stroke="#a9d077" stroke-width="22"/><circle cx="{s*94}" cy="-270" r="25" fill="#bfe08c"/><circle cx="{s*94-7}" cy="-278" r="7" fill="#fff" fill-opacity=".55"/>''')
eyes = both(lambda s: f'''
<ellipse cx="{s*98}" cy="-2" rx="50" ry="53" fill="#5b9040" fill-opacity=".35"/>
<circle cx="{s*98}" cy="0" r="45" fill="#0d1a10"/><path d="M{s*98-30},20 A36,36 0 0 0 {s*98+30},20" stroke="#4c7a52" stroke-width="7" stroke-opacity=".8"/>
<circle cx="{s*98-13}" cy="-17" r="14" fill="#fff"/><circle cx="{s*98+15}" cy="13" r="6" fill="#fff" fill-opacity=".75"/>
<ellipse cx="{s*62}" cy="-82" rx="17" ry="9" fill="#5b9040" fill-opacity=".55" transform="rotate({s*-14} {s*62} -82)"/>''')
muzzle = both(lambda s: f'<ellipse cx="{s*50}" cy="112" rx="66" ry="54" fill="url(#pad)"/>') + both(lambda s: "".join(
    f'<circle cx="{s*x}" cy="{y}" r="5" fill="#4d7a37"/>' for x, y in ((56, 96), (82, 106), (62, 122), (88, 132))))
whiskers = both(lambda s: "".join(
    f'<path d="M{s*x0},{y0} Q{s*(x0+70)},{y0+b} {s*x1},{y1}" stroke="#f3fbe2" stroke-opacity=".9" stroke-width="5"/>'
    for x0, y0, b, x1, y1 in ((90, 100, -14, 236, 82), (94, 116, 2, 244, 124), (90, 132, 16, 230, 166))))
nose = '''<path d="M0,86 C-14,86 -40,72 -40,56 C-40,42 -20,38 0,38 C20,38 40,42 40,56 C40,72 14,86 0,86Z" fill="#26361f"/>
<ellipse cx="-11" cy="49" rx="13" ry="5" fill="#fff" fill-opacity=".4"/>
<path d="M0,86 L0,112 M-46,128 Q-22,146 0,112 Q22,146 46,128" stroke="#2f4a24" stroke-width="8"/>'''

PUP = f'''<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<circle cx="512" cy="482" r="424" fill="#bfe6ff" fill-opacity=".13"/>
<g transform="translate(512 556) scale(1.18)">{antennae}<path d="{HEAD}" fill="url(#skin)"/>
<ellipse cx="-44" cy="-134" rx="54" ry="24" fill="#fff" fill-opacity=".22" transform="rotate(-20 -44 -134)"/>
{eyes}{muzzle}{whiskers}{nose}</g>
<circle cx="512" cy="482" r="424" stroke="#e6f6ff" stroke-opacity=".88" stroke-width="32"/>
<path d="M200,360 A334,334 0 0 1 370,180" stroke="#fff" stroke-opacity=".8" stroke-width="42"/>
<rect x="212" y="800" width="600" height="146" rx="64" fill="#7f8bb5"/><rect x="212" y="800" width="600" height="58" rx="29" fill="#d5dcf2"/></g>'''

DEFS = '''<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#120b3f"/><stop offset="1" stop-color="#5a2f9c"/></linearGradient>
<linearGradient id="skin" x2="0" y2="1"><stop stop-color="#cfe69a"/><stop offset=".5" stop-color="#9cc968"/><stop offset="1" stop-color="#78aa50"/></linearGradient>
<radialGradient id="pad" cy=".35"><stop stop-color="#e2f1bd"/><stop offset="1" stop-color="#bcd98a"/></radialGradient></defs>'''

def page(size, inside):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}">{DEFS}{inside}</svg>\n'

def picture(name, svg, outs):
    path = os.path.join(HERE, name)
    with open(path, "w") as f:
        f.write(svg)
    with tempfile.TemporaryDirectory() as tmp:
        # By way of a JPEG, because the App Store turns away icons that have transparency.
        flat = os.path.join(tmp, "flat.jpg")
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "100", path, "--out", flat], check=True, capture_output=True)
        for out in outs:
            subprocess.run(["sips", "-s", "format", "png", flat, "--out", os.path.join(ASSETS, out)], check=True, capture_output=True)

picture("icon.svg", page(1024, f'<rect width="1024" height="1024" fill="url(#sky)"/>{stars()}{PUP}'), ["AppIcon.appiconset/AppIcon-512@2x.png"])
picture("splash.svg", page(2732, f'<rect width="2732" height="2732" fill="#0a0a2e"/><g transform="translate(1366 1366) scale(.42) translate(-512 -512)">{PUP}</g>'),
        [f"Splash.imageset/splash-2732x2732{n}.png" for n in ("", "-1", "-2")])
