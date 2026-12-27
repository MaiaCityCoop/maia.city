// The wall: one long shelf after another, everything of the city on it. Pictures are drawn one by
// one, what is on screen first. The thing under the pointer, or the one the keyboard stands on,
// comes alive and turns; on a phone it is the one in the middle of the screen.
import { el, everyFrame } from '../../ui/dom';
import { STILL } from './frame';
import type { Gallery } from './gallery';
import type { Pictures } from './pictures';
import type { Sight, Size } from './studio';
import { nameOf, type Thing, today, type Wish } from './thing';

/** Degrees a second: slow enough to look, quick enough to see that it turns. */
const PACE = 26;
/** Looks in a still picture and in a moving one. */
export const LOOKS = { still: 16, moving: 4 };

type Tile = { thing: Thing; item: HTMLLIElement; link: HTMLAnchorElement; image: HTMLImageElement };
type Live = {
	tile: Tile;
	turn: number;
	pace: number;
	leaving: boolean;
	/** Lets go of the thing and takes the canvas away. */
	free?: () => void;
};

export const fresh = (thing: Thing): Wish => ({ version: today(thing).name, seed: 1 });

/** What cannot be shown stands on the shelf as a card with its one sentence. */
const cardOf = (thing: Thing): HTMLElement =>
	el('span', { className: 'library-card', textContent: thing.says || thing.name });

export class Wall {
	readonly list = el('ul', { className: 'library-wall' });
	private readonly tiles = new Map<string, Tile>();
	private shown: Tile[] = [];
	private readonly near = new Set<Tile>();
	private readonly waiting = new Set<Tile>();
	private readonly watch: IntersectionObserver;
	private readonly stopping = new AbortController();
	private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
	private readonly touch = matchMedia('(hover: none)');
	private live?: Live;
	private drawing = false;
	private stirred = 0;
	private asleep = false;

	constructor(
		private readonly pictures: Pictures,
		things: readonly Thing[],
		private readonly address: (thing: Thing) => string
	) {
		this.list.setAttribute('aria-label', 'Things the city is made of');
		this.watch = new IntersectionObserver((seen) => this.saw(seen), { rootMargin: '30% 0px' });
		for (const thing of things) this.tiles.set(thing.id, this.tile(thing));
		const { signal } = this.stopping;
		const { list } = this;
		const over = (e: Event) => this.tileAt(e.target);
		list.addEventListener('pointerover', (e) => e.pointerType !== 'touch' && this.wake(over(e)), {
			signal
		});
		list.addEventListener('pointerleave', () => this.wake(undefined), { signal });
		list.addEventListener('focusin', (e) => this.wake(over(e)), { signal });
		list.addEventListener('focusout', () => this.wake(undefined), { signal });
		list.addEventListener('keydown', (e) => this.key(e), { signal });
		let rest = 0;
		const scrolled = () => {
			clearTimeout(rest);
			rest = window.setTimeout(() => this.touch.matches && this.wake(this.middle()), 220);
		};
		addEventListener('scroll', scrolled, { signal, passive: true, capture: true });
		const stirred = () => {
			this.stirred = performance.now();
		};
		for (const what of ['scroll', 'pointermove', 'keydown'])
			addEventListener(what, stirred, { signal, passive: true, capture: true });
	}

	private tile(thing: Thing): Tile {
		const image = el('img', { alt: '', draggable: false, decoding: 'async' });
		const link = el(
			'a',
			{ href: this.address(thing) },
			el('span', { className: 'library-stand' }, thing.seen ? image : cardOf(thing)),
			el('span', { className: 'library-name', textContent: thing.name })
		);
		link.dataset.id = thing.id;
		const tile = { thing, link, image, item: el('li', {}, link) };
		if (thing.seen) this.waiting.add(tile);
		else tile.item.classList.add('there', 'unseen');
		this.watch.observe(tile.item);
		return tile;
	}

	private tileAt(target: EventTarget | null): Tile | undefined {
		const link = target instanceof Element ? target.closest<HTMLElement>('a[data-id]') : null;
		return link ? this.tiles.get(link.dataset.id!) : undefined;
	}

	private middle(): Tile | undefined {
		const [x, y] = [innerWidth / 2, innerHeight / 2];
		return this.tileAt(document.elementFromPoint(x, y));
	}

	/** Puts these things on the wall, in this order. */
	show(things: readonly Thing[]): void {
		const next = things.map(({ id }) => this.tiles.get(id)!);
		// The same tiles stay where they are, or whoever comes back would lose the one they were on.
		const same = next.length === this.shown.length && next.every((t, i) => t === this.shown[i]);
		if (same && next.length) return;
		this.shown = next;
		this.wake(undefined);
		this.list.replaceChildren(...this.shown.map(({ item }) => item));
	}

	focus(id: string): void {
		this.tiles.get(id)?.link.focus();
	}

	private saw(seen: IntersectionObserverEntry[]): void {
		for (const { target, isIntersecting } of seen) {
			const tile = this.tileAt((target as HTMLElement).firstElementChild);
			if (!tile) continue;
			if (isIntersecting) this.near.add(tile);
			else this.near.delete(tile);
		}
		void this.draw();
	}

	private size(looks: number): Size {
		const css = this.shown[0]?.image.parentElement?.clientWidth || 240;
		const sharp = Math.min(devicePixelRatio, 2);
		const width = Math.min(Math.ceil((css * sharp) / 128) * 128, 512);
		return { width, height: width, looks };
	}

	/** Building a church takes a moment. What nobody sees yet waits until nobody moves anything. */
	private get quiet(): boolean {
		return !this.live && !document.hidden && performance.now() - this.stirred > 1200;
	}

	/** Draws what is missing: first what one sees, from the top, then all the rest. */
	private async draw(): Promise<void> {
		if (this.drawing) return;
		this.drawing = true;
		while (!this.asleep && !this.stopping.signal.aborted) {
			const seen = this.shown.find((t) => this.near.has(t) && this.waiting.has(t));
			const next = seen ?? this.shown.find((t) => this.waiting.has(t));
			if (!next) break;
			if (!seen && !this.quiet) {
				await new Promise((resolve) => setTimeout(resolve, 300));
				continue;
			}
			this.waiting.delete(next);
			const { thing, image, item } = next;
			try {
				image.src = await this.pictures.of(thing, fresh(thing), this.size(LOOKS.still));
				await image.decode();
				item.classList.add('there');
			} catch (error) {
				item.classList.add('missing');
				image.replaceWith(cardOf(thing));
				console.warn(`${thing.id} has no picture: ${error}`);
			}
		}
		this.drawing = false;
	}

	/** While a thing stands open the wall sleeps, and the renderer belongs to that thing. */
	sleep(asleep: boolean): void {
		this.asleep = asleep;
		this.drop();
		if (!asleep) void this.draw();
	}

	private wake(tile: Tile | undefined): void {
		const { live } = this;
		if (this.asleep || live?.tile === tile) return void (live && (live.leaving = !tile));
		if (!tile) return void (live && (live.leaving = true));
		this.drop();
		if (this.calm.matches || tile.item.matches('.missing, .unseen')) return;
		const mine: Live = { tile, turn: STILL, pace: 0, leaving: false };
		this.live = mine;
		// A pointer that only passes by builds nothing.
		window.setTimeout(() => this.live === mine && void this.enliven(mine), 90);
	}

	private async enliven(live: Live): Promise<void> {
		const { thing } = live.tile;
		const wish = fresh(thing);
		const gallery = await this.pictures.gallery();
		const release = gallery.hold(nameOf(thing, wish));
		const sight = await gallery.sight(thing, wish).catch(() => undefined);
		if (sight && this.live === live) this.start(live, gallery, sight, release);
		else release();
	}

	private start(live: Live, gallery: Gallery, sight: Sight, release: () => void): void {
		const { canvas, renderer, studio } = gallery;
		const { tile } = live;
		const size = this.size(LOOKS.moving);
		renderer.setPixelRatio(1);
		renderer.setSize(size.width, size.height, false);
		let time = 0;
		const draw = (dt: number) => {
			time += dt;
			this.swing(live, dt);
			studio.draw(sight, size, live.turn, time);
		};
		draw(0);
		canvas.className = 'library-live';
		const stand = tile.image.parentElement!;
		stand.append(canvas);
		tile.item.classList.add('alive');
		const stop = everyFrame(
			(dt) => {
				draw(dt);
				if (live.leaving && live.pace === 0) this.drop();
			},
			() => {}
		);
		live.free = () => {
			stop();
			release();
			tile.item.classList.remove('alive');
			if (canvas.parentElement === stand) canvas.remove();
		};
	}

	/** Turns on, or comes home the short way once the pointer has left. */
	private swing(live: Live, dt: number): void {
		if (!live.leaving) {
			live.pace += (PACE - live.pace) * Math.min(dt * 3, 1);
			live.turn = (live.turn + live.pace * dt) % 360;
			return;
		}
		const home = ((((STILL - live.turn) % 360) + 540) % 360) - 180;
		live.pace = home * 5;
		if (Math.abs(home) < 0.4) [live.turn, live.pace] = [STILL, 0];
		else live.turn += live.pace * Math.min(dt, 0.1);
	}

	private drop(): void {
		const { live } = this;
		this.live = undefined;
		live?.free?.();
	}

	/** Arrow keys go over the wall as one sees it, row by row. */
	private key(e: KeyboardEvent): void {
		const from = this.shown.indexOf(this.tileAt(e.target)!);
		if (from < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
		const top = this.shown[0]!.item.offsetTop;
		const across = this.shown.findIndex(({ item }) => item.offsetTop > top);
		const row = across < 0 ? this.shown.length : across;
		const to = {
			ArrowRight: from + 1,
			ArrowLeft: from - 1,
			ArrowDown: from + row,
			ArrowUp: from - row,
			Home: 0,
			End: this.shown.length - 1
		}[e.key];
		if (to === undefined) return;
		e.preventDefault();
		this.shown[Math.min(Math.max(to, 0), this.shown.length - 1)]!.link.focus();
	}

	dispose(): void {
		this.stopping.abort();
		this.drop();
		this.watch.disconnect();
	}
}
