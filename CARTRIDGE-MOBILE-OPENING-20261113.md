# Cartridge Club: compact mobile opening, 13 November 2026

Private follow-up to `aa9d8a514f00b3203b0dc03d954bdc4d5b2d1f00`. No paid service, production promotion, protection change or competition submission.

## Why this follow-up exists

The previous narrow review established non-overlap and functioning controls, but a stricter first-use review found that filters still occupied the initial viewport. At 390×378 effective CSS pixels, cartridge artwork started around y614. This change is specifically about immediately finding a game, not a new catalogue or copy flow.

## Kiro's design and implementation

[The genuine image-bearing Kiro request](KIRO-CARTRIDGE-MOBILE-RUN.md) received both the selected Cartridge Club concept and the actual narrow opening screenshot. Kiro authored the compact Search plus native Filters disclosure, node-moving helper, stylesheet and controller integration. Literal prompt/response, exact edits and original failing tests are preserved separately from accepted source.

At narrow dialog widths, one primary row exposes Search and Filters. Device, Type, Origin, Reset and category controls live in the expandable panel. The same controls move rather than being duplicated, retaining native labels, values and event handlers. The shelf shows the live result count, and an empty search exposes Clear filters without opening the panel. Wider layouts retain the existing filter grid and category rail.

## Reviewed integration corrections

The unchanged Kiro test proposal passed 2 of 25 cases because its fixture omitted a selector matcher. A faithful matcher and reflected native details/hidden properties repair the fixture without removing the behavioral assertions. Thirteen independent regressions cover defects found while reviewing the proposal.

The assistant made these bounded repairs, not additional claimed Kiro work:

- Move and restore the real category rail, which the proposal otherwise hid.
- Preserve last filter/result counts across setup, resizing and close/reopen. Expose the active-filter count in the summary's accessible name and the narrow result count as a live status.
- Make setup idempotent, disconnect observers on teardown, ignore stale/zero-width observations and support both ResizeObserver box shapes.
- Keep focused secondary controls visible in an open disclosure when moving to narrow layout. A rendered resize check found that preserving focus alone left a category outside the new panel clip; the corrected helper rechecks every narrow resize and uses native nearest scrolling through the panel and outer Library. This also handles gradual browser-zoom steps, which exposed a second clipping case after an activation-only repair. Preserve actual control focus on wide restore, and move removed summary/recovery focus to Search. Closing a panel with nested focus returns it to the summary.
- Use native hidden state rather than inline display writes under the existing CSP. Keep Clear at least 44px and return focus to Search after recovery. Do not count whitespace-only search as an active filter.
- Bound the filter panel's scroll area. Restore explicit styling to the moved Search input, which no longer inherits the original grid selectors; its native Search label remains accessible while its compact caption is visually hidden.

Exact candidate-to-final corrections and tested source hashes accompany the evidence. Historical raw Kiro output is immutable.

## Verification boundary

The combined affected Library/catalogue/copy/remix/room and World/native suites pass **318 tests**, no failures or skips. The final focused Library run passes 103, including 38 disclosure cases; these are subsets, not additional tests. The broad run exercises unchanged native suites as regressions, not new native-proof functionality. No new World/native-proof increment is included in this commit.

At 390×378 effective CSS pixels, first artwork starts at y201.46 instead of about y614, meeting the y230 target. The opening exposes two 120×160 cartridges. Search measures 231.27×44 and Filters 74.73×44; focus is Search, scrollTop is zero, and page width equals scrollWidth at 390. The [browser report](vintage-workbench-ui/artifacts/cartridge-mobile-opening-20261113/browser/cartridge-compact-browser-review-20261113.md) records passed disclosure, reset, repeated-open, copy and gradual-resize focus checks. Normal native-browser resizing and zoom are used. The available browser runs the supported flat fallback because WebGL initialization is unavailable. No physical-phone, separate Readable-toggle, complete screen-reader or rendered 3D certification is implied.

The normal full clean-checkout aggregate remains blocked: 3,167 unchanged baseline files are unavailable locally. Their complete remote tree entries and manifest hashes are preserved. Four test-generated historical DOS captures are excluded from this delta. Hosted CI success is not implied by local test results.

## Publication contract

The exact reviewed delta is applied to the fresh complete parent tree with an expected-head lease and no force. All remote paths, modes and Git blobs are compared to the independently computed tree afterward. Preview publication preserves prior source inputs, nine unchanged archive references and fifteen security-overlay files. Changed runtime bytes are independently hashed and uploaded. Login protection must remain enabled for all deployments; the deployment has no production target. Hosted build identity and bounded UI acceptance are checked after publication and recorded in the final bundle.
