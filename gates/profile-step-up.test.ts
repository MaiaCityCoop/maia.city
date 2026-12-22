// The profile page always opens; sensitive parts ask for a passkey instead of failing it.
// Samuel's iPhone, 2026-12-10 11:14: /profile showed only "Session is not fresh". Profile.svelte read
// the session, the passkeys and the session list in one Promise.all, and Better Auth's list-sessions
// needs a session younger than freshAge (a day): one refused part blanked the whole page. Now every
// part loads on its own (loadProfile in src/lib/profile-load.ts, run here against a fake account
// system), a part Better Auth refuses for freshness says so in plain words and offers one "Confirm
// it's you" button (a passkey sign-in renews the session, then only that part retries), and
// deleting the account asks the same way. Freshness stays required: auth.ts does not switch it off.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { loadProfile, needsStepUp, STEP_UP_TEXT } from '../src/lib/profile-load';

const read = (f: string) => readFileSync(f, 'utf8');
const ok = <T>(data: T) => Promise.resolve({ data, error: null });
const refused = (code: string, message: string) =>
	Promise.resolve({ data: null, error: { code, message, status: 403 } });
const account = { id: 'u1', name: 'Samuel', email: 's@example.org', emailVerified: true };
const keys = [{ id: 'k1', name: 'iPhone', createdAt: '2026-12-01' }];

test('a session older than freshAge still shows name, email and passkeys', async () => {
	const p = await loadProfile({
		getSession: () => ok({ user: account }),
		listUserPasskeys: () => ok(keys),
		listSessions: () => refused('SESSION_NOT_FRESH', 'Session is not fresh')
	});
	expect(p.account).toEqual(account);
	expect(p.keys).toEqual({ ok: true, data: keys });
	// The session list asks for the passkey in place, in words, not Better Auth's code.
	expect(p.sessions).toEqual({ ok: false, stepUp: true, error: STEP_UP_TEXT.sessions });
	expect(STEP_UP_TEXT.sessions).toMatch(/passkey/i);
	expect(STEP_UP_TEXT.sessions).not.toMatch(/fresh|SESSION_/);
});

test('one failing part never blanks another', async () => {
	const p = await loadProfile({
		getSession: () => ok({ user: account }),
		listUserPasskeys: () => refused('INTERNAL', 'Passkeys are down'),
		listSessions: () => ok([{}, {}])
	});
	expect(p.account).toEqual(account);
	expect(p.keys).toEqual({ ok: false, stepUp: false, error: 'Passkeys are down' });
	expect(p.sessions).toEqual({ ok: true, data: 2 });
});

test('freshness refusals are recognised by code, other errors are not', () => {
	expect(needsStepUp({ code: 'SESSION_NOT_FRESH' })).toBe(true);
	expect(needsStepUp({ code: 'SESSION_EXPIRED' })).toBe(true);
	expect(needsStepUp({ message: 'Session is not fresh' })).toBe(true);
	expect(needsStepUp({ code: 'UNAUTHORIZED', message: 'nope' })).toBe(false);
	expect(needsStepUp(null)).toBe(false);
});

test('the page loads parts on their own and offers one passkey confirmation', () => {
	const p = read('src/lib/Profile.svelte');
	expect(p).not.toContain('Promise.all');
	expect(p).toMatch(/import \{[^}]*loadProfile[^}]*\} from '\.\/profile-load'/);
	expect(p).toMatch(/import \{[^}]*confirmWithPasskey[^}]*\} from '\.\/api'/);
	expect(p).toContain("Confirm it's you");
	// Deleting the account asks the same way instead of 'sign out and in again'.
	expect(p).not.toMatch(/sign out and in again/i);
	const api = read('src/lib/api.ts');
	expect(api).toMatch(/export async function confirmWithPasskey\(/);
	expect(api.slice(api.indexOf('function confirmWithPasskey'))).toMatch(
		/authClient\.signIn\.passkey\(/
	);
});

test('freshness stays required on the account system', () => {
	expect(read('api/auth.ts')).not.toMatch(/freshAge:\s*0\b/);
});
