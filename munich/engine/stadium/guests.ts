// Everybody who comes into the building: one line for the match, one for the crowd. Join a line only
// when film/stadium.ts opens without errors with it.
//
//   import { buildMatch } from './match';
//   export const GUESTS: readonly Make[] = [buildMatch, buildCrowd];
import { buildCrowd } from './crowd';
import type { Make } from './hooks';
import { buildMatch } from './match';

export const GUESTS: readonly Make[] = [buildCrowd, buildMatch];
