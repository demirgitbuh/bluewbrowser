# Changes to Mozilla files

Every edit to a file that comes from Firefox is listed here with its reason. New files are not listed.

| File | Change | Reason |
|---|---|---|
| `CLAUDE.md` | PacBWeb rules added above the import of `AGENTS.md` | Project rules for agents |
| `.github/workflows/README`, `pr-handler.yml`, `prune-try-branches.yml` | Removed | They serve Mozilla's own infrastructure; only PacBWeb workflows run here |
| `browser/moz.configure` | `MOZ_APP_VENDOR` is DemirArch, `MOZ_APP_UA_NAME` is Firefox | Separate profile directory; User-Agent identical to Firefox |
| `python/mozbuild/mozbuild/artifacts.py` | Main binaries of a Linux artifact are named after `MOZ_APP_NAME` | Local artifact builds with `--with-app-name=pacbweb` |
