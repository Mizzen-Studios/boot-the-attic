import { compileAtari800InWorker } from './atari800-compiler-core.mjs';
let started = false;
self.onmessage = async ({ data }) => {
  if (started) return;
  started = true;
  try {
    const result = await compileAtari800InWorker(data?.source);
    self.postMessage({ ok: true, result }, [result.program.buffer]);
  } catch (error) {
    self.postMessage({ ok: false, error: error.message || 'Atari800 compilation failed.', diagnostics: error.diagnostics || [String(error)] });
  }
};
