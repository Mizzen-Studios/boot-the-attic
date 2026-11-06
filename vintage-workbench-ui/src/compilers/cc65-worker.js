import { compileInWorker } from './cc65-core.mjs';
let started = false;
self.onmessage = async ({ data }) => {
  if (started) return;
  started = true;
  try {
    const result = await compileInWorker(data?.source);
    self.postMessage({ ok: true, result }, [result.program.buffer]);
  } catch (error) {
    self.postMessage({ ok: false, error: error.message || 'NES compilation failed.', diagnostics: error.diagnostics || [String(error)] });
  }
};
