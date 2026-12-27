// The stadium on Grünwalder Straße in the city itself: what somebody sees who goes to the derby.
// film/stadium.ts opens the building alone in seconds; this opens the whole city round it.
//
//   bun munich/film/derby.ts <outDir> <width> [name ...]      all views, or those that are named
//
// Eyes and looks are in the stadium's own metres (engine/stadium/plan/frame.ts); an eye may be a
// place that stays free, as stand/row. A match begins at 14 and at 19.5 o'clock, so hour 15 and
// second 1731 show the second 5331 of the afternoon's match.
import { mkdirSync } from 'node:fs';
import { freePlaces } from '../engine/stadium/crowd/folk';
import { toCity } from '../engine/stadium/plan/frame';
import { EYES } from '../engine/stadium/plan/places';
import { openStage } from './browser';
import type { Layer, Season, Shot, Weather } from './types';

type V3 = [number, number, number];
type View = {
	eye: V3 | string;
	look: V3;
	fov: number;
	hour: number;
	second: number;
	season?: Season;
	weather?: Weather;
};
const LAYERS: Layer[] = ['map', 'blocks', 'trees', 'facades', 'weather', 'traffic', 'people'];

const VIEWS: Record<string, View> = {
	/** From the far pavement, an hour before the match. */
	street: { eye: [113, 1.7, -66], look: [82, 5, -30], fov: 58, hour: 13.5, second: 300 },
	gate: { eye: [89.5, 1.7, -39], look: [60, 2.6, -45], fov: 62, hour: 13.5, second: 900 },
	stairs: { eye: [-9.6, 3.7, -51.1], look: [-7, 8.4, -64], fov: 62, hour: 14, second: 1200 },
	seat: { eye: 'main/6', look: [0, 0.6, -8], fov: 62, hour: 14, second: 541 },
	/** In the curve, two seconds after the home side's winning goal. */
	curve: { eye: 'west/12', look: [-48, 1, 0], fov: 60, hour: 15, second: 1731 },
	night: {
		...{ eye: [-81, 14.6, 12], look: [20, 0, -2], fov: 62 },
		...{ hour: 20, second: 600, season: 'autumn' }
	},
	/** Over Giesing, the high bank and the Isar behind. */
	air: { eye: [270, 170, 190], look: [-130, 0, -30], fov: 46, hour: 14.2, second: 1200 },
	/** From so far away that only the small shape of it stands there. */
	far: { eye: [760, 260, 700], look: [0, 0, 0], fov: 22, hour: 15.2, second: 0 },
	/** Behind the long stand, where the plateau meets the streets of Giesing. */
	behind: { eye: [52, 15, -112], look: [-40, 0, -74], fov: 58, hour: 11, second: 0 },
	/** The pavement on the way from the underground, half an hour before the match. */
	fans: { eye: [85.4, 1.75, 41], look: [87.2, 1.5, 0], fov: 58, hour: 13.5, second: 300 },
	/** Behind the net in the west. */
	net: { eye: [-57.4, 1.7, 4.6], look: [-49, 1.4, -1.5], fov: 62, hour: 14, second: 541 },
	/** Clock and minute: a quarter past two, 16th minute. */
	board: { eye: [-46, 1.8, -5], look: [-94.9, 14, 0.4], fov: 17, hour: 14, second: 900 },
	/** Under the roof of the long stand on a day without football. */
	empty: { eye: 'long/9', look: [0, 1, 8], fov: 66, hour: 11, second: 60 },
	/** Over the plots and streets south of the ground. */
	plots: { eye: [60, 55, 250], look: [-60, 0, 110], fov: 50, hour: 14.2, second: 1200 },
	/** From the river's side, up the bank. */
	west: { eye: [-330, 120, -150], look: [0, 0, 0], fov: 40, hour: 17, second: 0 }
};

/** The free place of a row that is nearest to the middle of its stand. */
function eyeOf(eye: V3 | string): V3 {
	if (typeof eye !== 'string') return eye;
	const [stand, row] = eye.split('/');
	const list = freePlaces().filter((f) => f.place.stand === stand && f.place.row === Number(row));
	const off = (f: (typeof list)[number]) => (stand === 'west' ? Math.abs(f.z) : Math.abs(f.x - 6));
	const { x, y, z, place } = list.sort((a, b) => off(a) - off(b))[0]!;
	return [x, y + EYES[place.kind], z];
}
const inCity = ([x, y, z]: V3): V3 => {
	const [a, b] = toCity(x, z);
	return [a, y, b];
};

const [out = '.', wide = '1280', ...names] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const stage = await openStage(Number(wide), { lake: false, unseen: ['rooms'] });
for (const name of names.length ? names : Object.keys(VIEWS)) {
	const { eye, look, fov, hour, second, season = 'summer', weather = 'clear' } = VIEWS[name]!;
	const key = { eye: inCity(eyeOf(eye)), look: inCity(look), fov };
	const shot: Shot = {
		...{ id: name, place: '', lasts: 3600, layers: LAYERS, cues: [] },
		...{ world: { hour, season, weather }, keys: [key, key] }
	};
	const start = performance.now();
	const stats = await stage.shot(shot, second);
	await stage.save(`${out}/${name}.jpg`);
	console.log(`${name} ${JSON.stringify(stats)} ${Math.round(performance.now() - start)} ms`);
}
await stage.close();
