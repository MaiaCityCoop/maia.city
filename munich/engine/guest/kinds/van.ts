// A van by thumb: one climbs up beside the driver and looks down on the roofs of the cars.
import { SIZE } from '../../traffic/sim/kinds';
import { besideDriver, onRoad } from './car';
import type { Taker } from './taker';

const room = besideDriver('van', SIZE.van.width, 2.5);

export const van: Taker = {
	kind: 'van',
	from: ['van'],
	willing: 0.5,
	opens: 1.5,
	settles: 1.5,
	leans: false,
	body: () => onRoad('van'),
	room: () => room
};
