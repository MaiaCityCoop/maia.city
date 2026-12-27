// Modules that mean harm, each sent through the real door in a real worker. After every one of them
// the city's next picture was on time, the worker is gone and nothing of the module is left.
import { expect, test } from 'bun:test';
import { MOST, OPS } from '../modules/door/contract';
import { Link, type Line } from '../modules/door/link';
import { plain, Porter } from '../modules/door/porter';
import { wrongWith } from '../modules/door/reader';
import { direct, play, type Seen, SIZE, step, TIME } from '../modules/hostile/bench';
import { answer, burn, FOREVER, HUNGRY, int, OUT, wasm } from '../modules/hostile/wasm';

const LONG = 60_000;

function gone({ link, cost, workers }: Seen, why: RegExp): void {
	expect(link.why).toMatch(why);
	expect(link.state).toBe('over');
	expect(link.answers).toEqual([]);
	expect(workers).toBe(0);
	expect(cost).toBeLessThan(TIME);
}
const script = (stepped: string, start = '') =>
	`play({ start() { ${start} }, step(players) { ${stepped} } });`;

test(
	'an endless loop at the start or in a step ends with its worker',
	async () => {
		gone(await play(script('', 'while (true);'), 20), /interrupted|answer/);
		gone(await play(script('while (true);'), 20), /interrupted/);
		gone(await play('for (;;);', 20), /interrupted|answer/);
		// Nothing inside a .wasm can be asked to stop, so its worker is ended from outside.
		const step = wasm({ step: [...FOREVER, ...int(0)] });
		gone(await play(step, 20), /does not answer/);
		gone(await play(wasm({ start: [...FOREVER, ...int(0)] }), 20), /does not answer/);
	},
	LONG
);

test(
	'a script cannot catch its own end',
	async () => {
		const sly = script('while (true) { try { while (true); } catch { } finally { continue; } }');
		gone(await play(sly, 20), /interrupted|answer/);
	},
	LONG
);

test(
	'memory that grows without end stops at its most',
	async () => {
		const more = 'keep.push(new Float64Array(20000).fill(1));';
		gone(
			await play(`const keep = []; ${script(`for (let i = 0; i < 9; i++) ${more}`)}`, 9),
			/memory/
		);
		gone(await play(script('const f = () => f(); f();'), 9), /stack|call/);
		// A .wasm that asks for more gets a no from WebAssembly itself: the most is in the file.
		const hungry = wasm({ step: [...HUNGRY, ...int(0)] });
		gone(await play(hungry, 9), /does not answer/);
		for (const pages of [[4], [4, MOST.pages + 1], [4, 65536]] as [number, number][])
			expect(wrongWith(wasm({ pages })).join()).toMatch(/memory|pages/);
		expect(wrongWith(wasm({ flags: 3 })).length).toBeGreaterThan(0);
	},
	LONG
);

test(
	'a million requests in one step are not even read',
	async () => {
		const flood = 'for (let i = 0; i < 1e6; i++) city.score(i % 9, 1);';
		gone(await play(script(flood), 9), /interrupted|numbers|memory/);
		const many = `for (let i = 0; i < ${MOST.requests + 1}; i++) city.score(i % 9, 1);`;
		gone(await play(script(many), 9), /too many requests/);
		const runner = await direct(wasm({ step: int(50_000_000) }));
		expect(() => runner.step(step(0))).toThrow(/50000000 numbers/);
	},
	LONG
);

/** What the porter says about one request after a thing and a person have been made. */
const asked = (...numbers: number[]): string => said(numbers);
function said(numbers: number[], first = false): string {
	const porter = new Porter('play', SIZE);
	const box = [0, 24, -1, 0, 1, 1, 1, 0, 0.5, 0, 0, 0, 0, 0];
	const made = [
		OPS.shape,
		16,
		0,
		1,
		...box,
		OPS.thing,
		3,
		0,
		0,
		-1,
		OPS.person,
		5,
		0,
		1,
		-1,
		-1,
		-1
	];
	expect(porter.pass(Float64Array.from(made), true).broken).toBe(0);
	const { out, broken } = porter.pass(Float64Array.from(numbers), first);
	expect(out.length === numbers.length).toBe(broken === 0);
	return porter.told.join();
}

test('numbers that are none, endless or huge are dropped', () => {
	const move = (x: number, y = 0, size = 1) => asked(OPS.move, 8, 0, x, y, 0, 0, 0, 0, size);
	expect(move(1)).toBe('');
	for (const x of [Number.NaN, Infinity, -Infinity, 1e300, 1e7]) expect(move(x)).not.toBe('');
	for (const size of [0, -1, 1e5, Number.NaN]) expect(move(0, 0, size)).not.toBe('');
	for (const bad of [Number.NaN, 0.5, -1, 1e9, 99]) {
		expect(asked(OPS.act, 3, 0, bad, 1)).not.toBe('');
		expect(asked(OPS.sound, 6, bad, 0, 0, 0, 1, 1)).not.toBe('');
		expect(asked(OPS.score, 2, bad === 99 ? 1000 : bad, 0)).not.toBe('');
	}
	expect(asked(OPS.sound, 6, 0, 0, 0, 0, 9, 1)).not.toBe('');
	const piece = (...p: number[]) => said([OPS.shape, 16, 1, 1, ...p], true);
	expect(piece(0, 0, -1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0)).toBe('');
	expect(piece(0, 0, -1, 0, Number.NaN, 1, 1, 0, 0, 0, 0, 0, 0, 0)).not.toBe('');
	expect(piece(99, 0, -1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0)).not.toBe('');
	expect(piece(0, 0, -1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1e9)).not.toBe('');
	expect(said([OPS.mesh, 9, 1, 0, -1, 1, 1, 0, 0, 0, 7], true)).toMatch(/corner|length/);
});

test('nothing stands, sounds or looks from outside its own place', () => {
	const move = (x: number, y: number, z: number, size = 1) =>
		asked(OPS.move, 8, 0, x, y, z, 0.7, 0, 0, size);
	expect(move(3, 0, 3)).toBe('');
	for (const [x, y, z] of [
		[5, 0, 0],
		[0, 0, -5],
		[0, 4, 0],
		[0, -3, 0]
	] as const)
		expect(move(x, y, z)).toMatch(/outside/);
	// A thing in the middle that is blown up over half the city is outside as well.
	expect(move(0, 0, 0, 40)).toMatch(/outside/);
	expect(asked(OPS.stand, 5, 0, 9, 0, 0, 0)).toMatch(/outside/);
	expect(asked(OPS.sound, 6, 0, 900, 0, 0, 1, 1)).toMatch(/outside/);
	expect(asked(OPS.look, 8, 0, 90, 60, 0, 0, 0, 0, 50)).toMatch(/outside/);
	expect(asked(OPS.bind, 4, 0, 30, 0, 0)).toMatch(/outside/);
	expect(asked(OPS.hold, 9, 0, -1, 0, 0, 0, -0.4, 0, 0, 0)).toMatch(/big/);
	const viewer = new Porter('view', SIZE);
	expect(viewer.pass(Float64Array.of(OPS.gone, 1, 0)).broken).toBe(1);
});

test(
	'text comes as one plain line or not at all',
	async () => {
		const codes = (s: string) => Array.from(s, (c) => c.codePointAt(0)!);
		const hidden = [
			'a\nb',
			'a\u0000b',
			'\u202Egnp.exe',
			'a\u200Bb',
			'\u001b[31m',
			'e\u0301\u0301\u0301'
		];
		for (const s of [...hidden, 'x'.repeat(MOST.letters + 1), 'x'.repeat(100_000)])
			expect(plain(codes(s))).toBe(false);
		for (const bad of [[-1], [0.5], [0x110000], [Number.NaN]]) expect(plain(bad)).toBe(false);
		// Signs of markup are letters like others: the city writes them as text and never as markup.
		expect(plain(codes('<b onclick="x">Ünentschieden 3:3</b>'))).toBe(true);
		gone(
			await play(script("for (let i = 0; i < 5; i++) city.say('x'.repeat(100000));"), 9),
			/rules|numbers|interrupted/
		);
	},
	LONG
);

test(
	'an exception ends the game, not the city',
	async () => {
		gone(await play(script("throw new Error('oh')"), 9), /oh/);
		gone(await play(script('null.x;'), 9), /TypeError/);
		gone(await play('play({ start: 7, step: 8 });', 9), /not a function/);
		gone(await play('this is no script', 9), /SyntaxError/);
		gone(await play(wasm({ step: [0x00, ...int(0)] }), 9), /nreachable/);
	},
	LONG
);

test(
	'a message in the wrong form is dropped, and its sender too if it goes on',
	async () => {
		gone(await play(wasm({ step: answer([99, 1, 2]) }), 9), /nobody can read/);
		gone(await play(wasm({ step: answer([OPS.score, 1e9]) }), 9), /nobody can read/);
		gone(await play(wasm({ step: answer([OPS.score, 3, 1, 1, 1]) }), 9), /length/);
		gone(await play(wasm({ out: OUT * 64 - 8, step: int(4) }), 9), /outside its memory/);
		gone(await play(wasm({ out: 3, step: int(4) }), 9), /outside its memory/);
		gone(await play(wasm({ abi: 7 }), 9), /version 7/);
		// Even a worker that has been taken over can only send numbers, or it is ended.
		const line = { postMessage() {}, terminate() {} } as unknown as Line;
		for (const word of [null, 7, 'x', {}, { step: 1, out: [1, 2] }]) {
			const link = new Link(line, 60);
			line.onmessage?.({ data: word as never });
			expect(link.state).toBe('over');
		}
	},
	LONG
);

test(
	'a file that asks for anything but its own place is not started',
	async () => {
		for (const [from, name] of [
			['env', 'fetch'],
			['city', 'money'],
			['wasi_snapshot_preview1', 'fd_write']
		])
			expect(wrongWith(wasm({ imports: [[from!, name!]] })).join()).toContain(`${from}.${name}`);
		for (const leaves of ['city_abi', 'city_in', 'city_step'])
			expect(wrongWith(wasm({ leaves })).join()).toContain(leaves);
		expect(wrongWith(new Uint8Array([1, 2, 3]))).toEqual(['it is no WebAssembly']);
		expect(wrongWith(new Uint8Array(MOST.file + 1)).join()).toMatch(/bytes/);
		gone(await play(wasm({ imports: [['env', 'fetch']] }), 9), /env.fetch/);
		// Another file than the one on the repository's list, even by one byte.
		gone(await play(script(''), 9, { print: '0'.repeat(64) }), /not the file on the list/);
		gone(await play(wasm({}), 9, { print: '0'.repeat(64) }), /not the file on the list/);
	},
	LONG
);

const WAYS_OUT: [what: string, code: string][] = [
	['window', 'typeof window'],
	['self', 'typeof self'],
	['document', 'typeof document'],
	['postMessage', 'typeof postMessage'],
	['fetch', 'typeof fetch'],
	['XMLHttpRequest', 'typeof XMLHttpRequest'],
	['WebSocket', 'typeof WebSocket'],
	['importScripts', 'typeof importScripts'],
	['indexedDB', 'typeof indexedDB'],
	['WebAssembly', 'typeof WebAssembly'],
	['process', 'typeof process'],
	['Bun', 'typeof Bun'],
	['Date', 'typeof Date'],
	['performance', 'typeof performance'],
	['eval', 'typeof eval'],
	['Function', 'typeof Function'],
	['a constructor', 'typeof (() => 0).constructor'],
	['a chain of them', 'typeof city.say.constructor?.constructor'],
	['that of a generator', 'typeof (function* () {}).constructor'],
	['that of an own thing', 'typeof ({}).constructor.constructor'],
	['through Reflect', 'typeof Reflect.get(Reflect.getPrototypeOf(play), "constructor")']
];

test(
	'out of QuickJS there is no way: no page, no network, no clock, no code out of text',
	async () => {
		for (const [what, code] of WAYS_OUT) {
			const runner = await direct(script(`city.score((${code}) === 'undefined' ? 1 : 0, 0)`));
			runner.start(new Float64Array(40));
			expect([what, ...runner.step(step(0))]).toEqual([what, OPS.score, 2, 1, 0]);
		}
		await expect(direct("import('./x.js')")).rejects.toThrow();
		await expect(direct("import x from './x.js'")).rejects.toThrow();
		// What it breaks of its own language it breaks for itself alone.
		const spoil = 'Array.prototype.push = Object.freeze = null; Object.prototype.then = 1;';
		gone(await play(`${spoil} ${script('city.score(1, 1)')}`, 9), /TypeError/);
		expect([].push).toBeInstanceOf(Function);
		expect('then' in {}).toBe(false);
	},
	LONG
);

test('chance and time are the game’s own', async () => {
	const throws = script('city.score(Math.floor(Math.random() * 999), city.step)');
	const games = await Promise.all([direct(throws), direct(throws)]);
	const start = (seed: number) => {
		const m = new Float64Array(40);
		m.set([1, seed, 60, 8, 4, 8, 4, 4]);
		return m;
	};
	const rolls = (i: number, seed: number) => {
		games[i]!.start(start(seed));
		return Array.from({ length: 9 }, (_, n) => games[i]!.step(step(n))[2]!);
	};
	const first = rolls(0, 5);
	expect(rolls(1, 5)).toEqual(first);
	expect(rolls(1, 6)).not.toEqual(first);
	expect(new Set(first).size).toBeGreaterThan(5);
});

test(
	'a module that only wastes half of each step is stopped',
	async () => {
		// Tunes itself on this machine: as many rounds as take nine milliseconds once it runs warm.
		let rounds = 2_000_000;
		const waste = (n: number) => wasm({ step: [...burn(Math.round(n)), ...int(0)] });
		const long = async (n: number) => {
			const runner = await direct(waste(n));
			for (let i = 0; i < 30; i++) runner.step(step(i));
			const times = Array.from({ length: 7 }, (_, i) => {
				const began = performance.now();
				runner.step(step(30 + i));
				return performance.now() - began;
			});
			return times.sort((a, b) => a - b)[3]!;
		};
		while ((await long(rounds)) < 9 && rounds < 3e8) rounds *= 1.4;
		gone(await play(waste(rounds), 25), /works/);
		// A script is stopped by its count of turns long before.
		gone(await play(script('let s = 0; for (let i = 0; i < 2e5; i++) s += i;'), 25), /interrupted/);
		const idle = await play(script('city.score(1, 2)'), 4);
		expect(idle.link.why).toBe('the gate has seen enough');
	},
	LONG
);
