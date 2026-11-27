import assert from 'node:assert/strict';
import {test} from 'node:test';
import {paletteViewportLimit} from '../src/modern-workbench.mjs';

const match = {layoutHeight:844,vvHeight:420,vvTop:0,vvScale:1,paletteTop:48,paletteRatio:1};
test('workbench palette stays inside a visual-only keyboard viewport',()=>{
  assert.equal(paletteViewportLimit(match),368);
  assert.equal(paletteViewportLimit({...match,vvTop:80}),448);
});
test('zoom, perspective transforms, browsers that already resize layout and invalid metrics use CSS fallback',()=>{
  for(const change of [{vvScale:1.5},{paletteRatio:.75},{layoutHeight:420},{vvHeight:830},{vvHeight:NaN}]){
    assert.equal(paletteViewportLimit({...match,...change}),null);
  }
});
