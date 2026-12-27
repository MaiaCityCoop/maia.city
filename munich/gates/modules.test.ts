// The door for modules: the same inputs give the same answers, however they are cut into slices;
// what an honest game asks for passes, and what the door knows of a file fits the file.
import { expect, test } from 'bun:test';
import { Glob } from 'bun';
import { readFileSync } from 'node:fs';
import { LOOKS } from '../engine/materials/names';
import { ABI, CLIPS, type Manifest, MATERIALS, OPS, SOUNDS } from '../modules/door/contract';
import { listen, type Done, type Over } from '../modules/door/player';
import { Porter } from '../modules/door/porter';
import { pagesOf, printOf, wrongWith } from '../modules/door/reader';
import { built, fileOf } from '../modules/keep';
import { direct, game, ground, play, SIZE, step, wordFor } from '../modules/hostile/bench';
import { answer, wasm } from '../modules/hostile/wasm';

const GAMES = `${import.meta.dir}/../games/`;
const names = [...new Glob('*/manifest.json').scanSync(GAMES)].map((p) => p.split('/')[0]!);
const digest = (all: Float64Array[]) =>
	new Bun.CryptoHasher('sha256')
		.update(new Uint8Array(Buffer.concat(all.map((a) => new Uint8Array(a.buffer)))))
		.digest('hex');

/** Plays 600 steps of a game, sent in slices of so many. */
async function slices(name: string, long: (n: number) => number): Promise<string> {
	const { script, manifest } = game(name);
	const out: Float64Array[] = [];
	const hear = listen((word: Done | Over) => {
		if ('over' in word) throw new Error(word.over);
		out.push(word.out);
	});
	const { steps, place } = manifest;
	const start = ground(11, steps, place.size);
	await hear(await wordFor(script, { steps, size: place.size, start, kind: manifest.kind }));
	for (let at = 0, n = 0; at < 600; n++) {
		const words: number[] = [];
		const from = at;
		for (let i = 0; i < long(n) && at < 600; i++, at++) {
			const message = step(at, at % 40 === 7, Math.sin(at / 90) * 0.8, 1);
			words.push(message.length, ...message);
		}
		await hear({ from, inputs: Float64Array.from(words) });
	}
	expect(out.length).toBe(601);
	return digest(out);
}

test('the same inputs give the same answers, bit for bit, in slices of any length', async () => {
	for (const name of names) {
		if (game(name).manifest.runs !== 'script') continue;
		const once = await slices(name, () => 1);
		expect(await slices(name, () => 1)).toBe(once);
		expect(await slices(name, (n) => 1 + ((n * 7) % 9))).toBe(once);
	}
}, 120_000);

test('the example of the README rings its bell, and every request of it passes', async () => {
	const { script } = game('bell');
	const source = readFileSync(`${GAMES}bell/game.ts`, 'utf8');
	const runner = await direct(script);
	const porter = new Porter('play', SIZE);
	const first = porter.pass(runner.start(ground()), true);
	expect(first.broken).toBe(0);
	const ops = new Set<number>();
	for (let n = 0; n < 200; n++) {
		const { out, broken } = porter.pass(runner.step(step(n, n % 15 === 3)));
		expect(broken).toBe(0);
		for (let at = 0; at < out.length; at += 2 + out[at + 1]!) ops.add(out[at]!);
	}
	for (const what of ['say', 'offer', 'sound', 'score', 'out', 'move'] as const)
		expect(ops.has(OPS[what])).toBe(true);
	const readme = readFileSync(`${import.meta.dir}/../modules/README.md`, 'utf8');
	expect(readme).toContain(source.slice(source.indexOf('import')).trim());
	const seen = await play(script, 2);
	expect(seen.link.told.size).toBe(0);
	expect(seen.answers).toBeGreaterThan(60);
	expect(seen.workers).toBe(0);
}, 60_000);

test('every manifest is plain data that fits its file, and says whose it is', async () => {
	expect(names).toContain('bell');
	for (const name of names) {
		const { manifest } = game(name);
		const bytes = new Uint8Array(readFileSync(`${GAMES}${name}/${fileOf(name)}`));
		expect(fileOf(name).endsWith('.wasm')).toBe(manifest.runs === 'wasm');
		// After a change of its file: bun munich/modules/keep.ts <name>
		expect(`${name} ${manifest.print}`).toBe(`${name} ${await printOf(bytes)}`);
		// What is played is what its sources give, and says nothing of where it was built.
		const script = (await built(name)) ?? '';
		expect(script).toBe(game(name).script);
		expect(script).not.toMatch(/\.ts\b/);
		expect(manifest).toMatchObject({ name, abi: ABI } satisfies Partial<Manifest>);
		expect(manifest.by.length * manifest.says.length * manifest.licence.length).toBeGreaterThan(0);
		if (manifest.runs === 'wasm') expect(wrongWith(bytes)).toEqual([]);
	}
});

test('the lists of words only ever grow, and name what the city has', () => {
	const own = MATERIALS.slice(MATERIALS.indexOf('paint')) as readonly string[];
	const strange = MATERIALS.filter((m) => !(m in LOOKS) && !own.includes(m));
	expect(strange).toEqual([]);
	for (const list of [MATERIALS, CLIPS, SOUNDS]) expect(new Set(list).size).toBe(list.length);
	// A module that was kept knows words by their place: whoever adds one adds it at the end.
	expect([MATERIALS[0], MATERIALS[24], MATERIALS[35]] as string[]).toEqual([
		'brick',
		'paint',
		'glow'
	]);
	expect([CLIPS[0], CLIPS[7], CLIPS[16]] as string[]).toEqual(['stand', 'kick', 'jump']);
	expect([SOUNDS[0], SOUNDS[17]] as string[]).toEqual(['tick', 'swish']);
	expect(new Set(Object.values(OPS)).size).toBe(Object.keys(OPS).length);
});

test('a .wasm by itself plays through the same door', async () => {
	const bell = answer([OPS.score, 2, 3, 4]);
	const file = wasm({ step: bell, imports: [['city', 'floor']].slice(1) as never });
	expect(wrongWith(file)).toEqual([]);
	expect(pagesOf(file)).toBe(64);
	const runner = await direct(file);
	expect([...runner.step(step(0))]).toEqual([OPS.score, 2, 3, 4]);
	const seen = await play(file, 1);
	expect(seen.answers).toBeGreaterThan(20);
	expect(seen.link.told.size).toBe(0);
}, 30_000);
