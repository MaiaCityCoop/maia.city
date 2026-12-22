// G (I-177) Members on a phone, an invite that says why not, admins may self-invite, passkeys
// named after the person. Seen 2026-12-09 on next.maia.city (iPhone): the Members table split
// words ('Lev el', 'admi n') and stood the Invite button vertical; Bobo's Invite was disabled with
// the reason only in a tooltip a phone never shows; nobody could invite the only admin (no citizen
// yet, and nobody invited themselves); and every new passkey was saved in the keychain as
// 'Maia City' because sign-up passed the site's name as the WebAuthn user name.
// Decided with Samuel the same day: an admin may invite themselves (onboarding.invite.self), then
// the same checkout as anyone; the server says per member whether an invite is possible and why
// not; the page is rows that wrap, not a table; the passkey's user name is the person's name.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { ada, useApp } from '../test/helpers/app';

const { run, sql } = useApp('members-invite');
const person = { ...ada, agent: false, client: undefined, email: 'ada@example.org' };

const member = (id: string, email: string | null) =>
	sql(
		`INSERT INTO member (user_id, name, live_role, email) VALUES ($1, $1, 'traveler', $2)
		 ON CONFLICT (user_id) DO UPDATE SET email = $2`,
		[id, email]
	);

test('members.list says per member whether you may invite them now, and why not', async () => {
	await member('u-mail', 'mail@example.org');
	await member('u-nomail', null);
	await member(person.id, person.email);
	const listed = (await run('members.list', {}, person)).members as any[];
	const of = (id: string) => listed.find((m) => m.id === id)?.invite;
	expect(of('u-mail')).toBe('ready');
	// No verified email: not a silent disabled button, a reason the page shows.
	expect(of('u-nomail')).toBe('no_email');
	// An admin may invite themselves (onboarding.invite.self).
	expect(of(person.id)).toBe('ready');
	await run('onboarding.invite', { user: 'u-mail' }, person);
	const after = (await run('members.list', {}, person)).members as any[];
	expect(after.find((m) => m.id === 'u-mail')).toMatchObject({ stage: 'invited', invite: null });
});

test('an admin invites themselves and gets the mail; then the same checkout as anyone', async () => {
	await member(person.id, person.email);
	const sent = await run('onboarding.invite', { user: person.id }, person);
	expect(sent.expires_at).toEqual(expect.any(String));
	const mails = await sql(
		`SELECT template FROM mail_message WHERE direction = 'out' AND to_address = $1`,
		[person.email]
	);
	expect(mails.map((m: any) => m.template)).toContain('invite');
	expect((await run('onboarding.status', {}, person)).citizen).toBe(false);
});

test('only the admin group holds onboarding.invite.self', async () => {
	const { matrix } = await import('../api/access');
	const holders = Object.entries(matrix())
		.filter(([, caps]) => (caps as string[]).includes('onboarding.invite.self'))
		.map(([g]) => g);
	expect(holders).toEqual(['admin']);
});

test('the page is rows that wrap on a phone and says why someone cannot be invited yet', () => {
	const page = readFileSync('src/lib/Members.svelte', 'utf8');
	expect(page).not.toMatch(/<table\b/);
	expect(page).toMatch(/flex-wrap:\s*wrap/);
	// The reason is text on the page, not a tooltip, and the page asks the server, not the role.
	expect(page).toMatch(/m\.invite === 'no_email'/);
	expect(page).toMatch(/verify an email/);
	expect(page).not.toMatch(/invitable\(/);
});

test("a new passkey is saved under the person's name, the site stays the relying party", () => {
	const auth = readFileSync('src/lib/Auth.svelte', 'utf8');
	expect(auth).not.toMatch(/addPasskey\(\{\s*name:\s*'Maia City'/);
	expect(auth).toMatch(/addPasskey\(\{\s*name:\s*name\.trim\(\)/);
	expect(readFileSync('api/auth.ts', 'utf8')).toMatch(/rpName:\s*'Maia City'/);
});
