# Private toolchain validation

All commands ran locally on 2026-11-06. No browser launch, deployment, publication,
external contact, account service or paid service was used.

Final tree:
- `final-node.tap`: 216/216 tests across 47 files; 0 skipped. Includes genuine
  cc65/RGBDS/NASM compilation and supported emulator execution through Node
  bridges. `GAMEBOY_TEST_ROM` points to the retained generated test ROM.
- `bridge-tests.txt`: 131/131 Python bridge/policy tests.
- `cc65-provenance.txt`: 5/5 current-tool/runtime/source preservation tests.
- `licence-package.txt`: 9/9 tests, 357 same-origin source/notice links verified.
- `routes-static-csp.txt`: three route tests, 59 DOS dependency hashes,
  deterministic v86 CSP-patch check. Not browser or GPU testing.
- `preservation.json`: every prior vendor file compared against 172575a;
  all existing source archives retained, only two runtime binaries replaced,
  originals preserved in the separate private recovery directory.

Before promotion:
- `candidate-tests.tap`: 36/36 genuine focused compiler tests.
- `staging-all-node.tap`: first incomplete staging fixture layout, one missing
  sibling proof-source failure and one unset-ROM skip. Retained transparently.
- `staging-final-node.tap`: corrected full staging layout, 216/216 tests, 0 skips.

The pinned compiler build was repeated in three clean directories, including
sanitized environment execution; both output hashes match each time. The maps,
normalized logs and selected SDK-object hashes come from the sanitized run.
An independent review found no remaining concrete provenance overclaims after
full compiler-rt and WASI source retention and environment sanitization.
Browser launch remains denied from prior environment testing and was not retried.

Whitespace note: the unchanged official Watcom map retains CRLF, upstream
licence files retain original trailing spaces/blank lines, and the normalized
compiler log retains the actual make command's trailing space. These intentional
byte-preservation differences are excluded from the authored-file whitespace
check; notices and official map bytes must not be reformatted to silence lint.

Detached clean checkout of 25f9f97: `clean/` records 2,338 manifest entries,
216/216 Node tests, 5/5 provenance tests and 9/9 licence tests (357 links),
all passing. The final confirmation commit changes documentation/evidence only.
