// Where bicycles, motorcycles and one bus wait for whoever wants them: at the city's own bicycle
// racks, as the map has them. What stands at a rack is a guess; that the rack is there is not.
import { PROPS } from '../../city/layers';
import type { Baked } from '../parts';
import { outward, type Pose } from './ride';
import type { Space } from './space';
import { MAKES, type MakeName } from './makes';
import type { Stand } from './yard';
import { chance } from '../traffic/sim/kinds';

/** Metres between two bicycles in a rack, and beyond the last one to a motorcycle. */
const APART = 0.72;
const BESIDE = 1.5;
const MOST = 420;
/** Share of cargo bikes. */
const CARGO = 0.14;

const at = { x: 0, y: 0, z: 0 };

/** Whether something of this size fits here, looked at in three places along it. */
function fits(kind: MakeName, p: Pose, space: Space): boolean {
	const { length, width } = MAKES[kind];
	return [-0.8, 0, 0.8].every((k) => {
		outward(p, 0, 0, (k * length) / 2, at);
		return space.free(at.x, p.y, at.z, width / 2, 1.6);
	});
}

function stand(kind: MakeName, x: number, z: number, turn: number, space: Space): Stand {
	const [fx, fz] = [Math.sin(turn), -Math.cos(turn)];
	const leans = kind === 'motorcycle' ? 0.17 : kind === 'bus' ? 0 : 0.09;
	const y = space.height(x, z);
	return { kind, x, y, z, fx, fy: 0, fz, steer: kind === 'bus' ? 0 : 0.35, lean: leans };
}

/** Squares where buses turn round and wait; the exact spot is found beside the carriageway. */
const TURNS: readonly (readonly [number, number])[] = [
	[150, -629],
	[-680, 442],
	[-745, -205],
	[569, 380]
];

/** The nearest place off the road where a whole bus fits, looked for in growing rings. */
function busAt([x, z]: readonly [number, number], space: Space): Stand | null {
	for (let r = 0; r < 60; r += 2)
		for (let a = 0; a < 12; a++) {
			const way = (a / 12) * Math.PI * 2;
			const [u, v] = [x + Math.cos(way) * r, z + Math.sin(way) * r];
			for (let k = 0; k < 8; k++) {
				const p = stand('bus', u, v, (k / 8) * Math.PI, space);
				const clear = [-1.1, -0.7, -0.35, 0, 0.35, 0.7, 1.1].every((s) => {
					outward(p, 0, 0, (s * MAKES.bus.length) / 2, at);
					const wide = [-1.6, 0, 1.6].every((d) => !space.driven(at.x + p.fz * d, at.z - p.fx * d));
					return wide && space.free(at.x, p.y, at.z, MAKES.bus.width / 2 + 0.3, 3);
				});
				if (clear) return p;
			}
		}
	return null;
}

/** Everything that waits, nearest to Marienplatz first. */
export function standsOf(space: Space, baked?: Baked): Stand[] {
	const racks: [number, number][] = [];
	const list = baked?.props.arrays.at as ArrayLike<number> | undefined;
	for (let i = 0; list && i < list.length / 3; i++)
		if (PROPS[list[i * 3]!] === 'bikerack')
			racks.push([list[i * 3 + 1]! / 100, list[i * 3 + 2]! / 100]);
	// Without the map's props some stand on the squares, so there is always one to take.
	if (!racks.length) racks.push([14, 44], [120, -600], [-690, -180], [-560, 330], [560, 330]);
	racks.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
	const out = TURNS.flatMap((turn) => busAt(turn, space) ?? []);
	for (const [x, z] of racks) {
		if (out.length >= MOST) break;
		const seed = Math.round(x * 7 + z * 13);
		const turn = chance(seed, 1) * Math.PI * 2;
		const [rx, rz] = [Math.cos(turn), Math.sin(turn)];
		const many = 2 + Math.floor(chance(seed, 2) * 4);
		for (let k = 0; k <= many; k++) {
			const last = k === many;
			if (last && chance(seed, 3) > 0.45) continue;
			const o = (k - many / 2) * APART + (last ? BESIDE : 0);
			const kind = last ? 'motorcycle' : chance(seed, 10 + k) < CARGO ? 'cargo' : 'bike';
			const p = stand(
				kind,
				x + rx * o,
				z + rz * o,
				turn + (chance(seed, 20 + k) - 0.5) * 0.3,
				space
			);
			if (fits(kind, p, space)) out.push(p);
		}
	}
	return out;
}
