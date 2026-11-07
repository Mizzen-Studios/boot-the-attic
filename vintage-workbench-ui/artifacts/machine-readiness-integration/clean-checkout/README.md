# Final configured-host clean-clone verification

Tested commit: c16f5cace4bb7f585ae076a406a90e19ce97d473.
Fresh no-hardlinks clone, Node 24.22.1 / V8 13.6.233.17-node.58.
Flags: --wasm-num-compilation-tasks=0 --no-wasm-tier-up.

Full 87-entrypoint aggregate: 732 passed, 0 failed, 0 skipped, 0 cancelled.
Real NASM, the Game Boy cartridge and Learning/joystick evidence generation are
enabled. All companion checks pass, including 148 bridge/policy tests. The 148-case
Room suite passes three repeated runs. Syntax checks cover 20 changed product
JavaScript modules plus the DOS test, and Python compilation passes.

All 3,245 manifest files match before and after testing. Seventeen regenerated
historical reports/ATR fixtures are retained with hashes, then their original
paths restored. Both status files are empty. Final documentation/evidence changes
do not modify the tested product code or tests.

Default host reliability remains open: the earlier clean run SIGSEGV and one
awaited-exit allocator failure are preserved elsewhere, alongside subsequent
default/isolated passes. Neither the flags nor Worker-exit drains are claimed to
fix the native host crash. This pass applies only to the executed configuration.
No browser, live Kiro, audio device, actual browser persistence/download, public
release or full-emulator compatibility claim is established.
