#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Overwrite upstream images that show Firefox or Mozilla branding.

File names and dimensions stay the same, so no reference has to change and
upstream merges only conflict when Mozilla redraws one of these images.
Run it again after merging a new Firefox release.
"""

import re
import struct
import subprocess

from generate import BLUE, INK, LICENSE, ROOT, glyph, ico, png, run, tile, LOGO

NAME = re.compile(
    r"(firefox|mozilla|kit|fox)[^/]*\.(svg|png|webp|gif|ico)$|components/shell/icons/", re.I
)
SKIP = re.compile(
    r"/tests?/|branding/|/docs/|\.stories\.|tippytop/|more-from-mozilla-qr|"
    r"foxy\.svg$|wallpaper"
)


def number(value, fallback):
    match = re.match(r"[\d.]+", value or "")
    return float(match[0]) if match else fallback


def svg_art(source):
    head = re.search(r"<svg[^>]*>", source, re.S)[0]
    attr = dict(re.findall(r'\b(width|height|viewBox)="([^"]*)"', head))
    if "viewBox" in attr:
        x, y, w, h = map(float, re.split(r"[ ,]+", attr["viewBox"].strip()))
    else:
        x, y, w, h = 0, 0, number(attr.get("width"), 16), number(attr.get("height"), 16)
        attr["viewBox"] = f"0 0 {w:g} {h:g}"
    mono = "context-fill" in source
    side = min(w, h) * (1 if mono or min(w, h) <= 32 else 0.7)
    scale = side / (352 if mono else 512)
    left, top = x + (w - side) / 2, y + (h - side) / 2
    if mono:
        body = glyph("context-fill")
        left, top = left - 80 * scale, top - 80 * scale
    else:
        body = tile(BLUE, INK)
    size = "".join(f' {k}="{attr[k]}"' for k in ("width", "height") if k in attr)
    opacity = ' fill-opacity="context-fill-opacity"' if "context-fill-opacity" in source else ""
    return (
        f'{LICENSE}<svg xmlns="http://www.w3.org/2000/svg"{size} viewBox="{attr["viewBox"]}"{opacity}>'
        f'<g transform="translate({left:.4g} {top:.4g}) scale({scale:.4g})">{body}</g></svg>\n'
    )


def gif(w, h, side):
    """Encode the logo as a GIF; not every ImageMagick build can write one."""
    ramp = [tuple(int(c[i : i + 2], 16) for i in (1, 3, 5)) for c in (INK, BLUE)]
    steps = 100
    palette = b"\0\0\0" + b"".join(
        bytes(round(a + (b - a) * i / steps) for a, b in zip(*ramp))
        for i in range(steps + 1)
    )
    logo = run("magick", "png:-", "-depth", "8", "rgba:-", data=png(LOGO, side))
    left, top = (w - side) // 2, (h - side) // 2
    span = ramp[1][1] - ramp[0][1]
    pixels = bytearray(w * h)
    for y in range(side):
        for x in range(side):
            _, green, _, alpha = logo[(y * side + x) * 4 :][:4]
            if alpha >= 128:
                level = round((green - ramp[0][1]) * steps / span)
                pixels[(y + top) * w + x + left] = 1 + min(max(level, 0), steps)
    # Codes stay 8 bits wide when the table is cleared every 126 pixels.
    codes = b"".join(b"\x80" + pixels[i : i + 126] for i in range(0, w * h, 126)) + b"\x81"
    blocks = b"".join(
        bytes([len(codes[i : i + 255])]) + codes[i : i + 255]
        for i in range(0, len(codes), 255)
    )
    return (
        b"GIF89a" + struct.pack("<HHBBB", w, h, 0xF6, 0, 0) + palette.ljust(384, b"\0")
        + b"\x21\xf9\x04\x01\0\0\0\0\x2c" + struct.pack("<HHHHB", 0, 0, w, h, 0)
        + b"\x07" + blocks + b"\0\x3b"
    )  # fmt: skip


def raster_size(data):
    if data[:4] == b"\x89PNG":
        return struct.unpack(">II", data[16:24])
    if data[:3] == b"GIF":
        return struct.unpack("<HH", data[6:10])
    if data[8:16] == b"WEBPVP8 ":
        return tuple(n & 0x3FFF for n in struct.unpack("<HH", data[26:30]))
    if data[4:12] == b"ftypavif":
        at = data.index(b"ispe")
        return struct.unpack(">II", data[at + 8 : at + 16])
    raise ValueError("unknown image format")


def raster_art(path):
    data = path.read_bytes()
    w, h = raster_size(data)
    side = int(min(w, h) * 0.8)
    if data[:3] == b"GIF":
        return gif(w, h, side)
    # Gecko detects image types from content, so PNG data suits every other name.
    return run(
        "magick", "-size", f"{w}x{h}", "xc:none", "png:-", "-gravity", "center",
        "-composite", "-strip", "png:-", data=png(LOGO, side),
    )  # fmt: skip


def main():
    names = subprocess.run(
        ["git", "ls-files", "browser", "toolkit"],
        cwd=ROOT, capture_output=True, text=True, check=True,
    ).stdout.split("\n")  # fmt: skip
    for name in names:
        if not NAME.search(name) or SKIP.search(name):
            continue
        path = ROOT / name
        if path.suffix == ".svg":
            path.write_text(svg_art(path.read_text(errors="replace")))
        elif path.suffix == ".ico":
            path.write_bytes(ico(LOGO, (16, 32, 48, 256)))
        else:
            path.write_bytes(raster_art(path))
        print(name)


if __name__ == "__main__":
    main()
