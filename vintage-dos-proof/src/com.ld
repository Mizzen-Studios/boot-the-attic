/* DOS loads a .COM image at CS:0100h, after its 256-byte PSP. */
OUTPUT_FORMAT(binary)
ENTRY(_start)
SECTIONS {
    . = 0x100;
    .text : { *(.text) }
    /DISCARD/ : { *(.data) *(.bss) *(.comment) *(.note*) }
}
