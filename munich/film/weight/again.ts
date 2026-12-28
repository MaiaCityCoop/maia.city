// Builds one part of the city by itself, looks at it, puts it away and builds it again, and says
// what it holds each time, on the card and in arrays. Whoever walks through the city all day sees
// parts come and go: what one of them keeps when it goes is carried along until the page closes.
//
//   bun munich/film/weight/again.ts sky|rivers|people|traffic|lake|garden|walker
import { heightField, type HeightMeta } from '../../city/height';
import { readOutlines, Walls } from '../../city/outlines';
import { load } from '../../city/pack';
import { City } from '../../engine/city';
import { layStreets } from '../../engine/guest/streets';
import { hackerLand } from '../../engine/hacker/seam';
import { lakePart } from '../../engine/lake';
import { reflect } from '../../engine/governor';
import { Moving } from '../../engine/move';
import { newWish } from '../../engine/move/wish';
import { guestsOf, landOf, makeRoom, openNorth, readMap } from '../../engine/opening';
import { atOnce, type Part } from '../../engine/part';
import { type Kit, PARTS } from '../../engine/parts';
import { buildPeople } from '../../engine/people';
import { buildPlaces } from '../../engine/places';
import { MIDDLE } from '../../engine/places/site';
import { LAKE, split } from '../../engine/pocket';
import { lighten } from '../../engine/render/carry';
import { settle } from '../../engine/render/once';
import { made } from '../../engine/render/queue';
import { buildSky } from '../../engine/sky';
import { buildWater } from '../../engine/water';
import { place } from '../../engine/zoom';
import type { World } from '../types';
import { type Book, keepBook } from './card';
import { onDisk } from './count';
import { paperCanvas, paperPage } from './paper';

export type Bytes = { card: number; arrays: number };
/** What there is while the part stands and when it has gone, over what lay there before the first. */
export type Round = { stands: Bytes; gone: Bytes };

type Builds = (kit: Kit, city: City) => Part | Promise<Part> | Generator<unknown, Part>;
type Asked = {
	at: readonly [number, number];
	build: Builds;
	/** Who has to stand there already. */
	first?: readonly Builds[];
};

/** The water lets go of the map's steps as it reads them, so each one gets a list of its own. */
const rivers: Builds = (kit) => {
	const { meta, arrays } = kit.baked.water!;
	const water = { meta, arrays: { ...arrays } };
	return buildWater({ ...kit, baked: { water }, guests: guestsOf(true, kit) });
};
const lake: Builds = ({ scene, renderer, height, pass }) =>
	lakePart({ scene, renderer, height, pass, inCity: true });
/** Whoever walks is no part of the city, but comes and goes like one. */
const walker: Builds = (_, city) => {
	const moving = new Moving(city, { x: 0, z: 40, zoom: 0, yaw: 0, tilt: 0 });
	const { object } = moving;
	const wish = { ...newWish(), ahead: 1 };
	const update = ({ time, dt }: { time: number; dt: number }) => {
		moving.step(wish, dt, time);
		moving.update(time);
	};
	return { layer: 'map', object, update, dispose: () => moving.dispose() };
};

const CENTRE = [0, 40] as const;
export const ASKED = {
	sky: { at: CENTRE, build: buildSky },
	rivers: { at: [700, 700], build: rivers },
	people: { at: CENTRE, build: buildPeople },
	traffic: { at: CENTRE, build: layStreets },
	lake: { at: LAKE.at, build: lake },
	garden: { at: MIDDLE, build: buildPlaces },
	walker: { at: CENTRE, build: walker, first: [rivers, layStreets, buildPeople] }
} satisfies Record<string, Asked>;
export type Named = keyof typeof ASKED;

const NOON: World = { hour: 10, season: 'summer', weather: 'clear' };
const LAYERS = ['map', 'blocks', 'trees', 'facades', 'weather', 'traffic', 'people'] as const;
/** Pictures drawn while a part stands, half of them from the street, and after it has gone. */
const [LOOKS, AFTER] = [16, 4];
/** The city's clock when a round begins, in seconds. */
const START = 1200;
const breath = () => new Promise<void>((done) => setTimeout(done));

/** A city with its map and its light, in which nothing stands yet: neither ground nor houses. */
async function empty(eye: { x: number; z: number }): Promise<{ city: City; book: Book }> {
	const canvas = paperCanvas(402, 714);
	const book = keepBook(canvas.getContext('webgl2')!);
	const files = onDisk();
	lighten(true, 'pocket');
	const city = new City(canvas);
	const terrain = await load<HeightMeta>(files.terrain);
	const height = landOf(heightField(terrain.meta, terrain.arrays.cm as Int16Array), true);
	city.height = hackerLand(height);
	const baked = await readMap(files, 'pocket');
	const { left, small } = split(PARTS, eye, 'pocket');
	makeRoom(baked, true, left);
	const outlines = readOutlines(baked.buildings.arrays);
	const { scene, renderer, pipeline } = city;
	const walls = (city.walls = new Walls(outlines));
	const pass: Kit['pass'] = (step) => pipeline.join(step);
	city.kit = { baked, height, walls, scene, renderer, pass, turn: atOnce, left, small };
	made(openNorth(city.kit, outlines, []));
	city.show(LAYERS);
	city.size(402, 714, 1);
	return { city, book };
}

/** Takes a part out of the picture, and lets it give back what it has. */
function puts(city: City, part: Part): void {
	const { parts } = city as unknown as { parts: Part[] };
	parts.splice(parts.indexOf(part), 1);
	part.object.removeFromParent();
	part.dispose();
}

/** `told` hears of every step: when the city is still empty, when the part is there, and when it has
 * gone. */
export async function again(
	name: Named,
	told: (when: string, now: Bytes, city: City) => void = () => {},
	rounds = 3
): Promise<Round[]> {
	const back = paperPage();
	try {
		const { at, build, first = [] }: Asked = ASKED[name];
		const [x, z] = at;
		const { city, book } = await empty({ x, z });
		let time = START;
		const look = async (n: number) => {
			for (let i = 0; i < n; i++) {
				const dt = i ? 1 / 30 : 0;
				const view = { x, z, zoom: i < n / 2 ? 0 : 0.3, yaw: (i / n) * 6, tilt: 0 };
				city.quality = 'low';
				reflect(false);
				city.set(NOON, NOON.hour, dt);
				city.stand(place(view, city.height, city.walls));
				city.draw((time += dt), dt);
				await breath();
			}
		};
		const now = async (): Promise<Bytes> => {
			const { textures, surfaces, buffers } = book.held();
			// Twice, with a breath in between: some things only let go of others when they are gone.
			Bun.gc(true);
			await breath();
			Bun.gc(true);
			return { card: textures + surfaces + buffers, arrays: process.memoryUsage().external };
		};
		const stood = async (one: Builds) =>
			city.join(await city.arrival.turn<Part>(() => one(city.kit!, city)));
		for (const one of first) await stood(one);
		await look(LOOKS);
		const before = await now();
		told('empty', { card: 0, arrays: 0 }, city);
		const weigh = async (when: string): Promise<Bytes> => {
			const { card, arrays } = await now();
			const over = { card: card - before.card, arrays: arrays - before.arrays };
			told(when, over, city);
			return over;
		};
		// In a function of its own: nothing out here may still hold the part when it is weighed as gone.
		const stand = async (): Promise<Bytes> => {
			// The same minute each time, so that the same tram is passing.
			time = START;
			const part = await stood(build);
			// The city does the same with everything of this layer.
			if (part.layer === 'facades') settle(part.object);
			await look(LOOKS);
			const stands = await weigh('there');
			puts(city, part);
			return stands;
		};
		const all: Round[] = [];
		for (let i = 0; i < rounds; i++) {
			const stands = await stand();
			await look(AFTER);
			all.push({ stands, gone: await weigh('gone') });
		}
		return all;
	} finally {
		reflect(true);
		back();
	}
}

if (import.meta.main) {
	const name = (process.argv[2] ?? 'sky') as Named;
	const MB = (bytes: number) => (bytes / 1e6).toFixed(2).padStart(8);
	const rounds = await again(name, (when, { card, arrays }) =>
		console.error(`${name} ${when}: ${MB(card)} MB on the card, ${MB(arrays)} of arrays`)
	);
	console.log(JSON.stringify(rounds));
	process.exit(0);
}
