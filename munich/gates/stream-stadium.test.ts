// The stadium on Grünwalder Straße in a city that streams: from afar a small shape that weighs next to
// nothing, then the building, then its crowd and its match, each by itself. The board knows the
// score only while they play there, one sits in the stand, and nothing is left when one has gone.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Mesh } from 'three';
import { came } from '../engine/stadium/came';
import { watched } from '../engine/stadium/crowd';
import { CENTRE, LEVEL, looks, toCity } from '../engine/stadium/plan/frame';
import { everyPlace, lot } from '../engine/stadium/plan/places';
import { SOLD_OUT } from '../engine/stadium/crowd/when';
import { stadiumSeats } from '../engine/stadium/sit';
import type { World } from '../film/types';
import { AWAY, EVENING, listed, openPage, type Page, type Spot, Town } from './stream-town';
import { visits } from './stream-visits';

const NAME = 'Stadium on Grünwalder Straße';
/** An hour into the first match of the day, and the floodlights of the second one. */
const MATCH: World = { hour: 14.6, season: 'spring', weather: 'clear' };
const LIGHTS: World = { hour: 20.4, season: 'autumn', weather: 'rain' };
let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

/** A free seat of the long stand. */
const seat = everyPlace().find((p) => p.stand === 'long' && p.row === 9 && lot(p, 1) >= SOLD_OUT)!;
const [ahead, aside] = looks(seat.face);
/** On its row, a step before it. */
const SEAT = toCity(seat.x + ahead * 0.4, seat.z + aside * 0.4) as Spot;

test('it comes, is no heavier than it said, and goes without a trace, three times', async () => {
	const alone = watched.at;
	await visits(page, NAME, {
		// What the crowd wears and waves goes on the shelf of bodies once, and stays there.
		leaves: { card: 1.3e6, page: 1e6 },
		looks: [
			{ spot: SEAT, world: MATCH, seconds: 4 },
			{ spot: SEAT, world: LIGHTS, seconds: 4 },
			{ spot: SEAT, world: EVENING }
		],
		there: ({ time }) => {
			const y = LEVEL + seat.y;
			stadiumSeats.to(time, EVENING.hour);
			expect(stadiumSeats.near(time, SEAT[0], y, SEAT[1], 2, [])).toBeGreaterThan(0);
			expect([...came].filter((it) => it.score).length).toBe(1);
		}
	});
	// The tape of a whole afternoon hangs on it.
	expect(watched.at).toBe(alone);
	expect(came.size).toBe(0);
}, 400_000);

test('from afar its small shape stands there, and never both or neither', async () => {
	const town = new Town(page, [listed(NAME)], { afar: true });
	const small = () => town.scene.getObjectByName(`${NAME} from afar`) as Mesh;
	const real = () => !!town.scene.getObjectByName(NAME);
	const from: Spot = [CENTRE[0] - 1100, CENTRE[1]];
	await town.looks(from, { above: 60 });
	expect([small().visible, real()]).toEqual([true, false]);
	let swaps = 0;
	for (let k = 0; k <= 200 && !swaps; k++) {
		await town.looks([CENTRE[0] - 300, CENTRE[1]], { only: 1, above: 30 });
		expect(small().visible).toBe(!real());
		if (real()) swaps++;
	}
	await town.looks([CENTRE[0] - 300, CENTRE[1]], { above: 30 });
	expect([small().visible, real()]).toEqual([false, true]);
	await town.looks(AWAY);
	expect([small().visible, real()]).toEqual([true, false]);
	town.stream.dispose();
}, 200_000);
