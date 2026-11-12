Paddle Blocks
An existing DOS paddle-and-ball game with randomized blocks. Keep the ball alive, build your score and try a colour change.

Author: Mohamad Hosein Bemani; AI-assisted Second Life adaptation.
Upstream: https://github.com/mhbemani/pong-8086-asm
Pinned commit: b94679b1b85ee2f55b97e21485456e11bfbc24d5

Controls: Left/Right arrows move. Space launches. R restarts. Vintage Esc quits to DOS; ordinary Escape releases workbench focus.
Build: NASM 2.16.03 in browser FreeDOS/v86 to native .COM
Limits: One-pixel ball steps at BIOS tick rate (about 18.2 Hz), 30 hits to win, no sound or saved progress. Browser UI and physical 8086 hardware unverified. Full unassisted victory and exhaustive random-block collisions are unverified.

Try one change: Turn the cyan border magenta. A fresh native build changes exactly 499 border pixels while ready-state game geometry stays unchanged.
Replace: border_color equ 0x03
With: border_color equ 0x0D

Build & run compiles main.asm. Changing source does not replace an already running program.
Keep LICENSE.txt and LICENSING.md with copies. Later user additions have separate rights.
Source SHA-256: 73bd8989617693b5f20fe98f471e8cff63b5286c1a442e6db319d11d91a8220b
