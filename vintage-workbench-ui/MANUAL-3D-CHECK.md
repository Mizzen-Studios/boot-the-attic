# Manual check before calling the room ready

This is a test checklist, not a report of completed browser tests. The local environment cannot start Chromium, so no browser screenshot or WebGL render pass is claimed.

1. Install the documented Linux dependencies, start `python3 server.py --port 8765`, and open `http://127.0.0.1:8765/room.html` on that same computer. Enter the local control token. Keep the server private.
2. Verify the room actually renders, text/controls are legible, shelf computers and project disks are reachable, and the camera is useful at desktop and narrow/touch widths. Check browser errors and performance.
3. Build the default source, enlarge the screen, focus the keyboard and type. Confirm actual DOS text appears in both the flat screen and CRT texture. Escape must release input. Switching focus to the editor must not keep typing into DOS.
4. Edit the banner, stop, rebuild and verify changed real output. Try a compiler error. Old output must not pretend the new program succeeded; stale binary download stays disabled.
5. With unsaved source, select a shelf computer and Cancel. The source and running PC must remain unchanged. Save & switch must save first; returning/loading must recover exact source. C64 and Atari must be labelled preview-only with builds disabled.
6. Test storage unavailable/full and invalid imports. No edits may be lost. Start a delayed import then edit/switch/load another document; the older result must not replace newer work.
7. Pause/resume, rapidly repeat controls, disconnect during build, reconnect and close dialogs with Escape. Sessions must be stopped/expired rather than leaked. The 2-minute limit applies while paused too.
8. Export a source JSON and reimport it. Export the verified DOS .COM and separately run it in a compatible DOS environment. Actual floppy images, emulator memory saves and physical-device testing are not included.
9. Test reduced motion, keyboard-only navigation, touch controls, screen-reader labels, orientation changes and background/resume on real browsers.

Do not submit or deploy this local trusted-code service. Broader machine execution, judge-access delivery, licensing audits and final acceptance remain separate work.
