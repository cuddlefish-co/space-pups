"""Draws the app icon and the launch picture: a pup with a round, seal-like face, in its helmet.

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

def eye(s):
    """The same sleepy slit as in the game (drawSquint), in the game's own units."""
    c, n = math.cos(-.13 * s), math.sin(-.13 * s)
    at = lambda u, v: (s * 8.4 + u * c - v * n, -.6 + u * n + v * c)
    line = lambda points: "M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in points)
    slit = []
    for i in range(72):
        a = i / 72 * 2 * math.pi
        u = math.cos(a) * 4.3
        slit.append(at(u, math.sin(a) * (1 - (u / 5.4) ** 2) * (.7 if math.sin(a) < 0 else 1.7)))
    return f'''<path d="{line(slit)}Z" fill="#10240f"/><path d="{line([at(-4.5, -1), at(4.5, -1)])}" stroke="#5b9040" stroke-width="1.5"/>
<path d="{line([at(-3.3, 3), at(3.3, 3)])}" stroke="#5b9040" stroke-opacity=".4" stroke-width="1.1"/><circle cx="{s*8.4}" cy="-.3" r=".85" fill="#fff"/>'''

antennae = both(lambda s: f'''
<path d="M{s*7-2.1},-13 Q{s*6.7-1.5},-20 {s*7.6-.8},-26 L{s*7.6+.8},-26 Q{s*6.7+1.5},-20 {s*7+2.1},-13Z" fill="#b2d680"/><circle cx="{s*7.6}" cy="-26.5" r="2.3" fill="#b2d680"/>''')
# Round all over, with no ears
head = '''<ellipse cy="-.5" rx="19.5" ry="18" fill="url(#skin)"/>
<path d="M-19.3,-3 A19.5,18 0 0 1 19.3,-3" stroke="#5b9040" stroke-width="1.2"/>'''
muzzle = both(lambda s: f'<ellipse cx="{s*3.7}" cy="8.6" rx="5.4" ry="4.4" fill="#5b9040" fill-opacity=".2"/>')
nose = '''<path d="M-2,4.4 L2,4.4 L0,6.6Z" fill="#8b8048" stroke="#8b8048" stroke-width=".7"/>
<path d="M-6.4,7.6 C-6.2,11.4 -.6,11.6 0,7.4 C.6,11.6 6.2,11.4 6.4,7.6" stroke="#2f4a24" stroke-width="1.15"/>'''

PUP = f'''<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<circle cx="512" cy="482" r="424" fill="#bfe6ff" fill-opacity=".13"/>
<g transform="translate(512 548) scale(16.2)">{antennae}{head}{muzzle}{both(eye)}{nose}</g>
<circle cx="512" cy="482" r="424" stroke="#e6f6ff" stroke-opacity=".88" stroke-width="32"/>
<path d="M200,360 A334,334 0 0 1 370,180" stroke="#fff" stroke-opacity=".8" stroke-width="42"/>
<rect x="212" y="800" width="600" height="146" rx="64" fill="#7f8bb5"/><rect x="212" y="800" width="600" height="58" rx="29" fill="#d5dcf2"/></g>'''

DEFS = '''<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#120b3f"/><stop offset="1" stop-color="#5a2f9c"/></linearGradient>
<linearGradient id="skin" x2="0" y2="1"><stop stop-color="#cfe69a"/><stop offset=".5" stop-color="#9cc968"/><stop offset="1" stop-color="#78aa50"/></linearGradient></defs>'''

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
