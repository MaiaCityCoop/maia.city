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
		// The game is parked with the stages after traveler: its address leads home.
		['league.nominations', 'nominations', 'Loading…']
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
}
