// Every kind of street furniture: its model near and far, how far away it is still worth drawing,
// and how much ground it takes.
import * as bikes from './models/bike';
import * as crossing from './models/crossing';
import * as lamps from './models/lamps';
import * as market from './models/market';
import type { Shape } from './models/shape';
import * as speck from './models/speck';
import * as street from './models/street';
import { cat, stairPane } from '../yards/life/things';

type Entry = {
	make: (fine: boolean) => Shape;
	/** Metres up to which the fine and the plain model are drawn. */
	fine: number;
	seen: number;
	/** Metres of ground it takes around its middle; 0 leaves the way free. */
	room: number;
	/** Metres from its middle to its farthest corner, for what is in view. */
	reach: number;
	/** A last, plainest model for the distance. */
	speck?: () => Shape;
};
const entry = (
	make: Entry['make'],
	fine: number,
	seen: number,
	room: number,
	reach: number,
	speck?: () => Shape
): Entry => ({
	make,
	fine,
	seen,
	room,
	reach,
	speck
});

export const CATALOG = {
	mast: entry(lamps.mast, 45, 900, 0.5, 9, speck.mast),
	candelabra: entry(lamps.candelabra, 30, 600, 0.6, 5, speck.candelabra),
	cluster: entry(lamps.cluster, 30, 600, 0.5, 5, speck.cluster),
	hung: entry(lamps.hung, 30, 420, 0, 1),
	wire: entry(lamps.wire, 60, 160, 0, 12),
	bench: entry(street.bench, 22, 260, 1.1, 1.2),
	bin: entry(street.bin, 18, 220, 0.5, 1.1),
	bollard: entry(street.bollard, 14, 170, 0.4, 1),
	hydrant: entry(street.hydrant, 16, 200, 0.4, 1.1),
	lid: entry(street.lid, 30, 45, 0, 0.3),
	postbox: entry(street.postbox, 20, 260, 0.6, 1.5),
	info: entry(street.info, 30, 320, 0.7, 2.3),
	column: entry(street.column, 35, 500, 1.2, 4),
	signU: entry(street.signU, 60, 500, 0.4, 4),
	signS: entry(street.signS, 60, 500, 0.4, 4),
	signH: entry(street.signH, 30, 260, 0.4, 3),
	shelter: entry(street.shelter, 40, 500, 1.6, 3),
	signal: entry(crossing.signal, 26, 320, 0.5, 3.6),
	signalArm: entry(crossing.signalArm, 30, 420, 0.5, 6),
	bike: entry(bikes.bike, 11, 100, 0, 1),
	hoop: entry(bikes.hoop, 12, 80, 0, 0.9),
	table: entry(market.table, 14, 260, 0.4, 0.8),
	chair: entry(market.chair, 14, 180, 0.2, 0.9),
	parasol: entry(market.parasol, 30, 900, 0.2, 3, speck.parasol),
	beerset: entry(market.beerset, 18, 400, 1.2, 1.4, speck.beerset),
	counter: entry(market.counter, 26, 420, 1.2, 3, speck.counter),
	tub: entry(market.tub, 20, 300, 0.4, 1.4),
	stair: entry(stairPane, 1, 170, 0, 2.2),
	cat: entry(cat, 9, 60, 0, 0.4)
} as const satisfies Record<string, Entry>;
export type ThingKind = keyof typeof CATALOG;
export const KINDS = Object.keys(CATALOG) as ThingKind[];

export type Thing = {
	kind: ThingKind;
	x: number;
	z: number;
	/** Metres over the paving. */
	y: number;
	/** The way its -z side looks: 0 north, turning clockwise. */
	heading: number;
	/** Stretches it along its own x; a wire is one metre long before that. */
	long: number;
	tint: number;
	trim: number;
	/** For lights: when it is lit. For a traffic light: its turn and its junction's shift. */
	extra: number;
	/** Taken in for the winter. */
	summer: boolean;
};

export const thing = (kind: ThingKind, x: number, z: number, more: Partial<Thing> = {}): Thing => ({
	kind,
	x,
	z,
	y: 0,
	heading: 0,
	long: 1,
	tint: 0xffffff,
	trim: 0xffffff,
	extra: 0,
	summer: false,
	...more
});
