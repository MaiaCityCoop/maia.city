// A phone closes a page that asks for more memory than it has, and says nothing. So every byte the
// city keeps on the graphics card is counted here, on a card of paper, and has to stay under what a
// phone can carry, whoever adds something to the city.
import { expect, test } from 'bun:test';
import { statSync } from 'node:fs';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, WebGLRenderer } from 'three';
import { WebGLArrayRenderTarget, WebGLRenderTarget } from 'three';
import { bodyFor } from '../engine/people/measured/switch';
import type { Rung } from '../engine/pocket';
import { keepBook } from '../film/weight/card';
import { type Counted, type Home, download, onDisk, printed } from '../film/weight/count';
import { paperCanvas } from '../film/weight/paper';
import { pageScripts } from '../page/build';
import { lighter } from '../ui/stay/picked';

const COUNT = new URL('../film/weight/count.ts', import.meta.url).pathname;
/** Bytes on the card, whichever way one goes. The aim is 350 MB, as film/visitor/phone.ts asks for;
 * this is what has been reached, so that it only ever gets less. Next: the houses' corners (106 MB),
 * the tables of people (45 MB), the water's bed (19 MB) and the signs of the shops (22 MB).
 * It was 660 while the scales read whatever a machine had built by then: 645 MB on a slow one, 660
 * on a fast one. Now they wait until everything stands: 666. */
const CARD = 680e6;
/** What the page may keep in arrays besides. */
const PAGE = 470e6;
/** The same for what a phone opens by itself, and for the least that is still Munich. No phone has
 * told us its limit yet: these hold what is reached (282 and 236 with trams, cars and stops, 149
 * and 136 MB without them), so that it can only get lighter. Wanted are 220 and 180 for the pocket,
 * 120 and 100 for the bare city. */
type Weighs = { card: number; page: number };
const SMALL: Record<Rung, Weighs> = {
	pocket: { card: 290e6, page: 240e6 },
	bare: { card: 160e6, page: 145e6 }
};
/** What may be left on the card of the football ground and the Oktoberfest, back in the middle. */
const LEFT = 25e6;
/** Bytes over the air before the whole city stands. */
const FETCH = 20e6;
/** Of these the page's own script, packed. */
const SCRIPT = 2.1e6;
/** Bytes over the air before somebody can move in the first picture: the first script, the land, the
 * far houses of the whole city, and the near ones around them (gates/stream-early-walk.test.ts counts
 * what is asked for). */
const MOVES = 3e6;
/** Of these the script. Whatever the first picture does not need belongs behind ui/views.ts. */
const FIRST = 0.45e6;

/** What the page's scripts weigh, packed. */
const scripts = pageScripts().then(({ all, first, city }) => {
	const packed = (names: string[]) =>
		names.reduce((sum, name) => sum + Bun.gzipSync(all[name]!).length, 0);
	return { first: packed(first), city: packed(city) };
});

test('the book knows what a picture and a surface weigh, and forgets what is thrown away', () => {
	const canvas = paperCanvas(64, 64);
	const book = keepBook(canvas.getContext('webgl2')!);
	const renderer = new WebGLRenderer({ canvas });
	const own = book.held();
	const t = new DataTexture(new Uint8Array(512 * 512 * 4), 512, 512);
	t.minFilter = LinearMipmapLinearFilter;
	t.magFilter = LinearFilter;
	t.generateMipmaps = true;
	t.needsUpdate = true;
	renderer.initTexture(t);
	const smaller = [512, 256, 128, 64, 32, 16, 8, 4, 2, 1].reduce((sum, s) => sum + s * s * 4, 0);
	expect(book.held().textures - own.textures).toBe(smaller);
	t.dispose();
	expect(book.held().textures).toBe(own.textures);
	const target = new WebGLRenderTarget(100, 50, { samples: 4 });
	renderer.setRenderTarget(target);
	renderer.initRenderTarget(target);
	// Four colours and four depths in each pixel, and the picture they become.
	expect(book.held().surfaces - own.surfaces).toBeGreaterThanOrEqual(100 * 50 * 4 * 4);
	expect(book.held().textures - own.textures).toBe(100 * 50 * 4);
	renderer.setRenderTarget(null);
	target.dispose();
	expect([book.held().surfaces, book.held().textures]).toEqual([own.surfaces, own.textures]);
	// A picture in layers that the card paints itself: the coats of the birds, a jacket's cloth.
	const layers = new WebGLArrayRenderTarget(512, 512, 3, { depthBuffer: false });
	Object.assign(layers.texture, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
	renderer.setRenderTarget(layers, 0);
	expect(book.held().textures - own.textures).toBeCloseTo((512 * 512 * 4 * 3 * 4) / 3, -2);
	renderer.setRenderTarget(null);
	layers.dispose();
	expect(book.held().textures).toBe(own.textures);
});

test('the paper card reads a shader and lets go of its text, as a real card does', () => {
	const card = paperCanvas(64, 64).getContext('webgl2')!;
	const outside = () => {
		Bun.gc(true);
		return process.memoryUsage().external;
	};
	const before = outside();
	const said: string[] = [];
	const programs: WebGLProgram[] = [];
	const LONG = 100_000;
	for (let i = 0; i < 100; i++) {
		const program = card.createProgram();
		const text = `uniform sampler2D tOne${i};\nin vec3 corner${i};\n${`float x${i};\n`.repeat(LONG / 10)}`;
		const shader = card.createShader(card.VERTEX_SHADER)!;
		card.shaderSource(shader, text);
		card.attachShader(program, shader);
		card.linkProgram(program);
		programs.push(program);
		said.push(card.getActiveUniform(program, 0)!.name, card.getActiveAttrib(program, 0)!.name);
	}
	expect(said.slice(-2)).toEqual(['tOne99', 'corner99']);
	// Whoever holds one name must not hold the whole text it was cut from.
	expect(outside() - before).toBeLessThan(LONG * 5);
	expect(programs).toHaveLength(100);
});

test('a phone fetches less than a computer, and not more than a short film', async () => {
	// People are the grown ones there, which need no file (gates/people-shown.test.ts).
	const body = (pointer: string) => bodyFor('', (asked) => ({ matches: asked.includes(pointer) }));
	const phone = download(lighter(onDisk(), 'auto', true), body('coarse'));
	expect(phone).toBe(download(lighter(onDisk(), 'auto', true)));
	expect(download(onDisk(), body('fine'))).toBeGreaterThan(download(onDisk()));
	// Every page opens with the first picture, so its land and its far houses count on every page.
	const files = lighter(onDisk(), 'auto', true);
	const { early, tiles } = files;
	const drawn = [early!, tiles!.houses.far!].map((url) => statSync(new URL(url)).size);
	expect(phone - download({ ...files, early: undefined, tiles: undefined })).toBe(
		drawn[0]! + drawn[1]!
	);
	// The script counts too, packed as every host sends it.
	const { first, city } = await scripts;
	expect(first + city).toBeLessThan(SCRIPT);
	expect(phone + first + city).toBeLessThan(FETCH);
	expect(phone).toBeLessThan(download(onDisk()) * 0.75);
}, 60_000);

test('one can move long before the city is whole, and its script is not waited for', async () => {
	const { first, city } = await scripts;
	const { terrain, early, tiles } = onDisk();
	const { far, ...near } = tiles!.houses;
	const sizes = (urls: readonly string[]) => urls.map((url) => statSync(new URL(url)).size);
	const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
	const land = sum(sizes([terrain, early!, far!]));
	// The nine heaviest tiles of the whole city side by side are more than anybody stands between.
	const heaviest = sizes(Object.values(near)).sort((a, b) => b - a);
	const around = sum(heaviest.slice(0, 9));
	console.log(
		`before one moves: ${first} bytes of script, ${land} of land and far houses, ` +
			`at most ${around} of near ones; with the whole city ${city} of script, room for ${SCRIPT - first - city}`
	);
	expect(first).toBeLessThan(FIRST);
	expect(first + land + around).toBeLessThan(MOVES);
}, 60_000);

/** Opens a city in a process of its own, and lets nothing in it weigh more than it may. */
async function carries(
	which: 'light' | Rung,
	card: number,
	page: number,
	home: Home | '' = ''
): Promise<Counted> {
	const command = ['bun', '--no-env-file', COUNT, which, 'json', home];
	const said = await new Response(Bun.spawn(command, { stderr: 'ignore' }).stdout).text();
	const line = said.split('\n').findLast((text) => text.startsWith('{"steps"'));
	const counted = JSON.parse(line ?? '{}') as Counted;
	console.log(printed(counted));
	for (const { name, most, arrays } of counted.steps) {
		expect([name, most <= card, most]).toEqual([name, true, most]);
		expect([name, arrays <= page, arrays]).toEqual([name, true, arrays]);
	}
	for (const { name, arrays } of counted.built)
		expect([name, arrays <= page, arrays]).toEqual([name, true, arrays]);
	return counted;
}

test('a small machine can carry the whole city, over the roofs and in the street', async () => {
	const counted = await carries('light', CARD, PAGE);
	// What one has seen on the way does not come along: the stadium and the fair stay behind.
	const at = (name: string) => counted.steps.find((step) => step.name.includes(name))!.all;
	expect(at('back on') - at('in the rain')).toBeLessThan(LEFT);
}, 900_000);

/** The heaviest place a phone can open: twenty megabytes more of people, boats and a mirror. */
const AT_LAKE: Weighs = { card: 300e6, page: 275e6 };
test('a phone can also open at the lake, with its boats and its beer garden', async () => {
	const { steps } = await carries('pocket', AT_LAKE.card, AT_LAKE.page, 'lake');
	expect(steps.some(({ name }) => name === 'in it')).toBe(true);
}, 900_000);

// Trams, a walk along the river with its people, and the museum: no other place with traffic has more.
test('a phone can open at Isartor, with its trams and the walk along the Isar', async () => {
	const { built } = await carries('pocket', SMALL.pocket.card, SMALL.pocket.page, 'gate');
	expect(built.map(({ name }) => name)).toContain('traffic');
}, 900_000);

// It comes by itself, with its guests, when somebody is near (engine/stream/sites.ts).
test('a phone can open beside the beer garden in the English Garden', async () => {
	const { steps } = await carries('pocket', SMALL.pocket.card, SMALL.pocket.page, 'garden');
	expect(steps.some(({ name }) => name === 'in it')).toBe(true);
}, 900_000);

for (const [rung, { card, page }] of Object.entries(SMALL) as [Rung, Weighs][])
	test(`the ${rung} city stays light at every step of opening and staying`, async () => {
		const { built } = await carries(rung, card, page);
		expect(built.length).toBeGreaterThan(4);
	}, 900_000);
