// The list of things one finds by the river: their shapes, how far each is worth its corners, how
// many are drawn at most, and the block that stands for it in the distance.
import { bike } from './bike';
import type { Form, V3 } from './form';
import { kiosk } from './kiosk';
import { bag, blanket, left, parasol, party, towel } from './lawn';
import { bench, bin, block, lamp, lifering, post, railing, sign, tub, wall } from './street';

type Kind = {
	make: (near: boolean) => Form;
	/** Metres up to which the full shape, the plain one and the block are drawn. */
	reach: readonly [near: number, plain: number, block: number];
	most: readonly [near: number, plain: number];
	/** The block in the distance: metres, and its colour; null takes the thing's own. */
	bulk: V3;
	colour: number | null;
};

const kind = (
	make: Kind['make'],
	reach: Kind['reach'],
	most: Kind['most'],
	bulk: V3,
	colour: number | null
): Kind => ({ make, reach, most, bulk, colour });

/** Of a few things there are so few that one shape does for near and far: a draw call saved. */
const whole = (make: Kind['make']) => () => make(true);

export const KINDS = {
	bench: kind(bench, [26, 130, 420], [24, 90], [1.8, 0.7, 0.5], 0x6f6048),
	bin: kind(bin, [24, 110, 300], [16, 60], [0.42, 0.95, 0.42], 0x47524a),
	tub: kind(whole(tub), [0, 120, 500], [1, 40], [1.3, 1.2, 1], 0x4a5054),
	lamp: kind(lamp, [40, 420, 700], [20, 120], [0.09, 4.5, 0.09], 0x4d5450),
	railing: kind(railing, [34, 240, 500], [80, 420], [2, 1.05, 0.02], 0x6d736e),
	block: kind(block, [30, 420, 900], [400, 1600], [1, 0.4, 0.4], null),
	wall: kind(wall, [0, 420, 900], [1, 360], [2.4, 0.76, 0.32], 0xa3a095),
	lifering: kind(whole(lifering), [0, 260, 500], [1, 12], [0.8, 1, 0.1], 0xc0583a),
	sign: kind(whole(sign), [0, 200, 300], [1, 30], [0.6, 0.8, 0.05], 0x2f5a3f),
	post: kind(post, [30, 160, 200], [60, 200], [0.16, 0.7, 0.16], 0x7d6a50),
	bike: kind(bike, [16, 75, 260], [34, 160], [1.6, 0.8, 0.12], 0x3a3d40),
	blanket: kind(blanket, [22, 90, 420], [24, 160], [1.5, 0.12, 2], null),
	party: kind(party, [22, 90, 420], [12, 80], [2.3, 0.16, 2.1], null),
	towel: kind(towel, [22, 80, 380], [24, 160], [0.85, 0.08, 1.85], null),
	bag: kind(bag, [18, 60, 160], [24, 80], [0.4, 0.35, 0.3], null),
	left: kind(left, [16, 45, 90], [16, 40], [0.6, 0.15, 0.4], 0x8d6f49),
	kiosk: kind(kiosk, [60, 600, 900], [1, 1], [13, 2.9, 5.5], 0xcfc6b0),
	parasol: kind(parasol, [30, 340, 341], [12, 40], [1.7, 0.25, 1.7], null)
} as const satisfies Record<string, Kind>;
export type KindName = keyof typeof KINDS;

export type Thing = {
	kind: KindName;
	x: number;
	/** Height of what it stands on; a block's own top. */
	y: number;
	z: number;
	/** Radians, against the clock from above; at 0 it looks to +z (south), a bicycle to +x. */
	turn?: number;
	/** Fallen over: sideways (a bicycle at 1.4 lies in the grass), and forwards. */
	lean?: number;
	tip?: number;
	size?: number;
	/** Times its own width, for blocks. */
	wide?: number;
	/** Colour of cloth, paint or stone. */
	tint?: number;
	/** Not a fixture: it is there once the lawns are fuller than this, see air.ts. */
	brought?: number;
};
