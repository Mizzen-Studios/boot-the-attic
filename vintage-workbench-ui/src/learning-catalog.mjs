/** Local, versioned curriculum. No account, model, telemetry or remote assets.
 * Add a lesson by defining an exact sample edit, prediction and explanation.
 * IDs + revisions are stable: changing a challenge requires a revision bump.
 */
const lesson = value => Object.freeze({revision:1,level:'First steps',minutes:8,...value,
  prediction:Object.freeze({...value.prediction,choices:Object.freeze([...value.prediction.choices])}),choices:Object.freeze([...value.choices])});
const foundationLessons = Object.freeze([
  lesson({id:'ghost-position',machineId:'gameboy',machine:'Game Boy',title:'Move a ghost with a number',concept:'Coordinates & constants',sample:'ghost-garden.asm',from:'DEF START_X           EQU 80',to:'DEF START_X           EQU 96',
    introduction:'A constant gives a number a name. Ghost Garden copies START_X and START_Y into sprite memory when the cartridge starts. The Game Boy stores sprite X as screen X + 8 and sprite Y as screen Y + 16, so START_X 80 appears at screen X 72 and START_Y 72 at screen Y 56.',
    // Optional display text for the guided steps (Load, Run, Reflect). Lesson text only: nothing here is measured, graded or gated.
    loadObjective:'Open Ghost Garden, change one constant, rebuild, and see where the ghost starts before and after.',
    runBaseline:'Baseline: the original source should put the ghost at screen (72, 56). Your rebuild will be compared with what this run reports.',
    reflectContext:'Expected result: screen X moves from 72 to 88 (START_X 96 minus 8) while Y stays 56, so the ghost starts 16 pixels right of the baseline.',
    challenge:'Change only START_X from 80 to 96. Leave START_Y and the rest of the source alone. Rebuild to put the changed number into a new cartridge.',
    prediction:{question:'START_X changes from 80 to 96 and START_Y stays the same. The original ghost starts at screen (72, 56). What should the new starting position do?',choices:['Move 16 pixels right','Move 16 pixels down','Move continuously without rebuilding'],answer:0},
    observe:'Compare before pressing the arrows. The ghost should start 16 pixels farther right at the same height. Z (A) changes the palette; Escape releases keyboard capture.',
    question:'Why did editing the source alone not move the running ghost?',choices:['The emulator needs a different screen','The running cartridge still contains the old compiled bytes','The constant is only a comment'],answer:1,
    explanation:'Source is editable text. RGBDS turns it into cartridge bytes. The running emulator uses those bytes, so source changes require a new build and run.',
    hint:'Find DEF START_X near the top. Change the number after EQU, not the comment. If the ghost moved before you compared, stop and rebuild to reset its position.',
    stretch:'Try START_Y next. Predict what changing 72 to 88 will do before rebuilding.',next:'gameboy-files'}),
  lesson({id:'spectrum-attributes',machineId:'spectrum',machine:'ZX Spectrum',title:'Colour one attribute cell',concept:'Pixels, attributes & binary',sample:'spectrum-lights.asm',from:'INK EQU 6',to:'INK EQU 2',
    introduction:'The Spectrum stores its bitmap separately from a 32 × 24 grid of colour attributes. Each attribute controls an 8 × 8 cell. INK occupies the lowest three bits; adding 64 sets the BRIGHT bit.',
    challenge:'Change INK EQU 6 to INK EQU 2 (colour 6 is yellow, colour 2 is red). Keep INK+64 in the loop, so only the ink colour changes.',
    prediction:{question:'INK EQU 6 → 2. INK is a Spectrum colour number: 6 is yellow, 2 is red. The bitmap stays the same. What should change?',choices:['The bright square changes from yellow to red','The square doubles in size','The screen resolution increases'],answer:0},
    observe:'Find the bright square: it should be red instead of yellow. If the measured box appears, it should show attribute byte 0x46 become 0x42. Arrows move it; Space changes the border. This homebrew does not need a Spectrum ROM.',
    question:'Why can one attribute byte recolour a whole 8 × 8 cell?',choices:['Every pixel contains a full RGB value','The attribute supplies colour for the cell’s bitmap bits','The assembler paints a screenshot'],answer:1,
    explanation:'The ULA combines bitmap bits with the ink, paper and brightness in the attribute byte. The CPU is changing real emulated memory, not a pre-rendered image.',
    hint:'Change the EQU definition, not the LD (HL),INK+64 instruction. The browser assembler supports a documented Z80 subset, not every Z80 instruction.',
    stretch:'Try INK 4, then explain what stays the same. Values 0–7 keep this experiment within the ink bits.',next:'nes-palette'}),
  lesson({id:'dos-banner',machineId:'dos',machine:'DOS PC',title:'Print your own DOS banner',concept:'Strings & system calls',sample:'KEYPROOF.asm',from:'SECOND LIFE / BROWSER-BUILT DOS',to:'MY FIRST / BROWSER-BUILT DOS',
    introduction:'KEYPROOF is a 16-bit NASM program. It prints a banner, then waits for a key and reports the ASCII code of that key in hex. It prints text with DOS interrupt 21h, function 09h, which stops at a dollar sign. The $ is not printed. The bytes 13 and 10 end the line.',
    challenge:'In the banner (find banner: near the bottom of KEYPROOF.asm), replace SECOND LIFE / BROWSER-BUILT DOS with MY FIRST / BROWSER-BUILT DOS. Preserve the quotes, the commas, the numbers 13,10 and the final dollar sign.',
    prediction:{question:'The banner text SECOND LIFE / BROWSER-BUILT DOS → MY FIRST / BROWSER-BUILT DOS. What should that change?',choices:['The text on the first line','The CPU speed','The meaning of every key'],answer:0},
    observe:'In the original, the first line reads SECOND LIFE / BROWSER-BUILT DOS. In the changed build, read the first line, then focus the DOS keyboard and type A (Shift + A). The program should still report ASCII 0x41. If the measured box appears, it reads the banner from the running screen. Use Escape to release keyboard capture.',
    question:'What tells DOS function 09h where the printed string ends?',choices:['A zero byte','The final dollar sign','The source file name'],answer:1,
    explanation:'DOS function 09h stops at $. The source includes line-ending bytes and a final terminator. Changing just the banner keeps the input and hexadecimal conversion code intact.',
    hint:'Find banner: near the bottom. Edit only the characters inside the first quoted string. DOS builds take longer than cartridge builds, so wait for the build to finish before you compare.',
    stretch:'Try a different short banner and investigate why printing $ inside it stops that function early.',next:'ghost-position'}),
  lesson({id:'nes-palette',machineId:'nes',machine:'NES',title:'Choose a PPU palette colour',concept:'Hardware palettes',sample:'lantern-patrol.asm',from:'PALETTE_NORMAL = $21',to:'PALETTE_NORMAL = $16',
    introduction:'The NES picture chip (PPU) stores colours as palette numbers from $00 to $3F, not as RGB. The $ means hexadecimal. Lantern Patrol copies PALETTE_NORMAL into its palette state and writes that value into PPU palette memory.',
    challenge:'Change PALETTE_NORMAL from $21 to $16. The dollar prefix means hexadecimal in ca65.',
    prediction:{question:'PALETTE_NORMAL $21 → $16 (a palette number from $00 to $3F). The original starts with the $21 colour. What should this edit change?',choices:['The initial background palette colour','The cartridge mapper','The screen dimensions'],answer:0},
    observe:'In the original, note the starting colour, then press Z (A) once and note the alternate colour. The changed build should start in that alternate colour. Arrows still move the character. This is what you see, not a measurement, and the exact colours depend on the emulator’s palette.',
    question:'Why is $16 not an RGB colour like #FF0000?',choices:['It indexes an NES hardware palette','It sets the number of sprites','It is a file offset'],answer:0,
    explanation:'This value selects a colour from the PPU palette. The code, CHR tiles and NROM mapper are unchanged. RGB appearance also depends on the emulator’s palette.',
    hint:'Edit the named constant near the beginning, not the header bytes or a PPU address.',
    stretch:'Compare $21 and $16 with A-button toggling in the original. Explore other safe palette values after finishing.',next:'c64-background'}),
  lesson({id:'c64-background',machineId:'c64',machine:'Commodore 64',title:'Write a VIC-II background',concept:'Memory-mapped registers',sample:'firefly-field.asm',from:'BACKGROUND_NORMAL = 0',to:'BACKGROUND_NORMAL = 6',
    introduction:'A memory-mapped hardware register looks like a memory address to the CPU. In this demo, LDA #BACKGROUND_NORMAL loads a colour number, then STA $D021 writes the VIC-II background register.',
    challenge:'Change BACKGROUND_NORMAL from 0 to 6 (colour 0 is black, colour 6 is blue). Keep the register address $D021 unchanged. The $ marks a hexadecimal address.',
    prediction:{question:'BACKGROUND_NORMAL 0 → 6 (C64 colour numbers: 0 is black, 6 is blue). The original background is black. What on screen should change?',choices:['The background behind the character cells','The joystick port number','The amount of program RAM'],answer:0},
    observe:'Compare the starting background: black in the original, blue in the changed build. If a measured box appears it reads both backgrounds from the running core; the rest is lesson text. Arrows move the firefly with joystick port 2 selected; Space is fire.',
    question:'What does STA $D021 do here?',choices:['Save a source file','Write a value to the VIC-II background register','Jump to the BASIC loader'],answer:1,
    explanation:'STA stores the accumulator into an address. With I/O mapped in, $D021 controls the background colour. The same instruction form can access RAM or a hardware register.',
    hint:'Change the named constant, not the $D021 address. The sample is machine code with a small SYS loader, not a BASIC editing environment.',
    stretch:'Find $D020 and compare border colour with background colour. Keep exploratory edits separate from the lesson checks.',next:'atari-colour'}),
  lesson({id:'atari-colour',machineId:'atari',machine:'Atari 800',title:'Change a GTIA beacon colour',concept:'Immediate values & hardware',sample:'beacon-pond.asm',from:'normal_color:\n  lda #$2e',to:'normal_color:\n  lda #$46',
    introduction:'Beacon Pond writes its own ANTIC display list and GTIA colour registers. The # prefix means an immediate number: LDA #$2E loads the value $2E, rather than reading from address $002E. The $ marks hexadecimal.',
    challenge:'Change LDA #$2e to LDA #$46 on the line below normal_color: in the frame loop. Leave the startup colour and STA $d018 intact. The loop refreshes this register each frame.',
    prediction:{question:'LDA #$2e → #$46 under normal_color: (a colour byte: first digit hue, second digit brightness). The original beacon uses hue 2, brightness E. What should change when the program starts?',choices:['The beacon’s colour','The joystick directions','The disk contents'],answer:0},
    observe:'Compare the steady beacon colour in both builds before pressing Space. $2E is hue 2, brightness E; $46 is hue 4, brightness 6, so expect a different and darker beacon. This is lesson text, not a measurement, and colours depend on the emulator palette. In joystick mode, arrows move the beacon and Space temporarily changes colours; release it to return to your edited value. No ATR disk is needed for this native .XEX lesson.',
    question:'What does the # in LDA #$46 tell the assembler?',choices:['Read the value at address $0046','Load the literal value $46','Treat the line as a comment'],answer:1,
    explanation:'Immediate addressing places a literal operand in the instruction. STA $D018 then writes the accumulator into the GTIA playfield colour register used for the beacon.',
    hint:'There are two normal-colour loads. Edit the one under normal_color:, not the startup “gold beacon” value, which the frame loop overwrites. Keep the display-list and screen-memory addresses unchanged.',
    stretch:'Compare colour values with the same hue and different luminance. Keep a note of what you observe rather than assuming an exact RGB value.',next:'atari2600-colour'}),
  lesson({id:'atari2600-colour',machineId:'atari2600',machine:'Atari 2600',title:'Colour a scanline-driven garden',concept:'TIA & frame timing',sample:'signal-garden.asm',from:'GARDEN_COLOR = $C4',to:'GARDEN_COLOR = $84',
    introduction:'The Atari 2600 picture chip (TIA) is driven while the picture is drawn, so Signal Garden times every scanline. A colour byte such as $C4 is hue $C and brightness $4 (the $ marks hexadecimal). Changing the constant to $84 changes only the hue and adds no instructions to the timed loop.',
    challenge:'Change GARDEN_COLOR from $C4 to $84. Do not insert instructions into the scanline loop.',
    prediction:{question:'GARDEN_COLOR $C4 → $84 (hue $C → $8, brightness $4 stays). You will compare the garden colour at start, before pressing Space. Why does this edit leave the scanline timing alone?',choices:['It changes the colour without adding CPU cycles to the drawing loop','It removes the need for scanline timing','It turns a 4 KiB cartridge into a banked cartridge'],answer:0},
    observe:'Compare the garden colour at start in both builds, before pressing Space, because Space changes it. The hue should differ and the brightness should match. This is lesson text, not a measurement, and the colour names depend on the emulator. Arrows still move the lantern; Enter resets. This lane is NTSC, unbanked 4 KiB homebrew.',
    question:'Why can adding an instruction to a drawing loop be risky on this machine?',choices:['It can shift when writes reach the TIA during a scanline','The source file must contain only numbers','The cartridge can never change'],answer:0,
    explanation:'The CPU and TIA work together in real time. Extra instruction cycles can shift visible output. Changing a constant keeps the instruction count unchanged.',
    hint:'Use the constant near the top. Do not change WSYNC, VSYNC, branch targets or the cartridge vectors for this challenge.',
    stretch:'Read the writes to WSYNC and explain why the program uses them before changing timing-sensitive code.',next:'ghost-position'}),
  lesson({id:'gameboy-files',machineId:'gameboy',machine:'Game Boy',title:'Give your constants a home',concept:'Entry files & includes',level:'Practice',minutes:15,sample:'ghost-garden.asm',from:'DEF START_X           EQU 80',to:'DEF START_X           EQU 96',requiresWorkspace:true,
    introduction:'The build starts at one entry file, here ghost-garden.asm. An include inserts a second file, config.inc, into the entry before assembly. Tabs are only views: the selected tab is not automatically the build entry.',
    challenge:'In Files, create config.inc next to ghost-garden.asm. Move the complete DEF START_X line from ghost-garden.asm (the build entry) into config.inc, change 80 to 96, and replace that line in ghost-garden.asm with INCLUDE "config.inc". In Run, keep ghost-garden.asm as the build entry, not config.inc. Keep the moved line’s spacing and comment exactly as copied so the exact-source check passes.',
    prediction:{question:'START_X moves from ghost-garden.asm into config.inc and changes 80 → 96. config.inc is open in a tab; ghost-garden.asm is the build entry. What gets built?',choices:['Only the open config.inc tab','The entry .ASM with its included constants','Every file independently'],answer:1},
    observe:'The ghost should start 16 pixels right of the original (screen X 72 before, 88 after). That is lesson text, not a measurement. In the build details, check that the entry is ghost-garden.asm and that at least two files were captured. Optional: close the config.inc tab and rebuild; the result is the same.',
    question:'What happens when you close the config.inc tab?',choices:['The source file is deleted','The include is no longer compiled','The file remains in the project and can still be included'],answer:2,
    explanation:'Closing a tab changes only the editor view. Build follows the entry and its include paths. Save/export the editable project to preserve all files; a .GB contains compiled bytes, not source.',
    hint:'Create config.inc with Files → New file. Copy the entire DEF START_X line, including its comment. Replace just that line in ghost-garden.asm with the include. If the build reports an unresolved include, check the spelling and the path relative to ghost-garden.asm.',
    stretch:'Try a nested lib/config.inc and adjust the include path. Then deliberately misspell it, build, read the diagnostic and repair it.',next:'spectrum-attributes'}),
]);

// Additional lessons are assistant-authored; no live Kiro feedback is claimed.
const extendedLessons = [
  {
    "id": "ghost-height",
    "machineId": "gameboy",
    "machine": "Game Boy",
    "title": "Read the other coordinate",
    "concept": "Coordinate systems",
    "level": "First steps",
    "minutes": 8,
    "sample": "ghost-garden.asm",
    "from": "DEF START_Y           EQU 72",
    "to": "DEF START_Y           EQU 88",
    "introduction": "A sprite has separate X and Y coordinates. START_Y is the OAM Y value, and screen row = OAM Y − 16. So START_Y 72 puts the top of the ghost at screen row 56.",
    "challenge": "Reload the original example, run it, then change only START_Y from 72 to 88. Leave START_X at 80. Each challenge starts from the original, not the previous edit.",
    "prediction": {
      "question": "START_Y 72 → 88 (START_X stays 80). The original ghost top is at screen row 56. Where should the rebuilt ghost start?",
      "choices": [
        "16 pixels down, with the same X",
        "16 pixels right",
        "16 pixels up"
      ],
      "answer": 0
    },
    "observe": "Run the original and note the top of the ghost at row 56. In the changed build the top should move to row 72 while the horizontal position stays the same. If a measured box appears it reads both rows from the running core; otherwise this is lesson text.",
    "question": "Why is screen Y not the same number as START_Y?",
    "choices": [
      "OAM Y includes a 16-pixel offset",
      "The source uses hexadecimal",
      "Each pixel is two rows tall"
    ],
    "answer": 0,
    "explanation": "The hardware coordinate contains an offset. Subtract 16 from OAM Y to describe the visible top edge; increasing it moves down the screen.",
    "hint": "Keep the spacing and comment. Change the value after EQU on the START_Y line, not a store to wGhostY.",
    "stretch": "Outside the exact lesson check, choose a new pair of X and Y values and write down both predicted screen coordinates before running."
  },
  {
    "id": "gameboy-palette",
    "machineId": "gameboy",
    "machine": "Game Boy",
    "title": "Decode four shades in one byte",
    "concept": "Two-bit fields",
    "level": "Next steps",
    "minutes": 12,
    "sample": "ghost-garden.asm",
    "from": "DEF PALETTE_ALTERNATE EQU %00011011",
    "to": "DEF PALETTE_ALTERNATE EQU %11111111",
    "introduction": "The Game Boy background palette packs four shade choices into one byte, two bits each. Read the pairs from the right: the rightmost pair is for colour 0. In RGBDS, % starts a binary number. %11111111 sends every colour to the darkest shade. The ghost uses a separate sprite palette register.",
    "challenge": "Change only PALETTE_ALTERNATE from %00011011 to %11111111. Keep PALETTE_NORMAL unchanged so the original and changed cartridges start alike.",
    "prediction": {
      "question": "PALETTE_ALTERNATE %00011011 → %11111111 (four 2-bit shade fields; % marks binary). Both builds start alike. After one press of Z (A) in the changed build, what should happen?",
      "choices": [
        "Make the background one dark shade while the ghost remains visible",
        "Move the ghost",
        "Change nothing until the next rebuild"
      ],
      "answer": 0
    },
    "observe": "Both builds start alike, so nothing differs at startup. Press Z once in each build. In the original the background switches to its alternate shades. In the changed build the background loses its pattern and turns one dark shade, while the ghost keeps its own shades. Release Z and press again to return to the starting background. This is lesson text, not a measurement.",
    "question": "Why does holding A not toggle on every frame?",
    "choices": [
      "The program compares current and previous button states",
      "The keyboard cannot hold keys",
      "Palettes can only change once"
    ],
    "answer": 0,
    "explanation": "wPrevA remembers the previous input. A transition from released to pressed calls TogglePalette; a held press is ignored. rBGP and rOBP0 are distinct registers.",
    "hint": "Inspect wPrevA and TogglePalette without editing them. Release Z between presses. Do not expect an initial-frame difference from this input-triggered edit.",
    "stretch": "Try %00000000 freely, then decode %11100100 as four two-bit fields, starting at the rightmost pair."
  },
  {
    "id": "gameboy-tiles",
    "machineId": "gameboy",
    "machine": "Game Boy",
    "title": "Carve a gap in the ghost crown",
    "concept": "Planar tile graphics",
    "level": "Next steps",
    "minutes": 15,
    "sample": "ghost-garden.asm",
    "from": "DB $3C,$3C, $7E,$7E, $DB,$FF, $FF,$FF",
    "to": "DB $24,$24, $7E,$7E, $DB,$FF, $FF,$FF",
    "introduction": "A Game Boy tile is 8 by 8 pixels with two bytes per row (two bit planes). The $ marks hexadecimal. Matching set bits in both bytes make colour index 3; zero in both gives transparent sprite pixels. $3C is 00111100 and $24 is 00100100.",
    "challenge": "In TileData, change the first pair $3C,$3C to $24,$24 on the first DB line. Preserve the other pairs on that line and the DB line after it. This clears the two middle pixels of the first ghost row.",
    "prediction": {
      "question": "First pair $3C,$3C → $24,$24 (top row 00111100 → 00100100). How will the top row change?",
      "choices": [
        "Two middle pixels become transparent",
        "The whole sprite doubles in width",
        "The sprite moves two pixels"
      ],
      "answer": 0
    },
    "observe": "In the original, the top row of the crown is four lit pixels. In the changed build a two-pixel gap appears in the middle of that row. The gap is small, so look closely. The rest of the ghost, its position and the garden should match.",
    "question": "Why edit both bytes for the row?",
    "choices": [
      "They are the two colour bitplanes for the same eight pixels",
      "One is X and the other is Y",
      "The assembler requires duplicate bytes"
    ],
    "answer": 0,
    "explanation": "Each pixel index combines one bit from each plane. Clearing both makes those sprite pixels transparent, revealing the garden underneath. Other combinations select other sprite shades.",
    "hint": "The first pair is in the Tile 0 ghost block. Do not change Tile 1 or Tile 2, which the garden uses.",
    "stretch": "Sketch an eight-row ghost on paper, convert each row to two plane bytes, and build your own art as a separate free experiment."
  },
  {
    "id": "gameboy-boundary",
    "machineId": "gameboy",
    "machine": "Game Boy",
    "title": "Give the ghost a right wall",
    "concept": "Comparisons & branches",
    "level": "Practice",
    "minutes": 15,
    "sample": "ghost-garden.asm",
    "from": "cp 160                ; clamp: max X keeps sprite on screen",
    "to": "cp 120                ; clamp: max X keeps sprite on screen",
    "introduction": "In ReadInput, the program compares the ghost’s X (wGhostX) with a limit and skips the move (INC) once X has reached it. A comparison sets flags only; it does not change the coordinate. Nothing is drawn: the ghost simply stops.",
    "challenge": "In ReadInput under the right-button branch, change CP 160 to CP 120. Keep JR NC, .notRight and the increment unchanged.",
    "prediction": {
      "question": "CP 160 → CP 120 in the Right branch (units: OAM X; screen X = OAM X − 8). The original ghost stops at OAM X 160, which is screen X 152. When you hold Right, where should the edited ghost stop?",
      "choices": [
        "OAM X 120, visible X 112",
        "OAM X 160 as before",
        "It should wrap to the left edge"
      ],
      "answer": 0
    },
    "observe": "In the original, hold the Right arrow key until the ghost stops and note where (OAM X 160, screen X 152). Repeat in the changed build: it stops at OAM X 120, screen X 112, which is 40 pixels earlier. This is lesson text, not a measurement. Release, move left, then approach the limit again to check it is a bound, not a one-time stop.",
    "question": "In the CPU, register A holds the ghost’s X (this is not the A button). What does JR NC mean after CP 120 here?",
    "choices": [
      "Skip movement when A is at least 120",
      "Always jump after 120 frames",
      "Subtract 120 from X"
    ],
    "answer": 0,
    "explanation": "CP subtracts for the flags only. Carry is clear when the unsigned value in register A is at least the operand, so JR NC skips the increment at the limit.",
    "hint": "There is also a maximum Y check. Edit only the right-hand X clamp; the ghost still moves one pixel per update.",
    "stretch": "In free work, design a smaller rectangular play area by changing all four bounds. Keep the initial position inside it and test each corner."
  },
  {
    "id": "nes-position",
    "machineId": "nes",
    "machine": "NES",
    "title": "Place the lantern on the stage",
    "concept": "Sprite OAM coordinates",
    "level": "First steps",
    "minutes": 8,
    "sample": "lantern-patrol.asm",
    "from": "START_X = 112",
    "to": "START_X = 144",
    "introduction": "Lantern Patrol stores each sprite as four bytes in its sprite table (OAM): Y, tile, attributes, X. oam+3 is the fourth byte, so START_X is written to oam+3.",
    "challenge": "Change START_X from 112 to 144. Leave START_Y and the second sparkle sprite untouched.",
    "prediction": {
      "question": "START_X 112 → 144 (screen pixels, no offset). The lantern starts at X 112 and the other sparkle sits at X 184. Which object moves at startup?",
      "choices": [
        "Only the lantern, 32 pixels right",
        "Both sprites, 32 pixels right",
        "The background tiles"
      ],
      "answer": 0
    },
    "observe": "Before pressing directions, compare the lantern. It should start 32 pixels farther right (X 112 to 144). The separate sparkle at X 184 stays in place. If a measured box appears it reads both runs from the running core; otherwise this is lesson text.",
    "question": "START_X is stored at oam+3 and the tile number at oam+1. Why does changing X move the lantern without changing its picture?",
    "choices": [
      "The four-byte sprite record gives each byte a different role",
      "All four bytes are copies",
      "The PPU chooses a random field"
    ],
    "answer": 0,
    "explanation": "oam+1 selects the tile and oam+3 selects X. The record layout lets a single sprite change position without altering its art or its neighbour.",
    "hint": "Edit the constant near the top. Do not change the header, the OAM page alignment or the $4014 DMA write.",
    "stretch": "Trace START_Y into oam and explain why the sample also stores a second four-byte sprite record at oam+4."
  },
  {
    "id": "nes-tile-choice",
    "machineId": "nes",
    "machine": "NES",
    "title": "Swap a sprite without moving it",
    "concept": "Tile indices & indirection",
    "level": "Next steps",
    "minutes": 12,
    "sample": "lantern-patrol.asm",
    "from": "lda #2\n    sta oam+1",
    "to": "lda #3\n    sta oam+1",
    "introduction": "A sprite record contains a tile number, not its pixels. Tile 2 is the lantern and tile 3 is the sparkle in the cartridge CHR data. Changing the index reuses existing art.",
    "challenge": "In Reset, replace LDA #2 immediately before STA oam+1 with LDA #3. Keep the separate second sprite and the CHARS bytes unchanged.",
    "prediction": {
      "question": "LDA #2 → LDA #3 before STA oam+1 (the tile number: 2 is the lantern, 3 is the sparkle; position unchanged). What replaces the movable lantern?",
      "choices": [
        "A movable sparkle at the same position",
        "A larger lantern",
        "An empty cartridge"
      ],
      "answer": 0
    },
    "observe": "In the original, the first sprite is the lantern. In the changed build it uses tile 3, the same sparkle shape as the stationary sprite, at the same start position. Move it with the arrows: the sprite that moves is the former lantern. The stationary sparkle stays where it was, so two sparkles are now on screen.",
    "question": "What did this edit change in the cartridge?",
    "choices": [
      "Code that selects a tile, not the tile artwork",
      "Every CHR pixel",
      "The mapper hardware"
    ],
    "answer": 0,
    "explanation": "The immediate operand now selects tile 3. The PPU looks up the existing CHR tile using that index, separating art from the sprite instance.",
    "hint": "Use the two-line context because several LDA immediates initialize sprites. Do not edit the .byte tile artwork for this challenge.",
    "stretch": "Try tile 0 outside the checked lesson. Explain why the object can still have coordinates even when its selected tile is blank."
  },
  {
    "id": "nes-stars",
    "machineId": "nes",
    "machine": "NES",
    "title": "Draw a new star row",
    "concept": "CHR bitplanes",
    "level": "Next steps",
    "minutes": 15,
    "sample": "lantern-patrol.asm",
    "from": ".byte $00,$10,$00,$00,$00,$00,$02,$00",
    "to": ".byte $00,$38,$00,$00,$00,$00,$02,$00",
    "introduction": "NES CHR tiles (the cartridge’s picture data) hold eight low-plane rows followed by eight high-plane rows. Tile 1 repeats across the background. The $ marks hexadecimal. Its row $10 is 00010000 (one lit pixel). $38 is 00111000 (three lit pixels in a row).",
    "challenge": "In CHARS under Tile 1, change the second byte of its first .byte line from $10 to $38. Keep the following all-zero high-plane row unchanged.",
    "prediction": {
      "question": "Tile 1 row byte $10 → $38 (00010000 → 00111000: one dot becomes three in a row). Why should the edit appear across the whole garden?",
      "choices": [
        "Many background cells reference tile 1",
        "The assembler automatically duplicates the whole screen",
        "The sprite DMA changes every tile"
      ],
      "answer": 0
    },
    "observe": "In the original, each repeated tile shows one dot in that row. In the changed build, look for a three-pixel horizontal mark in its place. The marks are small, so look closely. The separate lower dot and the sprite artwork should remain unchanged.",
    "question": "Which colour index do bits in only the low plane select?",
    "choices": [
      "Colour index 1",
      "A raw RGB value",
      "The sprite number"
    ],
    "answer": 0,
    "explanation": "The two bitplanes combine into a two-bit index. With the high plane zero, a set low-plane bit selects palette entry 1. Reusing tile 1 repeats its new shape.",
    "hint": "Stay in Tile 1, not the lantern or sparkle block. The .res padding keeps CHR at 8 KiB; do not remove it.",
    "stretch": "Make your own 8 by 8 repeating tile in free work, then compare editing its data with choosing a different nametable tile index."
  },
  {
    "id": "nes-boundary",
    "machineId": "nes",
    "machine": "NES",
    "title": "Move the right-hand fence",
    "concept": "Unsigned compare & carry",
    "level": "Practice",
    "minutes": 15,
    "sample": "lantern-patrol.asm",
    "from": "cmp #240\n    bcs NotRight",
    "to": "cmp #176\n    bcs NotRight",
    "introduction": "CMP compares X with a number and sets the carry flag when X is at least that number. BCS (branch if carry set) then skips INC, so X stops growing. Nothing is drawn: the sprite just stops.",
    "challenge": "Under the Right input check, change CMP #240 to CMP #176. Keep BCS NotRight and INC oam+3 as they are.",
    "prediction": {
      "question": "CMP #240 → CMP #176 in the Right check (units: screen pixels of X). The first sprite originally stops at X 240. Where should holding Right stop it now?",
      "choices": [
        "At X 176 instead of 240",
        "At Y 176",
        "It should move twice as fast"
      ],
      "answer": 0
    },
    "observe": "In the original, hold the Right arrow key until the first sprite stops, at X 240. In the changed build it stops at X 176, which is 64 pixels earlier. This is lesson text, not a measurement. Move left and right again to test the same limit.",
    "question": "What happens to X when CMP runs?",
    "choices": [
      "X is unchanged; flags describe the comparison",
      "X becomes the difference",
      "X is reset to zero"
    ],
    "answer": 0,
    "explanation": "CMP computes flags without storing the subtraction result. BCS tests carry, so the program can choose whether to execute INC.",
    "hint": "Use the exact right-branch context. The source also compares palette values, frame counters and other bounds.",
    "stretch": "Use free work to make a rectangular movement area. Check equality at each edge as well as movement away from it."
  },
  {
    "id": "nes-sprite-flip",
    "machineId": "nes",
    "machine": "NES",
    "title": "Flip a sprite with a flag",
    "concept": "OAM attribute bits",
    "level": "Practice",
    "minutes": 18,
    "sample": "lantern-patrol.asm",
    "from": "lda #0\n    sta oam+6",
    "to": "lda #$40\n    sta oam+6",
    "introduction": "The third byte of an NES sprite record holds palette, priority and flip flags. $40 is binary 01000000: only bit 6 is set (the second bit from the left), and bit 6 asks for a horizontal flip. The stationary sparkle is asymmetric, so mirroring it has a visible effect.",
    "challenge": "For the second sprite in Reset, change LDA #0 before STA oam+6 to LDA #$40. Do not change the first sprite attributes at oam+2.",
    "prediction": {
      "question": "LDA #0 → LDA #$40 before STA oam+6 (the stationary sparkle’s attribute byte; $40 is the horizontal-flip flag, not X 64). What should happen to the sparkle?",
      "choices": [
        "Its artwork mirrors horizontally at the same coordinates",
        "It moves 64 pixels",
        "It disappears behind every background pixel"
      ],
      "answer": 0
    },
    "observe": "Look at the stationary sparkle near the right side. In the original, note which side its thin vertical stem is on. In the changed build the stem should switch sides within the same 8-pixel tile. The moving lantern stays the same.",
    "question": "Why does $40 mean a flip rather than X 64?",
    "choices": [
      "This byte is interpreted as attribute flags, not a coordinate",
      "Every $40 value flips graphics",
      "The compiler replaces the tile bytes"
    ],
    "answer": 0,
    "explanation": "Meaning comes from the destination field. oam+6 is the second sprite attribute byte, so bit 6 selects hardware mirroring without rewriting CHR.",
    "hint": "The sparkle is slightly off-centre. Compare its thin vertical stem carefully; a symmetric tile would conceal a successful flip.",
    "stretch": "In free work compare bit 7 ($80) for vertical flipping, then combine both flags with $C0. Keep the palette bits unchanged."
  },
  {
    "id": "c64-position",
    "machineId": "c64",
    "machine": "Commodore 64",
    "title": "Position a VIC-II sprite",
    "concept": "Sprite coordinate registers",
    "level": "First steps",
    "minutes": 8,
    "sample": "firefly-field.asm",
    "from": "START_X = 160",
    "to": "START_X = 192",
    "introduction": "Firefly Field writes START_X to $D000, the low eight bits of sprite 0 X. The sample clears $D010, so the extra horizontal coordinate bit is zero.",
    "challenge": "Change START_X from 160 to 192, leaving START_Y and all register addresses alone. Use joystick port 2 for this sample.",
    "prediction": {
      "question": "START_X 160 → 192 (sprite X in pixels; low byte only). The firefly originally starts at 160. How should the first frame differ?",
      "choices": [
        "The firefly starts 32 pixels right",
        "The title moves 32 pixels",
        "Every sprite colour changes"
      ],
      "answer": 0
    },
    "observe": "Compare before using the joystick: the firefly starts 32 pixels to the right, while the title and stars stay fixed. If a measured box appears it counts frame pixels including the border, so compare the shift, not 160 or 192. Then check that arrows still move it (joystick port 2).",
    "question": "Why keep the initial X below 256 for this one-byte edit?",
    "choices": [
      "Positions above 255 also need the separate high X bit",
      "The C64 screen is only 255 pixels wide",
      "ca65 cannot store hexadecimal values"
    ],
    "answer": 0,
    "explanation": "$D000 stores one byte. Wider X coordinates require the relevant bit in $D010 as well. This exercise deliberately stays within the low-byte lane.",
    "hint": "Do not confuse VIC coordinates with positions in the host browser canvas; the CRT frame includes the C64 border.",
    "stretch": "Trace $D001 and START_Y, then explain why changing the border size in a web page would not change these hardware coordinates."
  },
  {
    "id": "c64-fire-colour",
    "machineId": "c64",
    "machine": "Commodore 64",
    "title": "Make fire select a new glow",
    "concept": "Input edges & state",
    "level": "Next steps",
    "minutes": 12,
    "sample": "firefly-field.asm",
    "from": "BACKGROUND_GLOW = 6",
    "to": "BACKGROUND_GLOW = 2",
    "introduction": "The sample remembers previous_fire and toggles palette_on only for a new joystick fire press. BACKGROUND_GLOW is used only when that state is on.",
    "challenge": "With joystick port 2 selected, change BACKGROUND_GLOW from 6 (blue) to 2 (red). Keep BACKGROUND_NORMAL at 0. Space is fire.",
    "prediction": {
      "question": "BACKGROUND_GLOW 6 → 2 (C64 colour numbers: blue → red). Both builds start black. When should the red appear?",
      "choices": [
        "After the first fresh fire press, not at startup",
        "Immediately at startup",
        "Only after editing $D020"
      ],
      "answer": 0
    },
    "observe": "Both builds start black. With joystick port 2 selected, press and release Space once in each: the original turns blue, the changed build turns red. A second fresh press returns it to black. Holding Space should not flash. This is lesson text, not a measurement.",
    "question": "Why remember the previous fire state?",
    "choices": [
      "To distinguish a new press from a held button",
      "To save a disk automatically",
      "To choose the joystick port"
    ],
    "answer": 0,
    "explanation": "A remembered state implements edge detection. The current and previous input let the program change the palette once per press rather than once per video frame.",
    "hint": "Keyboard mode or port 1 will not drive this sample as documented. Switch to joystick port 2 before comparing.",
    "stretch": "Read EOR #1 and explain how it toggles palette_on between 0 and 1. Test holding, releasing and pressing again."
  },
  {
    "id": "c64-star-tile",
    "machineId": "c64",
    "machine": "Commodore 64",
    "title": "Edit one character used everywhere",
    "concept": "Character RAM & reuse",
    "level": "Next steps",
    "minutes": 15,
    "sample": "firefly-field.asm",
    "from": ".byte 0,$10,0,0,0,0,$02,0         ; Star field",
    "to": ".byte 0,$38,0,0,0,0,$02,0         ; Star field",
    "introduction": "The sample copies its own character bytes into RAM at $2000 ($ marks hexadecimal). Screen cells contain character indices, while colour RAM stores colours. Character 9 is the repeated star pattern.",
    "challenge": "On the line that ends with the comment ; Star field, change the second byte from $10 to $38. Keep the other seven bytes, the title characters and the sprite data unchanged.",
    "prediction": {
      "question": "Star-field row byte $10 → $38 (00010000 → 00111000: one lit pixel becomes three in a row). The original shows one dot per star. How widely will this one-byte edit show up?",
      "choices": [
        "In every screen cell using the star character",
        "Only in one screen cell",
        "Only in the firefly sprite"
      ],
      "answer": 0
    },
    "observe": "In the original, each star is a single dot. In the changed build each star becomes a three-pixel horizontal mark across the garden. The mark is small, so look closely. The title and firefly should keep their shapes.",
    "question": "Why does the title not change too?",
    "choices": [
      "It uses other character indices",
      "Character RAM cannot affect text",
      "The title is a browser overlay"
    ],
    "answer": 0,
    "explanation": "Screen RAM holds indices into the custom character set. Replacing one glyph changes all cells that reference it, while the title uses other glyphs.",
    "hint": "Find the Star field comment. $10 is 00010000 and $38 is 00111000, so only one row gets wider.",
    "stretch": "Design another eight-byte tile in free work. Compare changing the character bytes with changing colour RAM at $D800."
  },
  {
    "id": "c64-boundary",
    "machineId": "c64",
    "machine": "Commodore 64",
    "title": "Stop the firefly at a new wall",
    "concept": "Active-low input & branches",
    "level": "Practice",
    "minutes": 15,
    "sample": "firefly-field.asm",
    "from": "cmp #232\n    bcs NotRight",
    "to": "cmp #200\n    bcs NotRight",
    "introduction": "Joystick bits at $DC00 are active-low: a pressed direction clears its bit. After detecting Right, the sample compares the sprite X register with a bound.",
    "challenge": "In the Right branch, change CMP #232 to CMP #200. Keep the input mask, BCS and INC $D000 unchanged.",
    "prediction": {
      "question": "CMP #232 → CMP #200 in the Right branch (sprite X in pixels). The firefly originally stops at X 232. Which behaviour should change?",
      "choices": [
        "The right limit moves 32 pixels left",
        "The joystick directions reverse",
        "Movement stops in every direction"
      ],
      "answer": 0
    },
    "observe": "With joystick port 2 selected, hold Right in the original until the firefly stops, and note where. In the changed build it stops 32 pixels earlier, at X 200. Moving away and returning should reach the same limit. This is lesson text, not a measurement.",
    "question": "Further up the same Right branch, the source tests the Right bit with AND #8, then BNE NotRight. Why does BNE skip movement?",
    "choices": [
      "A released active-low Right bit is 1",
      "A pressed Right bit is always 1",
      "BNE reads the joystick directly"
    ],
    "answer": 0,
    "explanation": "AND isolates the Right bit. When released, that bit is nonzero and BNE skips the branch. When pressed it is zero, so the bound check runs.",
    "hint": "CMP checks the sprite X register $D000. It does not read the joystick register $DC00. Use joystick port 2 and leave the rest of the source unchanged.",
    "stretch": "In free work, change the other bounds and test corners. Explain both the input branch and the carry branch without treating them as the same test."
  },
  {
    "id": "c64-sprite-art",
    "machineId": "c64",
    "machine": "Commodore 64",
    "title": "Give the firefly wider antennae",
    "concept": "Packed sprite rows",
    "level": "Practice",
    "minutes": 18,
    "sample": "firefly-field.asm",
    "from": ".byte $00,$00,$00, $00,$18,$00, $00,$3c,$00",
    "to": ".byte $00,$00,$00, $00,$3c,$00, $00,$3c,$00",
    "introduction": "A single-colour C64 sprite is 24 pixels wide and 21 rows high. Each row occupies three bytes. The $ marks hexadecimal. The 64th byte is padding for the sprite pointer layout.",
    "challenge": "In the sprite data (the .byte line that starts $00,$00,$00), change the middle byte of the second three-byte row from $18 to $3c. Keep all 64 bytes present and leave the pointer at $07F8 unchanged.",
    "prediction": {
      "question": "Second sprite row byte $18 → $3c (00011000 → 00111100: two lit pixels become four). Which part of the picture should widen?",
      "choices": [
        "One small row near the top of the firefly",
        "The entire sprite to 48 pixels",
        "Every background star"
      ],
      "answer": 0
    },
    "observe": "Look at the top lit row of the firefly: its two lit pixels become four, one more on each side. The change is small, so look closely. Position, colour and all other rows should match.",
    "question": "How many useful bitmap bytes are in this sprite?",
    "choices": [
      "63: 21 rows times 3 bytes",
      "24: one per column",
      "64 rows of one byte"
    ],
    "answer": 0,
    "explanation": "The monochrome bitmap contains 504 bits, or 63 bytes. The pointer addresses 64-byte blocks, so the source includes one padding byte.",
    "hint": "Group the byte line into triples before editing. The first triple is blank; the second triple contains the row to change.",
    "stretch": "Sketch a new 24 by 21 sprite and preserve the padding byte. Save the editable project as well as the native PRG."
  },
  {
    "id": "atari-position",
    "machineId": "atari",
    "machine": "Atari 800",
    "title": "Move a beacon by byte columns",
    "concept": "Packed pixel coordinates",
    "level": "First steps",
    "minutes": 10,
    "sample": "beacon-pond.asm",
    "from": "lda #20\n  sta xpos\n  lda #48\n  sta ypos\n  jsr locate",
    "to": "lda #24\n  sta xpos\n  lda #48\n  sta ypos\n  jsr locate",
    "introduction": "Beacon Pond uses ANTIC mode E: one byte packs four two-bit pixels across. Its xpos is a byte-column index, not a single-pixel X coordinate. The locate routine adds it to a row address.",
    "challenge": "In the startup block that ends with JSR locate, change LDA #20 (before STA xpos) to LDA #24. Do not edit the similar Enter-reset block later.",
    "prediction": {
      "question": "Startup LDA #20 → LDA #24 before STA xpos (xpos is a byte column, 0 to 39; one byte is 4 mode-E pixels). The beacon originally starts at column 20. How far should four extra byte columns move it?",
      "choices": [
        "16 mode-E pixels right",
        "4 pixels right",
        "4 rows down"
      ],
      "answer": 0
    },
    "observe": "The beacon starts 4 byte columns (16 mode-E playfield pixels) to the right: column 20 becomes 24. If a measured box appears it shows both runs. In joystick mode, press Enter: the unchanged recenter block returns it to column 20.",
    "question": "Why does Enter return to a different position from this edited startup?",
    "choices": [
      "Startup and recenter are separate assignments in this sample",
      "Enter reloads the source file",
      "The XEX cannot store coordinates"
    ],
    "answer": 0,
    "explanation": "The edit changes only the initial assignment. The console Start input still executes its own LDA #20 and LDA #48. Distinguish initialization from later input-driven code.",
    "hint": "Use the JSR locate context to identify the unique edit. In this sample a byte holds four pixels, and xpos is restricted to 0–39.",
    "stretch": "In free work change both assignments to a shared named constant, then verify startup and recenter agree."
  },
  {
    "id": "atari-background",
    "machineId": "atari",
    "machine": "Atari 800",
    "title": "Distinguish background from playfield",
    "concept": "GTIA colour roles",
    "level": "Next steps",
    "minutes": 12,
    "sample": "beacon-pond.asm",
    "from": "lda #$82\n  sta $d01a",
    "to": "lda #$02\n  sta $d01a",
    "introduction": "GTIA has separate colour registers for the background and playfield pixel values. $D01A is the background; the beacon uses the playfield colour at $D018. The $ marks a hexadecimal address.",
    "challenge": "Change LDA #$82 before STA $D01A to LDA #$02. Leave the ripple colours and the normal_color block alone.",
    "prediction": {
      "question": "Background colour byte LDA #$82 → #$02, stored at $D01A (hue digit 8 → 0, brightness digit 2 stays). What should keep its original colour?",
      "choices": [
        "The beacon and ripple colours",
        "Every background pixel",
        "No part of the picture"
      ],
      "answer": 0
    },
    "observe": "The dark background changes from a tinted shade ($82, hue 8) to a neutral shade ($02, hue 0) of the same low brightness. The change is subtle, so run the original and the changed build one after the other. Ripples and beacon keep their playfield colours. Move the beacon to check the cleared old position returns to the new background. This is lesson text, not a measurement.",
    "question": "What selects which register colours a pixel?",
    "choices": [
      "The pixel value interpreted by ANTIC/GTIA",
      "The source file name",
      "The host CSS colour"
    ],
    "answer": 0,
    "explanation": "The display data chooses pixel values; GTIA supplies the corresponding colours. Background pixels and playfield values can therefore change independently.",
    "hint": "Do not expect an exact RGB triplet from a historical colour code. Compare roles and relative appearance; emulator palette settings affect the rendered shade.",
    "stretch": "Compare codes with the same hue and different luminance in free work, keeping a record of observed rather than assumed colours."
  },
  {
    "id": "atari-ripples",
    "machineId": "atari",
    "machine": "Atari 800",
    "title": "Interleave two ripple colours",
    "concept": "Two-bit pixel packing",
    "level": "Next steps",
    "minutes": 15,
    "sample": "beacon-pond.asm",
    "from": "ripples:\n  lda #$55",
    "to": "ripples:\n  lda #$66",
    "introduction": "Each mode-E byte has four two-bit pixels. $55 is 01 01 01 01, while $66 is 01 10 01 10. The sample fills two ripple memory ranges with that byte.",
    "challenge": "Under ripples:, change LDA #$55 to LDA #$66. Keep the stores to $4200,X and $5200,X and the separate $AA fill unchanged.",
    "prediction": {
      "question": "ripples: LDA #$55 → #$66 (01 01 01 01 → 01 10 01 10, two bits per pixel). The original ripple bands are one colour. How should the affected bands change?",
      "choices": [
        "Alternate the two playfield colours across each byte",
        "Become twice as tall",
        "Move the beacon faster"
      ],
      "answer": 0
    },
    "observe": "In the original, the ripple bands are one colour. In the changed build, look for alternating colour columns in those bands. The $AA bands and the beacon should stay unchanged.",
    "question": "Why can one byte describe four colours here?",
    "choices": [
      "Each pixel uses two bits",
      "Each pixel uses a full byte",
      "The assembler guesses missing colours"
    ],
    "answer": 0,
    "explanation": "Eight bits divide into four two-bit indices. $66 alternates indices 1 and 2, so the existing GTIA playfield colours alternate without changing the palette registers.",
    "hint": "Decode the hexadecimal byte into binary before editing. The loop has two stores because the display reads two separate blocks of screen memory.",
    "stretch": "Predict $99 and $AA in free work, then compare them. Do not change display-list addresses or assume display RAM is one contiguous 8 KiB image."
  },
  {
    "id": "atari-boundary",
    "machineId": "atari",
    "machine": "Atari 800",
    "title": "Constrain the beacon movement",
    "concept": "Grid bounds & equality",
    "level": "Practice",
    "minutes": 15,
    "sample": "beacon-pond.asm",
    "from": "cmp #39\n  beq up",
    "to": "cmp #28\n  beq up",
    "introduction": "The beacon advances one byte-column per right input, and the sample stops at column 39. This branch uses equality, unlike the unsigned greater-or-equal bounds in some other examples.",
    "challenge": "Change CMP #39 before BEQ up to CMP #28. Keep the original startup column 20 and recenter column 20, both below the new wall.",
    "prediction": {
      "question": "CMP #39 → CMP #28 before BEQ up (byte columns 0 to 39; one byte is 4 pixels). The beacon originally stops at column 39. What should happen while Right is held?",
      "choices": [
        "The beacon stops at column 28",
        "The beacon changes colour",
        "Every display-list row becomes shorter"
      ],
      "answer": 0
    },
    "observe": "In joystick mode, hold Right in each build. The original stops at column 39. The changed build stops at column 28: 11 columns, or 44 of the 160 playfield pixels, earlier. Move left, recenter and approach the limit again. This is lesson text, not a measurement.",
    "question": "Why must startup stay below this equality-only limit?",
    "choices": [
      "A value already above the limit would not equal it and could keep increasing",
      "An XEX requires startup at zero",
      "ANTIC cannot show column 29"
    ],
    "answer": 0,
    "explanation": "BEQ protects the bound only when movement reaches that exact value. With one-step increments from below, it works; a start beyond the wall needs a more defensive comparison.",
    "hint": "Reload the original before this challenge so the previous startup experiment does not carry over. Edit the right-bound block, not the Y comparison.",
    "stretch": "In free work replace the equality branch with an appropriate unsigned bound check, then test an initial value above the wall as well as one below it."
  },
  {
    "id": "atari-beacon-shape",
    "machineId": "atari",
    "machine": "Atari 800",
    "title": "Pack a half-width beacon",
    "concept": "Pixel masks & indirect stores",
    "level": "Practice",
    "minutes": 18,
    "sample": "beacon-pond.asm",
    "from": "lda #$ff\n  sta (pointer),y",
    "to": "lda #$f0\n  sta (pointer),y",
    "introduction": "The locate routine calculates a display-memory address in a two-byte pointer. STA (pointer),Y writes through it. The $ marks hexadecimal. $FF is four pixels of index 3; $F0 keeps two index-3 pixels and two zero pixels.",
    "challenge": "In the drawing block after JSR locate (not the startup block), change LDA #$FF to LDA #$F0 before STA (pointer),Y. Keep the earlier zero store that erases the old position.",
    "prediction": {
      "question": "LDA #$FF → #$F0 before STA (pointer),Y (11 11 11 11 → 11 11 00 00: two of the four pixels go dark). What should happen to the lit beacon area?",
      "choices": [
        "Its logical width halves while movement remains by byte columns",
        "Its height doubles",
        "Its colour becomes a raw hexadecimal RGB value"
      ],
      "answer": 0
    },
    "observe": "Compare the beacon: it is now 2 playfield pixels wide instead of 4, with the left two lit. It still moves one byte column per step. Move in every direction and check the old positions still clear.",
    "question": "Why can the same STA (pointer),Y write at different screen positions?",
    "choices": [
      "The pointer bytes change before each draw",
      "The instruction changes its source text",
      "Y contains an entire screen image"
    ],
    "answer": 0,
    "explanation": "Indirect addressing reads the destination address from RAM. locate updates the pointer from xpos and ypos, so one store instruction draws at many locations.",
    "hint": "Change the final $FF draw value, not the earlier LDA #0 erase. $F0 is 11 11 00 00 in two-bit groups.",
    "stretch": "Try $0F and $CC in free work. Explain why a masked byte pattern is different from moving the pointer by one byte."
  },
  {
    "id": "atari2600-position",
    "machineId": "atari2600",
    "machine": "Atari 2600",
    "title": "Place the lantern before drawing",
    "concept": "Positioning & coarse timing",
    "level": "First steps",
    "minutes": 10,
    "sample": "signal-garden.asm",
    "from": "START_X = 64",
    "to": "START_X = 80",
    "introduction": "The Atari 2600 chip (TIA) has no register that simply sets a sprite’s X. The picture is 160 native pixels wide. Signal Garden computes coarse and fine positioning from xpos before the visible lines, using the TIA writes RESP0, HMP0 and HMOVE. START_X is the starting xpos.",
    "challenge": "Change START_X from 64 to 80. Leave the subtraction loop, HMP0, RESP0, HMOVE and visible drawing code unchanged.",
    "prediction": {
      "question": "START_X 64 → 80 (xpos units, close to native pixels). The lantern originally starts at 64. What should the initial lantern do?",
      "choices": [
        "Move about 16 native pixels right",
        "Grow by 16 pixels",
        "Change the cartridge bank"
      ],
      "answer": 0
    },
    "observe": "Compare the starting lantern horizontally in both builds: it should start about 16 native pixels (of 160 across) farther right. If a measured box appears it gives the exact shift. Then check arrows still move it. Enter resets to the edited starting position. Keep timing code untouched.",
    "question": "Why does the program place the lantern with timed writes instead of setting an X register?",
    "choices": [
      "TIA positioning depends on timed writes and fine motion",
      "The 6502 has no store instruction",
      "START_X is only documentation"
    ],
    "answer": 0,
    "explanation": "The program translates a convenient coordinate into timed RESP0 and HMP0/HMOVE operations. The abstraction is provided by this routine, not by a TIA X-coordinate register.",
    "hint": "Change only the named constant. Horizontal placement depends on the actual TIA core; compare the emitted picture rather than browser CSS coordinates.",
    "stretch": "Read Coarse and the fine-motion shifts in free work. Write down which operations affect CPU cycles before attempting a timing change."
  },
  {
    "id": "atari2600-height",
    "machineId": "atari2600",
    "machine": "Atari 2600",
    "title": "Choose where the kernel draws",
    "concept": "Scanline index & subtraction",
    "level": "Next steps",
    "minutes": 12,
    "sample": "signal-garden.asm",
    "from": "START_Y = 88",
    "to": "START_Y = 104",
    "introduction": "Each frame has 192 visible scanlines (thin horizontal lines). The drawing loop subtracts ypos from the current scanline. Only differences 0 through 7 pick a row of the eight-byte Lantern bitmap. Other lines draw nothing.",
    "challenge": "Change START_Y from 88 to 104. Do not alter CMP #8, the 192-line loop or the bitmap length.",
    "prediction": {
      "question": "START_Y 88 → 104 (scanlines, counted down from the top of the 192 visible). The lantern originally starts at scanline 88. What should change?",
      "choices": [
        "The lantern moves 16 scanlines down",
        "The whole frame gains 16 lines",
        "The lantern becomes 16 pixels tall"
      ],
      "answer": 0
    },
    "observe": "Compare vertical placement in both builds before pressing directions. The lantern should start 16 scanlines lower, with the same eight-row shape and the same frame height. This is lesson text, not a measurement.",
    "question": "Why does moving ypos not require adding scanlines to the frame?",
    "choices": [
      "The same kernel chooses different lines to draw the eight-row bitmap",
      "The host stretches the image",
      "The cartridge size controls frame height"
    ],
    "answer": 0,
    "explanation": "The loop still draws 192 visible lines. Subtracting a different ypos shifts the subset where Lantern data is selected, without changing the total number of lines.",
    "hint": "Edit only START_Y. Do not change the Overscan count or timer (the frame-structure code after the visible lines).",
    "stretch": "In free work predict which scanlines draw for START_Y 120. Check the first and last selected bitmap rows."
  },
  {
    "id": "atari2600-playfield",
    "machineId": "atari2600",
    "machine": "Atari 2600",
    "title": "Change a mirrored playfield",
    "concept": "TIA bit patterns",
    "level": "Next steps",
    "minutes": 15,
    "sample": "signal-garden.asm",
    "from": "lda #$81\n  sta PF1",
    "to": "lda #$FF\n  sta PF1",
    "introduction": "The TIA playfield is a chunky background pattern. PF0, PF1 and PF2 together hold a 20-bit half-screen pattern, and CTRLPF bit 0 mirrors it onto the right half in this example. The $ marks hexadecimal: $81 is 10000001 (two bits set) and $FF is 11111111 (all eight set).",
    "challenge": "Change LDA #$81 before STA PF1 to LDA #$FF. Keep PF0, PF2 and CTRLPF unchanged. Both instructions retain the same length and cycle cost.",
    "prediction": {
      "question": "LDA #$81 → #$FF before STA PF1 (10000001 → 11111111: two lit bits become all eight). Which effect should you expect?",
      "choices": [
        "A fuller playfield band on both mirrored halves",
        "A larger player sprite",
        "A change to 64 KiB bank switching"
      ],
      "answer": 0
    },
    "observe": "In the original, the band drawn by the PF1 write has gaps (only two of its eight bits are set). In the changed build those gaps fill in on both mirrored halves. The other LDA #$81 write, the lantern artwork and the garden colour should look as before.",
    "question": "Why does a single PF1 write affect both halves?",
    "choices": [
      "The current CTRLPF setting mirrors the playfield",
      "ca65 writes the same line twice",
      "The ROM has two independent screens"
    ],
    "answer": 0,
    "explanation": "TIA reuses its playfield bits across the scanline. With reflection enabled, the right half mirrors the left. This is hardware behaviour, not a duplicated bitmap in memory.",
    "hint": "There are two LDA #$81 instructions. Use the following STA PF1 to pick the right one; leave PF2 alone.",
    "stretch": "Sketch the twenty playfield bits and predict a new pattern. Keep changes to data/immediate operands until you understand kernel timing."
  },
  {
    "id": "atari2600-bitmap",
    "machineId": "atari2600",
    "machine": "Atari 2600",
    "title": "Carve a lantern crown",
    "concept": "One-bit sprite rows",
    "level": "Practice",
    "minutes": 15,
    "sample": "signal-garden.asm",
    "from": ".byte %00111100,%01100110,%11111111,%11011011",
    "to": ".byte %01111110,%01100110,%11111111,%11011011",
    "introduction": "Each Lantern byte is an eight-pixel row of the lantern sprite. The % starts a binary number. A 1 draws the sprite colour and a 0 leaves the background or playfield visible. The kernel reads one byte per selected row.",
    "challenge": "Change the first Lantern byte from %00111100 to %01111110. Keep all eight bitmap bytes and the scanline loop unchanged.",
    "prediction": {
      "question": "First Lantern byte %00111100 → %01111110 (the top row: 4 lit pixels become 6). What does the first row gain?",
      "choices": [
        "One filled pixel on each side",
        "Two additional scanlines",
        "A second player object"
      ],
      "answer": 0
    },
    "observe": "Compare the top row of the lantern. It is one scanline tall and grows from four filled pixels to six, one more on each side. The change is small, so look closely. Other rows, the starting position and the frame structure should stay the same.",
    "question": "Why can changing this byte not disturb the timed drawing?",
    "choices": [
      "Bitmap data changes shape without adding kernel cycles",
      "Data never reaches the TIA",
      "The assembler removes the drawing loop"
    ],
    "answer": 0,
    "explanation": "The kernel executes the same operations but loads different bits. An extra instruction in timed drawing code could move a register write within a scanline.",
    "hint": "Only replace the first binary literal. Do not insert a ninth row unless you also design and verify the indexing change.",
    "stretch": "Make an eight-row icon in free work and preserve its row count. Save the source alongside the exported 4 KiB A26 cartridge."
  },
  {
    "id": "atari2600-fire-mask",
    "machineId": "atari2600",
    "machine": "Atari 2600",
    "title": "Choose which colour bit toggles",
    "concept": "Exclusive OR & input edges",
    "level": "Practice",
    "minutes": 18,
    "sample": "signal-garden.asm",
    "from": "eor #$20\n  sta color",
    "to": "eor #$40\n  sta color",
    "introduction": "Signal Garden changes its stored colour with EOR (exclusive OR) when fire is newly pressed. EOR with a mask flips the bits where the mask has a 1; doing it twice restores the value. Colour $C4 is hue $C, brightness $4 (the $ marks hexadecimal).",
    "challenge": "In Fire, change EOR #$20 to EOR #$40. Keep GARDEN_COLOR at $C4 and preserve the fireHeld checks and all timing-sensitive code.",
    "prediction": {
      "question": "EOR #$20 → EOR #$40 in Fire. In the original, one Space press turns $C4 into $E4. What value should one press produce from $C4 in the changed build?",
      "choices": [
        "$84, then $C4 on a second fresh press",
        "$40 forever",
        "$04, then $00"
      ],
      "answer": 0
    },
    "observe": "Both builds start with the same garden. Press and release Space once in each. The original goes to $C4 EOR $20 = $E4. The changed build goes to $84, so look for a different hue. A second fresh press returns each to $C4. Holding fire changes the colour only once. The byte values are lesson arithmetic; the screen shows only the colour.",
    "question": "Why does XOR with the same mask twice restore the value?",
    "choices": [
      "Each selected bit is flipped twice",
      "It adds the mask then subtracts time",
      "It resets the cartridge"
    ],
    "answer": 0,
    "explanation": "A bit XOR 1 becomes its opposite; XOR 1 again restores it. Bits masked with zero remain unchanged. fireHeld ensures one application per fresh press.",
    "hint": "Compute $C4 XOR $40 on paper. Keep comparison between input-triggered frames, not just startup screenshots.",
    "stretch": "Try a different hue-bit mask in free work. Predict both first and second press values before running, and leave luminance bits alone initially."
  },
  {
    "id": "spectrum-cell",
    "machineId": "spectrum",
    "machine": "ZX Spectrum",
    "title": "Address a different attribute row",
    "concept": "Linear memory & row stride",
    "level": "First steps",
    "minutes": 10,
    "sample": "spectrum-lights.asm",
    "from": "LD HL,$598F",
    "to": "LD HL,$59AF",
    "introduction": "Spectrum attributes form a linear 32 by 24 grid starting at $5800 (the $ marks hexadecimal). Each attribute byte colours one 8 × 8 cell, so a cell’s address is $5800 + row × 32 + column. This is different from the non-linear bitmap layout.",
    "challenge": "Change the initial LD HL,$598F (row 12, column 15) to LD HL,$59AF (row 13, column 15). Keep the bitmap fill, movement code and attribute bounds unchanged.",
    "prediction": {
      "question": "LD HL,$598F → $59AF (the address goes up by $20, which is 32 bytes). The square originally starts at attribute row 12, column 15. Where should it start now?",
      "choices": [
        "One 8-pixel cell down",
        "32 cells right",
        "One pixel down"
      ],
      "answer": 0
    },
    "observe": "Before pressing arrows, compare the bright square: it starts one attribute row, or eight pixels, lower at the same column (row 12 to row 13, column 15). If a measured box appears it should read row 12 to row 13 and an address 32 bytes higher.",
    "question": "Why does adding 32 advance one row in attribute RAM?",
    "choices": [
      "There are 32 one-byte attribute cells per row",
      "Every colour uses 32 bytes",
      "The Z80 automatically knows screen coordinates"
    ],
    "answer": 0,
    "explanation": "A row stride is the byte distance between equivalent columns on adjacent rows. Attribute RAM has a regular 32-byte stride, so ordinary address arithmetic selects cells.",
    "hint": "$59AF minus $598F is hexadecimal $20, or decimal 32. Do not apply this same formula blindly to the Spectrum bitmap.",
    "stretch": "Compute the row and column of both addresses using (address - $5800). In free work choose another safe cell between $5800 and $5AFF."
  },
  {
    "id": "spectrum-bitmap",
    "machineId": "spectrum",
    "machine": "ZX Spectrum",
    "title": "See pixels underneath the colour",
    "concept": "Bitmap and attribute composition",
    "level": "Next steps",
    "minutes": 12,
    "sample": "spectrum-lights.asm",
    "from": "LD (HL),255",
    "to": "LD (HL),170",
    "introduction": "The bitmap fill starts with one seed byte, written here in decimal, then LDIR copies it through the screen. 255 is 11111111 (eight set bits); 170 is 10101010. Attributes still determine the colours of those bits.",
    "challenge": "In the bitmap fill at $4000, change LD (HL),255 to LD (HL),170. Leave the attribute clear and INK value unchanged.",
    "prediction": {
      "question": "LD (HL),255 → 170 (the bitmap seed byte, 11111111 → 10101010). The lit cell is now a solid block. What should the bright square contain?",
      "choices": [
        "Alternating ink and paper pixel columns",
        "A completely different attribute colour",
        "Twice as many attribute cells"
      ],
      "answer": 0
    },
    "observe": "The lit cell now has alternating bright ink and black paper columns (four of each per row, ink on the left) rather than a solid fill. The stripes are one pixel wide, so look closely. Move it slightly: the same stripes show through in the new cell, because the stripes belong to the bitmap, which does not move.",
    "question": "Why is the rest of the patterned bitmap mostly invisible?",
    "choices": [
      "Unlit cells have black ink and black paper",
      "LDIR only writes the current cell",
      "The browser clips all other pixels"
    ],
    "answer": 0,
    "explanation": "The bitmap exists across the screen, but cells whose ink and paper are both black hide its pattern. The lit attribute reveals the difference between zero and one bits.",
    "hint": "Edit the 255 seed, not the 6143-byte copy count. LDIR propagates the changed seed because source and destination ranges overlap by one byte.",
    "stretch": "Predict 240 (11110000) and 85 (01010101) in free work. Explain why changing one seed byte affects many bitmap bytes."
  },
  {
    "id": "spectrum-brightness",
    "machineId": "spectrum",
    "machine": "ZX Spectrum",
    "title": "Clear one attribute flag",
    "concept": "Bit fields without new pixels",
    "level": "Next steps",
    "minutes": 12,
    "sample": "spectrum-lights.asm",
    "from": "LD (HL),INK+64",
    "to": "LD (HL),INK",
    "introduction": "INK uses the low three attribute bits. Adding 64 sets bit 6, BRIGHT. Removing it changes the palette intensity while preserving ink number, paper and bitmap pixels.",
    "challenge": "Start from the original file, so INK EQU 6. In loop:, replace LD (HL),INK+64 with LD (HL),INK. Leave the INK line and all bitmap data unchanged.",
    "prediction": {
      "question": "LD (HL),INK+64 → LD (HL),INK (attribute byte 70 → 6: the BRIGHT bit, worth 64, is cleared; INK 6 is yellow). What should the edit change?",
      "choices": [
        "Yellow becomes the normal-intensity yellow",
        "The cell becomes red",
        "The square moves to row 64"
      ],
      "answer": 0
    },
    "observe": "Compare the square: hue and shape stay yellow and square, but the yellow is a little duller. The difference is modest, so run the original and the changed build one after the other. The border is unchanged. This is lesson text, not a measurement.",
    "question": "Why does subtracting 64 not select another ink number?",
    "choices": [
      "BRIGHT and INK occupy different bits",
      "All attributes are RGB values",
      "The compiler ignores addition"
    ],
    "answer": 0,
    "explanation": "The attribute byte packs several independent fields. Bit 6 is separate from the low three ink bits, so clearing it leaves the ink index intact.",
    "hint": "Remove only +64 in the drawing instruction. Zero-valued black may not visibly demonstrate BRIGHT, which is why this lesson keeps yellow.",
    "stretch": "In free work combine an ink and a paper colour. Remember that a paper change will only show where the bitmap has zero bits."
  },
  {
    "id": "spectrum-delay",
    "machineId": "spectrum",
    "machine": "ZX Spectrum",
    "title": "Trade responsiveness for a busy wait",
    "concept": "16-bit loops & timing",
    "level": "Practice",
    "minutes": 15,
    "sample": "spectrum-lights.asm",
    "from": "LD BC,4000",
    "to": "LD BC,8000",
    "introduction": "This ROM-free sample uses a CPU busy-wait rather than an interrupt-based frame clock. DEC BC, LD A,B and OR C repeat until both halves of the 16-bit counter are zero.",
    "challenge": "Change the LD BC,4000 just before delay: to LD BC,8000. Leave the bitmap-copy and attribute-copy counts unchanged.",
    "prediction": {
      "question": "LD BC,4000 → 8000 (the busy-wait loop count doubles, so each movement update waits twice as many passes). How should held-arrow movement compare?",
      "choices": [
        "It should advance more slowly because each update waits longer",
        "It should move twice as far per update",
        "The CPU frequency should double"
      ],
      "answer": 0
    },
    "observe": "From the same start cell, hold Right for the same short time in each build and note how many cells the square moves, stopping before the row edge. The changed build should move about half as many, since each update takes roughly twice as long. Browser timing is approximate, so this is not a measurement.",
    "question": "Why test B OR C rather than C alone?",
    "choices": [
      "The counter is 16 bits, so both bytes must be zero",
      "OR reads the joystick",
      "B stores the border colour"
    ],
    "answer": 0,
    "explanation": "BC can be nonzero when C is zero. OR combines the two bytes for the zero flag, so the loop ends only after the full 16-bit count reaches zero. This is not accurate frame synchronization.",
    "hint": "There are several LD BC instructions. Edit only the one immediately before delay:. Do not claim exact wall-clock speed from a browser observation.",
    "stretch": "Try 2000 in free work. Discuss why a video-frame or interrupt-driven clock would be more predictable than a busy wait; the current ROM-free sample does not implement that clock."
  },
  {
    "id": "spectrum-fire-border",
    "machineId": "spectrum",
    "machine": "ZX Spectrum",
    "title": "Separate a port from display RAM",
    "concept": "I/O ports & input masks",
    "level": "Practice",
    "minutes": 15,
    "sample": "spectrum-lights.asm",
    "from": "JR Z,black\nLD A,1\nblack:",
    "to": "JR Z,black\nLD A,2\nblack:",
    "introduction": "The sample reads Kempston joystick bits from port $1F. Fire is bit 4. It then writes port $FE, whose low three bits select the border colour independently of attribute RAM. The $ marks a hexadecimal port number.",
    "challenge": "In fire:, change LD A,1 after JR Z,black to LD A,2. Keep AND 16, the black label and OUT ($FE),A unchanged.",
    "prediction": {
      "question": "LD A,1 → LD A,2 after JR Z,black (border colour numbers 0 to 7: 1 is blue, 2 is red). What should happen while Space is held?",
      "choices": [
        "The border becomes red instead of blue",
        "The ink square becomes red",
        "The square starts moving by itself"
      ],
      "answer": 0
    },
    "observe": "In the original, hold Space: the border turns blue, then black on release. In the changed build it turns red instead. The yellow square stays unchanged. This is lesson text, not a measurement.",
    "question": "Why does release restore black without another explicit LD A,0?",
    "choices": [
      "AND 16 already leaves A at zero when fire is released",
      "OUT clears every register",
      "The browser paints black automatically"
    ],
    "answer": 0,
    "explanation": "With no fire bit, AND 16 produces zero and JR Z skips the colour load. The OUT instruction then sends zero for a black border. When pressed, the load chooses the new colour.",
    "hint": "Use the fire block near the bottom, not the initial XOR A / OUT that sets startup border. Keep bit 4 clear in the output colour to avoid changing the beeper bit.",
    "stretch": "Try another border value from 0–7 in free work. Explain why the input mask 16 selects bit 4 of the joystick byte, while output value 2 is a colour number."
  },
  {
    "id": "dos-noecho",
    "machineId": "dos",
    "machine": "DOS PC",
    "title": "Read a key without echoing it",
    "concept": "DOS function contracts",
    "level": "Next steps",
    "minutes": 12,
    "sample": "KEYPROOF.asm",
    "from": "again:\n    mov ah, 1",
    "to": "again:\n    mov ah, 8",
    "introduction": "INT 21h picks a DOS service with AH. Function 01h waits for a key and echoes it, which means it shows the key on screen. Function 08h waits for a key without echoing it. Both put the ASCII code of the key in AL.",
    "challenge": "At again:, change mov ah, 1 to mov ah, 8. Keep the later mov ah, 9 string calls and mov ah, 2 character calls unchanged.",
    "prediction": {
      "question": "At again:, mov ah, 1 → mov ah, 8 (DOS function 01h reads and echoes a key, 08h reads without echo). What should happen when you type uppercase A (Shift+A)?",
      "choices": [
        "The separate A echo disappears, but ASCII 0x41 is still printed",
        "Nothing is printed at all",
        "The ASCII value becomes 0x08"
      ],
      "answer": 0
    },
    "observe": "Focus the DOS keyboard and type Shift+A in each build. The original shows the A as you type it. The changed build does not, but the report still shows 0x41. Escape releases keyboard capture.",
    "question": "Why does changing AH not change the returned ASCII value into 8?",
    "choices": [
      "AH selects a service; AL receives its result",
      "AH and AL are the same byte",
      "The hexadecimal display is hard-coded"
    ],
    "answer": 0,
    "explanation": "Registers have different roles in the service contract. AH requests function 08h, while AL receives the input character. The remaining program still formats that result.",
    "hint": "Edit only the input call under again:. DOS extended keys can return a prefix and another code, so compare ordinary letters for this exercise.",
    "stretch": "Compare input echo with the later output calls. Describe why no-echo input alone is not enough to make a secure password feature."
  },
  {
    "id": "dos-lowercase-hex",
    "machineId": "dos",
    "machine": "DOS PC",
    "title": "Print hexadecimal a through f",
    "concept": "ASCII offsets & branches",
    "level": "Next steps",
    "minutes": 15,
    "sample": "KEYPROOF.asm",
    "from": "add al, 7\ndigit:",
    "to": "add al, 39\ndigit:",
    "introduction": "A nibble is half a byte: one hex digit, 0 to 15. The routine masks each nibble to 0 to 15. Values 0 to 9 skip the extra offset and add ASCII zero (48). Values 10 to 15 add the extra offset first. Now: 10 + 7 + 48 = 65, which is A. After the edit: 10 + 39 + 48 = 97, which is a.",
    "challenge": "Change add al, 7 immediately before digit: to add al, 39. Leave ADD AL,'0' and JBE digit unchanged.",
    "prediction": {
      "question": "add al, 7 → add al, 39 (the extra offset for hex digits 10 to 15, in ASCII codes). How should typing ? (ASCII 0x3F) be reported?",
      "choices": [
        "0x3f rather than 0x3F",
        "0x39",
        "The question mark is ignored"
      ],
      "answer": 0
    },
    "observe": "Type o (0x6F). The original reports 0x6F and the changed build reports 0x6f. Typing ? (Shift+/ on a US layout) shows the same change. Type uppercase A too: its 0x41 has no letter digit and should stay the same.",
    "question": "Why does decimal 39 make nibble 10 print a?",
    "choices": [
      "10 + 39 + ASCII zero (48) = 97, the code for a",
      "39 is the hexadecimal value of a",
      "It changes the CPU to lowercase mode"
    ],
    "answer": 0,
    "explanation": "The branch keeps 0–9 unchanged. For 10–15, the new arithmetic reaches ASCII 97–102, lowercase a–f, instead of 65–70, uppercase A–F.",
    "hint": "NASM uses decimal here because there is no 0x prefix. Keep the mask AND AL,15; it isolates the low nibble before conversion.",
    "stretch": "Write out the conversions for 9, 10 and 15 in free work. Then inspect how SHR by four selects the high nibble before the first call."
  },
  {
    "id": "dos-letter-mask",
    "machineId": "dos",
    "machine": "DOS PC",
    "title": "Explore an ASCII case bit",
    "concept": "Bitwise OR & input domain",
    "level": "Practice",
    "minutes": 15,
    "sample": "KEYPROOF.asm",
    "from": "mov bl, al\n    mov dx, result",
    "to": "mov bl, al\n    or bl, 0x20\n    mov dx, result",
    "introduction": "In ASCII, uppercase A to Z and lowercase a to z differ by one bit, 0x20 (32). OR combines every bit of two bytes at once: it sets a bit and leaves the others alone. This is a bit experiment, not a general case converter. Punctuation, control keys and non-ASCII input change in other ways.",
    "challenge": "Insert or bl, 0x20 immediately after mov bl, al. Leave the input call, echo and hexadecimal formatting unchanged. Test ordinary ASCII letters only first.",
    "prediction": {
      "question": "or bl, 0x20 is inserted after mov bl, al (it sets bit 0x20 in the copy of the key code). What should uppercase A (0x41) now report?",
      "choices": [
        "0x61 even though the input echo still shows A",
        "0x41 because OR never changes data",
        "0x20 for every character"
      ],
      "answer": 0
    },
    "observe": "In the original, Shift+A reports 0x41. In the changed build, type Shift+A: DOS echoes A, then the report shows 0x61. Type a: it also reports 0x61. The label still says ASCII, but the value is the changed byte. To see the limit, press Enter (0x0D): by arithmetic it should report 0x2D, which is not a letter.",
    "question": "Why should this not be called a complete lowercase conversion?",
    "choices": [
      "OR also changes some non-letter bytes, so an input-range check is needed",
      "ASCII has no lowercase letters",
      "DOS automatically validates every bit mask"
    ],
    "answer": 0,
    "explanation": "Setting 0x20 maps A to Z onto a to z and leaves a to z unchanged. Other inputs can change unexpectedly. A robust converter first checks that the byte lies between A and Z.",
    "hint": "The report label still says ASCII, but the value is the changed byte. BL holds your copy, so later output calls do not overwrite it.",
    "stretch": "In free work add range checks for A and Z before OR. Test A, Z, a, 0 and @, and update the printed label to describe the transformation."
  },
  {
    "id": "dos-exit",
    "machineId": "dos",
    "machine": "DOS PC",
    "title": "Let a key end the input loop",
    "concept": "Conditional flow & DOS exit",
    "level": "Practice",
    "minutes": 20,
    "sample": "KEYPROOF.asm",
    "from": "    mov bl, al\n    mov dx, result\n    mov ah, 9\n    int 0x21\n    mov al, bl\n    mov cl, 4\n    shr al, cl\n    call nibble\n    mov al, bl\n    call nibble\n    mov dx, newline\n    mov ah, 9\n    int 0x21\n    jmp again\nnibble:",
    "to": "    cmp al, 113\n    je exit_program\n    mov bl, al\n    mov dx, result\n    mov ah, 9\n    int 0x21\n    mov al, bl\n    mov cl, 4\n    shr al, cl\n    call nibble\n    mov al, bl\n    call nibble\n    mov dx, newline\n    mov ah, 9\n    int 0x21\n    jmp again\nexit_program:\n    mov ax, 0x4c00\n    int 0x21\nnibble:",
    "introduction": "KEYPROOF loops forever until the workbench stops it. A COM program can instead return to DOS with INT 21h function 4Ch. An explicit conditional branch can choose when to exit.",
    "challenge": "Add a q check after the input call and an exit_program block before nibble:. After the input INT 21h, add cmp al, 113 and je exit_program before mov bl, al. After jmp again and before nibble:, add exit_program:, mov ax, 0x4c00 and int 0x21. Use the same four-space instruction indentation; 113 is lowercase q. Change no other lines.",
    "prediction": {
      "question": "A check for lowercase q (ASCII 113) is added: cmp al, 113 then je exit_program. What should typing q do in the changed program?",
      "choices": [
        "Return control to DOS instead of printing its hex report",
        "Restart the browser",
        "Delete the source project"
      ],
      "answer": 0
    },
    "observe": "Type A first and check the normal report. Then type lowercase q. DOS still echoes q, but no 0x71 report and no new \"> \" prompt from the program should follow. The program returns to the guest DOS; the emulator itself may keep running. This is lesson text: the workbench does not measure the exit. Use Stop before rebuilding.",
    "question": "Why does the program end with mov ax, 0x4c00 and int 0x21 rather than jumping to a random address?",
    "choices": [
      "It invokes DOS program termination with a return code",
      "It erases the COM file",
      "It stops the host computer"
    ],
    "answer": 0,
    "explanation": "AH=4Ch selects termination and AL=0 supplies a success return code. JE branches only when AL equals 113. The workbench records that the program started and drew a frame, not that it ended, so check the screen yourself.",
    "hint": "Make two separate edits. Start from the original KEYPROOF.asm, without the edits from earlier lessons, so the start text matches. Labels need no indentation, but keep the four-space instruction lines so the exact check matches. Use lowercase q, not Escape: Escape releases keyboard capture.",
    "stretch": "In free work choose another quit key or a nonzero exit code. Explain the difference between returning a guest program to DOS and stopping the emulator."
  },
  {
    "id": "dos-linebreaks",
    "machineId": "dos",
    "machine": "DOS PC",
    "title": "Separate reports with a blank line",
    "concept": "Control bytes & terminal layout",
    "level": "First steps",
    "minutes": 10,
    "sample": "KEYPROOF.asm",
    "from": "newline: db 13,10,\"> $\"",
    "to": "newline: db 13,10,13,10,\"> $\"",
    "introduction": "The output helper prints bytes until a dollar sign; the $ itself is not printed. Carriage return (13) moves the cursor to the left edge. Line feed (10) moves it down one line. The prompt is > followed by a space. A second 13,10 pair puts a blank line before the next prompt.",
    "challenge": "In newline:, change db 13,10,\"> $\" to db 13,10,13,10,\"> $\". Do not change the banner or the final dollar terminator.",
    "prediction": {
      "question": "newline: gains a second 13,10 pair (13,10 → 13,10,13,10 before the prompt, one extra line). What should differ after each reported character?",
      "choices": [
        "A blank line appears before the next prompt",
        "The input character changes case",
        "The program exits"
      ],
      "answer": 0
    },
    "observe": "In the original, type two ordinary letters and note the layout: each report is followed directly by the next prompt. In the changed build, type the same two letters. The reports keep the same ASCII values, but an extra blank line appears before each next prompt.",
    "question": "Why preserve the dollar sign at the end?",
    "choices": [
      "Function 09h scans until that terminator",
      "A dollar sign means a new paragraph",
      "The CPU uses it as an interrupt number"
    ],
    "answer": 0,
    "explanation": "The control bytes determine layout; the terminator determines where the DOS service stops reading. Keeping both roles explicit avoids accidentally printing bytes beyond the intended string.",
    "hint": "Only edit the newline: definition. This keeps the banner layout unchanged, so compare after typing rather than only on startup.",
    "stretch": "In free work remove only the carriage return and inspect the resulting cursor position. Restore it before continuing; different output devices may handle line feeds differently."
  },
  {
    // Uses its own bundled sample (src/examples/dos-move.asm), not KEYPROOF.asm.
    // dedicatedSample keeps its starting source separate from the DOS machine's default example.
    "id": "dos-position",
    "machineId": "dos",
    "machine": "DOS PC",
    "title": "Move a character across the text screen",
    "concept": "Text coordinates & BIOS calls",
    "level": "First steps",
    "minutes": 8,
    "sample": "dos-move.asm",
    "dedicatedSample": true,
    "from": "START_X equ 20",
    "to": "START_X equ 36",
    "introduction": "BIOS text mode 3 is a grid of 80 columns by 25 rows. Coordinates start at zero: column 0 is the left edge and row 0 is the top. This 16-bit NASM program sets the cursor with INT 10h function 02h (DH is the row, DL is the column), then draws a character with function 09h. START_X supplies the column for the @ character. A fixed ^ marker sits one row lower at column 20.",
    "challenge": "Change only START_X from 20 to 36. Keep the spacing, and leave START_Y, MARK_X and the rest of the source alone. Rebuild so the new column goes into a new .COM program.",
    "prediction": {
      "question": "START_X equ 20 → 36 (text columns on an 80-column screen, counted from 0). The @ starts at column 20, one row above the ^ marker, which stays at column 20. Where should the @ start after the edit?",
      "choices": [
        "16 columns to the right of the ^ marker, one row above it",
        "16 rows below the ^ marker",
        "In the same column, with a different colour"
      ],
      "answer": 0
    },
    "observe": "Compare the bright yellow @ on red with the cyan ^ marker. Before the edit they share column 20. After the rebuild the ^ stays put and the @ is 16 columns to its right (column 36), still one row above. If a measured box appears it reads the columns from the running screen; otherwise this is lesson text. The program waits for a key and ignores it. Escape releases keyboard capture.",
    "question": "Which register does the program load with START_X before calling the BIOS?",
    "choices": [
      "DL, the column",
      "DH, the row",
      "AH, the function number"
    ],
    "answer": 0,
    "explanation": "INT 10h function 02h takes the row in DH and the column in DL. START_X goes into DL, so it chooses the column. Function 09h then writes the character at the cursor without moving it. Text coordinates count character cells, not pixels, so an 80-column screen has columns 0 to 79.",
    "hint": "Find START_X near the top. Change only the number 20 to 36 on that line. MARK_X is the fixed marker and must stay at 20. Keep the value between 0 and 79 so the @ stays on the screen.",
    "stretch": "Try START_Y next and predict how many rows the @ will move. Then find the largest column that still fits and explain why column 80 would not."
  },
  {
    // Uses its own bundled sample (src/examples/dos-colour.asm), not KEYPROOF.asm or dos-move.asm.
    // The fixed lesson/machine/name/asset mapping is DEDICATED_SAMPLE_TARGETS below.
    "id": "dos-colour",
    "machineId": "dos",
    "machine": "DOS PC",
    "title": "Change a text colour",
    "concept": "Text attributes & colour",
    "level": "First steps",
    "minutes": 8,
    "sample": "dos-colour.asm",
    "dedicatedSample": true,
    "from": "FG_COLOUR equ 14",
    "to": "FG_COLOUR equ 12",
    "introduction": "In BIOS text mode 3 each character cell has one attribute byte. With VGA default attributes, the low four bits pick the character colour (0 to 15), the next three pick the background (0 to 7), and the top bit makes it blink. This program draws an @ on blue background 1 using FG_COLOUR. Colour 14 is yellow and 12 is light red. A ^ marker below stays yellow.",
    "challenge": "Change only FG_COLOUR from 14 to 12. Leave BG_COLOUR, the positions and MARK_FG alone, then rebuild.",
    "prediction": {
      "question": "FG_COLOUR equ 14 → 12 (VGA text colour numbers 0 to 15: 14 is yellow, 12 is light red). The @ and the ^ marker both start yellow. What should the edit change?",
      "choices": [
        "Only the @ colour, from yellow to light red",
        "The @ moves two columns left",
        "The blue background changes"
      ],
      "answer": 0
    },
    "observe": "Compare the @ with the ^ marker. Both start yellow. After the rebuild the @ is light red, with the same shape, place and blue background. The ^ stays yellow, so it is your fixed reference. There is no measured box for this lesson: judge the colour by eye. Escape releases keyboard capture.",
    "question": "Which part of the attribute byte does FG_COLOUR set?",
    "choices": [
      "The background, in the high four bits",
      "The foreground, in the low four bits",
      "The cursor column"
    ],
    "answer": 1,
    "explanation": "The attribute is background × 16 + foreground. The low four bits colour the glyph. In the high four bits, bits 4 to 6 colour the cell behind it and bit 7 is blink under default VGA attributes. Blue is background index 1, so the attribute is 0x1E (blink off), and changing 14 to 12 gives 0x1C. Only the glyph colour changes.",
    "hint": "Find FG_COLOUR near the top and change only 14 to 12. Keep it from 0 to 15. MARK_FG is the fixed marker colour and stays 14.",
    "stretch": "Try 10 or 15 and predict the colour first. Then set FG_COLOUR equal to BG_COLOUR in free work and explain why the @ disappears."
  },
  {
    // Uses its own bundled sample (src/examples/dos-boundary.asm), not KEYPROOF.asm, dos-move.asm or dos-colour.asm.
    // The fixed lesson/machine/name/asset mapping is DEDICATED_SAMPLE_TARGETS below.
    "id": "dos-boundary",
    "machineId": "dos",
    "machine": "DOS PC",
    "title": "Stop the @ at a new wall",
    "concept": "Text columns & comparisons",
    "level": "Practice",
    "minutes": 15,
    "sample": "dos-boundary.asm",
    "dedicatedSample": true,
    "from": "WALL_X equ 48",
    "to": "WALL_X equ 36",
    "introduction": "BIOS text mode 3 has 80 columns, numbered from 0. The @ starts fixed at column 20, row 10; the wall is drawn at column WALL_X+1 (49 now), and a Right move is checked against WALL_X.",
    "challenge": "Change WALL_X from 48 to 36 near the top of dos-boundary.asm, then rebuild.",
    "prediction": {
      "question": "WALL_X equ 48 → 36 (text columns 0 to 79; the wall is drawn at WALL_X + 1). The wall is originally at column 49 and the @ starts at column 20. Where should the wall be after the edit?",
      "choices": [
        "12 columns to the left, at column 37, with the @ still starting at column 20",
        "12 columns to the right, at column 61",
        "At column 37, with the @ starting 12 columns to the left"
      ],
      "answer": 0
    },
    "observe": "Before moving, the @ is at column 20, row 10 in both builds. The wall is at column 49 originally and 37 now. Press the Right arrow key repeatedly until the @ stops, then Left, then Right again: it stops at the same place each time. Note whether it stops beside the wall.",
    "question": "Why does the @ still start at column 20 after the edit?",
    "choices": [
      "The start position is fixed in the source and does not use WALL_X",
      "DOS ignores the wall until a key is pressed",
      "The wall is drawn after the @ and moves it"
    ],
    "answer": 0,
    "explanation": "WALL_X is an assembler constant, so one edit changes both the wall's drawn column and the column where a Right move is refused. The start column and row are separate fixed values. Text coordinates count character cells, not pixels. The edit changes the new .COM file, not the running program.",
    "hint": "Change the number 48 to 36 on the WALL_X line near the top. Keep it above 20 and at most 78 so the wall stays on screen. Focus the DOS keyboard first; Escape releases capture.",
    "stretch": "Try a wall at 30 and predict its column before you rebuild. Then explain what should happen if WALL_X were smaller than the start column 20."
  },
  {
    // Uses its own bundled sample (src/examples/spectrum-boundary.asm), not spectrum-lights.asm.
    // The fixed lesson/machine/name/asset mapping is DEDICATED_SAMPLE_TARGETS below.
    "id": "spectrum-boundary",
    "machineId": "spectrum",
    "machine": "ZX Spectrum",
    "title": "Move the square's wall",
    "concept": "Comparisons & attribute columns",
    "level": "Practice",
    "minutes": 15,
    "sample": "spectrum-boundary.asm",
    "dedicatedSample": true,
    "from": "WALL_X EQU 24",
    "to": "WALL_X EQU 18",
    "introduction": "The Spectrum colour grid has 32 columns, numbered from 0, and the square moves one 8-pixel cell at a time. It starts fixed at column 12, row 12; the wall is drawn at column WALL_X+1 (25 now), and a Right move is checked against WALL_X.",
    "challenge": "Change WALL_X from 24 to 18, then rebuild.",
    "prediction": {
      "question": "WALL_X EQU 24 → 18 (attribute columns 0 to 31; the wall is drawn at column WALL_X + 1). The wall is originally at column 25 and the square starts at column 12. Where should the wall be after the edit?",
      "choices": [
        "6 columns to the left, at column 19, with the square still starting at column 12",
        "6 columns to the right, at column 31",
        "At column 19, with the square starting 6 columns to the left"
      ],
      "answer": 0
    },
    "observe": "Before moving, the square is at column 12, row 12 in both builds. The wall is at column 25 originally (about three-quarters across) and 19 now (a little past halfway). Hold the Right arrow key, or tap it repeatedly, until the square stops, then Left, then Right again: it stops at the same wall.",
    "question": "Why does the square still start at column 12 after the edit?",
    "choices": [
      "The start position is fixed in the source and does not use WALL_X",
      "The Spectrum ignores the wall until the border changes",
      "The wall is drawn after the square and moves it"
    ],
    "answer": 0,
    "explanation": "WALL_X is an assembler constant, so one edit changes both the wall's drawn column and the column where a Right move is refused. The start column and row are separate fixed values. The square moves in whole attribute cells, not pixels. The edit changes the new program, not the running one.",
    "hint": "Change the number 24 to 18 on the WALL_X line near the top. Keep it above 12 and at most 30 so the wall stays on screen. This homebrew does not need a Spectrum ROM. Escape releases keyboard capture.",
    "stretch": "Try a wall at 28 and predict its column before you rebuild. Then explain what should happen if WALL_X were smaller than the start column 12."
  },
  {
    "id": "atari2600-boundary",
    "machineId": "atari2600",
    "machine": "Atari 2600",
    "title": "Stop the lantern at a new limit",
    "concept": "Unsigned compare & carry",
    "level": "Practice",
    "minutes": 15,
    "sample": "signal-garden.asm",
    "from": "cmp #142",
    "to": "cmp #110",
    "introduction": "In Inputs, the Right check compares xpos with 142. CMP sets carry when xpos is at least that value, and BCS Left (a branch to the code labelled Left, not a move left) skips INC xpos. No wall is drawn: the lantern just stops. xpos is a timed-positioning coordinate, not a screen pixel.",
    "challenge": "In Inputs, change CMP #142 to CMP #110 in the Right check, then rebuild.",
    "prediction": {
      "question": "CMP #142 → CMP #110 in the Right check (xpos units, not screen pixels; the limit is 32 lower). Where should holding Right stop the lantern in the changed build?",
      "choices": [
        "Sooner, because the xpos limit is 32 lower",
        "In the same place, because only the start position matters",
        "At the right edge, then wrap to the left"
      ],
      "answer": 0
    },
    "observe": "Hold the Right arrow key, or tap it repeatedly, in each build until the lantern stops. The changed build stops sooner, 32 xpos units earlier; the exact pixel distance is not measured here. Move left, then Right again: it stops at the same limit.",
    "question": "What happens to xpos after CMP #110 on the Right check?",
    "choices": [
      "xpos is unchanged. BCS skips INC xpos once xpos is at least 110",
      "xpos becomes the difference from 110",
      "The lantern is blocked in both directions"
    ],
    "answer": 0,
    "explanation": "CMP sets flags without changing xpos. Carry is set when unsigned xpos is at least the operand, so BCS Left skips INC xpos at the limit. The Left check has its own comparison, so the lantern can move away. A new compare value adds no instructions, so the timed drawing loop is untouched.",
    "hint": "CMP #142 appears once, in the Right check right before BCS Left. The other CMP values are the left, down and up limits and the bitmap row test. Enter resets the lantern.",
    "stretch": "In free work move the left limit as well, then test both limits. Keep START_X between them and predict where the lantern stops before each run."
  }
];

export const LEARNING_PATHS = Object.freeze([
  {
    "machineId": "gameboy",
    "title": "Game Boy",
    "lessons": [
      "ghost-position",
      "ghost-height",
      "gameboy-palette",
      "gameboy-tiles",
      "gameboy-boundary",
      "gameboy-files"
    ]
  },
  {
    "machineId": "dos",
    "title": "DOS PC",
    "lessons": [
      "dos-banner",
      "dos-linebreaks",
      "dos-position",
      "dos-colour",
      "dos-noecho",
      "dos-lowercase-hex",
      "dos-letter-mask",
      "dos-exit",
      "dos-boundary"
    ]
  },
  {
    "machineId": "nes",
    "title": "NES",
    "lessons": [
      "nes-palette",
      "nes-position",
      "nes-tile-choice",
      "nes-stars",
      "nes-boundary",
      "nes-sprite-flip"
    ]
  },
  {
    "machineId": "c64",
    "title": "Commodore 64",
    "lessons": [
      "c64-background",
      "c64-position",
      "c64-fire-colour",
      "c64-star-tile",
      "c64-boundary",
      "c64-sprite-art"
    ]
  },
  {
    "machineId": "atari",
    "title": "Atari 800",
    "lessons": [
      "atari-colour",
      "atari-position",
      "atari-background",
      "atari-ripples",
      "atari-boundary",
      "atari-beacon-shape"
    ]
  },
  {
    "machineId": "atari2600",
    "title": "Atari 2600",
    "lessons": [
      "atari2600-colour",
      "atari2600-position",
      "atari2600-height",
      "atari2600-playfield",
      "atari2600-bitmap",
      "atari2600-fire-mask",
      "atari2600-boundary"
    ]
  },
  {
    "machineId": "spectrum",
    "title": "ZX Spectrum",
    "lessons": [
      "spectrum-attributes",
      "spectrum-cell",
      "spectrum-bitmap",
      "spectrum-brightness",
      "spectrum-delay",
      "spectrum-fire-border",
      "spectrum-boundary"
    ]
  }
].map(path => Object.freeze({...path, lessons:Object.freeze(path.lessons)})));
// Each course advances within its machine; its final lesson leads to the next
// course. Selecting a lesson still never switches machines or replaces source.
const allLessons = [...foundationLessons, ...extendedLessons];
export const LEARNING_LESSONS = Object.freeze(LEARNING_PATHS.flatMap((path, courseIndex) =>
  path.lessons.map((id, index) => lesson({...allLessons.find(item => item.id === id),
    courseStep:index + 1, courseLength:path.lessons.length,
    next:path.lessons[index + 1] || LEARNING_PATHS[(courseIndex + 1) % LEARNING_PATHS.length].lessons[0],
  }))));
export const lessonById = id => LEARNING_LESSONS.find(item => item.id === id) || null;
export function lessonVariant(lesson, source) {
  if (typeof source !== 'string' || source.indexOf(lesson.from) < 0 || source.indexOf(lesson.from) !== source.lastIndexOf(lesson.from)) return null;
  return source.replace(lesson.from, lesson.to);
}

// Dedicated lesson samples. A dedicated lesson starts from its own bundled example, never the machine's default one.
// This one fixed table names, for each such lesson, its computer, sample file name and bundled asset path. Learning state
// trusts only these entries, and room.js fetches only the same literal paths (a test keeps the two in step). Nothing here is
// derived from a lesson field, a sample event or the learner, so no arbitrary path can be fetched or trusted.
export const DOS_POSITION_SAMPLE_ASSET = './examples/dos-move.asm';
export const DOS_COLOUR_SAMPLE_ASSET = './examples/dos-colour.asm';
export const DOS_BOUNDARY_SAMPLE_ASSET = './examples/dos-boundary.asm';
export const SPECTRUM_BOUNDARY_SAMPLE_ASSET = './examples/spectrum-boundary.asm';
export const DEDICATED_SAMPLE_TARGETS = Object.freeze({
  'dos-position': Object.freeze({machineId:'dos', sample:'dos-move.asm', asset:DOS_POSITION_SAMPLE_ASSET}),
  'dos-colour': Object.freeze({machineId:'dos', sample:'dos-colour.asm', asset:DOS_COLOUR_SAMPLE_ASSET}),
  'dos-boundary': Object.freeze({machineId:'dos', sample:'dos-boundary.asm', asset:DOS_BOUNDARY_SAMPLE_ASSET}),
  'spectrum-boundary': Object.freeze({machineId:'spectrum', sample:'spectrum-boundary.asm', asset:SPECTRUM_BOUNDARY_SAMPLE_ASSET}),
});
// The exact target for a catalog lesson, or null. Own keys only, and the lesson must agree with the table.
export const dedicatedSampleTarget = lesson => {
  if (!lesson || lesson.dedicatedSample !== true || typeof lesson.id !== 'string' || !Object.hasOwn(DEDICATED_SAMPLE_TARGETS, lesson.id)) return null;
  const target = DEDICATED_SAMPLE_TARGETS[lesson.id];
  return target.machineId === lesson.machineId && target.sample === lesson.sample ? target : null;
};
for (const lesson of LEARNING_LESSONS) {
  if (lesson.dedicatedSample === true && !dedicatedSampleTarget(lesson)) throw new Error(`Dedicated sample lesson ${lesson.id} has no matching fixed target`);
}
for (const id of Object.keys(DEDICATED_SAMPLE_TARGETS)) {
  if (!dedicatedSampleTarget(lessonById(id))) throw new Error(`Dedicated sample target ${id} does not match a dedicated lesson`);
}

// Goals map what a learner wants to do onto one existing native lesson per computer. Each entry names the exact lesson ID;
// nothing is derived, aliased or invented, and a computer with no honest match is simply absent (a gap). Lesson IDs,
// revisions and saved-completion records are untouched: a goal only chooses which existing lesson to open.
const goalEntry = (id, label, lessons, notes = {}) => Object.freeze({id, label,
  lessons:Object.freeze({...lessons}), notes:Object.freeze({...notes})});
export const LEARNING_GOALS = Object.freeze([
  goalEntry('move', 'Move a character', {
    gameboy:'ghost-position', nes:'nes-position', c64:'c64-position', atari:'atari-position',
    atari2600:'atari2600-position', spectrum:'spectrum-cell', dos:'dos-position',
  }, {
    spectrum:'The Spectrum square moves in whole 8-pixel attribute cells, not single pixels.',
  }),
  goalEntry('limit', 'Stop at a wall', {
    gameboy:'gameboy-boundary', nes:'nes-boundary', c64:'c64-boundary', atari:'atari-boundary',
    atari2600:'atari2600-boundary', spectrum:'spectrum-boundary', dos:'dos-boundary',
  }, {
    atari2600:'The Atari 2600 draws no wall here. The lantern stops moving at the new limit.',
  }),
  goalEntry('colour', 'Change a colour', {
    gameboy:'gameboy-palette', nes:'nes-palette', c64:'c64-background', atari:'atari-colour',
    atari2600:'atari2600-colour', spectrum:'spectrum-attributes', dos:'dos-colour',
  }, {
    gameboy:'The Game Boy shows four shades, and this palette edit appears after pressing Z.',
    dos:'The DOS PC changes only the text foreground. The background stays blue.',
  }),
]);
for (const goal of LEARNING_GOALS) {
  for (const [machineId, lessonId] of Object.entries(goal.lessons)) {
    const target = lessonById(lessonId);
    if (!target || target.machineId !== machineId) throw new Error(`Goal ${goal.id} maps ${machineId} to a lesson that is not its own: ${lessonId}`);
  }
}
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const goalById = id => LEARNING_GOALS.find(goal => goal.id === id) || null;
export const goalLessonId = (goalId, machineId) => {
  const goal = goalById(goalId);
  return goal && hasOwn(goal.lessons, machineId) ? goal.lessons[machineId] : null;
};
export const goalLesson = (goalId, machineId) => {
  const id = goalLessonId(goalId, machineId);
  return id ? lessonById(id) : null;
};
export const goalNote = (goalId, machineId) => {
  const goal = goalById(goalId);
  return goal && hasOwn(goal.notes, machineId) ? goal.notes[machineId] : '';
};
// Computers that have no lesson for this goal. Reported to the learner; never filled with a near match.
export const goalGaps = goalId => goalById(goalId) ? LEARNING_PATHS.map(path => path.machineId).filter(machineId => !goalLessonId(goalId, machineId)) : [];
export const LEARNING_STEPS = Object.freeze(['Open the example','Make a prediction','Run the original','Edit real source','Build and run your change','Compare and explain','Challenge complete']);
