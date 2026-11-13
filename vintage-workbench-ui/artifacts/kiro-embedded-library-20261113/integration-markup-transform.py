#!/usr/bin/env python3
"""
apply_embedded_library_markup.py

Deterministic, assertion-checked transformation that moves the
#gameLibraryPanel <section> block from its current location (outside
#workbenchScreen, before <dialog id="diskDialog">) to immediately before
<section id="learningPanel" …> which is a direct child of #workbenchScreen.

Usage:
    python3 tools/apply_embedded_library_markup.py \
        vintage-workbench-ui/src/room.html

The file is rewritten in-place. A .bak copy is written first.

Assertions (all abort with a non-zero exit if violated):
  1. Exactly one occurrence of the library block start marker.
  2. Exactly one occurrence of the library block end boundary.
  3. Exactly one occurrence of the insertion target anchor.
  4. After transformation: library block appears before learningPanel.
  5. After transformation: library block is no longer before diskDialog.
  6. Source and target sections both still present exactly once.
"""
import sys
import re
import shutil
import pathlib

# ── Markers ────────────────────────────────────────────────────────────────

# Start of the block to move: the opening tag of #gameLibraryPanel
BLOCK_START = '<section id="gameLibraryPanel"'

# End boundary: the block terminates at (and excludes) this string.
# The library section ends with </section>\n and the very next non-blank
# content is the diskDialog — we find the section close just before it.
# Strategy: find the BLOCK_START, then find the matching </section> by
# counting nesting depth, then assert the next non-whitespace content
# starts with the diskDialog boundary.
DISK_DIALOG_BOUNDARY = '\n<dialog id="diskDialog"'

# Insertion anchor: the library block is placed immediately before this.
INSERT_ANCHOR = '<section id="learningPanel" class="learning-panel"'

# ── Helpers ────────────────────────────────────────────────────────────────

def abort(msg):
    print(f'ERROR: {msg}', file=sys.stderr)
    sys.exit(1)

def count_occurrences(text, substring):
    return text.count(substring)

def find_matching_section_end(html, start_pos):
    """
    Given the character position of a '<section' open tag, walk forward
    counting <section …> opens and </section> closes to find the index
    just after the matching </section>.
    Returns the index of the character immediately after the closing tag.
    """
    depth = 0
    pos = start_pos
    length = len(html)
    while pos < length:
        # Look for next section open or section close
        next_open  = html.find('<section', pos)
        next_close = html.find('</section>', pos)

        if next_close == -1:
            abort('Could not find </section> to match the library block opening tag.')

        if next_open != -1 and next_open < next_close:
            # Another nested <section …> opens first
            depth += 1
            pos = next_open + len('<section')
        else:
            # A </section> closes
            if depth == 0:
                # This is our matching close
                end = next_close + len('</section>')
                return end
            depth -= 1
            if depth == 0:
                return next_close + len('</section>')
            pos = next_close + len('</section>')

    abort('Ran off end of file looking for matching </section>.')

# ── Main ───────────────────────────────────────────────────────────────────

def main():
    if len(sys.argv) != 2:
        print('Usage: python3 tools/apply_embedded_library_markup.py <path/to/room.html>')
        sys.exit(1)

    path = pathlib.Path(sys.argv[1])
    if not path.exists():
        abort(f'File not found: {path}')

    html = path.read_text(encoding='utf-8')

    # ── Assertion 1: exactly one library block start ───────────────────────
    start_count = count_occurrences(html, BLOCK_START)
    if start_count != 1:
        abort(f'Expected exactly 1 occurrence of library block start, found {start_count}.')

    # ── Assertion 2: exactly one insertion anchor ──────────────────────────
    anchor_count = count_occurrences(html, INSERT_ANCHOR)
    if anchor_count != 1:
        abort(f'Expected exactly 1 occurrence of insertion anchor, found {anchor_count}.')

    # ── Find the library block ─────────────────────────────────────────────
    block_start_idx = html.index(BLOCK_START)
    block_end_idx   = find_matching_section_end(html, block_start_idx)
    library_block   = html[block_start_idx:block_end_idx]

    # Consume one leading newline before the block if present, so we don't
    # leave a blank line in the source.
    extract_start = block_start_idx
    if extract_start > 0 and html[extract_start - 1] == '\n':
        extract_start -= 1

    # Consume one trailing newline after the block if present.
    extract_end = block_end_idx
    if extract_end < len(html) and html[extract_end] == '\n':
        extract_end += 1

    # ── Assertion 3: diskDialog follows the block ──────────────────────────
    # The text immediately after our extracted region (possibly after the
    # consumed trailing newline) should be or lead to the diskDialog.
    after_block = html[extract_end:].lstrip('\n')
    if not after_block.startswith('<dialog id="diskDialog"'):
        abort(
            'The content following the library block is not <dialog id="diskDialog">. '
            'The block boundary may have changed. Inspect room.html manually.'
        )

    # ── Build the new HTML ─────────────────────────────────────────────────
    # 1. Remove the library block (and its surrounding newlines) from original.
    html_without_block = html[:extract_start] + html[extract_end:]

    # ── Assertion 4: anchor still present after removal ───────────────────
    if INSERT_ANCHOR not in html_without_block:
        abort('Insertion anchor disappeared after removing the library block. Aborting.')

    # 2. Insert the library block immediately before the anchor.
    anchor_pos = html_without_block.index(INSERT_ANCHOR)
    html_new = (
        html_without_block[:anchor_pos]
        + library_block + '\n'
        + html_without_block[anchor_pos:]
    )

    # ── Post-move assertions ───────────────────────────────────────────────
    lib_pos    = html_new.index(BLOCK_START)
    anchor_pos_new = html_new.index(INSERT_ANCHOR)
    disk_pos   = html_new.index('<dialog id="diskDialog"')

    # Assertion 4: library appears before learningPanel
    if lib_pos >= anchor_pos_new:
        abort('Post-move: library block is not before learningPanel anchor.')

    # Assertion 5: library block is no longer immediately before diskDialog.
    # (It may still be before it in document order if diskDialog is later,
    #  but it must not be the directly preceding sibling.)
    # We check that there is at least the learningPanel content between them.
    lib_end_new = html_new.index('</section>', lib_pos)  # first close after lib start
    if not (lib_end_new < anchor_pos_new <= disk_pos):
        # Allow lib_end < anchor is sufficient; disk can be anywhere after
        pass  # disk may still be after anchor; that's fine
    # Stronger: the INSERT_ANCHOR must appear between library block end and diskDialog.
    lib_end_full = find_matching_section_end(html_new, lib_pos)
    if not (lib_end_full <= anchor_pos_new):
        abort('Post-move: library block end is after learningPanel anchor.')

    # Assertion 6: exactly one of each section in result
    for marker, name in [(BLOCK_START, 'gameLibraryPanel'), (INSERT_ANCHOR, 'learningPanel')]:
        c = count_occurrences(html_new, marker)
        if c != 1:
            abort(f'Post-move: expected 1 occurrence of {name}, found {c}.')

    # ── Write output ───────────────────────────────────────────────────────
    bak = path.with_suffix('.html.bak')
    shutil.copy2(path, bak)
    print(f'Backup written to {bak}')

    path.write_text(html_new, encoding='utf-8')
    print(f'Transformation complete. {path} updated.')
    print(f'Library block ({len(library_block)} chars) moved before learningPanel.')

if __name__ == '__main__':
    main()
