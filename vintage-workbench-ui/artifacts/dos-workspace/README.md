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
