// The engine's documents: one way to version all of them, on Loro's graph kept in Postgres.
import { expect, test } from 'bun:test';
import { type Compile, useCompiler } from '../api/engine/sabi';
import { useLocal } from './helpers/local';

const local = useLocal('engine');
const { run, actors } = local;

const RUST = 'mod abi;\nfn a() {}\nfn b() {}\nfn c() {}\n';
const program = { type: 'grow', params: {}, parts: ['pawn'], materials: ['wood'] };
const shots = ['open', 'knight', 'mate'].map((id) => ({
	id,
	title: id,
	seconds: 4,
	from: 0,
	speed: 1,
	fade: 0,
	keys: [{ id: 'a', t: 0, eye: [0, 2, 4], look: [0, 0, 0], fov: 35 }]
}));
const film = (id: string) =>
	run('engine.create', {
		id,
		kind: 'timeline',
		title: 'A film',
		data: { world: { doc: 'nowhere', at: 'main' }, shots }
	});
const rust = (id: string) =>
	run('engine.create', {
		id,
		kind: 'program',
		title: 'A set',
		data: program,
		files: { 'src/lib.rs': RUST }
	});

test('every document starts on main, and every edit is a version with its author', async () => {
	const { version } = await film('film-a');
	const edited = await run(
		'engine.edit',
		{ id: 'film-a', message: 'Longer', set: [{ path: 'shots.knight.seconds', value: 7 }] },
		actors.agent
	);
	expect(edited).toMatchObject({ changed: true, conflicts: [] });
	const now = await run('engine.read', { id: 'film-a' });
	expect(now.data.shots.map((s: any) => s.seconds)).toEqual([4, 7, 4]);
	expect(now.refs.map((r: any) => r.name)).toEqual(['main']);
	const old = await run('engine.read', { id: 'film-a', at: version });
	expect(old.data.shots[1].seconds).toBe(4);
	const steps = await run('engine.history', { id: 'film-a' });
	expect(steps.map((s: any) => [s.message, s.agent, s.author])).toEqual([
		['Longer', 'Claude Code', 'Ada'],
		['First version', null, 'Ada']
	]);
	expect(steps[0].parents).toEqual([version]);
	const again = {
		id: 'film-a',
		message: 'Same',
		set: [{ path: 'shots.knight.seconds', value: 7 }]
	};
	expect(await run('engine.edit', again)).toMatchObject({ changed: false });
	const [row] = (await run('engine.docs', { kind: 'timeline' })).filter(
		(d: any) => d.id === 'film-a'
	);
	expect(row.refs[0]).toMatchObject({ name: 'main', version: edited.version, fixed: false });
});

test('two branches meet: both edits survive, a moved shot keeps its new length', async () => {
	await film('film-b');
	await run('engine.branch', { id: 'film-b', name: 'recut' });
	const { data } = await run('engine.read', { id: 'film-b', at: 'recut' });
	const [open, knight, mate] = data.shots;
	await run('engine.edit', {
		id: 'film-b',
		branch: 'recut',
		message: 'The knight first',
		data: { ...data, shots: [knight, open, mate] }
	});
	await run('engine.edit', {
		id: 'film-b',
		message: 'Longer knight',
		set: [{ path: 'shots.knight.seconds', value: 9 }]
	});
	const main = await run('engine.read', { id: 'film-b' });
	expect(main.data.shots.map((s: any) => s.id)).toEqual(['open', 'knight', 'mate']);
	expect(await run('engine.merge', { id: 'film-b', from: 'recut' })).toMatchObject({
		merged: true
	});
	const merged = await run('engine.read', { id: 'film-b' });
	expect(merged.data.shots.map((s: any) => [s.id, s.seconds])).toEqual([
		['knight', 9],
		['open', 4],
		['mate', 4]
	]);
	const [top] = await run('engine.history', { id: 'film-b' });
	expect([top.message, top.parents.length]).toEqual(['Merge recut into main', 2]);
	expect(await run('engine.merge', { id: 'film-b', from: 'recut' })).toMatchObject({
		merged: false
	});
});

test('a list of ids puts the shots in another order, and none can get lost', async () => {
	await film('film-order');
	const order = (value: string[]) =>
		run('engine.edit', { id: 'film-order', message: 'Recut', set: [{ path: 'shots', value }] });
	const before = (await run('engine.read', { id: 'film-order' })).data.shots;
	await order(['mate', 'open', 'knight']);
	const { data } = await run('engine.read', { id: 'film-order' });
	expect(data.shots).toEqual([before[2], before[0], before[1]]);
	await expect(order(['mate', 'open'])).rejects.toThrow('name each of them once');
	await expect(order(['mate', 'open', 'open'])).rejects.toThrow('name each of them once');
});

test('the same place changed on both sides is flagged, and nothing moves until someone says', async () => {
	await film('film-c');
	await run('engine.branch', { id: 'film-c', name: 'slow' });
	const seconds = (branch: string, value: number) =>
		run('engine.edit', {
			id: 'film-c',
			branch,
			message: `${value} s`,
			set: [{ path: 'shots.mate.seconds', value }]
		});
	const head = (await seconds('main', 6)).version;
	await seconds('slow', 12);
	const found = [{ path: 'shots.mate.seconds', into: '6', from: '12' }];
	expect((await run('engine.diff', { id: 'film-c', from: 'slow', to: 'main' })).conflicts).toEqual(
		found
	);
	const refused = await run('engine.merge', { id: 'film-c', from: 'slow' });
	expect(refused).toEqual({ version: head, conflicts: found, merged: false });
	for (const [take, value] of [
		['into', 6],
		['from', 12]
	] as const) {
		await run('engine.branch', { id: 'film-c', name: `try-${take}`, at: head });
		await run('engine.merge', { id: 'film-c', from: 'slow', into: `try-${take}`, take });
		const { data } = await run('engine.read', { id: 'film-c', at: `try-${take}` });
		expect(data.shots[2].seconds).toBe(value);
	}
});

test('source merges by line, and one line changed twice is flagged', async () => {
	await rust('set-a');
	const { version } = await run('engine.read', { id: 'set-a' });
	const write = (from: string, to: string) =>
		run('engine.edit', {
			id: 'set-a',
			on: version,
			message: to,
			files: { 'src/lib.rs': RUST.replace(from, to) }
		});
	await write('fn a() {}', 'fn a() { 1 }');
	// Written on the first version too, after main has moved on: both are in.
	expect(await write('fn c() {}', 'fn c() { 3 }')).toMatchObject({ changed: true, conflicts: [] });
	const text = (await run('engine.read', { id: 'set-a' })).files['src/lib.rs'];
	expect(text).toBe('mod abi;\nfn a() { 1 }\nfn b() {}\nfn c() { 3 }\n');
	const clash = await write('fn a() {}', 'fn a() { 2 }');
	expect(clash).toMatchObject({
		changed: false,
		conflicts: [{ path: 'src/lib.rs:2', into: 'fn a() { 1 }', from: 'fn a() { 2 }' }]
	});
	const diff = await run('engine.diff', { id: 'set-a', from: version, to: 'main' });
	expect(diff.files[0].hunks).toEqual([
		{ line: 2, out: ['fn a() {}'], in: ['fn a() { 1 }'] },
		{ line: 4, out: ['fn c() {}'], in: ['fn c() { 3 }'] }
	]);
});

test('going back is a version too, and a fixed name stays where it is', async () => {
	const { version } = await rust('set-b');
	await run('engine.branch', { id: 'set-b', name: 'v1', fixed: true });
	const files = { 'src/lib.rs': 'mod abi;\n', 'src/more.rs': '// more\n' };
	await run('engine.edit', { id: 'set-b', message: 'Other', files });
	await run('engine.revert', { id: 'set-b', to: 'v1' });
	expect((await run('engine.read', { id: 'set-b' })).files).toEqual({ 'src/lib.rs': RUST });
	expect((await run('engine.history', { id: 'set-b' })).length).toBe(3);
	const write = { id: 'set-b', branch: 'v1', message: 'No', files };
	await expect(run('engine.edit', write)).rejects.toThrow('fixed version');
	expect((await run('engine.read', { id: 'set-b', at: 'v1' })).version).toBe(version);
});

test('a manifest holds all it links to under one hash, and what became of the source', async () => {
	await rust('set-c');
	const link = { doc: 'set-c', at: 'main' };
	const data = { program: link, seed: 1, params: {}, materials: {} };
	await run('engine.create', { id: 'asset-c', kind: 'asset', title: 'An asset', data });
	const first = await run('engine.load', { id: 'asset-c' });
	expect(Object.keys(first.docs)).toEqual(['asset-c@main', 'set-c@main']);
	const { build } = first.docs['set-c@main'];
	expect(build).toMatchObject({ ok: null, url: null });
	expect((await run('engine.load', { id: 'asset-c' })).hash).toBe(first.hash);

	const { version } = await run('engine.branch', { id: 'set-c', name: 'other' });
	await run('engine.edit', {
		id: 'set-c',
		branch: 'other',
		message: 'Other',
		files: { 'src/lib.rs': '// other\n' }
	});
	const other = await run('engine.load', { id: 'asset-c', with: { 'set-c': 'other' } });
	expect(other.docs['set-c@main'].files['src/lib.rs']).toBe('// other\n');
	expect(other.hash).not.toBe(first.hash);
	expect(first.docs['set-c@main'].version).toBe(version);

	const compiled = async (id: string, compile: Compile) => {
		await run('engine.create', {
			...{ id, kind: 'program', title: id, data: program },
			files: { 'src/lib.rs': `// ${id}` }
		});
		useCompiler(compile);
		return run('engine.build', { id });
	};
	try {
		const wrong = await compiled('wrong-c', async () => ({ wasm: null, log: 'error: no' }));
		expect(wrong).toMatchObject({ ok: false, url: null, log: 'error: no' });
		const head = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0];
		const memory = [5, 3, 1, 0, 1, 7, 10, 1, 6, 109, 101, 109, 111, 114, 121, 2, 0];
		const imports = [1, 4, 1, 0x60, 0, 0, 2, 7, 1, 1, 97, 1, 98, 0, 0];
		const bad = [[1, 2, 3], head, [...head, ...imports, ...memory]];
		for (const [i, bytes] of bad.entries()) {
			const wasm = new Uint8Array(bytes);
			const got = await compiled(`bad-${i}`, async () => ({ wasm, log: '' }));
			expect(got).toMatchObject({ ok: false, log: expect.stringContaining('not a program') });
		}

		// The compiler that breaks says nothing about the program: it may be tried again.
		useCompiler(() => Promise.reject(new Error('killed')));
		await expect(run('engine.build', { id: 'set-c' })).rejects.toThrow('killed');
		let times = 0;
		useCompiler(async (rust) => {
			expect(rust).toEqual({ 'src/lib.rs': RUST });
			times++;
			return { wasm: new Uint8Array([...head, ...memory]), log: '' };
		});
		const both = await Promise.all([1, 2].map(() => run('engine.build', { id: 'set-c' })));
		expect(both[0]).toMatchObject({ ok: true, source: build.source, url: expect.any(String) });
		expect((await run('engine.build', { id: 'set-c' })).hash).toBe(both[1].hash);
		expect(times).toBe(1);
		const done = await run('engine.load', { id: 'asset-c' });
		expect(done.docs['set-c@main'].build.ok).toBe(true);
		expect(done.hash).not.toBe(first.hash);

		await local.sql(
			`INSERT INTO engine_build (source, compiler, created_by) SELECT 's' || n, 'c', 'u' FROM generate_series(1, 200) n`
		);
		const capped = compiled('late-c', async () => ({ wasm: null, log: '' }));
		await expect(capped).rejects.toThrow('busy');
		await local.sql(`DELETE FROM engine_build WHERE compiler = 'c'`);
	} finally {
		useCompiler(null);
	}
});

test('what a kind must say is checked before its branch moves', async () => {
	await film('film-d');
	const set = [{ path: 'shots.open.seconds', value: -1 }];
	const wrong = { id: 'film-d', message: 'No', set };
	await expect(run('engine.edit', wrong)).rejects.toThrow('data.shots.0.seconds');
	expect((await run('engine.history', { id: 'film-d' })).length).toBe(1);
	await expect(film('film-d')).rejects.toThrow('film-d already');
	const pass = { id: 'shown', file: 'finish.wgsl', size: 1, level: 0 };
	const day = { label: 'Day', min: 0, max: 1, step: 0.1, value: 0 };
	const look = (passes: object[], files: object, apart = 'day') =>
		run('engine.create', {
			...{ id: 'dusk', kind: 'program', title: 'Dusk' },
			...{
				data: { type: 'look', passes, apart, params: { day } },
				files: { 'light.wgsl': '//', ...files }
			}
		});
	await expect(look([pass], {})).rejects.toThrow('finish.wgsl');
	await expect(look([], {})).rejects.toThrow('the pass that is shown');
	await expect(look([pass], { 'finish.wgsl': '//' }, 'night')).rejects.toThrow('night');
	await look([pass], { 'finish.wgsl': '//' });
	await expect(run('engine.read', { id: 'film-d', at: 'gone' })).rejects.toThrow('gone');
});

test('the compiler is taken from its release, and only as it was published', async () => {
	const { useNetwork } = await import('../api/services/transport');
	useNetwork(async () => new Response('something else'));
	await rust('set-e');
	await run('engine.edit', { id: 'set-e', message: 'New', files: { 'src/lib.rs': '// e' } });
	try {
		await expect(run('engine.build', { id: 'set-e' })).rejects.toThrow('not the file');
	} finally {
		useNetwork(null);
	}
});

test('only admins reach the engine', async () => {
	await expect(run('engine.docs', {}, actors.traveler)).rejects.toThrow('forbidden');
});

test('a document can be called something else, and nothing but its title changes', async () => {
	const { version } = await film('film-named');
	await run('engine.rename', { id: 'film-named', title: 'The Immortal Game' });
	const now = await run('engine.read', { id: 'film-named' });
	expect([now.title, now.version]).toEqual(['The Immortal Game', version]);
	const ask = { id: 'film-nowhere', title: 'Nobody' };
	await expect(run('engine.rename', ask)).rejects.toThrow('not_found');
});

test('a document put away is out of the list, still plays, and comes back', async () => {
	await film('film-old');
	const listed = async (input: object = {}) =>
		(await run('engine.docs', { kind: 'timeline', ...input })).some(
			(d: { id: string }) => d.id === 'film-old'
		);
	await run('engine.archive', { id: 'film-old' });
	expect([await listed(), await listed({ archived: true })]).toEqual([false, true]);
	expect((await run('engine.read', { id: 'film-old' })).title).toBe('A film');
	await run('engine.archive', { id: 'film-old', archived: false });
	expect([await listed(), await listed({ archived: true })]).toEqual([true, false]);
	await expect(run('engine.archive', { id: 'film-nowhere' })).rejects.toThrow('not_found');
});
