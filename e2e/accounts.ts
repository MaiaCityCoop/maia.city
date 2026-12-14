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

function policyFixture() {
	const id = crypto.randomUUID(),
		digest = 'a1b2c3d4' + 'a'.repeat(56);
	return {
		id,
		digest,
		base: 'b'.repeat(40),
		runner: 'c'.repeat(40),
		policy: 'd'.repeat(64),
		mode: 'tool',
		checks: 400,
		about: {
			intent: { name: 'I-7', title: 'A faster runner', description: 'It measures in parallel.' },
			tool: 'f'.repeat(40)
		}
	};
}

// What the owner reads before signing: words first, the complete hashes one tap away.
async function readPolicy(page: Page, policy: ReturnType<typeof policyFixture>) {
	const { digest } = policy;
	const open = page.getByRole('button', { name: 'Review new delivery tool' });
	const dialog = page.getByRole('dialog', { name: 'New delivery tool' });
	const close = dialog.getByRole('button', { name: 'Close' });
	await open.click();
	await expect(dialog).toContainText('I-7 · A faster runner');
	await expect(dialog).toContainText('The new tool runs the same 400 checks.');
	await expect(dialog.getByRole('link', { name: 'Review diff' })).toHaveAttribute(
		'href',
		new RegExp(`/compare/${policy.about.tool}\\.\\.\\.${policy.runner}$`)
	);
	// The hashes are one tap away and complete.
	await expect(dialog.getByText(digest, { exact: true })).toBeHidden();
	await dialog.getByText('Technical details · code a1b2 c3d4').click();
	for (const hash of [digest, policy.policy, policy.base, policy.runner, policy.about.tool])
		await expect(dialog.getByText(hash, { exact: true })).toBeVisible();
	await close.click();
}

// Exercise the real browser passkey prompt against synthetic policy operations only.
export async function reviewPolicy(page: Page) {
	const policy = policyFixture();
	const { id, digest } = policy;
	let failure: 'challenge' | 'lost' | 'receipt' | null = null;
	let signed = false;
	// The board reads what is waiting on its own clock, so only the owner's steps are counted.
	const steps: string[] = [];
	const route = '**/api/op/policy.*';
	await page.route(route, async (r) => {
		const req = r.request();
		const name = req.url().split('.').at(-1)!;
		if (name === 'pending') return r.fulfill({ json: signed ? null : policy });
		steps.push(name);
		if (name === 'challenge') {
			expect(req.postDataJSON()).toEqual({ id, digest });
			return r.fulfill({
				json: {
					digest: failure === 'challenge' ? policy.policy : digest,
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
		if (failure === 'lost') return r.abort();
		signed = !failure;
		await r.fulfill({ json: { receipt: (failure ? 'x' : 'f').repeat(64) } });
	});
	await page.reload();
	await readPolicy(page, policy);
	const open = page.getByRole('button', { name: 'Review new delivery tool' });
	const dialog = page.getByRole('dialog', { name: 'New delivery tool' });
	const sign = dialog.getByRole('button', { name: 'Sign with passkey' });
	const close = dialog.getByRole('button', { name: 'Close' });
	for (failure of ['challenge', 'lost', 'receipt', null] as const) {
		steps.length = 0;
		await open.click();
		await sign.click();
		if (failure) await expect(dialog.getByRole('alert')).toBeVisible();
		else await expect(dialog.getByRole('status')).toContainText('Signed.');
		await expect(sign).toHaveCount(0);
		expect(steps).toEqual(failure === 'challenge' ? ['challenge'] : ['challenge', 'sign']);
		await close.click();
	}
	await expect(open).toHaveCount(0);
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
