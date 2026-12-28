// Keeps the page alive for real visitors. The engine draws; this watches over what a builder's own
// machine never shows: a card that is taken away, a file of yesterday's version, a weak phone.
import type { Files } from '../../engine/city';
import { type Asked, Governor } from '../../engine/governor';
import type { Rung } from '../../engine/small';
import { STEPS } from '../../engine/stream/budget';
import { choices, el } from '../dom';
import { isLeaving, onLeaving, renew, reopen, store, whenSeen } from './again';
import { watchCard } from './card';
import { Fresh } from './fresh';
import { below, isStep, lineOf, type Mark, opens, type Weight, weightOf, wishOf } from './ladder';
import { Notice, type Way } from './notice';
import { carried, isSmall, liteLink, machineOf, PICTURES, pickedFrom } from './picked';
import { plainLink, remember, rungLink } from './picked';
import { eraseMark, readKept, readMark, Trial, writeKept } from './trial';
import { FELL, PHONE, whyOf } from './words';

/** Frames that may fail in a row before somebody is told; one alone is passed over. */
const STUCK = 60;
const GREETED = 'munich.greeted';
const WISHED = 'munich.wish';
/** Milliseconds after coming back in which a card that is gone was gone before: an iPhone says so
 * only when somebody looks. */
const WAKES = 3000;

/** The ways on: the same place in the smallest version, or just once more. */
function waysOn(lite: boolean) {
	const again = () => reopen();
	return lite ? { again } : { again, lite: () => reopen(liteLink(location.href, true)) };
}

/** The engine itself did not come, or nothing could be opened: a sentence in the empty room. */
export function failed(host: HTMLElement, error: unknown): void {
	if (isLeaving()) return;
	console.warn('the city did not open:', error);
	const why = whyOf(error, true, navigator.onLine);
	if (why === 'files' && renew('files')) return;
	host.classList.add('munich');
	const notice = new Notice(waysOn(false));
	host.append(notice.card);
	notice.say(why);
}

const shelves = () => [store('localStorage'), store('sessionStorage')];
const pageSize = () => `${innerWidth} × ${innerHeight} at ${Number(devicePixelRatio.toFixed(2))}x`;

export class Stay {
	/** The graphics card is away; nothing may be drawn, and nothing else needs saying. */
	away = false;
	picked: Asked = pickedFrom(location.search, store('localStorage'));
	/** How much of the city this page opens; 'none' after even the smallest was too much. */
	readonly weight: Weight = 'full';
	readonly notice: Notice;
	private readonly machine = machineOf();
	/** How the last opening ended, if the browser ended it. */
	private readonly closed?: Mark;
	/** The city is a lighter one than last time. */
	private readonly fell: boolean = false;
	private readonly trial?: Trial;
	/** What the page opens with when it opens itself anew, if not with the same. */
	private next?: Weight;
	private readonly unwatch: () => void;
	/** Files of this release are gone from their host (fresh.ts). */
	readonly fresh = new Fresh();
	/** The rest of the city is among them: whoever walks in the first picture has nothing else. */
	old = false;
	/** Since when somebody looks at this tab, in milliseconds. */
	private seen = 0;

	/** `rest` stops whatever draws. */
	constructor(
		private readonly canvas: HTMLCanvasElement,
		rest: () => void
	) {
		const wish = wishOf(location.search);
		// A computer opens the whole city as ever, and is not watched.
		if (wish || this.machine !== 'computer') {
			const opening = this.begins(wish ?? weightOf(this.picked, this.machine));
			this.weight = opening.rung;
			this.closed = opening.closed;
			this.fell = !!opening.closed && opening.closed.rung !== opening.rung;
			this.trial = opening.trial;
			this.settles();
			onLeaving(() => this.leaves());
		} else onLeaving(() => {});
		this.notice = new Notice(this.ways());
		this.unwatch = this.watches(canvas, rest);
		if (this.weight === 'none') this.notice.say('closed', this.past());
	}

	private watches(canvas: HTMLCanvasElement, rest: () => void): () => void {
		const looks = () => {
			if (document.hidden) return;
			this.seen = Date.now();
			this.fresh.returns();
		};
		document.addEventListener?.('visibilitychange', looks);
		const card = watchCard(canvas, {
			lost: () => {
				this.away = true;
				// A canvas without its card is white, with the sign for a missing picture.
				canvas.hidden = true;
				rest();
				// Behind another app a phone takes the card from whoever has one. That says nothing about
				// this city, and whoever comes back wants to be where they were, without a word.
				if (document.hidden || Date.now() - this.seen < WAKES) this.sleeps();
				else this.notice.say('lost');
			},
			late: () => this.slept || this.notice.say('late'),
			// The walls let go of their numbers once the card had them, so it is opened anew. The
			// address holds the place and the hour, and every file is still in the browser's store.
			back: () => this.slept || whenSeen(() => renew('card') || this.notice.say('tired'))
		});
		return () => {
			document.removeEventListener?.('visibilitychange', looks);
			card();
		};
	}

	/** The card went while nobody looked: the same city opens anew as soon as somebody does. Each time
	 * it takes a look away, so it cannot go round in circles. */
	private slept = false;
	private sleeps(): void {
		this.slept = true;
		this.next = this.weight;
		whenSeen(() => reopen());
	}

	/** Reads what the last opening left, and leaves a mark of its own before anything is loaded. */
	private begins(wish: Weight) {
		const kept = shelves();
		const { rung, late, ...opening } = opens(wish, readKept(kept), readMark(kept));
		eraseMark(kept);
		// Without a memory nobody would notice a fall: then it is the smallest one from the start.
		const safe = writeKept(kept, opening.kept) || rung === 'none' ? rung : 'bare';
		if (safe === 'none') return { ...opening, rung: safe, trial: undefined };
		const mark = { rung: safe, when: 'while opening it', screen: pageSize(), after: 0, late };
		return { ...opening, rung: safe, trial: new Trial(kept, mark) };
	}

	/** The menu shows the picture that suits the city one has. */
	private settles(): void {
		const { rung, machine } = this;
		if (!rung) return;
		this.picked = rung === 'pocket' && machine !== 'tablet' ? 'auto' : 'lite';
		// A finer picture that closed the page is not asked for again.
		if (this.closed?.rung === 'full') remember(store('localStorage'), 'auto');
	}

	private ways(): Partial<Record<Way, () => void>> {
		if (!this.trial && this.weight !== 'none') return waysOn(this.picked === 'lite');
		const again = () => reopen();
		const anew = () => this.goes('pocket');
		const smallest = () => {
			writeKept(shelves(), { ...readKept(shelves()), most: 'bare' });
			this.goes('bare');
		};
		const lite = this.rung === 'bare' ? {} : { lite: smallest };
		return { again, anew, bare: () => this.goes('bare'), ...lite };
	}

	/** A small city, of which only the surroundings are built; undefined for the whole one. */
	get rung(): Rung | undefined {
		return isStep(this.weight) ? STEPS[this.weight].rung : undefined;
	}
	/** Whether anything comes after the first picture (engine/stream/early). */
	get whole(): boolean {
		return !isStep(this.weight) || STEPS[this.weight].whole;
	}

	/** What this visitor's city is built from. */
	files(all: Files): Files {
		return carried(all, this.weight, this.picked, this.machine === 'phone');
	}

	/** What is being built now. After a fall it is all one knows. */
	builds(part: string): void {
		this.trial?.step(`while building ${part}`);
	}

	/** The whole city stands. Once it has stood for a while, this phone may open it by itself. */
	stands(): void {
		this.trial?.stands(() => {
			const { most, ...kept } = readKept(shelves());
			writeKept(shelves(), most ? { ...kept, most: this.weight } : kept);
		});
	}

	/** Opens the page anew, with a city of this weight and at this address. */
	goes(weight: Weight, address = plainLink(location.href)): void {
		this.next = weight;
		// A computer has a small city only for as long as its address says so.
		reopen(this.machine === 'computer' ? rungLink(address, weight) : address);
	}

	/** To another place, where the same small city is built anew; `wish` is done on arrival. */
	travels(hash: string, wish = ''): void {
		try {
			store('sessionStorage')?.setItem(WISHED, wish);
		} catch {
			// Then one arrives over the place and has to ask once more.
		}
		reopen(new URL(hash, location.href).href);
	}

	/** What one wished for on the way here, once. */
	wished(): string {
		const tab = store('sessionStorage');
		const wish = tab?.getItem(WISHED) ?? '';
		tab?.removeItem(WISHED);
		return wish;
	}

	/** The page opens itself anew: no fall, and the next one may have the same city. Only if the
	 * card was lost before the city had proved itself is it a lighter one. */
	private leaves(): void {
		const { weight, trial } = this;
		const weak = this.away && trial?.young ? below(weight) : weight;
		trial?.ends();
		const once = this.next ?? (weak === 'none' ? weight : weak);
		if (once !== 'none') writeKept(shelves(), { ...readKept(shelves()), once });
	}

	/** One honest line on the way in, once, for whoever comes with a phone. */
	greeting(): string {
		if (this.fell) {
			if (this.closed?.rung === 'full') return FELL.full;
			return this.weight === 'soft' ? FELL.soft : FELL.pocket;
		}
		const kept = store('localStorage');
		try {
			if (this.machine !== 'phone' || !kept || kept.getItem(GREETED)) return '';
			kept.setItem(GREETED, '1');
			return PHONE;
		} catch {
			return '';
		}
	}

	/** At which step the browser closed the page last time, or nothing if it did not. */
	past(): string {
		return this.closed ? lineOf(this.closed, this.machine) : '';
	}

	governor(): Governor {
		const { weight, picked } = this;
		return Governor.here(picked, isStep(weight) ? STEPS[weight].sharp : undefined);
	}

	/** The row in the page's menu. What the smaller city lacks comes only by opening it anew. */
	pictures(governor: Governor, changed: () => void): HTMLElement {
		const phone = this.machine === 'phone';
		const row = choices('Picture', PICTURES, this.picked, (to) => {
			const small = isSmall(this.picked, phone);
			const kept = remember(store('localStorage'), to);
			this.picked = to;
			const address = plainLink(location.href);
			const link = liteLink(address, to === 'lite' && !kept);
			const weight = weightOf(to, this.machine);
			if (this.trial && weight !== this.weight) return this.goes(weight, link);
			if (small !== isSmall(to, phone)) return reopen(link);
			history.replaceState(history.state, '', link);
			governor.become(this.governor());
			changed();
		});
		row.prepend(el('span', { textContent: 'Picture' }));
		if (this.closed) row.append(el('small', { textContent: this.past() }));
		return row;
	}

	/** Passes over a frame that fails, and says so when the picture stands still. */
	steady(tick: (dt: number, ms: number) => void): (dt: number, ms: number) => void {
		let failing = 0;
		return (dt, ms) => {
			try {
				tick(dt, ms);
				failing = 0;
			} catch (error) {
				// The browser tells of a lost card a little later than the card is gone.
				if (this.away || this.canvas.getContext('webgl2')?.isContextLost()) return;
				failing++;
				if (failing === 1) console.error('a frame failed:', error);
				if (failing === STUCK) this.notice.say('broken');
			}
		};
	}

	/** Opening did not work: opens the page once more if that is likely to help, or says why not. */
	fail(error: unknown): void {
		if (this.away || isLeaving()) return;
		console.warn('the city did not open:', error);
		const draws = this.canvas.getContext('webgl2') !== null;
		const why = whyOf(error, draws, navigator.onLine);
		if (why === 'files' && renew('files')) return;
		// It is still here to say so: no fall.
		this.trial?.ends();
		this.notice.say(why);
	}

	dispose(): void {
		this.trial?.ends();
		this.unwatch();
		this.notice.card.remove();
	}
}
