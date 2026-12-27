// Everything that moves against everything fixed and against each other, by the clock of the city:
// half a minute at 3, 8, 13, 18 and 22 o'clock of a weekday in summer. The limits are today's numbers;
// they may only go down, and the goal of every one is zero.
import { beforeAll, expect, test } from 'bun:test';
import { hold, type Kind } from './solid/lists';
import { HOURS, LONG, type Meeting, meetings, parkedCars } from './solid/moving';

const all: Meeting[] = [];
const about: Record<string, number>[] = [];
beforeAll(() => {
	for (const hour of HOURS) {
		const { found, about: who } = meetings(hour);
		all.push(...found.map((f) => ({ ...f, what: `${f.hour} h: ${f.what}` })));
		about.push(who);
	}
}, 240000);

const counted = `${LONG} s at each of ${HOURS.join(', ')} o'clock, twice a second.`;
/** How often a minute each pair met, hour by hour. */
function table(list: readonly Meeting[]): string {
	const pairs = [...new Set(list.map((m) => m.pair))].sort();
	const per = (pair: string) =>
		HOURS.map((h) =>
			Math.round((list.filter((m) => m.pair === pair && m.hour === h).length * 60) / LONG)
		).join(' ');
	return pairs.map((pair) => `${pair}, a minute at ${HOURS.join(' ')} h: ${per(pair)}`).join('. ');
}
const held = (kind: Kind, of: (pair: string) => boolean) => {
	const list = all.filter((m) => of(m.pair));
	hold([kind, list, `${counted} ${table(list)}`]);
};

test('the streets are full while they are looked at', () => {
	console.log('about:', JSON.stringify(about));
	expect(about[1]!.car).toBeGreaterThan(100);
	expect(about[1]!.person).toBeGreaterThan(1000);
	expect(about[1]!.bus).toBeGreaterThan(20);
	expect(about[1]!.tram).toBeGreaterThan(20);
});

test('nobody moves through something fixed', () =>
	held('meetings with something fixed', (p) => p.endsWith('something fixed')));

test('no vehicle drives through another', () =>
	held('vehicles in each other', (p) => !p.includes('person') && !p.endsWith('fixed')));

test('no vehicle drives through somebody', () =>
	held(
		'vehicles in people',
		(p) => p.includes('person') && p !== 'person and person' && !p.endsWith('fixed')
	));

test('nobody walks through somebody', () =>
	held('people in each other', (p) => p === 'person and person'));

test('no car is parked in something', () =>
	hold(['parked cars', parkedCars(), 'All parked cars, against everything fixed and each other.']));
