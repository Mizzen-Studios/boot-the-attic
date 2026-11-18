import {fitWindow,resizeWindow,rankWindows} from '../../src/ide-window-geometry.mjs';
const rect={x:56,y:44,width:400,height:300};
const moved=fitWindow(rect,rect);const resized=resizeWindow(moved,rect,50,-10);
const x:number=resized.x;const rank:number|undefined=rankWindows(['a'],['a'])[0]?.zIndex;
void x;void rank;
