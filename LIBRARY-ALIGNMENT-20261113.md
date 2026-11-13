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

Rendered verification completed on the protected preview through normal Vercel
sign-in. The desktop viewport was 1331 by 894 CSS pixels with a 340-pixel embedded
Library panel. Compact checks used 390 by 596 CSS pixels at 150% browser zoom
and 390 by 447 at 200% zoom. This is browser-width testing, not a physical phone.

Observed cartridge buttons and SVGs share exact 120 by 160 bounds. The selected
and keyboard-focus rings, rounded footer corners, captions, and long two-line
title plates render cleanly. The tested long title's scrollHeight equals its
clientHeight. Search and Filters are both 44 pixels high. No page-wide horizontal
overflow occurs at 390 pixels. Search, device filtering, selection, Close/reopen,
and Full workspace/Restore work; the editor source remains byte-for-byte unchanged.

Screenshots and the verification receipt are in
`vintage-workbench-ui/tests/artifacts/library-alignment-20261113/`.
The cloud browser reports that 3D rendering is unavailable, so this visual pass
covers the Library and flat workspace fallback, not the WebGL room. Browser
DevTools were unavailable; no device-emulation claim is made. No share URL was
created. Login protection and security overlay are unchanged.

Verified runtime commit: `65090e8a5e115bfd071d0ee6b468cb5f7cd0b1bb`.
Protected preview:
https://second-life-private-preview-az1l8pote-ols-ols4.vercel.app/room.html
Deployment: `dpl_5wogV5MNpzry5DYjVaTAkmmNpS9y` (READY).
This follow-up evidence commit changes no runtime code or deployed bytes.

Only two runtime files change: `game-library-panel.css` and
`game-library-art.mjs`. Publication preserves all 748 source paths and the 15
existing private-plan security overlay files. There is no production promotion,
public release, paid service, competition submission, or Drive action.

This partial checkout does not establish a complete clean-checkout aggregate,
hosted CI pass, physical-device or full screen-reader acceptance. The deployment
metadata identifies exact source hashes and the applicable verification limits.
