// Everything in our storage by what it is: a type from the file itself, tags from what uses it, and
// the old texts that nothing uses can go.
import { expect, test } from 'bun:test';
import { useLocal } from './helpers/local';

const { run, sql, actors, ctx } = useLocal('blob-library');
const put = async (text: string | Uint8Array, contentType: string): Promise<string> =>
	(await run('blob.put', { base64: Buffer.from(text).toString('base64'), contentType })).hash;
type Row = { hash: string; name: string | null; type: string; tags: string[]; films: string[] };
const all = (input: object = {}): Promise<Row[]> => run('blob.library', input);

test('a file is named and tagged by what uses it', async () => {
	const [song, voice, loose, code, shown] = await Promise.all([
		put('song', 'audio/mpeg'),
		put('voice', 'audio/wav'),
		put('nobody', 'audio/wav'),
		put('import x', 'application/octet-stream'),
		put('png', 'image/png')
	]);
	await run('engine.recipe_add', {
		items: [
			{ hash: song, how: 'made by hand', from: [loose] },
			{ hash: voice, how: 'fal google/some-tts: {"prompt":"Go."}' }
		]
	});
	await run('engine.create', {
		id: 'tagged-film',
		kind: 'timeline',
		title: 'A tagged film',
		data: {
			shots: [],
			sounds: [{ id: 'bed', sound: song, lane: 'music', title: 'Glass', at: 0, seconds: 2 }]
		}
	});
	await run('artifact.add', { kind: 'file', title: 'one.test.ts', blob_hash: code });
	await run('artifact.add', { kind: 'image', title: 'A view', blob_hash: shown });
	const by = new Map((await all()).map((r) => [r.hash, r]));
	expect(by.get(song)).toMatchObject({
		name: 'Glass',
		type: 'audio',
		tags: ['Soundtrack'],
		films: ['A tagged film']
	});
	expect(by.get(voice)).toMatchObject({ name: 'Go.', type: 'audio', tags: ['Voice'] });
	expect(by.get(loose)).toMatchObject({ type: 'audio', tags: ['Raw take'] });
	expect(by.get(code)).toMatchObject({ name: 'one.test.ts', type: 'code', tags: ['Test code'] });
	expect(by.get(shown)).toMatchObject({ name: 'A view', type: 'image', tags: ['Picture'] });

	expect((await all({ type: 'audio', tag: 'Soundtrack' })).map((r) => r.hash)).toEqual([song]);
	expect((await all({ q: 'glass' })).map((r) => r.hash)).toEqual([song]);
	expect((await all({ q: voice })).map((r) => r.hash)).toEqual([voice]);
	expect(await all({ limit: 2 })).toHaveLength(2);
	const shelves = await run('blob.shelves');
	expect(shelves).toContainEqual({ type: 'audio', tag: null, files: 3, size: 15 });
	expect(shelves).toContainEqual({ type: 'audio', tag: 'Voice', files: 1, size: 5 });
	await expect(run('blob.library', {}, actors.traveler)).rejects.toThrow('forbidden');
});

test('what is text can be read, whatever type it was stored as; what is not is refused', async () => {
	const code = await put('const a = "ä";', 'application/octet-stream');
	expect(await run('blob.text', { hash: code })).toMatchObject({
		text: 'const a = "ä";',
		cut: false
	});
	const long = await put('x'.repeat(300 * 1024), 'text/plain');
	const read = await run('blob.text', { hash: long });
	expect([read.text.length, read.cut]).toEqual([256 * 1024, true]);
	const binary = await put(new Uint8Array([0, 255, 254, 1]), 'application/octet-stream');
	await expect(run('blob.text', { hash: binary })).rejects.toThrow('not_text');
});

test('an invoice is counted, and never named or linked', async () => {
	const pdf = await put('%PDF', 'application/pdf');
	await sql(
		`INSERT INTO billing_order (polar_id, user_id, invoice_blob, data)
		 VALUES ('o1', 'u-admin', $1, '{}')`,
		[pdf]
	);
	const [row] = (await all({ tag: 'Invoice' })) as (Row & { url: string | null })[];
	expect(row).toMatchObject({ name: 'Invoice', type: 'document', url: null });
});

test('old texts that nothing uses go, with their bytes; all else stays', async () => {
	const [log, used, fresh, sound] = await Promise.all([
		put('4 pass', 'text/plain'),
		put('kept', 'text/plain'),
		put('new', 'text/plain'),
		put('old sound', 'audio/wav')
	]);
	await run('artifact.add', { kind: 'file', title: 'notes', blob_hash: used });
	await sql(`UPDATE blob SET created_at = '2026-12-07' WHERE hash = ANY($1)`, [[log, used, sound]]);
	const old = { before: '2026-12-16' };
	expect(await run('blob.clear', old)).toEqual({ files: 1, size: 6, cleared: false });
	expect(await ctx.files.get(`blobs/${log}`)).not.toBeNull();
	expect(await run('blob.clear', { ...old, really: true })).toEqual({
		files: 1,
		size: 6,
		cleared: true
	});
	const left = (await sql('SELECT hash FROM blob')).map((r) => r.hash);
	expect(left).not.toContain(log);
	expect(left).toEqual(expect.arrayContaining([used, fresh, sound]));
	expect(await ctx.files.get(`blobs/${log}`)).toBeNull();
	expect(await ctx.files.get(`blobs/${used}`)).not.toBeNull();
	await expect(run('blob.clear', old, actors.traveler)).rejects.toThrow('forbidden');
});
