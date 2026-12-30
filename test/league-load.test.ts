// Many founders at once: one file in our storage, each line checked like league.add checks it.
import { beforeEach, expect, test } from 'bun:test';
import { blobHash } from '../api/ops/blob-store';
import { useLocal } from './helpers/local';

const local = useLocal('league-load');
const { run, sql, actors } = local;
beforeEach(() => sql('DELETE FROM nomination'));

const text = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
async function kept(bytes: Uint8Array, hash = blobHash(bytes)) {
	await local.ctx.files.put(`loads/${hash}`, bytes, 'application/json');
	return { hash };
}

test('a file of founders lands on the list; loaded again, or in part known, nobody stands twice', async () => {
	await run('league.add', { startup: 'Known', summary: 'Ours.' });
	const file = [
		{ startup: 'Sun', founders: 'Grace Example', country: 'Kenya', topics: ['co-ops'] },
		{ startup: 'KNOWN', summary: 'Theirs.' },
		{ startup: 'Fund', kind: 'investor', line: 'Lends.' },
		{ startup: 'sun ' }
	];
	const all = await kept(text(file));
	expect(await run('league.load', all)).toEqual({
		...{ added: 2, mended: 0, known: ['KNOWN', 'sun'] }
	});
	expect((await run('league.load', all)).added).toBe(0);
	const { nominations } = await run('league.nominations', {});
	expect(nominations).toHaveLength(3);
	expect(nominations).toContainEqual(
		expect.objectContaining({ startup: 'Sun', topics: ['co-ops'], stage: 'submitted' })
	);
	expect(nominations).toContainEqual(
		expect.objectContaining({ startup: 'Known', summary: 'Ours.' })
	);
});

test('a corrected file mends what nobody has touched since, and only when asked to', async () => {
	await run('league.load', await kept(text([{ startup: 'Sun' }, { startup: 'Fund' }])));
	const { nominations } = await run('league.nominations', {});
	const fund = nominations.find((n: { startup: string }) => n.startup === 'Fund');
	await run('league.edit', { id: fund.id, stage: 'reviewed' });
	await sql(`INSERT INTO nomination (user_id, startup, country, line, categories)
		VALUES ('u-tom', 'Sent', 'Peru', 'By a person.', '{water}')`);
	const line = 'Mended.';
	const file = [{ startup: 'sun', founders: 'Grace Example', line, topics: ['co-ops'] }];
	const better = await kept(text([...file, { startup: 'Fund', line }, { startup: 'Sent', line }]));
	expect(await run('league.load', better)).toMatchObject({ added: 0, mended: 0 });
	expect(await run('league.load', { ...better, mend: true })).toEqual({
		...{ added: 0, mended: 1, known: ['Fund', 'Sent'] }
	});
	const after = (await run('league.nominations', {})).nominations;
	expect(after).toHaveLength(3);
	expect(after).toContainEqual(
		expect.objectContaining({ startup: 'sun', founders: 'Grace Example', line, topics: ['co-ops'] })
	);
	expect(after).toContainEqual(expect.objectContaining({ startup: 'Fund', line: null }));
	expect(after).toContainEqual(expect.objectContaining({ startup: 'Sent', line: 'By a person.' }));
	// A second correction still finds them untouched.
	expect((await run('league.load', { ...better, mend: true })).mended).toBe(1);
});

test('one bad line and nothing of the file is kept, and the answer says which', async () => {
	const file = await kept(text([{ startup: 'Good' }, { startup: 'Odd', kind: 'friend' }]));
	await expect(run('league.load', file)).rejects.toThrow('1.kind');
	await expect(run('league.load', await kept(text({ startup: 'Alone' })))).rejects.toThrow(
		'bad_input'
	);
	await expect(run('league.load', await kept(new Uint8Array([1, 2])))).rejects.toThrow('no JSON');
	expect(await sql('SELECT 1 FROM nomination')).toEqual([]);
});

test('a file that is not the one named, that is not there, or from no admin, is refused', async () => {
	const other = await kept(text([{ startup: 'Swapped' }]), 'a'.repeat(64));
	await expect(run('league.load', other)).rejects.toThrow('another file');
	await expect(run('league.load', { hash: 'b'.repeat(64) })).rejects.toThrow('not_found');
	const own = await kept(text([{ startup: 'Mine' }]));
	await expect(run('league.load', own, actors.traveler)).rejects.toThrow('forbidden');
});
