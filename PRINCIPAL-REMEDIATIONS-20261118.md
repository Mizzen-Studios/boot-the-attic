# Principal review integration, 18 November 2026
Baseline: e6c4282aa7aaf09a84933e288af22606e9c787a7.

## Implemented and independently reviewed
- CI suite runner cleans its own new process group on normal exit as well as failure, timeout and interruption. Real-process tests prove descendant termination, unrelated-process survival and interruption propagation. This is lifecycle hygiene, not hostile-process isolation.
- Local static server validates implicit index.html/index.htm symlink targets before serving them. Real HTTP regression covers both static and optional private-Kiro handlers, nested/root indexes, precedence and permitted files. This requires a local/repository symlink; no remote arbitrary-file-read claim.
- Scene native-control catalogue is cached by selected machine; live control projections and hit testing remain uncached. Three operation-count tests cover repeated frames, machine changes, deduplication and handheld controls. No measured FPS claim.
- Display-only source diff extracted to source-line-diff.mjs with explicit JSDoc contracts, preserving existing export and review/apply separation. Broad integration found and corrected the shared room UI test harness dependency after extraction.

## Independent verification
- 57 focused Node tests passed (diff, handoff, native catalogue).
- 110 broader Node test entries passed, including room scene math, room surfaces, room UI, modern IDE, consent/request handling, creation and proposal contracts. Some entries contain internal assertions; counts are not a coverage percentage.
- 63 CI runner contracts passed, including real process lifecycle cases.
- Four real-HTTP static-boundary tests passed.
- 17 Kiro setup tests passed.
- Exact current source/test dependencies were reconstructed and checked against Git blob identities. The candidate is a partial checkout, not a complete canonical Git checkout.
- Full clean-commit product gate was attempted but could not start: git rev-parse HEAD failed (exit128); gate exit2. No full native/aggregate pass, active hosted CI or full release readiness is claimed.
- Browser/WebGL/mobile acceptance, live Kiro acceptance and real-device testing are not performed by these checks.
- These changes are assistant-authored principal-review remediations. Kiro's separately recorded review is not claimed as authorship.

## Publication boundary
Protected preview preserves the complete source manifest and all 15 guard/config overlays; live Kiro stays closed. No submission, public publication or paid service activation.
