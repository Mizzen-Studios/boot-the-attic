# Licensing scope and private release preparation

MIT is the provisional choice for original SECOND LIFE project contributions.
The root LICENSE supplies its terms. Confirm the owner's choice and rights
before a public release. This private preparation is not publication permission,
legal advice, or a declaration that every bundled dependency is cleared.

The MIT licence applies only to original project contributions and only to rights held by their contributors. Third-party components retain their own licences.

## Original work

The MIT scope covers original application UI, adapters, machine implementations,
assembly examples, bridge, build/test/support scripts, procedural visual code,
and project-authored documentation, to the extent contributors hold those rights.
Existing per-file third-party notices take precedence. AI-assisted authorship
and the preserved Kiro receipts are described in KIRO-PROVENANCE.md; this licence
does not invent human authorship or promise copyright in generated material.

## Exclusions and boundaries

- All third-party files, archives, firmware, compiler/runtime code, upstream
  sources, dependencies, embedded notices and material derived from them retain
  their original terms. In particular, src/vendor is not relicensed MIT.
- Local adaptations of third-party software retain applicable upstream terms
  and attribution, including the v86 scheduler and microevent CSP adaptations.
- Generated binaries inherit the terms of their actual inputs; a filename,
  location outside vendor, or an original wrapper does not change those terms.
- Historical test logs, screenshots, receipts and copied upstream documentation
  are evidence, not a new grant for any third-party contents shown in them.
- User-imported projects and future generated proposals are not automatically
  relicensed by this repository. Users must have rights to what they distribute.
- Names, logos and hardware trade dress are not licensed trademarks. No
  affiliation with Nintendo, Atari, Commodore, Sinclair, IBM or Kiro is implied.
- The optional proprietary Kiro CLI, account profiles and credentials are not
  part of this source package and must not be added to a release.

This bundle is **not MIT-only or permissive-only**. FreeDOS/FreeCOM are principally
GPL. The production Atari800 core and its explicitly labelled native bridge are
GPL-2.0-or-later, with permissively licensed Altirra replacement firmware.
The separate SeaBIOS and Open ROMs firmware have LGPL obligations.
Aggregate versus combined-work treatment requires a release-specific review.

## Assets

See ASSET-PROVENANCE.md for procedural visuals, generated concepts, samples and
test artifacts. The MIT grant includes original procedural code and original
sample data only to the extent rights are held. Generated concept images and
screenshots are not blanket-relicensed by the root LICENSE; review them before
external publication. Third-party fonts and firmware stay under their own terms.

## Notices and source delivery

Open `vintage-workbench-ui/src/licences.html` through the local static server.
The **Licences & source** room link opens it in another tab so current source
and emulator state are not discarded. Its local links cover every vendored file,
source archive, retained notice, component provenance and verification limit.
Byte-identical native C64, Atari and DOS CD-ROM source/build/configuration inputs are also
available through the index; their canonical originals remain under `native/`.
`src/licences/third-party.json` is the machine-readable component index.

Keep those files and corresponding-source archives alongside the browser assets.
Serving a binary in a browser is distribution even when the server does not run
the emulator. Merely linking an upstream project does not replace an applicable
source-delivery obligation. Source archives contain additional per-file terms.

## Release is still gated

See RELEASE-COMPLIANCE.md for unresolved runtime/source issues and verification.
Keep the existing repository and its history private. Historical commits include
removed AGPL/GPL implementations and original upstream binary archives. A future
authorized public release must use a separately reviewed snapshot with no `.git`
history, not change the visibility of the private backup. Do not delete private
historical evidence to make a public-release claim.

## Optional VICE C64 integration

The optional browser VICE x64sc lane is GPL-2.0-or-later software, not part of
the project's MIT-only original contribution claim. Its bridge and core adapter
carry explicit GPL notices. Vendored VICE/libretro sources, linked C/C++ runtime
source, individual notices, and build scripts accompany the binaries. Two clean
source builds reproduce the runtime; see `vintage-workbench-ui/C64-VICE-INTEGRATION.md`.
The ROM-free source archive removes upstream firmware payload directories before
compilation. This does not grant rights to user-selected firmware or game media.
Combined-distribution and prior project release gates remain open.

## Source-built DOS CD-ROM support

GCDROM is GPL-2.0-or-later, including the clearly marked local legacy IDE fallback
adaptation. Original FreeDOS package/source, modified source, exact patch, GPL
text and reproducible build inputs are shipped together. The package is labelled
2.4b although its source banner says 2.4a; this is recorded without relabelling
upstream bytes. SHSUCDX 3.09 is separately licensed under Jason Hood's zlib-style
terms with retained John H. McCoy attribution. It is not GPL or public domain.
Both drivers are assembled from retained source with pinned NASM 2.16.03.

The driver changes do not modify vendored v86. The application's original
CD-ROM write-protection integration guard is distinct from the GPL GCDROM
legacy-port change and remains within the provisional original-work MIT scope.
This distinction does not decide combined-work licensing or remove release gates.
Serve the complete `src/vendor/dos-cdrom` contents and
`src/licences/build-inputs/native/dos-cdrom` reproduction inputs alongside the
browser binaries. Keep original and altered GPL source clearly distinguished.
