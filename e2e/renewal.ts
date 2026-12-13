import { expect, type Page } from '@playwright/test';
import { LIVE } from './accounts';

// Stage a deploying board on the local stand-in. Only the virtual passkey and receipt read are real.
export async function checkRenewal(page: Page) {
	const intent = {
		id: crypto.randomUUID(),
		name: 'I-439',
		title: 'Review',
		base: 'ab'.repeat(20),
		head: 'bc'.repeat(20),
		gates: []
	};
	const release = {
		id: crypto.randomUUID(),
		name: 'S-14',
		snapshot: '14',
		digest: 'ab'.repeat(32),
		candidate: 'bc'.repeat(20),
		artifact: 'cd'.repeat(32),
		stage: { run_id: '12345', evidence: 'de'.repeat(32) },
		supersedes: 'fe'.repeat(32),
		approvals: ['aa'.repeat(32)],
		intents: [intent]
	};
	const rows = [
		{
			...intent,
			seq: 439,
			state: 'shipping',
			phase: 'deploying',
			verified_snapshot: '14',
			updated_at: new Date().toISOString()
		}
	];
	const stream = { kind: 'stream', url: `${LIVE}/fake-board`, expiresAt: Date.now() + 999999 };
	await page.route('**/api/op/app.boot', async (r) => {
		const response = await r.fetch(),
			json = await response.json();
		json.live['intent.live'] = stream;
		return r.fulfill({ response, json });
	});
	await page.route('**/api/op/intent.live', (r) => r.fulfill({ json: stream }));
	await page.route('**/fake-board', (r) =>
		r.fulfill({
			contentType: 'text/event-stream',
			body: `data: ${JSON.stringify({ xmax: '1', rows })}\n\n`
		})
	);
	let mode = 'missing',
		sent = 0;
	await page.route('**/api/op/release.*', async (r) => {
		const op = r.request().url().split('.').at(-1),
			input = r.request().postDataJSON();
		if (op === 'pending') {
			const review = mode === 'missing' ? { ...release, approvals: [] } : release;
			return r.fulfill({
				contentType: 'application/json',
				body: JSON.stringify(input.renew ? review : null)
			});
		}
		expect(input.release).toBe(release.id);
		expect(input.renew).toBe(true);
		if (op === 'challenge') {
			expect(input.digest).toBe(release.digest);
			if (mode === 'stale') {
				// The next board stream refreshes the proposal during the passkey ceremony.
				rows.push({ ...rows[0], id: crypto.randomUUID(), seq: 440, phase: 'ready to sign' });
				release.digest = 'ae'.repeat(32);
				await expect(
					page.locator('.sign-row').getByText(release.digest, { exact: true })
				).toBeVisible();
			}
			return r.fulfill({
				json: {
					challenge: Buffer.alloc(32, 7).toString('base64url'),
					rpId: 'localhost',
					userVerification: 'required'
				}
			});
		}
		expect(op).toBe('sign');
		expect(input.response.response.signature).toBeTruthy();
		sent++;
		return r.abort('failed');
	});
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto(`${LIVE}/?v=intents`);
	const row = page.locator('.sign-row'),
		alert = row.getByRole('alert');
	const button = (name: string) => row.getByRole('button', { name, exact: true });
	const check = button('Check renewed approvals'),
		back = button('Back to proposals'),
		renew = button('Renew consent');
	await check.click();
	await expect(alert).toContainText('incomplete');
	await expect(renew).toHaveCount(0);
	await back.click();
	mode = 'stale';
	await check.click();
	for (const h of [release.artifact, release.supersedes, release.approvals[0]])
		await expect(row.getByText(h, { exact: true })).toBeVisible();
	await renew.click();
	await expect(alert).toContainText('review changed');
	expect(sent).toBe(0);
	await back.click();
	mode = 'lost';
	await check.click();
	await renew.click();
	await expect(alert).toContainText('Do not retry');
	await expect(renew).toBeDisabled();
	const link = row.getByRole('link', { name: 'Check the receipt' });
	const url = `http://localhost:8788/release/${release.candidate}`;
	await expect(link).toHaveAttribute('href', url);
	const receipt = await page.request.get(url);
	expect(receipt.status()).toBe(200);
	expect(await receipt.json()).toEqual({});
	await back.click();
	await check.click();
	await expect(renew).toBeDisabled();
	expect(sent).toBe(1);
}
