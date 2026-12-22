// I-304, proved by running it: a relayed browser session names the page it comes from, or is refused.
// gates/live-trusts-live.test.ts reads that the guard is there. This asks the API.
import { expect, test } from 'bun:test';
import { useLocal } from './helpers/local';
useLocal('origin-required');

const ask = async (path: string, headers: Record<string, string>) => {
	const { app } = await import('../api/index');
	const res = await app.request(path, { method: 'POST', headers, body: '{}' });
	return {
		status: res.status,
		error: ((await res.json().catch(() => ({}))) as { error?: string }).error
	};
};
const json = { 'content-type': 'application/json' };
const relayed = { ...json, 'x-auth-cookies': 'session=made-up' };
const refused = { status: 403, error: 'origin_required' };

test.each(['/api/op/dashboard.summary', '/api/auth/sign-out', '/api/auth/get-session'])(
	'%s refuses a relayed session without an Origin',
	async (path) => {
		expect(await ask(path, relayed)).toEqual(refused);
		expect(await ask(path, { ...relayed, origin: 'http://localhost:5173' })).not.toEqual(refused);
		expect(await ask(path, json)).not.toEqual(refused);
	}
);
