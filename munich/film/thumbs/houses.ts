// The houses of the stand-in city, as outlines like those of the real one.
import type { Outline } from '../../city/outlines';

/** Blocks of 70 metres with streets of 20 between them, and one block left free: the square. */
export function houses(): Outline[] {
	const list: Outline[] = [];
	for (let a = -9; a <= 9; a++)
		for (let b = -9; b <= 9; b++) {
			if (Math.abs(a) < 1 && Math.abs(b) < 1) continue;
			const [x, z] = [a * 90, b * 90];
			const r = 35;
			const top = 14 + ((a * 7 + b * 13 + 400) % 5) * 3;
			const ring: Outline['ring'] = [
				[x - r, z - r],
				[x + r, z - r],
				[x + r, z + r],
				[x - r, z + r]
			];
			list.push({ i: list.length, base: 0, bottom: 0, top, ring });
		}
	for (const x of [24, 44]) {
		const ring: Outline['ring'] = [
			[x - 5, -30],
			[x + 5, -30],
			[x + 5, -20],
			[x - 5, -20]
		];
		list.push({ i: list.length, base: 0, bottom: 0, top: 99, ring });
	}
	return list;
}
