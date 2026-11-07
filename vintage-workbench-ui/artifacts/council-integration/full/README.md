# Combined run evidence

The fresh full run at 0a51324 passed all 850 Node tests, all 168 Python bridge
tests and the other runtime/package/documentation checks. Its summary retains
the initial whitespace-check failure: six trailing-space blank lines in two
inherited first-success red-baseline TAP logs. This was a packaging-only issue,
not a failing product test.

The displayed affected logs have trailing whitespace removed. Their exact raw
bytes are preserved in adjacent `.raw.gz` archives, with line numbers and both
hashes in `log-normalization.json`. The initial failed whitespace output is
also preserved this way. No assertion or timeout was changed. A separate final
package recheck records the correction and verifies the final manifest.

`run_validation.py CHECKOUT OUTPUT_DIRECTORY` reproduces the configured full
run with current-checkout Python and fixture paths. Keep output outside the
checkout. Browser/device and live-Kiro acceptance are not claimed.
