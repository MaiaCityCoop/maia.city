// A phone has only the surroundings of the place it opened. To be taken farther means opening the
// page anew there; whoever only walks near a place that is missing is asked first.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { toLocal } from '../city/geo';
import { type Listed, PARTS } from '../engine/parts';
import { LAKE, split, withLake } from '../engine/pocket';
import { GROWN } from '../engine/small';
import { coming } from '../engine/stream/budget';
import { PLACES } from '../ui/places';
import type { View } from '../engine/zoom';
import { arrival, isFar, missing, nearby, PART_OF, Travel } from '../ui/travel';

const HOME = { x: 0, z: 0 };
const part = (name: string, more: Partial<Listed> = {}) =>
	({ name, layer: 'facades', build: () => ({}), ...more }) as unknown as Listed;
const LIST = [
	part('trees'),
	part('Theresienwiese', { at: [-1917, 645] }),
	part('Isar walk, south', {
		along: [
			[300, 400],
			[900, 2500],
			[900, 3500]
		]
	}),
	part('Eisbach wave', { at: [500, 0] })
];

test('nobody loses the city by walking: however far, it is the same page', () => {
	for (const rung of ['pocket', 'bare'] as const)
		for (const x of [GROWN[rung] - 100, 2000, 9000])
			expect(isFar(HOME, { x, z: 0 }, rung)).toBe(false);
	expect(isFar(HOME, { x: 9000, z: 0 })).toBe(false);
});

test('were something built once around the opening, the page would open anew where it ends', () => {
	for (const rung of ['pocket', 'bare'] as const) {
		const end = GROWN[rung];
		expect(isFar(HOME, { x: end - 200, z: 0 }, rung, 1)).toBe(false);
		// One sees the bare ground from some way off, so it begins before the last tree.
		expect(isFar(HOME, { x: 0, z: end - 100 }, rung, 1)).toBe(true);
	}
});

test('what comes by itself as one gets near is neither offered nor a reason to open anew', () => {
	const site = PARTS.find(({ name }) => name === 'beer garden and temple hill')!;
	const eye = { x: site.along![0]![0] + 30, z: site.along![0]![1] };
	// It opened 800 m from there and has it in none of its pages: before, that was a button.
	const home = { x: eye.x - 700, z: eye.z + 390 };
	const comes = coming({ rung: 'pocket', tiles: {} });
	expect(split(PARTS, home, 'pocket', comes).left.has(site.name)).toBe(true);
	// The Isar walk is as near and does not stream yet; here it is about the garden alone.
	const left = new Set([site.name]);
	const went: string[][] = [];
	const stay = { rung: 'pocket', travels: (...to: string[]) => void went.push(to) };
	const world = { hour: 10, season: 'summer', weather: 'clear' } as never;
	const travel = (kit: object) => new Travel(stay as never, world, home, { kit } as never);
	const streams = travel({ left, comes });
	stays(streams, eye);
	expect([streams.button.hidden, went.length]).toEqual([true, 0]);
	expect([streams.to(eye, {}), streams.offers(site.name)]).toEqual([false, true]);
	// Without the stream the same city would have to open anew there.
	expect(travel({ left }).to(eye, {})).toBe(true);
});

test('only what was left out is offered, and only to whoever is near it', () => {
	const left = missing(LIST, HOME, 'pocket');
	expect(left.map(({ name }) => name)).toEqual(['Theresienwiese'] as never);
	expect(nearby(left, HOME, 'pocket')).toBeUndefined();
	const there = nearby(left, { x: -1700, z: 600 }, 'pocket');
	expect([there?.name, there?.at]).toEqual(['Theresienwiese', [-1917, 645]] as never);
	expect(missing(LIST, HOME, undefined)).toEqual([]);
});

test('a part along a river is offered at the point beside one, not at its first', () => {
	const left = missing(LIST, { x: -3000, z: 0 }, 'pocket');
	expect(nearby(left, { x: 880, z: 2450 }, 'pocket')?.at).toEqual([900, 2500]);
});

test('the smallest city offers nothing that it would not have there either', () => {
	const left = missing(LIST, HOME, 'bare');
	expect(left.length).toBeGreaterThan(0);
	expect(nearby(left, { x: -1900, z: 640 }, 'bare')).toBeUndefined();
});

test('one arrives over the roofs, in the same light, and the wishes know their places', () => {
	const world = { hour: 18.5, season: 'autumn', weather: 'clear' } as const;
	const hash = arrival({ x: 0, z: 0 }, world);
	expect(hash).toMatch(/^#at=48\.13\d+,11\.57\d+&zoom=0\.\d+&/);
	expect(hash).toContain('time=18:30&season=autumn');
	expect(PART_OF.match).toBe('Stadium on Grünwalder Straße');
	expect(PART_OF.tent).toBe(PART_OF.fair!);
});

test('the menu leads to a missing place by opening the page anew, and to a near one as ever', () => {
	const was = Object.getOwnPropertyDescriptor(globalThis, 'document');
	const value = { createElement: () => ({ append() {} }) };
	Object.defineProperty(globalThis, 'document', { value, configurable: true });
	try {
		const world = { hour: 10, season: 'summer', weather: 'clear' } as const;
		const went: string[][] = [];
		const page = (rung?: 'pocket' | 'bare') => {
			const stay = { rung, travels: (...to: string[]) => void went.push(to) };
			return new Travel(stay as never, world, HOME, {} as never);
		};
		const phone = page('pocket');
		expect(phone.to({ x: 300, z: 0 }, {})).toBe(false);
		expect(phone.to({ x: 0, z: 3000 }, { zoom: 0 })).toBe(true);
		expect(went.pop()![0]).toContain('&zoom=0&');
		// The football ground is far to the south; its button is there and brings one to it.
		expect([phone.grants('match', false), phone.awaits('match')]).toEqual([true, true]);
		expect(phone.for('match')).toBe(true);
		expect(went.pop()![1]).toBe('match');
		// Without its gate a yard is a trap, and no page a phone opens has one.
		expect([phone.for('tram'), phone.grants('yard', true)]).toEqual([false, false]);
		// Beside it one is asked; from high above and at home nothing is offered.
		const [x, z] = PARTS.find(({ name }) => name === PART_OF.match)!.at!;
		phone.show({ x: x + 50, z, zoom: 0.4 });
		expect([phone.button.hidden, phone.button.textContent]).toEqual([
			false,
			'Load here: Stadium on Grünwalder Straße'
		]);
		phone.show({ x: x + 50, z, zoom: 0.9 });
		expect(phone.button.hidden).toBe(true);
		// The smallest city has no stadium anywhere, and a computer has everything.
		expect(page('bare').grants('match', true)).toBe(false);
		const computer = page();
		expect(computer.grants('yard', true)).toBe(true);
		expect([computer.grants('match', true), computer.to({ x: 0, z: 9000 }, {})]).toEqual([
			true,
			false
		]);
		expect(went).toEqual([]);
	} finally {
		if (was) Object.defineProperty(globalThis, 'document', was);
		else delete (globalThis as Record<string, unknown>).document;
	}
});

/** A page without a screen: buttons are plain objects, and every trip is written down. */
function pageAt(home: { x: number; z: number }, rung?: 'pocket' | 'bare') {
	const went: string[][] = [];
	const stay = { rung, travels: (...to: string[]) => void went.push(to) };
	const world = { hour: 10, season: 'summer', weather: 'clear' } as never;
	const { left } = split(PARTS, home, rung);
	return {
		went,
		world,
		travel: new Travel(stay as never, world, home, { kit: { left } } as never)
	};
}
const screen = Object.getOwnPropertyDescriptor(globalThis, 'document');
beforeAll(() => {
	const value = { createElement: () => ({ append() {} }) };
	Object.defineProperty(globalThis, 'document', { value, configurable: true });
});
afterAll(() => {
	if (screen) Object.defineProperty(globalThis, 'document', screen);
	else delete (globalThis as Record<string, unknown>).document;
});
const [LX, LZ] = LAKE.at;

test('a phone that opens at the lake has the lake, and one in the middle leaves it at home', () => {
	const files = { terrain: 'a', lake: 'b', rung: 'pocket' } as never as Parameters<
		typeof withLake
	>[0];
	expect(withLake(files, { x: LX + 300, z: LZ }).lake).toBe('b');
	expect(withLake(files, HOME).lake).toBeUndefined();
	expect(withLake(files, undefined).lake).toBeUndefined();
	expect(withLake({ ...files, rung: 'bare' }, { x: LX, z: LZ }).lake).toBeUndefined();
	// A computer has it wherever it opens.
	expect(withLake({ ...files, rung: undefined }, HOME).lake).toBe('b');
	expect(split(PARTS, HOME, 'pocket').left.has(LAKE.name)).toBe(true);
	expect(split(PARTS, { x: LX, z: LZ }, 'pocket').left.has(LAKE.name)).toBe(false);
	expect(split(PARTS, HOME).left.size).toBe(0);
});

test('a phone is taken to a boat, and beside the lake the lake is what it is offered', () => {
	const { travel, went } = pageAt(HOME, 'pocket');
	expect([travel.grants('boat', false), travel.for('boat')]).toEqual([true, true]);
	expect(went.pop()![1]).toBe('boat');
	travel.show({ x: LX + 60, z: LZ, zoom: 0.35, yaw: 0, tilt: 0 });
	expect(travel.button.textContent).toBe('Load here: Kleinhesseloher See');
	expect(pageAt(HOME, 'bare').travel.grants('boat', false)).toBe(false);
});

test('whoever comes down on a place that is missing gets it without asking, and only once', () => {
	const { travel, went } = pageAt(HOME, 'pocket');
	const over = { x: LX + 60, z: LZ + 20, yaw: 1, tilt: 0 };
	travel.show({ ...over, zoom: 0.8 });
	travel.show({ ...over, zoom: 0.4 });
	expect(went).toEqual([]);
	travel.show({ ...over, zoom: 0.25 });
	travel.show({ ...over, zoom: 0.2 });
	expect(went).toHaveLength(1);
	// It opens where one came down, not in the middle of the water, and looks the same way.
	const [lat, lon] = /at=([\d.]+),([\d.]+)/.exec(went[0]![0]!)!.slice(1).map(Number);
	const [x, z] = toLocal(lon!, lat!);
	expect(Math.hypot(x - over.x, z - over.z)).toBeLessThan(2);
	expect(went[0]![0]).toContain('&look=57&');
	// Who lands where nothing is missing is not torn away.
	const lucky = pageAt(HOME, 'pocket');
	for (const zoom of [0.8, 0.2, 0, 0, 0, 0, 0])
		lucky.travel.show({ ...HOME, yaw: 0, tilt: 0, zoom });
	expect([lucky.went.length, lucky.travel.button.hidden]).toEqual([0, true]);
	const computer = pageAt(HOME);
	computer.travel.show({ ...over, zoom: 0.8 });
	computer.travel.show({ ...over, zoom: 0.1 });
	expect([computer.went.length, computer.travel.button.hidden]).toEqual([0, true]);
});

/** Looks in as often as a page does while somebody stays at one place for some seconds. */
const stays = (travel: Travel, eye: Partial<View> & typeof HOME, resting = true, times = 8) => {
	for (let i = 0; i < times; i++) travel.show({ yaw: 0, tilt: 0, zoom: 0, ...eye }, resting);
};

test('whoever walks out of what stood when the page opened loses nothing: it is the same page', () => {
	// As on the iPad: at the Chinese Tower, a kilometre from where the page opened.
	const { travel, went } = pageAt({ x: 600, z: -900 }, 'pocket');
	for (const eye of [
		{ x: 700, z: -1000 },
		{ x: 1240, z: -1660 }
	]) {
		stays(travel, eye);
		expect([went.length, travel.button.hidden]).toEqual([0, true]);
	}
	const small = pageAt(HOME, 'bare');
	stays(small.travel, { x: 0, z: 560, zoom: 0.1 });
	expect([small.went.length, small.travel.button.hidden]).toEqual([0, true]);
});

test('beside a place that was left out the page still opens anew, and says so first', () => {
	const { travel, went } = pageAt(HOME, 'pocket');
	const eye = { x: 1240, z: -1660, yaw: 1, tilt: 0.1 };
	travel.show({ ...eye, zoom: 0 }, true);
	// First it says what comes, so that nobody thinks the page has broken.
	expect([went.length, travel.button.hidden]).toEqual([0, false]);
	expect(travel.button.textContent).toMatch(/^Loading/);
	stays(travel, eye);
	expect(went).toHaveLength(1);
	// One stands where one stood, on the ground, and looks the same way.
	expect(went[0]![0]).toContain('&zoom=0&look=57&up=6');
	// Opened there, nothing is missing any more, and the page stays.
	const there = pageAt(eye, 'pocket');
	stays(there.travel, eye);
	expect(there.went).toEqual([]);
});

test('from the height at which one looks over a quarter the city comes along too', () => {
	// An iPad hung over the English Garden and showed one tower on an empty lawn.
	const garden = { x: 1235, z: -1640, yaw: 0, tilt: 0 };
	for (const zoom of [0.4, 0.6, 0.78]) {
		const { travel, went } = pageAt(HOME, 'pocket');
		// Whoever flies on is not stopped, however long it takes.
		for (let k = 0; k < 20; k++) travel.show({ ...garden, x: garden.x - k * 30, zoom }, true);
		expect([zoom, went.length]).toEqual([zoom, 0]);
		stays(travel, { ...garden, zoom });
		expect([zoom, went.length]).toEqual([zoom, 1]);
		expect(went[0]![0]).toContain(`&zoom=${zoom}&`);
	}
	// All of the city at once is no place to be brought to.
	const { travel, went } = pageAt(HOME, 'pocket');
	stays(travel, { ...garden, zoom: 0.95 });
	expect([went.length, travel.button.hidden]).toEqual([0, true]);
});

test('nobody is taken out of a tram, a boat, the water or a game; there the button waits', () => {
	const { travel, went } = pageAt(HOME, 'pocket');
	stays(travel, { x: 0, z: 1100 }, false);
	expect(went).toEqual([]);
	expect(travel.button.textContent).toMatch(/^Load here: /);
	travel.button.onclick!({} as never);
	expect(went).toHaveLength(1);
	// A glance on the way somewhere else is no wish to stop there.
	const above = pageAt(HOME, 'pocket');
	stays(above.travel, { x: 0, z: 1100, zoom: 0.4 }, true, 3);
	stays(above.travel, { x: 0, z: 1100 }, true, 1);
	stays(above.travel, { x: 0, z: 100 }, true);
	expect(above.went).toEqual([]);
	const computer = pageAt(HOME);
	stays(computer.travel, { x: 0, z: 2500 });
	expect([computer.went.length, computer.travel.button.hidden]).toEqual([0, true]);
});

test('every place in the menu has on a phone what it is known for', () => {
	const names = PLACES.map(({ label }) => label);
	for (const name of ['Marienplatz', 'Kleinhesseloher See', 'Oktoberfest', 'Eisbach wave'])
		expect(names).toContain(name);
	for (const { label, at, part } of PLACES) {
		if (!part) continue;
		const { travel, went } = pageAt(HOME, 'pocket');
		const there = { x: at[0], z: at[1] };
		const lacks = split(PARTS, HOME, 'pocket').left.has(part);
		expect([label, travel.to(there, {})]).toEqual([label, lacks]);
		expect([label, went.length]).toEqual([label, Number(lacks)]);
		expect([label, split(PARTS, there, 'pocket').left.has(part)]).toEqual([label, false]);
		// The smallest city would show an empty field there, so it does not name the place.
		expect([label, pageAt(HOME, 'bare').travel.offers(part)]).toEqual([label, false]);
		expect([label, travel.offers(part)]).toEqual([label, true]);
	}
});

test('whoever comes to the Theresienwiese finds the fair, and may close it again', () => {
	const [x, z] = PARTS.find(({ name }) => name === 'Theresienwiese')!.at!;
	const guest = (home: typeof HOME, rung?: 'pocket') => {
		const page = pageAt(home, rung);
		const world = page.world as { season: string };
		page.travel.fair = {
			closed: () => world.season !== 'autumn',
			opens: () => (world.season = 'autumn')
		};
		return { ...page, season: world };
	};
	// On a phone it lies on another page, and that one opens in autumn.
	const phone = guest(HOME, 'pocket');
	stays(phone.travel, { x: x + 60, z });
	expect(phone.went.map(([to]) => /season=(\w+)/.exec(to!)![1])).toEqual(['autumn']);
	const landed = guest(HOME, 'pocket');
	landed.travel.show({ x: x + 60, z, zoom: 0.8 });
	landed.travel.show({ x: x + 60, z, zoom: 0.2 });
	expect(landed.went[0]![0]).toContain('season=autumn');
	// On a computer it opens under one's feet, once: whoever wants winter there has winter.
	const computer = guest(HOME);
	stays(computer.travel, { x: x + 60, z, zoom: 0.4 }, true, 3);
	expect(computer.season.season).toBe('summer');
	const over = guest(HOME);
	stays(over.travel, { x: x + 60, z, zoom: 0.78 });
	expect([over.season.season, over.went.length]).toEqual(['autumn', 0]);
	stays(computer.travel, { x: x + 60, z });
	expect([computer.season.season, computer.went.length]).toEqual(['autumn', 0]);
	computer.season.season = 'winter';
	stays(computer.travel, { x: x + 90, z });
	expect(computer.season.season).toBe('winter');
	// A link that shows the meadow in winter shows it in winter.
	const linked = guest({ x, z }, 'pocket');
	stays(linked.travel, { x, z });
	expect(linked.season.season).toBe('summer');
	// Another place leaves the season alone.
	const lake = guest(HOME, 'pocket');
	stays(lake.travel, { x: LX, z: LZ });
	expect(lake.went[0]![0]).toContain('season=summer');
});

test('on the empty Theresienwiese one button opens the fair, on every machine', () => {
	for (const rung of ['pocket', undefined] as const) {
		const [x, z] = PARTS.find(({ name }) => name === 'Theresienwiese')!.at!;
		const { travel, world } = pageAt({ x, z }, rung);
		let opened = 0;
		travel.fair = {
			closed: () => (world as { season: string }).season !== 'autumn',
			opens: () => ++opened
		};
		// It opened there, so nothing changes by itself.
		travel.show({ x: x + 40, z, yaw: 0, tilt: 0, zoom: 0.2 });
		expect([travel.button.hidden, travel.button.textContent]).toEqual([
			false,
			'Open the Oktoberfest'
		]);
		travel.button.onclick!({} as never);
		expect(opened).toBe(1);
		(world as { season: string }).season = 'autumn';
		travel.show({ x: x + 40, z, yaw: 0, tilt: 0, zoom: 0.2 });
		expect(travel.button.hidden).toBe(true);
	}
});
