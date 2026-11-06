import { compileSpectrumInWorker } from './spectrum-compiler-core.mjs';
let started = false;
self.onmessage = async ({ data }) => {
  if (started) return;
  started = true;
  try {
    const result = await compileSpectrumInWorker(data?.source);
    self.postMessage({ ok: true, result }, [result.program.buffer]);
  } catch (error) {
    self.postMessage({ ok: false, error: error.message || 'Spectrum compilation failed.', diagnostics: error.diagnostics || [String(error)] });
  }
};
