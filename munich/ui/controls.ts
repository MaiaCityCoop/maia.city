// What one has in hand from the first picture on, and keeps while the city comes: stick, keys and
// fingers, the two ways of the zoom, the menu with the hour, the weather and the places. First the
// one who walks over the bare city is moved by it (stream/early/walker.ts), and later whoever walks,
// rides and swims through the whole one (ui/explore.ts), without a finger having to be lifted.
import type { City, Stats } from '../engine/city';
import { type Governor, reflect } from '../engine/governor';
import { placedAt } from '../engine/move/camera';
import { dive, goTo, rise } from '../engine/move/flight';
import { type Mover, type Town, zoomTo } from '../engine/move/mover';
import type { Cam, Wish } from '../engine/move/wish';
import { BOUND } from '../engine/stream/budget';
import { fovOn, type View } from '../engine/zoom';
import type { Layer, Season, Weather, World } from '../film/types';
import { addressBar, readAddress } from './address';
import { choices, el, everyFrame, press, slider } from './dom';
import { Input } from './input';
import { arrives } from './link';
import { Menu } from './menu';
import { opensFair } from './move/fair';
import { holdStill } from './move/still';
import { Tips } from './move/tips';
import { Ways } from './move/ways';
import { type Goal, PLACES } from './places';
import { lifted, sinks } from './sky';
import type { Stay } from './stay';
import { reopen } from './stay/again';

export const ALL: Layer[] = [
	...(['map', 'blocks', 'trees', 'facades', 'weather', 'traffic', 'people'] as const),
	'rooms'
];

const SEASONS: { value: Season; label: string }[] = [
	{ value: 'spring', label: 'Spring' },
	{ value: 'summer', label: 'Summer' },
	{ value: 'autumn', label: 'Autumn' },
	{ value: 'winter', label: 'Winter' }
];
const WEATHERS: { value: Weather; label: string }[] = [
	{ value: 'clear', label: 'Sun' },
	{ value: 'cloudy', label: 'Clouds' },
	{ value: 'overcast', label: 'Grey' },
	{ value: 'rain', label: 'Rain' },
	{ value: 'storm', label: 'Storm' },
	{ value: 'snow', label: 'Snow' },
	{ value: 'fog', label: 'Fog' }
];

export const clock = (h: number) => {
	const minutes = Math.round(h * 60) % 1440;
	return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/** Seconds on the free city's clock when it opens: after those a film shows, for what somebody does
 * in the road must never get into a film. */
export const START = 1200;
/** Metres and turn between two frames from which on somebody is on the move: then the picture has all
 * of the time, and what is still being built only what is left of it (render/arrival.ts). */
const STIRS = 2e-3;
/** Seconds after the last stir in which nobody counts as resting yet. */
const RESTS = 0.6;

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Whoever is moved, and the city as far as they have it. */
export type Walks = {
	readonly mover: Mover;
	readonly town: Town;
	/** How close the picture may begin. */
	readonly lens: number;
	step(wish: Wish, dt: number, time: number): Cam;
	/** Draws what belongs to them, with the camera in its place. */
	update(time: number): void;
};
/** Whatever is drawn: the first picture or the whole city. */
export type Drawn = Pick<
	City,
	'arrival' | 'camera' | 'draw' | 'quality' | 'set' | 'show' | 'size' | 'stand' | 'stream'
>;
/** What the whole city adds to every frame, and to every half second. */
export type More = {
	frame(time: number, dt: number): void;
	tells(time: number, stats: Stats): void;
	/** Whether a place of the menu has what it is known for, and whether the way there is another
	 * one than through this city. */
	offers(goal: Goal): boolean;
	goes(goal: Goal): boolean;
	/** Whether a place a link names lies beyond what this page can ever show. */
	leaves(to: View): boolean;
	/** Whether somebody rides, plays or swims. */
	busy(): boolean;
};

/** What the picture costs, twice a second. */
const told = (stats: Stats, governor: Governor, page: HTMLElement): string => {
	const { fps, quality } = governor;
	const size = governor.size(page.clientWidth, page.clientHeight);
	return `${fps?.toFixed(fps < 10 ? 1 : 0) ?? '…'} fps, ${size}, ${quality}, ${stats.calls} draws, ${(stats.triangles / 1e6).toFixed(1)} M triangles`;
};

const light = (): World =>
	readAddress(location.hash)?.world ?? { hour: 10, season: 'summer', weather: 'clear' };

export class Controls {
	readonly input: Input;
	readonly world = light();
	readonly governor: Governor;
	readonly tips = new Tips();
	readonly meter = el('output', { className: 'munich-meter' });
	readonly panel = el('section', { className: 'munich-panel' });
	readonly menu: Menu;
	/** What lies behind the fold of the menu, and the rows of it one can be sent to. */
	readonly folded = el('details', { className: 'munich-more' });
	readonly season: HTMLElement;
	readonly weather: HTMLElement;
	readonly places: HTMLElement;
	readonly hour;
	readonly zoom;
	time = START;
	private more?: More;
	private readonly ways: Ways;
	private readonly address = addressBar();
	private readonly own: HTMLElement[];
	private readonly stop: () => void;
	private readonly watches: ResizeObserver[] = [];
	private readonly began: number;
	private shown = 0;
	private stirred = 0;

	constructor(
		private city: Drawn,
		private walks: Walks,
		readonly canvas: HTMLCanvasElement,
		readonly host: HTMLElement,
		private readonly stay: Stay,
		from = START,
		/** How far up the eye looks at first, for whoever has only seen the sky so far (sky.ts). */
		private up = 0
	) {
		this.time = this.began = this.stirred = from;
		this.input = new Input(canvas);
		const { signal, stick } = this.input;
		this.governor = stay.governor();
		const { world } = this;
		this.zoom = slider(
			'Zoom',
			{ min: 0, max: 1, step: 0.001, value: this.mover.view.zoom },
			(v) => (v < 0.12 ? 'Street' : v < 0.5 ? 'Rooftops' : 'City'),
			(v) => zoomTo(this.mover, v, this.town)
		);
		const hours = { min: 0, max: 24, step: 0.05, value: world.hour };
		this.hour = slider('Time', hours, clock, (v) => void (world.hour = v));
		this.season = choices('Season', SEASONS, world.season, (v) => void (world.season = v));
		this.weather = choices('Weather', WEATHERS, world.weather, (v) => void (world.weather = v));
		this.places = this.goals();
		this.fills();
		this.ways = this.updown();
		const credit = host.querySelector<HTMLElement>('.munich-credit');
		this.menu = new Menu(host, this.panel, credit ? [credit, this.meter] : [this.meter], signal);
		const tools = [stick.base, this.ways.box, this.menu.button, this.panel];
		this.own = [this.meter, this.tips.line, ...tools];
		host.append(this.tips.line, ...tools);
		holdStill(host, signal);
		addEventListener('hashchange', () => this.links(), { signal });
		// Whatever only failed for want of a net is asked for at once.
		addEventListener('online', () => this.city.stream?.keeper.tries.forget(), { signal });
		// Whoever goes on playing wants the picture back.
		canvas.addEventListener('pointerdown', () => this.menu.fold(false), { signal });
		this.watch(host, () => this.size());
		// What lies over the panel keeps clear of it, however high it is.
		const high = () => host.style.setProperty('--panel', `${this.panel.offsetHeight}px`);
		this.watch(this.panel, high);
		this.mover.calm = still() ? 0 : 1;
		city.show(ALL);
		canvas.focus({ preventScroll: true });
		this.stop = everyFrame(
			stay.steady((dt, ms) => this.frame(dt, ms)),
			() => this.governor.pause()
		);
	}

	get mover(): Mover {
		return this.walks.mover;
	}
	get town(): Town {
		return this.walks.town;
	}
	/** Whether the frames of a city that is still being built belong to somebody on the move. */
	get stirs(): boolean {
		return this.time - this.stirred < RESTS;
	}

	/** From the next frame on it is this city that is drawn, and it is moved for whoever `walks`. */
	takes(city: Drawn, walks = this.walks): void {
		walks.mover.calm = this.mover.calm;
		[this.city, this.walks] = [city, walks];
		this.size();
	}

	/** The whole city has more to do and to say. */
	joins(more: More): void {
		this.more = more;
		PLACES.forEach((goal, i) => {
			(this.places.children[i] as HTMLElement).hidden = !more.offers(goal);
		});
	}

	/** Something of the whole city joins the others on the screen, and leaves with them. */
	adds(...nodes: HTMLElement[]): void {
		this.own.push(...nodes);
		this.panel.before(...nodes.filter((node) => !node.isConnected && node !== this.panel));
	}

	/** Gives the picture back, with a word if something was in vain. */
	readonly done = (vain: string): void => {
		this.menu.fold(false);
		this.canvas.focus({ preventScroll: true });
		if (vain) this.tips.tell(vain);
	};

	private watch(node: HTMLElement, then: () => void): void {
		const watch = new ResizeObserver(then);
		watch.observe(node);
		this.watches.push(watch);
	}

	private goals(): HTMLElement {
		const row = el('div', { className: 'munich-choices' });
		for (const goal of PLACES) {
			const b = el('button', { type: 'button', textContent: goal.label });
			b.onclick = () => {
				const { mover } = this;
				if (goal.fair) this.opens();
				if (goal.look !== undefined) mover.view.yaw = (goal.look * Math.PI) / 180;
				if (this.more?.goes(goal)) return;
				goTo(mover, ...goal.at, this.town);
				this.done('');
			};
			row.append(b);
		}
		return row;
	}

	/** Another link was opened in the same tab: one goes there, in the light it names. */
	private links(): void {
		const link = readAddress(location.hash);
		if (!link) return;
		// A small city that is built around one place has nothing there (engine/stream/budget.ts).
		const far = this.more ? this.more.leaves(link.view) : !!this.stay.rung && BOUND.length > 0;
		if (far) {
			reopen();
			return;
		}
		arrives(this.mover, link.view, this.town);
		this.hour.set((this.world.hour = link.world.hour));
		press(this.season, link.world.season);
		press(this.weather, link.world.weather);
	}

	/** Makes it a day on which the fair is open. */
	opens(): void {
		opensFair(this.world, this.season, this.hour.set);
	}

	private fills(): void {
		const { folded } = this;
		folded.append(
			el('summary', { textContent: 'Season, weather and places' }),
			this.season,
			this.weather,
			this.places
		);
		const pictures = this.stay.pictures(this.governor, () => this.size());
		this.panel.append(this.hour.row, this.zoom.row, pictures, folded);
	}

	/** The two buttons up over the roofs and down again. */
	private updown(): Ways {
		const shape = () => this.host.clientWidth / this.host.clientHeight;
		return new Ways(
			() => rise(this.mover, shape(), this.town),
			() => dive(this.mover, 0, 0, shape(), this.town) || zoomTo(this.mover, 0, this.town)
		);
	}

	/** Makes the picture as large as its page, and as fine as the governor lets it be. */
	private size(): void {
		const { city, governor, host } = this;
		city.quality = governor.quality;
		reflect(governor.mirrors);
		city.size(host.clientWidth, host.clientHeight, governor.ratio, governor.screen);
	}

	/** Brings the camera to where the mover's eyes are. */
	private look(): void {
		const { city, walks } = this;
		const { cam } = walks.mover;
		const seen = placedAt(cam);
		seen.fov = fovOn(seen.fov, city.camera.aspect);
		city.stand(lifted(seen, this.up));
		if (cam.roll) city.camera.rotateZ(-cam.roll);
		const near = walks.lens;
		if (city.camera.near === near) return;
		city.camera.near = near;
		city.camera.updateProjectionMatrix();
	}

	/** Notes whether somebody moves, looks round or glides somewhere. */
	private stir(was: Readonly<Cam>, now: Cam): void {
		const went = Math.abs(now.x - was.x) + Math.abs(now.y - was.y) + Math.abs(now.z - was.z);
		const turned = Math.abs(now.yaw - was.yaw) + Math.abs(now.pitch - was.pitch);
		if (went + turned > STIRS) this.stirred = this.time;
		this.city.arrival.stirs = this.stirs;
	}

	private readonly was = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 } as Cam;

	private frame(dt: number, ms: number): void {
		const { input, governor, world, was } = this;
		const { city, walks } = this;
		const { mover, town } = walks;
		const time = (this.time += dt);
		const wish = input.update(dt, mover);
		input.lead(mover, town);
		if (governor.frame(ms, city.arrival.watched)) this.size();
		city.set(world, world.hour, time - this.began < 0.2 ? 0 : dt);
		const cam = walks.step(wish, dt, time);
		this.stir(was, cam);
		Object.assign(was, cam);
		this.up = sinks(this.up, dt);
		this.look();
		const { classList } = input.stick.base;
		classList.toggle('far', mover.view.zoom > 0.1 && mover.way === 'foot');
		walks.update(time);
		this.ways.show(mover);
		if (this.more) this.more.frame(time, dt);
		else this.tips.show({ m: mover, say: mover.hint } as never, dt, input.stick.touch);
		const stats = city.draw(time, dt);
		if (time - this.shown < 0.5) return;
		this.shown = time;
		this.zoom.set(mover.view.zoom);
		this.address(mover.view, world);
		this.meter.textContent = told(stats, governor, this.host);
		this.more?.tells(time, stats);
		const lost = this.stay.old || !!city.stream?.keeper.lost;
		this.stay.fresh.look(lost, this.more?.busy() ? 0 : time - this.stirred);
	}

	dispose(): void {
		this.stop();
		this.city.arrival.stirs = undefined;
		reflect(true);
		for (const watch of this.watches) watch.disconnect();
		this.input.dispose();
		for (const node of this.own) node.remove();
	}
}
