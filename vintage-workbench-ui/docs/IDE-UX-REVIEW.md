# IDE usability review

The reference is the [VS Code workbench](https://code.visualstudio.com/docs/editing/getting-started/userinterface), [debugging controls](https://code.visualstudio.com/docs/debugtest/debugging), and [source control](https://code.visualstudio.com/docs/sourcecontrol/overview). This IDE uses familiar rail, editor, panel and focus patterns while keeping its retro toolchain and adapting the workbench for touch. It does not claim VS Code feature or extension parity.

## Iterations

1. Parallel Kiro review of chrome, Files/Source Control, Debug/Inspector, and Learning/Library/Kiro. Implemented focus, breakpoint announcements and target sizing improvements. Browser checks caught a first-pass compact title layout regression, so that change was removed, not shipped.
2. Exercise 12 views at 1440×900, 320×720, 390×844 and 844×390. Use a bounded compact workbench with per-pane scrolling, a discoverable activity strip, consistent view headers and native Explorer buttons. Landscape Output had started at y=389; it moved into view without scrolling the root. No new page errors or clipped header controls were observed in the four-viewports pass.
3. Implement a mobile Output maximize/restore control using the existing window manager, focus the Library and Kiro panel heading on touch unless explicitly editing a prompt, and repair stale resize and window action fixtures. Verify that desktop mouse and keyboard paths are not altered.

Scores are specialist assessments, not proof of a WCAG conformance claim. The second pass was scored 6–8/10 across dimensions. Include browser reflow, real-device input and screen-reader evidence before calling all areas 9/10. Private Kiro/GitHub account sign-in is not exercised by local browser tests.

Final checks: Chrome's targeted axe WCAG A/AA scans reported no violations in the 24 normal desktop and portrait snapshots and 12 forced-colors snapshots. This caught and resolved an invalid tablist child, an unnamed search-results role, a keyboard-inaccessible Library snippet, and system-color contrast. The tab's visual close button stays inside the tab; keyboard and screen-reader users can press Delete on the named tab. Real browser input verified Output expand/restore and heading-first Kiro/Library touch focus, plus keyboard rail navigation in the reduced desktop layout and forced colors.

4. Compare directly against Microsoft's official workbench screenshot. Put Explorer, Search, Source Control and Run first, group the project's own tools, keep Output last, and use a dense icon rail on desktop with named controls and tooltips. On touch, retain the visible labels and target sizes. Add keyboard Quick Open (Ctrl/Cmd+P) to the existing palette. Keep the full in-editor debug controls for a debuggable source session; before that, show only startup, breakpoint and inspector actions. Local browser tests exercise fuzzy file matching, command/file palette modes and Escape focus return.

5. Use the title bar's search for both files and commands. It opens in Files mode, with a visible Commands switch for touch and keyboard users. Start a query with `>` to switch to Commands without dropping the rest of the text. Keep the dedicated shortcuts and Escape focus return. Verify keyboard movement on the actual Explorer resize handle and touch hit areas in the native browser tests.
