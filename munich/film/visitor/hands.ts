// What every tour of a visitor (visit.ts) needs: to see that the picture moves, to read where one is
// from the page's address, and to push a slider.
import type { Page } from 'playwright';

export type Visit = {
	tab: Page;
	home: string;
	/** What the browser complained about. */
	errors: string[];
	/** Milliseconds from the call to the first picture. */
	open: (path?: string) => Promise<number>;
	check: (what: string, fine: boolean, more?: unknown) => void;
	picture: (name: string) => Promise<void>;
};
export type Tour = (visit: Visit) => Promise<void>;

export const meter = (tab: Page) => tab.textContent('.munich-meter');
/** Waits until the numbers have changed: frames are being drawn. */
export async function draws(tab: Page): Promise<boolean> {
	const start = (await tab.evaluate(() => location.hash)) + (await meter(tab));
	await tab.waitForFunction(
		(was) => location.hash + document.querySelector('.munich-meter')?.textContent !== was,
		start,
		{ timeout: 90_000 }
	);
	return true;
}
export const told = (tab: Page, key: string) =>
	tab.evaluate((k) => new URLSearchParams(location.hash.slice(1)).get(k), key);
export const slide = (tab: Page, name: string, to: number) =>
	tab.evaluate(
		([id, value]) => {
			const input = document.querySelector<HTMLInputElement>(`#munich-${id}`)!;
			input.value = String(value);
			input.dispatchEvent(new Event('input'));
		},
		[name, to] as const
	);
/** Waits until the address says so. */
export const until = (tab: Page, part: string) =>
	tab.waitForFunction((p) => location.hash.includes(p), part, { timeout: 90_000 });
