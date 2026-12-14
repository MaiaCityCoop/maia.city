// I-451: the profile's session list is one row per signed-in device. Before, it said only "Signed in
// on 8 devices", which nobody could act on.
import { expect, test } from 'bun:test';
import {
	deviceName,
	deviceRows,
	loadProfile,
	loadSessions,
	reloadDevices
} from '../src/lib/profile-load';

const APPLE = 'AppleWebKit/537.36 (KHTML, like Gecko)';
const UA = {
	iphone: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) ${APPLE} Version/18.1 Mobile/15E148 Safari/604.1`,
	mac: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${APPLE} Chrome/131.0.0.0 Safari/537.36`,
	edge: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${APPLE} Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0`,
	android: `Mozilla/5.0 (Linux; Android 14; Pixel 8) ${APPLE} Chrome/131.0.0.0 Mobile Safari/537.36`,
	firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
	claude: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${APPLE} Claude/0.14.1 Chrome/130.0.0.0 Electron/33.2.0 Safari/537.36`
};
const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`;
const SESSIONS = [
	{
		id: 's1',
		token: 't1',
		userAgent: UA.mac,
		audience: 'maia-city:live',
		createdAt: at(1),
		updatedAt: at(5)
	},
	{
		id: 's2',
		token: 't2',
		userAgent: UA.iphone,
		audience: 'maia-city:staging',
		createdAt: at(9),
		updatedAt: at(10)
	},
	{ id: 's3', token: 't3', userAgent: UA.claude, createdAt: at(8), updatedAt: at(8) }
];
const ok = <T>(data: T) => Promise.resolve({ data, error: null });
const account = { id: 'u1', name: 'Ada', email: 'a@example.org', emailVerified: true };

test('a user agent reads as a browser on a system', () => {
	expect(Object.values(UA).map(deviceName)).toEqual([
		'Safari on iPhone',
		'Chrome on macOS',
		'Edge on Windows',
		'Chrome on Android',
		'Firefox on Linux',
		'Claude app on macOS'
	]);
	expect(deviceName(null)).toBe('Unknown browser on an unknown system');
});

test('this device comes first, then the most recently active, each with its environment', () => {
	const rows = deviceRows(SESSIONS, 's1');
	expect(rows.map((r) => [r.id, r.env, r.current])).toEqual([
		['s1', 'live', true],
		['s2', 'next', false],
		['s3', 'unbound', false]
	]);
	expect(rows[0]).toMatchObject({ token: 't1', signedIn: at(1), active: at(5) });
	expect(deviceRows(SESSIONS, null).some((r) => r.current)).toBe(false);
});

test('the page loads the devices with their count; a refused list shows none', async () => {
	const p = await loadProfile({
		getSession: () => ok({ user: account, session: { id: 's2' } }),
		listUserPasskeys: () => ok([]),
		listSessions: () => ok(SESSIONS)
	});
	expect(p).toMatchObject({ current: 's2', sessions: { ok: true, data: 3 }, devices: SESSIONS });
	const refused = await loadSessions({
		listSessions: () => Promise.resolve({ data: null, error: { code: 'SESSION_NOT_FRESH' } })
	});
	expect(refused).toMatchObject({ sessions: { ok: false, stepUp: true }, devices: [] });
});

test('after confirming with a passkey, this device is the new session, not the one the page opened with', async () => {
	let mine = 's1';
	const calls = {
		getSession: () => ok({ user: account, session: { id: mine } }),
		listUserPasskeys: () => ok([]),
		listSessions: () => ok(SESSIONS)
	};
	expect((await loadProfile(calls)).current).toBe('s1');
	mine = 's3'; // confirmWithPasskey signs in anew
	const { devices, current } = await reloadDevices(calls);
	expect(
		deviceRows(devices, current)
			.filter((d) => d.current)
			.map((d) => d.id)
	).toEqual(['s3']);
	const unknown = await reloadDevices({
		...calls,
		getSession: () => Promise.resolve({ data: null, error: { message: 'offline' } })
	});
	expect(unknown).toMatchObject({ current: null, sessions: { ok: true } });
});

test('the page never reloads its devices without asking which session is its own', async () => {
	const page = await Bun.file('src/lib/Profile.svelte').text();
	expect(page).toContain('await reloadDevices(calls)');
	expect(page).not.toMatch(/\bloadSessions\b/);
});
