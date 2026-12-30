#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Render every raster asset of browser/branding/pacbweb from the SVG logo.

Needs rsvg-convert, ImageMagick and the JetBrains Mono font (wordmark only).
"""

import re
import struct
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "browser/branding/pacbweb"
BLUE, INK, WHITE = "#5CC8FA", "#05080B", "#E8F1F8"
STEM = '<rect x="128" y="96" width="64" height="320" rx="32" fill="{c}"/>'
BOWL = (
    '<path d="M256 96h16a112 112 0 0 1 0 224h-16a32 32 0 0 1-32-32V128'
    'a32 32 0 0 1 32-32z" fill="{c}"/>'
)
LICENSE = """<!-- This Source Code Form is subject to the terms of the Mozilla Public
   - License, v. 2.0. If a copy of the MPL was not distributed with this
   - file, You can obtain one at http://mozilla.org/MPL/2.0/. -->
"""


def glyph(color):
    return (STEM + BOWL).format(c=color)


def tile(bg, fg):
    return f'<rect width="512" height="512" rx="136" fill="{bg}"/>' + glyph(fg)


def svg(body, w=512, h=512):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">{body}</svg>\n'
    )


LOGO = svg(tile(BLUE, INK))
PRIVATE = svg(tile(INK, BLUE))
PAGE = (
    '<path d="M112 16h200l104 104v344a32 32 0 0 1-32 32H112a32 32 0 0 1-32-32V48'
    'a32 32 0 0 1 32-32z" fill="#FFFFFF" stroke="#8FA3B5" stroke-width="12"/>'
    '<path d="M312 16v72a32 32 0 0 0 32 32h72z" fill="#C9D6E0"/>'
)
DOCUMENT = svg(PAGE + f'<g transform="translate(136 200) scale(.44)">{tile(BLUE, INK)}</g>')
PDF = svg(
    PAGE
    + f'<rect x="136" y="300" width="224" height="112" rx="28" fill="{BLUE}"/>'
    + f'<g fill="none" stroke="{INK}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M168 384v-56h16a16 16 0 0 1 0 34h-16M228 328v56h8a28 28 0 0 0 0-56zM304 384v-56h32M304 358h24"/></g>'
)
PLUS = f'<path d="M256 136v240M136 256h240" stroke="{INK}" stroke-width="56" stroke-linecap="round"/>'
NEWTAB = svg(f'<rect width="512" height="512" rx="136" fill="{BLUE}"/>' + PLUS)
NEWWINDOW = svg(
    f'<rect width="512" height="512" rx="136" fill="{BLUE}"/>'
    f'<rect x="112" y="128" width="288" height="256" rx="48" fill="none" stroke="{INK}" stroke-width="40"/>'
    f'<path d="M120 208h272" stroke="{INK}" stroke-width="40"/>'
)


def run(*args, data=None):
    return subprocess.run(args, input=data, stdout=subprocess.PIPE, check=True).stdout


def png(source, w, h=None):
    return run("rsvg-convert", "-w", str(w), "-h", str(h or w), data=source.encode())


def write(name, data):
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data if isinstance(data, bytes) else data.encode())


def canvas(source, w, h, size, bg=None, x=None, y=None, fmt="png"):
    x = (w - size) // 2 if x is None else x
    y = (h - size) // 2 if y is None else y
    args = ["magick", "-size", f"{w}x{h}", f"xc:{bg or 'none'}", "png:-"]
    args += ["-geometry", f"{size}x{size}+{x}+{y}", "-composite", "-strip"]
    if fmt == "bmp3":
        args += ["-alpha", "off", "-type", "TrueColor"]
    return run(*args, "-depth", "8", f"{fmt}:-", data=png(source, size))


def ico(source, sizes):
    images = []
    for size in sizes:
        image = png(source, size)
        if size < 256:
            rgba = run("magick", "png:-", "-depth", "8", "bgra:-", data=image)
            rows = [rgba[i : i + size * 4] for i in range(0, len(rgba), size * 4)]
            mask = b"\0" * (((size + 31) // 32) * 4 * size)
            header = struct.pack("<IiiHHIIiiII", 40, size, size * 2, 1, 32, 0, 0, 0, 0, 0, 0)
            image = header + b"".join(reversed(rows)) + mask
        images.append(image)
    out, offset = struct.pack("<HHH", 0, 1, len(sizes)), 6 + 16 * len(sizes)
    for size, image in zip(sizes, images):
        out += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(image), offset)
        offset += len(image)
    return out + b"".join(images)


def wordmark():
    text = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 80" width="360" height="80">'
        '<text x="0" y="68" font-family="JetBrains Mono" font-weight="700" font-size="84">'
        "PacBWeb</text></svg>"
    )
    out = run("rsvg-convert", "-f", "svg", data=text.encode()).decode()
    path = " ".join(re.findall(r' d="([^"]+)"', out))
    path = re.sub(r"-?\d+\.\d+", lambda m: f"{float(m[0]):.2f}".rstrip("0").rstrip("."), path)
    return (
        LICENSE + '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 80">'
        f'<path fill="context-fill" d="{path}"/></svg>\n'
    )


def main():
    for size in (16, 22, 24, 32, 48, 64, 128, 256, 512):
        write(f"default{size}.png", png(LOGO, size))
    write("firefox.ico", ico(LOGO, (16, 32, 48, 256)))
    write("firefox64.ico", ico(LOGO, (16, 32, 48, 64)))
    write("document.ico", ico(DOCUMENT, (16, 32, 48, 256)))
    write("document_pdf.ico", ico(PDF, (16, 32, 48, 256)))
    write("pbmode.ico", ico(PRIVATE, (16, 32, 48, 256)))
    write("newtab.ico", ico(NEWTAB, (16, 32)))
    write("newwindow.ico", ico(NEWWINDOW, (16, 32)))
    for size, name in ((300, "150"), (142, "70")):
        write(f"VisualElements_{name}.png", canvas(LOGO, size, size, size * 6 // 10))
        write(f"PrivateBrowsing_{name}.png", canvas(PRIVATE, size, size, size * 6 // 10))
    write("content/about-logo.svg", LICENSE + LOGO)
    for suffix, size in (("", 192), ("@2x", 384)):
        write(f"content/about-logo{suffix}.png", png(LOGO, size))
        write(f"content/about-logo-private{suffix}.png", png(PRIVATE, size))
    write("content/about.png", canvas(LOGO, 300, 236, 160))
    write("content/document_pdf.svg", LICENSE + PDF)
    mark = wordmark()
    write("content/about-wordmark.svg", mark)
    write("content/firefox-wordmark.svg", mark)
    write("wizHeader.bmp", canvas(LOGO, 150, 57, 41, "#FFFFFF", x=101, fmt="bmp3"))
    write("wizHeaderRTL.bmp", canvas(LOGO, 150, 57, 41, "#FFFFFF", x=8, fmt="bmp3"))
    write("wizWatermark.bmp", canvas(LOGO, 164, 314, 96, "#0B0F14", y=64, fmt="bmp3"))
    write("stubinstaller/bgstub.jpg", canvas(LOGO, 1344, 822, 1, "#0B0F14", fmt="jpg"))


if __name__ == "__main__":
    main()
