// The Library: everything there is, on the shelf it belongs to, and how what is large or has no
// shape of its own is shown.
import { expect, test } from 'bun:test';
import { ball, slab } from '../src/lib/engine/sample';
import { shelvesOf } from '../src/lib/engine/shelves';
import { boxOf, row } from '../src/lib/engine/scene';
import { TRACE } from '../api/engine/trace';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-library');
const doc = (id: string, kind: string, title: string, category: string | null = null) =>
	({ id, kind, title, category, refs: [] }) as never;

test('a document says which shelf it is on, and can be put on another or on none', async () => {
	const data = { type: 'shade', params: {} };
	const files = { 'surface.wgsl': '// moss' };
	const moss = { id: 'moss-l', kind: 'program', title: 'Moss', category: 'Grounds', data, files };
	await run('engine.create', moss);
	const on = async () => {
		const all: { id: string; title: string; category: string | null }[] = await run('engine.docs');
		const { title, category } = all.find((d) => d.id === 'moss-l')!;
		return [title, category];
	};
	expect(await on()).toEqual(['Moss', 'Grounds']);
	await run('engine.rename', { id: 'moss-l', category: 'Plants' });
	expect(await on()).toEqual(['Moss', 'Plants']);
	await run('engine.rename', { id: 'moss-l', title: 'Old moss' });
	expect(await on()).toEqual(['Old moss', 'Plants']);
	await run('engine.rename', { id: 'moss-l', category: null });
	expect(await on()).toEqual(['Old moss', null]);
	await expect(run('engine.rename', { id: 'moss-l' })).rejects.toThrow('bad_input');
});

test('a thing can name the look it is shown in, which then comes along with it', async () => {
	const link = (doc: string) => ({ doc, at: 'main' });
	const grows = { type: 'grow', parts: ['hill'], materials: ['turf'] };
	const made = { kind: 'program', files: { 'src/lib.rs': '// hill' }, data: grows };
	await run('engine.create', { id: 'hill-l', title: 'Hill', ...made });
	const passes = [{ id: 'last', file: 'last.wgsl', size: 1, level: 0 }];
	const files = { 'light.wgsl': '// day', 'last.wgsl': '// last' };
	const day = { id: 'day-l', kind: 'program', title: 'Day', data: { type: 'look', passes }, files };
	await run('engine.create', day);
	const data = { program: link('hill-l'), materials: {} };
	const bad = { id: 'no-l', kind: 'asset', title: 'No', data: { ...data, look: 'day-l' } };
	await expect(run('engine.create', bad)).rejects.toThrow('data.look');
	const look = { shader: link('day-l'), params: { day: 1 } };
	await run('engine.create', {
		id: 'yard-l',
		kind: 'asset',
		title: 'Yard',
		data: { ...data, look }
	});
	const { docs } = await run('engine.load', { id: 'yard-l' });
	expect(Object.keys(docs)).toContain('day-l@main');
});

test('everything but films has a shelf, by name, and what nobody placed goes by its kind', () => {
	const shelves = shelvesOf([
		doc('meadow', 'asset', 'Meadow', 'Biomes'),
		doc('turf', 'program', 'Turf', 'Grounds'),
		doc('floor', 'program', 'Flagstone', 'Grounds'),
		doc('yard-floor', 'asset', 'Yard floor', 'Grounds'),
		doc('chair', 'asset', 'Chair'),
		doc('tool', 'program', 'Tool'),
		doc('yard', 'world', 'Yard'),
		doc('film', 'timeline', 'Film')
	]);
	expect(shelves.map((s) => [s.name, s.docs.map((d) => d.title)])).toEqual([
		['Biomes', ['Meadow']],
		// What has a shape of its own to show stands first.
		['Grounds', ['Yard floor', 'Flagstone', 'Turf']],
		['Programs', ['Tool']],
		['Things', ['Chair']],
		['Worlds', ['Yard']]
	]);
});

test('what is as large as a landscape stands together as it grew, and not in a row', () => {
	const [hill, tree] = [
		{ wide: 120, top: 9, low: -1 },
		{ wide: 8, top: 18, low: 0 }
	];
	const { places, large } = row([hill, tree]);
	expect([places, large]).toEqual([
		[
			[0, 0, 0],
			[0, 0, 0]
		],
		true
	]);
	expect(row([tree]).large).toBe(true);
	expect(row([{ wide: 0.2, top: 0.4, low: 0 }]).large).toBe(false);
});

test('a surface is shown on a ball and a slab, whole and facing outwards', () => {
	for (const { corners, faces } of [ball(), slab()]) {
		expect(corners.length % 8).toBe(0);
		expect(Math.max(...faces)).toBe(corners.length / 8 - 1);
		const at = (i: number, k: number) => [0, 1, 2].map((n) => corners[i * 8 + k + n]);
		for (let f = 0; f < faces.length; f += 3) {
			const [a, b, c] = [0, 1, 2].map((n) => at(faces[f + n], 0));
			const [u, v] = [b, c].map((p) => p.map((x, i) => x - a[i]));
			const out = [0, 1, 2].map(
				(i) => u[(i + 1) % 3] * v[(i + 2) % 3] - u[(i + 2) % 3] * v[(i + 1) % 3]
			);
			const n = at(faces[f], 3);
			expect(out[0] * n[0] + out[1] * n[1] + out[2] * n[2]).toBeGreaterThanOrEqual(0);
		}
	}
	expect(boxOf(ball().corners).low).toBeCloseTo(-0.5);
	// Some surfaces read the light in a crown from uv.x: all of a sample lies in the open.
	for (const { corners } of [ball(), slab()])
		for (let i = 6; i < corners.length; i += 8) expect(corners[i]).toBeGreaterThan(0.59);
});

test('a world of many things comes whole, and so does what a device says of it', async () => {
	const link = (doc: string) => ({ doc, at: 'main' });
	const name = (i: number) => `many-${String(i).padStart(3, '0')}`;
	const slot = (id: string) => id.replace('-', '_');
	const files = { 'surface.wgsl': '// one of many' };
	const all = Array.from({ length: 140 }, (_, i) => name(i));
	for (const id of all) {
		const data = { type: 'shade', params: {} };
		await run('engine.create', { id, kind: 'program', title: id, data, files });
	}
	const made = { kind: 'program', files: { 'src/lib.rs': '// many' } };
	const grows = { type: 'grow', parts: ['one'], materials: all.map(slot) };
	await run('engine.create', { id: 'grower-many', title: 'Many', ...made, data: grows });
	const materials = Object.fromEntries(
		all.map((id) => [slot(id), { shader: link(id), params: {} }])
	);
	const data = { program: link('grower-many'), materials };
	await run('engine.create', { id: 'thing-many', kind: 'asset', title: 'Many', data });
	const { docs } = await run('engine.load', { id: 'thing-many' });
	expect(Object.keys(docs)).toHaveLength(142);
	const played = Object.fromEntries(all.map((id) => [id, 'main']));
	expect(TRACE.shape.docs.safeParse(played).success).toBe(true);
});
