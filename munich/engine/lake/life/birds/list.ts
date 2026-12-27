// The birds of the lake. Their place in this list is the number they are drawn by.
import type { Kind } from './kinds';
import { pigeon, sparrow } from './kinds/garden';
import { greylag } from './kinds/greylag';
import { heron } from './kinds/heron';
import { drake, henMallard } from './kinds/mallard';
import { swallow } from './kinds/swallow';
import { coot, swan } from './kinds/waterbirds';

export const KINDS: readonly Kind[] = [
	greylag,
	drake,
	henMallard,
	coot,
	swan,
	heron,
	pigeon,
	sparrow,
	swallow
];
