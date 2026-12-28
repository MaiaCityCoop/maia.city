// The platforms of the Ostbahnhof are lit at night: a lamp every few metres under each roof, and
// close to its underside.
import { expect, test } from 'bun:test';
import { within } from '../city/outlines';
import { stationLamps, ROOFS } from '../engine/rail/lamps';
import { outlines } from './read';

const lamps = stationLamps();

test('every lamp hangs a hand below a roof', () => {
	const roofs = outlines().list.filter((o) => o.bottom > 3 && o.top - o.bottom < 1);
	const wrong = lamps.filter(({ x, y, z }) => {
		const over = roofs.find((o) => within(o.ring, x, z));
		// The city's light hangs a lamp's glass 0.7 m below its wire.
		const gap = over ? over.base + over.bottom - (y - 0.7) : Number.NaN;
		return !(gap > 0.03 && gap < 0.6);
	});
	expect(wrong).toEqual([]);
});

test('nobody waits in the dark', () => {
	for (const [a, b] of ROOFS)
		for (let t = 0; t <= 1; t += 0.02) {
			const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
			expect(Math.min(...lamps.map((l) => Math.hypot(l.x - x, l.z - z)))).toBeLessThan(8);
		}
});
