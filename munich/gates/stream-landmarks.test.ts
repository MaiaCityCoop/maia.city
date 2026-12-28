// The famous buildings of a phone's city, wherever its page opened and wherever one goes: each of
// them has one of its two shapes in every single picture and never a plain house in it, the fine one
// is there before one stands before it, the lid holds, and nothing is left behind.
import { afterAll, expect, setDefaultTimeout, test } from 'bun:test';
import { Vector3, WebGLRenderer } from 'three';
import { nearby, toEdge } from '../engine/landmarks/detail';
import { MODELS } from '../engine/landmarks/models';
import { atOnce } from '../engine/part';
import { lighten } from '../engine/render/carry';
import { STADIUM } from '../engine/stadium';
import { Stream } from '../engine/stream';
import { coming, LANDMARKS, POT, RIVERSIDE } from '../engine/stream/budget';
import { NOTHING, plus, weightIn } from '../engine/stream/contract';
import { openStone } from '../engine/stream/stone';
import { wishesOf } from '../engine/stream/wishes';
import { keepBook } from '../film/weight/card';
import { onDisk } from '../film/weight/count';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { WORLD } from '../city/geo';
import { seen, type Town, townAt } from './stream-landmarks/town';

setDefaultTimeout(400_000);
const back = paperPage();
lighten(true, 'pocket');
afterAll(() => {
	lighten(false);
	back();
});
const canvas = paperCanvas(402, 714);
const book = keepBook(canvas.getContext('webgl2')!);
const renderer = new WebGLRenderer({ canvas });
const held = () => Object.values(book.held()).reduce((a, b) => a + b, 0);
const HOME = { x: 0, z: 40 };

/** What is wrong with a picture: a landmark that shows both of its shapes or none, a plain house where
 * one stands. */
function wrongIn({ landmarks, houses }: Town): string[] {
	const shows = new Map<string, number>();
	for (const it of landmarks.object.children) {
		const name = it.name.replace(/ (near|far)$/, '');
		shows.set(name, (shows.get(name) ?? 0) + Number(seen(it)));
	}
	const taken = houses.part.tiles.filter(({ instead }) => instead === 'landmarks');
	const plain = new Set(taken.map(({ id }) => id));
	const rests = houses.part.tiles.length > 0 && taken.every((it) => houses.part.rests(it));
	const back = houses.object.children.filter(
		(it) => it.visible && plain.has(it.name.replace(/^far /, ''))
	);
	return [
		...MODELS.filter(({ name }) => shows.get(name) !== 1).map(
			({ name }) => `${name} shows ${shows.get(name)} shapes`
		),
		...(rests && taken.length ? [] : ['the plain houses do not rest']),
		...back.map(({ name }) => `plain houses of ${name}`)
	];
}
/** Those one stands before that still look as from afar, with the metres to them. */
function lateIn({ landmarks: { object }, height }: Town, x: number, z: number): string[] {
	const eye = new Vector3(x, height(x, z) + 1.7, z);
	return MODELS.filter(
		(it) =>
			nearby(eye, it, 'low') && !seen(object.children.find((o) => o.name === `${it.name} near`))
	).map((it) => `${it.name} at ${toEdge(eye, it).toFixed(0)} m`);
}
function closed({ stream, landmarks, houses }: Town): void {
	stream.dispose();
	landmarks.dispose();
	houses.dispose();
}
/** A way past all of them, each time on to the nearest that is left. */
function round(from: { x: number; z: number }): [x: number, z: number][] {
	const left = [...MODELS];
	const way: [number, number][] = [[from.x, from.z]];
	while (left.length) {
		const [x, z] = way.at(-1)!;
		const far = ({ at }: (typeof left)[number]) => Math.hypot(at[0] - x, at[1] - z);
		left.sort((a, b) => far(a) - far(b));
		way.push([...left.shift()!.at]);
	}
	return way;
}
/** Somebody on a bicycle: two metres in every quarter of a second; and metres a second on foot. */
const [STEP, TAKES, RUNS] = [2, 0.25, 6];

test('whoever rides past all of them sees each in one shape, and fine before he is near', async () => {
	const town = await townAt(renderer, HOME);
	const { stream, look, rests } = town;
	const wrong = new Set<string>();
	const check = () => {
		for (const it of wrongIn(town)) wrong.add(it);
	};
	await rests(HOME.x, HOME.z, check);
	const late: string[] = [];
	const way = round(HOME);
	let pictures = 0;
	for (let k = 1; k < way.length; k++) {
		const [[ax, az], [bx, bz]] = [way[k - 1]!, way[k]!];
		const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / STEP);
		for (let i = 1; i <= steps; i++, pictures++) {
			const [x, z] = [ax + ((bx - ax) * i) / steps, az + ((bz - az) * i) / steps];
			await look(x, z, 1.7, TAKES);
			check();
			late.push(...lateIn(town, x, z));
		}
	}
	const { worst } = stream.keeper;
	console.log(pictures, 'pictures', 'most held', worst, 'late', late);
	expect([...wrong]).toEqual([]);
	expect(late).toEqual([]);
	expect(pictures).toBeGreaterThan(3000);
	expect(worst.card).toBeLessThanOrEqual(POT.card);
	expect(worst.page).toBeLessThanOrEqual(POT.page);
	closed(town);
});

test('opened at the football ground all of them stand, and a jump on the map leads to each', async () => {
	const town = await townAt(renderer, { x: STADIUM[0], z: STADIUM[1] });
	const wrong = new Set<string>();
	const check = () => {
		for (const it of wrongIn(town)) wrong.add(it);
	};
	// Before the first picture is drawn they all stand there already.
	check();
	expect([...wrong]).toEqual([]);
	await town.rests(...STADIUM, check);
	// Straight to a landmark it stands there as from afar, and then in full.
	for (const { at } of MODELS) {
		await town.rests(at[0] + 9, at[1] + 7, check);
		expect(lateIn(town, at[0] + 9, at[1] + 7)).toEqual([]);
	}
	expect([...wrong]).toEqual([]);
	closed(town);
});

test('coming home three times leaves the same bytes on the card and nothing in the way', async () => {
	const town = await townAt(renderer, HOME);
	const { rests, landmarks, space, stream } = town;
	const state = async () => {
		await rests(HOME.x, HOME.z);
		const names = [...landmarks.indoors.moulded!].sort();
		return [
			held(),
			stream.keeper.taken,
			landmarks.object.children.length,
			space.rooms.length,
			names
		];
	};
	const first = await state();
	expect((first.at(-1) as string[]).length).toBeGreaterThan(3);
	for (let k = 0; k < 3; k++) {
		for (const [x, z] of [[160, -557], [-690, -900], [-712, -178], STADIUM] as const)
			await rests(x, z);
		// At the football ground no landmark is near, and nothing of any is there but its far shape.
		expect(landmarks.object.children.length).toBe(MODELS.length);
		expect(landmarks.indoors.moulded).toEqual([]);
		expect(await state()).toEqual(first);
	}
	closed(town);
	expect(held()).toBeLessThan(1e6);
});

test('there is room for all of stone that is near, by the water too, wherever somebody runs', async () => {
	const stream = new Stream(renderer);
	const { stone } = onDisk().tiles!;
	const sets = await Promise.all(
		(['landmarks', 'riverside'] as const).map((set) =>
			openStone({ renderer, turn: atOnce }, stream, set, stone![set]!)
		)
	);
	const parts = sets.map(({ part }) => part);
	/** All that is wanted there, with what stands from before and is kept a little longer. */
	const near = (x: number, z: number, above: number, [ux, uz]: readonly [number, number]) =>
		wishesOf(
			parts,
			{ x, z, above, ahead: [ux, uz], speed: [ux * RUNS, uz * RUNS] },
			() => true
		).reduce((sum, { note, kind }) => plus(sum, weightIn(note, kind.name)), NOTHING);
	const most = { card: 0, page: 0, at: '' };
	for (let x = WORLD.minX; x <= WORLD.maxX; x += 40)
		for (let z = WORLD.minZ; z <= WORLD.maxZ; z += 40)
			for (const above of [2, 60, 120])
				for (const way of [
					[1, 0],
					[0, 1],
					[-1, 0],
					[0, -1]
				] as const) {
					const { card, page } = near(x, z, above, way);
					if (card > most.card) [most.card, most.at] = [card, `${x}, ${z}, ${above} m up`];
					most.page = Math.max(most.page, page);
				}
	console.log('most of stone at a place', most);
	// One line for both of them: the lid has room for it once (budget.ts).
	expect(LANDMARKS).toEqual(RIVERSIDE);
	expect(most.card).toBeLessThanOrEqual(LANDMARKS.card);
	expect(most.page).toBeLessThanOrEqual(LANDMARKS.page);
	stream.dispose();
	for (const it of sets) it.dispose();
});

test('only a city whose files bring them leaves them out of its list', () => {
	const { stone } = onDisk().tiles!;
	const has = (which: Parameters<typeof coming>[0]) => coming(which).has('landmarks');
	expect(has({ rung: 'pocket', tiles: { stone } })).toBeTrue();
	expect(has({ rung: 'bare', tiles: { stone } })).toBeTrue();
	expect(has({ rung: 'pocket', tiles: { houses: {} } })).toBeFalse();
	expect(has({ tiles: { stone } })).toBeFalse();
	expect(has({ rung: 'pocket', tiles: { stone }, lake: 'lake' })).toBeFalse();
});
