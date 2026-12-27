// The guests' bicycles at the Seehaus, for whoever draws them and for whoever bumps into them.
import { thing, type Thing } from '../../people/catalog';
import { chance } from '../../people/random';
import { SETS } from './plan';

/** Rows of bicycles: at the mapped stands behind the house, and leaning before the pavilion. */
function parked(): Thing[] {
	const out: Thing[] = [];
	const paint = [0x22252a, 0x2e4a6a, 0x7d2b2a, 0x8b8f92, 0x2d5a44, 0xc9c5ba, 0x5b3f6b, 0xb06a2c];
	const row = (
		a: [number, number],
		b: [number, number],
		turn: number,
		gap: number,
		seed: number
	) => {
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		for (let i = 0; i * gap < long; i++) {
			if (chance(seed + i, 1) < 0.16) continue;
			const t = (i * gap) / long;
			const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
			const tint = paint[Math.floor(chance(seed + i, 2) * paint.length)]!;
			out.push(thing('bike', x, z, { heading: turn + (chance(seed + i, 3) - 0.5) * 0.24, tint }));
		}
	};
	row([1714.4, -2565], [1716.4, -2551], 1.4, 0.62, 100);
	// Beside the footway that leads past the pavilion, not on it.
	row([1719.1, -2550], [1724.5, -2539], 1.2, 0.62, 200);
	row([1667.3, -2591], [1667.5, -2581.5], 1.5, 0.7, 300);
	return out;
}

/** None stands in a table. */
export const bicycles = (): Thing[] =>
	parked().filter((t) => SETS.every((s) => Math.hypot(s.x - t.x, s.z - t.z) > 1.7));
