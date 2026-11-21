# Atari System Reset and C64 Shift Lock

Two named Kiro Free specialists reviewed the scope in parallel against the
370dfdd checkpoint. Atari reviewed a summarized handoff, not the full files;
the integration verified the real existing `_a8_reset(0)` export separately.
The C64 specialist proposed a distinct owner in the room's existing Shift key
ownership map and a synchronized accessible toggle. Both reviews were
proposals; the project tests were run independently on Simular.

- Atari System Reset warm-starts the same core. It does not remount the
  disk or reset cumulative frame accounting. A real Node-hosted production
  browser adapter, Worker and WASM test wrote a sector through 6502 SIO,
  warm-reset, verified exact disk bytes and write permission, and received
  another frame. Timeout leaves the possibly recoverable disk in the paused
  worker rather than disposing it.
- C64 Shift Lock uses its own ShiftLeft owner; releasing the lock does not
  release another owner's Shift key. Capture cleanup releases all held keys,
  including the latch. Host Caps Lock is not bound to the emulated switch.
- Both can be activated from the projected controls and the native Machine
  tools grid. The 3D actions require a completed tap, not a held input or a
  canceled gesture. The grid gives only Shift Lock a pressed state.

Loopback Firefox with software WebGL verified the projected C64 toggle with
ordinary Shift held, the native button's accessible state, and a real Atari
3D reset followed by a rendered frame. The disk-byte assertion was a
separate Node-hosted test. No real phone, original hardware or hosted browser
interaction was tested here.
