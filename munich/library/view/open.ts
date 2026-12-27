// The library's page: a search field, the families as a row of words, and the wall. A thing that is
// opened lies over it. The address behind the # says all of it, so every view can be sent on.
import { el } from '../../ui/dom';
import { tell, undo, use } from './choices';
import type { Gallery } from './gallery';
import { readLink, type State, written } from './link';
import type { OpenedThing, Ways } from './opened';
import { Pictures } from './pictures';
import { type Source, type Thing, today, type Version } from './thing';
import { written as visit } from './visit';
import { Wall } from './wall';

export type Library = { close(): void; ready: Promise<void>; opened(): OpenedThing | undefined };
export type How = { source: () => Promise<Source>; city: string };

/** Moves softly between two views where the browser can, and at once where it cannot. */
function change(work: () => void): void {
	const page = document as Document & { startViewTransition?(work: () => void): unknown };
	if (page.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
		page.startViewTransition(work);
	else work();
}

class Page implements Library {
	readonly ready: Promise<void>;
	private state: State = readLink(location.hash);
	private readonly field = el('input', { type: 'search', className: 'library-find' });
	private readonly families = el('nav', { className: 'library-families' });
	private readonly count = el('p', { className: 'library-count' });
	private readonly empty = el('p', { className: 'library-empty', hidden: true });
	private readonly front = el('div', { className: 'library-front' });
	private readonly toast = el('p', { className: 'library-toast', hidden: true });
	private readonly stopping = new AbortController();
	private source?: Source;
	private pictures?: Pictures;
	private built?: Promise<Gallery>;
	private wall?: Wall;
	private large?: OpenedThing;
	private fading = 0;
	private came = false;

	constructor(
		private readonly host: HTMLElement,
		private readonly how: How
	) {
		const { field, families, count, empty, front, toast } = this;
		host.classList.add('library');
		field.placeholder = 'What is a city made of?';
		field.setAttribute('aria-label', 'Search the collection');
		field.autocomplete = 'off';
		field.spellcheck = false;
		field.value = this.state.find;
		field.oninput = () => this.look({ find: field.value });
		families.setAttribute('aria-label', 'Families');
		// The row is longer than most screens; a wheel over it moves it sideways.
		families.addEventListener('wheel', (e) => {
			const room = families.scrollWidth - families.clientWidth;
			const to = families.scrollLeft + e.deltaY;
			if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || to <= 0 || to >= room) return;
			e.preventDefault();
			families.scrollLeft = to;
		});
		for (const line of [count, toast]) line.setAttribute('role', 'status');
		front.append(el('header', {}, field, families), count, empty);
		host.append(front, toast);
		const { signal } = this.stopping;
		addEventListener('hashchange', () => this.follow(), { signal });
		window.addEventListener('keydown', (e) => this.key(e), { signal });
		// Whoever came from the wall goes back to it with the same step that the browser's arrow takes.
		front.addEventListener('click', (e) => {
			if (e.target instanceof Element && e.target.closest('a[data-id]')) this.came = true;
		});
		this.ready = this.start();
	}

	private async start(): Promise<void> {
		try {
			const source = await this.how.source();
			if (this.stopping.signal.aborted) return;
			this.source = source;
			// Words first: the code that draws is large, and comes once a picture is missing.
			this.pictures = new Pictures(source, () => this.gallery());
			this.wall = new Wall(this.pictures, source.things, ({ id }) => `#${encodeURIComponent(id)}`);
			this.front.append(this.wall.list);
			this.rows();
			await this.follow();
		} catch (error) {
			this.count.textContent = `The collection could not be opened: ${error instanceof Error ? error.message : error}`;
		}
	}

	private gallery(): Promise<Gallery> {
		this.built ??= import('./gallery').then(({ Gallery }) => new Gallery(this.source!));
		return this.built;
	}

	private rows(): void {
		const names = ['', ...new Set(this.source!.things.map((t) => t.family))];
		this.families.replaceChildren(
			...names.map((name) => {
				const word = el('button', { type: 'button', textContent: name || 'Everything' });
				word.dataset.family = name;
				word.onclick = () => this.look({ family: name });
				return word;
			})
		);
	}

	/** A word typed or a family chosen changes the wall and the address, but adds no step back. */
	private look(more: Partial<State>): void {
		this.state = { ...this.state, ...more };
		this.write();
		this.fill();
	}

	private write(): void {
		const link = written(this.state) || location.pathname + location.search;
		history.replaceState(history.state, '', link);
	}

	private fill(): void {
		const { source, state, wall, count, empty } = this;
		if (!source || !wall) return;
		const found = source.find(state.find, state.family);
		wall.show(found);
		for (const word of this.families.querySelectorAll('button')) {
			const on = String(word.dataset.family === state.family);
			if (on === 'true' && on !== word.getAttribute('aria-pressed'))
				word.scrollIntoView({ block: 'nearest', inline: 'center' });
			word.setAttribute('aria-pressed', on);
		}
		const some = state.find || state.family;
		count.textContent = some ? `${found.length} of ${source.things.length}` : '';
		empty.hidden = found.length > 0;
		empty.textContent = `Nothing here answers to “${state.find}”.`;
	}

	/** Goes where the address points: a tile was followed, somebody went back, or a link came in. */
	private async follow(): Promise<void> {
		const { find, family, opened } = readLink(location.hash);
		if (!this.source) return;
		if (!opened) {
			this.state = { find, family, opened: null };
			this.came = false;
			this.field.value = find;
			this.fill();
			this.shut();
			return;
		}
		this.state = { ...this.state, opened };
		if (!this.wall!.list.childElementCount) this.fill();
		const thing = this.source.things.find((t) => t.id === opened.id);
		if (!thing) return this.away();
		await this.enlarge(thing);
	}

	private async enlarge(thing: Thing): Promise<void> {
		this.wall!.sleep(true);
		const gallery = await this.gallery();
		const [{ OpenedThing }, day] = await Promise.all([import('./opened'), gallery.day()]);
		const { opened } = this.state;
		if (!opened || opened.id !== thing.id || this.stopping.signal.aborted) return;
		const ways: Ways = {
			close: () => this.away(),
			changed: () => this.write(),
			doors: (of, chosen) => this.doors(of, chosen)
		};
		this.large?.close();
		const large = new OpenedThing({ gallery, pictures: this.pictures!, day }, thing, opened, ways);
		this.large = large;
		change(() => {
			this.front.inert = true;
			this.host.append(large.root);
			this.host.classList.add('opened');
		});
		large.root.focus({ preventScroll: true });
	}

	/** Back to the wall: a step back if one came from there, or else a step to it. */
	private away(): void {
		if (this.came) history.back();
		else location.hash = written({ ...this.state, opened: null }) || '#';
	}

	private shut(): void {
		const { large, wall } = this;
		if (!large) return void wall?.sleep(false);
		this.large = undefined;
		change(() => {
			large.close();
			this.front.inert = false;
			this.host.classList.remove('opened');
			wall!.sleep(false);
			wall!.focus(large.opened.id);
		});
	}

	/** Whoever types anywhere means the search field. */
	private key(e: KeyboardEvent): void {
		const { field, large } = this;
		if (large || e.ctrlKey || e.metaKey || e.altKey) return;
		if (e.key === 'Escape' && field.value) {
			field.value = '';
			this.look({ find: '' });
		}
		if (e.target === field || e.key.length !== 1 || !/[\p{L}\p{N}/]/u.test(e.key)) return;
		field.focus();
		if (e.key === '/') e.preventDefault();
	}

	private doors(thing: Thing, chosen: () => Version): HTMLElement {
		const row = el('div', { className: 'library-doors' });
		const add = (textContent: string, work: () => void) => {
			const button = el('button', { type: 'button', textContent });
			button.onclick = work;
			row.append(button);
		};
		const [place] = thing.places;
		if (place)
			add('Where it stands', () => {
				location.assign(this.how.city + visit(place, thing.reach ?? 12));
			});
		const { slot } = thing;
		if (slot && thing.versions.length > 1)
			add('Use it here', () => {
				const version = chosen();
				use(localStorage, slot, version === today(thing) ? null : version.name);
				tell();
				this.say(`${thing.name}: chosen for your city.`, () => {
					undo(localStorage);
					tell();
					this.say('Taken back.');
				});
			});
		add('Copy the link', () => {
			this.write();
			navigator.clipboard.writeText(location.href).then(
				() => this.say('The link is copied.'),
				() => this.say(location.href)
			);
		});
		return row;
	}

	private say(text: string, back?: () => void): void {
		const { toast } = this;
		clearTimeout(this.fading);
		toast.replaceChildren(text);
		if (back) {
			const button = el('button', { type: 'button', textContent: 'Undo' });
			button.onclick = back;
			toast.append(' ', button);
		}
		toast.hidden = false;
		this.fading = window.setTimeout(() => (toast.hidden = true), back ? 9000 : 3500);
	}

	opened = () => this.large;

	close(): void {
		this.stopping.abort();
		this.large?.close();
		this.wall?.dispose();
		this.pictures?.dispose();
		void this.built?.then((gallery) => gallery.dispose());
		this.host.classList.remove('library', 'opened');
		this.host.replaceChildren();
	}
}

export const openLibrary = (host: HTMLElement, how: How): Library => new Page(host, how);
