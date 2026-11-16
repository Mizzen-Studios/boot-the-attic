# IDE refinements · 16 November 2026

Assistant-authored implementation of Olly’s seven requests. Built on the frozen combined Kiro/NES audio candidate based on main 80a8d32ae09bc195c61dfff3cd981233181113c6, not an independent replacement for that candidate.

- Left-edge support panel resizing with pointer capture, transformed-screen scaling, keyboard arrow/Home/End support and viewport bounds. Compact mobile support views remain full width instead of adding a nonfunctional divider.
- Stable Kiro label and official mark; no Close Kiro navigation-label rewrite.
- Files/Search/Run active-state correction.
- Output last, bottom-aligned in the desktop activity rail.
- Open-book Learning icon.
- Original Second Life terminal favicon.

## Asset attribution
kiro-mark.svg is the unchanged Kiro mark retrieved from https://kiro.dev/icon.svg on 2026-11-16. Kiro is an Amazon brand; its mark identifies the integration, not ownership or endorsement. Do not relicense this trademark as an original project asset. favicon.svg and Learning icon are original inline/vector artwork.

## Verification
10 deterministic resize/static cases and 159 deterministic room integration cases (including 2 new sidebar/label regressions). These do not prove rendered layout, WebGL performance, or physical-device acceptance. Independent code review and browser acceptance remain release gates. No deployment or live Kiro contribution is claimed for this slice.
