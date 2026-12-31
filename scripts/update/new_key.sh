#!/bin/bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Makes the key that signs PacBWeb updates. Run it once, on your own computer:
#
#   scripts/update/new_key.sh ~/pacbweb-update-key.pem
#
# The private key is only written to that file. The certificate and the public
# key are put in this checkout and have to be committed: every browser built
# afterwards accepts only updates signed with this key. If the key is lost,
# installed browsers cannot be updated any more.
set -euo pipefail

key=${1:?usage: scripts/update/new_key.sh PRIVATE_KEY_FILE}
root=$(cd "$(dirname "$0")/../.." && pwd)
case $(realpath -m "$key") in
  "$root"/*) echo "Keep the key outside of the repository." >&2; exit 1 ;;
esac
if [ -e "$key" ]; then
  echo "$key exists already and is not replaced." >&2
  exit 1
fi

umask 077
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -out "$key" 2> /dev/null
"$root/scripts/update/use_key.sh" "$key" "PacBWeb updates"

cat <<TEXT

The private key is in $key. Keep a copy in a safe place, then:

  git add browser/branding/pacbweb/update.der browser/components/pacbweb/update-key.txt
  git commit -m "Use the PacBWeb update key"
  gh secret set PACBWEB_UPDATE_KEY --repo demirgitbuh/pacbweb < "$key"
TEXT
