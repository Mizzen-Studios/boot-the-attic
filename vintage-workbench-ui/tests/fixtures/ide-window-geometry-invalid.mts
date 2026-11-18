import {fitWindow,resizeWindow,rankWindows} from '../../src/ide-window-geometry.mjs';
const rect={x:56,y:44,width:400,height:300};
fitWindow({x:0,y:0,width:10},rect);
resizeWindow(rect,rect,'50',0);
rankWindows([1],['a']);
