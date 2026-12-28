// The bridges and the buildings by the water in a small city: what of them stands for good, what
// comes and goes with the eye, and what that costs. The files themselves are held against the whole
// city's shapes in stream-stone.test.ts, and a walk along all of the Isar is in
// stream-riverside-walk.test.ts.
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { type Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { airFor } from '../engine/air';
import { nearby } from '../engine/landmarks/detail';
import { hasSheet } from '../engine/landmarks/material';
import { atOnce, type Frame, type Quality } from '../engine/part';
import { PARTS } from '../engine/parts';
import { split } from '../engine/pocket';
import { DECKS } from '../engine/riverside/decks';
import { HOUSES } from '../engine/riverside/houses';
import type { PartName } from '../engine/solid/register';
import { Stream } from '../engine/stream';
import { coming, RIVERSIDE, rising } from '../engine/stream/budget';
import { NOTHING, plus, type Sheet, under, weightIn, type Weight } from '../engine/stream/contract';
import { type Bridges, openRiverside } from '../engine/stream/riverside';
import { openStone } from '../engine/stream/stone';
import { Carver } from '../engine/stream/stone/carver';
import { wishesOf } from '../engine/stream/wishes';
import { DAY, sunAt } from '../engine/sun';
import { keepBook } from '../film/weight/card';
import { onDisk } from '../film/weight/count';
import { paperCanvas, paperPage } from '../film/weight/paper';
import { whole } from './stream-ground/map';

setDefaultTimeout(200_000);
const back = paperPage();
afterAll(back);
const canvas = paperCanvas(402, 714);
const book = keepBook(canvas.getContext('webgl2')!);
const renderer = new WebGLRenderer({ canvas });
const held = () => book.held().buffers;
const camera = new PerspectiveCamera(55, 402 / 714, 0.3, 9000);
const files = onDisk().tiles!;

let stream: Stream;
let bridges: Bridges;
let far = 0;
/** How often the helper has painted the stones' pictures. */
let painted = 0;
/** All lists it made for what stands for good, each held so loosely that it goes once nobody else
 * needs it. */
const lists: WeakRef<object>[] = [];
const hand = <T extends Sheet[] | Uint8Array>(made: T): T => {
	const all = Array.isArray(made) ? made.flatMap(({ rows }) => rows) : [{ array: made }];
	lists.push(...all.map(({ array }) => new WeakRef<object>(array)));
	return made;
};
const { paint, open, plain } = Carver.prototype;
Object.assign(Carver.prototype, {
	paint: () => {
		painted++;
		return hand(paint());
	},
	async open(this: Carver, ...given: Parameters<typeof open>) {
		const opened = await open.apply(this, given);
		hand(opened.sheets);
		return opened;
	},
	async plain(this: Carver, ...given: Parameters<typeof plain>) {
		return hand(await plain.apply(this, given));
	}
});
afterAll(() => void Object.assign(Carver.prototype, { paint, open, plain }));
beforeAll(async () => {
	stream = new Stream(renderer);
	// The first thing sent brings what the card holds for the sender itself.
	bridges = await openRiverside({ renderer }, stream, files.stone!.riverside!, atOnce);
	far = held();
}, 200_000);

function frameAt(x: number, y: number, z: number, quality: Quality = 'low'): Frame {
	const { height } = whole();
	camera.position.set(x, y, z);
	camera.updateMatrixWorld();
	const [air, sun] = [airFor('summer', 'clear', 12, sunAt(DAY.summer, 12)), { dir: [0, 1, 0] }];
	const above = y - height(x, z);
	return {
		dt: 1 / 30,
		time: 5,
		camera,
		look: camera.position,
		above,
		air,
		sun: sun as never,
		quality
	};
}
const look = (frame: Frame) => {
	stream.update(frame);
	bridges.update(frame);
};
const breath = () => new Promise<void>((done) => setTimeout(done));
/** Somebody stands there until all that is wanted has come. */
async function stay(x: number, z: number, up = 1.7, quality: Quality = 'low'): Promise<Frame> {
	const frame = frameAt(x, whole().height(x, z) + up, z, quality);
	for (let k = 0; k < 2000; k++) {
		look(frame);
		await breath();
		if (k > 2 && stream.settled) return frame;
	}
	throw new Error(`nothing comes to rest at ${x}, ${z}`);
}
/** What is seen of every building: its small parts, its far shape, or both or none of them. */
const seen = (): string[] => {
	const all = new Map<string, string>(bridges.part.places.map(({ name }) => [name, '']));
	for (const it of bridges.part.object.children) {
		const [, name, how] = /^(.+) (near|far)$/.exec(it.name)!;
		if (it.visible) all.set(name!, `${all.get(name!)}${how}`);
	}
	return [...all].map(([name, how]) => `${name} ${how}`);
};

test('a phone whose files bring the bridges has them wherever it opens, and says they stand', () => {
	expect(rising(files.stone)).toContain('riverside');
	expect(rising({})).toEqual([]);
	for (const rung of ['pocket', 'bare'] as const) {
		const comes = coming({ rung, tiles: files });
		expect(comes.has('riverside')).toBeTrue();
		expect(coming({ rung, tiles: { ...files, stone: undefined } }).has('riverside')).toBeFalse();
		// Nobody else builds them there as well, near the river or far from it.
		for (const eye of [
			{ x: 0, z: 40 },
			{ x: 100, z: 1111 },
			{ x: -1950, z: -1300 }
		])
			expect(split(PARTS, eye, rung, comes).here.map(({ name }) => name)).not.toContain(
				'riverside'
			);
	}
	const all: ReadonlySet<PartName> = coming({ tiles: files });
	expect(all.size).toBe(0);
});

test('from the first picture on every bridge and every house by the water stands', () => {
	const names = [...DECKS, ...HOUSES].map(({ name }) => name);
	expect(bridges.part.places.map(({ name }) => name).sort()).toEqual([...names].sort());
	// Before any frame, and from the far end of the city.
	expect(seen()).toEqual(bridges.part.places.map(({ name }) => `${name} far`));
	look(frameAt(-2300, 2, -1500));
	expect(seen()).toEqual(bridges.part.places.map(({ name }) => `${name} far`));
	const upon: string[] = [];
	bridges.object.traverse(({ name }) => void upon.push(name));
	for (const name of ['streets on bridges', 'water on the weir', 'hill of the Monopteros'])
		expect(upon).toContain(name);
	console.log('what stands for good', (far / 1e6).toFixed(2), 'MB on the card');
});

test('the page keeps none of the numbers of what stands for good', async () => {
	let bytes = 0;
	bridges.object.traverse((it) => {
		const { geometry } = it as unknown as { geometry?: { attributes: object; index: unknown } };
		if (!geometry) return;
		for (const { array } of [...Object.values(geometry.attributes), geometry.index])
			bytes += array.byteLength;
	});
	expect(bytes).toBe(0);
	// Nor does anybody else hold them: one careless closure, and it is 19 MB with the pictures.
	// The stones' pictures go to the card when the first bridge is drawn.
	const scene = new Scene();
	scene.add(bridges.object);
	const above = new PerspectiveCamera(60, 1, 1, 9000);
	above.position.set(500, 900, 2000);
	above.lookAt(500, 0, 500);
	above.updateMatrixWorld();
	renderer.render(scene, above);
	scene.clear();
	for (let k = 0; k < 4; k++) {
		await new Promise((done) => setTimeout(done, 20));
		Bun.gc(true);
	}
	expect(lists.length).toBeGreaterThan(90);
	expect(lists.filter((it) => it.deref()).length).toBeLessThan(5);
});

test('the helper paints the pictures of the stones, once for all sets, and not the page', async () => {
	expect(painted).toBe(1);
	const before = held();
	const other = new Stream(renderer);
	const set = { renderer, turn: atOnce };
	const second = await openStone(set, other, 'riverside', files.stone!.riverside!);
	expect(painted).toBe(1);
	other.dispose();
	second.dispose();
	expect(held()).toBe(before);
	expect(hasSheet(renderer)).toBeTrue();
});

const REICHENBACH = [60, 1090] as const;
test('close by come the small parts, as near as in the whole city, and never both or none', async () => {
	const spots = [
		...([
			[...REICHENBACH, 1.7],
			[...REICHENBACH, 60],
			[100, 1111, 190]
		] as const),
		...([
			[587, 834, 30],
			[1149, -1388, 1.7],
			[1180, 50, 240],
			[1236, -1640, 1.7]
		] as const)
	];
	const few = new Set<number>();
	for (const quality of ['low', 'medium', 'high'] as const)
		for (const [x, z, up] of spots) {
			await stay(x, z, up, quality);
			const own = bridges.part.places.map((place) => {
				const near = nearby(camera.position, place, quality);
				return `${place.name} ${near ? 'near' : 'far'}`;
			});
			expect([quality, x, z, up, seen()]).toEqual([quality, x, z, up, own]);
			few.add(own.filter((it) => it.endsWith('near')).length);
		}
	expect(few.size).toBeGreaterThan(2);
	await stay(-2300, -1500);
});

test('the whole city lets each show its small parts from where the phone does', () => {
	for (const house of HOUSES) {
		const place = bridges.part.places.find(({ name }) => name === house.name)!;
		expect([place.at, place.reach, place.near]).toEqual([[...house.at], house.reach, house.near]);
	}
});

test('in no frame of a run along the river is a bridge missing', async () => {
	// Too fast for anything to be ready in time: then the far shape stays until it is.
	for (let k = 0; k < 900; k++) {
		const t = k / 899;
		look(frameAt(1500 - 2500 * t, 3, -480 + 2580 * t));
		const wrong = seen().filter((it) => !/ (near|far)$/.test(it) || /nearfar|farnear/.test(it));
		expect([k, wrong]).toEqual([k, []]);
		if (k % 3 === 0) await breath();
	}
});

describe('what comes and goes', () => {
	test('is gone behind, and three times home is the same city', async () => {
		const home = async () => {
			await stay(0, 40);
			return { card: held(), taken: stream.keeper.taken, names: bridges.indoors.moulded };
		};
		const before = await home();
		const counts: number[] = [];
		for (let k = 0; k < 3; k++) {
			await stay(100, 1111);
			counts.push(held());
			expect(bridges.indoors.moulded).toContain('Reichenbachbrücke');
			expect(held()).toBe(far + stream.keeper.taken.card);
			await stay(587, 834);
			await stay(1149, -1388);
			expect(bridges.indoors.moulded).toContain('Monopteros');
			expect(bridges.indoors.moulded).not.toContain('Reichenbachbrücke');
			expect(await home()).toEqual(before);
		}
		expect(before).toEqual({ card: far, taken: NOTHING, names: [] });
		expect(new Set(counts).size).toBe(1);
		expect(counts[0]!).toBeGreaterThan(far);
	});

	test('fits into its line of the table wherever one is, however high', () => {
		const { part } = bridges;
		let worst: Weight & { where: string } = { ...NOTHING, where: '' };
		look(frameAt(0, 2, 40));
		for (let x = -1400; x <= 1900; x += 20)
			for (let z = -1800; z <= 2900; z += 20)
				for (const above of [2, 60, 120]) {
					const eye = { x, z, above, ahead: [0, -1], speed: [0, 0] } as const;
					const sum = wishesOf([part], eye, () => true).reduce(
						(all, { note, kind }) => plus(all, weightIn(note, kind.name)),
						NOTHING
					);
					if (sum.card > worst.card || sum.page > worst.page) {
						expect([x, z, above, under(sum, RIVERSIDE)]).toEqual([x, z, above, true]);
						if (sum.card > worst.card) worst = { ...sum, where: `${x}, ${z}, ${above} m up` };
					}
				}
		console.log('the most near anybody', worst);
		// Nor is there much more room than anybody ever needs.
		expect(worst.card).toBeGreaterThan(RIVERSIDE.card * 0.75);
	});

	test('no sheet is more than one frame can send', async () => {
		const { part } = bridges;
		for (const { id } of part.tiles) {
			const sheets = await part.build(id);
			for (const { rows, index } of sheets) {
				const bytes = rows.reduce((sum, { array }) => sum + array.byteLength, index.byteLength);
				expect([id, bytes < 1.3e6]).toEqual([id, true]);
			}
		}
	});
});

test('put away, nothing of them is left on the card', () => {
	stream.keeper.dispose();
	bridges.dispose();
	const left: Object3D[] = bridges.part.object.children.filter(({ name }) => name.endsWith('near'));
	expect(left).toEqual([]);
	expect(held()).toBe(0);
	expect(hasSheet(renderer)).toBeFalse();
});
