// The crowd of the fair as somebody in it meets it: close on all sides, never in the face, there at
// once wherever one jumps to, and dressed for the weather.
import { expect, test, describe } from 'bun:test';
import { People } from '../engine/people/table';
import { festive } from '../engine/wiesn/crowd/looks';
import { everybody } from '../engine/wiesn/crowd/places';
import { Press } from '../engine/wiesn/crowd/press';
import { wiesnLand } from '../engine/wiesn/seam';
import { toCity, toField } from '../engine/wiesn/site';
import { ground } from './read';

const height = wiesnLand(ground());
const { ways, people, extras } = everybody(height);

describe('the people of the fair', () => {
	test('press round whoever walks there, but nobody walks through them', () => {
		const all = new People(people, ways, height);
		const press = new Press(all, extras);
		const at = { x: 0, y: 0, z: 0, heading: 0 };
		for (const [a, b, time, least] of [
			[-3, -352, 5, 0.7],
			[4, -60, 900, 0.7],
			[0, 0, 77, 0.6],
			[-70, 2, 300, 0.4]
		] as const) {
			const [x, z] = toCity(a, b);
			press.follow(x, z, time, 1.7, true);
			let [inside, near] = [0, 99];
			for (let i = 0; i < people.length; i++) {
				if (all.rank(i) >= 1 || people[i]!.seated) continue;
				all.whereIs(i, time, at);
				const [u, v] = toField(at.x, at.z);
				near = Math.min(near, Math.hypot(u - a, v - b));
				if (Math.abs(u - a) < 7 && Math.abs(v - b) < 7) inside++;
			}
			// Round the eye a circle of 3.3 m is kept free, so that is not ground to stand on.
			expect(inside / (196 - Math.PI * 3.3 ** 2)).toBeGreaterThan(least);
			// In a still picture nobody is caught half dissolved either.
			expect(near).toBeGreaterThan(3.35);
		}
	});
	test('are there at once when somebody jumps to another place while time stands still', () => {
		const all = new People(people, ways, height);
		const press = new Press(all, extras);
		press.follow(...toCity(-3, -352), 60, 1.7, true);
		const sent = all.texture.version;
		press.follow(...toCity(4, -60), 60, 1.7, false);
		expect(all.texture.version).toBeGreaterThan(sent);
	});
	test('leave their coats at home when the sun shines', () => {
		const own = people.slice(0, 3000).map((p) => festive(p, 'autumn'));
		const heavy = own.filter((l) => l.pieces.some((x) => /^(jacket|coat|puffer)$/.test(x)));
		expect(heavy.length / own.length).toBeLessThan(0.16);
		const tracht = own.filter((l) => l.pieces.some((x) => x === 'dirndl' || x === 'braces'));
		expect(tracht.length / own.length).toBeGreaterThan(0.33);
	});
});
