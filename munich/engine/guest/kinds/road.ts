// Everybody on the road who may take somebody along. A new kind is a file and a line here.
import type { Kind } from '../../traffic/sim/kinds';
import { bicycle } from './bicycle';
import { car } from './car';
import { motorcycle } from './motorcycle';
import { rickshaw } from './rickshaw';
import type { Taker } from './taker';
import { van } from './van';

export const TAKERS: readonly Taker[] = [car, van, bicycle, motorcycle, rickshaw];

/** Who a vehicle of the traffic is, or, unseen, could be. */
export const takerOf = (kind: Kind, stranger: boolean): Taker | undefined =>
	TAKERS.find((t) => !!t.stranger === stranger && t.from.includes(kind));
