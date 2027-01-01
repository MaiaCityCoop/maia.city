import { test, expect } from '@playwright/test';
import { LIVE, signUp, roleIs, liveOp, checkEnvironments } from './accounts';
import { checkDataStates } from './data-states';
import { checkMcp } from './mcp';
import { checkWalked } from './walked';

const run = Date.now().toString(36);

test('one account system, roles per environment, artifacts, storage', async ({ browser }) => {
	// --- Accounts (live): first account is admin, the next a traveler
	const alice = await signUp(browser, `Alice-${run}`);
	await roleIs(alice, 'admin');
	// Admins land on the dashboard (the top bar names it 'Maia City').
	await expect(alice.getByRole('heading', { name: 'Maia City', level: 1 })).toBeVisible();

	const bob = await signUp(browser, `Bob-${run}`);
	await roleIs(bob, 'traveler');
	// A traveler's home is a welcome, with the nav pill (home, a disabled star, the account).
	await expect(bob.getByRole('heading', { name: /^Welcome, Bob-/ })).toBeVisible();
	await expect(bob.getByRole('navigation', { name: 'Quick' })).toBeVisible();

	// --- A stored file, written through the ops the way an agent writes
	const { body: blob } = await liveOp(alice, 'blob.put', {
		base64: Buffer.from(`hello from ${run}`).toString('base64'),
		contentType: 'text/plain'
	});
	const added = await liveOp(alice, 'artifact.add', {
		kind: 'file',
		title: 'plan.txt',
		blob_hash: blob.hash
	});
	expect(added.status).toBe(200);

	// --- Artifact library: blobs and links alike, admins only
	await alice.getByRole('button', { name: 'Open artifacts' }).click();
	// Everything stored, by type; a shelf opens on its files.
	await alice
		.locator('.card')
		.getByRole('button', { name: /^Documents/ })
		.click();
	await alice.getByRole('button', { name: 'plan.txt', exact: true }).click();
	await expect(alice.locator('pre', { hasText: `hello from ${run}` })).toBeVisible();
	await expect(alice.locator('input, textarea, select')).toHaveCount(0);

	await checkEnvironments(alice, bob, run);
	await checkMcp(alice, bob);

	// --- The nav pill's star opens the avenMAIA chat (admins); without a model key
	// (everything but live) she says so instead of answering.
	await alice.goto(`${LIVE}/`);
	await alice.getByRole('button', { name: 'Talk to avenMAIA' }).click();
	const chat = alice.getByRole('dialog', { name: 'avenMAIA' });
	await expect(chat).toBeVisible();
	await chat.getByRole('textbox', { name: 'Message avenMAIA' }).fill('What do you remember?');
	await chat.getByRole('button', { name: 'Send' }).click();
	await expect(chat.getByRole('alert')).toContainText('not connected in this environment');
	await chat.getByRole('button', { name: 'Close' }).click();
	await expect(chat).toHaveCount(0);
	await checkWalked(alice);

	// --- No view pans sideways on a phone, scrolled to the top or the bottom.
	await alice.setViewportSize({ width: 390, height: 844 });
	/** The page is no wider than the screen, at the top and scrolled to the bottom. */
	const noSideways = async (path: string) => {
		for (const y of [0, 100_000]) {
			await alice.evaluate((top) => scrollTo(0, top), y);
			const w = await alice.evaluate(() => ({
				doc: document.documentElement.scrollWidth,
				body: document.body.scrollWidth,
				view: innerWidth
			}));
			expect(Math.max(w.doc, w.body), `${path} at y=${y}`).toBeLessThanOrEqual(w.view);
		}
	};
	// One page load, then the app's own navigation: every reload asks live for the session, and
	// live's sign-in rate limit is one shared bucket in this test.
	// No tab bar; every app opens from its Dashboard card, and the pill's home button leads back.
	const home = alice
		.getByRole('navigation', { name: 'Quick' })
		.getByRole('button', { name: 'Home' });
	const open = async (app: string) => {
		await home.click();
		await alice.getByRole('button', { name: `Open ${app}` }).click();
	};
	await alice.goto(`${LIVE}/`);
	await expect(alice.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
	await noSideways('Dashboard');
	for (const app of ['artifacts', 'members', 'playground', 'library', 'timelines']) {
		await open(app);
		await expect(alice.getByRole('button', { name: `Open ${app}` })).toHaveCount(0);
		await expect(alice.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
		await noSideways(app);
	}
	// The Stories board fits the phone too; its columns scroll inside their own box.
	await open('stories');
	await noSideways('Stories');
	await open('artifacts');
	// At phone width the list of shelves sits behind the menu; their cards lead to the files.
	await noSideways('artifact shelves');
	await alice
		.locator('.card')
		.getByRole('button', { name: /^Documents/ })
		.click();
	await alice.getByRole('button', { name: 'plan.txt', exact: true }).click();
	await expect(alice.locator('pre', { hasText: `hello from ${run}` })).toBeVisible();
	await noSideways('artifact page');
	// --- The back button sits right beside the nav pill, as tall as it and level with
	// it, and never covers it, down to a 320 px screen (the back button at 320).
	const back = alice.getByRole('button', { name: 'Back to Artifacts' });
	for (const width of [390, 320]) {
		await alice.setViewportSize({ width, height: 844 });
		const b = (await back.boundingBox())!;
		const pill = (await alice.getByRole('navigation', { name: 'Quick' }).boundingBox())!;
		expect(pill.x - (b.x + b.width)).toBeLessThanOrEqual(24);
		expect(844 - (b.y + b.height)).toBeLessThanOrEqual(16);
		expect(Math.abs(b.height - pill.height)).toBeLessThanOrEqual(1);
		expect(Math.abs(b.y - pill.y)).toBeLessThanOrEqual(1);
		expect(b.x + b.width).toBeLessThan(pill.x);
	}
	await alice.setViewportSize({ width: 390, height: 844 });
	// --- Fields never zoom. iOS Safari zooms into a focused field under 16px and stays
	// zoomed; every field is 16px or more, and focusing the profile's name field leaves the bottom
	// bar inside the screen.
	await alice.goto(`${LIVE}/?v=profile`);
	await alice.getByRole('button', { name: 'Change name' }).click();
	const nameField = alice.getByLabel('Your name');
	await nameField.focus();
	const fieldPx = await nameField.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
	expect(fieldPx).toBeGreaterThanOrEqual(16);
	const quick = (await alice.getByRole('navigation', { name: 'Quick' }).boundingBox())!;
	expect(quick.y).toBeGreaterThanOrEqual(0);
	expect(quick.y + quick.height).toBeLessThanOrEqual(844);
	for (const path of ['/site-notice/', '/privacy-policy/']) {
		await alice.goto(`${LIVE}${path}`);
		await expect(alice.locator('h1').first()).toBeVisible();
		await noSideways(path);
	}
	await alice.setViewportSize({ width: 1280, height: 800 });

	// --- Sign out, sign back in with the stored passkey (live)
	await alice.goto(`${LIVE}/`);
	// The account lives in the pill: its menu shows who you are and signs you out; it
	// stays on screen at desktop and phone widths, and Escape or a click outside closes it.
	const account = alice.getByRole('button', { name: /^Account: / });
	await expect(alice.locator('header .who')).toHaveCount(0);
	await expect(alice.locator('header').getByRole('button', { name: 'Sign out' })).toHaveCount(0);
	for (const size of [
		{ width: 1280, height: 800 },
		{ width: 360, height: 740 }
	]) {
		await alice.setViewportSize(size);
		await account.click();
		const menu = alice.getByRole('menu', { name: 'Account' });
		await expect(menu.locator('strong.admin')).toBeVisible();
		const box = (await menu.boundingBox())!;
		const btn = (await account.boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(size.width);
		expect(box.y + box.height).toBeLessThanOrEqual(btn.y);
		await alice.keyboard.press('Escape');
		await expect(menu).toHaveCount(0);
		await account.click();
		await alice.mouse.click(5, 5);
		await expect(menu).toHaveCount(0);
	}
	await alice.setViewportSize({ width: 1280, height: 800 });
	await account.click();
	await alice.getByRole('menuitem', { name: 'Sign out' }).click();
	await alice.getByRole('button', { name: 'Sign up or sign in' }).click();
	await alice.getByRole('button', { name: 'Sign in with this device' }).click();
	await account.click();
	await expect(alice.getByRole('menu', { name: 'Account' }).locator('strong.admin')).toBeVisible();
	await checkDataStates(alice);
});
