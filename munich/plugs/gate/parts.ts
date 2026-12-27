// Plugs on the real city: trees, walls and whole kept parts. They are built, weighed, sealed and
// freed here as they are in the app.
import { expect, test } from 'bun:test';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { BoxGeometry, Mesh, MeshStandardMaterial, type Object3D, Texture } from 'three';
import { type Arrays, unpack } from '../../city/pack';
import { grow } from '../../engine/plants/grow';
import { buildModel } from '../../engine/plants/model';
import { HABIT } from '../../engine/plants/species';
import { ground } from '../../gates/read';
import type { Kit } from '../../versions/version';
import type { Chosen } from '../chosen';
import { everywhere } from '../choice';
import { overOf } from '../slot';
import { build } from '../slots/parts';
import { costOf, grown, species } from '../slots/species';
import { faces, wall } from '../slots/wall';
import { box, boxes, facts, file, kept, plugs } from './kit';

const MUNICH = new URL('../../', import.meta.url).pathname;
const LIME = everywhere({ 'trees.species.lime': kept('trees.species.lime', 'fine') });

test('a tree species: the own ones are the trees of today, a chosen one grows beside them', async () => {
	const before = JSON.stringify(HABIT);
	const s = plugs();
	const [now, then] = [await s.open([]), await s.open([LIME])];
	const [own, fine] = [await now.make(grown, 'lime'), await then.make(grown, 'lime')];
	expect(own.models[0]).toEqual(buildModel('lime', grow(HABIT.lime, 1)));
	expect(fine.models[0]!.arrays.position).not.toEqual(own.models[0]!.arrays.position);
	// Nobody chose another bush, so both cities share one.
	expect(await now.make(grown, 'bush')).toBe(await then.make(grown, 'bush'));
	expect(JSON.stringify(HABIT)).toBe(before);
	// Each kind alone keeps its share, pictures and all.
	for (const kind of Object.keys(species.own)) {
		const cost = costOf((await then.make(grown, kind)).models);
		expect([kind, overOf(cost, species.most), cost.mb > 1]).toEqual([kind, [], true]);
	}
	expect(s.told).toEqual([]);
}, 60_000);

const data = (names: string[]): Record<string, Arrays> =>
	Object.fromEntries(
		names.map((n) => {
			const zipped = readFileSync(`${MUNICH}versions/data/${n}.bin`);
			return [n.split('-')[0]!, unpack(new Uint8Array(gunzipSync(zipped)).buffer).arrays];
		})
	);
const kitFor = async (names: string[]) =>
	({ data: data(names), height: ground() }) as unknown as Kit;
const [blocks, trees] = [build('blocks', kitFor), build('trees', kitFor)];
const freed = (object: Object3D) => {
	const gone = { count: 0 };
	object.traverse((o) => {
		if (o instanceof Mesh) o.geometry.addEventListener('dispose', () => gone.count++);
	});
	return gone;
};

test('a whole kept part: old and new stand side by side for a wipe, then the old one goes', async () => {
	const s = plugs();
	const open = (name: string) => s.open([everywhere({ blocks: name })]);
	const [now, next] = [await open('torn'), await open('plain')];
	const [torn, plain] = [(await now.make(...blocks))!, (await next.make(...blocks))!];
	expect(torn.cost.triangles).toBeGreaterThan(100_000);
	expect(plain.object).not.toBe(torn.object);
	// Both were sealed with the same names for their programs; three must not mix them up.
	const keyOf = ({ object }: typeof torn) => {
		const keys: string[] = [];
		object.traverse(
			(o) => void (o instanceof Mesh && keys.push(o.material.customProgramCacheKey()))
		);
		return keys[0]!;
	};
	expect([keyOf(torn), keyOf(plain)]).toEqual([
		expect.stringMatching(/^blocks\/torn /),
		expect.stringMatching(/^blocks\/plain /)
	]);
	// For the newest the city builds its own part, so there is nothing to give.
	expect(await (await s.open([])).make(...blocks)).toBeNull();
	const gone = [freed(torn.object), freed(plain.object)];
	now.drop();
	expect(gone.map((g) => g.count > 0)).toEqual([true, false]);
	next.drop();
	expect(gone.map((g) => g.count > 0)).toEqual([true, true]);
}, 60_000);

test('a mix that asks for too much is refused, unless people have seen it as it was', async () => {
	const heavy = { object: 1, cost: { calls: 1, triangles: 3e6, mb: 1 } };
	const s = plugs(boxes({ 'a/big': 5 }));
	const two = async (from: Chosen) => {
		if (from.use(box, 'a').wide === 5) {
			await from.make(() => ({ ...heavy }));
			await from.make(() => ({ ...heavy }));
		}
	};
	const own = await s.build([everywhere({ 'gate.box.a': 'big' })], {}, two);
	expect(s.told).toEqual(['this mix asks for too much: triangles: 6.00 of 4 million']);
	expect(own.cost().triangles).toBe(0);
	// 39,459 trees of 100 triangles, says versions/index.ts: slow, and still the first city.
	const first = await s.build(
		[everywhere({ blocks: 'torn', trees: 'heavy' })],
		{},
		async (from) => {
			await from.make(...blocks);
			await from.make(...trees);
		}
	);
	expect(first.cost().triangles).toBeGreaterThan(39_459 * 100);
	expect(s.told[1]).toMatch(/^this mix asks for too much: triangles/);
	first.drop();
	expect(s.built.size).toBe(0);
}, 60_000);

/** Everything of the card that can be reached from a thing, by the way that leads there. */
function reach(thing: unknown): Map<object, string> {
	const found = new Map<object, string>();
	const seen = new Set<unknown>();
	const walk = (o: any, path: string): void => {
		if (!o || typeof o !== 'object' || seen.has(o) || ArrayBuffer.isView(o)) return;
		seen.add(o);
		if (o.isMaterial || o.isBufferGeometry || o.isTexture || o.isRenderTarget) {
			found.set(o, path);
			o.addEventListener('dispose', () => found.delete(o));
		}
		for (const [key, value] of Object.entries(o))
			if (key !== 'parent' && key !== '_listeners') walk(value, `${path}.${key}`);
	};
	walk(thing, '');
	return found;
}

test('what is let go leaves nothing on the card', async () => {
	const make = () => ({
		object: new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: new Texture() })),
		update() {}
	});
	const drawn = facts({ name: 'blocks/drawn', data: [], make });
	const s = plugs({ 'blocks/drawn.json': file(drawn) });
	for (const [name, word, built] of [
		['the wall', 'torn', (from: Chosen) => from.make(faces)],
		['a tree', 'torn', (from: Chosen) => from.make(grown, 'bush')],
		['the first houses', 'torn', (from: Chosen) => from.make(...blocks)],
		['the first trees', 'torn', (from: Chosen) => from.make(...trees)],
		['houses with a picture', 'drawn', (from: Chosen) => from.make(...blocks)]
	] as const) {
		const from = await s.open([everywhere({ blocks: word, trees: 'balls' })]);
		const left = reach(await built(from));
		expect([name, left.size > 1 || name === 'a tree']).toEqual([name, true]);
		from.drop();
		expect([name, [...left.values()]]).toEqual([name, []]);
	}
}, 60_000);

/** Seals a file and all it imports as versions/keep.ts does, but into a folder for this gate. */
function seal(entry: string): string {
	const pattern = /(?:from|import)\s*\(?'(\.[^']+)'/g;
	expect(readFileSync(`${MUNICH}versions/keep.ts`, 'utf8')).toContain(String(pattern));
	const at = mkdtempSync(join(tmpdir(), 'sealed-'));
	symlinkSync(normalize(`${MUNICH}../node_modules`), `${at}/node_modules`);
	const files = new Set<string>();
	const wanted = [entry];
	while (wanted.length) {
		const path = wanted.pop()!;
		const file = [path, `${path}.ts`, `${path}/index.ts`].find(
			(p) => /\.\w+$/.test(p) && Bun.file(MUNICH + p).size
		);
		if (!file) throw new Error(`${path} leads nowhere`);
		if (files.has(file)) continue;
		files.add(file);
		mkdirSync(dirname(`${at}/${file}`), { recursive: true });
		cpSync(MUNICH + file, `${at}/${file}`);
		for (const [, to] of readFileSync(MUNICH + file, 'utf8').matchAll(pattern))
			wanted.push(normalize(join(dirname(file), to!)));
	}
	// The engine of the plugs moves on, so nothing that is sealed may carry a copy of it.
	const engine = ['index', 'chosen', 'mixes', 'choice'].map((name) => `plugs/${name}.ts`);
	expect(engine.filter((path) => files.has(path))).toEqual([]);
	return at;
}

test('a part is sealed with its slots, and stands beside the newest with its own promise', async () => {
	const at = seal('plugs/slots/wall.ts');
	const old = (await import(`${at}/plugs/slots/wall.ts`)) as {
		faces: typeof faces;
		wall: typeof wall;
	};
	// Since then the city's own brick has changed, and the kept part has not.
	Object.assign(old.wall.own, { brick: { ...old.wall.own.brick!, long: 0.3 } });
	const s = plugs();
	const from = await s.open([]);
	const [sealed, today] = [await from.make(old.faces), await from.make(faces)];
	expect(sealed.material).not.toBe(today.material);
	expect([from.use(old.wall, 'brick').long, from.use(wall, 'brick').long]).toEqual([0.3, 0.25]);
	// A chosen brick reaches both, each through the promise it was built with.
	const brick = kept('facades.wall.brick', 'handmade');
	const then = await s.open([everywhere({ 'facades.wall.brick': brick })]);
	expect(then.use(old.wall, 'brick')).toEqual(then.use(wall, 'brick'));
});
