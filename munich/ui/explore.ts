// The free city: one zoom from the skyline to the street, and sliders for hour, season and weather.
import { toLocal } from '../city/geo';
import type { City } from '../engine/city';
import { Governor } from '../engine/governor';
import { Moving } from '../engine/move';
import { placedAt } from '../engine/move/camera';
import { goTo, pan, scroll, zoomTo } from '../engine/move/mover';
import type { Layer, Season, Weather, World } from '../film/types';
import { choices, el, everyFrame, slider } from './dom';
import { Input } from './input';
import { HintButton } from './move/hint';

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
const PLACES = [
	{ label: 'Marienplatz', lon: 11.57545, lat: 48.13722 },
	{ label: 'Odeonsplatz', lon: 11.5776, lat: 48.1424 },
	{ label: 'Karlsplatz', lon: 11.5659, lat: 48.139 },
	{ label: 'Sendlinger Tor', lon: 11.5677, lat: 48.1341 },
	{ label: 'Isartor', lon: 11.5822, lat: 48.1351 },
	{ label: 'Viktualienmarkt', lon: 11.5763, lat: 48.1352 }
];

export const clock = (h: number) => {
	const minutes = Math.round(h * 60) % 1440;
	return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/** Whoever has moved here before is still where they were. */
const known = new WeakMap<City, Moving>();

function movingIn(city: City): Moving {
	let moving = known.get(city);
	if (!moving) {
		moving = new Moving(city, { x: 0, z: 40, zoom: 0.78, yaw: -0.35, tilt: 0 });
		known.set(city, moving);
	}
	return moving;
}

/** Brings the camera to where the mover's eyes are. */
function look(city: City, moving: Moving): void {
	const { cam } = moving.mover;
	city.stand(placedAt(cam));
	if (cam.roll) city.camera.rotateZ(-cam.roll);
	const near = moving.lens;
	if (city.camera.near === near) return;
	city.camera.near = near;
	city.camera.updateProjectionMatrix();
}

/** The sliders and buttons under the picture. */
function panelOf(world: World, moving: Moving) {
	const { mover, town } = moving;
	const zoom = slider(
		'Zoom',
		{ min: 0, max: 1, step: 0.001, value: mover.view.zoom },
		(v) => (v < 0.12 ? 'Street' : v < 0.5 ? 'Rooftops' : 'City'),
		(v) => zoomTo(mover, v, town)
	);
	const hour = slider('Time', { min: 0, max: 24, step: 0.05, value: world.hour }, clock, (v) => {
		world.hour = v;
	});
	const go = PLACES.map(({ label, lon, lat }) => {
		const b = el('button', { type: 'button', textContent: label });
		b.onclick = () => goTo(mover, ...toLocal(lon, lat), town);
		return b;
	});
	const more = el('details', { className: 'munich-more' });
	more.append(
		el('summary', { textContent: 'Season, weather and places' }),
		choices('Season', SEASONS, world.season, (v) => {
			world.season = v;
		}),
		choices('Weather', WEATHERS, world.weather, (v) => {
			world.weather = v;
		}),
		el('div', { className: 'munich-choices' }, ...go),
		el('p', {
			textContent:
				'Scroll from the skyline into the street. Drag to look, WASD to go, Shift to hurry. Look up at the sky and let the drone go.'
		})
	);
	return { panel: el('section', { className: 'munich-panel' }, hour.row, zoom.row, more), zoom };
}

/** Runs the free city in a host element until the returned function is called. */
export function explore(city: City, canvas: HTMLCanvasElement, host: HTMLElement): () => void {
	const world: World = { hour: 10, season: 'summer', weather: 'clear' };
	const moving = movingIn(city);
	const { mover, town } = moving;
	const input = new Input(canvas);
	const governor = new Governor(Math.min(devicePixelRatio, 1.5));
	const meter = el('output', { className: 'munich-meter' });
	const hint = new HintButton(() => input.press(), canvas);
	const { panel, zoom } = panelOf(world, moving);
	mover.calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
	moving.object.visible = true;
	host.append(panel, meter, hint.button);
	const size = () => city.size(host.clientWidth, host.clientHeight, governor.ratio);
	const watch = new ResizeObserver(size);
	watch.observe(host);
	city.show(ALL);
	let time = 0;
	let shown = 0;
	const stop = everyFrame(
		(dt, ms) => {
			time += dt;
			const wish = input.update(dt, mover);
			scroll(mover, input.zoom, town);
			pan(mover, input.panX, input.panY);
			if (governor.frame(ms)) size();
			city.set(world, world.hour, time < 0.2 ? 0 : dt);
			moving.step(wish, dt, time);
			look(city, moving);
			moving.update(time);
			hint.show(mover.hint);
			const stats = city.draw(time, dt);
			if (time - shown < 0.5) return;
			shown = time;
			zoom.set(mover.view.zoom);
			meter.textContent = `${governor.fps?.toFixed(governor.fps < 10 ? 1 : 0) ?? '…'} fps, ${stats.calls} draws, ${(stats.triangles / 1e6).toFixed(1)} M triangles, ${Math.round(governor.ratio * 100)} % resolution`;
		},
		() => governor.pause()
	);
	return () => {
		stop();
		watch.disconnect();
		input.dispose();
		moving.object.visible = false;
		city.camera.near = 0.3;
		city.camera.updateProjectionMatrix();
		for (const node of [panel, meter, hint.button]) node.remove();
	};
}
