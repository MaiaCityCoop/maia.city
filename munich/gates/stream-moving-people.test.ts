// People are met wherever the plan of the city has them, no matter where a phone's page was opened:
// the same ones, at the same second on the same spot, as a page has them that was opened there.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { type InstancedBufferGeometry, type Mesh, Scene, Vector3, WebGLRenderer } from 'three';
import type { Season } from '../film/types';
import type { Kit } from '../engine/parts';
import type { PartName } from '../engine/solid/register';
import type { Part } from '../engine/part';
import { layPeople } from '../engine/people';
import type { People } from '../engine/people/table';
import { restTown, townOf } from '../engine/people/plan/kept';
import { lighten } from '../engine/render/carry';
import type { Small } from '../engine/small';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { type At, HOME, mapOf, opened, pageOf, sees, timed } from './stream-moving/town';

const back = paperPage();
lighten(true, 'pocket');
/** Streets and squares where people walk, all of them farther from Marienplatz than it reached. */
const THERE: Readonly<Record<string, At>> = {
	'Schwabing, Türkenstraße': [-40, -1010],
	Ludwigstraße: [330, -980],
	Glockenbach: [-430, 880],
	'Isartor and the river': [940, 420]
};
type Crowd = Part & { walkers: { people: People } };
type Rows = { row(i: number, n: number): number };
let kit: Kit;
const cities = new Map<string, Crowd>();
/** Milliseconds of each piece in which a phone lays the people out and dresses them. */
const pieces: number[] = [];
const city = (name: string, small?: Small) => {
	const left = new Set<PartName>(['gateways and yards']);
	const map = small ? pageOf(kit, small) : kit;
	const own = { ...map, scene: new Scene(), small, left, pass: () => () => {} } as unknown as Kit;
	if (!cities.has(name)) cities.set(name, timed(layPeople(own), small && pieces) as Crowd);
	return cities.get(name)!;
};
beforeAll(async () => {
	const renderer = new WebGLRenderer({ canvas: paperCanvas(402, 714) });
	kit = { ...(await mapOf()), renderer } as unknown as Kit;
}, 100_000);
afterAll(() => {
	for (const it of cities.values()) it.dispose();
	lighten(false);
	back();
});

type Met = readonly [seed: number, x: number, z: number];
/** Everybody in the picture who has a body or an image of one, by what is theirs for good, and where.
 * Images are handed to the card by the dozen, and those outside the picture are not seen. */
function met(people: Crowd, at: At, yaw: number, time = 1234): Met[] {
	const frame = sees(at, kit.height, { yaw, time, hour: 17 });
	people.update(frame);
	const { people: table } = people.walkers;
	const spot = { x: 0, y: 0, z: 0, heading: 0 };
	const out = new Map<number, Met>();
	const seen = new Vector3();
	people.object.traverse((it) => {
		const { geometry } = it as Mesh<InstancedBufferGeometry>;
		const numbers = geometry?.getAttribute('aNumber');
		if (!numbers) return;
		for (let k = 0; k < geometry.instanceCount; k++) {
			const i = numbers.getX(k);
			const p = table.whereIs(i, time, spot);
			if (Math.hypot(p.x - at[0], p.z - at[1]) > 700) continue;
			const { x: across, y: high, z: deep } = seen.set(p.x, p.y + 0.9, p.z).project(frame.camera);
			if (Math.abs(across) > 1 || Math.abs(high) > 1 || deep > 1) continue;
			out.set(i, [table.list[i]!.seed, p.x, p.z]);
		}
	});
	return [...out.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

test('wherever one goes, one meets whom a page opened there would meet', () => {
	const phone = city('home', opened(HOME));
	const whole = city('whole');
	for (const [name, at] of Object.entries(THERE)) {
		const all = [0, 2, 4].map((yaw) => [met(phone, at, yaw), met(whole, at, yaw)] as const);
		for (const [here, there] of all) {
			expect([name, here.map(([seed]) => seed)]).toEqual([name, there.map(([seed]) => seed)]);
			// A phone's page knows the ways to the millimetre.
			here.forEach(([, x, z], k) =>
				expect(Math.hypot(x - there[k]![1], z - there[k]![2])).toBeLessThan(0.002)
			);
		}
		expect([name, Math.max(...all.map(([, there]) => there.length)) > 15]).toEqual([name, true]);
	}
}, 100_000);

test('they are laid out and dressed in small pieces, none of which holds up the picture', () => {
	city('home', opened(HOME));
	const all = pieces.reduce((sum, ms) => sum + ms, 0);
	const [longest, second] = pieces.toSorted((a, b) => b - a) as [number, number];
	console.log('laid in', pieces.length, { all, longest, second });
	expect(pieces.length).toBeGreaterThan(5000);
	expect(second / all).toBeLessThan(0.02);
});

test('a new season does not halt the picture of a phone, and then everybody is dressed for it', () => {
	const [phone, whole] = [city('home', opened(HOME)), city('whole')];
	const see = (people: Crowd, season: Season, dt: number) => {
		const frame = sees(HOME, kit.height, { dt });
		people.update({ ...frame, air: { ...frame.air, season } });
	};
	/** What everybody has on: their clothes by number, and the colours of them. */
	const worn = ({ walkers: { people } }: Crowd) => {
		const at = (i: number) => (people as unknown as Rows).row(i, 3);
		return people.list.map((_, i) => people.rows.slice(at(i), at(i) + 12).join());
	};
	for (const people of [phone, whole]) see(people, 'summer', 0);
	const summer = worn(phone);
	see(phone, 'winter', 1 / 30);
	expect(worn(phone).every((it, i) => it === summer[i])).toBe(true);
	for (let k = 0; k < 1500; k++) see(phone, 'winter', 1 / 30);
	see(whole, 'winter', 1 / 30);
	expect(worn(phone).filter((it, i) => it !== summer[i]).length).toBeGreaterThan(1000);
	// The whole city has more people in it: whoever is in both is dressed the same.
	const name = ({ walkers: { people } }: Crowd) =>
		people.list.map(({ seed, x, z }) => `${seed} ${x} ${z}`);
	const theirs = worn(whole);
	const both = new Map(name(whole).map((who, i) => [who, theirs[i]]));
	expect(worn(phone)).toEqual(name(phone).map((who) => both.get(who)!));
	for (const people of [phone, whole]) see(people, 'summer', 0);
	expect(worn(phone)).toEqual(summer);
}, 100_000);

test('what a phone forgets of the streets is the same when it is laid out anew', () => {
	const asked = { baked: kit.baked, height: kit.height, list: kit.walls.list };
	city('home', opened(HOME));
	restTown(asked);
	const kept = townOf(asked);
	expect(kept.things.length).toBeGreaterThan(5000);
	expect(kept.floor.bytes).toBeLessThan(5e6);
	expect(kept.bodies.bytes).toBeLessThan(2e6);
	const { people, ways } = kept;
	const { list } = city('whole').walkers.people;
	const own = new Set(list.map(({ seed, x, z }) => `${seed} ${x} ${z}`));
	expect(people.every(({ seed, x, z }) => own.has(`${seed} ${x} ${z}`))).toBe(true);
	expect(ways.loops.length).toBeGreaterThan(100);
	expect(townOf(asked).people).toBe(people);
	// The ground under them is not laid a second time.
	expect(townOf(asked).floor).toBe(kept.floor);
}, 100_000);

test('whoever walks there cannot be run through', () => {
	const { people } = city('home', opened(HOME)).walkers;
	const walkers = people.list.filter((p) => p.loop);
	expect(walkers.length).toBeGreaterThan(1000);
	for (const at of Object.values(THERE)) {
		const close = people.blocks.some(
			({ minX, maxX, minZ, maxZ }) =>
				at[0] > minX - 60 && at[0] < maxX + 60 && at[1] > minZ - 60 && at[1] < maxZ + 60
		);
		expect([at, close]).toEqual([at, true]);
	}
});
