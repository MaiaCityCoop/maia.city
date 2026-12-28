// The net under a phone. Safari closes a page that asks for too much and opens it again by itself;
// so a page that fell must open lighter the next time, and in the end nothing at all.
import { expect, test } from 'bun:test';
import {
	type Kept,
	lineOf,
	type Mark,
	opens,
	type Weight,
	weightOf,
	wishOf
} from '../ui/stay/ladder';
import { Stay } from '../ui/stay';
import { FELL, said } from '../ui/stay/words';
import { readKept, readMark, Trial, TRUSTED, writeKept } from '../ui/stay/trial';

const mark = (rung: Weight, more: Partial<Mark> = {}): Mark => ({
	...{ rung, when: 'while building trees', screen: '440 × 956 at 3x', after: 12, late: 0 },
	...more
});

/** What a browser keeps; one that is full or switched off throws. */
function shelf(full = false) {
	const kept = new Map<string, string>();
	const store = {
		getItem: (k: string) => kept.get(k) ?? null,
		setItem: (k: string, v: string) => {
			if (full) throw new Error('QuotaExceededError');
			kept.set(k, v);
		},
		removeItem: (k: string) => void kept.delete(k)
	} as unknown as Storage;
	return { kept, store };
}
class Tab extends EventTarget {
	hidden = false;
	turns(hidden: boolean) {
		this.hidden = hidden;
		this.dispatchEvent(new Event('visibilitychange'));
	}
}
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

test('a phone opens the pocket city, whoever asks for little the bare one, a computer all of it', () => {
	const [phone, tablet, computer] = ['phone', 'tablet', 'computer'] as const;
	expect(weightOf('auto', phone)).toBe('pocket');
	expect(weightOf('lite', phone)).toBe('bare');
	expect(weightOf('high', phone)).toBe('full');
	expect(weightOf('auto', tablet)).toBe('full');
	expect(weightOf('lite', tablet)).toBe('pocket');
	for (const asked of ['auto', 'high', 'balanced', 'lite'] as const)
		expect(weightOf(asked, computer)).toBe('full');
	expect(wishOf('?rung=pocket')).toBe('pocket');
	expect(wishOf('?a=1&rung=bare')).toBe('bare');
	for (const none of ['', '?rung=', '?rung=full', '?rung=none', '?lite=1'])
		expect(wishOf(none)).toBeUndefined();
});

test('every fall opens a lighter city, and the last one nothing', () => {
	let kept: Kept = {};
	let last: Mark | null = null;
	const seen: Weight[] = [];
	// Each time the page is closed while it opens, and the browser opens it again.
	for (let i = 0; i < 6; i++) {
		const now = opens('full', kept, last);
		kept = now.kept;
		seen.push(now.rung);
		last = now.rung === 'none' ? null : mark(now.rung);
	}
	expect(seen).toEqual(['full', 'pocket', 'bare', 'plain', 'none', 'none']);
	expect(opens('pocket', kept, null).closed?.when).toBe('while building trees');
});

test('no word in the address and no choice of old lifts a page that fell', () => {
	const fell = opens('pocket', {}, mark('pocket'));
	expect([fell.rung, fell.closed?.rung]).toEqual(['bare', 'pocket']);
	for (const wish of ['full', 'pocket'] as const)
		expect(opens(wish, fell.kept, null).rung).toBe('bare');
	// Less than that is always given.
	expect(opens('bare', { most: 'pocket' }, null).rung).toBe('bare');
});

test('a hand may try once more, and that counts for one opening only', () => {
	const none: Kept = { most: 'none', last: mark('plain') };
	const again = opens('pocket', { ...none, once: 'pocket' }, null);
	expect(again.rung).toBe('pocket');
	expect(again.kept.once).toBeUndefined();
	// It fell again: straight back to nothing, for the bare one had fallen too.
	expect(opens('pocket', again.kept, mark('pocket')).rung).toBe('none');
	expect(opens('pocket', again.kept, null).rung).toBe('none');
	// A mark says more than a permission that was left lying about.
	expect(opens('pocket', { once: 'pocket' }, mark('pocket')).rung).toBe('bare');
});

test('closed once after it stood is no fall, closed twice in a row is one', () => {
	const stood = mark('pocket', { stood: true });
	const first = opens('pocket', {}, stood);
	expect([first.rung, first.late, first.closed?.rung]).toEqual(['pocket', 1, 'pocket']);
	// It may have been a street with more in it than others: fewer pixels first.
	expect(opens('pocket', first.kept, { ...stood, late: first.late }).rung).toBe('soft');
	expect(opens('pocket', first.kept, null).late).toBe(0);
});

test('the line after a fall names the step, the city and the screen', () => {
	expect(lineOf(mark('pocket', { when: 'while building streets and squares' }))).toBe(
		'Last time this phone closed the page while building streets and squares (pocket city, 440 × 956 at 3x, after 12 s).'
	);
});

test('the mark is there before anything else, and only while somebody looks on', () => {
	const { kept, store } = shelf();
	const [page, tab] = [new EventTarget(), new Tab()];
	const trial = new Trial([store], mark('pocket'), page, tab);
	expect(readMark([store])?.rung).toBe('pocket');
	trial.step('while building houses');
	expect(readMark([store])?.when).toBe('while building houses');
	// Another app: whatever is closed behind it has not fallen.
	tab.turns(true);
	expect(readMark([store])).toBeNull();
	trial.step('while building trees');
	expect(readMark([store])).toBeNull();
	tab.turns(false);
	expect(readMark([store])?.when).toBe('while building trees');
	// An iPhone says goodbye when one only turns to another app, too.
	page.dispatchEvent(new Event('pagehide'));
	expect(readMark([store])).toBeNull();
	page.dispatchEvent(new Event('pageshow'));
	expect(readMark([store])?.rung).toBe('pocket');
	trial.ends();
	expect(kept.size).toBe(0);
	tab.turns(false);
	trial.step('while building people');
	expect(kept.size).toBe(0);
});

test('a page opened behind another one leaves no mark until it is looked at', () => {
	const { store } = shelf();
	const tab = new Tab();
	tab.hidden = true;
	const trial = new Trial([store], mark('pocket'), new EventTarget(), tab);
	expect(readMark([store])).toBeNull();
	tab.turns(false);
	expect(readMark([store])?.rung).toBe('pocket');
	trial.ends();
});

test('a city is trusted once it has stood for a while in front of somebody', async () => {
	const { store } = shelf();
	const tab = new Tab();
	let trusted = 0;
	const trial = new Trial([store], mark('pocket'), new EventTarget(), tab);
	trial.stands(() => trusted++, 30);
	expect(readMark([store])?.stood).toBeUndefined();
	// Seconds behind another app do not count.
	tab.turns(true);
	await pause(60);
	expect(trusted).toBe(0);
	tab.turns(false);
	await pause(60);
	expect([trusted, readMark([store])?.stood]).toEqual([1, true]);
	expect(TRUSTED).toBeGreaterThanOrEqual(20_000);
	trial.ends();
	expect(readMark([store])).toBeNull();
});

test('a store that is full hands the mark to the next one, and an old mark is still read', () => {
	const [full, tab] = [shelf(true), shelf()];
	const both = [full.store, tab.store];
	const trial = new Trial(both, mark('bare'), new EventTarget(), new Tab());
	expect(readMark(both)?.rung).toBe('bare');
	trial.ends();
	expect(readMark(both)).toBeNull();
	expect(writeKept(both, { most: 'bare' })).toBe(true);
	expect(readKept(both)).toEqual({ most: 'bare' });
	expect(writeKept([full.store, undefined], { most: 'bare' })).toBe(false);
	// The version before this one wrote down only the name of the finer picture.
	tab.store.setItem('munich.trial', 'high');
	expect(readMark(both)?.rung).toBe('full');
	tab.store.setItem('munich.ladder.2', '{"most":"sky-high"}');
	expect(readKept(both)).toEqual({});
});

/** As much of an iPhone as the page needs; the stores outlive every page. */
function phone(local = shelf().store, tab = shelf().store) {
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
		prepend() {}
	}
	const was = new Map<string, PropertyDescriptor | undefined>();
	const loads: string[] = [];
	const put = (name: string, value: unknown) => {
		if (!was.has(name)) was.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
		Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
	};
	/** Opens the page; one before it was thrown out, unless it said goodbye. */
	const load = (href: string) => {
		const page = new EventTarget();
		const at = new URL(href);
		const location = {
			...{ href, search: at.search, hash: at.hash },
			reload: () => {
				loads.push(location.href);
				page.dispatchEvent(new Event('pagehide'));
			}
		};
		put('location', location);
		put('document', Object.assign(new Tab(), { createElement: () => new Box() }));
		put('history', { replaceState: (_: unknown, __: string, to: string) => (location.href = to) });
		for (const does of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const)
			put(does, page[does].bind(page));
		put('localStorage', local);
		put('sessionStorage', tab);
		put('matchMedia', (q: string) => ({ matches: q.includes('coarse') }));
		put('screen', { width: 440, height: 956 });
		for (const [k, v] of [
			['innerWidth', 440],
			['innerHeight', 780],
			['devicePixelRatio', 3]
		] as const)
			put(k, v);
		const stay = new Stay(new Box() as unknown as HTMLCanvasElement, () => {});
		const card = stay.notice.card as unknown as { hidden: boolean; kids: Box[] };
		const press = (label: string) =>
			(card.kids[1]!.kids.find((b) => b.textContent === label) as unknown as HTMLElement).onclick!(
				undefined as never
			);
		return { stay, card, press };
	};
	const back = () => {
		for (const [name, old] of was)
			if (old) Object.defineProperty(globalThis, name, old);
			else delete (globalThis as Record<string, unknown>)[name];
	};
	return { load, loads, back };
}
const FILES = { terrain: 'a', lake: 'b' } as never as Parameters<Stay['files']>[0];
const HERE = 'https://maia.city/munich/#at=48.13722,11.57545&zoom=0.3';

test('an iPhone that closes the page thrice ends at a card and not in a circle', () => {
	const { load, loads, back } = phone();
	try {
		let { stay, card, press } = load(HERE);
		expect([stay.weight, stay.past(), card.hidden]).toEqual(['pocket', '', true]);
		const small = stay.files(FILES);
		// Whether it fetches the lake is the city's own question: that depends on where it opens.
		expect([small.rung, small.light, small.lake]).toEqual(['pocket', true, 'b']);
		stay.builds('streets and squares');
		({ stay, card, press } = load(HERE));
		expect([stay.weight, stay.picked, stay.greeting()]).toEqual(['bare', 'lite', FELL.pocket]);
		expect(stay.past()).toContain(
			'while building streets and squares (pocket city, 440 × 780 at 3x'
		);
		stay.builds('houses');
		// The least of all is the first picture, and it opens without a question or a card.
		({ stay, card, press } = load(HERE));
		expect([stay.weight, stay.rung, stay.whole, card.hidden]).toEqual([
			'plain',
			'bare',
			false,
			true
		]);
		stay.builds('houses');
		// However often Safari opens it again: nothing is loaded, and the card says why.
		for (let i = 0; i < 3; i++) {
			({ stay, card, press } = load(HERE));
			expect([stay.weight, card.hidden]).toEqual(['none', false]);
			expect(card.kids[0]!.textContent).toBe(said.closed.line);
			expect(card.kids[2]!.textContent).toContain('while building houses (first picture');
			expect(card.kids[1]!.kids.map((b) => b.textContent)).toEqual([
				'Open the smallest city',
				'Try again'
			]);
		}
		press('Open the smallest city');
		expect(loads).toEqual([HERE]);
		({ stay, card } = load(HERE));
		expect([stay.weight, card.hidden]).toEqual(['bare', true]);
		// On to another place, before anybody could trust it: the same small city, and no fall.
		stay.travels('#at=48.1118,11.5746&zoom=0.3', 'match');
		expect(loads[1]).toBe('https://maia.city/munich/#at=48.1118,11.5746&zoom=0.3');
		({ stay, press } = load(loads[1]!));
		expect([stay.weight, stay.past(), stay.wished(), stay.wished()]).toEqual([
			'bare',
			'',
			'match',
			''
		]);
		// It falls there: the way leads to the card again.
		({ stay, press } = load(loads[1]!));
		expect(stay.weight).toBe('none');
		press('Try again');
		expect(load(HERE).stay.weight).toBe('pocket');
		expect(load(HERE).stay.weight).toBe('none');
	} finally {
		back();
	}
});

test('the address can name a rung, and a phone that keeps nothing begins with the smallest city', () => {
	const own = phone();
	try {
		expect(own.load(HERE.replace('#', '?rung=bare#')).stay.weight).toBe('bare');
	} finally {
		own.back();
	}
	const none = phone(shelf(true).store, shelf(true).store);
	try {
		expect(none.load(HERE).stay.weight).toBe('bare');
	} finally {
		none.back();
	}
	const { load, back } = phone(shelf(true).store);
	try {
		expect(load(HERE.replace('#', '?rung=pocket#')).stay.weight).toBe('pocket');
		// Safari opens the same address again.
		expect(load(HERE.replace('#', '?rung=pocket#')).stay.weight).toBe('bare');
	} finally {
		back();
	}
});
