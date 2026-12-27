// The page's address holds the view: place, direction, hour, season and weather. One link shows
// somebody else the same corner in the same light, and names a fault exactly.
//
//   #at=48.13722,11.57545&zoom=0.3&look=90&up=4&time=17:30&season=autumn&weather=rain
//
// `at` is latitude and longitude, `look` degrees on the compass, `up` degrees above the zoom's own
// angle. Everything but `at` may be missing.
import { toLocal, toLonLat, WORLD } from '../city/geo';
import type { View } from '../engine/zoom';
import type { Season, Weather, World } from '../film/types';

export type Address = { view: View; world: World };

const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const WEATHERS: readonly Weather[] = [
	...(['clear', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'fog'] as const)
];
const DEGREE = Math.PI / 180;
const within = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

function timeOf(hour: number): string {
	const minutes = Math.round(hour * 60) % 1440;
	const two = (n: number) => String(n).padStart(2, '0');
	return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

function hourOf(time: string | null): number {
	const [, h, m] = /^(\d{1,2}):(\d{2})$/.exec(time ?? '') ?? [];
	const hour = Number(h) + Number(m) / 60;
	return hour < 24 && Number(m) < 60 ? hour : 10;
}

export function writeAddress(view: View, world: World): string {
	const [lon, lat] = toLonLat(view.x, view.z);
	const look = ((Math.round(view.yaw / DEGREE) % 360) + 360) % 360;
	return (
		`#at=${lat.toFixed(5)},${lon.toFixed(5)}&zoom=${Number(view.zoom.toFixed(3))}&look=${look}` +
		`&up=${Math.round(view.tilt / DEGREE)}&time=${timeOf(world.hour)}` +
		`&season=${world.season}&weather=${world.weather}`
	);
}

/** Where a link leads, or null if it names no place. */
export function readAddress(hash: string): Address | null {
	const told = new URLSearchParams(hash.replace(/^#/, ''));
	const [lat, lon] = (told.get('at') ?? '').split(',').map((v) => (v ? Number(v) : NaN));
	if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
	const number = (key: string) => Number(told.get(key)) || 0;
	const [x, z] = toLocal(lon!, lat!);
	return {
		view: {
			x: within(x, WORLD.minX, WORLD.maxX),
			z: within(z, WORLD.minZ, WORLD.maxZ),
			zoom: within(number('zoom'), 0, 1),
			yaw: number('look') * DEGREE,
			tilt: within(number('up'), -89, 89) * DEGREE
		},
		world: {
			hour: hourOf(told.get('time')),
			season: SEASONS.find((s) => s === told.get('season')) ?? 'summer',
			weather: WEATHERS.find((w) => w === told.get('weather')) ?? 'clear'
		}
	};
}

/** Keeps the address true while somebody moves. A page inside another one may not be allowed to
 * change its address; then it stays as it is. */
export function addressBar(): (view: View, world: World) => void {
	let last = location.hash;
	let allowed = true;
	return (view, world) => {
		const now = writeAddress(view, world);
		if (!allowed || now === last) return;
		last = now;
		try {
			history.replaceState(history.state, '', now);
		} catch {
			allowed = false;
		}
	};
}
