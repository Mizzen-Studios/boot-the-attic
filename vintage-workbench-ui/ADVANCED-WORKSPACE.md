# Multi-file native code workspace

This isolated implementation builds on private integration `f62dd24`. The modern
monitor contains a working browser editor and the existing local compilers. It is
not embedded VS Code, Kiro IDE, a simulated operating system, a shell, or an online
AI service. It adds no editor package, remote asset, logo, or paid dependency.

## Workbench layout

- The centered Commands control uses symmetric grid columns, independently of
  the left brand and right group controls. Commands execute actual workbench
  actions. Build commands identify the build entry, not the active tab.
- Files, Search and Run are separate activity/sidebar views. Files contains the
  project and real source list. Run contains entry selection, build/runtime,
  save/export and editing controls. Search offers active-file or whole-workspace
  literal text search, real file/line/snippet results, case matching and replacement.
- Wide layouts retain source beside guide/Kiro. Compact measured monitor widths
  switch panes on the same physical display. Search/Run navigation dismisses
  compact support overlays. Readable view and native keyboard navigation remain.
- One visible **Back to room** control remains outside the editor. The old internal
  control is hidden for compatibility with the surface adapter. Escape dismisses
  editor overlays before returning to the room.
- Workbench scroll containers share a fixed scrollbar color/geometry treatment;
  the root and source corners do not change with camera/layout state. Native
  scrolling remains. This addresses inconsistent style rules, but the reported
  visual symptom has not been reproduced in a real browser here.

## Real files, tabs and editor groups

Version 1 projects still import/export losslessly. Adding a file or selecting an
entry explicitly creates version 2: stable file IDs, safe relative paths, all file
contents, build entry and active primary file. The retained `source` property
mirrors the active primary file for compatibility. Saving/exporting writes every
file; changing tabs alone does not mark source dirty. Limits are 24 files, 32 KiB
per file and 64 KiB total of ASCII source, with strict schema validation. Duplicate
case-insensitive paths, traversal, invalid IDs and malformed file arrays fail
without a partial mutation.

New, Rename and Delete are real model operations. Rename preserves identity and
content; include references must be updated manually. Delete names the actual
focused file and requires confirmation. Deleting the entry explicitly presents a
replacement entry. The last file cannot be deleted. Saved copies are unchanged
until Save. Dialogs cannot mutate a workspace that changed while they were open.

Opening/closing tabs never deletes files. Each file retains content, caret,
selection, scroll and bounded undo/redo in the current session. Tabs support arrow
keys, Home/End and Delete-to-close. Accessible tabs identify a real tab panel and
both textareas identify their current file. Closing the final primary tab leaves
an empty editor or the remaining secondary editor, rather than ghost source.

**Split** creates a second editable group. Both groups use the same immutable file
models and can edit the same or different files, while retaining independent view
positions. Compact layouts show the active group with a switch control. Closing
the split does not discard source. This is two editor groups, not separate OS
windows. Open tabs, split layout, carets and undo history are session-only; saved
projects persist all source, entry and active primary file, not editor view state.

Syntax colors are lexical presentation for each target assembly dialect, not
compiler validation or IntelliSense. Token spans use `textContent`, remain
noninteractive and hidden from assistive technology, and mirror native textarea
scroll. Plain-text files are not syntax-colored. A Syntax color toggle and a
forced-colors fallback keep native source readable. Native selection, caret, IME
and Tab-to-move-focus remain authoritative. The editor does not trap Tab.

## Search and replacement

Active-file Find navigates/selects real ranges and offers individual/All replace
with per-file undo. Whole-workspace Search includes all files, shows the first 200
results with the total count, and opens the correct file and range. Enter opens a
workspace result. Captured stale results are refreshed rather than selecting an
old offset. Changing focus between groups changes active-file search context.

Workspace Replace All validates the entire replacement before committing it and
provides a separate atomic **Undo workspace replace** until another content change.
It cannot silently erase intervening edits. Per-file undo remains available.
Search, commands, Run and support pane Escape handling precedes room navigation.

## Explicit build contract

Build & run always starts at the selected entry file, regardless of active tab or
focused editor group. Supported text includes are full-line double-quoted literal
workspace directives: `%include "lib/file.inc"` for NASM/DOS,
`.include "lib/file.inc"` for ca65 targets, and `INCLUDE "lib/file.inc"` for Game Boy
and the Spectrum subset. Resolution checks the including file's directory, then
the workspace root, case-insensitively. It never reads a host file or an arbitrary
URL. Missing files, traversal, cycles and expanded source over 32 KiB fail with
file/line context before assembly.

This is explicit textual include expansion, not a full project linker or a
compiler virtual filesystem. Expansion happens before assembler conditionals,
including includes within skipped branches. Every include must therefore exist.
There is no INCBIN/binary asset import, arbitrary OS include, macro-generated
include name, cross-target linking or package manager. Unsupported file directives
are rejected rather than passed through to a compiler guest filesystem.

The DOS compiler also applies this check to direct single-source calls before
fetching assets or starting its disposable guest. Ordinary NASM parameter macros,
`%define`, arithmetic `%assign` and `%rep` remain supported. Token concatenation,
macro indirection, string-to-token conversion, aliases and inline preprocessor
functions are deliberately rejected because they can synthesize hidden file
directives. This is a bounded supported source language, not a security sandbox
for arbitrary NASM metaprogramming.

The actual expanded source goes through the existing real target assembler and
runtime. Build evidence records entry, included-file identities, source/dependency
SHA-256 and mapped diagnostics. Editing an included file during compilation marks
the artifact stale; opening another tab or editing a non-included note does not.
Saved, compiled and currently running remain separate states. Exporting an older
binary stays explicitly labelled as from previous source.

Kiro remains optional own-account local scaffolding. A proposal replaces only the
explicitly identified context file; other source files are not sent as context.
Project, file identity, revision, navigation and approval guards prevent applying a
response to another tab or reviving an old proposal after switching away/back.
Apply/build/run identifies both the replacement target and the build entry. The
First creation guide reads and edits the entry file. Automatic examples never
overwrite a multi-file workspace; explicit example replacement is confirmed.

## Verification and remaining gates

Fresh final aggregate: **327/327 Node tests** in 52 files, **131/131 bridge/policy
tests**, 3 route tests and 9 licence tests covering 326 local links. Scene and
surface regressions contain 25,423 and 159 assertions. Independent source-level
UX review found no remaining concrete blocker. See `artifacts/advanced-workspace/`
for deterministic integration and actual compiler/runtime results. New suites cover schemas/persistence, includes and all
seven real compilers, workspace UI/state, split Kiro guards and guide compatibility.
These are Node-hosted module tests and real assembler/CPU evidence, not a browser.

A real browser was unavailable for this task. Browser rendering, monitor projection
of interactive target sizes, native scrollbar appearance while zooming, touch
editing at 390×844/844×390, visual viewport with an open keyboard, IME, platform
native undo, high contrast and screen-reader acceptance still require manual QA.
No screenshot, real Kiro login/chat, deployed preview or mobile acceptance is
claimed. No deployment, public release or new model spend was performed.

Design references, not copied assets:
- https://code.visualstudio.com/docs/editing/getting-started/userinterface
- https://code.visualstudio.com/docs/editing/codebasics
- https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
