// Every bridge, in the order one meets them walking down the river.
import { braunau, braunauCanal, brudermuehl, reichenbach, wittelsbach } from '../../isar/bridges';
import type { Bridge } from './types';
import { bosch, kabelsteg, marianne, praterwehr, zenneck } from './slim';
import {
	corneliusInner,
	corneliusOuter,
	ludwigInner,
	ludwigOuter,
	luitpold,
	maximilian,
	maxJoseph
} from './stone';
import { wehrsteg } from './weir';

export const BRIDGES: readonly Bridge[] = [
	brudermuehl,
	braunauCanal,
	braunau,
	wittelsbach,
	reichenbach,
	corneliusInner,
	corneliusOuter,
	bosch,
	zenneck,
	ludwigInner,
	ludwigOuter,
	wehrsteg,
	kabelsteg,
	marianne,
	praterwehr,
	maximilian,
	luitpold,
	maxJoseph
];
