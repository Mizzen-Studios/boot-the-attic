# World cell trace requirements

- After a current matched NES route, offer an optional, explicit experiment for one of the 192 captured map cells. Opening the disclosure must not compile or replay.
- Show the selected canonical generated source token, its actual linker-derived ROM file offset and CPU ROM address, and the separate native RAM address/value. Never locate a cell by searching a repeated byte sequence.
- A disposable local Worker must recompile and replay the captured input. Require the input, source, cartridge and final-frame SHA-256 identities to match the existing verified route before accepting output.
- Copy each complete 192-byte map directly from the actual NES core at every checkpoint. Validate each copied snapshot against that checkpoint's native map hash and label expected and observed selected values separately.
- Reject malformed, ambiguous, unsupported, stale, cancelled, incomplete or mismatching evidence. Do not substitute predicted values for observed RAM.
- Use bounded strict data shapes, exact generated source, explicit source/debug record bindings and byte comparisons. No change to the existing v1 proof schema or ordinary compiler API.
- Keep the editor, drawing, map, recorded route, downloads and live session independent. Cancel on selection change, close, invalidation or restarted verification. No automatic restore, import trust, award, storage, telemetry or account.
- Support keyboard row/column and checkpoint selection, named controls, visible focus, status announcements and non-color map symbols.
- Describe one generated browser-emulated program only. Do not claim arbitrary assembly support, physical-hardware execution, signed authenticity, a learning grade or learning efficacy.
