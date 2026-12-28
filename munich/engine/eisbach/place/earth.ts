// The land of both banks as rows of points that follow the kerbs, close together where people stand
// and wide where the wood begins. ground.ts says what it looks like.
import { HOME, southOf } from '../seam';
import { bridgeZ, EAST, eastAt, INNER, landAt, WALL, westAt, ZERO } from '../plan';
import { clamp, noise, smooth, type V3 } from './dice';
import type { Shape } from './shape';

/** Metres from the water's edge at which the rows of points stand. */
const FAR = [
	...[0, 0.36, 0.6, 0.95, 1.35, 1.8, 2.4, 3.1, 3.9, 4.8, 5.8, 7, 8.5, 10.5, 13],
	...[16, 20, 25, 31, 38, 47]
] as const;
const LEDGE = 0.42;
/** Where the outline of the shallows bends. */
const SHALLOW = [-670.1, -671.2, -674.5, -677.5, -680.5, -683, -684.3, -686, -688] as const;
/** Edge of the land in the west where the deck's shallows cut into it. */
function innerAt(z: number): number {
	let x = INNER[0]![0];
	INNER.slice(1).forEach(([bx, bz], i) => {
		const [ax, az] = INNER[i]!;
		x += ((bx - ax) * clamp(az - z, 0, az - bz)) / (az - bz);
	});
	return z > -688 ? x : westAt(z);
}

/** The land without its small bumps. The plan lets the high bank behind the concrete wall sink to the
 * ledge in one smooth ramp; here the wall's end face holds it back, and the step lies inside it. */
function heldAt(x: number, z: number, far: number): number {
	if (x < 911 || z < -684.2 || z > -660) return landAt(x, z);
	if (z > WALL.end) return far < 0.5 ? ZERO + 0.35 : landAt(x, z);
	const low = landAt(x, -682.8);
	const behind = (x - EAST[1]![0]) * 0.835 + (z - WALL.end) * 0.551;
	const bank = smooth(0.12, 0.55, behind) * smooth(-684.2, -682, z);
	return low + (Math.max(ZERO + WALL.top - 0.05, low) - low) * bank;
}

/** Metres this ground runs on under the city's, a little lower, so that no gap opens between them. */
export const SKIRT = 1.6;
const DIP = 0.07;
function dip(x: number, z: number): number {
	const out = Math.max(HOME.west - x, x - HOME.east, HOME.north - z, z - southOf(x));
	return DIP * smooth(-0.1, 1, out);
}

/** Uneven by a hand's breadth, but not where people stand or where a wall holds it. */
function groundAt(x: number, z: number, far: number): number {
	const wild = smooth(0.4, 2.5, far) * (1 - smooth(-3, 0, z - bridgeZ(x)));
	const bumps = (noise(x * 0.9, z * 0.9) - 0.5) * 0.16 + (noise(x * 2.7 + 7, z * 2.7) - 0.5) * 0.07;
	return heldAt(x, z, far) + bumps * wild + (1 - wild) * 0.02 * (noise(x * 2, z * 2) - 0.5);
}

/** How trodden a place is, 0 to 1, and whether it is a paved path. */
export function trodden(x: number, z: number): [feet: number, paved: number] {
	const east = x > 911;
	const far = east ? x - eastAt(z) : innerAt(z) - x;
	const queue = 1 - smooth(east ? 1.7 : 2.2, east ? 3.4 : 5, far);
	const here = smooth(-697, -688, z);
	const patch = noise(x * 0.5, z * 0.5) - 0.5;
	const path = Math.abs(east ? x - (923.6 - 0.016 * (z + 690)) : x - 888.6);
	const paved = east
		? (1 - smooth(1, 1.5, path)) * smooth(-676, -684, z)
		: 1 - smooth(1.6, 2, path);
	return [clamp(queue * (0.35 + 0.65 * here) + patch * 0.7 * queue), paved];
}

type Light = (at: V3, normal: V3) => number;

export function earthShape(light: Light, alone = true): Shape {
	const rows: number[] = [];
	for (let z = -654; z > -777; z -= z > -657 || z < -735 ? 2.4 : z > -696 ? 0.55 : 1.1)
		rows.push(z);
	const wide = FAR.length;
	const n = rows.length * wide * 2;
	const position = new Float32Array((n + SHALLOW.length * 2) * 3);
	const look = new Uint8Array((n + SHALLOW.length * 2) * 4);
	const index: number[] = [];
	let v = 0;
	const put = (at: V3, feet: number, paved: number, shallow: number) => {
		position.set(at, v * 3);
		const seen = light([at[0], at[1] + 0.25, at[2]], [0, 1, 0]);
		look.set(
			[seen, feet, paved, shallow].map((k) => Math.round(clamp(k) * 255)),
			v * 4
		);
		v++;
	};
	for (const east of [false, true])
		rows.forEach((z, r) => {
			FAR.forEach((far, k) => {
				const edge = east ? eastAt(z) + 0.03 : innerAt(z) - 0.03;
				const x = east ? edge + far : edge - far;
				// Under the kerb's own top; a gap beside it would show the void.
				const y = groundAt(x, z, far) - (far < LEDGE ? 0.07 : 0) - (alone ? 0 : dip(x, z));
				put([x, y, z], ...trodden(x, z), 0);
				if (!r || !k) return;
				const [a, b, c, d] = [v - 1, v - 2, v - 2 - wide, v - 1 - wide];
				if (east) index.push(a, b, c, a, c, d);
				else index.push(a, c, b, a, d, c);
			});
		});
	// The shallows: a sheet between the deck's beams and the kerb behind them.
	SHALLOW.forEach((z, r) => {
		put([innerAt(z) - 0.1, ZERO + 0.3, z], 0, 0, 1);
		put([Math.max(westAt(z) - 0.02, innerAt(z)), ZERO + 0.3, z], 0, 0, 1);
		if (r) index.push(v - 4, v - 3, v - 1, v - 4, v - 1, v - 2);
	});
	const lists = {
		position: { array: position, each: 3 },
		look: { array: look, each: 4, unit: true }
	};
	return { lists, index: Uint32Array.from(index) };
}
