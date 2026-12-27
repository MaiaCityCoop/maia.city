// A phone has only the surroundings of the place it opened. To be taken farther means opening the
// page anew there; whoever only walks near a place that is missing is asked first.
import { expect, test } from 'bun:test';
import { type Listed, PARTS } from '../engine/parts';
import { REACH } from '../engine/pocket';
import { arrival, isFar, missing, nearby, PART_OF, Travel } from '../ui/travel';

const HOME = { x: 0, z: 0 };
const part = (name: string, more: Partial<Listed> = {}) =>
	({ name, layer: 'facades', build: () => ({}), ...more }) as unknown as Listed;
const LIST = [
	part('trees'),
	part('Theresienwiese', { at: [-1917, 645] }),
	part('Isar walk, south', {
		along: [
			[300, 500],
			[900, 2500],
			[900, 3500]
		]
	}),
	part('Eisbach wave', { at: [500, 0] })
];

test('farther than one can walk from where the page opened is another page', () => {
	expect(isFar(HOME, { x: REACH - 1, z: 0 })).toBe(false);
	expect(isFar(HOME, { x: 0, z: REACH + 1 })).toBe(true);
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
		phone.show({ x: x + 50, z, zoom: 0.1 });
		expect([phone.button.hidden, phone.button.textContent]).toEqual([
			false,
			'Load here: Stadium on Grünwalder Straße'
		]);
		phone.show({ x: x + 50, z, zoom: 0.8 });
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
