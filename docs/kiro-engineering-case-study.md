# How Kiro improved Second Life

Second Life is a browser IDE for building, playing, and learning on seven vintage systems. Here's what Kiro contributed to developing it, and how we checked the results.

## A review that changed the product

A native Kiro CLI specialist traced the C64's writable-disk recovery across the VICE engine, its worker, and the workbench controls. It noticed that selecting Chips as the **next** engine could hide **Download current D64** after a VICE failure, even though the recovery bytes were still intact. Independent reviewers reproduced the disabled control and fixed it by giving the download action and its UI the same eligibility check. The fix and regression are in [e9c1878](https://github.com/Mizzen-Studios/second-life-retro-workbench/commit/e9c18788333258a69f2b7e6f6689d1638f878da4). The regression exercises real Node Worker message transfer, with synthetic media and a substituted VICE module. It does not establish native VICE or physical-device compatibility.

## Three Kiro specialists, one baseline

On November 19 we ran three Kiro CLI sessions on Simular, each using one named native subagent, on the same frozen source revision. The runs overlapped for approximately 64 seconds. The reviewers received hash-checked source and their own narrow brief; they had no authorization to write files, use MCP, or publish changes. We brought the outputs back for review and verification. The Kiro Free portal showed 74.68→79.39 Kiroween bonus credits used across this window, an account-level change, not a per-request bill.

| Specialist | What Kiro produced | What we verified or changed |
| --- | --- | --- |
| Editor performance | An instrumented test to attribute project and dirty-state reads during typing, and to check that search and edits update immediately. | We fixed the test's dirty starting state, then used the measurement to remove repeated reads from two synchronous render paths. Project reads fell from 82 to 37 and dirty-state reads from 35 to 15 per edit in the deterministic fixture. The test rejects the original behavior and passes on the fix; all 164 room integration cases passed. These are read counts, not browser timing. |
| Atari disk recovery | Tests for malformed snapshot shape, sliced-buffer ownership, capture retry, and revision-preserving save retry. | We removed duplicated output framing, kept the original cases, and ran the selected disk and media suites: 19 passed, up from 14. These cases use synthetic inputs; no native emulator execution is claimed. |
| Judging evidence | A draft separating Kiro's C64 finding from the independently authored fix and editor optimization. | We checked attribution against the contribution and engineering logs, and incorporated the verified results here. |

## Development workflow and limits

We used [Kiro specs and steering](../.kiro/) to record requirements, implementation tasks, and boundaries, including keeping emulation local to the browser. The pinned packets and regression tests gave reviewers concrete code and acceptance criteria instead of asking for general feedback. [Development notes](../KIRO-DEVELOPMENT.md) and [provenance](../KIRO-PROVENANCE.md) distinguish genuine Kiro CLI output from local harnesses and offline CI checks. The [engineering ledger](engineering-coverage-2026-11-19.md) records deterministic property tests for Atari input boundaries and their limits. We don't present offline checks as live Kiro CI, the named subagents as other Kiro products, or claim hooks, powers, and MCP use for this pilot.

[Start here for judges](../JUDGE-START-HERE.md). The selected runs weren't a full clean-checkout test, WebGL acceptance, or physical phone testing.
