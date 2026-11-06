import { compileC64InWorker } from './c64-compiler-core.mjs';
let started = false;
self.onmessage = async ({ data }) => {
  if (started) return;
  started = true;
  try {
    const result = await compileC64InWorker(data?.source);
    self.postMessage({ ok: true, result }, [result.program.buffer]);
  } catch (error) {
    self.postMessage({ ok: false, error: error.message || 'C64 compilation failed.', diagnostics: error.diagnostics || [String(error)] });
  }
};
