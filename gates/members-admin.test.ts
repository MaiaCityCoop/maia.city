// G (I-165) The admin Members page: every account, its level, an Invite button and the role
// select, and never fewer than one admin. Decided with Samuel 2026-12-08: an explicit exception to
// the agent-driven UI (G-5) for exactly these two controls on this admin-only page; the Test upload
// button goes. Seen on live the same day: Members listed only Samuel while a traveler 'Bobo' had
// an account, because members.list read only the environment's member rows (written when a person
// calls the API) and not live's accounts. On live (the account system) it now lists every account.
// The role op refuses any change that would leave no admin (last_admin), whoever calls it, and
// every invite and role change writes a member_audit record (who, what, when).
// I-305: a role change is a person's act: an agent, whoever it acts for, is refused, and on live a
// person's change needs a passkey step-up (gates/grants-access.test.ts holds the step-up itself).
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { ada, useApp } from '../test/helpers/app';

const { run, sql } = useApp('members-admin');
const traveler = { ...ada, id: 'u-trav', name: 'Trav', role: 'traveler', liveRole: 'traveler' };
/** An admin person, not an agent: the only one who changes a role. */
const sam = { id: 'u-sam', name: 'Sam', role: 'admin', liveRole: 'admin', agent: false };

const member = (id: string, liveRole: string, role: string | null = null, email?: string) =>
	sql(
		`INSERT INTO member (user_id, name, live_role, role, email) VALUES ($1, $1, $2, $3, $4)
		 ON CONFLICT (user_id) DO UPDATE SET live_role = $2, role = $3, email = $4`,
		[id, liveRole, role, email ?? null]
	);
const audits = (action: string, target: string) =>
	sql(`SELECT actor_id, detail, at FROM member_audit WHERE action = $1 AND target_id = $2`, [
		action,
		target
	]);

/** The op as live runs it: the account system, where accounts are live's "user" rows. */
async function onLive(name: string, input: object, user: object = ada) {
	const ops = await import('../api/ops');
	const { memberOps } = await import('../api/ops/members');
	const op = memberOps.find((o) => o.name === name)!;
	return op.run({ ...ops.contextFor(user as never), isAccountSystem: true }, input as never);
}

test('the last admin can never be demoted, whoever calls it', async () => {
	await member('u-only', 'traveler', 'admin');
	await member('u-other', 'traveler');
	// Ada is an admin agent: she never changes a role, whoever she acts for (I-305).
	await expect(run('members.set_role', { id: 'u-other', role: 'admin' })).rejects.toMatchObject({
		status: 403
	});
	// Sam is an admin person with no member row: u-only is the environment's one admin.
	await expect(run('members.set_role', { id: 'u-only', role: 'traveler' }, sam)).rejects.toThrow(
		'last_admin'
	);
	await expect(run('members.set_role', { id: 'u-only', role: null }, sam)).rejects.toThrow(
		'last_admin'
	);
	// With a second admin the first may go.
	await run('members.set_role', { id: 'u-other', role: 'admin' }, sam);
	await run('members.set_role', { id: 'u-only', role: 'traveler' }, sam);
	await expect(run('members.set_role', { id: 'u-other', role: null }, sam)).rejects.toThrow(
		'last_admin'
	);
	const [row] = await audits('role', 'u-only');
	expect(row.actor_id).toBe(sam.id);
	expect(row.detail).toMatchObject({ from: 'admin', to: 'traveler' });
	expect(row.at).toBeTruthy();
});

test('on live it lists every account, also one that never called the API, and keeps one admin', async () => {
	await sql(`CREATE TABLE IF NOT EXISTS "user" (id text PRIMARY KEY, name text NOT NULL,
		email text, "emailVerified" boolean NOT NULL DEFAULT false, "createdAt" timestamptz DEFAULT now())`);
	await sql(
		`CREATE TABLE IF NOT EXISTS account_role (user_id text PRIMARY KEY, role text NOT NULL)`
	);
	await sql(`INSERT INTO "user" (id, name, email, "emailVerified") VALUES
		('u-sam', 'Samuel', 'sam@example.org', true), ('u-bobo', 'Bobo', 'bobo@example.org', true),
		('u-pass', 'Passkey', null, false), ('u-norole', 'No role row', null, false)`);
	await sql(`INSERT INTO account_role VALUES ('u-sam', 'admin'), ('u-bobo', 'traveler'),
		('u-pass', 'traveler')`);
	const listed = ((await onLive('members.list', {})) as any).members as any[];
	const bobo = listed.find((m) => m.id === 'u-bobo');
	expect(bobo).toMatchObject({ name: 'Bobo', live_role: 'traveler', stage: 'verified' });
	// Every account appears, also one with no account_role row (live's Bobo had none on 2026-12-08).
	expect(listed.map((m) => m.id).sort()).toEqual(
		expect.arrayContaining(['u-bobo', 'u-norole', 'u-pass', 'u-sam'])
	);
	expect(listed.find((m) => m.id === 'u-norole')).toMatchObject({ live_role: 'traveler' });
	expect(listed.find((m) => m.id === 'u-pass')).toMatchObject({ stage: 'traveler', email: null });
	await expect(
		onLive('members.set_role', { id: 'u-sam', role: 'traveler' }, { ...sam, id: 'u-x' })
	).rejects.toThrow('last_admin');
	// On live a change needs the person's passkey step-up (I-305); without it nothing changes.
	await expect(onLive('members.set_role', { id: 'u-bobo', role: 'admin' }, sam)).rejects.toThrow(
		'step_up_required'
	);
	expect((await sql(`SELECT role FROM account_role WHERE user_id = 'u-bobo'`))[0].role).toBe(
		'traveler'
	);
});

test('an invite from the page goes through onboarding.invite and is audited', async () => {
	await member('u-inv', 'traveler', null, 'inv@example.org');
	await run('onboarding.invite', { user: 'u-inv' });
	const [row] = await audits('invite', 'u-inv');
	expect(row.actor_id).toBe(ada.id);
	const listed = (await run('members.list', {})).members as any[];
	expect(listed.find((m) => m.id === 'u-inv')).toMatchObject({ stage: 'invited' });
	expect(listed.find((m) => m.id === 'u-inv').invite_expires_at).toBeTruthy();
});

test('non-admins get 403 on both member ops and the page is not theirs', async () => {
	for (const [name, input] of [
		['members.list', {}],
		['members.set_role', { id: 'u-other', role: 'admin' }]
	] as const)
		await expect(run(name, input, traveler)).rejects.toMatchObject({ status: 403 });
	await expect(run('onboarding.invite', { user: 'u-inv' }, traveler)).rejects.toMatchObject({
		status: 403
	});
	const { appsFor } = await import('../src/lib/apps');
	expect(appsFor('traveler').map((a) => a.view)).not.toContain('members');
	expect(appsFor('admin').map((a) => a.view)).toContain('members');
});

test('no Test upload; G-5 names exactly the Invite button and the role select', () => {
	const page = readFileSync('src/lib/Members.svelte', 'utf8');
	expect(existsSync('src/lib/TestUpload.svelte')).toBe(false);
	expect(page).not.toMatch(/TestUpload|test-upload|type="file"/);
	// The exemption: one select (the role), no other field, and the invite is the op's.
	expect(page.match(/<select\b/g)?.length).toBe(1);
	expect(page).not.toMatch(/<(input|textarea)\b|contenteditable/);
	expect(page).toMatch(/op\(\s*'onboarding\.invite'/);
	expect(page).toMatch(/>\s*Invite\s*</);
});
