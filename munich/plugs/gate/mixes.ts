// Which plug stands where, what happens when one fails, and how two mixes share one stage. Tried
// with boxes, so that every step can be counted.
import { expect, test } from 'bun:test';
import { Group, Mesh, Scene, ShaderMaterial } from 'three';
import { everywhere, type Mix, stands } from '../choice';
import type { Chosen } from '../chosen';
import { served } from '../index';
import { Mixes, type Stands } from '../mixes';
import type { Drawn } from '../shader';
import type { Builder, From, Slot } from '../slot';
import { clouds } from '../slots/clouds';
import { box, boxes, facts, file, plugs } from './kit';

const pick = (name: string) => [everywhere({ 'gate.box.a': name })];

test('the narrowest choice wins: shot, then tile, then season, then the whole world', () => {
	const world = {
		'all/trees': 'a',
		'all:winter/trees': 'b',
		'10023/trees': 'c',
		'10023:winter/trees': 'd',
		'1002322/trees': 'above',
		'1002323/trees': 'newest'
	};
	const at = (tile?: string, season?: 'winter' | 'summer', shot = {}) =>
		stands([world, shot], 'trees', { tile, season });
	expect([at(), at('', 'winter'), at('', 'summer')]).toEqual(['a', 'b', 'a']);
	expect([at('100232'), at('100232', 'winter'), at('2')]).toEqual(['c', 'd', 'a']);
	// `above` hands a slot back to the wider tile; `newest` asks for the city's own.
	expect([at('10023221', 'winter'), at('10023231')]).toEqual(['d', null]);
	expect(at('100232', 'winter', everywhere({ trees: 'shot' }))).toBe('shot');
	expect(stands([world], 'blocks', {})).toBeNull();
	// A shot shows one mix everywhere. Written with a place, its row would never be found.
	expect(() => everywhere({ '12/trees': 'a' })).toThrow('names only the slot');
});

test('a whole table: the own rows with the chosen ones over them, by tile and season', async () => {
	const s = plugs(boxes({ 'a/big': 5, 'c/new': 7 }));
	const world = { '12/gate.box.a': 'big', 'all:winter/gate.box.c': 'new' };
	const wide = async (tile: string, season: 'summer' | 'winter', slot = box) =>
		Object.entries((await s.open([world], { tile, season })).table(slot)).map(
			([k, v]) => k + v.wide
		);
	expect(await wide('123', 'winter')).toEqual(['a5', 'b1', 'c7']);
	expect(await wide('300', 'summer')).toEqual(['a1', 'b1']);
	expect(await wide('123', 'winter', { ...box, more: undefined })).toEqual(['a5', 'b1']);
});

test('for a plug that fails the city itself stands, whatever was shown before', async () => {
	const never = () => new Promise<never>(() => {});
	const late = file(facts({ wide: 3 }, { fits: 2 }));
	const more = { 'gate.box.a/late.json': late, 'gate.box.a/never.json': never };
	const s = plugs({ ...boxes({ 'a/good': 2, 'a/bad': 99 }), ...more }, { wait: 50 });
	const good = await s.open(pick('good'));
	expect(good.use(box, 'a').wide).toBe(2);
	for (const [name, why] of [
		['bad', /wide is 99, not 0 to 9/],
		['lost', /is not here/],
		['late', /promise 2/],
		['never', /did not arrive in 0.05 s/]
	] as const) {
		expect([name, (await s.open(pick(name))).use(box, 'a').wide]).toEqual([name, 1]);
		expect(s.told.at(-1)).toMatch(why);
	}
	const built = await s.build(pick('good'), {}, async (from) => {
		if (from.use(box, 'a').wide === 2) throw new Error('it burst');
	});
	expect([built.use(box, 'a').wide, s.told.at(-1)]).toEqual([1, 'it burst']);
	await expect(s.build([], {}, () => Promise.reject(new Error('all is lost')))).rejects.toThrow();
	// A tool that films wants no stand-in: it lets the trouble stop it.
	const say = (trouble: string) => {
		throw new Error(trouble);
	};
	await expect(plugs({}, { say }).open(pick('lost'))).rejects.toThrow('is not here');
});

test('plugs come by their address, and an address leads nowhere else', async () => {
	const asked: string[] = [];
	const server = Bun.serve({
		port: 0,
		fetch: ({ url }) => {
			asked.push(new URL(url).pathname);
			return url.endsWith('/a.json')
				? Response.json(facts({ wide: 4 }))
				: new Response('', { status: 404 });
		}
	});
	try {
		const get = served(`${server.url}kept`);
		expect((await get('gate.box.a/a')).default.thing).toEqual({ wide: 4 });
		await expect(get('gate.box.a/b')).rejects.toThrow('is not at');
		for (const bad of ['../secret/a', 'gate.box.a/../a', 'gate.box.a/a?x', '/a'])
			await expect(get(bad)).rejects.toThrow('no name of a plug');
		expect(asked).toEqual(['/kept/gate.box.a/a.json', '/kept/gate.box.a/b.json']);
	} finally {
		server.stop(true);
	}
});

test('only what asked for a thing is built again, also through a thing inside a thing', async () => {
	const s = plugs(boxes({ 'a/big': 5 }));
	const count = { inner: 0, outer: 0, other: 0 };
	const inner = (from: From, key: string) => {
		count.inner++;
		return { wide: from.use(box, key).wide };
	};
	const outer = async (from: From) => {
		count.outer++;
		return { inner: await from.make(inner, 'a') };
	};
	const other = (from: From) => {
		count.other++;
		return { ...from.use(box, 'b') };
	};
	const build = async (from: Chosen) => {
		await Promise.all([from.make(other), from.make(other)]);
		return (await from.make(outer)).inner.wide;
	};
	const [now, same] = [await s.open([]), await s.open([])];
	expect([await build(now), await build(same)]).toEqual([1, 1]);
	expect(count).toEqual({ inner: 1, outer: 1, other: 1 });
	const next = await s.open(pick('big'));
	expect(await build(next)).toBe(5);
	expect(count).toEqual({ inner: 2, outer: 2, other: 1 });
	// The same function with another key is another thing.
	expect(await now.make(inner, 'b')).not.toBe(await now.make(inner, 'a'));
	now.drop();
	expect(await build(same)).toBe(1);
	for (const one of [same, next]) one.drop();
	expect(s.built.size).toBe(0);
});

test('things that wait for each other say so, and what asks too late does as well', async () => {
	const s = plugs();
	const chick = async (from: From): Promise<unknown> => ({ egg: await from.make(egg) });
	const egg = async (from: From): Promise<unknown> => ({ chick: await from.make(chick) });
	const now = await s.open([]);
	await expect(now.make(chick)).rejects.toThrow(/(chick and egg|egg and chick) go in a circle/);
	// Asked for side by side, neither is inside the other yet when they begin to wait.
	const both = await Promise.allSettled([now.make(egg), now.make(chick)]);
	expect(both.map((one) => one.status)).toEqual(['rejected', 'rejected']);
	let later!: From;
	await now.make((from) => {
		later = from;
		return {};
	});
	expect(() => later.use(box, 'a')).toThrow('not later');
	await expect(later.make(chick)).rejects.toThrow('not later');
});

/** A part of the stage that writes down all that happens to it. */
const part =
	(name: 'a' | 'b', log: string[]): Builder<Stands & { tick(): void }> =>
	(from) => {
		const { wide } = from.use(box, name);
		if (wide === 6) throw new Error('six is one too many');
		const note = (what: string) => () => void log.push(`${what} ${name}${wide}`);
		log.push(`build ${name}${wide}`);
		const object = new Group();
		object.name = `${name}${wide}`;
		const tick = () => {
			if (wide === 7) throw new Error('seven has no wheels');
		};
		return { object, tick, enter: note('enter'), leave: note('leave'), dispose: note('free') };
	};
const stage = (widths: Record<string, number>, how?: Parameters<typeof plugs>[1]) => {
	const s = plugs(boxes(widths), how);
	const [log, warmed]: [string[], string[][]] = [[], []];
	const scene = new Scene();
	const warm = async (drawn: Drawn[]) => void warmed.push(drawn.map(({ object }) => object.name));
	const mixes = new Mixes(s, [[part('a', log)], [part('b', log)]], scene, warm);
	const names = () => scene.children.map((o) => o.name);
	return { s, mixes, warmed, names, did: () => log.splice(0).join(', ') };
};

test('two mixes stand on one stage: only what differs is built twice, comes and goes', async () => {
	const { s, mixes, warmed, names, did } = stage({ 'a/big': 5, 'a/bad': 6 });
	const big: Mix = { 'gate.box.a': 'big', light: 'simple', blocks: 'torn' };
	await mixes.prepare([big]);
	expect([did(), names()]).toEqual(['build a1, build b1, build a5', []]);
	// Only what is new is compiled.
	expect(warmed).toEqual([['a1', 'b1'], ['a5']]);
	mixes.show({});
	expect([did(), names()]).toEqual(['enter a1, enter b1', ['a1', 'b1']]);
	// One frame of a wipe draws both halves; the part they share stays where it is.
	const both = mixes.show(big);
	expect([did(), names()]).toEqual(['leave a1, enter a5', ['b1', 'a5']]);
	// Light and whole parts change hands elsewhere, so they make no other mix.
	expect([mixes.show({ 'gate.box.a': 'big' }) === both, did(), s.told]).toEqual([true, '', []]);
	// A mix that will not build shows the city itself, never what happened to stand before it.
	const bad: Mix = { 'gate.box.a': 'bad' };
	await mixes.prepare([bad]);
	expect([did(), s.told.at(-1)]).toEqual(['', 'six is one too many']);
	// What stands on the stage stays ready, or the very next frame would find nothing.
	expect([mixes.show(big) === both, did()]).toEqual([true, '']);
	mixes.show(bad);
	expect([did(), names()]).toEqual(['leave a5, enter a1', ['b1', 'a1']]);
	await mixes.prepare([]);
	expect(did()).toBe('free a5');
	expect(() => mixes.show(big)).toThrow('was not prepared');
});

test('a part that stops in a frame is taken down, and the city goes on', async () => {
	const { s, mixes, names } = stage({ 'a/seven': 7, 'b/big': 5 });
	const seven: Mix = { 'gate.box.a': 'seven', 'gate.box.b': 'big' };
	await mixes.prepare([seven]);
	mixes.show(seven);
	const ticked: string[] = [];
	const frame = () =>
		mixes.each((one) => {
			one.tick();
			ticked.push(one.object.name);
		});
	frame();
	expect([s.told, names()]).toEqual([['a7 stopped in a frame: seven has no wheels'], ['a1', 'b1']]);
	expect(ticked).toEqual(['a1', 'b1']);
	// It does not come back with the next shot either.
	await mixes.prepare([seven]);
	mixes.show(seven);
	expect(names()).toEqual(['a1', 'b1']);
	// If one of the city's own parts stops, the city goes on without it, in every mix.
	const big: Mix = { 'gate.box.b': 'big' };
	await mixes.prepare([big]);
	mixes.show(big);
	mixes.each((one) => {
		if (one.object.name === 'a1') throw new Error('no more');
	});
	expect(names()).toEqual(['b5']);
	await mixes.prepare([big]);
	mixes.show({});
	expect(names()).toEqual(['b1']);
});

test('a choice that nobody asks for is told, and a shader that nobody draws is refused', async () => {
	const { s, mixes } = stage({ 'c/new': 2 });
	await mixes.prepare([{ 'gate.box.c': 'new' }]);
	expect(s.told).toEqual(['gate.box.c is chosen, and nothing in the city asks for it yet']);
	const mist = clouds.own.field!.map((line) => line.replace('uSlab.z * part', 'uSlab.z'));
	const name = 'weather.clouds.field/mist.json';
	const t = plugs({ [name]: file(facts(mist)) });
	const sky =
		(told: boolean): Builder<Stands> =>
		(from) => {
			const field = from.use(clouds as Slot<string[]>, 'field').join('\n');
			const quad = new Mesh(undefined, new ShaderMaterial({ fragmentShader: field }));
			return {
				object: new Group(),
				draws: told ? [{ object: quad, into: null }] : [],
				dispose() {}
			};
		};
	const show = (told: boolean) =>
		new Mixes(t, [[sky(told)]], new Scene(), async () => {}).prepare([
			{ 'weather.clouds.field': 'mist' }
		]);
	await show(true);
	expect(t.told).toEqual([]);
	await show(false);
	expect(t.told).toEqual(['weather.clouds.field: no part names what it draws with this shader']);
});
