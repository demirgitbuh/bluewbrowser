#!/bin/sh
export TMPDIR="$XDG_CACHE_HOME/tmp"
mkdir -p "$TMPDIR"
exec /app/lib/pacbweb/pacbweb "$@"
