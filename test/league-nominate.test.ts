// Nominating a startup: only with a finished sign-up, a few a day, and only the admins read them.
import { beforeEach, expect, test } from 'bun:test';
import { A_DAY, GOOD_FOR } from '../api/ops/league';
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

test('the page names every category the server takes', () => {
	expect(Object.keys(CATEGORIES)).toEqual(GOOD_FOR);
});
