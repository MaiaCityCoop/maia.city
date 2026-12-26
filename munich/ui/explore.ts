// The free city: one zoom from the skyline to the street, and sliders for hour, season and weather.
import { toLocal } from '../city/geo';
import type { City } from '../engine/city';
import { Governor } from '../engine/governor';
import { place } from '../engine/zoom';
import type { Layer, Season, Weather, World } from '../film/types';
import { choices, el, everyFrame, slider } from './dom';
import { Input } from './input';

export const ALL: Layer[] = ['map', 'blocks', 'trees', 'facades', 'weather', 'traffic', 'people'];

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

/** Runs the free city in a host element until the returned function is called. */
export function explore(city: City, canvas: HTMLCanvasElement, host: HTMLElement): () => void {
	const world: World = { hour: 10, season: 'summer', weather: 'clear' };
	const input = new Input(
		canvas,
		{ x: 0, z: 40, zoom: 0.78, yaw: -0.35, tilt: 0 },
		() => city.walls
	);
	const governor = new Governor(Math.min(devicePixelRatio, 1.5));
	const meter = el('output', { className: 'munich-meter' });
	const zoom = slider(
		'Zoom',
		{ min: 0, max: 1, step: 0.001, value: 0.78 },
		(v) => (v < 0.12 ? 'Street' : v < 0.5 ? 'Rooftops' : 'City'),
		(v) => input.zoomTo(v)
	);
	const hour = slider('Time', { min: 0, max: 24, step: 0.05, value: world.hour }, clock, (v) => {
		world.hour = v;
	});
	const go = PLACES.map(({ label, lon, lat }) => {
		const b = el('button', { type: 'button', textContent: label });
		b.onclick = () => {
			const [x, z] = toLocal(lon, lat);
			input.view = { ...input.view, x, z };
		};
		return b;
	});
	const more = el('details', { className: 'munich-more' });
	const panel = el('section', { className: 'munich-panel' }, hour.row, zoom.row, more);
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
			textContent: 'Drag to look, scroll to zoom from the skyline into the street, WASD to walk.'
		})
	);
	host.append(panel, meter);
	const size = () => city.size(host.clientWidth, host.clientHeight, governor.ratio);
	const watch = new ResizeObserver(size);
	watch.observe(host);
	city.show(ALL);
	let time = 0;
	let shown = 0;
	const stop = everyFrame(
		(dt, ms) => {
			time += dt;
			const view = input.update(dt);
			if (governor.frame(ms)) size();
			city.set(world, world.hour, time < 0.2 ? 0 : dt);
			city.stand(place(view, city.height, city.walls));
			const stats = city.draw(time, dt);
			if (time - shown < 0.5) return;
			shown = time;
			zoom.set(view.zoom);
			meter.textContent = `${governor.fps?.toFixed(governor.fps < 10 ? 1 : 0) ?? '…'} fps, ${stats.calls} draws, ${(stats.triangles / 1e6).toFixed(1)} M triangles, ${Math.round(governor.ratio * 100)} % resolution`;
		},
		() => governor.pause()
	);
	return () => {
		stop();
		watch.disconnect();
		input.dispose();
		panel.remove();
		meter.remove();
	};
}
