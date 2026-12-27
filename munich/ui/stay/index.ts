// Keeps the page alive for real visitors. The engine draws; this watches over what a builder's own
// machine never shows: a card that is taken away, a file of yesterday's version, a weak phone.
import type { Files } from '../../engine/city';
import { type Asked, Governor } from '../../engine/governor';
import { choices, el } from '../dom';
import { isLeaving, renew, reopen, store, whenSeen } from './again';
import { watchCard } from './card';
import { Notice } from './notice';
import { isPhone, isSmall, lighter, liteLink, PICTURES, pickedFrom, remember } from './picked';
import { onTrial, tried, TRUSTED } from './trial';
import { FELL, PHONE, whyOf } from './words';

/** Frames that may fail in a row before somebody is told; one alone is passed over. */
const STUCK = 60;
const GREETED = 'munich.greeted';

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

export class Stay {
	/** The graphics card is away; nothing may be drawn, and nothing else needs saying. */
	away = false;
	picked: Asked = pickedFrom(location.search, store('localStorage'));
	readonly notice = new Notice(waysOn(this.picked === 'lite'));
	private readonly phone = isPhone();
	/** The finer picture this phone was asked for closed the page last time. */
	private readonly fell: boolean = false;
	private trusted = () => {};
	private readonly unwatch: () => void;

	/** `rest` stops whatever draws. */
	constructor(
		private readonly canvas: HTMLCanvasElement,
		rest: () => void
	) {
		if (this.phone) {
			const kept = store('localStorage');
			const { picked, fell } = tried(kept, this.picked);
			this.fell = fell;
			this.picked = picked;
			if (fell) remember(kept, picked);
			this.trusted = onTrial(kept, picked, globalThis);
		}
		this.unwatch = watchCard(canvas, {
			lost: () => {
				this.away = true;
				// A canvas without its card is white, with the sign for a missing picture.
				canvas.hidden = true;
				rest();
				this.notice.say('lost');
			},
			late: () => this.notice.say('late'),
			// The walls let go of their numbers once the card had them, so it is opened anew. The
			// address holds the place and the hour, and every file is still in the browser's store.
			back: () => whenSeen(() => renew('card') || this.notice.say('tired'))
		});
	}

	/** What this visitor's city is built from. */
	files(all: Files): Files {
		return lighter(all, this.picked, this.phone);
	}

	/** One honest line on the way in, once, for whoever comes with a phone. */
	greeting(): string {
		if (this.fell) return FELL;
		const kept = store('localStorage');
		try {
			if (!this.phone || !kept || kept.getItem(GREETED)) return '';
			kept.setItem(GREETED, '1');
			return PHONE;
		} catch {
			return '';
		}
	}

	governor(): Governor {
		return Governor.here(this.picked);
	}

	/** The row in the page's menu. What the smaller city lacks comes only by opening it anew. */
	pictures(governor: Governor, changed: () => void): HTMLElement {
		// The whole city stands by now; what still comes to the card comes within moments.
		setTimeout(this.trusted, TRUSTED);
		const row = choices('Picture', PICTURES, this.picked, (to) => {
			const small = isSmall(this.picked, this.phone);
			const kept = remember(store('localStorage'), to);
			this.picked = to;
			const address = liteLink(location.href, to === 'lite' && !kept);
			if (small !== isSmall(to, this.phone)) return reopen(address);
			history.replaceState(history.state, '', address);
			governor.become(this.governor());
			changed();
		});
		row.prepend(el('span', { textContent: 'Picture' }));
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
		this.notice.say(why);
	}

	dispose(): void {
		this.trusted();
		this.unwatch();
		this.notice.card.remove();
	}
}
