// Whether the library finds what people look for, tells honestly how each thing came to be, and
// lets one choose, take back and send a choice. Everything here runs without a screen.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gather } from '../bake/library/gather';
import { kept, modules } from '../bake/library/find';
import { nightOf, parse } from '../bake/library/night';
import { SERIES } from '../film/series';
import { current, plugThing, read, type Thing, written } from '../library/catalogue';
import {
	beside,
	changes,
	choose,
	draftOf,
	exceptions,
	join,
	layersOf,
	linkOf,
	readBook,
	standing,
	tileAt,
	tilesAround,
	undo,
	UNTOUCHED
} from '../library/compare';
import {
	branches,
	historyOf,
	lanes,
	pieceOf,
	readNight,
	sharedStart,
	stepsOf,
	type Version,
	writtenNight
} from '../library/history';
import { counts, Shelf } from '../library/search';
import { slips, split, stems } from '../library/words';
import { slots as allSlots } from '../plugs/find';
import { stands } from '../plugs/choice';
import { BUDGET, fit, type Slot } from '../plugs/slot';
import { whole } from '../plugs/slots/parts';

const thing = (id: string, more: Partial<Thing> = {}): Thing => ({
	id,
	family: 'trees',
	name: id,
	says: '',
	tags: [],
	seasons: ['spring', 'summer', 'autumn', 'winter'],
	places: [],
	by: 'maia',
	licence: 'none yet',
	rests: [],
	at: '',
	state: 'runs',
	from: [],
	...more
});
const facts = (wide: number, more = {}) => ({
	...{ fits: 1, by: 'gate', at: '2026-12-26T22:00Z', says: 'A box.', licence: 'CC0-1.0' },
	...{ rests: [], thing: { wide, tall: 2, sides: [1, 2] }, ...more }
});

let found: Promise<Thing[]> | undefined;
/** The real shelf, looked for once. */
const real = () => {
	found ??= Promise.all([modules(() => {}), kept()]).then(([m, k]) => current(gather(m), k));
	return found;
};
const names = (shelf: Shelf, text: string, most = 5) =>
	shelf
		.find(text)
		.hits.slice(0, most)
		.map((hit) => hit.thing.id);

test('words are cut to what they share, in two languages', () => {
	expect(stems('Linden cars Bäume trees')).toEqual(stems('Linde car Baum tree'));
	expect(stems('Straßenbahn')).toEqual(stems('strassenbahn'));
	expect(split('U-Bahn, Kleinhesseloher See!')).toEqual(['ubahn', 'kleinhesseloher', 'see']);
	expect([slips('lidnen', 'linden', 2), slips('tram', 'tram', 2)]).toEqual([1, 0]);
});

test('everything the city is made of is on the shelf, found by looking', async () => {
	const things = await real();
	const ids = new Set(things.map(({ id }) => id));
	expect(ids.size).toBe(things.length);
	const slots = (await allSlots()).filter((slot) => slot.name);
	const places = slots.flatMap((slot) => Object.keys(slot.own).map((key) => `${slot.name}.${key}`));
	const plugs = Object.keys(await kept()).map((path) =>
		path.replace('/', '@').replace('.json', '')
	);
	const parts = Object.keys(whole()).map((path) => path.replace('/', '@').replace('.json', ''));
	const shots = SERIES.flatMap((e) => e.shots.map((shot) => `cameras.${e.id}.${shot.id}`));
	const films = SERIES.map((e) => `films.${e.id}`);
	expect([...places, ...plugs, ...parts, ...shots, ...films].filter((id) => !ids.has(id))).toEqual(
		[]
	);
	const { MODELS } = await import('../engine/landmarks/models');
	const { PLACES } = await import('../engine/under/places');
	const family = (name: string) => things.filter((t) => t.family === name);
	expect(family('landmarks').length).toBeGreaterThanOrEqual(MODELS.length);
	expect(family('stations').length).toBe(PLACES.length);
	expect(family('rooms').length).toBeGreaterThan(5);
	// Each says in plain words what it is, and whoever waits says why.
	expect(things.filter((t) => !t.name || !t.says || !t.from.length).map((t) => t.id)).toEqual([]);
	expect(things.filter((t) => t.state === 'waiting' && !t.waits).map((t) => t.id)).toEqual([]);
	expect(things.filter((t) => t.state === 'broken' && !t.broke).map((t) => t.id)).toEqual([]);
});

test('typed badly, in German or in English, it is found', async () => {
	const shelf = new Shelf(await real());
	for (const typed of ['linden', 'Linde', 'lidnen', 'Lindenbaum', 'lime tree', 'limes'])
		expect([typed, names(shelf, typed)[0]]).toEqual([typed, 'trees.species.lime']);
	const first = (typed: string) => shelf.find(typed).hits[0]!.thing;
	for (const typed of ['tram', 'Straßenbahn', 'strasenbahn', 'Trambahn'])
		expect([typed, first(typed).family]).toEqual([typed, 'trams']);
	expect(first('Auto').family).toBe('cars');
	expect(first('Fahrrad').family).toBe('bicycles');
	expect(names(shelf, 'parkbank')[0]).toBe('street.furniture.bench');
	expect(names(shelf, 'Marienplatz ubahn')[0]).toMatch(/marienplatz-u/);
	expect(names(shelf, 'frauenkriche').join()).toMatch(/frauenkirche/);
	expect(shelf.find('xqzwv')).toEqual({
		hits: [],
		total: 0,
		heard: [{ typed: 'xqzwv', none: true }]
	});
});

test('boats are found at the Kleinhesseloher See, however it is spelt', () => {
	const at = [{ name: 'Kleinhesseloher See', x: 1660, z: -2653, often: 10 }];
	const boat = thing('boats.rowing', { family: 'boats', name: 'Rowing boat', places: at });
	const shelf = new Shelf([thing('a'), thing('trees.birch'), boat]);
	for (const typed of [
		...['boat', 'boats', 'Boot', 'Boote', 'Ruderboot', 'rudrboot', 'kleinhesseloher see'],
		...['Kleinhesseloer See', 'kleinhesselohersee', 'boats in kleinhesseloher see']
	])
		expect([typed, names(shelf, typed)]).toEqual([typed, ['boats.rowing']]);
});

test('several words, seasons, colours and lists narrow it down', () => {
	const shelf = new Shelf([
		thing('t.red', { family: 'trams', name: 'Long tram', tags: ['red'], seasons: ['winter'] }),
		thing('t.blue', { family: 'trams', name: 'Short tram', tags: ['blue'] }),
		thing('c.red', { family: 'cars', name: 'Compact car', tags: ['red'], state: 'kept' }),
		thing('plough', { family: 'cars', name: 'Snow plough', tags: ['snow'], seasons: ['winter'] }),
		thing('parasol', { seasons: ['summer'], cost: { calls: 1, triangles: 50, mb: 1 } }),
		thing('torn', { state: 'broken', broke: 'It has holes.', by: 'Anna' })
	]);
	expect(names(shelf, 'red tram winter')[0]).toBe('t.red');
	expect(names(shelf, 'rote Straßenbahn')[0]).toBe('t.red');
	expect(names(shelf, 'something for snow')[0]).toBe('plough');
	expect(names(shelf, 'etwas für den Schnee')[0]).toBe('plough');
	const ids = (ask: Parameters<Shelf['find']>[0]) => shelf.find(ask).hits.map((h) => h.thing.id);
	expect(ids({ family: 'cars', state: 'kept' })).toEqual(['c.red']);
	expect(ids({ season: 'summer', most: { triangles: 100 } })).toEqual(['parasol']);
	expect(ids('by:anna')).toEqual(['torn']);
	expect(ids('state:broken holes')).toEqual(['torn']);
	expect(ids('triangles<100')).toEqual(['parasol']);
	expect(counts(shelf.things, (t) => t.family)).toEqual(
		['cars', 'trams', 'trees'].map((f) => [f, 2])
	);
});

test('twenty thousand things answer before the next key is pressed', () => {
	const words = 'lime maple tram bench lamp red blue tall small wide old stone snow river'.split(
		' '
	);
	const many = Array.from({ length: 20_000 }, (_, i) =>
		thing(`thing.${i}`, {
			name: `${words[i % 14]} ${words[(i * 5) % 13]} ${i}`,
			tags: [words[(i * 3) % 11]!],
			says: `A ${words[(i * 7) % 14]} beside a ${words[(i * 11) % 14]}.`
		})
	);
	const shelf = new Shelf(many);
	const once = (q: string) => {
		const start = process.cpuUsage();
		expect(shelf.find(q).total).toBeGreaterThan(0);
		return process.cpuUsage(start).user / 1000;
	};
	const typed = ['red tram', 'lidnen', 'etwas für schnee', 'l', 'strasenbahn', 'old ston'];
	const times = typed.map((q) => Math.min(once(q), once(q), once(q)));
	// Processor time, for the clock tells more of the neighbours, and the least of three, for clearing
	// up is counted too. No search keeps anything for the next. Measured: 2 to 22 ms.
	expect(times.toSorted((a, b) => a - b)[3]!).toBeLessThan(60);
});

const own = thing('box.a', { slot: 'box.a', thing: facts(1).thing });
const plugs = {
	'box.a/wide-aaaaaaaaaaaa.json': facts(4, { by: 'Anna', at: '2026-12-26T21:00Z' }),
	'box.a/tall-bbbbbbbbbbbb.json': facts(2, { by: 'Ben', broke: 'It leans.' }),
	'box.a/both-cccccccccccc.json': facts(4, {
		at: '2026-12-26T23:00Z',
		before: ['wide-aaaaaaaaaaaa', 'tall-bbbbbbbbbbbb']
	})
};

test('a thing has a line back to its first version, and two hands make two branches', () => {
	const all = current([own], plugs);
	const line = historyOf(own, all);
	const [first, wide, tall, both] = line as [Version, Version, Version, Version];
	expect(line.map((v) => [v.name, v.by, v.before.length])).toEqual([
		['own', 'maia', 0],
		['wide', 'Anna', 1],
		['tall', 'Ben', 1],
		['both', 'gate', 2]
	]);
	expect([wide.words, tall.broke]).toEqual([['wide: 1 → 4, 4 times as much'], 'It leans.']);
	expect(
		branches(line)
			.get(first.id)!
			.map((v) => v.name)
	).toEqual(['wide', 'tall']);
	expect(lanes(line).map(({ lane }) => lane)).toEqual([0, 0, 1, 0]);
	expect(sharedStart(wide.id, tall.id, line)?.id).toBe(first.id);
	expect(sharedStart(both.id, tall.id, line)?.id).toBe(tall.id);
	expect([wide.sure, both.sure]).toEqual([false, true]);
});

test('every kept plug and whole part of the city goes back to a first version', async () => {
	const things = await real();
	for (const t of things.filter((one) => one.plug)) {
		const line = historyOf(t, things);
		expect(line.map((v) => v.id)).toContain(t.id);
		const back = [t.id];
		for (let id: string | undefined = t.id; id; ) {
			id = line.find((v) => v.id === id)!.before[0];
			if (id) back.push(id);
		}
		expect([t.id, back.at(-1)]).toEqual([t.id, line[0]!.id]);
	}
});

test('two versions join number by number, and a clash is shown, never settled in silence', () => {
	const start = { wide: 1, tall: 2, leaf: { long: 3, colour: '#00ff00' }, sides: [1, 2] };
	const a = { ...start, wide: 5, sides: [1, 9] };
	const b = { ...start, leaf: { long: 4, colour: '#00ff00' }, sides: [7, 2] };
	const joined = join(start, a, b);
	expect(joined.thing).toEqual({ ...b, wide: 5, sides: [7, 9] });
	expect([joined.clashes, joined.fromA.length, joined.fromB.length]).toEqual([[], 2, 2]);
	const c = { ...b, wide: 3 };
	const open = join(start, a, c);
	expect([open.thing, open.clashes.length]).toEqual([null, 1]);
	expect(open.clashes[0]).toMatchObject({ path: 'wide', start: 1, a: 5, b: 3 });
	expect(open.clashes[0]!.words).toBe('wide was 1; one made it 5, the other 3');
	const wide = (how: 'a' | 'b' | 'start' | { value: number }) =>
		(join(start, a, c, { wide: how }).thing as typeof start).wide;
	expect([wide('a'), wide('b'), wide('start'), wide({ value: 4 })]).toEqual([5, 3, 1, 4]);
	// Two sound halves can make a wrong whole, and the slot's promise says so.
	const promise: Slot<{ low: number; high: number }> = {
		...{ name: 'gate.box', version: 1, says: '', own: {}, most: BUDGET },
		limits: { low: [0, 9], high: [0, 9] },
		wrong: ({ low, high }) => (low < high ? [] : ['it stands on its head'])
	};
	const upside = join({ low: 1, high: 5 }, { low: 4, high: 5 }, { low: 1, high: 3 }).thing;
	expect(() => fit(promise, { ...facts(1), thing: upside })).toThrow(/on its head/);
	// What goes on to plugs/keep.ts names both, and is as strict as the stricter licence.
	const [x, y] = [thing('x', { plug: 'x-1', licence: 'CC0-1.0', rests: ['me'] }), own];
	expect(draftOf(x, { ...y, licence: 'ODbL-1.0' }, joined.thing, 'Anna')).toMatchObject({
		...{ by: 'Anna', licence: 'ODbL-1.0', rests: ['me'], before: ['x-1', 'own'] }
	});
	expect(draftOf(x, y, joined.thing, 'Anna').licence).toBe('');
	// The same change twice is no clash; a number changed inside something thrown away is one.
	expect(join(start, a, { ...start, wide: 5 }).thing).toEqual(a);
	const { leaf: _, ...bald } = start;
	expect(join(start, bald, b).clashes.map(({ path }) => path)).toEqual(['leaf']);
	expect(start).toEqual({ wide: 1, tall: 2, leaf: { long: 3, colour: '#00ff00' }, sides: [1, 2] });
});

test('two versions beside each other, in numbers and words', () => {
	const words = changes({ bark: '#6d6257', tall: [20, 30] }, { bark: '#3d3227', tall: [20, 15] });
	expect(words.map(({ path }) => path)).toEqual(['bark', 'tall.1']);
	expect(words[0]!.words).toMatch(/darker/);
	expect(words[1]!.words).toMatch(/^tall, second: 30 → 15, half/);
	const cost = (triangles: number) => ({ calls: 1, triangles, mb: 1 });
	const [a, b] = [
		thing('a', { cost: cost(100) }),
		thing('a', { cost: cost(200), broke: 'It leans.' })
	];
	expect(beside(a, b).map(({ what }) => what)).toEqual(['what is broken', 'triangles']);
	expect(beside(a, a)).toEqual([]);
});

const SLOT = 'trees.species.lime';
test('another tree for the whole city, for a place, a season, a shot, and back again', () => {
	expect(tileAt(0, 0)).toBe('10023202221112112');
	const lake = { x: 1660, z: -2653 };
	let book = choose(UNTOUCHED, SLOT, 'fine');
	expect(book.world).toEqual({ [`all/${SLOT}`]: 'fine' });
	book = choose(book, SLOT, 'heavy', { at: lake });
	expect(book.world[`${tileAt(1660, -2653)}/${SLOT}`]).toBe('heavy');
	book = choose(book, SLOT, 'bare', { season: 'winter' });
	book = choose(book, SLOT, 'gold', { shot: 'the-roofs' });
	const at = (x: number, z: number) => ({ at: { x, z } });
	expect(standing(book, SLOT, at(0, 0))).toBe('fine');
	expect(standing(book, SLOT, { ...at(0, 0), season: 'winter' })).toBe('bare');
	expect(standing(book, SLOT, at(1660, -2653))).toBe('heavy');
	expect(standing(book, SLOT, { ...at(0, 0), shot: 'the-roofs' })).toBe('gold');
	// The very rows plugs/choice.ts reads.
	expect(stands(layersOf(book, 'the-roofs'), SLOT, {})).toBe('gold');
	expect(exceptions(book, SLOT).length).toBe(3);
	// The city's own can stand in one place while another one stands around it.
	const mixed = choose(book, SLOT, null, { at: lake });
	expect([standing(mixed, SLOT, at(1660, -2653)), standing(mixed, SLOT)]).toEqual([null, 'fine']);
	for (let i = 0; i < 4; i++) book = undo(book);
	expect([book.world, book.shots, undo(book)]).toEqual([{}, {}, book]);
});

test('a place is as wide as one says, in as few tiles as will do', () => {
	const tiles = tilesAround({ x: 1660, z: -2653, reach: 1500 });
	expect(new Set(tiles).size).toBe(tiles.length);
	expect(tiles.length).toBeLessThan(120);
	const inside = (x: number, z: number) => tiles.some((t) => tileAt(x, z).startsWith(t));
	expect([inside(1660, -2653), inside(660, -1700), inside(-3000, 0)]).toEqual([true, true, false]);
	expect(tilesAround({ x: 0, z: 0 })).toEqual([tileAt(0, 0)]);
});

test('a choice travels as a link, and a bad link does no harm', () => {
	let book = choose(UNTOUCHED, SLOT, 'fine-f13c4a3cfa85', { season: 'winter' });
	book = choose(book, 'blocks', 'plain', { shot: 'the-floor' });
	const again = readBook(`#${linkOf(book)}`);
	expect(again.refused).toEqual([]);
	expect([again.book.world, again.book.shots]).toEqual([book.world, book.shots]);
	const bridge = choose(UNTOUCHED, 'riverside.bridge.Innere Ludwigsbrücke', 'old');
	expect(readBook(linkOf(bridge)).book.world).toEqual(bridge.world);
	const bad = [
		...['all/__proto__=x', 'all/trees=<img>', '9/trees=balls', 'all/../x=y', 'all:monsoon/trees=a'],
		...['__proto__~all/trees=balls', '%E0%A4%A', 'all/trees', `all/trees=${'x'.repeat(99)}`]
	];
	const { book: read, refused } = readBook(bad.join('&'));
	expect([read.world, refused.length]).toEqual([{}, 8]);
	expect(Object.keys(read.shots)).toEqual(['__proto__']);
	expect(({} as Record<string, unknown>)['all/trees']).toBeUndefined();
	expect(layersOf(read, 'constructor').length).toBe(1);
	const flood = Array.from({ length: 999 }, (_, i) => `all/trees.s${i}=balls`).join('&');
	expect(Object.keys(readBook(flood).book.world).length).toBe(400);
});

const M = '\u0001';
const patch = (path: string, blob: string, body: string, born = '') =>
	`diff --git a/munich/${path} b/munich/${path}\n${born}index 0000000..${blob}\n--- a\n+++ b\n@@ -1 +1 @@\n${body}\n`;
const at = 1798316000;
const LOG = [
	`${M}aaa\t${at}\tClaude\tThe first sky\n\n`,
	patch('engine/sky/sun.ts', 'a1', '+const GLOW = 2;', 'new file mode 100644\n'),
	`${M}bbb\t${at + 60}\tClaude\tmunich at 20:14:20\n\n`,
	patch(
		'engine/sky/sun.ts',
		'a2',
		'-const GLOW = 2;\n+// Lower, or else the towers burn out.\n+const GLOW = 1.5;'
	),
	`${M}ccc\t${at + 120}\tClaude\tmunich at 20:15:20\n\n`,
	patch('engine/sky/sun.ts', 'a3', '-const GLOW = 1.5;\n+const GLOW\n+\t= 1.5;'),
	`${M}ddd\t${at + 180}\tClaude\tmunich at 20:16:20\n\n`,
	patch('engine/sky/sun.ts', 'a1', '-const GLOW\n-\t= 1.5;\n+const GLOW = 2;')
].join('');

test('the log of the night: what changed, why, and a picture of that minute', () => {
	const night = nightOf(parse(LOG), [
		{ file: 'sky-late.jpg', area: 'sky', at: at + 90 },
		{ file: 'lake.jpg', area: 'lake', at: at + 60 }
	]);
	const sky = night.areas.sky!;
	expect(sky.map(({ step }) => step)).toEqual(['aaa', 'bbb', 'ddd']);
	expect(sky[0]).toMatchObject({ says: 'The first sky', made: [0], more: 1, less: 0 });
	expect(sky[1]).toMatchObject({
		numbers: ['GLOW 2 → 1.5'],
		why: 'Lower, or else the towers burn out.',
		picture: { file: 'sky-late.jpg', off: 30 }
	});
	expect(sky[2]!.back).toBe('aaa');
	expect(readNight(writtenNight(night))).toEqual({ ...night, sheet: undefined });
	const steps = stepsOf(thing('sky.sun', { from: ['engine/sky/sun.ts'] }), night);
	expect(steps.map((v) => v.before.length)).toEqual([0, 1, 1]);
	expect(steps[1]!.words).toContain('GLOW 2 → 1.5');
	expect(steps[2]!.words).toEqual(['Back to what it was before.']);
});

test('a kept plug that came after the bake is there, and a choice says who runs', () => {
	const path = 'box.a/wide-aaaaaaaaaaaa.json';
	const fresh = plugThing(path, plugs[path], own);
	expect(fresh).toMatchObject({ id: 'box.a@wide-aaaaaaaaaaaa', state: 'kept', slot: 'box.a' });
	const now = current([own], plugs, [{ 'all/box.a': 'wide-aaaaaaaaaaaa' }]);
	expect(now.filter((t) => t.state === 'runs').map((t) => t.id)).toEqual([fresh.id]);
	expect(read(written(now))).toEqual(now.toSorted((a, b) => (a.id < b.id ? -1 : 1)));
});

test('what the bake wrote down can be read: boats at their lake, and every picture on the sheet', () => {
	const file = (name: string) => readFileSync(new URL(`../bake/library/${name}`, import.meta.url));
	const shelf = new Shelf(read(file('things.jsonl').toString()));
	const boats = shelf.find('Boot Kleinheseloher See').hits.slice(0, 3);
	expect(boats.map((h) => h.thing.id)).toContain('lake.boat.row');
	const night = readNight(file('night.jsonl').toString());
	const steps = Object.values(night.areas).flat();
	const files = steps.flatMap(({ picture }) => picture?.file ?? []);
	expect(files.filter((name) => !pieceOf(night, name))).toEqual([]);
	expect(steps.filter((s) => s.files.some((f) => !night.files[f]))).toEqual([]);
});
