#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Create, sign and check MAR files, the update packages of Firefox.

    mar.py -V VERSION -H CHANNEL -C FOLDER -c OUT.mar FILE...
    mar.py sign KEY.pem IN.mar OUT.mar
    mar.py verify CERTIFICATE.der FILE.mar

The first form takes the arguments of the `mar` tool of Firefox, so that
tools/update-packaging/make_full_update.sh can use it. Signing needs openssl.
"""

import argparse
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

RSA_SHA384 = 2
PRODUCT_INFO = 1
# "MAR1", the place of the index, the size of the file, the signature count
HEADER = struct.Struct(">4sIQI")


def create(out, folder, files, version, channel):
    info = channel.encode() + b"\0" + version.encode() + b"\0"
    sections = struct.pack(">III", 1, 8 + len(info), PRODUCT_INFO) + info
    offset = HEADER.size + len(sections)
    index = b""
    with open(out, "wb") as mar:
        mar.write(bytes(HEADER.size) + sections)
        for name in files:
            path = Path(folder, name)
            data = path.read_bytes()
            mar.write(data)
            mode = path.stat().st_mode & 0o777
            index += struct.pack(">III", offset, len(data), mode)
            index += name.encode() + b"\0"
            offset += len(data)
        mar.write(struct.pack(">I", len(index)) + index)
        size = mar.tell()
        mar.seek(0)
        mar.write(HEADER.pack(b"MAR1", offset, size, 0))


def openssl(*args, **kwargs):
    return subprocess.run(["openssl", *args], check=False, capture_output=True, **kwargs)


def sign(key, source, out):
    data = Path(source).read_bytes()
    magic, index_offset, size, count = HEADER.unpack_from(data)
    if magic != b"MAR1" or count or size != len(data):
        sys.exit(f"{source} is not an unsigned MAR file")
    text = openssl("pkey", "-in", key, "-noout", "-text")
    if text.returncode:
        sys.exit("The key cannot be read")
    bits = int(text.stdout.split(b"(")[1].split()[0])
    length = bits // 8
    added = 8 + length

    (index_size,) = struct.unpack_from(">I", data, index_offset)
    index = bytearray(data[index_offset + 4 : index_offset + 4 + index_size])
    position = 0
    while position < len(index):
        (offset,) = struct.unpack_from(">I", index, position)
        struct.pack_into(">I", index, position, offset + added)
        position = index.index(b"\0", position + 12) + 1

    head = HEADER.pack(b"MAR1", index_offset + added, size + added, 1)
    head += struct.pack(">II", RSA_SHA384, length)
    rest = data[HEADER.size : index_offset + 4] + bytes(index)
    # Everything but the signature itself is signed.
    result = openssl("dgst", "-sha384", "-sign", key, input=head + rest)
    if result.returncode or len(result.stdout) != length:
        sys.exit("Signing failed")
    Path(out).write_bytes(head + result.stdout + rest)


def verify(certificate, source):
    data = Path(source).read_bytes()
    magic, _, size, count = HEADER.unpack_from(data)
    if magic != b"MAR1" or size != len(data) or count != 1:
        return False
    algorithm, length = struct.unpack_from(">II", data, HEADER.size)
    if algorithm != RSA_SHA384:
        return False
    start = HEADER.size + 8
    with tempfile.TemporaryDirectory() as folder:
        public = Path(folder, "public.pem")
        signature = Path(folder, "signature")
        public.write_bytes(
            openssl(
                "x509", "-inform", "DER", "-in", certificate, "-noout", "-pubkey"
            ).stdout
        )
        signature.write_bytes(data[start : start + length])
        return not openssl(
            *("dgst", "-sha384", "-verify", public, "-signature", signature),
            input=data[:start] + data[start + length :],
        ).returncode


def main():
    if sys.argv[1:2] == ["sign"] and len(sys.argv) == 5:
        sign(*sys.argv[2:])
    elif sys.argv[1:2] == ["verify"] and len(sys.argv) == 4:
        if not verify(*sys.argv[2:]):
            sys.exit("The signature is wrong")
    else:
        parser = argparse.ArgumentParser(description=__doc__)
        parser.add_argument("-V", required=True)
        parser.add_argument("-H", required=True)
        parser.add_argument("-C", required=True)
        parser.add_argument("-c", required=True)
        parser.add_argument("files", nargs="+")
        args = parser.parse_args()
        create(Path(args.C, args.c), args.C, args.files, args.V, args.H)


if __name__ == "__main__":
    main()
