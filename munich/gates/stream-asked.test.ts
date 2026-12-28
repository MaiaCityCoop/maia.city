// What takes seconds the worker works out for a place: the builder waits for it without holding the
// page, does it by itself where there is no worker, and both ways lead to the very same thing.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { Sculptor } from '../engine/places/sculptor';
import { made } from '../engine/render/queue';
import { asSteps, stepsOf } from '../engine/stadium/match/body/steps';
import { asTape, played, type Where } from '../engine/stadium/match/play/tape';
import { asked, raised } from '../engine/stream/asked';
import { listsIn } from '../engine/stream/helper';
import { cast } from '../engine/wiesn/hill/bavaria';
import { shapeOf } from '../engine/wiesn/hill/bronze';
import { listed, openPage, type Page, spotOf, Town } from './stream-town';

const sculptor = new Sculptor();
/** As between two threads: only numbers and plain lists travel, and the lists are gone over there. */
const over = async <T>(answer: Promise<T>): Promise<T> => {
	const it = await answer;
	return structuredClone(it, { transfer: listsIn(it) });
};

const turn = async (work: Iterator<unknown>) => {
	while (!work.next().done) await undefined;
};

test('a builder waits for the worker, goes on with its answer, and does without a dead one', async () => {
	const told: unknown[] = [];
	const build = (answer?: Promise<number>) =>
		raised(
			(function* () {
				yield;
				told.push('asks');
				const came = yield* asked(answer);
				told.push(came);
				yield;
				return came ?? 'by itself';
			})(),
			turn
		);
	expect(await build(Bun.sleep(5).then(() => 7))).toBe(7);
	expect(await build(Promise.reject(new Error('the helper stopped')))).toBe('by itself');
	expect(await build()).toBe('by itself');
	expect(told).toEqual(['asks', 7, 'asks', undefined, 'asks', undefined]);
	// Whoever waits for something without which there is no place hears that it did not come.
	const lost = raised(
		(function* () {
			yield Promise.reject(new Error('no such file'));
		})(),
		turn
	);
	expect(lost).rejects.toThrow('no such file');
});

test('the match of the worker is the one the page would have played', async () => {
	const came = await over(sculptor.match());
	const [tape, steps] = [asTape(came.tape), asSteps(came.steps)];
	const own = played();
	const feet = made(stepsOf(own));
	expect(tape).toEqual(own);
	expect(steps).toEqual(feet);
	const at = (it: typeof own) => it.where(9, 1234.5, {} as Where);
	expect(at(tape)).toEqual(at(own));
	expect(steps.phaseAt(9, 1234.5)).toBe(feet.phaseAt(9, 1234.5));
}, 120_000);

test('the Bavaria of the worker is the one the page would have cast', async () => {
	const [near] = await over(sculptor.bavaria(0.42, 0.9));
	// Asked again, as somebody comes back to the field, it has not lost what it gave away.
	const [again] = await over(sculptor.bavaria(0.42, 0.9));
	expect(again.position).toEqual(near.position);
	const [there, here] = [shapeOf(near).geometry(), made(cast(0.42)).geometry()];
	for (const name of ['position', 'normal', 'uv', 'paint'])
		expect([name, there.attributes[name]]).toEqual([name, here.attributes[name]]);
	expect(there.index!.array).toEqual(here.index!.array);
}, 60_000);

let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

test('with a worker the page has little left to do for a match', async () => {
	const NAME = 'Stadium on Grünwalder Straße';
	const asks = {
		match: () => over(sculptor.match()),
		bavaria: (...sizes: [number, number]) => over(sculptor.bavaria(...sizes))
	};
	const work = async (worker?: typeof asks) => {
		const town = new Town(page, [listed(NAME)], {
			afar: true,
			card: 200e6,
			page: 100e6,
			asks: worker
		});
		await town.looks(spotOf(listed(NAME)), { seconds: 1 });
		expect(town.stood.has('match in the stadium')).toBe(true);
		expect(town.scene.getObjectByName('match')).toBeDefined();
		const match = town.spent.filter(({ what }) => what.startsWith('builds match'));
		town.stream.dispose();
		return match.reduce((sum, { ms }) => sum + ms, 0);
	};
	const [alone, helped] = [await work(), await work(asks)];
	console.log(
		`the page builds a match for ${alone.toFixed(0)} ms, with a worker ${helped.toFixed(0)}`
	);
	expect(helped).toBeLessThan(alone / 2);
}, 200_000);
