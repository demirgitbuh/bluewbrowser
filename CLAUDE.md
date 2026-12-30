# PacBWeb

PacBWeb is a DemirArch desktop browser: a full fork of the stable Firefox release.
Read `docs/STATUS.md` first in every session, and update it at the end of every stage.

These rules take precedence over the upstream guide imported at the end of this file.

## Working rules
- Talk to the maintainer in Turkish. Code, comments and commit messages are in English.
- Priorities when goals conflict: privacy > interface > lightness > developer tools. Security is never relaxed.
- Verify every pref, policy, file and class name in this checkout before using it.
- Look for an existing Firefox feature first and extend it (vertical tabs, tab groups, split view, containers, screenshots, reader mode, backup, tab unloading).
- Never report a test as passed if it was not run. Mark anything untested on Windows as "Windows'ta denenmedi" in `docs/STATUS.md`.
- Work through the stages in order, without waiting for approval. Stop and ask only for spending money, for an account, password or key the maintainer must enter, for an irreversible action (force push, deletion), or for a technically impossible requirement. Continue unaffected work meanwhile.

## Source and branches
- Repository: `demirgitbuh/pacbweb`, a fork of `mozilla-firefox/firefox`. Remotes: `origin` is the fork, `upstream` is Mozilla.
- The default branch is `pacbweb`. Never commit to `release`.
- Base: the latest stable release tag. `scripts/update-upstream.sh` merges a new one; it never resolves conflicts on its own.
- Do not use a shallow clone for development.
- New code goes under `browser/components/pacbweb/`. Keep edits to Mozilla files small and list each one with its reason in `docs/UPSTREAM_CHANGES.md`.
- Never file bugs or submit patches to Mozilla from this repository.

## Building
- The development machine is Artix Linux (dinit, no systemd) with 8 GB RAM. Never run a full build there and never use `systemctl`.
- Local: `MOZCONFIG=browser/config/mozconfigs/pacbweb/linux64-artifact ./mach build`, then `./mach build faster` for front-end changes.
- C++, Rust and WebIDL changes only take effect in CI (`.github/workflows/build.yml`).
- Pin every GitHub Action to a commit SHA and keep workflow permissions minimal. Never use paid runners.

## Invariants
- No telemetry, Glean upload, studies, sponsored content, Sync or AI features. On-device page translation stays.
- Fission and the sandbox are always on, with no switch to turn them off.
- The User-Agent is identical to the same Firefox version.
- Keep the Firefox application ID for add-on compatibility, with a separate profile directory.
- Never put signing keys in the repository or in logs.
- Interface strings use Fluent, complete in English and Turkish.
- Treat page data as untrusted; never insert it with `innerHTML`.

# Upstream guide

@AGENTS.md
