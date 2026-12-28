// What hangs over a way is seen from below. The shader keeps splashes and shade for the foot of a
// wall, and a roof's underside that lies at the height of a foot is black from one end to the other.
import { expect, test } from 'bun:test';
import { bodies } from '../engine/facades/bodies';
import { type Baked, readHouses } from '../engine/facades/houses';
import { asset } from './read';

test('no underside of a roof is painted as the foot of a wall', () => {
	const baked = asset('buildings').arrays as unknown as Baked;
	const hanging = readHouses(baked).filter((h) => h.bottom > 2);
	expect(hanging.length).toBeGreaterThan(20);
	let [corners, low, flat] = [0, 0, 0];
	for (const h of hanging) {
		for (const soup of bodies([h], baked).values()) {
			const { normal, aAt, position } = soup.geometry().attributes;
			const seen = new Set<number>();
			for (let i = 0; i < normal!.count; i++) {
				if (normal!.getY(i) > -0.9 || Math.abs(position!.getY(i) - h.base - h.bottom) > 0.01)
					continue;
				corners++;
				// Corners keep centimetres over a point four metres under the foot.
				if (aAt!.getY(i) / 100 - 4 < 3.4) low++;
				seen.add(aAt!.getX(i));
			}
			if (seen.size < 2) flat++;
		}
	}
	console.log(
		`undersides: ${hanging.length}, corners ${corners}, at a foot ${low}, without a pattern ${flat}`
	);
	expect(corners).toBeGreaterThan(80);
	expect(low).toBe(0);
	expect(flat).toBe(0);
});
