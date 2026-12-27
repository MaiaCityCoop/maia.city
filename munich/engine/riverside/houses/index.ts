// The buildings by the water, in the order one meets them going down the river.
import type { Model } from '../../landmarks/models/model';
import { kunst } from './kunst';
import { maximilianeum } from './maximilianeum';
import { monopteros } from './monopteros';
import { museum } from './museum';
import { turm } from './turm';
import { volksbad } from './volksbad';

export const HOUSES: readonly Model[] = [museum, volksbad, maximilianeum, kunst, monopteros, turm];
