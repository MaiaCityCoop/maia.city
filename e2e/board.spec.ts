import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { discoverOAuthServerInfo } from '@modelcontextprotocol/sdk/client/auth.js';

const LIVE = 'http://localhost:5174'; // local stand-in for the live account system
const LOCAL = 'http://localhost:5173'; // an environment without accounts of its own

/** A browser context with a CDP virtual authenticator, so passkeys work headlessly. */
async function newUser(context: BrowserContext): Promise<Page> {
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
	return page;
}

/** I-71, I-195: everyone signed in sees their role in the pill's account menu. */
async function roleIs(page: Page, role: 'admin' | 'traveler') {
	await page.getByRole('button', { name: /^Account: / }).click();
	await expect(page.getByRole('menu', { name: 'Account' }).locator(`strong.${role}`)).toBeVisible();
	await page.keyboard.press('Escape');
}

async function signUp(page: Page, name: string) {
	await page.goto(LIVE);
	// Visitors land on the waitlist page; joining opens the sign-up.
	await expect(page.getByRole('heading', { name: /We build the world/ })).toBeVisible();
	await page.getByRole('button', { name: 'Join the waitlist' }).click();
	await page.getByPlaceholder('Your name').fill(name);
	await page.getByRole('button', { name: 'Claim my place' }).click();
	await expect(page.getByRole('button', { name: `Account: ${name}` })).toBeVisible();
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
async function liveOp(page: Page, name: string, input: object) {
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
async function reviewPolicy(page: Page) {
	const id = crypto.randomUUID(),
		digest = 'a'.repeat(64);
	const changes = Array.from({ length: 22 }, (_, i) => ({
		name: 'G-' + (i + 1),
		before: i.toString(16).padStart(64, '0'),
		after: null
	}));
	const policy = {
		id,
		digest,
		base: 'b'.repeat(40),
		runner: 'c'.repeat(40),
		policy: 'd'.repeat(64),
		previous: 'e'.repeat(64),
		mode: 'rotate',
		checks: 400,
		changes
	};
	const calls: string[] = [];
	const route = '**/api/op/policy.*';
	await page.route(route, async (r) => {
		const req = r.request();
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
		await r.fulfill({ json: { signed: true } });
	});
	const open = page.getByRole('button', { name: 'Review policy' });
	const dialog = page.getByRole('dialog', { name: 'Verification policy' });
	await open.click();
	await expect(dialog.getByRole('listitem')).toHaveCount(changes.length);
	expect(await dialog.locator('code').allTextContents()).toEqual([
		id,
		policy.base,
		policy.runner,
		policy.previous,
		policy.policy,
		digest,
		...changes.map((c) => c.before)
	]);
	await dialog.getByRole('button', { name: 'Close' }).click();
	expect(calls).toEqual(['pending']);
	await open.click();
	await dialog.getByRole('button', { name: 'Sign policy with passkey' }).click();
	await expect(dialog.getByRole('status')).toContainText('Policy signed');
	await dialog.getByRole('button', { name: 'Close' }).click();
	await open.click();
	await expect(dialog.getByRole('status')).toContainText('No policy');
	await expect(dialog.getByRole('button', { name: 'Sign policy with passkey' })).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Close' }).click();
	expect(calls).toEqual(['pending', 'pending', 'challenge', 'sign', 'pending']);
	await page.unroute(route);
}

const run = Date.now().toString(36);

const mcpInit = (token: string, body: object): RequestInit => ({
	method: 'POST',
	headers: {
		authorization: `Bearer ${token}`,
		'content-type': 'application/json',
		accept: 'application/json, text/event-stream'
	},
	body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...body })
});
const mcpCall = async (url: string, token: string, body: object) =>
	(await fetch(url, mcpInit(token, body))).json();

/**
 * What an MCP client does: discover live from the MCP's resource metadata, register
 * itself, send the user through authorize (login + consent on the live app), and
 * exchange the code for an access token bound to `resource`.
 */
async function agentToken(page: Page, resource: string): Promise<string> {
	const challenge = await fetch(resource, { method: 'POST' });
	const metadataUrl = challenge.headers
		.get('www-authenticate')!
		.match(/resource_metadata="([^"]+)"/)![1];
	const prm = await (await fetch(metadataUrl)).json();
	const as = await (
		await fetch(`${prm.authorization_servers[0]}/.well-known/oauth-authorization-server`)
	).json();

	const redirectUri = 'http://localhost:9/callback';
	const client = await (
		await fetch(as.registration_endpoint, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				client_name: 'E2E Agent',
				redirect_uris: [redirectUri],
				token_endpoint_auth_method: 'none',
				grant_types: ['authorization_code', 'refresh_token'],
				response_types: ['code']
			})
		})
	).json();

	const verifier = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
	const challengeHash = Buffer.from(
		await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
	).toString('base64url');
	const authorize = new URL(as.authorization_endpoint);
	for (const [k, v] of Object.entries({
		response_type: 'code',
		client_id: client.client_id,
		redirect_uri: redirectUri,
		code_challenge: challengeHash,
		code_challenge_method: 'S256',
		state: 'e2e',
		scope: 'openid profile offline_access',
		resource
	}))
		authorize.searchParams.set(k, v);

	// The browser part: login (already signed in → one click), then consent.
	// I-21: nothing serves the callback, so the redirect used to end on chrome-error a moment
	// after the request was seen, and interrupted the test's next page.goto. Answer it here.
	await page.route(`${redirectUri}**`, (r) =>
		r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' })
	);
	const callback = page.waitForRequest((r) => r.url().startsWith(redirectUri), { timeout: 30_000 });
	await page.goto(authorize.href);
	await page.getByRole('button', { name: /^Continue as / }).click();
	await page.getByRole('button', { name: 'Allow' }).click();
	const code = new URL((await callback).url()).searchParams.get('code')!;
	// I-21: nothing serves the callback, so the page ends on chrome-error a moment after the
	// request was seen; a page.goto started before that commits gets interrupted by it. Wait
	// until the failed navigation has landed.
	await expect.poll(() => page.url(), { timeout: 10_000 }).toMatch(/^chrome-error:|localhost:9\//);

	const tokenRes = await (
		await fetch(as.token_endpoint, {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				code,
				redirect_uri: redirectUri,
				client_id: client.client_id,
				code_verifier: verifier,
				resource
			})
		})
	).json();
	if (!tokenRes.access_token) throw new Error(`token exchange failed: ${JSON.stringify(tokenRes)}`);
	return tokenRes.access_token;
}

test('one account system, roles per environment, live board, storage', async ({ browser }) => {
	// --- Accounts (live): first account is admin, the next a traveler
	const alice = await newUser(await browser.newContext());
	await signUp(alice, `Alice-${run}`);
	await roleIs(alice, 'admin');
	// Admins land on the dashboard (I-196: the top bar names it 'Maia City'); its Intents card opens the board
	await expect(alice.getByRole('heading', { name: 'Maia City', level: 1 })).toBeVisible();
	await alice.getByRole('button', { name: 'Open intents' }).click();
	await expect(alice.locator('.column[data-state=idea][data-status=live]')).toBeVisible();
	await reviewPolicy(alice);
	// I-70: Live starts collapsed to a strip with no cards; a click opens it.
	await expect(alice.getByText('Found Maia City')).toHaveCount(0);
	await alice.locator('button.strip').click();
	await expect(alice.getByText('Found Maia City')).toBeVisible(); // seed data

	const bob = await newUser(await browser.newContext());
	await signUp(bob, `Bob-${run}`);
	await roleIs(bob, 'traveler');
	// I-159: a fresh traveler lands on the journey at level 1, and nothing else
	await expect(bob.getByRole('heading', { name: 'Level 1 · Traveler' })).toBeVisible();
	// I-195: the traveler has the nav pill (home, a disabled star, the account) and no other nav.
	await expect(bob.getByRole('navigation')).toHaveCount(1);
	await expect(bob.getByRole('navigation', { name: 'Quick' })).toBeVisible();
	await expect(bob.getByText('Found Maia City')).toHaveCount(0);
	// The UI is read-only: agents (and here the test) write through the ops.
	await expect(alice.locator('input')).toHaveCount(0);

	// --- Intents written through the ops, seen live by both
	const card = `Build the city ${run}`;
	const created = await liveOp(alice, 'intent.create', {
		title: card,
		description: 'A first piece of work',
		goal: '## Goal\n\nShip **it**.\n\n## First principles\n\nOne migration, no fallback.',
		research: 'Why and how.'
	});
	expect(created.status).toBe(200);
	const id = created.body.id;
	await expect(alice.locator('.card', { hasText: card })).toBeVisible();

	// Defined needs research, a goal with first principles, a gate and a todo: refused until all four exist.
	const early = await liveOp(alice, 'intent.move', { intent: id, state: 'defined' });
	expect([early.status, early.body.error]).toEqual([
		400,
		'not_defined: missing a referenced gate, a todo'
	]);
	await liveOp(alice, 'todo.add', { intent: id, title: 'Write the migration' });
	const { body: gate } = await liveOp(alice, 'gate.define', {
		title: 'Migration applies',
		// I-117: a long description, which a row keeps closed until tapped.
		description: `The migration applies on a fresh database. ${'It is checked line by line. '.repeat(20)}`,
		runner: 'test',
		spec: { path: 'gates/migration.test.ts' },
		rule: '== 1',
		strength: 'tested',
		skill: 'Delivery',
		source: { base64: Buffer.from('test').toString('base64') }
	});
	await liveOp(alice, 'intent.require', { intent: id, gate: gate.id });
	await liveOp(alice, 'intent.move', { intent: id, state: 'defined' });
	await expect(alice.locator('section[data-state=working]').getByText(card)).toBeVisible();

	// Local-first (I-18): with live's API unreachable, a reload still paints the board from
	// the rows stored on the last visit, marked as connecting.
	await alice.route('http://localhost:8788/**', (r) => r.abort());
	await alice.goto(`${LIVE}/?v=intents`);
	await expect(alice.locator('section[data-state=working]').getByText(card)).toBeVisible();
	await expect(alice.locator('.column[data-state=idea][data-status=connecting]')).toBeVisible();
	await alice.unroute('http://localhost:8788/**');
	await alice.reload();
	await expect(alice.locator('.column[data-state=idea][data-status=live]')).toBeVisible();

	await liveOp(alice, 'trace.append', {
		intent: id,
		kind: 'decided',
		title: 'Gates stand alone',
		description: 'Many intents share them',
		summary: 'Most rules are **global**.',
		artifacts: [
			{
				kind: 'article',
				title: 'Ref tables',
				url: 'https://www.postgresql.org/docs/current/ddl-constraints.html'
			}
		]
	});
	const { body: blob } = await liveOp(alice, 'blob.put', {
		base64: Buffer.from(`hello from ${run}`).toString('base64'),
		contentType: 'text/plain'
	});
	await liveOp(alice, 'artifact.add', {
		intent: id,
		kind: 'file',
		title: 'plan.txt',
		blob_hash: blob.hash
	});

	// The detail view shows it all, rendered, with nothing to type into
	await alice.getByRole('button', { name: new RegExp(`Open .*${card}`) }).click();
	await expect(alice.getByRole('heading', { name: card })).toBeVisible();
	await expect(alice.locator('strong', { hasText: 'it' })).toBeVisible(); // Markdown
	await expect(alice.getByText('Write the migration')).toBeVisible();
	const record = alice.locator('.trace .item', { hasText: 'Gates stand alone' });
	await record.getByRole('button').click();
	await expect(record.locator('strong', { hasText: 'global' })).toBeVisible(); // summary
	await expect(record.getByRole('link', { name: /Ref tables/ })).toHaveAttribute(
		'href',
		'https://www.postgresql.org/docs/current/ddl-constraints.html'
	);
	await expect(alice.getByText('idea -> defined')).toBeVisible();
	await expect(alice.locator('input, textarea, select')).toHaveCount(0);
	const popup = alice.waitForEvent('popup');
	await alice.getByRole('button', { name: 'Open plan.txt' }).click();
	const file = await popup;
	await file.waitForLoadState();
	expect(await file.content()).toContain(`hello from ${run}`);
	await file.close();

	// --- Artifact library: blobs and links alike, admins only
	await alice.getByRole('button', { name: 'Home' }).click();
	await alice.getByRole('button', { name: 'Open artifacts' }).click();
	await alice.getByRole('button', { name: /^Files/ }).click();
	await alice.locator('.grid .card', { hasText: 'plan.txt' }).click();
	await expect(alice.locator('pre', { hasText: `hello from ${run}` })).toBeVisible();
	await expect(alice.getByRole('button', { name: new RegExp(card) })).toBeVisible();
	await alice.getByRole('button', { name: new RegExp(card) }).click();
	await expect(alice.getByRole('heading', { name: card })).toBeVisible();

	// --- Gate viewer (I-17), now Skills (I-69): gates by Skill; a gate shows its source and who needs it
	await alice.getByRole('button', { name: 'Home' }).click();
	await alice.getByRole('button', { name: 'Open skills' }).click();
	await expect(alice.getByRole('heading', { name: 'Skills', level: 1 })).toBeVisible();
	// I-84: a grid of Skills; opening one lists its gates, with a way back.
	await alice.getByRole('button', { name: 'Open Delivery' }).click();
	await expect(alice.getByRole('heading', { name: 'Delivery', level: 1 })).toBeVisible();
	await alice.getByRole('button', { name: 'Back to Skills' }).click();
	await alice.getByRole('button', { name: 'Open Delivery' }).click();
	// I-117: a row is its title, status and numbers; the description opens on tap.
	const row = alice.locator('.list .gate-row', { hasText: 'Migration applies' });
	await expect(row.locator('.desc')).toBeHidden();
	await row.locator('summary').click();
	await expect(row.locator('.desc')).toBeVisible();
	await row.getByRole('button', { name: 'Open Migration applies' }).click();
	await expect(alice.getByRole('heading', { name: 'Migration applies' })).toBeVisible();
	await expect(alice.locator('pre', { hasText: 'test' })).toBeVisible();
	await expect(alice.getByRole('button', { name: new RegExp(card) })).toBeVisible();
	await expect(alice.locator('input, textarea, select')).toHaveCount(0);

	// --- Traveler can neither read nor write intents and artifacts, even calling the API directly
	const statuses = await bob.evaluate(async () => {
		const AUTH = 'http://localhost:8788';
		const jar = JSON.parse(localStorage.getItem(`maia-auth:${AUTH}`) ?? '{}');
		const cookies = Object.entries(jar)
			.map(([k, v]) => `${k}=${v}`)
			.join('; ');
		const { token } = await (
			await fetch(`${AUTH}/api/auth/token`, { headers: { 'x-auth-cookies': cookies } })
		).json();
		const call = async (op: string, input: object) =>
			(
				await fetch(`${AUTH}/api/op/${op}`, {
					method: 'POST',
					headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
					body: JSON.stringify(input)
				})
			).status;
		return [
			await call('intent.create', { title: 'sneaky' }),
			await call('intent.list', {}),
			await call('intent.live', {}),
			await call('artifact.library', {})
		];
	});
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

	// --- An agent signs in the way Claude does (OAuth + PKCE, approved with Alice's passkey
	// session on the live app), then adds an intent through the localhost MCP; it shows up live.
	const agentCard = `Planted by an agent ${run}`;
	const token = await agentToken(alice, 'http://localhost:8787/mcp');
	const result = await mcpCall('http://localhost:8787/mcp', token, {
		method: 'tools/call',
		params: {
			name: 'execute',
			arguments: { calls: [{ op: 'intent.create', input: { title: agentCard } }] }
		}
	});
	expect(result.result.isError).toBeFalsy();
	await alice.goto(`${LOCAL}/?v=intents`);
	await expect(alice.getByText(agentCard)).toBeVisible();

	// The official MCP client library (what Claude Code builds on) discovers live too.
	const info = await discoverOAuthServerInfo('http://localhost:8787/mcp');
	expect(info.authorizationServerUrl).toBe('http://localhost:8788');
	expect(info.authorizationServerMetadata?.registration_endpoint).toContain('/oauth2/register');

	// Without a token the MCP points the client at live's sign-in (RFC 9728).
	const unauth = await fetch('http://localhost:8787/mcp', { method: 'POST' });
	expect(unauth.status).toBe(401);
	expect(unauth.headers.get('www-authenticate')).toContain('oauth-protected-resource');
	// A token for one environment's MCP is refused by another.
	expect((await fetch('http://localhost:8788/mcp', mcpInit(token, {}))).status).toBe(401);

	// Bob is a traveler on live: his agent gets a token, but the MCP refuses him (admins only).
	const bobToken = await agentToken(bob, 'http://localhost:8788/mcp');
	expect((await fetch('http://localhost:8788/mcp', mcpInit(bobToken, {}))).status).toBe(403);

	// --- I-30: the nav pill's star opens the avenMAIA chat (admins); without a model key
	// (everything but live) she says so instead of answering.
	await alice.goto(`${LIVE}/`);
	await alice.getByRole('button', { name: 'Talk to avenMAIA' }).click();
	const chat = alice.getByRole('dialog', { name: 'avenMAIA' });
	await expect(chat).toBeVisible();
	await chat.getByRole('textbox', { name: 'Message avenMAIA' }).fill('Which intents are ready?');
	await chat.getByRole('button', { name: 'Send' }).click();
	await expect(chat.getByRole('alert')).toContainText('not connected in this environment');
	await chat.getByRole('button', { name: 'Close' }).click();
	await expect(chat).toHaveCount(0);

	// --- I-104: no view pans sideways on a phone, scrolled to the top or the bottom; the intent
	// page shows its progress as a line, like the cards.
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
	// I-118: long unbroken words, paths and code in every card of the intent page.
	const long = 'mods/maia/hooks/a-very-long-path-without-any-break/' + 'x'.repeat(120) + '.ts';
	await liveOp(alice, 'intent.update', {
		intent: id,
		goal: `## Goal\n\nShip ${long} now.\n\n\`\`\`\n${long} ${long}\n\`\`\`\n\n## First principles\n\nOne migration.\n\n## Touches\nsrc/lib/IntentDetail.svelte\nsrc/routes/+layout.svelte`,
		research: `Read ${long} and \`${long}\`. ${'Long research. '.repeat(60)}`
	});
	await liveOp(alice, 'trace.append', { intent: id, kind: 'note', title: `Checked ${long}` });
	/** Nothing on the page reaches past the right edge (clipping would hide it from scrollWidth). */
	const fits = async (where: string) => {
		const over = await alice.evaluate(() =>
			[...document.querySelectorAll('main *')]
				.filter((el) => !el.closest('pre, nav, .board, .stepper'))
				.map((el) => ({ el, r: el.getBoundingClientRect() }))
				.filter(({ r }) => r.width > 0 && r.right > innerWidth + 0.5)
				.map(({ el, r }) => `${el.tagName.toLowerCase()}.${el.className} ${Math.round(r.right)}`)
				.slice(0, 5)
		);
		expect(over, where).toEqual([]);
	};
	// One page load, then the app's own navigation: every reload asks live for the session, and
	// live's sign-in rate limit is one shared bucket in this test.
	// I-154: no tab bar; every app opens from its Dashboard card, and the pill's home button leads back.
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
	for (const app of ['intents', 'artifacts', 'skills', 'members']) {
		await open(app);
		await expect(alice.getByRole('button', { name: `Open ${app}` })).toHaveCount(0);
		await expect(alice.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
		await noSideways(app);
	}
	// I-127: the Stories board fits the phone too; its columns scroll inside their own box.
	await open('stories');
	await noSideways('Stories');
	// I-117: at 390 px a Skill's gate list is compact: one short row per gate, its description
	// closed, and a trend never drawn over the text or the status beside it.
	await open('skills');
	await alice.getByRole('button', { name: 'Open Delivery' }).click();
	const rows = alice.locator('.list .gate-row');
	await expect(rows.first()).toBeVisible();
	await expect(alice.locator('.list .gate-row .desc').first()).toBeHidden();
	for (const box of await rows.locator('summary').all())
		expect((await box.boundingBox())!.height).toBeLessThan(110);
	const overlaps = await alice.evaluate(() =>
		[...document.querySelectorAll('.gate-row summary')].flatMap((s) => {
			const trend = s.querySelector('.trend-box')?.getBoundingClientRect();
			if (!trend) return [];
			return [...s.querySelectorAll('.title, .status, .numbers')]
				.map((t) => t.getBoundingClientRect())
				.filter(
					(r) =>
						r.left < trend.right &&
						trend.left < r.right &&
						r.top < trend.bottom &&
						trend.top < r.bottom
				)
				.map(() => s.textContent);
		})
	);
	expect(overlaps).toEqual([]);
	await noSideways('a Skill');
	await open('intents');
	await alice.locator('.card', { hasText: card }).click();
	await expect(alice.locator('.hero [role=progressbar]')).toBeVisible();
	await expect(alice.locator('.ring')).toHaveCount(0);
	await noSideways('intent page');
	await expect(alice.getByText('src/routes/+layout.svelte')).toBeVisible();
	for (const width of [390, 320]) {
		await alice.setViewportSize({ width, height: 844 });
		await alice
			.getByRole('button', { name: 'Read all' })
			.first()
			.click({ timeout: 1000 })
			.catch(() => {});
		await fits(`intent page at ${width}`);
	}
	await alice.setViewportSize({ width: 390, height: 844 });
	// Touches: one file per line (the second file starts below the first).
	const tops = await alice.evaluate(
		(names) => {
			const walker = document.createTreeWalker(
				document.querySelector('main')!,
				NodeFilter.SHOW_TEXT
			);
			const top = (name: string) => {
				for (let n = walker.nextNode(); n; n = walker.nextNode()) {
					const at = n.textContent!.indexOf(name);
					if (at < 0) continue;
					const range = document.createRange();
					range.setStart(n, at);
					range.setEnd(n, at + name.length);
					return range.getBoundingClientRect().top;
				}
				return NaN;
			};
			return names.map(top);
		},
		['src/lib/IntentDetail.svelte', 'src/routes/+layout.svelte']
	);
	expect(tops[1]).toBeGreaterThan(tops[0]);
	// --- I-119: the back button sits at the bottom left, as tall as the nav pill and level with
	// it, and never covers it, down to a 320 px screen (the back button at 320).
	const back = alice.getByRole('button', { name: 'Back to Intents' });
	for (const width of [390, 320]) {
		await alice.setViewportSize({ width, height: 844 });
		const b = (await back.boundingBox())!;
		const pill = (await alice.getByRole('navigation', { name: 'Quick' }).boundingBox())!;
		expect(b.x).toBeLessThanOrEqual(12);
		expect(844 - (b.y + b.height)).toBeLessThanOrEqual(12);
		expect(Math.abs(b.height - pill.height)).toBeLessThanOrEqual(1);
		expect(Math.abs(b.y - pill.y)).toBeLessThanOrEqual(1);
		expect(b.x + b.width).toBeLessThan(pill.x);
	}
	await alice.setViewportSize({ width: 390, height: 844 });
	// I-196: on a phone the gates are in the right aside, a drawer opened from the bottom bar.
	await alice.getByRole('button', { name: 'Details', exact: true }).click();
	// Skill groups start collapsed (I-87) and a fresh read may redraw them: open, then click.
	await expect(async () => {
		await alice
			.locator('details.skill')
			.first()
			.evaluate((d) => ((d as HTMLDetailsElement).open = true));
		// I-117: the gate's row is a GateRow too: open it, then its Open button.
		await alice
			.locator('details.skill details.gate-row', { hasText: 'Migration applies' })
			.first()
			.evaluate((d) => ((d as HTMLDetailsElement).open = true));
		await alice
			.getByRole('button', { name: /Migration applies/ })
			.first()
			.click({ timeout: 2000 });
	}).toPass({ timeout: 15_000 });
	await expect(alice).toHaveURL(/[?&]g=/);
	await noSideways('gate page');
	// --- I-316: fields never zoom. iOS Safari zooms into a focused field under 16px and stays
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

	// --- Archive, sign out, sign back in with the stored passkey (live)
	await alice.goto(`${LIVE}/?v=intents`);
	await expect(alice.locator('.card', { hasText: card })).toBeVisible();
	await liveOp(alice, 'intent.move', { intent: id, state: 'archived' });
	await expect(alice.locator('.card', { hasText: card })).toHaveCount(0);
	// I-71: the account lives in the pill: its menu shows who you are and signs you out; it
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
	await alice.getByRole('button', { name: 'Sign in', exact: true }).click();
	await alice.getByRole('button', { name: 'Sign in with this device' }).click();
	await account.click();
	await expect(alice.getByRole('menu', { name: 'Account' }).locator('strong.admin')).toBeVisible();
});
