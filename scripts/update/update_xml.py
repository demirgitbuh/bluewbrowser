# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The answer to an update request of Firefox's updater."""

import hashlib
from pathlib import Path


def make(package, url, pacbweb, firefox, build_id):
    data = Path(package).read_bytes()
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<updates>
  <update type="minor" displayVersion="{pacbweb}" appVersion="{firefox}" platformVersion="{firefox}" buildID="{build_id}">
    <patch type="complete" URL="{url}" hashFunction="sha512" hashValue="{hashlib.sha512(data).hexdigest()}" size="{len(data)}"/>
  </update>
</updates>
"""
