// The whole view as a line of text behind the #, so a link opens exactly what somebody saw.
//
//   #?find=red&family=Trees
//   #trees.species.lime@fine-f13c4a3cfa85?beside=own&wipe=0.4&seed=7&hour=18.5&season=autumn
import type { Season, Weather, World } from '../../film/types';

export type Look = { turn: number; tilt: number; near: number };
export type Opened = {
	id: string;
	/** Empty for the one that stands in the city today. */
	version: string;
	/** Another version left of the line, and where the line is. */
	beside: string;
	wipe: number;
	seed: number;
	/** Numbers somebody moved, by their path. */
	set: Record<string, string | number>;
	world: World;
	look: Look;
};
export type State = { find: string; family: string; opened: Opened | null };

export const DAYLIGHT: World = { hour: 15.5, season: 'summer', weather: 'clear' };
export const AHEAD: Look = { turn: 35, tilt: 8, near: 0 };
const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const WEATHERS: readonly Weather[] = [
	'clear',
	'cloudy',
	'overcast',
	'rain',
	'storm',
	'snow',
	'fog'
];

export const opening = (id: string): Opened => ({
	id,
	version: '',
	beside: '',
	wipe: 0.5,
	seed: 1,
	set: {},
	world: { ...DAYLIGHT },
	look: { ...AHEAD }
});

const round = (v: number, digits: number) => Number(v.toFixed(digits));

/** Only what differs from a fresh view, so a plain link stays plain. */
export function written({ find, family, opened }: State): string {
	const more = new URLSearchParams();
	const put = (name: string, value: string | number, usual: string | number) => {
		if (value !== usual) more.set(name, String(value));
	};
	put('find', find, '');
	put('family', family, '');
	let head = '';
	if (opened) {
		const { id, version, beside, wipe, seed, set, world, look } = opened;
		head = encodeURIComponent(id) + (version && `@${encodeURIComponent(version)}`);
		put('beside', beside, '');
		if (beside) put('wipe', round(wipe, 3), 0.5);
		put('seed', seed, 1);
		put('hour', round(world.hour, 2), DAYLIGHT.hour);
		put('season', world.season, DAYLIGHT.season);
		put('weather', world.weather, DAYLIGHT.weather);
		put('turn', round(look.turn, 1), AHEAD.turn);
		put('tilt', round(look.tilt, 1), AHEAD.tilt);
		put('near', round(look.near, 3), AHEAD.near);
		const moved = Object.entries(set).map(([path, v]) =>
			[path, typeof v === 'number' ? round(v, 4) : v].join(':')
		);
		put('set', moved.join(','), '');
	}
	const rest = more.toString().replaceAll('%3A', ':').replaceAll('%2C', ',');
	return head || rest ? `#${head}${rest && `?${rest}`}` : '';
}

const within = (text: string | null, usual: number, low: number, high: number) => {
	const v = text === null || text === '' ? Number.NaN : Number(text);
	return Number.isFinite(v) ? Math.min(Math.max(v, low), high) : usual;
};

/** Whatever stands behind the #, a sound view comes out: strangers write links too. */
export function readLink(hash: string): State {
	const text = hash.replace(/^#/, '');
	const cut = text.indexOf('?');
	const head = cut < 0 ? text : text.slice(0, cut);
	const more = new URLSearchParams(cut < 0 ? '' : text.slice(cut + 1));
	const word = (name: string) => more.get(name) ?? '';
	const [id = '', version = ''] = head.split('@').map((part) => {
		try {
			return decodeURIComponent(part);
		} catch {
			return '';
		}
	});
	const state = { find: word('find'), family: word('family') };
	if (!id) return { ...state, opened: null };
	const one = <T extends string>(name: string, of: readonly T[], usual: T) =>
		of.find((w) => w === word(name)) ?? usual;
	const set = Object.fromEntries(
		word('set')
			.split(',')
			.map((row) => row.split(':') as [string, string?])
			.filter(([path, v]) => /^[\w.]+$/.test(path) && !path.includes('__') && v)
			.map(([path, v]) => [path, Number.isFinite(Number(v)) ? Number(v) : v!])
	);
	return {
		...state,
		opened: {
			...{ id, version, set, beside: word('beside') },
			wipe: within(more.get('wipe'), 0.5, 0, 1),
			seed: Math.round(within(more.get('seed'), 1, 1, 1e9)),
			world: {
				hour: within(more.get('hour'), DAYLIGHT.hour, 0, 24),
				season: one('season', SEASONS, DAYLIGHT.season),
				weather: one('weather', WEATHERS, DAYLIGHT.weather)
			},
			look: {
				turn: within(more.get('turn'), AHEAD.turn, -360, 360),
				tilt: within(more.get('tilt'), AHEAD.tilt, -20, 88),
				near: within(more.get('near'), AHEAD.near, -1, 1)
			}
		}
	};
}
