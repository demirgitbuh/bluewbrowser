#!/bin/bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Puts the certificate and the public key of a private key in a folder that is
# laid out like this checkout.
#
#   scripts/update/use_key.sh PRIVATE_KEY_FILE COMMON_NAME [FOLDER]
set -euo pipefail

root=${3:-$(cd "$(dirname "$0")/../.." && pwd)}
umask 022
openssl req -x509 -new -key "$1" -sha384 -days 10950 -set_serial 1 \
  -subj "/O=DemirArch/CN=$2" -outform DER -out "$root/browser/branding/pacbweb/update.der"
openssl pkey -in "$1" -pubout -outform DER | base64 -w0 \
  > "$root/browser/components/pacbweb/update-key.txt"
echo >> "$root/browser/components/pacbweb/update-key.txt"
