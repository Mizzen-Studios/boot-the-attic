# DOS workspace offline verification

The focused-tests.log runs all thirteen commands in DOS-WORKSPACE.md successfully
against the expansion. Final-unit.log and final-real-worker.log rerun the new
workspace, its UI protocol and DOS lifecycle checks after the final geometry and
export-response validation. The real-worker.json is the latest full new test.

room-unit-tests.log: all 11 Node test entries pass, including 7 new workspace tests
and existing room/controller/accessibility/decoration entrypoints. The room UI
entrypoint separately reports its 142 internal cases. It also includes the new
DOM protocol test and FAT/VGA checks. licence-package.log passes all 9 tests and
387 byte-verified local source/notice links; licence-index.log is current.

regenerated/ preserves fresh output from existing real DOS/NASM/VGA/scheduler
suites. Their historical tracked evidence files were restored, not overwritten.

All execution is offline Node/WASM or protocol/static/local HTTP tests. No real
browser, mobile, audio device, download completion, live Kiro, commercial
software or physical PC verification occurred. Dependency binaries are unchanged
and existing provenance/distribution gates remain open.

## Review and fresh-checkout results

Independent review of production commit 522a6a5 found no serious correctness or
data-loss blocker. It reran new unit/UI/real-Worker checks, DOS/NASM protocol,
FAT/VGA, static page and CSP patch checks successfully. It checked media epochs,
serialized export/pause, cancellation, data-loss confirmation, buffer ownership
and async audio mute/dispose. A blanket Windows-EXE rejection sentence was
narrowed to selected entries; other files remain unmodified data.

clean-initial-host-failure.log preserves the first fresh-clone run: manifest,
unit and UI checks passed, then Node v24.22.1 aborted in native V8 JIT teardown
(`jit_page_->allocations_.erase(addr) == 1`) during the Worker probe. The unchanged
test's one retry passed (clean-worker-retry.log). No native host crash root cause
or resolution is claimed.

The test-only Node harness was then tightened to await actual Worker exit
promises between sessions, rather than merely count terminate() calls. Final
real-Worker results pass in the source tree (final-real-worker.log) and clean
clone (final-clean-tests.log); the latter also passes DOS/NASM protocol, 56 local
dependency hashes, deterministic CSP patch and licence-index checks. The clone's
production source remains exactly 522a6a5; only the final test harness was copied
in for that last run. Its generated report is retained in the log, then the clone
was restored and its complete manifest and clean Git status were rechecked.
