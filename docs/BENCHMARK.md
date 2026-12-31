# Benchmark

`scripts/bench/bench.py` compares PacBWeb with a Firefox of the same version. A
result more than 10 % worse than Firefox fails.

## 2026-12-31

- PacBWeb: the CI package of commit `68ea2ea` (optimized, no PGO or LTO).
- Firefox 162.0.2: the package of Artix Linux, with the policies of that
  distribution (no telemetry, AI features off).
- Intel i5-5300U, 8 GB, SSD, headless, uBlock Origin in both. The files were
  dropped from the page cache before each start; the disk cache of the drive
  itself was not.

| Median | PacBWeb | Firefox | Ratio | Runs |
| --- | --- | --- | --- | --- |
| Cold start, until the session is restored | 1389 ms | 1300 ms | 1.07 | 7 |
| Memory with 10 tabs (PSS of all processes) | 871 MB | 961 MB | 0.91 | 3 |

The starts of Firefox were between 1278 and 1670 ms, those of PacBWeb between
1367 and 1505 ms. The ten pages are synthetic ones from a local server, each
from another site. Real sites, a visible window and a computer with 4 GB have
not been measured.
