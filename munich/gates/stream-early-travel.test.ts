// The day on which nothing is bound any more to the place a page opened at (BOUND in budget.ts is
// empty) and every place comes by itself: nobody is ever sent to another page, whatever they come to,
// and nothing says that something has to be loaded. What the menu names lies in this city, there
// already or on its way. A place that does not come yet is still to be had, by the way of before.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Wanted } from '../engine/guest/spots';
import { EVERY, LAKE } from '../engine/pocket';
import type { PartName } from '../engine/solid/register';
import { SITES } from '../engine/stream/budget';
import { PLACES } from '../ui/places';
import { Sought } from '../ui/sought';
import { PART_OF, Travel } from '../ui/travel';

const screen = Object.getOwnPropertyDescriptor(globalThis, 'document');
beforeAll(() => {
	const value = { createElement: () => ({ append() {} }) };
	Object.defineProperty(globalThis, 'document', { value, configurable: true });
});
afterAll(() => {
	if (screen) Object.defineProperty(globalThis, 'document', screen);
	else delete (globalThis as Record<string, unknown>).document;
});

const HOME = { x: 0, z: 0 };
const TENTED = EVERY.filter(({ at, along }) => at || along).map(({ name }) => name);

/** A phone's page in a city out of which `gone` does not come by itself and all the rest does. */
function page(rung: 'pocket' | 'bare', gone: readonly PartName[] = [], bound = 0) {
	const went: string[][] = [];
	const stay = { rung, travels: (...to: string[]) => void went.push(to) };
	const world = { hour: 10, season: 'summer', weather: 'clear' } as { season: string };
	const comes = new Set(TENTED.filter((name) => !gone.includes(name)));
	const kit = { left: new Set([...TENTED, ...gone]), comes };
	const travel = new Travel(stay as never, world as never, HOME, { kit } as never, bound);
	travel.fair = {
		closed: () => world.season !== 'autumn',
		opens: () => void (world.season = 'autumn')
	};
	return { travel, went, world };
}

test('wherever one goes, walks, hovers or lands, the page stays and says nothing', () => {
	for (const rung of ['pocket', 'bare'] as const) {
		const { travel, went } = page(rung);
		const seen = new Set<string>();
		for (const { at, along } of EVERY)
			for (const [x, z] of at ? [at] : (along ?? []))
				for (const zoom of [0.8, 0.25, 0, 0, 0, 0, 0, 0, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6]) {
					travel.show({ x: x + 20, z, zoom, yaw: 0, tilt: 0 });
					if (!travel.button.hidden) seen.add(travel.button.textContent!);
				}
		for (let far = 0; far < 5000; far += 100)
			travel.show({ x: far, z: far / 3, zoom: 0, yaw: 0, tilt: 0 });
		expect([rung, went]).toEqual([rung, []]);
		// The fair is a thing of the season, not of the page.
		expect([...seen].filter((says) => says !== 'Open the Oktoberfest')).toEqual([]);
	}
	// The same city, as long as something of it is bound to one place, would have to open anew.
	const { travel, went } = page('pocket', [], 1);
	for (let i = 0; i < 9; i++) travel.show({ x: 0, z: 2500, zoom: 0, yaw: 0, tilt: 0 });
	expect(went).toHaveLength(1);
});

test('a place that does not come yet is not lost: a page opens there, and only there', () => {
	const { travel, went } = page('pocket', ['Eisbach wave']);
	const wave = EVERY.find(({ name }) => name === 'Eisbach wave')!.at!;
	for (let i = 0; i < 9; i++) travel.show({ x: 0, z: 2500, zoom: 0, yaw: 0, tilt: 0 });
	expect([went.length, travel.button.hidden]).toEqual([0, true]);
	for (let i = 0; i < 9; i++) travel.show({ x: wave[0], z: wave[1], zoom: 0, yaw: 0, tilt: 0 });
	expect(went).toHaveLength(1);
	expect([travel.grants('wave', false), travel.for('wave'), went.length]).toEqual([true, true, 2]);
	// The smallest city would not have it there either: it is not named, and nothing opens.
	const small = page('bare', ['Eisbach wave']);
	for (let i = 0; i < 9; i++)
		small.travel.show({ x: wave[0], z: wave[1], zoom: 0, yaw: 0, tilt: 0 });
	expect([small.went.length, small.travel.button.hidden]).toEqual([0, true]);
	expect(small.travel.offers('Eisbach wave')).toBe(false);
});

test('every place of the menu lies in this page, and only what is missing is not named', () => {
	for (const [rung, gone] of [
		['pocket', []],
		['bare', ['Hackerbrücke']]
	] as const) {
		const { travel, went } = page(rung, gone);
		for (const { at, part } of PLACES) {
			expect([part, travel.to({ x: at[0], z: at[1] }, {})]).toEqual([part, false]);
			expect([part, travel.offers(part)]).toEqual([part, !part || part !== gone[0]]);
		}
		expect(went).toEqual([]);
	}
});

test('a ride whose place is on its way is granted, and one knows where to wait for it', () => {
	const { travel, went } = page('bare', ['Eisbach wave']);
	for (const wish of ['boat', 'match', 'tent', 'fair'] as const) {
		expect([wish, travel.grants(wish, false), travel.for(wish)]).toEqual([wish, true, false]);
		const at = EVERY.find(({ name }) => name === PART_OF[wish])!.at!;
		expect([wish, travel.where(wish)]).toEqual([wish, at]);
	}
	expect([travel.grants('wave', false), travel.where('wave')]).toEqual([false, undefined]);
	// What is no place's own is there or not.
	expect([travel.grants('bus', false), travel.grants('bus', true)]).toEqual([false, true]);
	expect(went).toEqual([]);
});

test('one goes there first, and is set down as soon as it stands, unless one has gone on', () => {
	const there = new Set<Wanted>();
	const took: Wanted[] = [];
	const goes: number[][] = [];
	const { travel } = page('pocket');
	const sought = new Sought(travel, {
		has: (wish) => there.has(wish),
		takes: (wish) => took.push(wish) > 0,
		goes: (x, z) => void goes.push([x, z])
	});
	const at = EVERY.find(({ name }) => name === PART_OF.match)!.at!;
	const eye = { x: at[0], z: at[1] };
	expect([sought.asks('match'), goes, took]).toEqual([true, [[...at]], []]);
	for (let i = 0; i < 20; i++) sought.look(eye);
	expect(took).toEqual([]);
	there.add('match');
	sought.look(eye);
	sought.look(eye);
	expect(took).toEqual(['match']);
	// It is there: nobody has to go anywhere first.
	expect([sought.asks('match'), goes.length]).toEqual([false, 1]);
	// Whoever has walked off or wished for something else is left in peace.
	sought.asks('boat');
	sought.look({ x: LAKE.at[0], z: LAKE.at[1] });
	sought.look({ x: 0, z: 0 });
	there.add('boat');
	sought.look({ x: LAKE.at[0], z: LAKE.at[1] });
	expect(took).toEqual(['match']);
	sought.asks('tent');
	sought.asks('match');
	there.add('tent');
	sought.look({ x: -1917, z: 645 });
	expect(took).toEqual(['match']);
	// Something this city has nowhere is no search.
	expect(sought.asks('tram')).toBe(false);
});

test('all that is counted under the lid today is known to come', () => {
	for (const name of Object.keys(SITES)) expect(TENTED).toContain(name as PartName);
});
