# cell-transfer: recommendation and module

I did not run, edit, or test anything. Everything below comes from reading the pasted source.

## Verdict

The idea is worth building, in a smaller form than a new panel. Your Try a new cell button is not another generic prediction button. It changes which cell the learner is asked about, and it is the only part of the flow that tests transfer. The helper is about 80 lines of pure code. The view change is one button plus a few lines of session state. No new file is needed beyond `cell-transfer.mjs`. I would not add a progress or score panel.

## Limits you should accept or fix

1. **Elimination leak.** The helper picks a cell whose model value differs from the last observed byte. If the learner notices this, they can rule out one of four values by elimination. This is not a data leak, because the byte is never shown. It does make the first guess a bit easier. You said inference from the map and route is intended, so I would only add a line in the report so nobody reads the contrast as a difficulty measure.
2. **Step mismatch.** The API takes `previousObservedValue` but not the previous checkpoint. The helper compares against the model's final checkpoint. If the earlier check was at attempt 2, an observed `$00` is not comparable to the final model byte. Either:
   - The view passes `previousObservedValue` only when the checked step equals `route.length`. Otherwise it passes the model-independent fallback below.
   - Or you add `previousStep` to the API.

   Because you prefer the final attempt, the first option is enough. For a non-final earlier check, the view can run the helper anyway and accept a weaker contrast. Label it honestly as "a different cell", not "a contrasting cell".
3. **Model, not native.** The model is `createWorldPlaytest`, which comes from the editor and not from the NES. If the two disagree, the contrast claim could be wrong. That only affects which practice cell is offered. The native run and its validation are still the only source of feedback.
4. **Proxies.** Ordinary-record checks run `Object.getPrototypeOf` and `Reflect.ownKeys`. A hostile `Proxy` can run traps there. The helper does not defend against that, and neither does `cell-prediction.mjs`. The view feeds it its own captured data, so this is acceptable.
5. **Throw versus null.** The helper throws on malformed input. `null` means only that no suitable untraced contrasting cell remains. The view should treat a throw as a bug and show the same "no new cell" line without a retry loop.
6. **Selection rule.** Cells are ranked by their starting-map tile in the order signal, exit, wall, floor, then by ascending index. Walls and the exit are chosen only after all suitable signals are seen. In the default world, after cell 37 is observed as `$00`, the next pick is signal 147 at step 4 (model `$02`, contrasting). Signal 157 is the pick after that.

## Module: `src/cell-transfer.mjs`

```js
// cell-transfer.mjs
// Pure, deterministic selection of a practice cell for a "Try a new cell" step.
// No DOM, storage, I/O or randomness. The editor model (createWorldPlaytest) is used
// ONLY to choose a contrasting question. Its bytes are never returned or displayed,
// and an imported or prior value is never trusted as new truth.
import { createWorldPlaytest } from './world-playtest.mjs';

const DIRECTIONS = ['up', 'down', 'left', 'right'];
// Starting-map tile types in preference order: signal, exit, wall, floor.
const PREFERENCE = [2, 3, 1, 0];

function fail(message) {
  throw new Error('Cell transfer unavailable: ' + message);
}

function isInt(value, min, max) {
  return typeof value === 'number' && Number.isInteger(value) &&
    !Object.is(value, -0) && value >= min && value <= max;
}

// Own enumerable data properties only; exact key set; getters are never invoked.
function record(value, keys, what) {
  if (value === null || typeof value !== 'object' ||
      Object.getPrototypeOf(value) !== Object.prototype) {
    fail(what + ' must be an ordinary record');
  }
  if (Reflect.ownKeys(value).length !== keys.length) fail(what + ' has unexpected fields');
  const out = {};
  for (const key of keys) {
    const d = Object.getOwnPropertyDescriptor(value, key);
    if (!d || !d.enumerable || !('value' in d)) fail(what + ' field ' + key + ' is invalid');
    out[key] = d.value;
  }
  return out;
}

// Dense ordinary array. Length is range-checked before any entry is read.
function list(value, min, max, what) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    fail(what + ' must be an ordinary array');
  }
  const length = value.length;
  if (!isInt(length, min, max)) fail(what + ' length is out of range');
  if (Reflect.ownKeys(value).length !== length + 1) fail(what + ' must be dense with no extra properties');
  const out = [];
  for (let i = 0; i < length; i++) {
    const d = Object.getOwnPropertyDescriptor(value, String(i));
    if (!d || !d.enumerable || !('value' in d)) fail(what + ' entry ' + i + ' is invalid');
    out.push(d.value);
  }
  return out;
}

export function chooseCellTransfer(raw) {
  const input = record(raw, ['world', 'route', 'seenCells', 'previousCell', 'previousObservedValue'], 'input');

  const w = record(input.world, ['tiles', 'start'], 'world');
  const tiles = list(w.tiles, 192, 192, 'world tiles');
  for (let i = 0; i < 192; i++) {
    if (!isInt(tiles[i], 0, 3)) fail('world tiles must be integers 0 to 3');
  }
  if (!isInt(w.start, 0, 191) || tiles[w.start] !== 0) fail('world start must be a floor cell');

  const route = list(input.route, 1, 256, 'route');
  for (const direction of route) {
    if (typeof direction !== 'string' || !DIRECTIONS.includes(direction)) fail('route has an invalid direction');
  }

  const seenList = list(input.seenCells, 0, 192, 'seenCells');
  const seen = new Set();
  for (const cell of seenList) {
    if (!isInt(cell, 0, 191) || seen.has(cell)) fail('seenCells must be unique integers 0 to 191');
    seen.add(cell);
  }
  if (!isInt(input.previousCell, 0, 191) || !seen.has(input.previousCell)) {
    fail('previousCell must be one of the seen cells');
  }
  if (!isInt(input.previousObservedValue, 0, 3)) fail('previousObservedValue must be an integer 0 to 3');

  // Final-checkpoint model, used only to choose. createWorldPlaytest receives a fresh
  // copy, applies its own playable validation (it throws if the world is unplayable),
  // and the caller's objects are never touched.
  const engine = createWorldPlaytest({ tiles: tiles.slice(), start: w.start });
  let snap = engine.snapshot();
  for (const direction of route) snap = engine.move(direction);
  const finalTiles = snap.tiles;

  for (const kind of PREFERENCE) {
    for (let i = 0; i < 192; i++) {
      if (tiles[i] === kind && !seen.has(i) && finalTiles[i] !== input.previousObservedValue) {
        return Object.freeze({ cellIndex: i, step: route.length });
      }
    }
  }
  return null;
}
```

## View integration (`src/world-cell-trace-view.mjs`)

All of this is inside `createWorldCellTraceView`. I cite functions, not line numbers, because I can't see the file's line numbering.

1. **State.** Add `const revealed=new Set();let lastChecked=null;` beside `generation`. The set lives only as long as the view, which is rebuilt when the proof is replaced. Do not clear it in `invalidate()`, and do not persist it.
2. **Record revealed cells in `execute`.** On success, before `show(...)`, run `revealed.add(index)`. A plain trace also adds the cell, since it exposes every checkpoint. If `feedback` exists, set `lastChecked={cell:index,observed:feedback.observedValue,step:feedback.step}`. Otherwise set `lastChecked=null`. Do this only inside the `active()` branch, so cancelled, stale, or failed runs never count.
3. **Button.** Create `const next=make('button','Try a new cell');next.type='button';next.hidden=true;` and append it to `output` inside `show(...)`, only when `feedback` is set. This keeps it out of the plain-trace path. `invalidate()` already clears `output`, so the button disappears on selection change, close, cancel, or parent invalidation.
4. **Click handler**, guarded like the other buttons:
   ```js
   if(!details.open||!predictionMode||!current()||isBusy()||controller||!lastChecked||result===null)return;
   let pick;
   try{pick=chooseCellTransfer({world:{tiles:proof.world.tiles.slice(),start:proof.world.start},route:route.slice(),seenCells:[...revealed],previousCell:lastChecked.cell,previousObservedValue:lastChecked.observed});}catch{pick=null;}
   if(!pick){invalidate('No other untraced contrasting cell remains in this practice session. Nothing was changed.');return;}
   const prior=lastChecked; // keep it for the honest second-check line
   invalidate('New-to-this-practice cell selected. Choose a value, then Commit & check.');
   row.value=String(Math.floor(pick.cellIndex/16)+1);column.value=String(pick.cellIndex%16+1);
   predictionStep.value=String(pick.step);predictionValue.value='';
   refresh();predictionValue.focus();
   ```
   `invalidate()` already clears the result, feedback, and export. The step is the final attempt, so it is `route.length`. The existing `refresh()` re-disables Commit until a value is chosen.
5. **Failure path.** In the "no cell" branch, `invalidate(...)` would normally hide the button. Because the view's own `invalidate` empties `output`, the learner can still change cells by hand. That is intended, and the loop cannot repeat because nothing is selected.
6. **Second-check line.** Keep a session counter `checkedCount` that increases on each successful prediction check. When it is at least 2, append `make('p','Two cells have now been checked in this practice. This shows what you looked at, not what you understand.')` in `show(...)`. Do not condition the line on a correct guess.
7. **Selection does not complete anything.** The handler touches no trace and no result. Only a fresh `execute(prediction)` produces feedback. Keep the existing `active()` guards and generation token unchanged.
8. **Labels.** Button: `Try a new cell`. Status: "new-to-this-practice", never "unseen" or "new to you". Do not put the model byte in any attribute, aria-label, option text, or status.
9. **Privacy detail.** When passing the world, build a fresh `{tiles,start}` copy as shown. `proof.world` may have extra properties, which this helper rejects.

## Adversarial cases for the parent to run (none were run by me)

**Helper:**
- Default world, route four Right moves, `seenCells=[37]`, `previousCell=37`, `previousObservedValue=0`: expect `{cellIndex:147,step:4}`. Then `seenCells=[37,147]`, observed `2`: expect 157 if the model leaves it uncollected (model `$02` differs from `2`? No, it equals 2, so it is excluded). That means the contrast rule can legitimately return `null` or fall through to the exit. Confirm the behavior you want for that case: with observed `2` and signal 157 model `2`, the exit (model `3`) is the expected pick.
- `seenCells` containing all 192 cells returns `null`. Every cell excluded by contrast also returns `null`.
- Determinism: repeated calls and permuted `seenCells` order give the same result.
- Rejections: `-0` anywhere, `'3'`, `1.5`, `NaN`, duplicate seen cells, `previousCell` absent from `seenCells`, 193 seen cells, route of 0 or 257 entries, `'Up'`, sparse arrays, getters, symbol or non-enumerable keys, extra keys on the input, world, or arrays, and frozen/non-frozen input.
- A getter that counts invocations must stay at zero.
- Deep-copy the inputs before the call and compare after. Freeze the inputs and confirm no throw. The returned object must be frozen and have exactly `cellIndex` and `step`.
- Unplayable world (no exit, unreachable signal): confirm the helper throws and the view falls back to the "no cell" line.

**View / native:**
- Pick signal 147 after a first check and run Commit & check. Confirm a new native run and that `RAM` reads `$02` for the uncollected signal at attempt 4 in the browser.
- Click Try a new cell, then close the details, replace the proof, press Cancel, change the row or column, or let a parent invalidation fire. Confirm no stale result appears, no Commit is enabled without a value, and focus lands on the blank guess.
- Click Try a new cell twice quickly. Confirm the second click does nothing, because the output was cleared.
- Reopen the details panel and confirm the session starts from nothing. Confirm that a prior plain trace excludes its cell.
- Confirm the DOM and ARIA contain no model value for the selected cell, and no download format change.

## Alternative if you want smaller still

Skip the model and pick the nearest untraced signal, then exit, wall, or floor. This drops the contrast guarantee, the elimination leak, and the step mismatch. It also loses the collected-versus-uncollected contrast that makes this a transfer step. I would keep the contrast.