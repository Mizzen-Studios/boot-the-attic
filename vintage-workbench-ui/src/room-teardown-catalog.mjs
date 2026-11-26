// Pure teardown metadata. No imports, no THREE, no PCB builders.
// Chip lists here hold only the literal entries authored in the catalog itself.
// Entries that live beside the heavy builders (e.g. NES_SWITCH_CHIPS) are appended
// by room-teardown.mjs when it composes the full TEARDOWNS map.

/** Chip explanations for the photographed board revisions (base entries only). */
export const TEARDOWN_BASE = {
  nes:{name:'Nintendo NES',revision:'Front-loading NES · NES-CPU-07',size:[.76,.54,.19],shell:'#b9bab6',board:'#205b42',chips:[
    ['cpu','RP2A03G · U6','CPU + audio','Runs 6502-family game code. The same chip generates the NES sound channels.'],
    ['ppu','RP2C02G-0 · U5','Picture processing unit','Fetches tile and sprite data and draws the TV picture.'],
    ['ram','CPU RAM','Working memory','Holds 2 KiB of temporary game data, including counters and positions.'],
    ['vram','Nametable RAM','Background map','Stores the tile numbers and attributes that arrange a background on screen.'],
    ['cart','Game Pak connection','Cartridge interface','The removable 72-pin connector joins the front-loading Game Pak tray to the mainboard.'],
    ['expansion','Expansion connector','Bottom expansion port','This separate connector is reached from underneath the console; it is not where the Game Pak plugs in.'],
  ]},
  gameboy:{name:'Game Boy',revision:'Original Game Boy · DMG-CPU-04',size:[.70,1.16,.18],shell:'#a9aaa3',board:'#2d6748',vertical:true,chips:[
    ['cpu','DMG-CPU B · U1','System chip','Runs the game and contains the logic for the LCD picture and sound. The graphics and sound units aren’t separate chips.'],
    ['wram','LH5264TN-L · U3','Working memory','Holds 8 KiB of temporary data such as scores and positions.'],
    ['vram','LH5264TN-L · U2','Graphics memory','Stores tiles and tile maps for the LCD.'],
    ['amp','IR3R40 · U4','Speaker driver','Boosts the sound signal so it can drive the small speaker.'],
    ['bias','Sharp IR3E02','LCD bias generator','Supplies the bias voltages the LCD needs to display the picture.'],
    ['speaker','Speaker','Sound output','Turns the amplified electrical signal into sound.'],
  ]},
  spectrum:{name:'ZX Spectrum',revision:'ZX Spectrum 48K · Issue 4B',size:[.92,.56,.07],shell:'#292c33',board:'#286443',chips:[
    ['cpu','NEC D780C-1 · IC2','Z80-compatible CPU','Runs BASIC or machine code and reads and writes the computer’s memory.'],
    ['ula','ULA','Display and I/O','Builds the TV picture from RAM and handles signals for the keyboard, cassette and beeper.'],
    ['lowram','Lower RAM','Screen and working memory','The first 16 KiB of RAM includes the screen bitmap and colour attributes.'],
    ['highram','Upper RAM','Extra working memory','Adds 32 KiB of storage for programs and data; the original 16K model did not have it.'],
    ['rom','16 KiB ROM','Firmware','Contains the built-in BASIC interpreter and firmware routines.'],
  ]},
  c64:{name:'Commodore 64',revision:'Commodore 64 · ASSY 250407 Rev. B',size:[1.42,.65,.18],shell:'#b4a385',board:'#35663b',chips:[
    ['cpu','MOS 6510','CPU','Runs 6502-family instructions. Its built-in I/O port helps decide which ROM or RAM is visible to programs.'],
    ['vic','VIC-II shield','Video chip underneath','Select to lift the cap and expose the socketed VIC-II, its clock circuit and nearby passives. The cap also helps carry heat away from the chip. Positions and routing are a Rev. B replica comparison.'],
    ['sid','SID','Sound synthesizer','Makes sound with three voices, waveform controls and a filter.'],
    ['cia','6526 CIA pair','I/O and timers','Scans the keyboard and joysticks, handles ports and provides timers.'],
    ['ram','DRAM bank','Working memory','Stores the program and its working data. The VIC-II also reads graphics data from RAM.'],
    ['rom','Firmware ROMs','Startup and characters','Hold the KERNAL routines, BASIC and built-in character patterns.'],
  ]},
  dos:{name:'DOS PC',revision:'IBM PC 5150 · 16–64 KB board',size:[1.21,.73,.20],shell:'#d5c7a9',board:'#226548',chips:[
    ['cpu','Intel 8088','CPU','Runs x86 instructions. Its external 8-bit data bus moves one byte at a time.'],
    ['pic','8259A','Interrupt controller','Prioritises hardware requests such as keyboard events and signals the CPU.'],
    ['timer','8253','Interval timer','Provides the system clock tick and timing for the PC speaker.'],
    ['ram','DRAM banks','Working memory','Hold DOS, programs and temporary data while the computer is on.'],
    ['rom','BIOS ROM','Firmware','Starts the machine and offers basic keyboard, display and disk services.'],
    ['slots','Expansion slots','Add-in cards','Connect display, disk and other adapter cards to the system bus.'],
  ]},
  atari:{name:'Atari 800',revision:'Atari 800 · motherboard and cards',size:[1.48,.76,.20],shell:'#c8b58f',board:'#327052',chips:[
    ['cpu','6502 · C014377','CPU','Runs the game and operating system instructions.'],
    ['antic','ANTIC · C012296','Display list processor','Reads a list of display instructions and fetches graphics data so the CPU doesn’t have to draw every line.'],
    ['gtia','GTIA · C014805','TV graphics chip','Turns ANTIC data into the TV picture and combines colour, player/missile graphics and collision information.'],
    ['pokey','POKEY · C012294','Sound and input','Generates four sound channels, reads the keyboard and paddles, and handles serial I/O.'],
    ['atariOs1','A401 · 4 KiB ROM','Atari OS firmware','Holds one half of the 8 KiB operating system ROM.'],
    ['atariOs2','A403 · 4 KiB ROM','Atari OS firmware','Holds the other half of the 8 KiB operating system ROM.'],
    ['atariFp','A402 · 2 KiB ROM','Floating-point library','Contains reusable routines for working with fractional numbers, used by Atari BASIC.'],
    ['ram','16 KiB RAM card','Working memory','Stores programs, graphics data and the ANTIC display list. Additional cards expanded total RAM.'],
    ['pia','PIA · C014795','Peripheral interface','Reads digital joystick directions and provides control lines for the Atari serial interface.'],
    ['slots','Memory and OS card sockets','Memory and firmware','Three rear sockets accept removable RAM cards. The front socket, nearest the keyboard, accepts the 10 KiB OS personality card.'],
    ['cart','Cartridge sockets','Game and program connection','Connect software cartridges to the computer.'],
  ]},
  atari2600:{name:'Atari 2600',revision:'Atari 2600 · four-switch Rev. 16',size:[.92,.53,.17],shell:'#40352c',board:'#456438',chips:[
    ['cpu','MOS 6507','CPU','Runs 6502-family instructions. The game must time its writes to the video chip as the TV draws each scanline.'],
    ['tia','TIA','Video and sound','Creates the TV picture and sound, detects collisions and reads some controller signals.'],
    ['riot','MOS 6532 RIOT','RAM, I/O and timer','Provides 128 bytes of RAM, a timer and digital I/O for joysticks and console switches.'],
    ['r234','R234 · 820 Ω','TIA blanking resistor','The Rev. 16 board has this resistor between TIA pins 6 and 9. It is the grey, red, brown and gold axial part beside the TIA.'],
    ['cart','Cartridge connector','Game connection','Connects the cartridge ROM and any extra cartridge hardware to the console.'],
  ]},
};

export const TEARDOWN_IDS = Object.freeze(Object.keys(TEARDOWN_BASE));
export const hasTeardown = id => typeof id === 'string' && Object.hasOwn(TEARDOWN_BASE, id);

export const IBM_MODEL_F_KEY='ibm-model-f-type2';
