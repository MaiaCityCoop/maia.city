// The city's bicycle of the traffic without its rider, and with no more of the rider than one sees
// of oneself: forearms, hands and the legs on the pedals.
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bike } from '../../traffic/models/bikes';
import { MOTION, Shape, STUFF } from '../../traffic/models/shape';
import { gripping } from './hands';
import { only } from './only';

const PERSON: readonly number[] = [STUFF.skin, STUFF.shirt, STUFF.trousers, STUFF.helmet];

const leg = (motion: number) => motion >= MOTION.thighL && motion <= MOTION.shinR;

export const alone = (kind: 'bike' | 'cargo', fine: 0 | 1 | 2): BufferGeometry =>
	only(bike(kind, fine).build(70), (stuff, motion) => !PERSON.includes(stuff) && !leg(motion));

/** The grips' ends, ahead of the bike's middle, as in traffic/models/bikes.ts. */
const GRIPS = { bike: 0.21, cargo: -0.17 } as const;

/** Bare hands round the grips, and sleeves up to the elbows. */
function arms(kind: 'bike' | 'cargo'): BufferGeometry {
	const s = new Shape();
	const z = GRIPS[kind];
	for (const x of [-1, 1])
		gripping(
			s,
			{
				at: [x * 0.262, 1.0385, z + 0.008],
				out: [0, 0.94, -0.34],
				along: [-x * 0.955, -0.05, 0.29],
				away: [0, 0.34, 0.94]
			},
			[x * 0.33, 1.13, z - 0.25],
			'skin'
		);
	return s.build(70);
}

export const fromSaddle = (kind: 'bike' | 'cargo'): BufferGeometry => {
	const own = only(
		bike(kind, 0).build(70),
		(stuff, motion) => !PERSON.includes(stuff) || leg(motion)
	);
	return mergeGeometries([own, arms(kind)])!;
};
export const ridden = (kind: 'bike' | 'cargo', fine: 0 | 1): BufferGeometry =>
	bike(kind, fine).build(70);
