// One thing, large: it stands on a wide square under the city's own sky, beside a person. One goes
// around it, comes close, changes the day, moves its numbers, and draws an older version across it.
import { Governor } from '../../engine/governor';
import { el, everyFrame } from '../../ui/dom';
import { CORNER, type Day, together } from './day';
import { type Covered, orbit, reachOf } from './frame';
import type { Gallery } from './gallery';
import { hands } from './hands';
import { knobsOf, write } from './knobs';
import { AHEAD, type Opened } from './link';
import type { Pictures } from './pictures';
import { growRows, worldRows } from './sheet';
import { divider, printOf, type Strip, strip, titlesOf } from './strip';
import type { Sight, Size } from './studio';
import { nameOf, type Numbers, type Thing, today, type Version, type Wish } from './thing';
import { LOOKS } from './wall';

/** What the page does for an opened thing: links, the city, closing. */
export type Ways = {
	close(): void;
	/** The view has changed: the link follows. */
	changed(): void;
	/** Buttons that lead out of here, for the version that is chosen now. */
	doors(thing: Thing, chosen: () => Version): HTMLElement;
};
export type Tools = { gallery: Gallery; pictures: Pictures; day: Day };

/** Pictures after a change until light and shadows have settled. */
const SETTLE = 3;
const SMALL: Size = { width: 256, height: 256, looks: LOOKS.still };

export class OpenedThing {
	readonly root = el('section', { className: 'library-open', tabIndex: -1 });
	private readonly stage = el('div', { className: 'library-stage' });
	private readonly foot = el('div', { className: 'library-foot' });
	private readonly governor = new Governor(Math.min(devicePixelRatio, 1.5));
	private readonly line = divider(
		() => 1 - this.covered().right,
		(share) => {
			this.opened.wipe = share;
			this.touched();
		}
	);
	private readonly said = el('p', { className: 'library-said' });
	private readonly trouble = el('p', { className: 'library-trouble', hidden: true });
	private readonly memory = el('div', { className: 'library-memory', hidden: true });
	private readonly names = [el('span'), el('span')] as const;
	private readonly stop: (() => void)[] = [];
	private versions: readonly Version[];
	private strip: Strip;
	private sheet = el('div', { className: 'library-sheet' });
	private shown?: Sight;
	private frees: (() => void)[] = [];
	private asked = 0;
	private soon = 0;
	private later = 0;
	private time = 0;
	/** Pictures still to draw. Whoever asked for less motion gets one only when something changed. */
	private fresh = SETTLE;
	private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
	private printed = false;
	private gone = false;

	constructor(
		private readonly tools: Tools,
		private readonly thing: Thing,
		readonly opened: Opened,
		private readonly ways: Ways
	) {
		this.versions = thing.versions;
		this.strip = strip(this.versions, (version) => this.pick(version));
		this.lay();
		void this.start();
	}

	private find = (name: string): Version | undefined =>
		name ? this.versions.find((v) => v.name === name) : undefined;
	/** The right side of the line, and the left one if two are compared. */
	private get right(): Version {
		const version = this.find(this.opened.version);
		return version && !version.print ? version : today(this.thing);
	}
	private get left(): Version | undefined {
		const version = this.find(this.opened.beside);
		return version?.print ? undefined : version;
	}
	/** Whose numbers are moved, and which one the city would get. */
	private readonly chosen = (): Version => this.left ?? this.right;

	private lay(): void {
		const { root, stage, foot, thing, line, said, trouble, names, memory, ways } = this;
		const back = el('button', {
			type: 'button',
			className: 'library-back',
			textContent: 'All things'
		});
		back.onclick = () => ways.close();
		const title = el('h1', { textContent: thing.name });
		title.id = 'library-title';
		root.setAttribute('aria-labelledby', title.id);
		names[0].className = 'library-side left';
		names[1].className = 'library-side right';
		trouble.setAttribute('role', 'status');
		this.strip.row.hidden = this.versions.length < 2;
		foot.append(this.strip.row, ways.doors(thing, this.chosen));
		const { canvas } = this.tools.gallery;
		canvas.className = 'library-canvas';
		canvas.setAttribute('role', 'img');
		canvas.setAttribute('aria-label', `${thing.name}, with a person beside it`);
		line.line.append(...names);
		stage.append(canvas, line.line);
		root.append(stage, el('header', {}, back, title, said), this.sheet, trouble, memory, foot);
		this.stop.push(hands(stage, this.opened.look, () => this.touched()));
		root.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') ways.close();
		});
	}

	private touched(): void {
		this.fresh = SETTLE;
		clearTimeout(this.soon);
		this.soon = window.setTimeout(this.ways.changed, 250);
	}

	private async start(): Promise<void> {
		const { root, stage, governor } = this;
		await this.stand();
		if (this.gone) return;
		const resize = () => {
			const { clientWidth: w, clientHeight: h } = stage;
			if (w && h) this.tools.day.size(w, h, governor.ratio);
			this.line.set(this.opened.wipe);
			this.fresh = SETTLE;
		};
		const watch = new ResizeObserver(resize);
		watch.observe(stage);
		resize();
		this.stop.push(
			() => watch.disconnect(),
			everyFrame(
				(dt, ms) => {
					if (this.calm.matches && this.fresh-- <= 0) return;
					if (governor.frame(ms)) resize();
					this.draw(this.calm.matches ? 0 : dt);
				},
				() => governor.pause()
			)
		);
		root.classList.add('there');
		await this.recall();
		await this.prints();
		this.printed = true;
	}

	private draw(dt: number): void {
		const { stage, opened, shown, tools } = this;
		const { clientWidth: w, clientHeight: h } = stage;
		if (!w || !h || !shown) return;
		this.time += dt;
		const covered = this.covered();
		const pose = orbit(together(shown), opened.look, w / h, covered);
		const wipe = this.left ? opened.wipe * (1 - covered.right) : 0;
		tools.day.draw(opened.world, pose, this.time, dt, wipe);
	}

	/** Beside the sheet and over the foot, not behind them. On a phone they lie below the picture. */
	private covered(): Covered {
		const { sheet, foot, shown, stage } = this;
		const { clientWidth: w, clientHeight: h } = stage;
		if (shown?.object.under || !w || !h) return { right: 0, below: 0 };
		const right = sheet.offsetLeft > w * 0.4 ? (w - sheet.offsetLeft) / w : 0;
		const below = foot.offsetTop < h - 1 ? Math.min((foot.offsetHeight * 0.8) / h, 0.3) : 0;
		return { right, below };
	}

	/** Whether everything asked for has been drawn, for a tool that takes pictures. */
	get settled(): boolean {
		return this.printed && this.fresh <= 0;
	}

	/** An older version comes in from the left; the one that is right already ends the comparison. */
	private pick(version: Version): void {
		const { opened } = this;
		if (version === this.right) opened.beside = '';
		else {
			opened.beside = version.name;
			if (opened.wipe < 0.1) opened.wipe = 0.5;
		}
		opened.set = {};
		this.ways.changed();
		void this.stand();
	}

	private async wish(version: Version, numbers: Numbers | null): Promise<Wish> {
		const { opened } = this;
		const wish: Wish = { version: version.name, seed: opened.seed };
		if (version !== this.chosen() || !numbers) return wish;
		// Only what a knob of this thing can reach is taken from a link.
		const known = new Set(knobsOf(numbers.limits, numbers.own).map((k) => k.path));
		const moved = Object.entries(opened.set).filter(([path]) => known.has(path));
		if (moved.length)
			wish.numbers = moved.reduce((thing, [path, v]) => write(thing, path, v), numbers.own);
		return wish;
	}

	/** Builds what the view asks for beside what stands there, and changes over once it is ready. */
	private async stand(): Promise<void> {
		const { thing } = this;
		const { gallery } = this.tools;
		const mine = ++this.asked;
		const chosen = this.chosen();
		const numbers = await gallery.source.numbers(thing, chosen.name).catch(() => null);
		const both = [this.right, this.left].filter((v) => v !== undefined);
		const holds: (() => void)[] = [];
		try {
			const sights: Sight[] = [];
			for (const version of both) {
				const wish = await this.wish(version, numbers);
				holds.push(gallery.hold(nameOf(thing, wish)));
				sights.push(await gallery.sight(thing, wish));
			}
			if (mine !== this.asked || this.gone) return holds.forEach((free) => free());
			this.frees.forEach((free) => free());
			this.frees = holds;
			this.put(sights[0]!, sights[1]);
			this.trouble.hidden = true;
		} catch (error) {
			holds.forEach((free) => free());
			if (mine !== this.asked) return;
			if (thing.seen) console.warn(`${thing.id}: ${error}`);
			this.trouble.textContent = this.excuse(chosen);
			this.trouble.hidden = false;
		}
		this.tell();
		this.rows(numbers, chosen.name);
	}

	private put(right: Sight, left?: Sight): void {
		const { look } = this.opened;
		// One walks into a street, and around everything else.
		const usual = look.turn === AHEAD.turn && look.tilt === AHEAD.tilt && look.near === AHEAD.near;
		if (right.object.under && usual) Object.assign(look, CORNER);
		this.shown = right;
		this.thing.reach = reachOf(right.box);
		this.tools.day.stand(right, left);
		this.fresh = SETTLE;
	}

	/** Names, sentences and the print of a memory, for what stands there now. */
	private tell(): void {
		const { left, right, opened, thing, line, names, versions, memory } = this;
		const titles = titlesOf(versions);
		const title = (v: Version) => titles[versions.indexOf(v)] ?? '';
		line.line.hidden = !left;
		line.set(opened.wipe);
		names[0].textContent = left ? title(left) : '';
		names[1].textContent = left ? title(right) : '';
		const picked = this.find(opened.beside) ?? right;
		const said = picked.print ? [thing.says] : [picked.says || thing.says, picked.broke];
		this.said.textContent = said.filter(Boolean).join(' ');
		this.strip.mark(picked.name);
		memory.hidden = !picked.print;
		if (!picked.print) return;
		const { says } = picked;
		const words = says.includes(title(picked)) ? says : `${title(picked)}. ${says}`;
		memory.replaceChildren(printOf(picked.print), el('p', { textContent: words }));
	}

	/** Why there is nothing to see, in words for somebody who does not build cities. */
	private excuse(version: Version): string {
		const { thing, opened } = this;
		if (!thing.seen && thing.slot) return 'This is the city itself. It is seen from inside.';
		if (!thing.seen) return 'This one works unseen: there is nothing to put on the ground.';
		if (Object.keys(opened.set).length) return 'With these numbers it falls apart.';
		return version === today(thing)
			? 'It could not be set up just now.'
			: 'Nothing here can build this version any more.';
	}

	/** The sliders are made anew only when another version stands there, never under one's finger. */
	private rows(numbers: Numbers | null, of: string): void {
		if (this.sheet.dataset.of === of) return;
		const changed = () => {
			this.touched();
			clearTimeout(this.later);
			this.later = window.setTimeout(() => void this.stand(), 70);
		};
		const again = () => {
			delete this.sheet.dataset.of;
			this.touched();
			void this.stand();
		};
		const { opened, thing } = this;
		// A place is about an hour, a season or a weather: they are among its own numbers.
		const place = !!this.shown?.object.under;
		const sheet = el(
			'div',
			{ className: 'library-sheet' },
			...(place ? [] : [worldRows(opened, () => this.touched())]),
			growRows(numbers, opened, thing.seeded, changed, again)
		);
		sheet.dataset.of = of;
		this.sheet.replaceWith(sheet);
		this.sheet = sheet;
		this.line.set(opened.wipe);
	}

	/** How it looked while it was being made comes after the thing itself: it is a file of its own. */
	private async recall(): Promise<void> {
		const { thing, tools } = this;
		const past = await tools.gallery.source.past(thing).catch(() => []);
		if (this.gone || !past.length) return;
		this.versions = [...past, ...thing.versions].sort(
			(a, b) => +(a === today(thing)) - +(b === today(thing)) || (a.at < b.at ? -1 : 1)
		);
		const line = strip(this.versions, (version) => this.pick(version));
		this.strip.row.replaceWith(line.row);
		this.strip = line;
		this.tell();
	}

	private async prints(): Promise<void> {
		const { thing, tools, versions } = this;
		for (const { name, print } of versions.length > 1 ? versions.toReversed() : []) {
			if (this.gone) return;
			if (print) continue;
			const wish = { version: name, seed: 1 };
			const address = await tools.pictures.of(thing, wish, SMALL).catch(() => '');
			if (address) await this.strip.picture(name, address);
		}
	}

	close(): void {
		this.gone = true;
		this.asked++;
		clearTimeout(this.later);
		clearTimeout(this.soon);
		for (const stop of this.stop) stop();
		for (const free of this.frees) free();
		const { canvas } = this.tools.gallery;
		canvas.removeAttribute('role');
		canvas.removeAttribute('aria-label');
		canvas.remove();
		this.root.remove();
	}
}
