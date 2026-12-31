# DRM

PacBWeb can play protected video with Widevine, like Firefox. Widevine is a
closed program of Google. It is not in the packages: Firefox's own code
downloads it from Google when a site asks for it and you agree. The Maximum
profile turns DRM off.

A browser can prove to a site that it was not modified (Verified Media Path,
VMP). Google gives the certificate for that only to browser makers it has an
agreement with, and PacBWeb has none. PacBWeb does not try to get around this.
What follows from it:

- Sites that require VMP refuse to play. An error such as "your browser is not
  supported" is expected there.
- Other sites may play in low resolution. On Linux this is also the case in
  Firefox.
- A site may change this at any time without notice.

Which sites work has **not been tested** with PacBWeb, since that needs paid
accounts. Reports are welcome in the issues of this repository; the table is
filled in from them.

| Site | Result | System | PacBWeb |
| --- | --- | --- | --- |
| | | | |

A site that does not play in PacBWeb can be opened in Firefox: both can be
installed next to each other.
