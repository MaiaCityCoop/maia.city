// Nominating a startup: only with a finished sign-up, a few a day, and only the admins read them.
import { beforeEach, expect, test } from 'bun:test';
import { A_DAY, GOOD_FOR, LIST_STAGES } from '../api/ops/league';
import { beside, host, nameOf, STAGES } from '../src/lib/league/backlog';
import { CATEGORIES } from '../src/lib/league/league';
import { ada, useApp } from './helpers/app';

const { run, sql } = useApp('league-nominate');
const person = (id: string, email: string | null) => ({
	...{ ...ada, id, name: id, role: 'traveler', liveRole: 'traveler' },
	...{ agent: false, client: undefined, email }
});
const tom = person('u-tom', 'tom@example.org');
const sun = {
	...{ startup: ' Sun & Co ', country: 'Kenya', line: 'Light for every village.' },
	categories: ['energy', 'homes']
};
beforeEach(() => sql('DELETE FROM nomination'));

test('a nomination is kept, and the admins read it with who sent it', async () => {
	await sql(
		`INSERT INTO member (user_id, name, live_role, email) VALUES ('u-tom', 'Tom', 'traveler', $1)
		 ON CONFLICT (user_id) DO UPDATE SET name = 'Tom', email = $1`,
		[tom.email]
	);
	await run('league.nominate', sun, tom);
	await run('league.nominate', { ...sun, startup: 'Two', site: 'https://two.org/' }, tom);
	const { nominations } = await run('league.nominations', {});
	expect(nominations).toHaveLength(2);
	expect(nominations).toContainEqual(
		expect.objectContaining({
			...{ startup: 'Sun & Co', categories: ['energy', 'homes'], founders: null, site: null },
			...{ by: 'Tom', email: 'tom@example.org' }
		})
	);
	expect((await run('league.nominations', { limit: 1 })).nominations).toHaveLength(1);
});

test('without a verified email nothing is taken, and a traveler reads nobody’s', async () => {
	await expect(run('league.nominate', sun, person('u-new', null))).rejects.toThrow(
		'email_required'
	);
	await expect(run('league.nominations', {}, tom)).rejects.toMatchObject({ status: 403 });
});

test('only a web address, one to three known categories, and a few a day', async () => {
	for (const wrong of [
		{ site: 'javascript:alert(1)' },
		{ categories: [] },
		{ categories: ['energy', 'food', 'water', 'homes'] },
		{ categories: ['gold'] },
		{ startup: '  ' }
	])
		await expect(run('league.nominate', { ...sun, ...wrong }, tom)).rejects.toThrow();
	for (let i = 0; i < A_DAY; i++) await run('league.nominate', sun, tom);
	await expect(run('league.nominate', sun, tom)).rejects.toThrow('too_many');
	await run('league.nominate', sun, person('u-eve', 'eve@example.org'));
});

test('we keep a list of our own: a name is enough, the rest is filled in later', async () => {
	const { id } = await run('league.add', { founders: 'Grace Example', note: 'Saw a talk.' });
	const [idea] = (await run('league.nominations', { stage: 'submitted' })).nominations;
	expect(idea).toMatchObject({ id, startup: null, founders: 'Grace Example', categories: [] });
	await run('league.edit', { id, startup: 'Bright', categories: ['energy'], stage: 'draft' });
	await run('league.edit', { id, note: null });
	const [next] = (await run('league.nominations', { stage: 'draft' })).nominations;
	expect(next).toMatchObject({ startup: 'Bright', categories: ['energy'], note: null });
	expect(next.founders).toBe('Grace Example');
	expect((await run('league.nominations', { stage: 'submitted' })).nominations).toEqual([]);
	await run('league.remove', { id });
	expect((await run('league.nominations', {})).nominations).toEqual([]);
	await expect(run('league.edit', { id, stage: 'posted' })).rejects.toThrow('not_found');
	await expect(run('league.remove', { id })).rejects.toThrow('not_found');
});

test('a long summary with its sources is ours to write, never part of a nomination', async () => {
	const summary = '## The project\nLight for every village ([source](https://sun.org/)).';
	await run('league.nominate', { ...sun, summary }, tom);
	const read = async () => (await run('league.nominations', {})).nominations[0];
	const { id, summary: sent } = await read();
	expect(sent).toBeNull();
	await run('league.edit', { id, summary });
	await run('league.edit', { id, stage: 'reviewed' });
	expect(await read()).toMatchObject({ summary, stage: 'reviewed' });
	await run('league.add', { startup: 'Two', summary: 'Known already.' });
	expect(await read()).toMatchObject({ startup: 'Two', summary: 'Known already.' });
	await expect(run('league.edit', { id, summary: 'x'.repeat(20_001) })).rejects.toThrow();
});

test('nobody is on the list twice, nameless, or put there by a traveler', async () => {
	const { id } = await run('league.add', { startup: 'Bright', founders: 'Grace Example' });
	await expect(run('league.add', { startup: ' bright ' })).rejects.toThrow(`already_there: ${id}`);
	await expect(run('league.add', { founders: 'grace example' })).rejects.toThrow('already_there');
	await expect(run('league.add', { note: 'who?' })).rejects.toThrow();
	await expect(run('league.edit', { id, startup: null, founders: null })).rejects.toThrow(
		'nameless'
	);
	await expect(run('league.edit', { id })).rejects.toThrow();
	for (const [name, input] of [
		['league.add', { startup: 'Mine' }],
		['league.edit', { id, stage: 'draft' }],
		['league.remove', { id }]
	] as const)
		await expect(run(name, input, tom)).rejects.toMatchObject({ status: 403 });
	// What a visitor sends is always taken, whoever is on the list already.
	await run('league.nominate', { ...sun, startup: 'Bright' }, tom);
	expect((await run('league.nominations', { stage: 'submitted' })).nominations).toHaveLength(2);
});

test('the board: one stage back or on, a name for everybody, a short address', () => {
	expect([beside('submitted', -1), beside('submitted', 1)]).toEqual([undefined, 'reviewed']);
	expect([beside('posted', -1), beside('posted', 1)]).toEqual(['draft', undefined]);
	expect(nameOf({ startup: null, founders: 'Grace Example' })).toBe('Grace Example');
	expect(host('https://www.sun.org/about')).toBe('sun.org');
});

test('the page names every category the server takes', () => {
	expect(Object.keys(CATEGORIES)).toEqual(GOOD_FOR);
	expect(Object.keys(STAGES)).toEqual([...LIST_STAGES]);
});
