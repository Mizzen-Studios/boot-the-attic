# Independent code review

Reviewed the optional VICE bridge, core/media adapter, browser Worker/adapter,
controls and room integration. Source packaging was checked separately.

1. P1: upstream defaults allowed floppy/EasyFlash writes into MEMFS, while Stop
   discards the instance and no current-disk export exists. Fixed by explicit
   write-protection options and checked read-only disk resources before stepping.
   UI/runtime output says disks are protected and other cartridge saves are
   temporary. This does not claim all writable cartridges are blocked.
2. P2: import T64 in VICE, switch to chips, then Run imported accepted the tape
   header as a PRG address. Fixed by revalidating at room startup and rejecting
   non-PRG provided filenames at the chips adapter boundary. Regression retained.
3. Remaining qualification: GMod2 and other cartridge EEPROM persistence is not
   implemented. The UI and documentation explicitly disclose temporary saves.

Reviewer: 41 focused cases before fixes; 27 adapter/media/workbench cases after
fixes. Subsequent verification rebuilt the native protection code twice from sanitized
source, copied the identical canonical output and passed 44 final focused cases,
including 21 new VICE cases. Real WASM/Node Worker and synthetic DOM coverage is
not a real-browser or general game-compatibility result.

4. Distribution review found unverified embedded MUS driver and internal font
   arrays outside the firmware directories. Follow-up source review found a
   bundled EasyFlash EAPI executable. All were removed before compiling the final
   binary; the affected optional behavior is disabled or uses cartridge-supplied
   bytes. Two clean builds match, four package checks and 46 focused runtime
   cases pass. The final audit records zero distinctive removed-array matches.
