// Preloaded before delivery/observe.ts: the network and the clock it meets, played from SERVED.
// One letter per look at /health: x exact, o the old version, e no answer; the last one repeats.
// Every request is written down, so the test sees what was asked and in which order.
import { appendFileSync, readFileSync } from 'node:fs';
import { LIVE_API_URL, NEXT_API_URL } from '../../api/urls';

const { SERVED = '', OPEN, HEALTH = '{}', SITE = '', LOG = '' } = process.env;
const note = (what: string) => appendFileSync(LOG, what + '\n');
let looked = 0;
let at = 0;
performance.now = () => at;
Bun.sleep = async (ms) => void (at += Number(ms));

globalThis.fetch = (async (url: string) => {
	const { pathname } = new URL(url);
	if (pathname === '/health') {
		const now = SERVED[Math.min(looked++, SERVED.length - 1)];
		note(now);
		if (now === 'e') throw Error('offline');
		return Response.json({ ...JSON.parse(HEALTH), ...(now === 'o' && { commit: 'old' }) });
	}
	if (pathname === '/build-manifest.txt') return new Response(readFileSync(SITE));
	if (url.startsWith('https://token.invalid')) {
		note('token');
		return Response.json({ value: 'a.b.c' });
	}
	if (pathname.startsWith('/ci/')) {
		note(pathname);
		return Response.json({ receipt: 'f'.repeat(64) });
	}
	if (pathname === '/jobs/advance') return new Response('{}');
	if (![LIVE_API_URL, NEXT_API_URL].includes(new URL(url).origin)) throw Error('Unexpected ' + url);
	note('anonymous ' + pathname);
	return new Response('{}', {
		status: OPEN === pathname ? 200 : 401,
		headers: { 'www-authenticate': 'Bearer resource_metadata="/oauth-protected-resource"' }
	});
}) as unknown as typeof fetch;
