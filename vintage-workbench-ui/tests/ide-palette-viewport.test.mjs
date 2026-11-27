import assert from 'node:assert/strict';
import {test} from 'node:test';
import {paletteViewportFit,paletteViewportLimit} from '../src/modern-workbench.mjs';

const match = {layoutHeight:844,vvHeight:420,vvTop:0,vvScale:1,paletteTop:48,paletteRatio:1};
test('workbench palette stays inside a visual-only keyboard viewport',()=>{
  assert.equal(paletteViewportLimit(match),368);
  assert.deepEqual(paletteViewportFit(match),{shift:0,maxHeight:368});
});
test('palette above a scrolled visual viewport is shifted down and sized from the corrected top',()=>{
  // Instrumented case: height 260, offsetTop 100, palette top 48 => Close was off-screen.
  const fit = paletteViewportFit({...match,vvHeight:260,vvTop:100});
  assert.deepEqual(fit,{shift:52,maxHeight:256});
  // Corrected top (48 + 52) plus max height stays within the visual viewport bottom (360).
  assert.ok(48 + fit.shift >= 100);
  assert.ok(48 + fit.shift + fit.maxHeight <= 100 + 260);
  assert.equal(paletteViewportLimit({...match,vvTop:80}),416);
  assert.deepEqual(paletteViewportFit({...match,vvTop:80}),{shift:32,maxHeight:416});
});
test('landscape top-only overlap still shifts the palette below the scrolled visual viewport',()=>{
  // Windows Chrome 844x390: obscuredBottom = 390 - (100 + 260) = 30, header hidden at y=11-55.
  const metrics = {layoutHeight:390,vvHeight:260,vvTop:100,vvScale:1,paletteTop:4,paletteRatio:1};
  assert.deepEqual(paletteViewportFit(metrics),{shift:96,maxHeight:256});
  assert.equal(paletteViewportLimit(metrics),256);
  // Negligible bottom overlap with no top shift needed keeps the CSS fallback.
  assert.equal(paletteViewportFit({...metrics,vvTop:0,vvHeight:360}),null);
  assert.equal(paletteViewportFit({...metrics,vvTop:0,vvHeight:360,paletteTop:4}),null);
});
test('palette already inside the visual viewport is not shifted',()=>{
  assert.deepEqual(paletteViewportFit({...match,vvTop:48}),{shift:0,maxHeight:416});
  assert.deepEqual(paletteViewportFit({...match,vvTop:20}),{shift:0,maxHeight:388});
});
test('very short viewports keep the minimum height',()=>{
  assert.equal(paletteViewportFit({...match,vvHeight:100,vvTop:100}).maxHeight,96);
});
test('zoom, perspective transforms, browsers that already resize layout and invalid metrics use CSS fallback',()=>{
  for(const change of [{vvScale:1.5},{paletteRatio:.75},{layoutHeight:420},{vvHeight:830},{vvHeight:NaN},{vvTop:NaN}]){
    assert.equal(paletteViewportLimit({...match,...change}),null);
    assert.equal(paletteViewportFit({...match,vvTop:100,...change}),null);
  }
});
