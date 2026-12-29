// What devices report about runs: kept by the versions that played, read back by any of them, and
// judged by a gate program that only says what it finds.
import { expect, test } from 'bun:test';
import { useCompiler } from '../api/engine/sabi';
import { judge } from '../api/engine/judge';
import type { Trace } from '../api/shared';
import { useLocal } from './helpers/local';

const local = useLocal('engine-runs');
const { run, actors } = local;

const spread = { p50: 16, p95: 17, p99: 18, max: 40 };
const trace = (docs: Record<string, string>, more: Partial<Trace> = {}): Trace => ({
	...{ v: 1, docs, size: [1920, 1080], ended: 'left', load: 900, seconds: 30, frames: 1800 },
	device: { kind: 'iphone', browser: 'Safari 26.2', gpu: 'apple', screen: '393x852@3' },
	...{ frame: spread, late: 0.004, heat: 1.01, gpu: null, programs: { game: spread } },
	...{ work: { places: 34, triangles: 90_000 }, worst: [{ second: 4.2, ms: 40 }] },
	...more
});
const wat = (body: number[]) => {
	const name = (s: string) => [s.length, ...new TextEncoder().encode(s)];
	const section = (id: number, bytes: number[]) => [id, bytes.length, ...bytes];
	return new Uint8Array([
		...[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
		...section(1, [2, 0x60, 1, 0x7f, 1, 0x7f, 0x60, 0, 1, 0x7f]), // (i32) -> i32, () -> i32
		...section(3, [3, 0, 0, 1]),
		...section(5, [1, 0, 1]),
		...section(7, [
			...[4, ...name('memory'), 2, 0, ...name('door'), 0, 0],
			...[...name('run'), 0, 1, ...name('why'), 0, 2]
		]),
		// door: more memory, as Rust asks for, and room at 1024; run: the body; why: the head at 0
		...section(
			10,
			[
				3,
				10,
				0,
				0x41,
				1,
				0x40,
				0,
				0x1a,
				0x41,
				0x80,
				0x08,
				0x0b,
				body.length + 2,
				0,
				...body,
				0x0b
			].concat([4, 0, 0x41, 0, 0x0b])
		),
		// head: kind 3, a text at 16 of 4 letters
		...section(
			11,
			[1, 0, 0x41, 0, 0x0b, 20, 3, 0, 0, 0, 16, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 115, 108, 111, 119]
		)
	]);
};

test('a run is found by every document that played in it, and by its version', async () => {
	const { version } = await run('engine.create', {
		...{ id: 'gate-a', kind: 'program', title: 'A gate', files: { 'src/lib.rs': '// a' } },
		data: { type: 'gate', params: {} }
	});
	await run('engine.create', {
		...{ id: 'game-a', kind: 'program', title: 'A game', files: { 'src/lib.rs': '// g' } },
		data: { type: 'step', params: {}, parts: [], materials: [] }
	});
	const docs = { 'gate-a': '1@7', 'game-a': version };
	await run('engine.report', { id: 'gate-a', trace: trace(docs) });
	await run('engine.report', { id: 'gate-a', trace: trace({ 'gate-a': version }) });
	expect(await run('engine.runs', { id: 'gate-a' })).toHaveLength(2);
	expect(await run('engine.runs', { id: 'gate-a', at: 'main' })).toHaveLength(1);
	const [found] = await run('engine.runs', { id: 'game-a', device: 'iphone' });
	expect(found).toMatchObject({ doc: 'gate-a', site: 'local', trace: { late: 0.004 } });
	expect(JSON.stringify(found)).not.toContain(actors.admin.id);
	expect(await run('engine.runs', { id: 'game-a', device: 'android' })).toEqual([]);

	const other = trace({ other: version });
	await expect(run('engine.report', { id: 'gate-a', trace: other })).rejects.toThrow('name it');
	const odd = { ...trace(docs), late: 7 };
	await expect(run('engine.report', { id: 'gate-a', trace: odd })).rejects.toThrow();
	const asked = { id: 'game-a', gate: 'game-a' };
	await expect(run('engine.runs', asked)).rejects.toThrow('not a gate');
	await expect(run('engine.runs', { ...asked, gate: 'gate-a' })).rejects.toThrow('compile gate-a');
	useCompiler(async () => ({ wasm: wat([0x41, 0]), log: '' }));
	try {
		await run('engine.build', { id: 'gate-a' });
	} finally {
		useCompiler(null);
	}
	const [judged] = await run('engine.runs', { ...asked, gate: 'gate-a' });
	expect(judged.wrong).toEqual(['slow']);
});

test('runs older than a month go, and a day brings only so many', async () => {
	await local.sql(`UPDATE engine_run SET created_at = now() - interval '31 days'`);
	const [{ version }] = await run('engine.history', { id: 'game-a' });
	const report = { id: 'game-a', trace: trace({ 'game-a': version }) };
	expect(await run('engine.report', report)).toEqual({ kept: true });
	expect(await run('engine.runs', { id: 'game-a' })).toHaveLength(1);
	await local.sql(
		`INSERT INTO engine_run (doc_id, site, trace) SELECT 'game-a', '', '{}' FROM generate_series(1, 5000)`
	);
	expect(await run('engine.report', report)).toEqual({ kept: false });
});

test('a gate that breaks or never ends is said so, and holds nothing up', async () => {
	const one = [trace({ a: '1' })];
	expect(await judge(wat([0x00]), {}, one)).toEqual([['slow']]); // a trap: its last words
	const forever = await judge(wat([0x03, 0x40, 0x0c, 0, 0x0b, 0x41, 0]), {}, one);
	expect(forever).toEqual([['The gate broke: it takes too long']]);
	const none = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
	expect((await judge(none, {}, one))[0][0]).toContain('The gate broke');
	expect(await judge(wat([0x41, 0]), {}, [])).toEqual([]);
}, 20_000);
