// G (I-136) Billing 4: citizens see the 'Hello Maia City' game screen, and only they. Decided with
// Samuel on I-131: citizen is an entitlement from an active (or trialing) subscription in this
// environment, not a role. The server decides: game.hello answers a citizen and refuses anyone
// else with not_citizen, whatever their role, including a citizen whose subscription has ended.
// The screen asks only game.hello; a refused person gets a button to become a citizen (I-135), and
// a citizen's membership leads on to the game. A paid checkout returns to ?v=game.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { CITIZEN_STATUSES } from '../api/billing/products';
import { ada, useApp } from '../test/helpers/app';

const { run, sql } = useApp('billing-game');
const tom = {
	...ada,
	id: 'u-tom',
	name: 'Tom',
	role: 'traveler',
	liveRole: 'traveler',
	agent: false
};
const sam = { ...tom, id: 'u-sam', name: 'Sam', role: 'admin', liveRole: 'admin' };
const status = (user: string, s: string, cancel = false) =>
	sql(
		`INSERT INTO billing_citizen (user_id, subscription_id, product_key, status, current_period_end,
		 cancel_at_period_end) VALUES ($1, 'sub-1', 'maia-citizen', $2, '2027-01-08', $3)
		 ON CONFLICT (user_id) DO UPDATE SET status = $2, cancel_at_period_end = $3`,
		[user, s, cancel]
	);

test('a citizen is greeted; a traveler or an admin who is not a citizen is refused', async () => {
	await expect(run('game.hello', {}, tom)).rejects.toThrow(/not_citizen/);
	await expect(run('game.hello', {}, sam)).rejects.toThrow(/not_citizen/);
	// The one citizen rule (I-133): exactly these statuses are citizens.
	expect(CITIZEN_STATUSES).toEqual(['active', 'trialing']);
	for (const running of CITIZEN_STATUSES) {
		await status('u-tom', running);
		expect(await run('game.hello', {}, tom)).toEqual({ hello: 'Hello Maia City', name: 'Tom' });
	}
	// Cancelled at period end: still a citizen until the period ends.
	await status('u-tom', 'active', true);
	expect((await run('game.hello', {}, tom)).hello).toBe('Hello Maia City');
	for (const ended of ['canceled', 'past_due', 'unpaid', 'incomplete']) {
		await status('u-tom', ended);
		await expect(run('game.hello', {}, tom)).rejects.toThrow(/not_citizen/);
	}
	await expect(run('game.hello', {}, sam)).rejects.toThrow(/not_citizen/);
});

test('the screen asks only the server, and the refused get the way to membership', () => {
	const screen = readFileSync('src/lib/GameScreen.svelte', 'utf8');
	expect([...screen.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)].map((m) => m[1])).toEqual([
		'game.hello'
	]);
	expect(screen).toMatch(/not_citizen/);
	expect(screen).toMatch(/<Button[^>]*onclick=\{onMembership\}>\s*Become a citizen\s*<\/Button>/);
	expect(screen).not.toMatch(/<(input|textarea|select)\b|contenteditable/);
	const membership = readFileSync('src/lib/Membership.svelte', 'utf8');
	expect(membership).toMatch(
		/\{#if m\.citizen\}\s*<Button[^>]*onclick=\{onGame\}>\s*Open the game\s*<\/Button>\s*\{\/if\}/
	);
});

test('a paid checkout returns to the game, which travelers and admins can open', () => {
	expect(readFileSync('api/ops/billing-self.ts', 'utf8')).toContain(
		'success_url: `${i.origin}/?v=game&checkout={CHECKOUT_ID}`'
	);
	const page = readFileSync('src/routes/+page.svelte', 'utf8');
	expect(page).toMatch(/'game'/);
	expect(page.match(/import\('#lib\/GameScreen\.svelte'\)/g)?.length).toBe(2);
	expect(page).not.toMatch(/import \w+ from '#lib\/GameScreen\.svelte'/);
});
