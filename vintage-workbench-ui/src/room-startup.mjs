// Load the app through a small independent entry so a failed dependency
// cannot leave an apparently loading but inert screen.
import('./room.js').catch(error=>{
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
