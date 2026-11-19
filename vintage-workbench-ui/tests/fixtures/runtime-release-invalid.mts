import {releaseRuntime} from '../../src/runtime-release.mjs';
releaseRuntime({dispose(){}});
releaseRuntime({stop(){},dispose:7});
const result:Promise<string>=releaseRuntime({stop(){}});
