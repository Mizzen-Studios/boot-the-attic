# Fresh detached merge verification

Commit: `36c2c3ec0e829c922aacc9c08f9970a85d6191c5`
Checkout: `/workspace/shared/clean-mature-atari-verify`
Evidence: `/workspace/shared/clean-mature-atari-verification`

All documented offline stages passed in a fresh detached worktree:
- Before/after checkpoint manifest: 2,769 tracked files match; no omitted/deleted paths.
- Exact 65 Node entrypoints: 518 tests passed, 0 failed, cancelled, skipped or todo. WORKSPACE_TEST_NASM=1 and GAMEBOY_TEST_ROM set to the checkout's real 32,768-byte ghost-garden.gb fixture.
- Bridge/policy: 131 tests passed.
- Product routes: 3 tests passed.
- Licence package: 9 tests passed; 387 unique same-origin links fetched and byte-verified.
- Atari source/runtime package: 5 tests passed.
- Generated licence index: verified.
- DOS static: 14 unique IDs, local links, 56 dependency hashes verified.
- v86 patch: 1 test passed; upstream hash, deterministic patch, source diff and attribution verified.

Failed stages: none.
Never run: browser-only tests/Chromium; browser/GPU/IndexedDB/native-accessibility acceptance; live Kiro/account operations; deployment/publication. Prior browser socket denial was not retried. Offline results do not establish browser acceptance or full Atari compatibility.

`results.json` records exact commands, exit codes and durations. Individual stage logs are adjacent. Six test-regenerated tracked reports and six generated ATR fixtures were copied under `generated/`, with SHA-256 hashes in `generated-artifacts.json`. Only these generated tracked reports were restored and generated untracked ATR fixtures removed from the checkout. No source was changed. Final `git status --porcelain=v1 --untracked-files=all` is empty (`status-final.txt`); final checkpoint manifest passes (`manifest-after.log`).
