// Small changes to a file: a text in it is replaced, the rest of the file is never sent.
import { expect, test } from 'bun:test';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-texts');
const RUST = 'mod abi;\nfn a() {}\nfn b() {}\nfn b2() {}\n';
const make = (id: string) =>
	run('engine.create', {
		id,
		kind: 'program',
		title: 'A set',
		data: { type: 'grow', params: {}, parts: ['pawn'], materials: ['wood'] },
		files: { 'src/lib.rs': RUST }
	});
const change = (id: string, texts: { file: string; old: string; new: string }[], more = {}) =>
	run('engine.edit', { id, message: 'Small', texts, ...more });
const file = async (id: string) => (await run('engine.read', { id })).files['src/lib.rs'];

test('texts are replaced one after the other, each as the one before it left the file', async () => {
	await make('texts-a');
	const made = await change('texts-a', [
		{ file: 'src/lib.rs', old: 'fn a() {}', new: 'fn a() { c() }' },
		{ file: 'src/lib.rs', old: '{ c() }', new: '{ c($&) }' }
	]);
	expect(made).toMatchObject({ changed: true, conflicts: [] });
	expect(await file('texts-a')).toBe(RUST.replace('fn a() {}', () => 'fn a() { c($&) }'));
});

test('a text that is not there, or there twice, changes nothing', async () => {
	await make('texts-b');
	const one = (old: string, file = 'src/lib.rs') =>
		change('texts-b', [
			{ file: 'src/lib.rs', old: 'fn a', new: 'fn z' },
			{ file, old, new: 'x' }
		]);
	await expect(one('fn q')).rejects.toThrow('stands in src/lib.rs 0 times');
	await expect(one('fn b')).rejects.toThrow('stands in src/lib.rs 2 times');
	await expect(one('fn a', 'src/no.rs')).rejects.toThrow('no file src/no.rs');
	expect(await file('texts-b')).toBe(RUST);
});

test('it goes with whole files, and is read in the version the edit was made on', async () => {
	const { version } = await make('texts-c');
	await change('texts-c', [{ file: 'src/lib.rs', old: 'fn b()', new: 'fn y()' }]);
	const texts = [{ file: 'src/lib.rs', old: 'mod abi;', new: 'mod abi;\nmod more;' }];
	const files = { 'src/more.rs': 'fn m() {}\n' };
	const made = await change('texts-c', texts, { on: version, files });
	expect(made).toMatchObject({ changed: true, conflicts: [] });
	expect(await file('texts-c')).toBe(
		RUST.replace('mod abi;', 'mod abi;\nmod more;').replace('fn b()', 'fn y()')
	);
	expect((await run('engine.read', { id: 'texts-c' })).files['src/more.rs']).toBe('fn m() {}\n');
});
