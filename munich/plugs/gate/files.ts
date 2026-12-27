// The way of a stranger's file into the city: sealed, checked and found. Whatever is not what it
// says, or reaches out of its slot, is refused with every reason, and what is kept stays kept.
import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Glob } from 'bun';
import { nameOf, refuse, slotOf } from '../check';
import { files, KEPT, onMain, plugin, slotFiles, slots, slotsIn } from '../find';
import { keep, tell } from '../keep';
import { type Limits, outside } from '../limits';
import { type Facts, placeOf, type Slot } from '../slot';
import { species, type Tree } from '../slots/species';
import { all, box, facts, file, kept, plugs } from './kit';

const SLOTS = await slots();
const LIME = `trees.species.lime/${kept('trees.species.lime', 'fine')}.json`;
const temp = () => mkdtempSync(join(tmpdir(), 'plugs-'));

for (const path of slotFiles())
	test(`the slots in ${path.split('/').at(-1)}: what stands today keeps their promise`, async () => {
		for (const slot of await slotsIn(path))
			for (const [key, thing] of Object.entries(slot.own)) {
				const wrong = slot.limits ? outside(thing, slot.limits) : [];
				expect([placeOf(slot, key), wrong, slot.wrong?.(thing) ?? []]).toEqual([
					placeOf(slot, key),
					[],
					[]
				]);
			}
	});

test('no two slots answer for the same place', () => {
	const places = SLOTS.flatMap((slot) => Object.keys(slot.own).map((key) => placeOf(slot, key)));
	expect(places.filter((place, i) => places.indexOf(place) !== i)).toEqual([]);
});

test('a slot file that somebody is still writing stops nobody else', async () => {
	const at = temp();
	const told: string[] = [];
	await Bun.write(`${at}/half.ts`, 'export const half = {');
	await Bun.write(`${at}/whole.ts`, `export const one = ${JSON.stringify(box)};`);
	expect(await slots(at, (t) => told.push(t))).toEqual([box]);
	expect(told.join()).toMatch(/half\.ts does not load/);
});

const old = onMain();
for (const path of [...new Glob('**/*').scanSync(KEPT)])
	test(`${path} is what it says`, () => {
		expect(path).toMatch(/^[\w.-]+\/[a-z][a-z0-9]*-[0-9a-f]{12}\.json$/);
		expect(refuse(path, KEPT, SLOTS, !old?.has(path))).toEqual([]);
	}, 60_000);

test('nothing that was kept is ever taken away', () => {
	expect([...(old ?? [])].filter((path) => !(path in all))).toEqual([]);
});

test('git alone knows what is new and what is lost, also in a pull request', async () => {
	const at = temp();
	const git = (...args: string[]) => {
		const who = ['-c', 'user.name=gate', '-c', 'user.email=gate@example.com'];
		const done = Bun.spawnSync(['git', ...who, ...args], { cwd: at });
		if (!done.success) throw new Error(done.stderr.toString());
	};
	git('init', '-q', '-b', 'main');
	expect(onMain(at)).toBeNull();
	await Bun.write(`${at}/kept/gate.box.a/one-1.json`, '{}');
	git('add', '.');
	git('commit', '-qm', 'one');
	git('checkout', '-qb', 'more');
	await Bun.write(`${at}/kept/gate.box.a/two-2.json`, '{}');
	git('add', '.');
	git('commit', '-qm', 'two');
	expect([...onMain(`${at}/kept`)!]).toEqual(['gate.box.a/one-1.json']);
});

test('the gate refuses what is not what it says, or reaches out of its slot', async () => {
	const at = temp();
	const wrong = async (path: string, one: unknown) => {
		await Bun.write(`${at}/${path}.json`, JSON.stringify(one));
		return refuse(`${path}.json`, at, SLOTS).join('\n');
	};
	const tree = species.own.lime!;
	const but = (more: Partial<Tree>) => facts({ ...tree, ...more });
	const place = 'trees.species.lime/x';
	expect(await wrong(`${place}-000000000000`, facts(tree))).toMatch(/fingerprint/);
	expect(await wrong('trees.species.yew/x-1', facts(tree))).toMatch(/takes no new rows/);
	expect(await wrong('trees.limes.lime/x-1', facts(tree))).toMatch(/no slot .* trees\.species/);
	expect(await wrong(`${place}-2`, but({ tall: [900, 5000] }))).toMatch(/5000/);
	expect(await wrong(`${place}-3`, but({ cards: 4000, limbs: 60 }))).toMatch(/triangles/);
	expect(await wrong('weather.clouds.field/x-4', facts(['\u202e']))).toMatch(/line/);
	// What is said about a thing is held as tightly as the thing itself.
	const { by: _, ...nameless } = facts(tree);
	expect(await wrong(`${place}-5`, nameless)).toMatch(/by is missing/);
	for (const [more, why] of [
		[{ by: '' }, /by is empty/],
		[{ by: 'a\u202eb' }, /by is/],
		[{ says: 'x'.repeat(201) }, /says is/],
		[{ at: 'yesterday' }, /at is no time/],
		[{ licence: 'mine' }, /licence is "mine", not CC0/],
		[{ rests: 'me' }, /rests is/],
		[{ trust: 'me' }, /trust is not asked for/]
	] as const)
		expect(await wrong(`${place}-6`, { ...facts(tree), ...more })).toMatch(why);
	// People have names, and write in their own language.
	expect(await wrong(`${place}-7`, facts(tree, { by: 'Jörg Müller', says: '椴树' }))).not.toMatch(
		/by|says/
	);
	// Code comes in only as a whole part, sealed in versions/ and read by a person.
	expect(await wrong('blocks/x-8', facts({ data: [] }))).toMatch(/no slot/);
	const { limits: __, ...open } = species;
	expect(refuse(LIME, KEPT, [open]).join()).toMatch(/no limits/);
}, 60_000);

test('limits may have fields called words and list', () => {
	const limits: Limits = { words: 'line', list: [0, 1], least: [0, 1] };
	expect(outside({ words: 'a', list: 1, least: 0 }, limits)).toEqual([]);
	expect(outside({ words: 'a', list: 2, least: 0 }, limits)).toEqual(['list is 2, not 0 to 1']);
	expect(outside(['a'], { list: { words: ['a', 'b'] }, least: 1, most: 2 })).toEqual([]);
});

test('a new row: a slot that welcomes them takes a ginkgo, and its table has it', async () => {
	const at = temp();
	const { thing: _, ...draft } = facts(null);
	const how = { folder: at, slots: [box] };
	expect(slotOf('gate.box.new', [box])).toEqual([box, 'new']);
	const path = await keep('gate.box.new', 'wide', { ...draft, thing: { wide: 7 } }, undefined, how);
	// The lid of a box is a slot of its own and no further box.
	const s = plugs({ ...files(at), 'gate.box.a.lid/x.json': file(facts({ wide: 3 })) });
	const chosen = { 'all/gate.box.new': path.split('/')[1]!, 'all/gate.box.a.lid': 'x' };
	const table = (await s.open([chosen])).table(box);
	expect(table).toEqual({ a: { wide: 1 }, b: { wide: 1 }, new: { wide: 7 } });
	// The rest of a draft comes from the city's own thing, so it says only what is different.
	const lime = { ...draft, thing: { droop: 0.5 } };
	const tree = await keep('trees.species.lime', 'low', lime, undefined, { ...how, slots: SLOTS });
	const one: Facts = await Bun.file(`${at}/${tree}.json`).json();
	expect(one.thing).toEqual({ ...species.own.lime, droop: 0.5 });
	expect(tree.split('/')[1]).toBe(nameOf('low', one));
	expect(tell('trees.species.lime', SLOTS)).toMatch(/In: numbers and words[^]*"droop"/);
}, 60_000);

test('the drafts in PLUGS.md can be copied and kept as they stand there', async () => {
	const text = readFileSync(new URL('../../PLUGS.md', import.meta.url), 'utf8');
	const how = { folder: temp(), slots: SLOTS };
	const drafts = [...text.matchAll(/```(json|glsl) (\w+)\.\w+ (\S+)\n([^]*?)```/g)];
	const glsl = drafts.find(([, kind]) => kind === 'glsl')!;
	for (const [, kind, word, place, draft] of drafts) {
		if (kind === 'glsl') continue;
		const shader = word === glsl[2] ? glsl[4] : undefined;
		const path = await keep(place!, word!, JSON.parse(draft!), shader, how);
		expect(path).toStartWith(`${place}/${word}-`);
	}
	expect(drafts.length).toBe(4);
}, 60_000);

test('the stand-alone page finds every plug in a list that no one keeps by hand', async () => {
	const at = temp();
	await Bun.write(`${at}/page.ts`, `import { files } from 'munich:plugs';\nexport { files };`);
	const built = await Bun.build({
		entrypoints: [`${at}/page.ts`],
		outdir: `${at}/out`,
		plugins: [plugin]
	});
	expect(built.success).toBe(true);
	const page = (await import(`${at}/out/page.js`)) as { files: typeof all };
	expect(Object.keys(page.files)).toEqual(Object.keys(all));
	const one = (await page.files[LIME]!()) as { default: Facts };
	expect((one.default.thing as Tree).cards).toBeGreaterThan(0);
});

test('a promise may change: old plugs are held to the old one and then translated', async () => {
	const s = plugs({
		'gate.box.a/old.json': file(facts({ wide: 2 })),
		'gate.box.b/new.json': file(facts({ size: [3, 4] }, { fits: 2 })),
		'gate.box.c/bad.json': file(facts({ wide: null }))
	});
	const rows = { 'all/gate.box.a': 'old', 'all/gate.box.b': 'new', 'all/gate.box.c': 'bad' };
	const now = await s.open([rows]);
	const one = { size: [1, 1] };
	const next: Slot<{ size: number[] }> = {
		name: 'gate.box',
		version: 2,
		older: { 1: { limits: box.limits!, into: ({ wide }) => ({ size: [wide, wide] }) } },
		says: 'A box with two sides.',
		own: { a: one, b: one, c: one },
		limits: { size: { list: [0, 9], least: 2, most: 2 } }
	};
	expect(['a', 'b', 'c'].map((key) => now.use(next, key).size.join())).toEqual([
		'2,2',
		'3,4',
		'1,1'
	]);
	// Parts that were sealed with the old promise go on with it.
	expect([now.use(box, 'a'), now.use(box, 'b')]).toEqual([{ wide: 2 }, { wide: 1 }]);
	expect(s.told).toContain('gate.box.c/bad wide is null, not 0 to 9');
});
