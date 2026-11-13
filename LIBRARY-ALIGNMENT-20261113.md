# Embedded Library alignment repair

Base: `bcc75193de8b139191477754760f6aa2ee6318ea`, tree
`51612f139f2c8ff1832c40addd52c6ff7b661e4a`.

## Changes

- Scope cartridge button geometry to the embedded Library so IDE padding,
  borders, backgrounds and hover styles cannot shift or overflow the SVG.
- Keep selected and unselected cartridges aligned. Inset the selection ring,
  reserve shelf space for keyboard focus, and align title/system captions.
- Match Search and Filters heights, retain comfortable focus scroll margins,
  align the header and Close button, and remove browser-default figure margins.
- Inset title plates within the colored shell. Two-line small titles have enough
  height rather than clipping against the border.
- Replace overpainting square footer rectangles with exact circular shell arcs,
  at both illustration sizes. Preserve decorative artwork and its no-ID design.

These are assistant-authored integration repairs. No new Kiro request was made.
Library behavior, catalog, pinned source, copy protocol, source/runtime state,
filters, file previews and license notices are unchanged.

## Verification

127 checks pass across five suites: game Library, embedded panel, Cartridge Club,
mobile filter disclosure, and six new geometry/source-contract regressions.
The six new regressions fail against the old source. All 21 cartridges plus
fallback are checked at both artwork sizes. Source files used for the focused
tests were recovered from the exact base and verified against its manifest.

The new checks inspect declarations and SVG geometry. They are not a browser
layout engine and do not certify rendered mobile pixels. Independent review
caught and corrected the initially insufficient two-line title-plate height.

Rendered browser/mobile acceptance remains pending. A local browser could not
launch under the available socket restrictions. The normal protected candidate
URL correctly reaches Vercel login in the available browser; owner login is
needed for the remaining visual review. A share-link request was rejected and
no share link was created. Login protection and security overlay are unchanged.

Only two runtime files change: `game-library-panel.css` and
`game-library-art.mjs`. Publication preserves all 748 source paths and the 15
existing private-plan security overlay files. There is no production promotion,
public release, paid service, competition submission, or Drive action.

This partial checkout does not establish a complete clean-checkout aggregate,
hosted CI pass, physical-device or full screen-reader acceptance. The deployment
metadata identifies exact source hashes and the applicable verification limits.
