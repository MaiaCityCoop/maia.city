// Everything the city is made of has a slot in the library. What can be shown alone is grown here
// from ten seeds and held against its promise; what cannot says why; and nothing in munich/ may
// load a photograph or a model somebody else made.
import { expect, test } from 'bun:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { Glob } from 'bun';
import { Box3, type Material, Mesh, type Object3D, Texture, Vector3 } from 'three';
import { WHEEL } from '../bake/people/wheel';
import { unpack } from '../city/pack';
import { byFamily, families, type Family, type Shown, table } from '../plugs/families';
import { slots } from '../plugs/find';
import { outside } from '../plugs/limits';
import { overOf } from '../plugs/slot';
import { heavy, still } from '../plugs/slots/alone';

const HERE = new URL('../', import.meta.url).pathname;
const ALL = families(await slots());
const SHOWS = ALL.filter((f) => f.show);
const [FROM, TO] = ['<!-- table -->', '<!-- end of table -->'];
const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

/** What the owner's own list names, in the library's words. */
const ASKED = `trees, shrubs, grass, beds, biomes, houses, windows, roofs, shop fronts, landmarks,
	rooms, ground, water, shaders, sky and clouds, weather, seasons, sun, lamps, materials, trams, buses, cars,
	motorcycles, bicycles, trains, boats, people, clothes, animals, street furniture, signs, sounds,
	cameras`
	.split(',')
	.map((word) => word.trim());

/** Pictures are hashed once: many things share the large ones. */
const seen = new WeakMap<object, string>();
function picture(image: { data?: ArrayBufferView } | null): string {
	if (!image?.data) return '';
	const known = seen.get(image);
	if (known) return known;
	const hash = Bun.hash(image.data as Uint8Array).toString(36);
	seen.set(image, hash);
	return hash;
}

/** A print of everything a thing's look depends on: corners, places, colours, rows of numbers. */
function print(object: Object3D): string {
	const hash = new Bun.CryptoHasher('sha1');
	const words = (a: ArrayBufferView | undefined) => a && hash.update(a as Uint8Array);
	object.updateMatrixWorld(true);
	object.traverse((o) => {
		hash.update(`${o.type}${o.matrixWorld.elements.map((v) => v.toFixed(4)).join()}`);
		if (!(o instanceof Mesh)) return;
		const { geometry, material } = o as Mesh;
		for (const a of Object.values(geometry.attributes)) words(a.array as Uint8Array);
		words(geometry.index?.array as Uint8Array);
		for (const m of [material].flat() as (Material & { color?: { getHex(): number } })[]) {
			hash.update(`${m.type}${m.color?.getHex()}`);
			for (const value of Object.values(m))
				if (value instanceof Texture) hash.update(picture(value.image));
		}
	});
	// Rows of numbers that lie in textures or in uniforms stand in `userData.rows`.
	hash.update(JSON.stringify(object.userData));
	return hash.digest('hex');
}

const roomOf = (o: Object3D) => new Box3().setFromObject(o);
const grow = (f: Family, key: string, seed: number): Shown => {
	const made = f.show!(f.own[key], seed, key);
	// A camera is placed before the first picture, so a thing has to know its room by then.
	const [size, most] = [roomOf(made).getSize(new Vector3()), f.about.stage === 'place' ? 60 : 250];
	expect([key, size.length() > 0.05, size.length() < most]).toEqual([key, true, true]);
	// One picture without a graphics card: everything is placed, nothing is drawn.
	made.update?.(still());
	return made;
};

const missing = () => ASKED.filter((word) => !byFamily(ALL).has(word));
test('every family the city is made of has a slot, and what cannot be shown says why', () => {
	expect(missing()).toEqual([]);
	// Slots may share a name, as the surfaces do, but no two things may answer to the same one.
	const names = ALL.flatMap((f) => Object.keys(f.own).map((key) => `${f.name}.${key}`));
	expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
	for (const { name, about, show, own, limits, says } of ALL) {
		const shown = Object.keys(own).length > 0 && !!show;
		// Either there is something to show, or the exact change it waits for: never both or none.
		expect([name, shown]).toEqual([name, !about.waits]);
		if (about.waits) expect(about.waits).toMatch(/engine\/\w+/);
		expect([name, !!limits, says.length > 40, about.from.length > 10]).toEqual([
			name,
			true,
			true,
			true
		]);
		if (about.grown !== 'all') expect([name, about.lacks.length > 10]).toEqual([name, true]);
	}
});

test('the rows of today keep their own limits, so every slider starts inside', () => {
	for (const { name, own, limits, wrong } of ALL)
		for (const [key, thing] of Object.entries(own))
			expect([name, key, outside(thing, limits!), wrong?.(thing) ?? []]).toEqual([
				name,
				key,
				[],
				[]
			]);
});

test('a row with other numbers is another thing, wherever numbers go into shader text', () => {
	const f = ALL.find(({ name }) => name === 'meadow.kind')!;
	expect(() => f.show!({ ...f.own.lawn, tall: 0.3 }, 1, 'lawn').dispose?.()).not.toThrow();
});

for (const f of SHOWS)
	test(`${f.name}: ten seeds, each the same twice, on the ground and within its cost`, () => {
		const keys = Object.keys(f.own);
		const prints = new Map<string, Set<string>>();
		// The ten seeds go round the things, and each thing is grown at least once.
		for (const i of Array.from({ length: Math.max(10, keys.length) }, (_, n) => n)) {
			const [key, seed] = [keys[i % keys.length]!, SEEDS[i % 10]!];
			const made = grow(f, key, seed);
			const [cost, box] = [heavy(made), roomOf(made)];
			expect([key, overOf(cost, f.most)]).toEqual([key, []]);
			expect([key, cost.calls > 0]).toEqual([key, true]);
			if (f.about.stage !== 'place' && !box.isEmpty()) {
				const [low, high] = [box.min.y, box.max.y];
				expect([key, low > -4.01 && low < 1.5, high < 130, Number.isFinite(high)]).toEqual([
					key,
					true,
					true,
					true
				]);
			}
			const one = print(made);
			made.dispose?.();
			const again = grow(f, key, seed);
			expect([key, seed, print(again) === one]).toEqual([key, seed, true]);
			again.dispose?.();
			prints.set(key, (prints.get(key) ?? new Set()).add(one));
		}
		const first = keys[0]!;
		for (const seed of [1, 2, 3]) prints.get(first)!.add(print(grow(f, first, seed)));
		// Whether seeds matter is said in the slot, and this is where it would be caught lying.
		expect([f.name, prints.get(first)!.size === 1]).toEqual([f.name, !!f.about.alike]);
	}, 120_000);

/** A table without the spaces and dashes with which the repo's formatter lines its columns up. */
const words = (text: string) => text.replace(/ +(?=\|)/g, ' ').replace(/-{3,}/g, '---');

test('GROWN.md says what the slots say, word for word', () => {
	expect(words('| a    | b |\n| ---- | --- |')).toBe('| a | b |\n| --- | --- |');
	const file = `${HERE}GROWN.md`;
	const text = readFileSync(file, 'utf8');
	// If this fails: WRITE=1 bun test munich/gates/families.test.ts, then biome check --write
	// A slot that does not load this minute must not vanish from the table.
	if (process.env.WRITE && !missing().length) {
		const [before, after] = [text.split(FROM)[0], text.split(TO)[1]];
		writeFileSync(file, `${before}${FROM}\n\n${table(ALL)}\n\n${TO}${after}`);
	}
	expect(words(readFileSync(file, 'utf8'))).toContain(words(table(ALL)));
});

/** Loaders of pictures and models, and files of either kind named in code. */
const LOADS =
	/\b(Texture|Image|ImageBitmap|CubeTexture|GLTF|OBJ|FBX|Collada|STL|PLY|USDZ|RGBE|HDR|EXR|KTX2?|DDS|TGA|Draco|DRACO|Font|TTF|SVG)Loader\b|createImageBitmap\(|new Image\(|photos\.bin|['"`/][\w${}.-]+\.(jpe?g|png|webp|avif|hdr|exr|glb|gltf|fbx|obj|stl|ply|ktx2?|dds)\b/i;
const PICTURE =
	/\.(jpe?g|png|webp|avif|gif|hdr|exr|glb|gltf|fbx|obj|stl|ply|ktx2?|dds|ttf|woff2?)$/i;
/** Small pictures of the night's states, rendered by the city itself for the library's history. */
const OWN = 'bake/library/night.webp';
/**
 * What may name a picture, for none of it ships: tools that film the city or a game, tests, the
 * ruler of photographs that grown surfaces are held against (it stays in the bake's cache), and the
 * heights of the land, which the public map hands out as pictures.
 */
const TOOLS = new RegExp(
	[
		...['^(film|gates)/', '\\.test\\.ts$', '^games/(look|visit)\\.ts$'],
		...['^bake/materials/(grown|show)/', '^bake/materials/(origins|recipes|sources)\\.ts$'],
		'^bake/(lake/)?terrain\\.ts$'
	].join('|')
);
/** The one line of the city that unpacks pictures, and the only packs that may hold any: surfaces
 * grown from rows of numbers, which gates/grown.test.ts grows again and compares. */
const UNPACKS =
	/^engine\/materials\/worker\.ts:\d+ const image = await createImageBitmap\(new Blob\(\[file/;
const GROWN = ['assets/materials/grown-small.bin', 'assets/materials/grown.bin'];

/**
 * The one exception the owner made: the measured human body of MakeHuman (CC0 1.0) is the shape
 * people start from. One line of one bake may name its net, out of the one source with this
 * fingerprint; the city itself loads only assets/people.bin, which gates/people-measured.test.ts
 * holds to that source.
 */
const MEASURED = {
	line: /^bake\/people\/source\.ts:\d+ .*'mpfb2\/3dobjs\/base\.obj'/,
	sha256: 'bad70bdc2be0dfa9880d60129c3a1339678f08f493184f637dc2825c3e27b8d2'
};

test('no file in munich/ is a photograph or a foreign model', () => {
	const files = [...new Glob('**/*').scanSync(HERE)].filter((path) => path !== OWN).sort();
	expect(files.filter((path) => PICTURE.test(path) || path.endsWith('photos.bin'))).toEqual([]);
});

/** Whether some bytes begin as the file of a picture does: JPEG, PNG, GIF, WebP, AVIF. */
const isPicture = (bytes: ArrayBufferView): boolean =>
	/^(\xff\xd8\xff|\x89PNG|GIF8|RIFF[^]{4}WEBP|[^]{4}ftyp)/.test(
		Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, 16)).toString('latin1')
	);

test('no pack of the city hides a picture, but for the surfaces it grows itself', () => {
	expect(isPicture(Buffer.from('\xff\xd8\xff\xe0 a photograph', 'latin1'))).toBe(true);
	expect(isPicture(Buffer.from('RIFF\x10\x20\x30\x00WEBPVP8 ', 'latin1'))).toBe(true);
	expect(isPicture(new Float32Array([1, 2, 3, 4]))).toBe(false);
	const packs = [...new Glob('**/*.bin').scanSync(HERE)].sort();
	const holding = packs.filter((path) => {
		const raw = readFileSync(HERE + path);
		const plain = raw[0] === 0x1f && raw[1] === 0x8b ? Bun.gunzipSync(raw) : raw;
		return Object.values(unpack(new Uint8Array(plain).buffer).arrays).some(isPicture);
	});
	expect(holding).toEqual(GROWN);
}, 60_000);

test('nothing in munich/ loads a photograph or a foreign model', () => {
	const files = [...new Glob('**/*.ts').scanSync(HERE)].sort();
	const loading = files.flatMap((path) => {
		if (TOOLS.test(path)) return [];
		const lines = readFileSync(HERE + path, 'utf8').split('\n');
		return lines.flatMap((line, i) =>
			LOADS.test(line.replace(/^\s*(\/\/|\*|\/\*).*|night\.webp/, ''))
				? [`${path}:${i + 1} ${line.trim()}`]
				: []
		);
	});
	const foreign = loading.filter((line) => !MEASURED.line.test(line) && !UNPACKS.test(line));
	expect(foreign).toEqual([]);
	expect(loading.filter((line) => MEASURED.line.test(line))).toHaveLength(1);
	expect(loading.filter((line) => UNPACKS.test(line))).toHaveLength(1);
	expect<string>(WHEEL.sha256).toBe(MEASURED.sha256);
});
