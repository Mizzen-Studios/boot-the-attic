// Load the app through a small independent entry so a failed dependency
// cannot leave an apparently loading but inert screen.
// User Timing marks make startup cost measurable: performance.getEntriesByName('room:module-graph').
const mark=name=>{try{performance.mark(name);}catch{}};
mark('room:import-start');
import('./room.js').then(()=>{
  mark('room:ready');
  try{performance.measure('room:module-graph','room:import-start','room:ready');}catch{}
}).catch(error=>{
  const fallback=document.getElementById('webglFallback');
  const details=document.getElementById('webglError');
  const status=document.getElementById('status');
  const summary=fallback?.querySelector('summary');
  if(summary)summary.textContent='The room could not start. View error details.';
  if(details)details.textContent=String(error);
  if(fallback){fallback.hidden=false;fallback.open=true;}
  if(status){status.textContent='Startup failed. Reload to try again without clearing saved projects.';}
  console.error('Workbench startup failed',error);
});
