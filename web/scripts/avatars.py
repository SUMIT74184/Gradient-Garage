"""Anime-style tech persona avatars -> <out>/<id>.svg (256x256, made for a circle crop).

Run from web/: python3 scripts/avatars.py public/avatars/tech

Every character is built from the same parts (face, eyes, hair, outfit, accessories), so the set
shares one style. Run: python3 anime.py <out dir>
"""
import os
import random
import sys

OUT = sys.argv[1]

SKIN = {
    "light": ("#fbdcc4", "#eab697"),
    "fair": ("#f3c9a8", "#dba27f"),
    "tan": ("#dfa77c", "#c48760"),
    "brown": ("#b57a55", "#94603f"),
    "deep": ("#8a5a3e", "#6c432c"),
}
LINE = "#1c1424"


def defs(p):
    return f"""<defs>
  <radialGradient id="glow" cx="50%" cy="38%" r="75%">
    <stop offset="0" stop-color="{p['bg']}" stop-opacity="1"/>
    <stop offset="0.55" stop-color="{p['bg2']}" stop-opacity="0.75"/>
    <stop offset="1" stop-color="#07080c"/>
  </radialGradient>
  <linearGradient id="iris" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#140f1c"/>
    <stop offset="0.45" stop-color="{p['eye']}"/>
    <stop offset="1" stop-color="{p['eye2']}"/>
  </linearGradient>
  <linearGradient id="hair" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="{p['hair2']}"/>
    <stop offset="1" stop-color="{p['hair']}"/>
  </linearGradient>
  <linearGradient id="cloth" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="{p['cloth']}"/>
    <stop offset="1" stop-color="{p['cloth2']}"/>
  </linearGradient>
  <filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="tiny" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.6"/></filter>
</defs>"""


# ---------- background motifs (faint, behind the character) ----------

def motif(kind, color):
    r = random.Random(kind)
    o = 'opacity="0.22"'
    if kind == "code":
        rows = ""
        for i, y in enumerate(range(26, 250, 18)):
            x = 14 + (i % 3) * 10
            for _ in range(3):
                w = r.randint(14, 46)
                rows += f'<rect x="{x}" y="{y}" width="{w}" height="6" rx="3"/>'
                x += w + 8
            rows += f'<rect x="{180 + r.randint(0, 30)}" y="{y}" width="{r.randint(16, 40)}" height="6" rx="3"/>'
        return f'<g fill="{color}" {o}>{rows}</g>'
    if kind == "braces":
        return (f'<g fill="none" stroke="{color}" stroke-width="10" stroke-linecap="round" {o}>'
                '<path d="M46 30c-16 0-18 12-18 26v16c0 10-6 16-16 16 10 0 16 6 16 16v16c0 14 2 26 18 26"/>'
                '<path d="M210 30c16 0 18 12 18 26v16c0 10 6 16 16 16-10 0-16 6-16 16v16c0 14-2 26-18 26"/></g>')
    if kind == "git":
        return (f'<g fill="none" stroke="{color}" stroke-width="6" stroke-linecap="round" {o}>'
                '<path d="M30 0v256M30 60c0 30 50 20 50 50s-50 30-50 60"/><path d="M226 0v256M226 40c0 24-40 20-40 46"/>'
                '<circle cx="30" cy="40" r="8" fill="#07080c"/><circle cx="80" cy="110" r="8" fill="#07080c"/><circle cx="186" cy="86" r="8" fill="#07080c"/></g>')
    if kind == "neural":
        pts = [(24, 40), (24, 100), (24, 160), (24, 220), (232, 50), (232, 120), (232, 190), (60, 20), (200, 24)]
        lines = "".join(f'<line x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}"/>' for a in pts[:4] for b in pts[7:]) + \
            "".join(f'<line x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}"/>' for a in pts[4:7] for b in pts[7:])
        dots = "".join(f'<circle cx="{x}" cy="{y}" r="7"/>' for x, y in pts)
        return f'<g {o}><g stroke="{color}" stroke-width="2">{lines}</g><g fill="{color}">{dots}</g></g>'
    if kind == "chip":
        pins = "".join(f'<rect x="{x}" y="10" width="6" height="22" rx="3"/><rect x="{x}" y="224" width="6" height="22" rx="3"/>' for x in range(20, 250, 22))
        pins += "".join(f'<rect x="10" y="{y}" width="22" height="6" rx="3"/><rect x="224" y="{y}" width="22" height="6" rx="3"/>' for y in range(42, 220, 22))
        return f'<g fill="{color}" {o}>{pins}</g>'
    if kind == "circuit":
        d = "M0 60h40l20 20h30M0 200h50l24-24h20M256 70h-36l-20 24h-26M256 180h-44l-18-18h-20M60 0v30l16 16M196 0v24l-14 14"
        return (f'<g fill="none" stroke="{color}" stroke-width="4" stroke-linecap="round" {o}><path d="{d}"/></g>'
                f'<g fill="{color}" {o}><circle cx="90" cy="80" r="5"/><circle cx="94" cy="176" r="5"/><circle cx="174" cy="94" r="5"/><circle cx="174" cy="162" r="5"/></g>')
    if kind == "loop":
        return (f'<path d="M128 40c-18-26-62-34-62 0s44 26 62 0 62-34 62 0-44 26-62 0z" fill="none" stroke="{color}" '
                f'stroke-width="14" stroke-linecap="round" {o} transform="translate(0 -6)"/>')
    if kind == "pipeline":
        g = ""
        for y in (34, 222):
            g += f'<line x1="20" y1="{y}" x2="236" y2="{y}" stroke="{color}" stroke-width="4"/>'
            for x in (36, 100, 164, 228):
                g += f'<circle cx="{x}" cy="{y}" r="9" fill="{color}"/>'
        return f'<g {o}>{g}</g>'
    if kind == "shield":
        return (f'<g fill="none" stroke="{color}" stroke-width="5" {o}>'
                '<path d="M40 24l26 10v20c0 18-11 30-26 36-15-6-26-18-26-36V34z"/>'
                '<path d="M216 150l26 10v20c0 18-11 30-26 36-15-6-26-18-26-36v-20z"/></g>')
    if kind == "matrix":
        g = ""
        for x in range(6, 256, 18):
            y0 = r.randint(-60, 150)
            for k in range(r.randint(4, 9)):
                g += f'<rect x="{x}" y="{y0 + k * 13}" width="7" height="9" rx="1.5" fill="{color}" fill-opacity="{max(0.06, 0.5 - k * 0.06):.2f}"/>'
        return f'<g opacity="0.55">{g}</g>'
    if kind == "bugs":
        g = ""
        for x, y, s in ((36, 40, 1), (220, 60, 0.8), (30, 200, 0.7), (222, 214, 1)):
            g += (f'<g transform="translate({x} {y}) scale({s})"><ellipse rx="9" ry="12"/>'
                  '<circle cy="-14" r="5"/><path d="M-9-4h-8M9-4h8M-9 4h-8M9 4h8" stroke-width="3" stroke="currentColor"/></g>')
        return f'<g fill="{color}" color="{color}" {o}>{g}</g>'
    if kind == "sparkle":
        def star(cx, cy, s):
            k = s * 0.18
            return (f'<path d="M{cx} {cy - s}C{cx + k} {cy - k} {cx + k} {cy - k} {cx + s} {cy}C{cx + k} {cy + k} {cx + k} {cy + k} {cx} {cy + s}'
                    f'C{cx - k} {cy + k} {cx - k} {cy + k} {cx - s} {cy}C{cx - k} {cy - k} {cx - k} {cy - k} {cx} {cy - s}z"/>')
        return f'<g fill="{color}" opacity="0.55">{star(40, 46, 16)}{star(214, 40, 11)}{star(226, 150, 8)}{star(28, 150, 7)}{star(196, 96, 5)}</g>'
    return ""


# ---------- character parts ----------

def back_hair(style):
    if style in ("long", "twin"):
        return '<path d="M76 104C64 150 60 206 70 250H186C196 206 192 150 180 104Z" fill="url(#hair)"/>'
    if style == "bob":
        return '<path d="M74 110C66 150 72 178 86 190H170C184 178 190 150 182 110Z" fill="url(#hair)"/>'
    if style == "ponytail":
        return ('<path d="M168 70C204 60 222 96 212 140C206 166 214 186 226 198C200 196 186 172 186 146C186 120 182 96 168 84Z" fill="url(#hair)"/>'
                '<path d="M78 112C74 140 78 160 86 172H170C178 160 182 140 178 112Z" fill="url(#hair)"/>')
    return '<path d="M78 120C72 146 80 164 90 172H166C176 164 184 146 178 120Z" fill="url(#hair)"/>'


def neck_and_body(p, skin, shade):
    cloth = p["outfit"]
    out = (f'<path d="M114 160h28v40c0 6-28 6-28 0z" fill="{skin}"/>'
           f'<path d="M114 168c8 8 20 8 28 0v12c-8 6-20 6-28 0z" fill="{shade}"/>')
    body = '<path d="M30 256C34 222 66 198 128 196C190 198 222 222 226 256Z" fill="url(#cloth)"/>'
    if cloth == "hoodie":
        out += ('<path d="M74 206C86 186 106 182 128 192C150 182 170 186 182 206C164 222 92 222 74 206Z" fill="' + p["cloth2"] + '"/>')
        out += body
        out += f'<path d="M96 204C108 214 148 214 160 204" fill="none" stroke="{p["cloth2"]}" stroke-width="7" stroke-linecap="round"/>'
        out += '<path d="M116 212v28M140 212v28" stroke="#f8fafc" stroke-opacity="0.85" stroke-width="3" stroke-linecap="round"/>'
        out += '<circle cx="116" cy="242" r="3" fill="#f8fafc"/><circle cx="140" cy="242" r="3" fill="#f8fafc"/>'
    elif cloth == "jacket":
        out += body
        out += f'<path d="M104 198L128 236 152 198 146 196 128 222 110 196Z" fill="{p.get("inner", "#e5e7eb")}"/>'
        out += f'<path d="M100 198L128 256M156 198L128 256" stroke="{p["cloth2"]}" stroke-width="4"/>'
        out += '<path d="M60 230l18-12M196 230l-18-12" stroke="#000" stroke-opacity="0.2" stroke-width="4" stroke-linecap="round"/>'
    elif cloth == "labcoat":
        out += '<path d="M30 256C34 222 66 198 128 196C190 198 222 222 226 256Z" fill="#eef2f7"/>'
        out += f'<path d="M108 198L128 250 148 198Z" fill="{p["cloth"]}"/>'
        out += f'<path d="M124 206h8l3 30-7 10-7-10z" fill="{p.get("tie", "#f97316")}"/>'
        out += '<path d="M104 196L120 236 96 226ZM152 196L136 236 160 226Z" fill="#d6dde7"/>'
        out += '<rect x="166" y="224" width="22" height="5" rx="2.5" fill="#60a5fa"/>'
    elif cloth == "coat":
        out += body
        out += (f'<path d="M94 196C102 176 112 170 118 172L128 200 138 172C144 170 154 176 162 196L140 214 128 206 116 214Z" '
                f'fill="{p["cloth2"]}" stroke="#000" stroke-opacity="0.25" stroke-width="2"/>')
        out += '<path d="M128 206v50" stroke="#000" stroke-opacity="0.3" stroke-width="3"/>'
    elif cloth == "techsuit":
        out += body
        out += f'<path d="M84 210C100 222 156 222 172 210" fill="none" stroke="{p["accent"]}" stroke-width="3"/>'
        out += f'<path d="M128 220v36M70 236l24-6M186 236l-24-6" stroke="{p["accent"]}" stroke-width="3" stroke-linecap="round"/>'
        out += f'<rect x="114" y="200" width="28" height="10" rx="5" fill="{p["accent"]}" opacity="0.9"/>'
    if p.get("badge"):
        out += badge(p["badge"], p["accent"])
    return out


def badge(kind, color):
    x, y = 160, 214
    g = f'<circle cx="{x}" cy="{y}" r="11" fill="#0b0d12" stroke="{color}" stroke-width="2.5"/>'
    if kind == "inf":
        g += f'<path d="M{x} {y}c-3-4-9-5-9 0s6 4 9 0 9-5 9 0-6 4-9 0z" fill="none" stroke="{color}" stroke-width="2.2"/>'
    elif kind == "shield":
        g += f'<path d="M{x} {y - 7}l6 2.5v4c0 4-3 6.5-6 7.5-3-1-6-3.5-6-7.5v-4z" fill="{color}"/>'
    elif kind == "code":
        g += f'<path d="M{x - 3} {y - 4}l-4 4 4 4M{x + 3} {y - 4}l4 4-4 4" fill="none" stroke="{color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
    elif kind == "check":
        g += f'<path d="M{x - 5} {y}l3.5 3.5 6.5-7" fill="none" stroke="{color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
    elif kind == "play":
        g += f'<path d="M{x - 3} {y - 5}l8 5-8 5z" fill="{color}"/>'
    return g


def ears(skin, shade, android=False, accent="#22d3ee"):
    if android:
        return (f'<rect x="76" y="112" width="12" height="30" rx="5" fill="#cbd5e1"/><rect x="168" y="112" width="12" height="30" rx="5" fill="#cbd5e1"/>'
                f'<rect x="79" y="118" width="6" height="18" rx="3" fill="{accent}"/><rect x="171" y="118" width="6" height="18" rx="3" fill="{accent}"/>'
                f'<rect x="79" y="118" width="6" height="18" rx="3" fill="{accent}" filter="url(#tiny)"/>')
    return (f'<path d="M86 120c-10-6-14 4-12 12 2 9 8 14 14 13z" fill="{skin}"/><path d="M84 126c-4-1-5 4-3 8" fill="none" stroke="{shade}" stroke-width="2"/>'
            f'<path d="M170 120c10-6 14 4 12 12-2 9-8 14-14 13z" fill="{skin}"/><path d="M172 126c4-1 5 4 3 8" fill="none" stroke="{shade}" stroke-width="2"/>')


def head(skin, shade):
    return (f'<path d="M86 110C86 78 104 62 128 62C152 62 170 78 170 110C170 138 160 158 146 170C139 176 133 179 128 179C123 179 117 176 110 170C96 158 86 138 86 110Z" fill="{skin}"/>'
            f'<path d="M88 104C96 96 112 92 128 92C144 92 160 96 168 104L168 116C158 108 144 104 128 104C112 104 98 108 88 116Z" fill="{shade}" opacity="0.55"/>')


def eye(cx, cy, s, glow=None):
    """s = +1 left eye (outer corner on the left), -1 right eye."""
    o, i = cx - 14 * s, cx + 13 * s
    sclera = f"M{o} {cy - 4}Q{cx - 1 * s} {cy - 15} {i} {cy - 7}L{cx + 12 * s} {cy + 7}Q{cx} {cy + 15} {cx - 12 * s} {cy + 7}Z"
    cid = f"e{cx}"
    iris_fill = glow or "url(#iris)"
    g = (f'<clipPath id="{cid}"><path d="{sclera}"/></clipPath>'
         f'<path d="{sclera}" fill="#fff"/>'
         f'<g clip-path="url(#{cid})"><ellipse cx="{cx}" cy="{cy + 2}" rx="9.5" ry="12.5" fill="{iris_fill}"/>'
         f'<ellipse cx="{cx}" cy="{cy + 3}" rx="4.3" ry="6.2" fill="#100c16"/>'
         f'<path d="M{o} {cy - 6}Q{cx} {cy - 13} {i} {cy - 9}L{i} {cy - 3}Q{cx} {cy - 8} {o} {cy - 1}Z" fill="#000" opacity="0.18"/></g>'
         f'<circle cx="{cx - 3.5}" cy="{cy - 2.5}" r="3.8" fill="#fff"/><circle cx="{cx + 4}" cy="{cy + 7}" r="1.7" fill="#fff" opacity="0.9"/>'
         f'<path d="M{cx - 16 * s} {cy - 2}Q{cx - 3 * s} {cy - 19} {cx + 15 * s} {cy - 8}" fill="none" stroke="{LINE}" stroke-width="4.6" stroke-linecap="round"/>'
         f'<path d="M{cx - 16 * s} {cy - 2}l{-5 * s} {-2}" stroke="{LINE}" stroke-width="3" stroke-linecap="round"/>'
         f'<path d="M{cx - 8 * s} {cy + 13}q{8 * s} 3 {16 * s} -1" fill="none" stroke="{LINE}" stroke-opacity="0.5" stroke-width="1.6" stroke-linecap="round"/>')
    if glow:
        g += f'<ellipse cx="{cx}" cy="{cy + 2}" rx="10" ry="12" fill="{glow}" opacity="0.5" filter="url(#tiny)"/>'
    return g


def brows(color, mood="calm"):
    dy = {"calm": 0, "focused": 3, "smug": -1}.get(mood, 0)
    tilt = 4 if mood == "focused" else 0
    return (f'<path d="M94 {98 + dy - tilt}q12 -6 24 {tilt}" fill="none" stroke="{color}" stroke-width="3.4" stroke-linecap="round"/>'
            f'<path d="M162 {98 + dy - tilt}q-12 -6 -24 {tilt}" fill="none" stroke="{color}" stroke-width="3.4" stroke-linecap="round"/>')


def face_details(skin, shade, mouth, blush=True, fang=False):
    g = f'<path d="M128 140l-2.5 5h4" fill="none" stroke="{shade}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    if blush:
        g += '<ellipse cx="102" cy="148" rx="9" ry="4.5" fill="#ff6b8b" opacity="0.32"/><ellipse cx="154" cy="148" rx="9" ry="4.5" fill="#ff6b8b" opacity="0.32"/>'
    if mouth == "smile":
        g += f'<path d="M120 156q8 7 16 0" fill="none" stroke="{LINE}" stroke-width="2.6" stroke-linecap="round"/>'
    elif mouth == "grin":
        g += '<path d="M117 154q11 16 22 0z" fill="#7c2d3a"/><path d="M121 160q7 5 14 0" fill="#f87191"/>'
        g += f'<path d="M117 154q11 16 22 0" fill="none" stroke="{LINE}" stroke-width="2.2" stroke-linejoin="round"/>'
    elif mouth == "smirk":
        g += f'<path d="M120 158q10 3 17 -5" fill="none" stroke="{LINE}" stroke-width="2.6" stroke-linecap="round"/>'
    elif mouth == "open":
        g += f'<ellipse cx="128" cy="158" rx="5" ry="4" fill="#7c2d3a" stroke="{LINE}" stroke-width="2"/>'
    else:
        g += f'<path d="M123 158h10" stroke="{LINE}" stroke-width="2.6" stroke-linecap="round"/>'
    if fang:
        g += '<path d="M131 156.5l2.5 4.5 2-4.8z" fill="#fff"/>'
    return g


def front_hair(style):
    """Bangs and top, drawn over the forehead."""
    hl = '<path d="M98 66C110 56 140 54 158 66" fill="none" stroke="#fff" stroke-opacity="0.28" stroke-width="5" stroke-linecap="round"/>'
    if style == "spiky":
        top = ("M80 128C72 100 74 78 84 62L78 44 98 52 104 30 118 46 130 22 140 44 156 28 160 50 180 42 174 64"
               "C184 80 186 104 178 128")
        bangs = "L172 112 164 96 158 116 150 92 142 114 132 90 124 116 114 92 106 116 98 96 90 116 86 104Z"
        locks = '<path d="M84 104C78 124 80 146 88 160L94 126Z" fill="url(#hair)"/><path d="M172 104C178 124 176 146 168 160L162 126Z" fill="url(#hair)"/>'
        return f'<path d="{top}{bangs}" fill="url(#hair)"/>{locks}{hl}'
    if style == "messy":
        top = ("M80 130C70 92 84 60 104 50C98 44 108 38 116 44C124 34 138 34 144 44C154 38 166 44 164 54"
               "C182 66 188 100 178 130")
        bangs = "L170 112Q164 104 160 96Q156 110 150 116Q146 100 140 92Q136 108 128 116Q124 100 118 92Q112 108 104 114Q100 104 96 98Q92 110 88 116Z"
        locks = '<path d="M84 108C80 128 82 146 90 158L94 124Z" fill="url(#hair)"/><path d="M172 108C176 128 174 146 166 158L162 124Z" fill="url(#hair)"/>'
        return f'<path d="{top}{bangs}" fill="url(#hair)"/>{locks}{hl}'
    if style in ("long", "bob", "twin"):
        top = "M80 132C70 88 92 50 128 50C164 50 186 88 176 132"
        bangs = "L170 110Q162 100 156 92Q152 108 146 116Q140 100 134 94Q130 110 124 116Q118 100 112 94Q108 110 100 114Q96 102 92 96Q90 110 86 118Z"
        locks = ('<path d="M84 104C76 132 78 166 88 186L96 130Z" fill="url(#hair)"/>'
                 '<path d="M172 104C180 132 178 166 168 186L160 130Z" fill="url(#hair)"/>')
        return f'<path d="{top}{bangs}" fill="url(#hair)"/>{locks}{hl}'
    if style == "ponytail":
        top = "M80 128C72 88 94 52 128 52C162 52 184 88 176 128"
        bangs = "L170 108Q160 102 152 94Q148 108 142 114Q136 98 128 92Q124 108 116 114Q112 100 106 96Q102 108 96 112Q92 104 90 100Q88 112 86 118Z"
        locks = '<path d="M84 104C78 124 80 146 88 160L94 126Z" fill="url(#hair)"/>'
        tie = '<rect x="164" y="72" width="14" height="10" rx="4" fill="#f97316" transform="rotate(-24 171 77)"/>'
        return f'<path d="{top}{bangs}" fill="url(#hair)"/>{locks}{tie}{hl}'
    # short / side part
    top = "M80 126C72 88 94 54 128 54C162 54 184 88 176 126"
    bangs = "L170 106Q160 86 140 82Q150 96 148 108Q134 92 116 90Q124 100 120 112Q108 100 98 100Q100 108 92 118Z"
    return f'<path d="{top}{bangs}" fill="url(#hair)"/>{hl}'


# ---------- accessories ----------

def headphones(color, cat=False):
    g = f'<path d="M78 122C72 56 184 56 178 122" fill="none" stroke="{LINE}" stroke-width="11" stroke-linecap="round"/>'
    g += f'<path d="M78 122C72 56 184 56 178 122" fill="none" stroke="{color}" stroke-width="5" stroke-linecap="round"/>'
    if cat:
        g += f'<path d="M88 74l-6-26 24 14z" fill="{color}" stroke="{LINE}" stroke-width="3" stroke-linejoin="round"/><path d="M90 68l-3-12 11 7z" fill="#fbcfe8"/>'
        g += f'<path d="M168 74l6-26-24 14z" fill="{color}" stroke="{LINE}" stroke-width="3" stroke-linejoin="round"/><path d="M166 68l3-12-11 7z" fill="#fbcfe8"/>'
    for x in (64, 172):
        g += f'<rect x="{x}" y="106" width="20" height="38" rx="9" fill="{LINE}"/><rect x="{x + 4}" y="111" width="12" height="28" rx="6" fill="{color}"/>'
    return g


def headset_mic(color):
    return (f'<path d="M180 136C182 160 166 170 146 166" fill="none" stroke="{LINE}" stroke-width="4" stroke-linecap="round"/>'
            f'<rect x="136" y="160" width="14" height="10" rx="5" fill="{color}" stroke="{LINE}" stroke-width="2.5"/>')


def glasses(color, round_=True):
    if round_:
        return (f'<g fill="#fff" fill-opacity="0.08" stroke="{color}" stroke-width="3.2"><circle cx="106" cy="126" r="17"/><circle cx="150" cy="126" r="17"/></g>'
                f'<path d="M123 124q5 -4 10 0M89 122l-6 -3M167 122l6 -3" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round"/>'
                '<path d="M96 116l8 -6M140 116l8 -6" stroke="#fff" stroke-opacity="0.6" stroke-width="2.5" stroke-linecap="round"/>')
    return (f'<g fill="#fff" fill-opacity="0.08" stroke="{color}" stroke-width="3.4"><rect x="88" y="112" width="36" height="26" rx="7"/><rect x="132" y="112" width="36" height="26" rx="7"/></g>'
            f'<path d="M124 122h8M88 120l-5 -3M168 120l5 -3" stroke="{color}" stroke-width="3" stroke-linecap="round"/>')


def goggles(color):
    return (f'<path d="M80 90C100 78 156 78 176 90" fill="none" stroke="{LINE}" stroke-width="9"/>'
            f'<g stroke="{LINE}" stroke-width="4"><circle cx="110" cy="84" r="15" fill="{color}"/><circle cx="146" cy="84" r="15" fill="{color}"/></g>'
            '<circle cx="105" cy="79" r="4" fill="#fff" opacity="0.8"/><circle cx="141" cy="79" r="4" fill="#fff" opacity="0.8"/>')


def beanie(color, color2):
    return (f'<path d="M80 104C76 54 180 54 176 104Z" fill="{color}"/>'
            f'<rect x="76" y="92" width="104" height="18" rx="9" fill="{color2}"/>'
            f'<path d="M92 98v8M104 98v8M116 98v8M128 98v8M140 98v8M152 98v8M164 98v8" stroke="#000" stroke-opacity="0.2" stroke-width="2.5"/>'
            f'<circle cx="128" cy="52" r="9" fill="{color2}"/>')


def cap_back(color, color2):
    return (f'<path d="M80 100C78 58 178 58 176 100C150 92 106 92 80 100Z" fill="{color}"/>'
            f'<path d="M80 100C106 92 150 92 176 100" fill="none" stroke="{color2}" stroke-width="5"/>'
            f'<rect x="118" y="86" width="20" height="9" rx="3" fill="{color2}"/>'
            f'<path d="M150 64C170 58 188 62 196 70C186 72 172 74 160 76Z" fill="{color2}"/>')


def hood(color, color2):
    back = f'<path d="M56 150C50 96 76 40 128 38C180 40 206 96 200 150C200 190 186 214 170 226H86C70 214 56 190 56 150Z" fill="{color2}"/>'
    front = (f'<path d="M66 156C58 100 84 50 128 48C172 50 198 100 190 156C186 132 176 108 168 98C152 80 104 80 88 98C80 108 70 132 66 156Z" fill="{color}"/>'
             '<path d="M88 98C104 84 152 84 168 98C170 104 170 112 168 118C150 102 106 102 88 118C86 112 86 104 88 98Z" fill="#000" opacity="0.35"/>')
    return back, front


def mask(color):
    return (f'<path d="M92 142C104 152 152 152 164 142C166 156 160 172 146 180C136 186 120 186 110 180C96 172 90 156 92 142Z" fill="{color}"/>'
            '<path d="M104 160h48M108 170h40" stroke="#000" stroke-opacity="0.25" stroke-width="2"/>')


def magnifier():
    return ('<g transform="translate(-18 -30) rotate(-20 196 196)"><rect x="191" y="204" width="10" height="34" rx="4" fill="#7c4a1e"/>'
            '<circle cx="196" cy="190" r="22" fill="#e0f2fe" fill-opacity="0.25" stroke="#e5e7eb" stroke-width="6"/>'
            '<path d="M186 180q6-6 14-4" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/></g>')


def laptop_glow(color):
    return f'<ellipse cx="128" cy="168" rx="60" ry="22" fill="{color}" opacity="0.14" filter="url(#soft)"/>'


# ---------- assemble ----------

def character(p):
    skin, shade = SKIN[p["skin"]]
    parts = [defs(p), '<rect width="256" height="256" fill="url(#glow)"/>', motif(p["motif"], p["motif_color"]),
             '<g transform="translate(128 142) scale(1.22) translate(-128 -142)">']
    hood_front = ""
    if p.get("hood"):
        hb, hood_front = hood(p["cloth"], p["cloth2"])
        parts.append(hb)
    else:
        parts.append(back_hair(p["hair_style"]))
    parts.append(neck_and_body(p, skin, shade))
    parts.append(ears(skin, shade, android=p.get("android", False), accent=p["accent"]))
    parts.append(head(skin, shade))
    if p.get("android"):
        parts.append(f'<path d="M94 150h10M152 150h10" stroke="{p["accent"]}" stroke-width="3" stroke-linecap="round"/>'
                     f'<path d="M100 154h4M152 154h4" stroke="{p["accent"]}" stroke-width="3" stroke-linecap="round" opacity="0.6"/>')
    parts.append(brows(p["hair"] if not p.get("hood") else "#0b0a10", p.get("mood", "calm")))
    glow = p.get("eye_glow")
    parts.append(eye(106, 126, 1, glow))
    parts.append(eye(150, 126, -1, glow))
    if p.get("mask"):
        parts.append(f'<path d="M128 140l-2.5 5h4" fill="none" stroke="{shade}" stroke-width="2"/>')
        parts.append(mask(p["mask"]))
    else:
        parts.append(face_details(skin, shade, p.get("mouth", "smile"), blush=p.get("blush", True), fang=p.get("fang", False)))
    if p.get("hood"):
        parts.append(hood_front)
        parts.append('<path d="M84 110C100 96 156 96 172 110L172 120C156 108 100 108 84 120Z" fill="#000" opacity="0.4"/>')
    else:
        parts.append(front_hair(p["hair_style"]))
    for acc in p.get("acc", []):
        kind, *args = acc
        parts.append({"headphones": headphones, "glasses": glasses, "goggles": goggles, "beanie": beanie,
                      "cap": cap_back, "mic": headset_mic, "magnifier": magnifier, "glow": laptop_glow}[kind](*args))
    parts.append("</g>")
    return "\n".join(parts)


CAST = [
    dict(id="terminal", title="Terminal coder", bg="#065f46", bg2="#064e3b", motif="code", motif_color="#34d399",
         skin="fair", hair="#1f2937", hair2="#4b5563", hair_style="messy", eye="#10b981", eye2="#a7f3d0",
         outfit="hoodie", cloth="#14532d", cloth2="#0f3d22", accent="#34d399", badge="code", mouth="smirk", mood="focused",
         acc=[("headphones", "#34d399")]),
    dict(id="braces", title="Developer", bg="#6d28d9", bg2="#4c1d95", motif="braces", motif_color="#c4b5fd",
         skin="tan", hair="#3b0764", hair2="#7e22ce", hair_style="short", eye="#8b5cf6", eye2="#ddd6fe",
         outfit="hoodie", cloth="#5b21b6", cloth2="#3b0f80", accent="#c4b5fd", badge="code", mouth="smile",
         acc=[("glasses", "#1c1424")]),
    dict(id="git", title="Open-source contributor", bg="#be123c", bg2="#881337", motif="git", motif_color="#fda4af",
         skin="light", hair="#c2410c", hair2="#fb923c", hair_style="ponytail", eye="#f97316", eye2="#fed7aa",
         outfit="jacket", cloth="#1f2937", cloth2="#111827", inner="#fb7185", accent="#fb923c", mouth="grin"),
    dict(id="neural", title="ML engineer", bg="#c2410c", bg2="#7c2d12", motif="neural", motif_color="#fdba74",
         skin="brown", hair="#cbd5e1", hair2="#f8fafc", hair_style="short", eye="#f97316", eye2="#fde68a",
         outfit="labcoat", cloth="#1e293b", cloth2="#0f172a", tie="#f97316", accent="#fb923c", mouth="smile",
         acc=[("glasses", "#1c1424", False)]),
    dict(id="gpu", title="Hardware hacker", bg="#a16207", bg2="#713f12", motif="chip", motif_color="#fde047",
         skin="deep", hair="#111827", hair2="#374151", hair_style="spiky", eye="#eab308", eye2="#fef08a",
         outfit="jacket", cloth="#78350f", cloth2="#451a03", inner="#fde047", accent="#facc15", mouth="grin",
         acc=[("goggles", "#38bdf8")]),
    dict(id="robot", title="AI android", bg="#1d4ed8", bg2="#1e3a8a", motif="circuit", motif_color="#7dd3fc",
         skin="light", hair="#0891b2", hair2="#67e8f9", hair_style="bob", eye="#0ea5e9", eye2="#e0f2fe",
         outfit="techsuit", cloth="#e2e8f0", cloth2="#94a3b8", accent="#22d3ee", mouth="neutral", android=True, blush=False),
    dict(id="devops", title="DevOps engineer", bg="#4338ca", bg2="#312e81", motif="loop", motif_color="#a5b4fc",
         skin="tan", hair="#1e3a8a", hair2="#3b82f6", hair_style="spiky", eye="#6366f1", eye2="#c7d2fe",
         outfit="hoodie", cloth="#312e81", cloth2="#1e1b4b", accent="#a5b4fc", badge="inf", mouth="smile",
         acc=[("headphones", "#818cf8"), ("mic", "#818cf8")]),
    dict(id="pipeline", title="Release engineer", bg="#0e7490", bg2="#164e63", motif="pipeline", motif_color="#67e8f9",
         skin="brown", hair="#0f172a", hair2="#334155", hair_style="short", eye="#06b6d4", eye2="#cffafe",
         outfit="jacket", cloth="#155e75", cloth2="#0c4a5e", inner="#e0f2fe", accent="#22d3ee", badge="check", mouth="smile",
         acc=[("cap", "#0f172a", "#22d3ee")]),
    dict(id="shield", title="Security engineer", bg="#0f766e", bg2="#134e4a", motif="shield", motif_color="#5eead4",
         skin="fair", hair="#14532d", hair2="#22c55e", hair_style="long", eye="#14b8a6", eye2="#ccfbf1",
         outfit="coat", cloth="#134e4a", cloth2="#0b2e2b", accent="#5eead4", badge="shield", mouth="smirk", mood="focused"),
    dict(id="hacker", title="Hooded hacker", bg="#581c87", bg2="#2e1065", motif="matrix", motif_color="#4ade80",
         skin="tan", hair="#111827", hair2="#1f2937", hair_style="short", eye="#22c55e", eye2="#bbf7d0",
         outfit="hoodie", cloth="#1c1830", cloth2="#110f1e", accent="#4ade80", hood=True, eye_glow="#4ade80",
         mouth="smirk", fang=True, blush=False, mood="focused", badge="code",
         acc=[("glow", "#4ade80")]),
    dict(id="bug", title="Bug hunter", bg="#4d7c0f", bg2="#365314", motif="bugs", motif_color="#d9f99d",
         skin="light", hair="#991b1b", hair2="#ef4444", hair_style="short", eye="#84cc16", eye2="#ecfccb",
         outfit="jacket", cloth="#3f3f46", cloth2="#27272a", inner="#bef264", accent="#a3e635", mouth="grin", fang=True,
         acc=[("beanie", "#1f2937", "#a3e635"), ("magnifier",)]),
    dict(id="creator", title="Creator", bg="#be185d", bg2="#831843", motif="sparkle", motif_color="#fbcfe8",
         skin="deep", hair="#f472b6", hair2="#fbcfe8", hair_style="long", eye="#ec4899", eye2="#fce7f3",
         outfit="hoodie", cloth="#f472b6", cloth2="#be185d", accent="#fdf2f8", badge="play", mouth="grin",
         acc=[("headphones", "#fdf2f8", True), ("mic", "#fdf2f8")]),
]

os.makedirs(OUT, exist_ok=True)
for p in CAST:
    body = character(p)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-label="{p["title"]}">\n'
           f'<title>{p["title"]}</title>\n{body}\n</svg>\n')
    with open(os.path.join(OUT, f'{p["id"]}.svg'), "w") as f:
        f.write(svg)
print(" ".join(p["id"] for p in CAST))
