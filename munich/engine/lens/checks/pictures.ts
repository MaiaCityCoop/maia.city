// Opens the lens alone in a headless browser, without the city: what its shaders make of pictures
// that are known to the last pixel. Takes seconds, not minutes.
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import type { bench } from './bench';

const installed = '/opt/pw-browsers/chromium';
/** Whether there is a browser to draw with; a machine without one leaves these checks out. */
export const drawable = existsSync(installed) || existsSync(chromium.executablePath());

type Page = { bench: typeof bench };

export async function measured() {
	const built = await Bun.build({
		entrypoints: [new URL('./bench.ts', import.meta.url).pathname],
		target: 'browser'
	});
	if (!built.success) throw new AggregateError(built.logs, 'the bench did not build');
	const script = await built.outputs[0]!.text();
	const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
	const said: string[] = [];
	try {
		const tab = await browser.newPage();
		tab.setDefaultTimeout(150000);
		tab.on('console', (m) => m.type() === 'error' && said.push(m.text().slice(0, 1500)));
		tab.on('pageerror', (e) => said.push(e.message));
		await tab.setContent('<!doctype html><canvas width="64" height="64"></canvas>');
		await tab.addScriptTag({ content: script, type: 'module' });
		await tab.waitForFunction(() => 'bench' in globalThis);
		const numbers = await tab.evaluate(() => {
			const { bench } = globalThis as unknown as Page;
			return {
				broken: bench.broken(),
				line: bench.line(1),
				rain: bench.rain(),
				shine: bench.shine(),
				/** On the raster of the cells, and off it by a third of one. */
				lamps: [bench.lamp(24, 152, 344, 30), bench.lamp(24, 157, 339, 30)]
			};
		});
		return { ...numbers, said };
	} finally {
		await browser.close();
	}
}
