import { compileAtari2600InWorker } from './atari2600-compiler-core.mjs';
let started = false;
self.onmessage = async ({ data }) => {
  if (started) return;
  started = true;
  try {
    const result = await compileAtari2600InWorker(data?.source);
    self.postMessage({ ok: true, result }, [result.program.buffer]);
  } catch (error) {
    self.postMessage({ ok: false, error: error.message || 'Atari2600 compilation failed.', diagnostics: error.diagnostics || [String(error)] });
  }
};
