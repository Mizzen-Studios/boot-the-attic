# Independent core review

Read-only review of this worktree reproduced two real-CPU DMACTL mismatches:
clearing display-list DMA with a nonzero width silently blanked the frame, and
clearing width during a text row continued glyph RAM reads. Both are now rejected
before state changes; the exact operations have compiled-6502 negative tests.

The reviewer rechecked the corrected implementation and reported no remaining
blocking core finding. Focused core tests passed 36/36, and compiler/adapter/worker
tests passed 16/16 in that review. This is source/Node evidence, not browser or
physical-hardware certification. General compatibility remains unsupported.
