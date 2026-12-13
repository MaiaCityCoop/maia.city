import { generateKeyPairSync } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { LIVE, LOCAL, reviewPolicy } from './accounts';

test('direct policy review signs with passkeys while the board and ordinary API are frozen', async ({
	page
}) => {
	// A resident credential in this browser only. Do not register a new first admin in the shared fixture.
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});
	const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
	await cdp.send('WebAuthn.addCredential', {
		authenticatorId,
		credential: {
			credentialId: Buffer.alloc(32, 1).toString('base64'),
			userHandle: Buffer.from('owner').toString('base64'),
			privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
			isResidentCredential: true,
			rpId: 'localhost',
			signCount: 0
		}
	});

	const calls: string[] = [];
	const payload = Buffer.from(
		JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 900 })
	).toString('base64url');
	const token = `test.${payload}.fixture`;
	await page.route('**/*', async (route) => {
		const req = route.request();
		const { origin, pathname: path } = new URL(req.url());
		if (origin === LIVE || origin === LOCAL) return route.continue();
		if (origin !== 'http://localhost:8788') return route.abort();
		calls.push(`${req.method()} ${path}`);
		if (path === '/api/auth/passkey/generate-authenticate-options')
			return route.fulfill({
				json: {
					challenge: Buffer.alloc(32, 4).toString('base64url'),
					rpId: 'localhost',
					userVerification: 'required'
				}
			});
		if (path === '/api/auth/passkey/verify-authentication') {
			expect(req.postDataJSON().response.response.signature).toEqual(expect.any(String));
			return route.fulfill({ json: { user: { id: 'owner' } } });
		}
		if (path === '/api/auth/token') return route.fulfill({ json: { token } });
		return route.fulfill({ status: 503, json: { error: 'frozen' } });
	});
	const signIn = page.getByRole('button', { name: 'Sign in with passkey' });
	const review = page.getByRole('button', { name: 'Review policy' });
	await page.goto(`${LOCAL}/login/activate/`);
	await expect(page.getByText('Policy review is available only on Live.')).toBeVisible();
	await expect(signIn).toHaveCount(0);
	await expect(review).toHaveCount(0);
	await page.goto(`${LIVE}/login/activate/#review=${'a'.repeat(64)}`);
	await expect(
		page.getByRole('heading', { level: 1, name: 'Live verification policy' })
	).toBeVisible();
	await expect(signIn).toBeVisible();
	await expect(review).toHaveCount(0);
	expect(calls).toEqual([]);
	await page.route(
		'**/api/auth/passkey/generate-authenticate-options',
		(route) => route.fulfill({ status: 403, json: { message: 'Access refused' } }),
		{ times: 1 }
	);
	await signIn.click();
	await expect(page.getByRole('alert')).toContainText('Access refused');
	await expect(review).toHaveCount(0);
	expect(calls).toEqual([]);
	await signIn.click();
	await expect(review).toBeVisible();
	await reviewPolicy(page, { token });
	for (const failure of ['challenge', 'missing', 'invalid', 'lost'] as const) {
		await reviewPolicy(page, { token, failure });
	}
	expect(calls).toEqual([
		'GET /api/auth/passkey/generate-authenticate-options',
		'POST /api/auth/passkey/verify-authentication',
		'GET /api/auth/token'
	]);
});
