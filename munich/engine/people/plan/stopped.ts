// People who have stopped on their way: before a shop window, with the back to a wall and the eyes
// on a phone, or at a street corner. They get their room before the ways are laid round them.
import type { Walls } from '../../../city/outlines';
import type { Chain } from '../chains';
import { resample } from '../corridor';
import type { Floor } from '../floor';
import { between, chance } from '../random';
import type { Signal } from '../signals';
import { headingOf, rightOf } from './kerbside';
import { circle, type Stander } from './squares';
import { busyAt } from './pavements';

/** Metres of house front for one stop, where most people are. */
const EVERY = { shop: 19, old: 24, walk: 36 } as const;
/** Metres from the wall for somebody who looks into a window, and for somebody who leans on it. */
const [BEFORE, LEANING] = [0.95, 0.2];

type Front = { x: number; z: number; nx: number; nz: number };
/** The plan is half a metre coarse: the wall itself, and square to it the way it faces. */
function trued({ x, z, nx, nz }: Front, walls: Walls): Front | null {
	const [tx, tz] = [-nz, nx];
	const reach = (across: number) => {
		const hits = (d: number) =>
			walls.blocks(x + tx * across + nx * d, z + tz * across + nz * d, 0.02);
		for (let d = -1.4; d < 1; d += 0.16) {
			if (!hits(d)) continue;
			// Walk back to where the wall begins, to four centimetres.
			for (const back of [0.08, 0.04]) if (hits(d - back)) d -= back;
			return d;
		}
		return null;
	};
	const [a, m, b] = [reach(-0.4), reach(0), reach(0.4)];
	if (a === null || m === null || b === null || Math.abs(b - a) > 0.8) return null;
	const turn = Math.atan2(b - a, 0.8);
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	return { x: x + nx * m, z: z + nz * m, nx: nx * c + nz * s, nz: nz * c - nx * s };
}

/** One or two who look into a window, or one who waits with the back to the wall. */
function atWall({ x, z, nx, nz }: Front, waits: boolean, seed: number): Stander[] {
	const off = waits ? LEANING : BEFORE;
	const heading = waits ? headingOf(-nx, -nz) : headingOf(nx, nz);
	const [rx, rz] = rightOf(heading);
	const count = waits ? 1 : 1 + Math.floor(chance(seed, 42) * 1.8);
	return Array.from({ length: count }, (_, k): Stander => {
		const across = (k - (count - 1) / 2) * 0.62;
		const what = chance(seed, 43 + k);
		return {
			x: x - nx * off + rx * across,
			z: z - nz * off + rz * across,
			y: 0,
			heading: heading + (chance(seed, 46 + k) - 0.5) * (waits ? 0.3 : 0.6),
			doing: 'stand',
			arms: waits ? (what < 0.72 ? 'phone' : 'pockets') : what < 0.25 ? 'pockets' : '',
			scene: 'square'
		};
	});
}

export function* placeWindows(
	chains: readonly Chain[],
	floor: Floor,
	walls: Walls
): Generator<void, Stander[]> {
	const all: Stander[] = [];
	for (const [c, { line, place, busy }] of chains.entries()) {
		if (place !== 'shop' && place !== 'old' && place !== 'walk') continue;
		const path = resample(line, 1);
		for (const side of [1, -1]) {
			const seed = (n: number) => c * 9001 + n * 2 + (side > 0 ? 1 : 0);
			for (let i = 3 + Math.floor(chance(seed(0), 40) * EVERY[place]); i < path.length - 3; ) {
				const [[ax, az], [x, z], [bx, bz]] = [path[i - 1]!, path[i]!, path[i + 1]!];
				const size = Math.hypot(bx - ax, bz - az) || 1;
				const [nx, nz] = [(-(bz - az) / size) * side, ((bx - ax) / size) * side];
				const far = floor.march(x, z, nx, nz, 14, floor.walkable);
				const [wx, wz] = [x + nx * far, z + nz * far];
				const [px, pz] = [wx - nx * 1.1, wz - nz * 1.1];
				const open = floor.wall(wx + nx * 0.3, wz + nz * 0.3) && floor.room(px, pz, 0.7);
				const front = open && trued({ x: wx, z: wz, nx, nz }, walls);
				if (front) {
					// Away from the shops there is less to look at.
					const waits = chance(seed(i), 41) < (place === 'walk' ? 0.62 : 0.36);
					const here = atWall(front, waits, seed(i));
					all.push(...here.filter((p) => !walls.blocks(p.x, p.z, 0.12)));
					floor.take(px, pz, 0.8);
				}
				i += Math.ceil((EVERY[place] / (busy ?? 1)) * between(0.4, 1.6, chance(seed(i), 47)));
			}
			yield;
		}
	}
	return all;
}

/** At the corners of the big junctions somebody always waits, reads or has met somebody. */
export function placeCorners(signals: readonly Signal[], floor: Floor): Stander[] {
	const all: Stander[] = [];
	signals.forEach((s, n) => {
		const most = Math.round(2 * busyAt(s.x, s.z, true));
		for (let k = 0, placed = 0; k < 24 && placed < most; k++) {
			const seed = 700000 + n * 40 + k;
			const [a, d] = [chance(seed, 60) * Math.PI * 2, between(4, 17, chance(seed, 61))];
			const [x, z] = [s.x + Math.cos(a) * d, s.z + Math.sin(a) * d];
			if (!floor.room(x, z, 1, floor.calm)) continue;
			placed++;
			floor.take(x, z, 1);
			all.push(...circle(x, z, seed));
		}
	});
	return all;
}
