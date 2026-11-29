"""Stage pre-fetch and retirement hooks against Atari800 7.2.1 only."""
from pathlib import Path
import sys

path=Path(sys.argv[1])
source=path.read_text()
anchor="/* 6502 registers. */"
hook="""/* Workbench debugger hooks. The asynchronous browser build may suspend
 * here without unwinding guest hardware state. The optional native harness
 * implements the same callbacks synchronously. */
#ifdef ATTIC_DEBUG_HOOKS
void ATTIC_DebugBefore(UWORD pc, UBYTE a, UBYTE x, UBYTE y, UBYTE s, UBYTE p);
void ATTIC_DebugRetired(int opcode);
#endif

"""
def replace(old,new):
 global source
 if source.count(old)!=1:
  raise RuntimeError('Unexpected Atari800 revision at '+old[:70])
 source=source.replace(old,new)

replace(anchor,hook+anchor)
start="\t\tinsn = GET_CODE_BYTE();\n\n#ifdef MONITOR_BREAKPOINTS"
replace(start,"""#ifdef ATTIC_DEBUG_HOOKS
		/* The IRQ check above has already selected the real next instruction.
		 * Do not fetch, tick, or write through the debugger. */
		CPU_GetStatus();
		ATTIC_DebugBefore(GET_PC(),A,X,Y,S,CPU_regP);
#endif
\t\tinsn = GET_CODE_BYTE();
#ifdef ATTIC_DEBUG_HOOKS
		/* Optimized opcode handlers reuse insn, so keep the fetched opcode. */
		const int attic_debug_opcode = insn;
#endif

#ifdef MONITOR_BREAKPOINTS""")
end="""#ifdef MONITOR_PROFILE
		{
			int cyc = ANTIC_xpos - old_xpos;"""
replace(end,"""#ifdef ATTIC_DEBUG_HOOKS
		ATTIC_DebugRetired(attic_debug_opcode);
#endif

""" + end)
path.write_text(source)
