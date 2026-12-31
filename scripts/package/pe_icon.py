#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""List or replace the icon of a Windows program without running Windows.

browser/branding/pacbweb/7zSD.sfx, the start of the installer, was made with

    pe_icon.py replace other-licenses/7zstub/firefox/7zSD.Win32.sfx \\
        browser/branding/pacbweb/firefox.ico browser/branding/pacbweb/7zSD.sfx

    pe_icon.py list PROGRAM
    pe_icon.py replace PROGRAM ICON.ico OUT

An image is replaced in place by the image of the same width in ICON, so the
new one may not be larger. The names Mozilla and Firefox in the description of
the program are replaced as well.
"""

import struct
import sys
from pathlib import Path

RT_ICON = 3
RT_GROUP_ICON = 14


class Program:
    def __init__(self, data):
        self.data = bytearray(data)
        pe = self.u32(0x3C)
        if data[pe : pe + 4] != b"PE\0\0":
            sys.exit("Not a Windows program")
        sections, optional_size = self.u16(pe + 6), self.u16(pe + 20)
        optional = pe + 24
        directories = optional + (112 if self.u16(optional) == 0x20B else 96)
        resource_rva = self.u32(directories + 2 * 8)
        self.sections = []
        for i in range(sections):
            at = optional + optional_size + 40 * i
            self.sections.append((self.u32(at + 12), self.u32(at + 16), self.u32(at + 20)))
        self.resources = self.offset(resource_rva)

    def u16(self, at):
        return struct.unpack_from("<H", self.data, at)[0]

    def u32(self, at):
        return struct.unpack_from("<I", self.data, at)[0]

    def offset(self, rva):
        for start, size, raw in self.sections:
            if start <= rva < start + size:
                return rva - start + raw
        sys.exit("The resources cannot be found")

    def entries(self, at):
        count = self.u16(at + 12) + self.u16(at + 14)
        for i in range(count):
            name, target = struct.unpack_from("<II", self.data, at + 16 + 8 * i)
            yield name, target

    def find(self, kind):
        """Yield the ID of a resource and the place of its RVA and size."""
        for name, target in self.entries(self.resources):
            if name != kind:
                continue
            for identifier, languages in self.entries(
                self.resources + (target & 0x7FFFFFFF)
            ):
                for _, leaf in self.entries(self.resources + (languages & 0x7FFFFFFF)):
                    yield identifier, self.resources + leaf

    def groups(self):
        for identifier, leaf in self.find(RT_GROUP_ICON):
            at = self.offset(self.u32(leaf))
            yield (
                identifier,
                [at + 6 + 14 * i for i in range(self.u16(at + 4))],
            )


def read_ico(path):
    data = Path(path).read_bytes()
    images = {}
    for i in range(struct.unpack_from("<H", data, 4)[0]):
        entry = data[6 + 16 * i : 22 + 16 * i]
        size, offset = struct.unpack_from("<II", entry, 8)
        depth = struct.unpack_from("<H", entry, 6)[0]
        images.setdefault(entry[0], []).append(
            (depth, entry[:8], data[offset : offset + size])
        )
    return images


def replace(source, icon, out):
    program = Program(Path(source).read_bytes())
    images = read_ico(icon)
    leaves = dict(program.find(RT_ICON))
    for _, entries in program.groups():
        for at in entries:
            width = program.data[at]
            room = program.u32(at + 8)
            leaf = leaves[program.u16(at + 12)]
            fitting = [i for i in images.get(width, []) if len(i[2]) <= room]
            if not fitting:
                sys.exit(f"No image of {width or 256} pixels fits in {room} bytes")
            _, head, image = max(fitting, key=lambda i: i[0])
            start = program.offset(program.u32(leaf))
            program.data[start : start + room] = image.ljust(room, b"\0")
            struct.pack_into("<I", program.data, leaf + 4, len(image))
            program.data[at : at + 8] = head
            struct.pack_into("<I", program.data, at + 8, len(image))
    data = bytes(program.data)
    # Both have seven letters, so the description keeps its size.
    for name in ("Mozilla", "Firefox"):
        data = data.replace(
            f"\0{name}\0".encode("utf-16-le"), "\0PacBWeb\0".encode("utf-16-le")
        )
    Path(out).write_bytes(data)


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "list":
        program = Program(Path(sys.argv[2]).read_bytes())
        for identifier, entries in program.groups():
            for at in entries:
                print(
                    f"group {identifier}: {program.data[at] or 256} px,",
                    f"{program.u16(at + 6)} bit, {program.u32(at + 8)} bytes",
                )
    elif len(sys.argv) == 5 and sys.argv[1] == "replace":
        replace(*sys.argv[2:])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
