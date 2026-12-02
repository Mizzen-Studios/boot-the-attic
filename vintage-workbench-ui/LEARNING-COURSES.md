# Seven practical learning paths

The modern PC's Learning panel has 47 optional local challenges: Game Boy 6,
DOS PC 9, NES 6, Commodore 64 6, Atari 800 6, Atari 2600 7, ZX Spectrum 7.
No account, remote tutor or commercial software is needed.
These are bounded source experiments against the implemented native toolchains,
not claims of complete historical-machine compatibility.

## How to use a path

1. Open Learning and choose a path. This does not change your running machine.
2. Choose the requested machine explicitly, preserving the normal save/cancel guards.
3. Save experiments you want to keep, then explicitly open the original lesson example.
4. Predict, run the original, edit the specified source, rebuild and compare.
5. Inspect the build evidence and answer the explanation question.
6. Save completion explicitly if wanted; save/export source separately.

Every lesson starts from the original example. Carrying a previous lesson's edit
into the next one is useful free experimentation, but does not match that lesson's
bounded source check. You may choose any challenge without finishing earlier ones.

## Portable goals

Three goals each name one existing lesson on all seven machines, so the same
outcome can be tried on any computer. A goal only chooses which existing lesson
to open. Lesson IDs, revisions and saved-completion records are unchanged, and a
computer with no honest match would be left as a gap rather than given a near
match. Every goal currently covers all seven machines. Goal data is local catalog
data: it needs no account, sign-in or Kiro connection.

| Goal | Game Boy | DOS PC | NES | Commodore 64 | Atari 800 | Atari 2600 | ZX Spectrum |
|---|---|---|---|---|---|---|---|
| Move a character | Move a ghost with a number | Move a character across the text screen | Place the lantern on the stage | Position a VIC-II sprite | Move a beacon by one byte column | Place the lantern before drawing | Address a different attribute row |
| Change a colour | Decode four shades in one byte | Change a text colour | Choose a PPU palette colour | Write a VIC-II background | Change a GTIA beacon colour | Colour a scanline-driven garden | Colour one attribute cell |
| Stop at a wall | Give the ghost a right wall | Stop the @ at a new wall | Move the right-hand fence | Stop the firefly at a new wall | Constrain the beacon movement | Stop the lantern at a new limit | Move the square's wall |

Machine notes:

- Move a character, ZX Spectrum: The Spectrum square moves in whole 8-pixel attribute cells, not single pixels.
- Change a colour, Game Boy: The Game Boy shows four shades, and this palette edit appears after pressing Z.
- Change a colour, DOS PC: The DOS PC changes only the text foreground. The background stays blue.
- Stop at a wall, Atari 2600: The Atari 2600 draws no wall here. The lantern stops moving at the new limit.

## Game Boy

### 1. Move a ghost with a number

First steps · about 8 minutes · Coordinates & constants

A constant gives a number a name. Ghost Garden copies START_X into sprite memory when the cartridge starts. The Game Boy stores sprite X as screen X + 8, so an OAM X of 80 appears at screen X 72.

**Try it:** Change only START_X from 80 to 96. Leave START_Y and the rest of the source alone. Rebuild to put the changed number into a new cartridge.

**Compare:** Compare before pressing the arrows. The ghost should start 16 pixels farther right at the same height. Z (A) changes the palette; Escape releases keyboard capture.

**Keep exploring:** Try START_Y next. Predict what changing 72 to 88 will do before rebuilding.

### 2. Read the other coordinate

First steps · about 8 minutes · Coordinate systems

A sprite has separate X and Y coordinates. Game Boy OAM stores screen Y plus 16, so START_Y 72 puts the top of the ghost at screen row 56.

**Try it:** Reload the original example, run it, then change only START_Y from 72 to 88. Leave START_X at 80. Each challenge starts from the original, not the previous edit.

**Compare:** Compare before pressing directions: the top should move from row 56 to row 72, while the horizontal position stays the same.

**Keep exploring:** Outside the exact lesson check, choose a new pair of X and Y values and write down both predicted screen coordinates before running.

### 3. Decode four shades in one byte

Next steps · about 12 minutes · Two-bit fields

The DMG background palette packs four two-bit shade choices into one byte. %11111111 maps all four colour indices to the darkest shade. The sprite has its own palette register.

**Try it:** Change only PALETTE_ALTERNATE from %00011011 to %11111111. Keep PALETTE_NORMAL unchanged so the original and changed cartridges start alike.

**Compare:** Run each build and press Z once. The edited background should lose its pattern in one dark shade; the ghost keeps its separate sprite shades. Release and press again to return to the original background.

**Keep exploring:** Try %00000000 freely, then decode %11100100 as four two-bit fields, starting at the rightmost pair.

### 4. Carve a gap in the ghost crown

Next steps · about 15 minutes · Planar tile graphics

A Game Boy tile is 8 by 8 pixels and uses two bytes per row. Matching set bits in both planes make colour index 3; zero in both planes gives transparent sprite pixels. $3C is 00111100; $24 is 00100100.

**Try it:** In TileData, change the first pair $3C,$3C to $24,$24. Preserve the other pairs and both DB lines. This clears the two middle pixels of the first ghost row.

**Compare:** Compare the crown: a two-pixel gap appears in the middle of its top row. The rest of the ghost, its position and the garden should match.

**Keep exploring:** Sketch an eight-row ghost on paper, convert each row to two plane bytes, and build your own art as a separate free experiment.

### 5. Give the ghost a right wall

Practice · about 15 minutes · Comparisons & branches

The input routine reads wGhostX, compares it with a limit and skips INC when the value is already at or above that limit. A comparison changes flags, not the coordinate itself.

**Try it:** In ReadInput under the right-button branch, change CP 160 to CP 120. Keep JR NC, .notRight and the increment unchanged.

**Compare:** Hold Right until the ghost stops in each build. The changed ghost stops 40 pixels earlier. Release, move left, then approach the wall again to check it is a bound, not a one-time stop.

**Keep exploring:** In free work, design a smaller rectangular play area by changing all four bounds. Keep the initial position inside it and test each corner.

### 6. Give your constants a home

Practice · about 15 minutes · Entry files & includes

The build starts at one entry file. A text include inserts another project file before assembly. Tabs are views: the selected tab is not automatically the build entry.

**Try it:** In Files, create config.inc. Move the complete DEF START_X line from the entry into it, change 80 to 96, and replace that line in the entry with INCLUDE "config.inc". Keep config.inc next to the entry file. In Run, keep the original .ASM as the build entry. Preserve the copied line’s spacing and comment for the exact-source check.

**Compare:** The ghost should start 16 pixels right of the original. In Build evidence, confirm at least two captured source dependencies and the correct .ASM entry.

**Keep exploring:** Try a nested lib/config.inc and adjust the include path. Then deliberately misspell it, build, read the diagnostic and repair it.

## DOS PC

### 1. Print your own DOS banner

First steps · about 8 minutes · Strings & system calls

This 16-bit NASM program uses DOS interrupt 21h. Function 09h prints a string at DS:DX until a dollar sign. The bytes 13 and 10 add a carriage return and a line feed.

**Try it:** In the banner, replace SECOND LIFE / BROWSER-BUILT DOS with MY FIRST / BROWSER-BUILT DOS. Preserve the quotes, commas, numbers and final dollar sign.

**Compare:** Read the first line, then focus the DOS keyboard and type A (Shift + A). The program should still report ASCII 0x41. Use Escape to release keyboard capture.

**Keep exploring:** Try a different short banner and investigate why printing $ inside it stops that function early.

### 2. Separate reports with a blank line

First steps · about 10 minutes · Control bytes & terminal layout

The output helper prints a dollar-terminated byte string. Carriage return (13) moves to the left of the line; line feed (10) advances vertically. A second pair creates a blank line before the next prompt.

**Try it:** In newline:, change DB 13,10,"> $" to DB 13,10,13,10,"> $". Do not change the banner or the final dollar terminator.

**Compare:** Type two ordinary letters. The reports should retain the same ASCII values, but each next prompt is separated by an extra blank line.

**Keep exploring:** In free work remove only the carriage return and inspect the resulting cursor position. Restore it before continuing; different output devices may handle line feeds differently.

### 3. Move a character across the text screen

First steps · about 8 minutes · Text coordinates & BIOS calls

BIOS text mode 3 is a grid of 80 columns by 25 rows. Coordinates start at zero: column 0 is the left edge and row 0 is the top. This 16-bit NASM program sets the cursor with INT 10h function 02h (DH is the row, DL is the column), then draws a character with function 09h. START_X supplies the column for the @ character. A fixed ^ marker sits one row lower at column 20.

**Try it:** Change only START_X from 20 to 36. Keep the spacing, and leave START_Y, MARK_X and the rest of the source alone. Rebuild so the new column goes into a new .COM program.

**Compare:** Compare the bright yellow @ on red with the cyan ^ marker. Before the edit they share column 20. After the rebuild the ^ stays put and the @ is 16 columns to its right, still one row above. The program waits for a key and ignores it. Escape releases keyboard capture.

**Keep exploring:** Try START_Y next and predict how many rows the @ will move. Then find the largest column that still fits and explain why column 80 would not.

### 4. Change a text colour

First steps · about 8 minutes · Text attributes & colour

In BIOS text mode 3 each character cell has one attribute byte. With VGA default attributes, the low four bits pick one of 16 foreground colours, the next three pick one of 8 background colours (0 to 7), and bit 7 is blink. This program draws an @ on blue background 1 with FG_COLOUR. A ^ marker below stays yellow.

**Try it:** Change only FG_COLOUR from 14 to 12. Leave BG_COLOUR, the positions and MARK_FG alone, then rebuild.

**Compare:** Compare the @ with the ^ marker. Both start yellow. After the rebuild the @ is light red, with the same shape, place and blue background. The ^ stays yellow. Escape releases keyboard capture.

**Keep exploring:** Try 10 or 15 and predict the colour first. Then set FG_COLOUR equal to BG_COLOUR in free work and explain why the @ disappears.

### 5. Read a key without echoing it

Next steps · about 12 minutes · DOS function contracts

INT 21h selects a DOS service with AH. Function 01h waits for and echoes a character; function 08h reads without echo. Both return the character byte in AL for this simple test.

**Try it:** At again:, change MOV AH,1 to MOV AH,8. Keep the later MOV AH,9 string calls and MOV AH,2 character calls unchanged.

**Compare:** Focus DOS keyboard and type Shift+A in each build. The changed input call does not echo the A, but the reporting code still prints 0x41. Escape releases keyboard capture.

**Keep exploring:** Compare input echo with the later output calls. Describe why no-echo input alone is not enough to make a secure password feature.

### 6. Print hexadecimal a through f

Next steps · about 15 minutes · ASCII offsets & branches

The nibble routine masks to 0–15. Values 0–9 skip the extra offset and later add ASCII zero. Values 10–15 need an extra offset before that final addition to become letters.

**Try it:** Change ADD AL,7 immediately before digit: to ADD AL,39. Leave ADD AL,'0' and JBE digit unchanged.

**Compare:** Type ? (Shift+/ on a US layout) and compare 0x3F with 0x3f. Type uppercase A too: its 0x41 has no letter digit and should stay the same.

**Keep exploring:** Write out the conversions for 9, 10 and 15 in free work. Then inspect how SHR by four selects the high nibble before the first call.

### 7. Explore an ASCII case bit

Practice · about 15 minutes · Bitwise OR & input domain

ASCII uppercase A–Z and lowercase a–z differ by bit $20. OR sets that bit. It is a useful bit experiment, but it is not a general text case converter for punctuation or non-ASCII input.

**Try it:** Insert OR BL,0x20 immediately after MOV BL,AL. Leave the input call, echo and hexadecimal formatting unchanged. Test ordinary ASCII letters only first.

**Compare:** Type Shift+A: DOS echoes A, then the changed program reports transformed byte 0x61. Type lowercase a: it also reports 0x61. This is deliberately a transformed-byte report, not the untouched input code.

**Keep exploring:** In free work add range checks for A and Z before OR. Test A, Z, a, 0 and @, and update the printed label to describe the transformation.

### 8. Let a key end the input loop

Practice · about 20 minutes · Conditional flow & DOS exit

KEYPROOF loops forever until the workbench stops it. A COM program can instead return to DOS with INT 21h function 4Ch. An explicit conditional branch can choose when to exit.

**Try it:** After the input INT 21h, insert CMP AL,113 and JE exit_program before MOV BL,AL. After JMP again and before nibble:, insert exit_program:, MOV AX,0x4c00 and INT 0x21. Use the same four-space instruction indentation. Decimal 113 is lowercase q; do not change other lines.

**Compare:** Type A first and verify normal reporting. Then type lowercase q: it is echoed by function 01h but should not produce a new ASCII report. The program exits to the guest DOS runner/shell; the emulator itself may remain running. Use Stop before rebuilding.

**Keep exploring:** In free work choose another quit key or a nonzero exit code. Explain the difference between returning a guest program to DOS and stopping the emulator.

### 9. Stop the @ at a new wall

Practice · about 15 minutes · Text columns & comparisons

BIOS text mode 3 has 80 columns, numbered from 0. The @ starts fixed at column 20, row 10; the wall is drawn at column WALL_X+1 (49 now), and a Right move is checked against WALL_X.

**Try it:** Change WALL_X from 48 to 36, then rebuild.

**Compare:** Before moving, the @ is at column 20, row 10 in both builds. The wall is at column 49 originally and 37 now. Press or tap Right repeatedly until the @ stops, then Left, then Right again: it stops at the same wall.

**Keep exploring:** Try a wall at 30 and predict its column before you rebuild. Then explain what should happen if WALL_X were smaller than the start column 20.

## NES

### 1. Choose a PPU palette colour

First steps · about 8 minutes · Hardware palettes

The NES PPU uses palette indices rather than RGB colour values. Lantern Patrol copies PALETTE_NORMAL into its palette state and writes that value into PPU palette memory.

**Try it:** Change PALETTE_NORMAL from $21 to $16. The dollar prefix means hexadecimal in ca65.

**Compare:** Compare the initial palette before touching Z (A). The changed starting palette should match the example’s alternate palette. Arrows still move the character.

**Keep exploring:** Compare $21 and $16 with A-button toggling in the original. Explore other safe palette values after finishing.

### 2. Place the lantern on the stage

First steps · about 8 minutes · Sprite OAM coordinates

Lantern Patrol stores the first sprite as four OAM bytes: Y, tile, attributes and X. START_X becomes oam+3, then the NMI routine transfers the OAM page to the PPU.

**Try it:** Change START_X from 112 to 144. Leave START_Y and the second sparkle sprite untouched.

**Compare:** Before pressing directions, compare the lantern. It moves 32 pixels right, while the separate sparkle at X 184 stays in place.

**Keep exploring:** Trace START_Y into oam and explain why the sample also stores a second four-byte sprite record at oam+4.

### 3. Swap a sprite without moving it

Next steps · about 12 minutes · Tile indices & indirection

A sprite record contains a tile number, not its pixels. Tile 2 is the lantern and tile 3 is the sparkle in the cartridge CHR data. Changing the index reuses existing art.

**Try it:** In Reset, replace LDA #2 immediately before STA oam+1 with LDA #3. Keep the separate second sprite and the CHARS bytes unchanged.

**Compare:** The first sprite should use the four-point sparkle shape. Move it with arrows and confirm the stationary sparkle still remains at its original location.

**Keep exploring:** Try tile 0 outside the checked lesson. Explain why the object can still have coordinates even when its selected tile is blank.

### 4. Draw a new star row

Next steps · about 15 minutes · CHR bitplanes

NES CHR tiles hold eight low-plane rows followed by eight high-plane rows. Tile 1 repeats across the background. Its row $10 has one set bit; $38 has three adjacent set bits.

**Try it:** In CHARS under Tile 1, change the second byte of its first .byte line from $10 to $38. Keep the following all-zero high-plane row unchanged.

**Compare:** Look for a three-pixel horizontal mark where there was one dot in each repeated tile. The separate lower dot and the sprite artwork should remain unchanged.

**Keep exploring:** Make your own 8 by 8 repeating tile in free work, then compare editing its data with choosing a different nametable tile index.

### 5. Move the right-hand fence

Practice · about 15 minutes · Unsigned compare & carry

CMP sets carry when an unsigned value is at least the operand. The right-movement branch uses BCS to avoid incrementing X at its maximum.

**Try it:** Under the Right input check, change CMP #240 to CMP #176. Keep BCS NotRight and INC oam+3 as they are.

**Compare:** Hold Right to reach the boundary in both builds. The edited sprite stops 64 pixels earlier. Move left and right again to test the same limit.

**Keep exploring:** Use free work to make a rectangular movement area. Check equality at each edge as well as movement away from it.

### 6. Flip a sprite with a flag

Practice · about 18 minutes · OAM attribute bits

The third byte of an NES sprite record contains palette, priority and flip flags. Bit 6 requests a horizontal flip. The stationary sparkle is asymmetric, so mirroring it has a visible effect.

**Try it:** For the second sprite in Reset, change LDA #0 before STA oam+6 to LDA #$40. Do not change the first sprite attributes at oam+2.

**Compare:** Compare the stationary sparkle near the right side. Its long horizontal arm and narrow vertical stem should mirror within the same 8-pixel tile; the moving lantern remains unchanged.

**Keep exploring:** In free work compare bit 7 ($80) for vertical flipping, then combine both flags with $C0. Keep the palette bits unchanged.

## Commodore 64

### 1. Write a VIC-II background

First steps · about 8 minutes · Memory-mapped registers

A memory-mapped hardware register looks like a memory address to the CPU. In this demo, LDA #BACKGROUND_NORMAL loads a colour number, then STA $D021 writes the VIC-II background register.

**Try it:** Change BACKGROUND_NORMAL from 0 to 6. Keep the register address $D021 unchanged.

**Compare:** Compare the initial black background with the new blue background. Arrows move the firefly; Space is joystick-port-2 fire.

**Keep exploring:** Find $D020 and compare border colour with background colour. Keep exploratory edits separate from the lesson checks.

### 2. Position a VIC-II sprite

First steps · about 8 minutes · Sprite coordinate registers

Firefly Field writes START_X to $D000, the low eight bits of sprite 0 X. The sample clears $D010, so the extra horizontal coordinate bit is zero.

**Try it:** Change START_X from 160 to 192, leaving START_Y and all register addresses alone. Use joystick port 2 for this sample.

**Compare:** Compare before using the joystick: the firefly shifts right, while the title and repeated stars stay fixed. Check arrows still move it.

**Keep exploring:** Trace $D001 and START_Y, then explain why changing the border size in a web page would not change these hardware coordinates.

### 3. Make fire select a new glow

Next steps · about 12 minutes · Input edges & state

The sample remembers previous_fire and toggles palette_on only for a new joystick fire press. BACKGROUND_GLOW is used only when that state is on.

**Try it:** Change BACKGROUND_GLOW from 6 to 2. Keep BACKGROUND_NORMAL at 0. Select joystick port 2 and use Space for fire.

**Compare:** The starting background remains black. Press and release Space: the changed build becomes red instead of blue. A second fresh press returns it to black. Holding fire should not rapidly flash.

**Keep exploring:** Read EOR #1 and explain how it toggles palette_on between 0 and 1. Test holding, releasing and pressing again.

### 4. Edit one character used everywhere

Next steps · about 15 minutes · Character RAM & reuse

The sample copies its own character bytes into RAM at $2000. Screen cells contain character indices, while colour RAM stores colours. Character 9 is the repeated star pattern.

**Try it:** In Characters, change the star-field row $10 to $38. Keep the other seven rows, the title character bytes and the sprite data unchanged.

**Compare:** The one-pixel star mark becomes a three-pixel mark across the garden. The title and firefly should keep their shapes.

**Keep exploring:** Design another eight-byte tile in free work. Compare changing the character bytes with changing colour RAM at $D800.

### 5. Stop the firefly at a new wall

Practice · about 15 minutes · Active-low input & branches

Joystick bits at $DC00 are active-low: a pressed direction clears its bit. After detecting Right, the sample compares the sprite X register with a bound.

**Try it:** In the Right branch, change CMP #232 to CMP #200. Keep the input mask, BCS and INC $D000 unchanged.

**Compare:** Hold Right until the firefly stops. The edited bound is 32 pixels earlier; moving away and returning should reach the same wall.

**Keep exploring:** In free work, change the other bounds and test corners. Explain both the input branch and the carry branch without treating them as the same test.

### 6. Give the firefly wider antennae

Practice · about 18 minutes · Packed sprite rows

A single-colour C64 sprite is 24 pixels wide and 21 rows high. Each row occupies three bytes. The 64th byte is padding for the sprite pointer layout.

**Try it:** In Firefly, change the middle byte of the second three-byte row from $18 to $3c. Keep all 64 bytes present and leave the pointer at $07F8 unchanged.

**Compare:** Compare the firefly near its top: the two filled bits in that row become four. Position, colour and all other rows should match.

**Keep exploring:** Sketch a new 24 by 21 sprite and preserve the padding byte. Save the editable project as well as the native PRG.

## Atari 800

### 1. Change a GTIA beacon colour

First steps · about 8 minutes · Immediate values & hardware

Beacon Pond writes its own ANTIC display list and GTIA colour registers. The # prefix means an immediate number: LDA #$2E loads the value $2E, rather than reading from address $002E.

**Try it:** Find normal_color: in the frame loop. Change the LDA #$2e immediately below it to LDA #$46. Leave the startup colour and STA $d018 intact. The loop refreshes this register each frame.

**Compare:** Compare the steady beacon colour before firing. In joystick mode, arrows move and Space temporarily changes colours; release it to return to your edited value. No ATR disk is needed for this native .XEX lesson.

**Keep exploring:** Compare colour values with the same hue and different luminance. Keep a note of what you observe rather than assuming an exact RGB value.

### 2. Move a beacon by one byte column

First steps · about 10 minutes · Packed pixel coordinates

Beacon Pond uses ANTIC mode E: one byte packs four two-bit pixels across. Its xpos is a byte-column index, not a single-pixel X coordinate. The locate routine adds it to a row address.

**Try it:** Change only the startup LDA #20 before STA xpos to LDA #24. Use the block followed by JSR locate, not the similar Enter-reset block later.

**Compare:** The beacon starts 16 mode-E pixels to the right. In joystick mode, press Enter: the unchanged recenter block returns it to the original column 20.

**Keep exploring:** In free work change both assignments to a shared named constant, then verify startup and recenter agree.

### 3. Distinguish background from playfield

Next steps · about 12 minutes · GTIA colour roles

GTIA has separate colour registers for the background and playfield pixel values. $D01A is the background; the beacon uses the playfield colour at $D018.

**Try it:** Change LDA #$82 before STA $D01A to LDA #$02. Leave the ripple colours and the normal_color block alone.

**Compare:** The dark background changes to a low-luminance neutral shade. Ripples and beacon keep their playfield colours. Move the beacon to check the cleared old position returns to the new background.

**Keep exploring:** Compare codes with the same hue and different luminance in free work, keeping a record of observed rather than assumed colours.

### 4. Interleave two ripple colours

Next steps · about 15 minutes · Two-bit pixel packing

Each mode-E byte has four two-bit pixels. $55 is 01 01 01 01, while $66 is 01 10 01 10. The sample fills two ripple memory ranges with that byte.

**Try it:** Under ripples:, change LDA #$55 to LDA #$66. Keep the stores to $4200,X and $5200,X and the separate $AA fill unchanged.

**Compare:** Look for alternating colour columns in the formerly single-colour ripple bands. The $AA bands and the beacon should stay unchanged.

**Keep exploring:** Predict $99 and $AA in free work, then compare them. Do not change display-list addresses or assume display RAM is one contiguous 8 KiB image.

### 5. Constrain the beacon movement

Practice · about 15 minutes · Grid bounds & equality

The beacon advances one byte-column per right input, and the sample stops at column 39. This branch uses equality, unlike the unsigned greater-or-equal bounds in some other examples.

**Try it:** Change CMP #39 before BEQ up to CMP #28. Keep the original startup column 20 and recenter column 20, both below the new wall.

**Compare:** In joystick mode, hold Right. The beacon stops 11 byte columns, or 44 mode-E pixels, earlier than the original. Move left, recenter and approach the wall again.

**Keep exploring:** In free work replace the equality branch with an appropriate unsigned bound check, then test an initial value above the wall as well as one below it.

### 6. Pack a half-width beacon

Practice · about 18 minutes · Pixel masks & indirect stores

The locate routine calculates a display-memory address in a two-byte pointer. STA (pointer),Y writes through it. $FF is four pixels of index 3; $F0 keeps two index-3 pixels and two zero pixels.

**Try it:** In the drawing block after JSR locate, change LDA #$FF to LDA #$F0 before STA (pointer),Y. Keep the earlier zero store that erases the old position.

**Compare:** Compare the small beacon: only the left half of its four-pixel group remains lit. Move in all directions and verify old positions still clear.

**Keep exploring:** Try $0F and $CC in free work. Explain why a masked byte pattern is different from moving the pointer by one byte.

## Atari 2600

### 1. Colour a scanline-driven garden

First steps · about 8 minutes · TIA & frame timing

Unlike tile-based consoles, the Atari 2600 TIA is driven as the picture is drawn. Signal Garden carefully times scanlines. A colour constant is a safe first edit because it does not add instructions to the timed drawing loop.

**Try it:** Change GARDEN_COLOR from $C4 to $84. Do not insert instructions into the scanline loop.

**Compare:** Compare the initial garden colour without pressing Space. Arrows still move the lantern; Enter resets. This lane is NTSC, unbanked 4 KiB homebrew.

**Keep exploring:** Read the writes to WSYNC and explain why the program uses them before changing timing-sensitive code.

### 2. Place the lantern before drawing

First steps · about 10 minutes · Positioning & coarse timing

The TIA has no ordinary sprite X register. Signal Garden computes coarse positioning and fine motion from xpos before the visible lines. START_X feeds that routine.

**Try it:** Change START_X from 64 to 80. Leave the subtraction loop, HMP0, RESP0, HMOVE and visible drawing code unchanged.

**Compare:** Compare the starting lantern horizontally, then check arrows still move it. Enter resets to the edited starting position. Keep timing code untouched.

**Keep exploring:** Read Coarse and the fine-motion shifts in free work. Write down which operations affect CPU cycles before attempting a timing change.

### 3. Choose where the kernel draws

Next steps · about 12 minutes · Scanline index & subtraction

The visible kernel subtracts ypos from the current scanline. Only differences 0 through 7 index the eight-byte Lantern bitmap. Other lines draw zero.

**Try it:** Change START_Y from 88 to 104. Do not alter CMP #8, the 192-line loop or the bitmap length.

**Compare:** Compare vertical placement before pressing directions. The lantern should appear 16 native scanlines lower, with the same eight-row shape and stable frame height.

**Keep exploring:** In free work predict which scanlines draw for START_Y 120. Check the first and last selected bitmap rows.

### 4. Change a mirrored playfield

Next steps · about 15 minutes · TIA bit patterns

TIA playfield registers provide a low-resolution 20-bit half-screen pattern. CTRLPF bit 0 in this example mirrors that pattern on the right half. PF0, PF1 and PF2 cover different parts.

**Try it:** Change LDA #$81 before STA PF1 to LDA #$FF. Keep PF0, PF2 and CTRLPF unchanged. Both instructions retain the same length and cycle cost.

**Compare:** Compare the playfield columns: the PF1-controlled region fills in on both mirrored halves. The moving lantern artwork and garden colour should be unchanged.

**Keep exploring:** Sketch the twenty playfield bits and predict a new pattern. Keep changes to data/immediate operands until you understand kernel timing.

### 5. Carve a lantern crown

Practice · about 15 minutes · One-bit sprite rows

Each Lantern byte is an eight-pixel player row. A set bit draws the player colour, and a clear bit leaves the background or playfield visible. The kernel reads one byte per selected row.

**Try it:** Change the first Lantern byte from %00111100 to %01111110. Keep all eight bitmap bytes and the scanline loop unchanged.

**Compare:** Compare the top row of the lantern: it grows from four filled pixels to six. Other rows, starting position and frame structure should stay the same.

**Keep exploring:** Make an eight-row icon in free work and preserve its row count. Save the source alongside the exported 4 KiB A26 cartridge.

### 6. Choose which colour bit toggles

Practice · about 18 minutes · Exclusive OR & input edges

Signal Garden changes its stored background colour with EOR when fire is newly pressed. XOR flips selected bits: applying the same mask twice restores the starting value.

**Try it:** In Fire, change EOR #$20 to EOR #$40. Keep GARDEN_COLOR at $C4 and preserve the fireHeld checks and all timing-sensitive code.

**Compare:** The original and edited builds start with the same garden. Press and release Space once to compare the changed hue; a second fresh press restores the initial colour. Holding fire should change it only once.

**Keep exploring:** Try a different hue-bit mask in free work. Predict both first and second press values before running, and leave luminance bits alone initially.

### 7. Stop the lantern at a new limit

Practice · about 15 minutes · Unsigned compare & carry

In Inputs, the Right check compares xpos with 142. CMP sets carry when xpos is at least that value, and BCS Left then skips INC xpos. No wall is drawn: the lantern just stops, and xpos is a timed-positioning coordinate, not a screen pixel.

**Try it:** In Inputs, change CMP #142 to CMP #110 in the Right check, then rebuild.

**Compare:** Hold Right on the keyboard or tap it repeatedly in each build until the lantern stops. The changed build stops sooner. Move left, then Right again: it stops at the same limit.

**Keep exploring:** In free work move the left limit as well, then test both limits. Keep START_X between them and predict where the lantern stops before each run.

## ZX Spectrum

### 1. Colour one attribute cell

First steps · about 8 minutes · Pixels, attributes & binary

The Spectrum stores its bitmap separately from a 32 × 24 grid of colour attributes. Each attribute controls an 8 × 8 cell. INK occupies the lowest three bits; adding 64 sets the BRIGHT bit.

**Try it:** Change INK EQU 6 to INK EQU 2. Keep INK+64 in the loop, so only the ink colour changes.

**Compare:** Find the bright square: it should be red instead of yellow. Arrows move it; Space changes the border. This homebrew does not need a Spectrum ROM.

**Keep exploring:** Try INK 4, then explain what stays the same. Values 0–7 keep this experiment within the ink bits.

### 2. Address a different attribute row

First steps · about 10 minutes · Linear memory & row stride

Spectrum attributes form a linear 32 by 24 grid starting at $5800. Adding $20 (32) moves down one row while preserving the column. This is different from the non-linear bitmap layout.

**Try it:** Change the initial LD HL,$598F to LD HL,$59AF. Keep the bitmap fill, movement code and attribute bounds unchanged.

**Compare:** Before pressing arrows, compare the bright square: it starts one attribute row, or eight pixels, lower at the same column.

**Keep exploring:** Compute the row and column of both addresses using (address - $5800). In free work choose another safe cell between $5800 and $5AFF.

### 3. See pixels underneath the colour

Next steps · about 12 minutes · Bitmap and attribute composition

The bitmap fill starts with one seed byte, then LDIR copies it through the screen. 255 is eight set bits; 170 is binary 10101010. Attributes still determine the colours of those bits.

**Try it:** In the bitmap fill at $4000, change LD (HL),255 to LD (HL),170. Leave the attribute clear and INK value unchanged.

**Compare:** The lit cell now has alternating bright ink and black paper columns rather than a solid fill. Move it slightly and check the same striped bitmap shows through in its new cell.

**Keep exploring:** Predict 240 (11110000) and 85 (01010101) in free work. Explain why changing one seed byte affects many bitmap bytes.

### 4. Clear one attribute flag

Next steps · about 12 minutes · Bit fields without new pixels

INK uses the low three attribute bits. Adding 64 sets bit 6, BRIGHT. Removing it changes the palette intensity while preserving ink number, paper and bitmap pixels.

**Try it:** In loop:, replace LD (HL),INK+64 with LD (HL),INK. Keep INK EQU 6 and all bitmap data unchanged.

**Compare:** Compare the square: the hue and shape stay yellow and square, but brightness decreases. The unchanged border remains separate.

**Keep exploring:** In free work combine an ink and a paper colour. Remember that a paper change will only show where the bitmap has zero bits.

### 5. Trade responsiveness for a busy wait

Practice · about 15 minutes · 16-bit loops & timing

This ROM-free sample uses a CPU busy-wait rather than an interrupt-based frame clock. DEC BC, LD A,B and OR C repeat until both halves of the 16-bit counter are zero.

**Try it:** Change the movement delay from LD BC,4000 to LD BC,8000. Leave the bitmap-copy and attribute-copy counts unchanged.

**Compare:** Hold Right for comparable short intervals in both builds without reaching a row edge. The edited square should take roughly twice as long per movement update; host performance and rendering can affect perceived timing.

**Keep exploring:** Try 2000 in free work. Discuss why a video-frame or interrupt-driven clock would be more predictable than a busy wait; the current ROM-free sample does not implement that clock.

### 6. Separate a port from display RAM

Practice · about 15 minutes · I/O ports & input masks

The sample reads Kempston joystick bits from port $1F. Fire is bit 4. It then writes port $FE, whose low three bits select the border colour independently of attribute RAM.

**Try it:** In fire:, change LD A,1 after JR Z,black to LD A,2. Keep AND 16, the black label and OUT ($FE),A unchanged.

**Compare:** Hold Space to compare the border. The edited border is red while pressed and returns to black on release. The yellow square remains unchanged.

**Keep exploring:** Try another border value from 0–7 in free work. Explain why the input mask 16 is a bit position, while output value 2 is a colour index.

### 7. Move the square's wall

Practice · about 15 minutes · Comparisons & attribute columns

The Spectrum colour grid has 32 columns, numbered from 0, and the square moves one 8-pixel cell at a time. It starts fixed at column 12, row 12; the wall is drawn at column WALL_X+1 (25 now), and a Right move is checked against WALL_X.

**Try it:** Change WALL_X from 24 to 18, then rebuild.

**Compare:** Before moving, the square is at column 12, row 12 in both builds. The wall is at column 25 originally and 19 now. Hold Right on the keyboard or tap it repeatedly until the square stops, then Left, then Right again: it stops at the same wall.

**Keep exploring:** Try a wall at 28 and predict its column before you rebuild. Then explain what should happen if WALL_X were smaller than the start column 12.

## Evidence and scope

- Recorded for the historical 42-lesson catalog: its 42 exact source edits compile
  with production assemblers. Its six DOS challenges execute in actual
  NASM/v86/FreeDOS; the other target tests use their production CPU/video cores
  and native bytes.
- Recorded for that expansion: twenty-nine runtime cases verify startup graphics,
  input-triggered changes, held/released/repressed buttons, movement bounds and
  the Spectrum CPU delay. Existing flagship and palette tests cover the retained lessons.
- These records are not regenerated for the five later lessons (DOS move, text
  colour and wall; Atari 2600 limit; Spectrum wall), and this guide claims no
  compile, runtime or browser result for them. Four of the five (the three DOS
  lessons and the Spectrum wall) start from their own bundled sample rather than
  the machine's default example; the Atari 2600 limit uses the Signal Garden sample.
- The in-app check still requires an explicit learner observation. Test framebuffer
  evidence does not silently answer or complete a learner's challenge.
- Legacy completion IDs/revisions are retained. At the 42-lesson expansion, storage
  permitted all 42 lessons, still bounded to known IDs, hashes and dates. Current storage reports success only
  after an IndexedDB transaction commits; see [the storage guide](BROWSER-PROJECT-STORAGE.md).
- Optional Kiro questions are prepared locally, require separate review and sending,
  and are not represented as real Kiro feedback. No new live Kiro call was made.
- The 42-lesson expansion did not add new emulators, firmware, source examples, accounts,
  public publication or deployment. Exact native/browser support limits remain in
  the per-machine documents.

## Remaining manual acceptance

Real browser/mobile/keyboard/screen-reader/WebGL acceptance is not established by
Node-hosted tests. In the local room, check path switching, All challenges, keyboard
focus, saved marks, returning to a lesson, compact layouts and each documented
input gesture. Confirm both machine/source cancellation and Atari writable-disk
protection still work. Verify live Kiro only in a separately authorized account
flow. See LEARNING-WORKBENCH.md for safeguards and evidence distinctions.

## Local QA note, 30 November 2026

This note records the 42-lesson catalog as it stood on that date. It is not
re-measured for the five later lessons.

- First open selects the active machine's first lesson. Reopening keeps the current session's lesson and progress.
- Answer choices were balanced across those 42 lessons: 14 correct answers in each
  of three visual positions. Original answer IDs are unchanged.
- Game Boy lesson 1 (ghost position) alone accepts whitespace or comment changes
  on the edited START_X definition. The live lesson requires the intended
  edit, native bytes that differ from the original, and the existing frame and
  build gates. It does not compare the result to a canonical binary. A source
  mismatch now shows what to fix.
- Separately, QA verified that the reformatted source compiled byte-identically
  to the canonical edited source and shifted the ghost by 16 pixels (real RGBDS
  and binjgb). This is a QA check, not a runtime lesson requirement.
- Tested in real localhost Chrome at desktop 1440 and touch 390 widths: editor
  journeys for Game Boy and DOS with actual builds. In the browser DOS pilot, the
  actual banner's first glyph, M ($4D), was also independently observed in the
  stopped VGA Screen inspector on both viewports.
- A learner must still confirm each observation manually. This does not show that
  every lesson has an automatic visual check. No deployment, video or release was made.
