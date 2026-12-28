// How much memory the page takes at its worst: opens the finished page as an iPhone and weighs the
// processes that belong to it four times a second, while the city is built and for a while after.
// The city is drawn in software here, so what lies on the card lies in main memory and is counted.
//
//   bun munich/film/weight/peak.ts [page:<folder>] [stays:<seconds>] [at:<address after the page>]
//       [shot:<file.jpg>]
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { buildPage } from '../../page/build';

const EVERY = 250;
const PATIENCE = 900_000;
const IPHONE = {
	...{ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 },
	...{ hasTouch: true, isMobile: true }
};

type Kind = 'renderer' | 'gpu-process';
/** Bytes at one moment: what the page's process holds, and what the one that draws holds. */
export type Moment = { at: number; page: number; card: number };
export type Weighed = { name: string; page: number; card: number; most: number };

/** The heaviest moment of each step; a step lasts until the next one begins. */
export function bySteps(moments: Moment[], steps: { at: number; name: string }[]): Weighed[] {
	return steps.map(({ at, name }, i) => {
		const until = steps[i + 1]?.at ?? Number.POSITIVE_INFINITY;
		const within = moments.filter((m) => m.at >= at && m.at < until);
		const all = within.map((m) => m.page + m.card);
		const top = within[all.indexOf(Math.max(...all))] ?? { page: 0, card: 0 };
		return { name, page: top.page, card: top.card, most: top.page + top.card };
	});
}

const read = (path: string): string => {
	try {
		return readFileSync(path, 'utf8');
	} catch {
		return ''; // The process has gone in the meantime.
	}
};

/** All processes under this one, by what they do for the browser. */
function family(root: number): Map<number, Kind> {
	const parents = new Map<number, number>();
	for (const name of readdirSync('/proc'))
		if (/^\d+$/.test(name)) {
			const parent = /^PPid:\s+(\d+)/m.exec(read(`/proc/${name}/status`))?.[1];
			if (parent) parents.set(Number(name), Number(parent));
		}
	const found = new Map<number, Kind>();
	for (const pid of parents.keys()) {
		let up: number | undefined = pid;
		while (up && up !== root) up = parents.get(up);
		const kind = /--type=(renderer|gpu-process)/.exec(read(`/proc/${pid}/cmdline`))?.[1];
		if (up === root && kind) found.set(pid, kind as Kind);
	}
	return found;
}

/** Its own memory and its share of what it has in common with others; no program code. */
function resident(pid: number): number {
	const says = read(`/proc/${pid}/smaps_rollup`);
	const of = (line: string) =>
		1024 * Number(new RegExp(`^${line}:\\s+(\\d+)`, 'm').exec(says)?.[1] ?? 0);
	return of('Pss_Anon') + of('Pss_Shmem');
}

function weigh(root: number): Moment {
	const now: Moment = { at: Date.now(), page: 0, card: 0 };
	for (const [pid, kind] of family(root))
		now[kind === 'renderer' ? 'page' : 'card'] += resident(pid);
	return now;
}

const serve = (folder: string) =>
	Bun.serve({
		port: 0,
		idleTimeout: 255,
		async fetch(req) {
			const path = new URL(req.url).pathname;
			if (path === '/blank') return new Response('<canvas></canvas>', { headers: HTML });
			const file = Bun.file(join(folder, path === '/' ? 'index.html' : path));
			return (await file.exists()) ? new Response(file) : new Response('', { status: 404 });
		}
	});
const HTML = { 'content-type': 'text/html' };

/** Tells the console when the line on the page changes, with the time at which it did. */
const listen = () => {
	let was = '';
	const look = () => {
		const line = document.querySelector('.munich-coming')?.textContent ?? '';
		const now = document.querySelector('.munich[data-whole]') ? 'it stands' : line;
		if (now && now !== was) console.log(`step ${Date.now()} ${(was = now)}`);
	};
	new MutationObserver(look).observe(document, {
		...{ subtree: true, childList: true, characterData: true }
	});
};

/** `gave` is what the page said when it gave up instead of standing. */
export type Peak = { blank: number; steps: Weighed[]; most: number; took: number; gave?: string };

type Look = { address?: string; stays?: number; shot?: string; told?: (line: string) => void };

export async function peak(folder: string, look: Look = {}): Promise<Peak> {
	const { address = '', stays = 20, shot, told = () => {} } = look;
	const server = serve(folder);
	const installed = '/opt/pw-browsers/chromium';
	const run = await chromium.launchServer(
		existsSync(installed) ? { executablePath: installed } : {}
	);
	const browser = await chromium.connect(run.wsEndpoint());
	const root = run.process().pid!;
	try {
		const tab = await (await browser.newContext(IPHONE)).newPage();
		tab.setDefaultTimeout(PATIENCE);
		// A blank page with a card of its own: what the browser needs before there is a city.
		await tab.goto(`${server.url.href}blank`);
		await tab.evaluate(() => {
			const card = document.querySelector('canvas')!.getContext('webgl2')!;
			card.clear(card.COLOR_BUFFER_BIT);
			card.finish();
		});
		await Bun.sleep(1500);
		const blank = weigh(root);
		const steps: { at: number; name: string }[] = [{ at: 0, name: 'the page itself' }];
		const moments: Moment[] = [];
		const start = Date.now();
		tab.on('console', (m) => {
			const [, at, name] = /^step (\d+) (.*)$/.exec(m.text()) ?? [];
			if (at) {
				const done = bySteps(moments, steps).at(-1)!;
				told(`${line(done)} until ${((Number(at) - start) / 1000).toFixed(0)} s`);
				steps.push({ at: Number(at), name: name! });
			} else if (/error|warning/.test(m.type())) console.error(m.text());
		});
		tab.on('pageerror', (e) => console.error(e.message));
		await tab.addInitScript(listen);
		const scales = setInterval(() => {
			const { at, page, card } = weigh(root);
			const over = (a: number, b: number) => Math.max(0, a - b);
			moments.push({ at, page: over(page, blank.page), card: over(card, blank.card) });
		}, EVERY);
		await tab.goto(server.url.href + address);
		await tab.waitForSelector('.munich-panel, .munich-notice:not([hidden])');
		const took = Date.now() - start;
		await Bun.sleep(stays * 1000);
		clearInterval(scales);
		const notice = tab.locator('.munich-notice:not([hidden])');
		const gave = ((await notice.count()) && (await notice.first().textContent())) || undefined;
		if (shot) await tab.screenshot({ path: shot, type: 'jpeg', quality: 88 });
		const all = bySteps(moments, steps);
		return {
			...{ blank: blank.page + blank.card, steps: all, took, gave },
			most: Math.max(...all.map((step) => step.most))
		};
	} finally {
		await browser.close();
		await run.close();
		server.stop(true);
	}
}

const MB = (bytes: number) => (bytes / 1e6).toFixed(0).padStart(5);
const line = ({ name, page, card, most }: Weighed): string =>
	`${MB(most)} MB at most, ${MB(page)} in the page and ${MB(card)} drawn: ${name}`;
export const printed = ({ blank, steps, most, took, gave }: Peak): string =>
	[
		...steps.map(line),
		`${MB(most)} MB at the worst moment, over the ${MB(blank).trim()} MB of a blank page; ` +
			`${gave ? 'it DID NOT STAND and gave up' : 'it stood'} after ${(took / 1000).toFixed(0)} s`,
		...(gave ? [`the page said: ${gave}`] : [])
	].join('\n');

if (import.meta.main) {
	const word = (name: string) =>
		process.argv.find((arg) => arg.startsWith(`${name}:`))?.slice(name.length + 1);
	const given = word('page');
	const folder = given ?? mkdtempSync(join(tmpdir(), 'munich-peak-'));
	if (!given) await buildPage(folder);
	const stays = Number(word('stays') ?? 20);
	const look: Look = { address: word('at'), stays, shot: word('shot'), told: console.log };
	console.log(`\nall steps:\n${printed(await peak(folder, look))}`);
	if (!given) rmSync(folder, { recursive: true });
	process.exit(0);
}
