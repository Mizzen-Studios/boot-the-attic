   if(!details.open||!predictionMode||!current()||isBusy()||controller||!lastChecked||result===null)return;
   let pick;
   try{pick=chooseCellTransfer({world:{tiles:proof.world.tiles.slice(),start:proof.world.start},route:route.slice(),seenCells:[...revealed],previousCell:lastChecked.cell,previousObservedValue:lastChecked.observed});}catch{pick=null;}
   if(!pick){invalidate('No other untraced contrasting cell remains in this practice session. Nothing was changed.');return;}
   const prior=lastChecked; // keep it for the honest second-check line
   invalidate('New-to-this-practice cell selected. Choose a value, then Commit & check.');
   row.value=String(Math.floor(pick.cellIndex/16)+1);column.value=String(pick.cellIndex%16+1);
   predictionStep.value=String(pick.step);predictionValue.value='';
   refresh();predictionValue.focus();
   