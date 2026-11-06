# Javatari hardware subset for SECOND LIFE

Copyright 2015 Paulo Augusto Peccin. GNU Affero General Public License version 3. No warranty. See [license.txt](license.txt).

Upstream: https://github.com/ppeccin/javatari.js
Pinned commit: f954960ddfbd8b8645de447bc7dc7a1eda066877

This private development checkpoint includes unchanged upstream 6502 CPU, TIA, RIOT/PIA, RAM, 4 KiB cartridge, audio-generator, palette and utility sources. Every included upstream file is verified against its original Git blob SHA in upstream-index.json and its SHA-256 in provenance.json. No Atari firmware, game ROM, cartridge database, network play, launcher or upstream test ROM is included.

hardware.mjs is an unminified deterministic concatenation of those exact source files, with a local module scope. Its small wrapper binds the upstream window.performance check to globalThis so it works inside a module Worker. It contains no replacement CPU or game-specific simulation. Rebuild in the checkout with `python3 native/atari2600/build-core.py`. The script is also included in this folder as build-core.py for inspection; run its original checkout location.

Preferred source files are under src/main, listed by upstream-index.json. The unminified [hardware.mjs](hardware.mjs) is directly readable. Our integration, Worker, compiler, original sample and tests are in the surrounding SECOND LIFE checkout.

Important publication gate: AGPL-3.0 source and notice obligations apply. This isolated checkpoint does not declare the wider workbench licence-compatible or approved for public distribution. Review the combined application (including the DOS GPL components), choose an appropriate project licence with the owner, and make complete corresponding source available to recipients before distribution/deployment. No public deployment is authorized by this checkpoint.
