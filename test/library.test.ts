// The admin dashboard and artifact library: blobs and links read the same way.
import { expect, test } from 'bun:test';
import type { User } from '../api/identity';
import { useLocal } from './helpers/local';

const admin: User = { id: 'u-admin', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const traveler: User = {
	id: 'u-trav',
	name: 'Tom',
	role: 'traveler',
	liveRole: 'traveler',
	agent: false
};

const local = useLocal('library', { as: admin });
const run = (name: string, input: object = {}, user = admin) => local.run(name, input, user);

test('library lists blobs and links alike', async () => {
	const { hash } = await run('blob.put', {
		base64: Buffer.from('# Notes\n\nHello').toString('base64'),
		contentType: 'text/markdown'
	});
	const file = await run('artifact.add', { kind: 'file', title: 'notes.md', blob_hash: hash });
	const link = await run('artifact.add', {
		kind: 'article',
		title: 'https://example.com/a',
		url: 'https://example.com/a'
	});

	const all = await run('artifact.library');
	const kinds = all.map((r: { kind: string }) => r.kind);
	expect(kinds).toEqual(expect.arrayContaining(['file', 'article']));
	const f = all.find((r: { id: string }) => r.id === file.id);
	expect([f.blob_type, f.blob_size]).toEqual(['text/markdown', 14]);
	expect((await run('artifact.library', { kind: 'article' })).length).toBe(1);

	await run('artifact.update', { id: link.id, title: 'Example article' });
	expect((await run('artifact.get', { id: link.id })).title).toBe('Example article');

	expect((await run('blob.text', { hash })).text).toBe('# Notes\n\nHello');
	expect((await run('blob.url', { hash })).url).toBeString();

	const summary = await run('dashboard.summary');
	expect(summary.artifacts).toEqual({ file: 1, link: 1 });
});

test('the library is for admins only', async () => {
	for (const op of ['dashboard.summary', 'artifact.library'])
		await expect(run(op, {}, traveler)).rejects.toThrow('forbidden');
});
