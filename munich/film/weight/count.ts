// Builds the whole city on a card of paper, looks at it from the places a visitor goes to, and says
// what each of them has put on the card by then.
//
//   bun munich/film/weight/count.ts [light|full] [parts|json]
import { place, type View } from '../../engine/zoom';
import type { Quality } from '../../engine/part';
import { statSync } from 'node:fs';
import { City, type Files } from '../../engine/city';
import { loadPhotos } from '../../engine/materials';
import { reflect } from '../../engine/governor';
import { STADIUM } from '../../engine/stadium';
import { CROSSING } from '../../engine/wiesn/site';
import { NAMES, STATIONS } from '../../page/files';
import type { World } from '../types';
import { type Held, keepBook } from './card';
import { paperCanvas, paperPage } from './paper';
import { type Share, shares } from './parts';

/** A screen in pixels of the page, how sharp it is drawn, and in which grade. */
export type Screen = { wide: number; high: number; ratio: number; quality: Quality };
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
const TOUR: { name: string; view: View; world?: World; stays?: number }[] = [
	{ name: 'over the city', view: { x: 0, z: 40, zoom: 0.78, yaw: -0.35, tilt: 0 } },
	{ name: 'on Marienplatz', view: { x: 0, z: 40, zoom: 0, yaw: -0.35, tilt: 0 } },
	{ name: 'over its roofs', view: { x: 0, z: 40, zoom: 0.35, yaw: 1, tilt: 0 } },
	{ name: 'by the Isar', view: { x: 700, z: 700, zoom: 0, yaw: 2, tilt: 0 } },
	{ name: 'highest up', view: { x: 0, z: 40, zoom: 1, yaw: 0, tilt: 0 } },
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
/** Pictures drawn at each place. */
const LOOKS = 30;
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
	stations: Object.fromEntries(STATIONS.map((floor) => [floor, at(`under-${floor}`)]))
});

/** Bytes to fetch before the whole city stands. The light of a station comes with its stairs. */
export function download({ light, kept: _, stations: __, ...files }: Files): number {
	const surfaces = at(light ? 'materials/grown-small' : 'materials/grown');
	const all = [...Object.values(files), surfaces].filter((file) => typeof file === 'string');
	return all.reduce((sum, file) => sum + statSync(new URL(file)).size, 0);
}

const breath = () => new Promise<void>((done) => setTimeout(done));
const arraysNow = () => {
	Bun.gc(true);
	// Its `arrayBuffers` leaves out every array that was made with a length alone: most of them.
	return process.memoryUsage().external;
};

export async function count(files: Files, screen: Screen): Promise<Counted> {
	const back = paperPage();
	const before = arraysNow();
	try {
		const canvas = paperCanvas(screen.wide, screen.high);
		const book = keepBook(canvas.getContext('webgl2')!);
		const city = new City(canvas);
		let time = 1200;
		const draw = ({ view, world = NOON }: (typeof TOUR)[number], dt = 1 / 30) => {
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
			(name) => void built.push({ name, arrays: arraysNow() - before }),
			() => {
				city.show(ALL);
				city.size(screen.wide, screen.high, screen.ratio);
				draw(TOUR[0]!, 0);
				void (async () => {
					for (; !stands; await breath()) draw(TOUR[0]!);
				})();
			}
		);
		await open.finally(() => {
			stands = true;
		});
		// The stones and woods come a little later than the city; the scales wait for them.
		await loadPhotos(city.renderer);
		const steps: Step[] = [];
		for (const stop of TOUR) {
			for (let i = 0; i < LOOKS; i++) {
				draw(stop, (stop.stays ?? 1) / LOOKS);
				await breath();
			}
			const held = book.held();
			const all = held.textures + held.surfaces + held.buffers;
			steps.push({ name: stop.name, held, all, most: book.most(), arrays: arraysNow() - before });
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

export const PHONE: Screen = { wide: 390, high: 844, ratio: 1, quality: 'low' };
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
	const light = { ...files, lake: undefined, light: true };
	const given = full ? files : light;
	console.log(`${(download(given) / 1e6).toFixed(1)} MB to fetch`);
	const counted = await count(given, full ? COMPUTER : PHONE);
	// For the gate, which counts in a process of its own: a city leaves its marks on every module.
	if (process.argv.includes('json')) console.log(JSON.stringify(counted));
	else console.log(printed(counted, process.argv.includes('parts')));
	process.exit(0);
}
