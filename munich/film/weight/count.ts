// Builds the whole city on a card of paper, looks at it from the places a visitor goes to, and says
// what each of them has put on the card by then.
//
//   bun munich/film/weight/count.ts [light|full|pocket|bare] [lake|fair|goal|gate|garden] [parts|json]
import { place, type View } from '../../engine/zoom';
import type { Quality } from '../../engine/part';
import { statSync } from 'node:fs';
import { City, type Files } from '../../engine/city';
import { loadPhotos } from '../../engine/materials';
import type { Body } from '../../engine/people/measured/switch';
import { reflect } from '../../engine/governor';
import { LAKE } from '../../engine/pocket';
import { CANDID } from '../../engine/giesing';
import { HACKER } from '../../engine/hacker';
import { MIDDLE } from '../../engine/places/site';
import { OSTBAHNHOF } from '../../engine/rail/east';
import { STADIUM } from '../../engine/stadium';
import { CROSSING } from '../../engine/wiesn/site';
import { GREENS, GROUND, NAMES, STATIONS, stoneFiles, TILES, WATER } from '../../page/files';
import { PLACES } from '../../ui/places';
import type { World } from '../types';
import { type Held, keepBook } from './card';
import { paperCanvas, paperPage } from './paper';
import { type Share, shares } from './parts';

/** A screen in pixels of the page, how sharp it is drawn, and in which grade; `shown`: its own pixels
 * to one of the page's, where those are gathered from many frames (render/gather). */
export type Screen = {
	wide: number;
	high: number;
	ratio: number;
	quality: Quality;
	shown?: number;
};
export type Step = { name: string; held: Held; all: number; most: number; arrays: number };
/** `built`: arrays the page holds when it begins with each part; opening asks for more than staying. */
export type Counted = {
	steps: Step[];
	built: { name: string; arrays: number }[];
	parts: Share[];
	big: string[];
};

const NOON: World = { hour: 10, season: 'summer', weather: 'clear' };
const FAIR: World = { hour: 18, season: 'autumn', weather: 'clear' };
const [GOAL, FEST] = [STADIUM, CROSSING];
/** Seconds one stays, for a part that comes piece by piece or goes after a while. */
type Stop = { name: string; view: View; world?: World; stays?: number };
const TOUR: Stop[] = [
	{ name: 'over the city', view: { x: 0, z: 40, zoom: 0.78, yaw: -0.35, tilt: 0 } },
	{ name: 'on Marienplatz', view: { x: 0, z: 40, zoom: 0, yaw: -0.35, tilt: 0 } },
	{ name: 'over its roofs', view: { x: 0, z: 40, zoom: 0.35, yaw: 1, tilt: 0 } },
	{ name: 'by the Isar', view: { x: 700, z: 700, zoom: 0, yaw: 2, tilt: 0 } },
	{ name: 'highest up', view: { x: 0, z: 40, zoom: 1, yaw: 0, tilt: 0 }, stays: 30 },
	{
		name: 'in the rain at night',
		view: { x: 0, z: 40, zoom: 0, yaw: 1.5, tilt: 0 },
		world: { hour: 22, season: 'autumn', weather: 'rain' }
	},
	{
		name: 'in the football ground',
		view: { x: GOAL[0], z: GOAL[1], zoom: 0, yaw: 0, tilt: 0 },
		stays: 5
	},
	{
		name: 'at the Oktoberfest',
		view: { x: FEST[0], z: FEST[1], zoom: 0, yaw: 0, tilt: 0 },
		world: FAIR,
		stays: 5
	},
	{
		name: 'back on Marienplatz',
		view: { x: 0, z: 40, zoom: 0, yaw: -0.35, tilt: 0 },
		world: FAIR,
		stays: 60
	}
];
/** For a city that has only what is near the place it opened at: nowhere else is anybody sent. */
const NEARBY: Stop[] = [
	...TOUR.slice(0, 3),
	{ name: 'at Karlstor', view: { x: -640, z: -180, zoom: 0, yaw: -1.5, tilt: 0 } },
	...TOUR.slice(3, 6),
	{ ...TOUR.at(-1)!, stays: 20 }
];
/** Where else a small city may open: at the lake, at the fair, at the football ground, at Isartor, in
 * the beer garden at the Chinese Tower, which streams. */
export const HOMES = {
	lake: LAKE.at,
	fair: FEST,
	goal: GOAL,
	gate: PLACES.find(({ label }) => label === 'Isartor')!.at,
	garden: MIDDLE,
	hacker: HACKER,
	candid: CANDID,
	east: OSTBAHNHOF
} as const;
export type Home = keyof typeof HOMES;
const tourOf = ([x, z]: readonly [number, number]): Stop[] => [
	{ name: 'over it', view: { x, z, zoom: 0.3, yaw: 0, tilt: 0 } },
	{ name: 'in it', view: { x: x + 40, z: z - 290, zoom: 0, yaw: 3, tilt: 0 }, stays: 8 },
	{ name: 'high above', view: { x, z, zoom: 0.8, yaw: 0, tilt: 0 } },
	{ name: 'on an autumn evening', view: { x, z, zoom: 0, yaw: 0, tilt: 0 }, world: FAIR, stays: 20 }
];
/** Pictures drawn at each place; and at most, until all has come that comes and goes with the eye. */
const LOOKS = 30;
const MOST = 3000;
const ALL = [
	...(['map', 'blocks', 'trees', 'facades', 'weather', 'traffic', 'people'] as const),
	'rooms' as const
];

const at = (name: string) => new URL(`../../assets/${name}.bin`, import.meta.url).href;
/** The city's files as they lie on the disk. */
export const onDisk = (): Files => ({
	...(Object.fromEntries(NAMES.map((name) => [name, at(name)])) as Record<
		(typeof NAMES)[number],
		string
	>),
	stations: Object.fromEntries(STATIONS.map((floor) => [floor, at(`under-${floor}`)])),
	// On paper nobody has a helper: what its worker would hold is counted with the page.
	tiles: {
		houses: Object.fromEntries(TILES.map((id) => [id, at(`tiles/${id}`)])),
		green: Object.fromEntries(GREENS.map((id) => [id, at(`green/${id}`)])),
		ground: Object.fromEntries(GROUND.map((id) => [id, at(`tiles/ground/${id}`)])),
		water: Object.fromEntries(WATER.map((id) => [id, at(`tiles/water/${id}`)])),
		stone: stoneFiles(at),
		street: at('street/things')
	}
});

const standsOf = (tiles: NonNullable<Files['tiles']>) => ({
	...{ far: tiles.houses.far, grown: tiles.green?.trees, beds: tiles.green?.plots },
	...{ street: tiles.street, land: tiles.ground?.land, lawns: tiles.ground?.far },
	...{ rivers: tiles.water?.far, bridges: tiles.stone?.riverside?.far },
	...{ famous: tiles.stone?.landmarks?.far }
});

/** Bytes to fetch before the whole city stands, with the people it shows. The light of a station
 * comes with its stairs. */
export function download(all: Files, people: Body = 'grown'): number {
	const { light, rung, kept: _, stations: __, tiles, ...files } = all;
	const surfaces = at(light ? 'materials/grown-small' : 'materials/grown');
	const less = {
		...(rung ? { under: undefined, rooms: undefined } : {}),
		...(rung === 'bare' ? { lines: undefined } : {}),
		// Of all tiles only what is seen from afar is waited for, and what stands for good.
		...(rung && tiles ? standsOf(tiles) : {}),
		// The first picture draws the far houses on every page.
		...(files.early && tiles ? { far: tiles.houses.far } : {})
	};
	const bodies = people === 'measured' ? at('people') : undefined;
	const fetched = [...Object.values({ ...files, ...less }), surfaces, bodies].filter(
		(file) => typeof file === 'string'
	);
	return fetched.reduce((sum, file) => sum + statSync(new URL(file)).size, 0);
}

const breath = () => new Promise<void>((done) => setTimeout(done));
const arraysNow = () => {
	Bun.gc(true);
	// Its `arrayBuffers` leaves out every array that was made with a length alone: most of them.
	return process.memoryUsage().external;
};

/** `told` hears of every step at once: a busy machine takes minutes for all of them. */
export async function count(
	files: Files,
	screen: Screen,
	told: (line: string) => void = () => {},
	home?: Home
): Promise<Counted> {
	const back = paperPage();
	const before = arraysNow();
	try {
		const canvas = paperCanvas(screen.wide, screen.high);
		const book = keepBook(canvas.getContext('webgl2')!);
		const city = new City(canvas, !!screen.shown);
		let time = 1200;
		const tour = home ? tourOf(HOMES[home]) : files.rung ? NEARBY : TOUR;
		city.begins = tour[0]!.view;
		const draw = ({ view, world = NOON }: Stop, dt = 1 / 30) => {
			city.quality = screen.quality;
			reflect(screen.quality !== 'low');
			city.set(world, world.hour, dt);
			city.stand(place(view, city.height, city.walls));
			city.draw((time += dt), dt);
		};
		let stands = false;
		const built: Counted['built'] = [];
		const open = city.open(
			files,
			(name) => {
				built.push({ name, arrays: arraysNow() - before });
				told(
					`${MB(built.at(-1)!.arrays)} of arrays, ${MB(book.most())} on the card before ${name}`
				);
			},
			() => {
				city.show(ALL);
				city.size(screen.wide, screen.high, screen.ratio, screen.shown);
				draw(tour[0]!, 0);
				void (async () => {
					for (; !stands; await breath()) draw(tour[0]!);
				})();
			}
		);
		await open.finally(() => {
			stands = true;
		});
		// The stones and woods come a little later than the city; the scales wait for them.
		await loadPhotos(city.renderer);
		const steps: Step[] = [];
		for (const stop of tour) {
			const comes = () => !!city.stream && !city.stream.settled;
			for (let i = 0; i < LOOKS || (i < MOST && comes()); i++) {
				// The first picture is a film's cut: parts that build a little in every frame, by the
				// clock, build all of it then. Else a fast machine would weigh more than a slow one.
				draw(stop, i ? (stop.stays ?? 1) / LOOKS : 0);
				await breath();
			}
			const held = book.held();
			const all = held.textures + held.surfaces + held.buffers;
			steps.push({ name: stop.name, held, all, most: book.most(), arrays: arraysNow() - before });
			told(`${MB(steps.at(-1)!.arrays)} of arrays, ${MB(all)} on the card ${stop.name}`);
		}
		const big = [...book.pieces.values()]
			.sort((a, b) => b.bytes - a.bytes)
			.slice(0, 40)
			.map(({ bytes, what }) => `${(bytes / 1e6).toFixed(1)} ${what}`);
		return { steps, built, parts: shares(book, city.scene, city.renderer), big };
	} finally {
		reflect(true);
		back();
	}
}

export const PHONE: Screen = { wide: 390, high: 844, ratio: 1, quality: 'low', shown: 2.25 };
export const COMPUTER: Screen = { wide: 1440, high: 900, ratio: 1.5, quality: 'high' };

const MB = (bytes: number) => (bytes / 1e6).toFixed(0).padStart(5);
export function printed({ steps, built, parts, big }: Counted, whole = false): string {
	const lines = steps.map(
		({ name, held, all, most, arrays }) =>
			`${MB(all)} MB on the card ${name}: ${MB(held.textures)} pictures, ${MB(held.surfaces)} ` +
			`surfaces, ${MB(held.buffers)} buffers; most ${MB(most)}; ${MB(arrays)} of arrays in the page`
	);
	const fullest = built.reduce((a, b) => (b.arrays > a.arrays ? b : a));
	lines.push(`${MB(fullest.arrays)} MB of arrays at most while it opened, before ${fullest.name}`);
	if (!whole) return lines.join('\n');
	lines.push(...built.map(({ name, arrays }) => `${MB(arrays)} of arrays before ${name}`));
	for (const { name, textures, buffers, arrays, biggest } of parts)
		if (textures + buffers + arrays > 1e6)
			lines.push(
				`${name || '-'}: ${MB(textures)} pictures, ${MB(buffers)} buffers, ${MB(arrays)} arrays`,
				...biggest.map((line) => `        ${line}`)
			);
	return [...lines, 'biggest on the card:', ...big.map((line) => `        ${line}`)].join('\n');
}

if (import.meta.main) {
	const full = process.argv.includes('full');
	const files = onDisk();
	const rung = (['pocket', 'bare'] as const).find((name) => process.argv.includes(name));
	const home = (Object.keys(HOMES) as Home[]).find((name) => process.argv.includes(name));
	const light = { ...files, lake: rung && files.lake, light: true, rung };
	const given = full ? files : light;
	console.log(`${(download(given) / 1e6).toFixed(1)} MB to fetch`);
	const counted = await count(given, full ? COMPUTER : PHONE, console.error, home);
	// For the gate, which counts in a process of its own: a city leaves its marks on every module.
	if (process.argv.includes('json')) console.log(JSON.stringify(counted));
	else console.log(printed(counted, process.argv.includes('parts')));
	process.exit(0);
}
