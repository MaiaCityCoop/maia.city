import { expect, type Browser, type Page } from '@playwright/test';

export const LIVE = 'http://localhost:5174'; // local stand-in for the live account system
export const LOCAL = 'http://localhost:5173'; // an environment without accounts of its own

/** A browser context with a CDP virtual authenticator, so passkeys work headlessly. */
export async function signUp(browser: Browser, name: string): Promise<Page> {
	const context = await browser.newContext();
	const page = await context.newPage();
	const cdp = await context.newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});
	await page.goto(LIVE);
	// Visitors land on the waitlist page; joining opens the sign-up.
	await expect(page.getByRole('heading', { name: /We build the world/ })).toBeVisible();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();
	await page.getByPlaceholder('Your name').fill(name);
	await page.getByRole('button', { name: 'Claim my place' }).click();
	await expect(page.getByRole('button', { name: `Account: ${name}` })).toBeVisible();
	return page;
}

/** I-71, I-195: everyone signed in sees their role in the pill's account menu. */
export async function roleIs(page: Page, role: 'admin' | 'traveler') {
	await page.getByRole('button', { name: /^Account: / }).click();
	await expect(page.getByRole('menu', { name: 'Account' }).locator(`strong.${role}`)).toBeVisible();
	await page.keyboard.press('Escape');
}

/** Localhost has no passkeys: it borrows the live session through the hand-off. */
async function handoff(page: Page) {
	await page.goto(LOCAL);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await page.getByRole('button', { name: 'Sign in on Maia City' }).click();
	await page.getByRole('button', { name: /Continue to http:\/\/localhost:5173/ }).click();
	await expect(page).toHaveURL(new RegExp(`^${LOCAL}/?$`));
}

/** Calls an op on live's API as the signed-in user, the way an agent writes. */
export async function liveOp(page: Page, name: string, input: object) {
	return page.evaluate(
		async ([name, input]) => {
			const AUTH = 'http://localhost:8788';
			const jar = JSON.parse(localStorage.getItem(`maia-auth:${AUTH}`) ?? '{}');
			const cookies = Object.entries(jar)
				.map(([k, v]) => `${k}=${v}`)
				.join('; ');
			const { token } = await (
				await fetch(`${AUTH}/api/auth/token`, { headers: { 'x-auth-cookies': cookies } })
			).json();
			const res = await fetch(`${AUTH}/api/op/${name}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
				body: JSON.stringify(input)
			});
			return { status: res.status, body: await res.json() };
		},
		[name, input] as const
	);
}

// Exercise the real browser passkey prompt against synthetic policy operations only.
export async function reviewPolicy(
	page: Page,
	install?: { token: string; failure?: 'missing' | 'invalid' | 'lost' | 'challenge' }
) {
	const id = crypto.randomUUID(),
		digest = 'a'.repeat(64),
		receipt = 'f'.repeat(64);
	const changes = [
		...Array.from({ length: 22 }, (_, i) => ({
			id: crypto.randomUUID(),
			name: `G-${i + 1}`,
			before: i.toString(16).padStart(64, '0'),
			after: null
		})),
		{ id: crypto.randomUUID(), name: 'G-23', before: null, after: '1'.repeat(64) },
		{ id: crypto.randomUUID(), name: 'G-24', before: '2'.repeat(64), after: '3'.repeat(64) }
	];
	const policy = {
		id,
		intent: crypto.randomUUID(),
		predecessor: install ? null : crypto.randomUUID(),
		rollback: null,
		digest,
		base: 'b'.repeat(40),
		runner: (install ? 'b' : 'c').repeat(40),
		policy: 'd'.repeat(64),
		previous: install ? null : 'e'.repeat(64),
		mode: install ? 'install' : 'rotate',
		checks: 400,
		changes
	};
	const calls: string[] = [];
	const route = '**/api/op/policy.*';
	await page.route(route, async (r) => {
		const req = r.request();
		expect(req.method()).toBe('POST');
		if (install) expect(req.headers().authorization).toBe(`Bearer ${install.token}`);
		const name = req.url().split('.').at(-1)!;
		calls.push(name);
		if (name === 'pending')
			return r.fulfill({
				contentType: 'application/json',
				body: JSON.stringify(calls.includes('sign') ? null : policy)
			});
		if (name === 'challenge') {
			expect(req.postDataJSON()).toEqual({ id, digest });
			return r.fulfill({
				json: {
					digest: install?.failure === 'challenge' ? policy.policy : digest,
					challenge: Buffer.alloc(32, 7).toString('base64url'),
					rpId: 'localhost',
					userVerification: 'required'
				}
			});
		}
		expect(name).toBe('sign');
		expect(req.postDataJSON()).toMatchObject({
			id,
			response: { type: 'public-key', response: { signature: expect.any(String) } }
		});
		if (install?.failure === 'lost') return r.abort();
		if (install?.failure === 'missing') return r.fulfill({ json: {} });
		await r.fulfill({
			json: { receipt: install?.failure === 'invalid' ? 'x'.repeat(64) : receipt }
		});
	});
	const open = page.getByRole('button', { name: 'Review policy' });
	const dialog = page.getByRole('dialog', { name: 'Verification policy' });
	await open.click();
	await expect(dialog.getByText(`Policy ${policy.mode}`, { exact: true })).toBeVisible();
	await expect(dialog.getByRole('listitem')).toHaveCount(changes.length);
	expect(await dialog.locator('code').allTextContents()).toEqual([
		id,
		policy.intent,
		policy.predecessor ?? 'None',
		'None',
		policy.base,
		policy.runner,
		policy.previous ?? 'None',
		policy.policy,
		digest,
		...changes.flatMap((c) => [c.id, c.before, c.after].filter(Boolean))
	]);
	await expect(dialog).toContainText('22 retirements');
	await expect(dialog).toContainText('Add G-23');
	await expect(dialog).toContainText('Update G-24');
	const sign = dialog.getByRole('button', { name: 'Sign policy with passkey' });
	const close = dialog.getByRole('button', { name: 'Close' });
	const url = page.url().split('#')[0];
	const trusted = `${url}#review=${digest}`;
	if (!install?.failure) {
		if (install) {
			await expect(sign).toBeEnabled();
			await page.goto(`${url}#review=${policy.policy}`);
			await expect(sign).toBeDisabled();
			await page.goto(trusted);
			await expect(sign).toBeDisabled();
		} else await expect(sign).toBeDisabled();
		await close.click();
		for (const fragment of [
			'#',
			`#review=${digest.slice(0, -1)}`,
			`#review=${digest}a`,
			`#review=${policy.policy}`,
			`#review=${digest}&review=${digest}`
		]) {
			await page.goto(url + fragment);
			await open.click();
			await expect(dialog.getByRole('status')).toContainText(
				'Open the trusted operator link on Live'
			);
			await expect(sign).toBeDisabled();
			await close.click();
		}
		await page.goto(trusted);
		await open.click();
	}
	await expect(dialog.getByRole('status')).toHaveText('Review digest matches the operator link.');
	const reviews = Array(install?.failure ? 1 : 7).fill('pending');
	expect(calls).toEqual(reviews);
	await sign.click();
	if (install?.failure === 'challenge') {
		await expect(dialog.getByRole('alert')).toContainText('Challenge digest mismatch');
		await expect(sign).toHaveCount(0);
		expect(calls).toEqual([...reviews, 'challenge']);
		await dialog.getByRole('button', { name: 'Close' }).click();
		await page.unroute(route);
		return;
	}
	if (install?.failure) {
		await expect(dialog.getByRole('alert')).toBeVisible();
		await expect(dialog.getByRole('status')).toContainText('Check the signed policy in Live');
		await expect(dialog).not.toContainText('Policy signed.');
		await expect(dialog.locator('code')).toHaveCount(0);
		await expect(dialog.getByRole('button', { name: 'Sign policy with passkey' })).toHaveCount(0);
	} else {
		await expect(dialog.getByRole('status')).toContainText(
			'Policy signed. Release approval is separate.'
		);
		await expect(dialog.getByText(receipt, { exact: true })).toBeVisible();
	}
	await dialog.getByRole('button', { name: 'Close' }).click();
	await open.click();
	await expect(dialog.getByRole('status')).toContainText('No policy');
	await expect(dialog.getByText(receipt, { exact: true })).toHaveCount(0);
	await expect(dialog.getByRole('button', { name: 'Sign policy with passkey' })).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Close' }).click();
	expect(calls).toEqual([...reviews, 'challenge', 'sign', 'pending']);
	await page.unroute(route);
}

export async function checkEnvironments(alice: Page, bob: Page, run: string) {
	// A traveler can neither read nor write intents and artifacts through the API.
	const statuses = [
		(await liveOp(bob, 'intent.create', { title: 'sneaky' })).status,
		(await liveOp(bob, 'intent.list', {})).status,
		(await liveOp(bob, 'intent.live', {})).status,
		(await liveOp(bob, 'artifact.library', {})).status
	];
	expect(statuses).toEqual([403, 403, 403, 403]);

	// --- Localhost environment: same accounts via hand-off, roles mirror live
	await handoff(alice);
	// I-196: the environment's name is in the account menu, not a badge in the top bar.
	await alice.getByRole('button', { name: /^Account: / }).click();
	await expect(
		alice.getByRole('menu', { name: 'Account' }).getByText(/· localhost$/)
	).toBeVisible();
	await alice.keyboard.press('Escape');
	await roleIs(alice, 'admin');
	await handoff(bob);
	await roleIs(bob, 'traveler');

	// Admin raises Bob to admin in this environment only
	await alice.reload();
	await alice.getByRole('button', { name: 'Home' }).click();
	await alice.getByRole('button', { name: 'Open members' }).click();
	await alice.getByLabel(`Role for Bob-${run}`).selectOption('admin');
	await bob.reload();
	await roleIs(bob, 'admin');
	await bob.goto(LIVE);
	await roleIs(bob, 'traveler'); // still traveler on live
}
