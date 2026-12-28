// The pavements the map does not draw. Most streets of the centre have one on either side that is
// only known from the ground plan: between the kerb and the wall. Here they become ways to walk.
import type { Pt } from '../../../city/geo';
import type { Chain } from '../chains';
import { resample } from '../corridor';
import type { Floor } from '../floor';
import { drives, isBig, type Street } from '../streets';

/** Metres from the middle of a street within which its kerb must come, and what one needs to walk. */
const KERB = 15;
const NARROW = 1.5;
const WIDE = 4.4;
/** A pavement that jumps sideways by more than this between two steps is another one. */
const JUMP = 1.3;
const SHORT = 16;

/** The middle of the pavement at one point of a street, or null where there is none. */
function beside(floor: Floor, x: number, z: number, nx: number, nz: number): Pt | null {
	const kerb = floor.march(x, z, nx, nz, KERB, floor.driven);
	if (kerb >= KERB) return null;
	const [kx, kz] = [x + nx * (kerb + 0.25), z + nz * (kerb + 0.25)];
	const wide = floor.march(kx, kz, nx, nz, WIDE, floor.walkable);
	if (wide < NARROW) return null;
	const at = kerb + 0.25 + wide / 2;
	return [x + nx * at, z + nz * at];
}

/** How many more people a street sees than a quiet one far out: big ones do, and the middle does. */
export const busyAt = (x: number, z: number, big: boolean) =>
	(big ? 1.5 : 1) * Math.min(Math.max(1.75 - Math.hypot(x, z) / 1300, 0.55), 1.5);

export function* pavements(streets: readonly Street[], floor: Floor): Generator<void, Chain[]> {
	const chains: Chain[] = [];
	for (const s of streets) {
		if (!drives(s) || s.kind === 'service' || s.line.length < 2) continue;
		const line = resample(s.line, 2, 1);
		for (const side of [1, -1]) {
			let run: Pt[] = [];
			const close = () => {
				const first = run[0];
				if (first && run.length * 2 > SHORT)
					chains.push({
						...{ line: run, place: 'walk', name: s.name, late: true },
						busy: busyAt(first[0], first[1], isBig(s))
					});
				run = [];
			};
			for (let i = 0; i < line.length; i++) {
				const [a, b] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 1)]!];
				const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
				const [nx, nz] = [(-(b[1] - a[1]) / size) * side, ((b[0] - a[0]) / size) * side];
				const p = beside(floor, line[i]![0], line[i]![1], nx, nz);
				const last = run[run.length - 1];
				if (!p) close();
				else if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) > 2 + JUMP) {
					close();
					run = [p];
				} else run.push(p);
				if (i % 64 === 63) yield;
			}
			close();
			yield;
		}
	}
	return chains;
}
