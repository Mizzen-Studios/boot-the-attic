import {ORIGINAL_LIBRARY} from './original-library-catalog.mjs';
import {EXISTING_LIBRARY} from './existing-library-catalog.mjs';
export const GAME_LIBRARY=Object.freeze([...EXISTING_LIBRARY,...ORIGINAL_LIBRARY]);
