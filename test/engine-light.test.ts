// The light of a film: its keys may set the sun, the sky and any setting of the look; its cut
// programs work out what holds now. What nobody says is the world's.
import { expect, test } from 'bun:test';
import { lightAt, litBy } from '../src/lib/engine/light';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-light');
const key = { id: 'k', t: 0, eye: [0, 1, 4], look: [0, 0, 0], fov: 30 };

test("what no key says is the world's, and a setting the look does not have is said", () => {
	const world = {
		sun: { height: 14, turn: 62, strength: 3.9, warmth: 1 },
		sky: { strength: 0.5 }
	};
	const look = { glow: 0.2, rim: 0.3 };
	expect(litBy(world, look, {})).toEqual({ ...world, look });
	expect(litBy(world, look, { 'sun.strength': 3, 'look.rim': 0.5, 'sky.strength': 0.1 })).toEqual({
		sun: { ...world.sun, strength: 3 },
		sky: { strength: 0.1 },
		look: { glow: 0.2, rim: 0.5 }
	});
	expect(() => litBy(world, look, { 'look.rym': 1 })).toThrow('rym');
});

test('a film with light in its keys is kept, one with a light that is no number is not', async () => {
	const film = (id: string, light: unknown) =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: id },
			data: {
				world: { doc: 'nowhere', at: 'main' },
				shots: [{ id: 'a', title: 'a', seconds: 4, from: 0, keys: [{ ...key, light }] }]
			}
		});
	await film('film-lit', { sun: { height: 8 }, look: { rim: 1 } });
	const kept = await run('engine.read', { id: 'film-lit' });
	expect(kept.data.shots[0].keys[0].light.look.rim).toBe(1);
	await expect(film('film-odd', { sun: { height: 'low' } })).rejects.toThrow('light');
	await expect(film('film-typo', { sun: { hight: 8 } })).rejects.toThrow('light');
});

test('the light of a day goes from hour to hour and over midnight', () => {
	const day = {
		starts: 12,
		keys: [
			{ id: 'dawn', at: 6, light: { sun: { height: 10 }, look: { night: 0 } } },
			{ id: 'eve', at: 18, light: { sun: { height: 30 }, look: { night: 0 } } },
			{ id: 'night', at: 22, light: { look: { night: 1 } } }
		]
	};
	expect(lightAt(day, 12)).toEqual({ 'sun.height': 20, 'look.night': 0 });
	expect(lightAt(day, 20)['look.night']).toBe(0.5);
	// From 22 to 6 are eight hours; a setting that a key does not say goes on past it.
	expect(lightAt(day, 2)['look.night']).toBe(0.5);
	expect(lightAt(day, 0)['sun.height']).toBe(20);
	expect(lightAt(day, 24)).toEqual(lightAt(day, 0));
	expect(lightAt(undefined, 3)).toEqual({});
});

test('a world keeps its day, and an hour that no day has is refused', async () => {
	const world = (id: string, at: number) =>
		run('engine.create', {
			...{ id, kind: 'world', title: id },
			data: {
				...{ seconds: 8, assets: {}, nodes: [], steps: [], sky: { strength: 1 } },
				sun: { height: 44, turn: 38, strength: 3, warmth: 0.3 },
				floor: { shader: { doc: 'nowhere', at: 'main' } },
				day: {
					starts: 14,
					keys: [
						{ id: 'a', at: 8, light: { sky: { strength: 1 } } },
						{ id: 'b', at, light: {} }
					]
				}
			}
		});
	await world('world-day', 21.5);
	const kept = await run('engine.read', { id: 'world-day' });
	expect(kept.data.day.keys[1].at).toBe(21.5);
	await expect(world('world-odd', 25)).rejects.toThrow('day');
});
