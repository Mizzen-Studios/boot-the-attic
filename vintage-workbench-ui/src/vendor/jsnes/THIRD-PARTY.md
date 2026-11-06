# JSNES 2.1.0

Upstream: https://github.com/bfirsh/jsnes
Pinned source commit: cbad9f1db57dfb275b90ffa26f9c479c355d8d5c
Official npm package: https://registry.npmjs.org/jsnes/-/jsnes-2.1.0.tgz
License: Apache-2.0 (the exact upstream `LICENSE` is included).

The complete `src/` tree, `package.json`, and license are copied unchanged from
that official npm package. `UPSTREAM-README.md` is its unchanged README under a
new filename. The package has no production dependencies; its development tools
are not installed or required at runtime. No generated bundle or build tool is
used. No upstream NOTICE file exists in the npm package. The provenance manifest
records the published tarball integrity, source commit, and per-file SHA-256s.

SECOND LIFE's separate adapter/worker code in `src/emulators` is not upstream
JSNES. It limits the enabled cartridge contract to NTSC iNES 1.0 mapper 0,
converts real pixels to RGBA, and owns worker scheduling and termination.
No proprietary game, boot ROM, BIOS, Nintendo artwork, audio, or firmware is
included here. JSNES starts from emulated NES reset state.

The Apache-2.0 notice applies to this component only. The neighboring DOS stack
has separate GPL obligations. This file does not assert a license for the whole
application or resolve redistribution compatibility; review the complete bundle
before publishing. No public deployment or submission has been performed.
