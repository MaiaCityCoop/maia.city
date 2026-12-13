import { expect, type Page } from '@playwright/test';
import { LIVE } from './accounts';

// Run last, on the signed-in admin page. Withhold the first answer, then
// fail it. A failure cannot be reported as a successful empty result.
export async function checkDataStates(page: Page) {
	for (const [op, path, title] of [
		['dashboard.summary', 'home', 'Loading dashboard figures…'],
		['stories.stories', 'stories', 'Loading stories…'],
		['stories.story', 'stories&c=one', 'Loading…'],
		['artifact.get', 'artifacts&r=one', 'Loading artifact…'],
		['game.hello', 'game', 'Loading…'],
		['brain.list', 'brain&k=questions', 'Loading…']
	]) {
		const route = `**/api/op/${op}`;
		let release!: () => void;
		const wait = new Promise<void>((resolve) => {
			release = resolve;
		});
		await page.route(route, async (r) => {
			if (r.request().method() === 'OPTIONS') return r.continue();
			await wait;
			return r.fulfill({ status: 503, json: { error: 'unavailable' } });
		});
		await page.goto(`${LIVE}/?v=${path}`);
		await expect(page.getByRole('status').filter({ hasText: title })).toBeVisible();
		await expect(page.getByText('No stories yet.')).toHaveCount(0);
		await expect(page.getByText('Nothing here yet.')).toHaveCount(0);
		if (path === 'home' || path === 'stories')
			await expect(page.locator(path === 'home' ? '.strip .n' : '.board .n').first()).toHaveText(
				'—'
			);
		release();
		await expect(page.getByRole('alert').first()).toBeVisible();
		await expect(page.getByRole('status').filter({ hasText: title })).toHaveCount(0);
		await expect(page.getByText('No stories yet.')).toHaveCount(0);
		await expect(page.getByText('Nothing here yet.')).toHaveCount(0);
		await page.unroute(route);
	}
	await page.route('**/api/op/stories.stories', (r) => r.fulfill({ json: { stories: [] } }));
	await page.goto(`${LIVE}/?v=stories`);
	await expect(page.getByText('No stories yet.')).toBeVisible();
	await page.route('**/api/op/brain.list', (r) => {
		const last = !!r.request().postDataJSON().cursor;
		return r.fulfill({
			json: {
				items: [
					{
						id: last ? '2' : '1',
						text: last ? 'question B' : 'question A',
						created_at: new Date().toISOString(),
						person: 'Ada'
					}
				],
				next: last ? null : 'page2'
			}
		});
	});
	await page.goto(`${LIVE}/?v=brain&k=questions`);
	await expect(page.getByText('question A')).toBeVisible();
	await page.getByRole('button', { name: 'More', exact: true }).click();
	await expect(page.getByText('question B')).toBeVisible();
	await expect(page.getByText('question A')).toBeVisible();
	await expect(page.getByRole('button', { name: 'More', exact: true })).toHaveCount(0);
}
