// Whoever walks through the city has ground under every step, and only once: with kerbs near by, plain
// farther off, from afar beyond. All of it keeps under its lid, and nothing is left behind.
import { expect, test } from 'bun:test';
import { Material, type Mesh, type Object3D } from 'three';
import { CORE, WORLD } from '../city/geo';
import { tileAt } from '../city/tile';
import { FIELD, LANE_STEPS } from '../engine/ground/kinds';
import { CROSSING } from '../engine/wiesn/site';
import { GROUND } from '../engine/stream/budget';
import { type Eye, NOTHING, plus, under, weightIn } from '../engine/stream/contract';
import { QUARTER, WHOLE } from '../engine/stream/ground/data';
import { Lawns } from '../engine/stream/ground/lawns';
import { There } from '../engine/stream/ground/look';
import { GROUND_KINDS, GroundPart } from '../engine/stream/ground/part';
import { COARSER, Rolling, SIDE, WIDE } from '../engine/stream/ground/rolling';
import { Keeper } from '../engine/stream/keeper';
import { farOf } from '../engine/stream/wishes';
import { far, laid, whole } from './stream-ground/map';

type Picture = { image: { data: Uint8Array; width: number; height: number } };
/** A card of paper: it copies pictures into one another, and counts the bytes of all shapes. */
class Paper {
	readonly window = new Uint8Array(SIDE * SIDE * 4);
	copyTextureToTexture({ image }: Picture, _: unknown, __: null, to: { x: number; y: number }) {
		const { data, width, height } = image;
		if (to.x + width > SIDE || to.y + height > SIDE) throw new Error('over the edge');
		for (let r = 0; r < height; r++)
			this.window.set(
				data.subarray(r * width * 4, (r + 1) * width * 4),
				((to.y + r) * SIDE + to.x) * 4
			);
	}
	card = 0;
	private readonly sent = new Set<Mesh>();
	*send(object: Object3D): Generator<number, void> {
		for (const child of object.children) {
			const mesh = child as Mesh;
			const { attributes, index } = mesh.geometry;
			const bytes = [...Object.values(attributes), index!].reduce(
				(n, a) => n + a.array.byteLength,
				0
			);
			this.sent.add(mesh);
			this.card += bytes;
			mesh.geometry.addEventListener('dispose', () => {
				this.sent.delete(mesh);
				this.card -= bytes;
			});
			yield bytes;
		}
	}
}
const breath = () => new Promise<void>((done) => setTimeout(done));

function stage() {
	const paper = new Paper();
	const { order, tiles, field: wide } = far();
	const [field, lawns, there] = [new Rolling(paper as never, wide), new Lawns(), new There(order)];
	const known = { lawns, field, changed: () => {} };
	const ask = { build: async (id: string) => laid(id) };
	const part = new GroundPart(tiles, ask as never, new Material(), there, known);
	const lid = { ...GROUND, asked: 2, bytes: 1e6, spare: 1000 };
	const keeper = new Keeper([part], (it) => paper.send(it), lid);
	let time = 0;
	const eyeAt = (x: number, z: number, above = 2): Eye => ({
		...{ x, z, above },
		...{ ahead: [0, -1] as const, speed: [0, 0] as const }
	});
	const goes = async (x: number, z: number, above = 2) => {
		const eye = eyeAt(x, z, above);
		for (let k = 0; k < 2000; k++) {
			field.move(x, z);
			keeper.update(eye, (time += 500));
			await breath();
			if (k > 3 && keeper.settled(eye)) return;
		}
		throw new Error('it never came to rest');
	};
	return { paper, part, there, keeper, field, lawns, order, goes };
}
type Stage = ReturnType<typeof stage>;

/** How often the ground of a quarter is seen: from afar, plain, with kerbs. */
function shows({ part, there, order }: Stage, id: string): string[] {
	const k = order.indexOf(id.slice(0, WHOLE));
	const seen = there.uniform.value[k >> 2]!.getComponent(k & 3) ? [] : ['far'];
	for (const object of part.object.children) {
		const mesh = object.children[0] as Mesh | undefined;
		if (!object.visible || !mesh?.visible) continue;
		if (object.name === 'fine') {
			if (part.nameOf(object) === id) seen.push('fine');
			continue;
		}
		const stretch = part.stretchOf(object, id);
		if (!stretch) continue;
		const { first, many } = stretch;
		for (const { start, count } of mesh.geometry.groups)
			if (first >= start && first + many <= start + count) seen.push('plain');
	}
	return seen;
}

/** Marienplatz, the English Garden, the Isar, the Oktoberfest. */
const PLACES = [
	[0, 40],
	[1149, -1388],
	[100, 1111],
	[CROSSING[0], CROSSING[1]]
] as const;

test('everywhere there is ground, once, and the finest there is near the eye', async () => {
	const it = stage();
	const { order } = far();
	for (const [x, z] of PLACES) {
		await it.goes(x, z);
		const quarters = order.flatMap((id) => [0, 1, 2, 3].map((k) => `${id}${k}`));
		const wrong = quarters.filter((id) => {
			const seen = shows(it, id);
			// A quarter in which no cell has its middle has no ground of its own.
			return seen.length > 1 || (!seen.length && it.part.has(id));
		});
		expect([x, z, wrong]).toEqual([x, z, []]);
		const here = tileAt(x, z, QUARTER);
		const inside = Math.abs(x) < CORE.maxX && z > CORE.minZ && z < CORE.maxZ;
		expect([x, z, shows(it, here)]).toEqual([x, z, [inside ? 'fine' : 'plain']]);
		expect(it.keeper.worst.card).toBeLessThanOrEqual(GROUND.card);
		expect(it.keeper.worst.page).toBeLessThanOrEqual(GROUND.page);
		expect(it.paper.card).toBe(it.keeper.taken.card);
	}
}, 60_000);

test('around the eye the field is the whole one, wherever one has walked', async () => {
	const it = stage();
	const packed = whole().baked.ground.arrays.field as Uint8Array;
	const { size, step, steps } = FIELD;
	for (const [x, z] of [
		[0, 40],
		[130, 60],
		[310, -260],
		[-900, 800],
		[-700, 860]
	] as const) {
		await it.goes(x, z);
		const [u, v, reach] = it.field.uniforms.uFieldAt.value.toArray();
		let [off, seen] = [0, 0];
		for (let j = 0; j < size; j += 3)
			for (let i = 0; i < size; i += 3) {
				if (Math.hypot(i + 0.5 - u!, j + 0.5 - v!) >= reach!) continue;
				// The outermost dots are what goes on behind the edge; the next test asks for them.
				if (!i || !j) continue;
				seen++;
				const at = ((j % SIDE) * SIDE + (i % SIDE)) * 4;
				const own = [0, 2, 3].map((c) =>
					Math.min(packed[c * size * size + j * size + i]! * steps[c]!, 255)
				);
				const [r, g, b, a] = it.paper.window.subarray(at, at + 4);
				if (g !== 255 || r !== own[0] || b !== own[1] || a !== own[2]) off++;
			}
		expect([x, z, off]).toEqual([x, z, 0]);
		expect(seen).toBeGreaterThan(7000);
		// The eye itself is well inside, unless it stands at the edge of the centre.
		const [ex, ez] = [(x - CORE.minX) / step, (z - CORE.minZ) / step];
		expect(Math.hypot(ex - u!, ez - v!)).toBeLessThan(130);
	}
}, 60_000);

/** What the ground's shader is told of a place outside the centre (rolling.ts, `rolled`). */
function told({ field, paper }: Stage, x: number, z: number): number[] {
	const dot = (v: number, from: number) =>
		Math.min(Math.max((v - from) / FIELD.step, 0.5), FIELD.size - 0.5);
	const [i, j] = [dot(x, CORE.minX), dot(z, CORE.minZ)];
	const [u, v, reach] = field.uniforms.uFieldAt.value.toArray() as [number, number, number];
	const own = [...paper.window.subarray(...four((j | 0) % SIDE, (i | 0) % SIDE, SIDE))];
	if (Math.hypot(i - u, j - v) < reach && own[1] === 255) return own;
	const { data } = field.wide.image as { data: Uint8Array };
	return [...data.subarray(...four((j / COARSER) | 0, (i / COARSER) | 0, WIDE))];
}
const four = (row: number, column: number, wide: number): [number, number] => [
	(row * wide + column) * 4,
	(row * wide + column + 1) * 4
];

test('outside the centre nobody is told of a kerb, a wall or a lane that is not there', async () => {
	const it = stage();
	// Beside its edge the window around the eye is asked, farther out the picture of the whole centre:
	// a street in the east, the garden, the Isar, the fair, the stadium.
	const outside = [[1010, 100], [1540, 150], ...PLACES.slice(1), [-77, 2936]] as [number, number][];
	for (const [k, [x, z]] of outside.entries()) {
		if (k) it.field.move(x, z);
		else await it.goes(x, z);
		const wrong = new Set<string>();
		for (let a = -200; a <= 200; a += 7)
			for (const [px, pz] of [
				[x + a, z],
				[x, z + a]
			] as const) {
				if (px > CORE.minX && px < CORE.maxX && pz > CORE.minZ && pz < CORE.maxZ) continue;
				const [lane, , kerb, wall] = told(it, px, pz) as [number, number, number, number];
				// Half a step between two lanes, and as far from kerb and wall as it is ever told.
				if (lane !== 128 + LANE_STEPS / 2 || kerb < 255 || wall < 255)
					wrong.add(`${lane} ${kerb} ${wall}`);
			}
		expect([x, z, wrong.size]).toEqual([x, z, 0]);
	}
}, 60_000);

test('coming home leaves nothing behind, and nothing stays when it is put away', async () => {
	const it = stage();
	const held = () => [it.paper.card, it.field.page, it.lawns.size, it.part.object.children.length];
	// The same way twice: what one comes from is kept a little longer than it would be fetched.
	const round = async () => {
		for (const [x, z] of PLACES.slice(1)) await it.goes(x, z);
		await it.goes(0, 40, 900);
		await it.goes(0, 40);
		return held();
	};
	const before = await round();
	expect(await round()).toEqual(before);
	it.keeper.dispose();
	await breath();
	expect(held()).toEqual([0, 0, 0, 0]);
	expect(it.keeper.taken).toEqual(NOTHING);
	expect(it.there.uniform.value.every(({ x, y, z, w }) => x + y + z + w === 0)).toBeTrue();
}, 60_000);

test('the lid lets all of it come that is wanted, wherever and however high somebody is', () => {
	const { tiles } = far();
	const most = { card: 0, page: 0 };
	for (const above of [2, 40, 120, 300, 700])
		for (let x = WORLD.minX; x <= WORLD.maxX; x += 128)
			for (let z = WORLD.minZ; z <= WORLD.maxZ; z += 128) {
				const eye = { x, z, above, ahead: [0, -1], speed: [0, 0] } as const;
				let sum = NOTHING;
				for (const note of tiles) {
					const off = farOf(note, x, z, above);
					// What stands is kept a little longer than it would be fetched.
					for (const { name, reach } of GROUND_KINDS)
						if (note.bytes[name] && off < reach(eye, note.id) * 1.12)
							sum = plus(sum, weightIn(note, name));
				}
				[most.card, most.page] = [Math.max(most.card, sum.card), Math.max(most.page, sum.page)];
			}
	console.log('most ground at a place', most);
	expect(under(most, GROUND)).toBeTrue();
});
