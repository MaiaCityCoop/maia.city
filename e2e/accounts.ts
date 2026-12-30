import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

export const LIVE = 'http://localhost:5174'; // local stand-in for the live account system
export const LOCAL = 'http://localhost:5173'; // an environment without accounts of its own

/** A browser context with a CDP virtual authenticator, so passkeys work headlessly. `on` is the
 * machine they sit at: a computer unless it says otherwise. */
export async function signUp(
	browser: Browser,
	name: string,
	on: BrowserContextOptions = {}
): Promise<Page> {
	const context = await browser.newContext(on);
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
	// Visitors land on the league; nominating begins with an account.
	await expect(page.getByRole('heading', { name: 'Solarpunk League' })).toBeVisible();
	await page.getByRole('link', { name: 'Nominate a startup' }).first().click();
	await page.getByLabel('What shall we call you?').fill(name);
	await page.getByRole('button', { name: 'Create my key' }).click();
	// The email is the second half of signing up; home is one tap away from it.
	await expect(page.getByLabel(/^Where can we write to you/)).toBeVisible();
	await standsAboveThePill(page);
	await page.getByRole('button', { name: 'Home' }).click();
	await expect(page.getByRole('button', { name: `Account: ${name}` })).toBeVisible();
	return page;
}

/** The nomination stands at the bottom of the screen, in the middle, right above the nav pill. */
async function standsAboveThePill(page: Page) {
	const pill = (await page.getByRole('navigation', { name: 'Quick' }).boundingBox())!;
	const card = (await page.locator('section > .glass').boundingBox())!;
	const above = pill.y - (card.y + card.height);
	expect(above).toBeGreaterThanOrEqual(8);
	expect(above).toBeLessThanOrEqual(64);
	expect(Math.abs(card.x + card.width / 2 - (pill.x + pill.width / 2))).toBeLessThanOrEqual(8);
}

/** Everyone signed in sees their role in the pill's account menu. */
export async function roleIs(page: Page, role: 'admin' | 'traveler') {
	await page.getByRole('button', { name: /^Account: / }).click();
	await expect(page.getByRole('menu', { name: 'Account' }).locator(`strong.${role}`)).toBeVisible();
	await page.keyboard.press('Escape');
}

/** Localhost has no passkeys: it borrows the live session through the hand-off. */
async function handoff(page: Page) {
	await page.goto(LOCAL);
	await page.getByRole('link', { name: 'Sign in' }).click();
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

export async function checkEnvironments(alice: Page, bob: Page, run: string) {
	// A traveler can neither read nor write artifacts, members or the dashboard through the API.
	const statuses = [
		(await liveOp(bob, 'artifact.add', { kind: 'other', title: 'sneaky', url: 'https://x.org/' }))
			.status,
		(await liveOp(bob, 'artifact.library', {})).status,
		(await liveOp(bob, 'members.list', {})).status,
		(await liveOp(bob, 'dashboard.summary', {})).status
	];
	expect(statuses).toEqual([403, 403, 403, 403]);

	// --- Localhost environment: same accounts via hand-off, roles mirror live
	await handoff(alice);
	// The environment's name is in the account menu, not a badge in the top bar.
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
