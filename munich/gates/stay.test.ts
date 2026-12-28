// The page survives real visitors: a card that is taken away, a new version behind an open tab, a
// slow machine, a phone, a file that does not come. Each ends in a sentence or simply goes on.
import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Asked, Governor, reflect } from '../engine/governor';
import { LEVELS } from '../engine/render/quality';
import { buildPage } from '../page/build';
import { NAMES, STATIONS } from '../page/files';
import { Stay } from '../ui/stay';
import { mayReopen } from '../ui/stay/again';
import { watchCard } from '../ui/stay/card';
import { isPhone, lighter, liteLink, pickedFrom, remember } from '../ui/stay/picked';
import { said, whyOf } from '../ui/stay/words';

/** What a browser keeps for a tab or for good. */
function shelf(full = false): Storage {
	const kept = new Map<string, string>();
	return {
		getItem: (k: string) => kept.get(k) ?? null,
		setItem: (k: string, v: string) => {
			if (full) throw new Error('QuotaExceededError');
			kept.set(k, v);
		},
		removeItem: (k: string) => void kept.delete(k)
	} as unknown as Storage;
}
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

test('a card that comes back in time goes on, and one that does not leads to an offer', async () => {
	const happened: string[] = [];
	const canvas = new EventTarget();
	const tell = {
		lost: () => happened.push('lost'),
		late: () => happened.push('late'),
		back: () => happened.push('back')
	};
	const stop = watchCard(canvas, tell, 20);
	const gone = new Event('webglcontextlost', { cancelable: true });
	canvas.dispatchEvent(gone);
	// Without this the browser never gives the card back.
	expect(gone.defaultPrevented).toBe(true);
	canvas.dispatchEvent(new Event('webglcontextrestored'));
	await pause(40);
	expect(happened).toEqual(['lost', 'back']);
	canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
	await pause(40);
	canvas.dispatchEvent(new Event('webglcontextrestored'));
	expect(happened.slice(2)).toEqual(['lost', 'late', 'back']);
	stop();
	canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
	expect(happened).toHaveLength(5);
});

test('the page opens itself anew once for a reason, never in a circle', () => {
	const tab = shelf();
	expect(mayReopen(tab, 'files', 1000)).toBe(true);
	expect(mayReopen(tab, 'files', 5000)).toBe(false);
	expect(mayReopen(tab, 'card', 5000)).toBe(true);
	// Hours later it is another release, or another nap of the card.
	expect(mayReopen(tab, 'files', 5000 + 3600_000)).toBe(true);
	// A browser that cannot remember would go round for ever.
	expect(mayReopen(shelf(true), 'files', 0)).toBe(false);
	expect(mayReopen(undefined, 'files', 0)).toBe(false);
});

test('the link decides, then the last choice, then the machine', () => {
	const kept = shelf();
	expect(pickedFrom('', kept)).toBe('auto');
	expect(pickedFrom('?lite=1', kept)).toBe('lite');
	expect(pickedFrom('?lite=0', kept)).toBe('auto');
	expect(remember(kept, 'balanced')).toBe(true);
	expect(pickedFrom('', kept)).toBe('balanced');
	expect(pickedFrom('?a=b&lite=1', kept)).toBe('lite');
	kept.setItem('munich.picture', 'golden');
	expect(pickedFrom('', kept)).toBe('auto');
	expect(pickedFrom('', undefined)).toBe('auto');
	expect(remember(shelf(true), 'high')).toBe(false);
	// The offer to open light leads to the same corner, and a choice in the menu outlives the link.
	const here = 'https://maia.city/munich/?a=1#at=48.1,11.5';
	expect(liteLink(here, true)).toBe('https://maia.city/munich/?a=1&lite=1#at=48.1,11.5');
	expect(liteLink(liteLink(here, true), false)).toBe(here);
});

test('the smallest version leaves the lake at home, and asks for nothing else than the full one', () => {
	const files = { terrain: 'a', lake: 'b', water: 'c' } as never as Parameters<typeof lighter>[0];
	expect(lighter(files, 'auto', false)).toEqual(files);
	expect(lighter(files, 'high', true)).toEqual(files);
	for (const small of [lighter(files, 'lite', false), lighter(files, 'auto', true)]) {
		expect(small.lake).toBeUndefined();
		expect(small.terrain).toBe('a');
	}
	expect(files.lake).toBe('b');
});

test('a phone is known by its fingers and its size, not by its name', () => {
	const having =
		(...yes: string[]) =>
		(q: string) => ({ matches: yes.some((y) => q.includes(y)) });
	expect(isPhone(having('coarse'), 390, 844)).toBe(true);
	expect(isPhone(having('coarse'), 844, 390)).toBe(true);
	expect(isPhone(having(), 390, 844)).toBe(false);
	// A tablet is as strong as many a laptop.
	expect(isPhone(having('coarse'), 1024, 1366)).toBe(false);
});

/** Frame time of a card, where pixels, reflections and the grade each cost something. */
const costs = (full: number) => (g: Governor) =>
	Math.max(
		1000 / 60,
		full * g.ratio ** 2 * { high: 1, medium: 0.6, low: 0.3 }[g.quality] + (g.mirrors ? 4 : 0)
	);
const run = (g: Governor, time: (g: Governor) => number, frames: number) => {
	const steps: string[] = [];
	let was = [g.ratio, g.mirrors, g.quality] as const;
	for (let i = 0; i < frames; i++) {
		if (!g.frame(time(g))) continue;
		const now = [g.ratio, g.mirrors, g.quality] as const;
		const [sharp, glass, grade] = now.map((v, k) => v !== was[k]);
		steps.push(grade ? 'grade' : glass ? 'mirrors' : sharp ? 'sharpness' : 'nothing');
		was = now;
	}
	return steps;
};

test('a slow machine gives up sharpness, then reflections, then a grade', () => {
	const g = new Governor(1);
	const steps = run(g, () => 40, 4000);
	expect(steps.slice(0, 3)).toEqual(['sharpness', 'mirrors', 'grade']);
	expect(steps.filter((s) => s === 'grade')).toHaveLength(2);
	expect([g.quality, g.mirrors]).toEqual(['low', false]);
});

test('it goes up again only after a calm while, and waits longer after a miss', () => {
	const g = new Governor(1);
	run(g, () => 40, 400);
	let calm = 0;
	while (!g.frame(16)) calm++;
	expect(calm).toBeGreaterThan(60 * 2);
	// The miss counts from when it is noticed: the first frames after a step are passed over.
	while (!g.frame(40));
	let longer = 0;
	while (!g.frame(16)) longer++;
	expect(longer).toBeGreaterThan(calm * 1.5);
	// Everything comes back in the end, the reflections last.
	run(g, () => 16, 60 * 600);
	expect([g.ratio, g.quality, g.mirrors]).toEqual([1, 'high', true]);
});

test('one hiccup, or a tab that slept, costs no sharpness', () => {
	const g = new Governor(1);
	for (let i = 0; i < 2000; i++) g.frame(i % 160 === 80 ? 240 : 16.6);
	expect([g.ratio, g.quality]).toEqual([1, 'high']);
});

test('what a visitor chose is held: only its sharpness moves', () => {
	const grades: [Asked, string][] = [
		['high', 'high'],
		['balanced', 'medium'],
		['lite', 'low']
	];
	for (const [asked, grade] of grades) {
		const g = Governor.as(asked, 2, false);
		run(g, () => 60, 4000);
		expect(`${asked}: ${g.quality}`).toBe(`${asked}: ${grade}`);
		run(g, () => 10, 60 * 600);
		expect(`${asked}: ${g.quality}`).toBe(`${asked}: ${grade}`);
	}
	// With a mouse `lite` is a coarser picture; in the hand it is a smaller city, as sharp as any.
	expect(Governor.as('lite', 3, false).ratio).toBeLessThan(Governor.as('auto', 3, false).ratio);
	expect(Governor.as('lite', 3, true).ratio).toBe(Governor.as('auto', 3, true).ratio);
	const phone = Governor.as('auto', 3, true);
	expect(phone.quality).toBe('low');
	// However fast it is: the next grade has four times the shadows on the card, and a phone that has
	// no room for them does not get slower, it closes the page. Only a hand may ask for more.
	run(phone, costs(5), 60 * 600);
	expect([phone.quality, phone.mirrors]).toEqual(['low', false]);
	expect(Governor.as('high', 3, true).quality).toBe('high');
	const g = Governor.as('auto', 1, false);
	g.become(Governor.as('lite', 1, false));
	expect([g.quality, g.mirrors, g.ratio < 1]).toEqual(['low', false, true]);
});

test('giving up reflections spares the rays and nothing else, and they come back', () => {
	const before = structuredClone(LEVELS);
	reflect(false);
	expect(Object.values(LEVELS).map((l) => l.mirror)).toEqual([0, 0, 0]);
	expect({ ...LEVELS.high, mirror: 26 }).toEqual(before.high);
	reflect(true);
	expect(LEVELS).toEqual(before);
});

test('every ending is one or two friendly sentences, and none names a machine part or a code', () => {
	for (const [name, { line }] of Object.entries(said)) {
		expect([name, line.length > 20 && line.length < 150]).toEqual([name, true]);
		expect([name, /^[A-Z].*\.$/.test(line)]).toEqual([name, true]);
		expect([name, /context|webgl[^ 2]|undefined|error|exception|\d{3}/i.test(line)]).toEqual([
			name,
			false
		]);
	}
	const url = 'https://maia.city/_app/immutable/assets/ground.Cx.bin';
	expect(whyOf(new Error(`${url} answered 404`), true, true)).toBe('files');
	expect(whyOf(new TypeError('Failed to fetch dynamically imported module'), true, true)).toBe(
		'files'
	);
	expect(whyOf(new Error(`${url} answered 503`), true, true)).toBe('missing');
	expect(whyOf(new TypeError('Failed to fetch'), true, true)).toBe('missing');
	expect(whyOf(new TypeError('Failed to fetch'), true, false)).toBe('offline');
	expect(whyOf(new Error('Error creating WebGL context.'), false, true)).toBe('flat');
	expect(whyOf(new Error('x is not a function'), true, true)).toBe('broken');
});

/** As much of a page as the watch needs: boxes that hold text and boxes, and a tab around them. */
function fakePage(search: string) {
	class Box extends EventTarget {
		hidden = false;
		textContent = '';
		kids: Box[] = [];
		append(...kids: Box[]) {
			this.kids.push(...kids);
		}
		replaceChildren(...kids: Box[]) {
			this.kids = kids;
		}
		setAttribute() {}
		remove() {}
		getContext = () => ({ isContextLost: () => false });
	}
	const page = {
		document: Object.assign(new EventTarget(), { createElement: () => new Box(), hidden: false }),
		loads: 0,
		...{ localStorage: shelf(), sessionStorage: shelf(), devicePixelRatio: 2 },
		...{ matchMedia: () => ({ matches: false }), screen: { width: 1440, height: 900 } },
		...{ innerWidth: 1440, innerHeight: 900 },
		location: {
			...{ search, href: `https://maia.city/munich/${search}#at=48.1,11.5` },
			reload: () => void page.loads++
		},
		history: {
			state: null,
			replaceState: (_s: unknown, _t: string, to: string) => void (page.location.href = to)
		}
	};
	const { loads: _, ...globals } = page;
	const before = Object.entries(Object.getOwnPropertyDescriptors(globalThis));
	const names = new Set(Object.keys(globals));
	for (const [name, value] of Object.entries(globals))
		Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
	const back = () => {
		for (const name of names) delete (globalThis as Record<string, unknown>)[name];
		for (const [name, was] of before)
			if (names.has(name)) Object.defineProperty(globalThis, name, was);
	};
	return { page, canvas: new Box(), back };
}

test('from the lost card to the city again: a sentence, a way on, and the same address', () => {
	const { page, canvas, back } = fakePage('');
	try {
		let rested = 0;
		const stay = new Stay(canvas as unknown as HTMLCanvasElement, () => void rested++);
		const card = stay.notice.card as unknown as { hidden: boolean; kids: [Box, { kids: Box[] }] };
		type Box = { textContent: string; onclick?: () => void };
		expect([card.hidden, stay.away]).toEqual([true, false]);
		canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
		expect([card.hidden, stay.away, rested]).toEqual([false, true, 1]);
		expect(card.kids[0].textContent).toBe(said.lost.line);
		expect(card.kids[1].kids).toEqual([]);
		// While the card is away no other fault needs saying, and a failing frame is none.
		stay.fail(new Error('buildings.bin answered 503'));
		expect(card.kids[0].textContent).toBe(said.lost.line);
		// It gave up a moment ago already: no circle, but two buttons.
		page.sessionStorage.setItem('munich.reopened.card', String(Date.now() - 60_000));
		canvas.dispatchEvent(new Event('webglcontextrestored'));
		expect([page.loads, card.kids[0].textContent]).toEqual([0, said.tired.line]);
		expect(card.kids[1].kids).toHaveLength(2);
		card.kids[1].kids[0]!.onclick!();
		expect([page.loads, page.location.href]).toEqual([
			1,
			'https://maia.city/munich/?lite=1#at=48.1,11.5'
		]);
		stay.dispose();
	} finally {
		back();
	}
});

test('a card that went while nobody looked costs no word, and the same city opens on return', () => {
	const { page, canvas, back } = fakePage('');
	const looks = (hidden: boolean) => {
		page.document.hidden = hidden;
		page.document.dispatchEvent(new Event('visibilitychange'));
	};
	const real = Date.now;
	try {
		const stay = new Stay(canvas as unknown as HTMLCanvasElement, () => {});
		looks(true);
		canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
		// Behind another app it would only lose the next one as well.
		expect([page.loads, stay.away, stay.notice.card.hidden]).toEqual([0, true, true]);
		looks(false);
		expect([page.loads, stay.notice.card.hidden]).toEqual([1, true]);
		stay.dispose();
		// An iPhone says it only when somebody looks again. That it happened before is no circle.
		const next = new Stay(canvas as unknown as HTMLCanvasElement, () => {});
		page.sessionStorage.setItem('munich.reopened.card', String(Date.now()));
		looks(true);
		looks(false);
		canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
		expect([page.loads, next.notice.card.hidden]).toEqual([2, true]);
		next.dispose();
		// In front of somebody it is another matter.
		const seen = new Stay(canvas as unknown as HTMLCanvasElement, () => {});
		const now = real();
		Date.now = () => now + 60_000;
		canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
		expect([page.loads, seen.notice.card.hidden]).toEqual([2, false]);
		seen.dispose();
	} finally {
		Date.now = real;
		back();
	}
});

test('one frame that fails is passed over, a picture that stands still is not', () => {
	const { canvas, back } = fakePage('?lite=1');
	const real = console.error;
	const cried: unknown[] = [];
	console.error = (...what: unknown[]) => void cried.push(what);
	try {
		const stay = new Stay(canvas as unknown as HTMLCanvasElement, () => {});
		expect([stay.picked, stay.governor().quality]).toEqual(['lite', 'low']);
		let fine = false;
		const tick = stay.steady(() => {
			if (!fine) throw new Error('a tram without wheels');
		});
		for (let i = 0; i < 40; i++) tick(0.016, 16);
		expect([stay.notice.card.hidden, cried.length]).toEqual([true, 1]);
		fine = true;
		tick(0.016, 16);
		fine = false;
		for (let i = 0; i < 60; i++) tick(0.016, 16);
		expect([stay.notice.card.hidden, cried.length]).toEqual([false, 2]);
		stay.dispose();
	} finally {
		console.error = real;
		back();
	}
});

test('the page asks no foreign host for anything', async () => {
	const out = mkdtempSync(join(tmpdir(), 'munich-stay-'));
	try {
		await buildPage(out);
		const html = readFileSync(join(out, 'index.html'), 'utf8');
		const css = readFileSync(join(out, 'munich.css'), 'utf8');
		expect(`${html}${css}`).not.toMatch(/https?:|@import|url\(['"]?\/\//);
		for (const [, own] of html.matchAll(/(?:src|href)="([^"#]+)"|url\(([^)]+)\)/g))
			if (own) expect([own, existsSync(join(out, own))]).toEqual([own, true]);
		expect(existsSync(join(out, 'figtree.woff2'))).toBe(true);
	} finally {
		rmSync(out, { recursive: true });
	}
}, 60_000);

test('the page brings the same map as the app does', () => {
	const app = readFileSync(new URL('../ui/files.ts', import.meta.url), 'utf8');
	const named = [...app.matchAll(/assets\/([\w-]+)\.bin\?url/g)].map(([, name]) => name!);
	const page = [...NAMES, ...STATIONS.map((floor) => `under-${floor}`)];
	expect(page.sort()).toEqual(named.sort());
});
