/* v86 scheduling worker, extracted without timing changes from upstream
 * src/main.js at 315b2b0b758703ef0e6cc7b4088d6068f83f3c20.
 * Copyright (c) 2012, The v86 contributors. BSD-2-Clause; see LICENSE.
 * External file adaptation: Second Life prototype, 2026-11-06.
 */
let timeout;
globalThis.onmessage = function(e)
{
    const t = e.data.t;
    timeout = timeout && clearTimeout(timeout);
    if(t < 1) postMessage(e.data.tick);
    else timeout = setTimeout(() => postMessage(e.data.tick), t);
};
