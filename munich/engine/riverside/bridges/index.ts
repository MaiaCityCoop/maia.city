// Every bridge, in the order one meets them walking down the river.
import type { Bridge } from './types';
import { bosch, kabelsteg, marianne, praterwehr, wehrsteg, zenneck } from './slim';
import {
	corneliusInner,
	corneliusOuter,
	ludwigInner,
	ludwigOuter,
	luitpold,
	maximilian,
	maxJoseph
} from './stone';

export const BRIDGES: readonly Bridge[] = [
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
