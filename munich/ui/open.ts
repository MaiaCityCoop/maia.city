// Opens one of the two views on a host element: a canvas, and on it the first picture, in which one
// can move at once. The city's own script comes after that, and with it everything else; nobody
// waits for any of it, and only a line at the edge says that there is more to come.
import type { City, Files } from '../engine/city';
import { inHand } from '../engine/governor';
import { First } from '../engine/stream/early';
import { script } from '../engine/stream/early/line';
import type { Walker } from '../engine/stream/early/walker';
import { isLost } from '../engine/stream/lost';
import { Coming } from './coming';
import { Controls, type Drawn, START } from './controls';
import { credit } from './credit';
import { el, painted } from './dom';
import { growing, opensAt, type Seen } from './growing';
import { Stay } from './stay';

export type ViewName = 'explore' | 'story';
export type Stage = { show: (view: ViewName) => void; close: () => void };

/** A room with nothing in it but the card: even the smallest city was too much. */
function empty(host: HTMLElement, stay: Stay, canvas: HTMLElement): Stage {
	canvas.hidden = true;
	const close = () => {
		stay.dispose();
		host.replaceChildren();
	};
	return { show: () => {}, close };
}

/** One page of the city, from its first picture on. */
class Page implements Stage {
	private readonly coming = new Coming();
	private readonly first: First;
	/** The whole city, once its script is there; it is built and drawn on the stage of the first. */
	private city?: City;
	private views?: typeof import('./views');
	/** Whoever moves in the first picture, and what moves them. */
	private walker?: Walker;
	private controls?: Controls;
	/** Draws the sky while nobody can move yet. */
	private grows?: () => number;
	private leave?: () => void;
	private whole = false;
	private closed = false;

	constructor(
		private readonly host: HTMLElement,
		private readonly canvas: HTMLCanvasElement,
		private readonly stay: Stay,
		private readonly files: Files,
		private wanted: ViewName
	) {
		host.append(this.coming.line);
		this.first = new First(canvas, inHand());
		this.begin().catch((error) => this.fails(error));
	}

	private get over(): boolean {
		return this.closed || this.stay.away;
	}
	/** Whatever is drawn right now. */
	private get drawn(): Drawn & Seen {
		return this.city ?? this.first;
	}

	private async begin(): Promise<void> {
		const { first, host, stay } = this;
		first.size(host.clientWidth, host.clientHeight);
		// The sky keeps a slow card busy for a while; until then the line says that something comes.
		await painted();
		if (this.over) return;
		await first.open(this.files, opensAt(), {
			seen: () => {
				if (!this.over) this.grows = growing(() => this.drawn, host, stay);
			},
			moves: (walker) => {
				this.walker = walker;
				this.enter();
			},
			late: () => this.coming.waits()
		});
		if (this.over) return;
		if (stay.whole) await this.follows();
		else this.stands();
	}

	/** The script of the whole city, and then the city: what is near comes first. */
	private async follows(): Promise<void> {
		const { coming, first, stay } = this;
		this.views = await script(() => import('./views'));
		if (this.over) return;
		const city = new this.views.City(first);
		const { x, z } = this.walker?.mover.view ?? opensAt();
		city.begins = { x, z };
		this.city = city;
		this.controls?.takes(city);
		await city.open(this.files, (name) => {
			coming.says(name);
			stay.builds(name);
		});
		if (this.over) return;
		if (this.walker) await this.views.readies(city, this.walker.mover.view);
		if (this.over) return;
		this.whole = true;
		this.enter();
		this.walker = undefined;
		this.first.forgets();
		this.stands();
	}

	private stands(): void {
		this.coming.over();
		this.stay.stands();
		// For whoever watches the page from outside (film/visit.ts).
		this.host.dataset.whole = '';
	}

	/** Shows what is wanted, as far as it is there: whoever walks already goes on without a break. */
	private enter(): void {
		const { canvas, city, host, stay, views, walker } = this;
		if (this.over) return;
		if (this.wanted === 'story') {
			// A film needs all of it. Until then whoever walked goes on walking.
			if (!this.whole) return;
			this.rest();
			this.leave = views!.story(city!, canvas, host, stay);
		} else if (this.whole) {
			const given = this.controls;
			this.controls = undefined;
			this.rest();
			const on = given && walker ? { given, walker } : undefined;
			this.leave = views!.explore(city!, canvas, host, stay, on);
		} else if (walker && !this.controls) this.walks(walker);
	}

	private walks(walker: Walker): void {
		const { canvas, drawn, host, stay } = this;
		const up = this.grows?.();
		this.grows = undefined;
		this.rest();
		this.controls = new Controls(drawn, walker, canvas, host, stay, START, up);
		const word = stay.greeting();
		if (word) this.controls.tips.tell(word, 9);
	}

	/** Whoever moves already goes on: what is there stays, and only what was to come does not. */
	private fails(error: unknown): void {
		if (this.over) return;
		if (!this.walker) {
			this.rest();
			this.stay.fail(error);
			return;
		}
		console.warn('the city is not whole:', error);
		this.coming.over();
		if (isLost(error)) this.stay.old = true;
		else this.controls?.tips.tell('A part of the city did not come. Loading the page again helps.');
	}

	private rest(): void {
		this.grows?.();
		this.leave?.();
		this.controls?.dispose();
		this.grows = this.leave = this.controls = undefined;
	}

	show(view: ViewName): void {
		this.wanted = view;
		this.enter();
	}

	close(): void {
		this.closed = true;
		this.rest();
		this.stay.dispose();
		this.first.arrival.end();
		this.first.renderer.dispose();
		delete this.host.dataset.whole;
		this.host.replaceChildren();
	}

	/** The graphics card is gone, and whatever draws stops. */
	stops(): void {
		this.rest();
		this.coming.over();
	}
}

export function open(host: HTMLElement, files: Files, wanted: ViewName): Stage {
	host.classList.add('munich');
	const canvas = el('canvas', { tabIndex: 0 });
	canvas.setAttribute('aria-label', 'Munich in 3D');
	let page: Page | undefined;
	const stay = new Stay(canvas, () => page?.stops());
	host.append(canvas, credit(), stay.notice.card);
	if (stay.weight === 'none') return empty(host, stay, canvas);
	page = new Page(host, canvas, stay, stay.files(files), wanted);
	return page;
}
