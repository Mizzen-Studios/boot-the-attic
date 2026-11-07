# First clean-clone run: host failure retained

Tested source: 1a85f1198ffbf981b9a1924266d05c240c85d386, before DOS lesson Worker
lifecycle hardening. Full 87-entrypoint Node aggregate: 726 passed, one failed
entrypoint, 727 records, no skips. test_learning_expansion_dos.mjs exited with
SIGSEGV after approximately 5.5 seconds, before any of its six lesson results
were reported. This is a failed aggregate, not a pass.

An unchanged-source isolated retry passed all six DOS lessons in 33.7 seconds.
Its output is dos-lessons-isolated-retry.log. That pass does not identify or fix
the crash cause. Generated DOS lesson evidence here comes from that retry; other
generated evidence comes from the aggregate. All companion checks, 20 JavaScript
syntax files, Python compilation and three 148-case Room repeats passed.

A concrete Node test lifecycle gap was then found: terminate() promises were
awaited only at the file's end, allowing old v86 isolate teardown to overlap
new Worker starts. The later checkpoint drains those promises between sessions
and asserts no live Workers. That hardening is not proof that this SIGSEGV or the
historical DOS host crash is resolved. No production behavior was changed for it.

All 3,184 manifest paths match before and after restoring generated historical
artifacts, which are retained with their hashes. This clone ends clean. Actual
browser/device/live-Kiro and release acceptance remain open.
