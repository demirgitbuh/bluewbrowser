#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# Merge a stable Firefox release tag into the current PacBWeb branch.
#
#   scripts/update-upstream.sh [--no-test] [FIREFOX_x_y_z_RELEASE]
#
# Without a tag, the newest stable release is used. Conflicts are reported and
# left in the working tree for a person to resolve; no side is ever preferred.
# Exit codes: 0 merged or already up to date, 1 error, 2 conflicts, 3 tests failed.

set -euo pipefail

UPSTREAM_URL="${PACBWEB_UPSTREAM_URL:-https://github.com/mozilla-firefox/firefox.git}"
STABLE_TAG='^FIREFOX_[0-9]+_[0-9]+(_[0-9]+)?_RELEASE$'
run_tests=1
tag=""

die() {
  echo "error: $*" >&2
  exit 1
}

for arg in "$@"; do
  case "$arg" in
    --no-test) run_tests=0 ;;
    -*) die "unknown option: $arg" ;;
    *) tag="$arg" ;;
  esac
done

cd "$(git rev-parse --show-toplevel)"
branch="$(git symbolic-ref --short HEAD)" || die "not on a branch"
[ "$branch" != release ] || die "never merge into the release branch"
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "the working tree has uncommitted changes"
[ "$(git rev-parse --is-shallow-repository)" = false ] || die "a full clone is required"

if [ -z "$tag" ]; then
  tag="$(git ls-remote --tags --refs "$UPSTREAM_URL" 'FIREFOX_*_RELEASE' |
    sed 's#.*refs/tags/##' | grep -E "$STABLE_TAG" |
    sed -E 's/^FIREFOX_(.*)_RELEASE$/\1/; s/_/./g' | sort -V | tail -n 1)"
  [ -n "$tag" ] || die "no stable release tag found"
  tag="FIREFOX_${tag//./_}_RELEASE"
fi
[[ "$tag" =~ $STABLE_TAG ]] || die "$tag is not a stable release tag"

git fetch --no-tags "$UPSTREAM_URL" "refs/tags/$tag:refs/tags/$tag"
if git merge-base --is-ancestor "$tag^{commit}" HEAD; then
  echo "$branch already contains $tag."
  exit 0
fi

echo "Merging $tag into $branch"
if ! git merge --no-ff --no-edit -m "Merge $tag into $branch" "$tag^{commit}"; then
  conflicts="$(git diff --name-only --diff-filter=U)"
  [ -n "$conflicts" ] || die "the merge failed without conflicts"
  echo
  echo "Conflicts that need a decision ($(wc -l <<<"$conflicts") files):"
  while IFS= read -r file; do
    listed="not listed in docs/UPSTREAM_CHANGES.md"
    if grep -qF "\`$file\`" docs/UPSTREAM_CHANGES.md 2>/dev/null; then
      listed="see docs/UPSTREAM_CHANGES.md"
    fi
    echo "  $file ($listed)"
  done <<<"$conflicts"
  echo
  echo "Resolve them and run 'git commit', or go back with 'git merge --abort'."
  exit 2
fi

if [ "$run_tests" = 1 ]; then
  export MOZCONFIG="${MOZCONFIG:-$PWD/browser/config/mozconfigs/pacbweb/linux64-artifact}"
  ./mach build || exit 3
  ./mach test --headless browser/components/pacbweb || exit 3
fi
echo "Merged $tag. Update docs/STATUS.md and push when ready."
