// Session-only evidence for the optional Ghost Garden lesson. Never infer a
// successful run from a click, compile alone, timer, or an old native output.
export const CREATION_STEPS = Object.freeze([
  'Load Ghost Garden', 'Run the original', 'Edit START_X', 'Rebuild your edit',
  'Open build evidence', 'Start a native download', 'Reimport those bytes', 'Run the imported cartridge',
]);
export function startXToken(source) {
  const matches = [...String(source).matchAll(/^DEF START_X[\t ]+EQU[\t ]+(\d+)(?=[\t ]*(?:;|$))/gm)];
  if (matches.length !== 1) return null;
  const match = matches[0], offset = match[0].length - match[1].length;
  return { value: Number(match[1]), start: match.index + offset, end: match.index + match[0].length };
}
export function createFirstCreationState() {
  let active = false, sample = null, original = null, edited = null;
  let inspected = null, exported = null, imported = null, replayed = null, importMismatch = false;
  const runs = new Map();
  const variant = () => {
    const token = startXToken(sample);
    return token?.value === 80 ? sample.slice(0, token.start) + '96' + sample.slice(token.end) : null;
  };
  function observe(type, event = {}) {
    if (type === 'sample' && event.machineId === 'gameboy' && startXToken(event.source)?.value === 80) sample = event.source;
    if (!active || event.machineId !== 'gameboy') return;
    const build = event.build;
    if (['started', 'frame'].includes(type) && build?.binarySha256) {
      const run = runs.get(event.epoch) || { build, started: false, frame: false };
      if (run.build !== build) return;
      run[type] = true;
      runs.set(event.epoch, run);
      // A new session can invalidate older incomplete sessions, never complete them.
      if (runs.size > 8) runs.delete(runs.keys().next().value);
      if (!run.started || !run.frame) return;
      if (build.kind === 'compiled' && sample && build.source === sample) original = build;
      if (original && build.kind === 'compiled' && build.source === variant() && build.binarySha256 !== original.binarySha256) edited = build;
      if (imported && build.kind === 'imported' && build.binarySha256 === imported) replayed = imported;
    }
    if (type === 'inspect' && edited && build?.kind === 'compiled' && build.source === variant() && build.binarySha256 === edited.binarySha256) inspected = build.binarySha256;
    if (type === 'export' && edited && inspected === edited.binarySha256 && build?.kind === 'compiled' && build.source === variant() && build.binarySha256 === inspected) exported = inspected;
    if (type === 'import' && exported) {
      imported = build?.kind === 'imported' && build.binarySha256 === exported ? exported : null;
      replayed = null;
      importMismatch = imported === null;
    }
  }
  return {
    start() { active = true; },
    reset() { active = true; original = edited = inspected = exported = imported = replayed = null; importMismatch = false; runs.clear(); },
    observe,
    snapshot({ machineId, source, build } = {}) {
      const expected = variant();
      let step = !sample || (!original && source !== sample) ? 0
        : !original ? 1 : source !== expected ? 2 : !edited ? 3
        : inspected !== edited.binarySha256 ? 4 : exported !== edited.binarySha256 ? 5
        : imported !== edited.binarySha256 ? 6 : replayed !== edited.binarySha256 ? 7 : 8;
      // Inspect/export only the editor's actual current build, never an unrelated
      // imported cartridge or failed/replaced build from another source.
      if (step >= 4 && step <= 5 && (build?.kind !== 'compiled' || build.source !== expected || build.binarySha256 !== edited?.binarySha256)) step = 3;
      return { active, step, wrongMachine: machineId !== 'gameboy', sourceMatches: source === sample || source === expected,
        expected, original, edited, inspected, exported, imported, replayed, importMismatch };
    },
  };
}
