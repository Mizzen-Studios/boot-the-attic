# Full-window fallback focus correction

Successor to `08cfe62`. The independent preview source audit found that the native
WebGL-failure disclosure summary could remain keyboard-focusable behind the opaque
full-window editor. The viewport and machine selector were already guarded.

The one-line source fix adds `webglFallback` to the same background inert snapshot.
It becomes inert when the IDE expands, including when initially hidden and later
revealed by GPU loss. Every exit restores its exact prior inert value. The visible
error itself is not hidden or discarded. Repeated exits do not overwrite restored
state; a new session captures the current state again.

The full-source and preview packages use the same canonical patch and 80-assertion
regression block. The surface suite now contains 405 assertions, covering initial
failure, later GPU loss, both prior inert states, toggle/Back/machine/Escape exits,
repeated exits and subsequent sessions. No other source behavior changed.

Fresh full aggregate: **340/340 Node tests** across 53 files, zero failures or skips.
Evidence is in `artifacts/fallback-focus/`. The source audit found
no further obscured native Tab target in this full-window state: other background
controls are hidden or inert, native dialogs are closed/top-layer, and skip links
intentionally remain reachable.

These are deterministic source/module tests and source-level focus enumeration.
Real browser keyboard traversal, mobile/WebGL rendering and assistive-technology
acceptance remain unverified. No deployment was performed by this change.
