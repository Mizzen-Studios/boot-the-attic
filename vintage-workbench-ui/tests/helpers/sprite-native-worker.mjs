import {parentPort} from 'node:worker_threads';
import {runNativeCase} from './sprite-native-case.mjs';

let active;
parentPort.on('message', async message => {
  if (message?.type === 'cancel' && message.id === active?.id) {
    active.controller.abort(new Error('Native test cancelled.'));
    return;
  }
  if (message?.type !== 'run' || active) throw new Error('Unexpected or overlapping native case.');
  const {id, input} = message;
  const controller = new AbortController();
  active = {id, controller};
  const stage = async (name, operation) => {
    controller.signal.throwIfAborted();
    parentPort.postMessage({type: 'stage-start', id, name});
    const started = performance.now();
    const result = await operation();
    controller.signal.throwIfAborted();
    parentPort.postMessage({type: 'stage-end', id, name, elapsedMs: performance.now() - started});
    return result;
  };
  try {
    const result = await runNativeCase(input, {stage, signal: controller.signal});
    controller.signal.throwIfAborted();
    parentPort.postMessage({type: 'result', id, result});
  } catch (error) {
    parentPort.postMessage({type: 'error', id, error: {name: error.name, message: error.message, stack: error.stack}});
  } finally {active = undefined;}
});
parentPort.postMessage({type: 'ready'});
