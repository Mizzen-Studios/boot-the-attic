import {releaseRuntime} from '../../src/runtime-release.mjs';
const stopped:Promise<void>=releaseRuntime({stop(){}});
const disposed:Promise<void>=releaseRuntime({async stop(){},async dispose(){await Promise.resolve();}});
void stopped;void disposed;
