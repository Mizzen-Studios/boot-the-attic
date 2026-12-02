'use strict';
// Static CSS check only; not a browser or WebGL layout test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'room-immersive.css'), 'utf8');

const rule = css.match(/@media\(max-width:760px\),\(max-height:520px\)\{\s*(body\.flat-room\[data-screen\]:not\(\[data-screen="machine"\]\) #webglFallback:not\(:focus-within\))\{([^}]*)\}/);
assert.ok(rule, 'compact active-workbench fallback rule exists');
assert.match(rule[2], /clip-path:inset\(50%\)/, 'notice is clipped, not display:none, so it stays in the accessibility tree');
assert.doesNotMatch(rule[2], /display:none|visibility:hidden/);
assert.match(rule[1], /^body\.flat-room\[data-screen\]/, 'scoped to the flat room with an active screen');
console.log('flat-room fallback overlap CSS ok');
