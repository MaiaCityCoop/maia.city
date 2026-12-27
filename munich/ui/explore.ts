// The free city: one zoom from the skyline to the street, and sliders for hour, season and weather.
import type { City, Stats } from '../engine/city';
import { type Governor, reflect } from '../engine/governor';
import type { Spot, Wanted } from '../engine/guest/spots';
import { coming } from '../engine/guest/coming';
import { sights, takeTo } from '../engine/guest/taken';
import { Moving } from '../engine/move';
import { placedAt } from '../engine/move/camera';
import { dive, goTo, rise } from '../engine/move/flight';
import { stand, zoomTo } from '../engine/move/mover';
import { stadiumRooms } from '../engine/stadium/seam';
import { isOpen } from '../engine/wiesn/fest';
import { fovOn, type View, WALK } from '../engine/zoom';
import type { Layer, Season, Weather, World } from '../film/types';
import { GameBoard } from '../modules/play/board';
import { addressBar, readAddress } from './address';
import { choices, el, everyFrame, slider } from './dom';
import { foundRow } from './found';
import { Input } from './input';
import { Menu } from './menu';
import { opensFair, softener, swayRow } from './move/beer';
import { HintButton } from './move/hint';
import { holdStill } from './move/still';
import { Tips } from './move/tips';
import { Ways } from './move/ways';
import { NONE, RIDES } from './move/words';
import { PLACES } from './places';
import type { Stay } from './stay';
import { reopen, store } from './stay/again';
import { type At, Travel } from './travel';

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

/**
 * Whoever has moved here before is still where they were, and the clock has gone on. It starts
 * after the seconds a film shows: what somebody does in the road must never get into a film.
 * `home` is where the page opened: a small city is built around it.
 */
type Visit = { moving: Moving; time: number; waits?: Spot | null; home: At };
/** A place or a ride has been chosen: the picture is wanted back, and a word if it was in vain. */
type Done = (vain: string) => void;
/** What one waits for at a stop. */
const LINED = new Set<Wanted>(['tram', 'bus', 'train']);
const known = new WeakMap<City, Visit>();
const START = 1200;

function visitTo(city: City, view: View): Visit {
	let visit = known.get(city);
	if (!visit) {
		const moving = new Moving(city, view);
		// Whoever a link sends straight into the street stands on it, however high it lies there.
		const { mover, town } = moving;
		const { x, z, yaw, tilt } = view;
		if (view.zoom < WALK) stand(mover, x, town.space.height(x, z), z, yaw, tilt);
		known.set(city, (visit = { moving, time: START, home: { x, z } }));
	}
	return visit;
}

/** What one sees first without a link that says otherwise. */
const OVER: View = { x: 0, z: 40, zoom: 0.78, yaw: -0.35, tilt: 0 };

/** Brings the camera to where the mover's eyes are. */
function look(city: City, moving: Moving): void {
	const { cam } = moving.mover;
	const seen = placedAt(cam);
	seen.fov = fovOn(seen.fov, city.camera.aspect);
	city.stand(seen);
	if (cam.roll) city.camera.rotateZ(-cam.roll);
	const near = moving.lens;
	if (city.camera.near === near) return;
	city.camera.near = near;
	city.camera.updateProjectionMatrix();
}

/** The buttons that take one to something to ride, as far as this city has it. */
function ridesOf(visit: Visit, done: Done, readies: () => void, travel: Travel, wished: string) {
	const { moving } = visit;
	const has = sights(moving);
	const there: Record<Wanted, unknown> = {
		...{ tram: has.world, bus: has.world, train: has.trains, lift: has.lifts, bicycle: has.racks },
		...{ boat: has.hire, wave: has.surfing, swim: has.waters, yard: has.town.walls },
		...{ match: has.town.space.rooms.includes(stadiumRooms), tent: has.fair, fair: has.fair }
	};
	const row = el('div', { className: 'munich-choices munich-rides' });
	row.setAttribute('role', 'group');
	row.setAttribute('aria-label', 'Take me to');
	row.append(el('span', { textContent: 'Take me to' }));
	for (const { wish, label } of RIDES) {
		if (!travel.grants(wish, !!there[wish])) continue;
		const b = el('button', { type: 'button', textContent: label });
		b.onclick = () => {
			if (wish === 'tent' || wish === 'fair') readies();
			if (travel.for(wish)) return;
			const spot = takeTo(moving, wish, visit.time);
			// Some things drive only beyond the last street of a small city: it opens anew over there.
			if (spot && travel.to(spot, {}, wish)) return;
			visit.waits = spot && LINED.has(wish) ? spot : null;
			done(spot ? '' : NONE[wish]);
		};
		// The page was opened anew for this one.
		if (wish === wished && !travel.awaits(wish)) queueMicrotask(() => b.click());
		row.append(b);
	}
	return row;
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What watches over the page, for the buttons that ask it for another city or picture. */
type Watched = { stay: Stay; travel: Travel; governor: Governor; size: () => void };

/** The sliders and buttons under the picture. */
function panelOf(
	world: World,
	visit: Visit,
	done: Done,
	{ stay, travel, governor, size }: Watched,
	signal: AbortSignal
) {
	const { mover, town } = visit.moving;
	const zoom = slider(
		'Zoom',
		{ min: 0, max: 1, step: 0.001, value: mover.view.zoom },
		(v) => (v < 0.12 ? 'Street' : v < 0.5 ? 'Rooftops' : 'City'),
		(v) => zoomTo(mover, v, town)
	);
	const hour = slider('Time', { min: 0, max: 24, step: 0.05, value: world.hour }, clock, (v) => {
		world.hour = v;
	});
	const readies = () => opensFair(world, season, hour.set);
	const offered = PLACES.filter(({ part }) => travel.offers(part));
	const go = offered.map(({ label, at: [x, z], look, fair }) => {
		const b = el('button', { type: 'button', textContent: label });
		b.onclick = () => {
			if (fair) readies();
			if (look !== undefined) mover.view.yaw = (look * Math.PI) / 180;
			const { zoom, yaw } = mover.view;
			if (travel.to({ x, z }, { zoom, yaw })) return;
			goTo(mover, x, z, town);
			done('');
		};
		return b;
	});
	const more = el('details', { className: 'munich-more' });
	const season = choices('Season', SEASONS, world.season, (v) => {
		world.season = v;
	});
	more.append(
		el('summary', { textContent: 'Season, weather and places' }),
		season,
		choices('Weather', WEATHERS, world.weather, (v) => {
			world.weather = v;
		}),
		el('div', { className: 'munich-choices' }, ...go),
		swayRow(store('localStorage'), still()),
		foundRow(signal)
	);
	const panel = el('section', { className: 'munich-panel' });
	travel.fair = { closed: () => !isOpen(world.season), opens: readies };
	const rides = ridesOf(visit, done, readies, travel, stay.wished());
	panel.append(rides, hour.row, zoom.row, stay.pictures(governor, size), more);
	return { panel, zoom };
}

/** Tells whoever has been taken to a stop what comes, for as long as they stand there. */
function awaits(visit: Visit, tips: Tips): void {
	const { waits, time, moving } = visit;
	if (!waits) return;
	const { mover: m, guests } = moving;
	const far = Math.hypot(m.walker.x - waits.x, m.walker.z - waits.z);
	if (guests.traveller.on || m.way !== 'foot' || far > 12) visit.waits = null;
	else tips.tell(coming(guests.town, waits, time) || 'The next one is on its way', 1);
}

/** What the picture costs, twice a second. */
const told = (stats: Stats, { fps, ratio, quality }: Governor): string =>
	`${fps?.toFixed(fps < 10 ? 1 : 0) ?? '…'} fps, ${stats.calls} draws, ${(stats.triangles / 1e6).toFixed(1)} M triangles, ${Math.round(ratio * 100)} % resolution, ${quality}`;

/** What lies over the panel keeps clear of it, however high it is. */
function tellsHeight(host: HTMLElement, panel: HTMLElement): ResizeObserver {
	const high = () => host.style.setProperty('--panel', `${panel.offsetHeight}px`);
	const grows = new ResizeObserver(high);
	grows.observe(panel);
	return grows;
}

/** The two buttons up over the roofs and down again. */
function waysOf({ mover, town }: Moving, host: HTMLElement): Ways {
	const shape = () => host.clientWidth / host.clientHeight;
	return new Ways(
		() => rise(mover, shape(), town),
		() => dive(mover, 0, 0, shape(), town) || zoomTo(mover, 0, town)
	);
}

/** Another link opened in the same tab. */
function relinks(signal: AbortSignal): void {
	const again = () => readAddress(location.hash) && reopen();
	addEventListener('hashchange', again, { signal });
}

/** Leaves the city as a film wants it: with all its mirrors, and nobody walking in it. */
function rests(city: City, moving: Moving): void {
	reflect(true);
	moving.object.visible = false;
	city.camera.near = 0.3;
	city.camera.updateProjectionMatrix();
}

/** What one could do here, as a button that is the key as well. */
const hintOf = (input: Input, canvas: HTMLCanvasElement): HintButton =>
	new HintButton(
		() => input.press(),
		canvas,
		(down) => {
			input.kept = down;
		}
	);

/** Makes the picture as large as its page, and as fine as the governor lets it be. */
const sizeOf = (city: City, host: HTMLElement, governor: Governor) => () => {
	city.quality = governor.quality;
	reflect(governor.mirrors);
	city.size(host.clientWidth, host.clientHeight, governor.ratio);
};

/** Runs the free city in a host element until the returned function is called. */
export function explore(
	city: City,
	canvas: HTMLCanvasElement,
	host: HTMLElement,
	stay: Stay
): () => void {
	const linked = readAddress(location.hash);
	const world: World = linked?.world ?? { hour: 10, season: 'summer', weather: 'clear' };
	const visit = visitTo(city, linked?.view ?? { ...OVER });
	const { moving } = visit;
	const { mover, town, guests } = moving;
	const input = new Input(canvas);
	const governor = stay.governor();
	const size = sizeOf(city, host, governor);
	const meter = el('output', { className: 'munich-meter' });
	const hint = hintOf(input, canvas);
	const tips = new Tips();
	const board = new GameBoard(canvas);
	const address = addressBar();
	const done = (vain: string) => {
		menu.fold(false);
		canvas.focus({ preventScroll: true });
		if (vain) tips.tell(vain);
	};
	const travel = new Travel(stay, world, visit.home, city);
	const watched = { stay, travel, governor, size };
	const { panel, zoom } = panelOf(world, visit, done, watched, input.signal);
	mover.calm = still() ? 0 : 1;
	moving.object.visible = true;
	const ways = waysOf(moving, host);
	const credit = host.querySelector<HTMLElement>('.munich-credit');
	const menu = new Menu(host, panel, credit ? [credit, meter] : [meter], input.signal);
	const tools = [input.stick.base, ways.box, hint.button, menu.button, board.box, panel];
	const own = [meter, tips.line, travel.button, ...tools];
	host.append(tips.line, travel.button, ...tools);
	holdStill(host, input.signal);
	// Whoever goes on playing wants the picture back.
	canvas.addEventListener('pointerdown', () => menu.fold(false), { signal: input.signal });
	const watch = new ResizeObserver(size);
	watch.observe(host);
	const grows = tellsHeight(host, panel);
	relinks(input.signal);
	city.show(ALL);
	canvas.focus({ preventScroll: true });
	const softens = softener(canvas);
	const began = visit.time;
	let shown = 0;
	const stop = everyFrame(
		stay.steady((dt, ms) => {
			const time = (visit.time += dt);
			const wish = input.update(dt, mover);
			input.lead(mover, town);
			if (governor.frame(ms, city.arrival.watched)) size();
			city.set(world, world.hour, time - began < 0.2 ? 0 : dt);
			moving.step(wish, dt, time);
			look(city, moving);
			input.stick.base.classList.toggle('far', mover.view.zoom > 0.1 && mover.way === 'foot');
			moving.update(time);
			softens(time);
			ways.show(mover);
			hint.show(mover.hint);
			board.show(guests.game?.room ?? null, guests.game?.playing.rooms);
			tips.show(guests.traveller, dt, input.stick.touch, guests.swim, guests.wave?.surfing.phase);
			const stats = city.draw(time, dt);
			if (time - shown < 0.5) return;
			shown = time;
			awaits(visit, tips);
			travel.show(mover.view, !guests.busy);
			zoom.set(mover.view.zoom);
			address(mover.view, world);
			meter.textContent = told(stats, governor);
		}),
		() => governor.pause()
	);
	return () => {
		stop();
		rests(city, moving);
		watch.disconnect();
		grows.disconnect();
		input.dispose();
		for (const node of own) node.remove();
	};
}
