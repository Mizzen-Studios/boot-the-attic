// Dependency-free teardown entry. It has no static imports, so the room scene can
// fetch it in one small request. It then starts the chosen machine's exhibit
// modules, the common board modules and the builder shell (room-teardown-load.mjs)
// together, instead of fetching the machine modules only after the shell and its
// static graph have evaluated.

/** The modules whose exports each machine's spec and exhibit builders use. */
export const MACHINE_MODULES = {
  nes:()=>[import('./room-nes-switch-fitted.mjs'),import('./room-nes-switch.mjs'),import('./room-nes-rf-optical.mjs'),import('./room-nes-004.mjs'),
    import('./room-nes-cpu07-rear.mjs'),import('./room-nes-installed.mjs')],
  gameboy:()=>[import('./room-dmg-lcd06.mjs'),import('./room-dmg-a2-power.mjs'),import('./room-dmg-cpu04-rear.mjs'),import('./room-dmg-cpu06.mjs'),
    import('./room-dmg-jack03.mjs')],
  spectrum:()=>[import('./room-spectrum-rf.mjs'),import('./room-spectrum-keyboard-membrane.mjs')],
  c64:()=>[import('./room-c64-rf-study.mjs'),import('./room-c64-keyboard-board.mjs'),import('./room-c64-replica.mjs')],
  dos:()=>[import('./room-ibm5150-psu.mjs'),import('./room-ibm-model-f.mjs'),import('./room-ibm-tandon-drive.mjs'),import('./room-ibm-fdc.mjs'),
    import('./room-ibm5150-installed.mjs'),import('./room-ibm-mda.mjs')],
  atari:()=>[import('./room-atari-power-board.mjs'),import('./room-atari-installed.mjs'),import('./room-atari-keyboard.mjs')],
  atari2600:()=>[import('./room-atari-cx40-board.mjs'),import('./room-atari-rf-b.mjs'),import('./room-atari2600-optical.mjs')],
};

/** Static dependencies of the builder shell that every machine needs. Started early so they fetch beside it. */
const COMMON_MODULES=()=>[import('./room-board-photos.mjs'),import('./room-teardown-catalog.mjs'),import('./room-teardown-case.mjs'),
  import('./room-board-mesh-core.mjs')];

/** Resolves a synchronous board builder; same contract as room-teardown-load.mjs. */
export async function loadTeardownBuilder(id){
  const load=Object.hasOwn(MACHINE_MODULES,id)?MACHINE_MODULES[id]:null;
  if(!load)throw new Error('No teardown is available for "'+id+'"');
  // Everything starts synchronously, before the first await.
  const started=Promise.all(load());
  const shell=import('./room-teardown-load.mjs');
  // A warm-up failure surfaces through the shell import, which needs the same modules.
  for(const warm of COMMON_MODULES())warm.catch(()=>{});
  // Both promises are awaited together, so neither can reject unhandled.
  const [{loadTeardownBuilder:build}]=await Promise.all([shell,started]);
  return build(id,started);
}
