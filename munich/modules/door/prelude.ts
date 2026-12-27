// What a script finds when it wakes up in QuickJS: `city` and `play`, plain functions that turn into
// the numbers of the door. All of this runs inside WASM beside the script itself, so it is as
// untrusted as the script: the city believes only the numbers, after checking every one.
// Each function here is handed in as text, so none of them may lean on anything outside itself.
import {
	CLIPS,
	MATERIALS,
	OPS,
	PIECE,
	PIECES,
	PLAYER,
	SOUNDS,
	START,
	STEP,
	WHEN
} from './contract';

const words = { CLIPS, MATERIALS, OPS, PIECE, PIECES, PLAYER, SOUNDS, START, STEP, WHEN };
type Words = typeof words;
type Bag = Record<string, any>;

/** Nothing that makes code out of text, no clock, and dice that fall as the seed says. */
function bare() {
	const root = globalThis as Bag;
	for (const f of [() => 0, function* () {}])
		Object.defineProperty(Object.getPrototypeOf(f), 'constructor', { value: undefined });
	for (const name of ['eval', 'Function', 'SharedArrayBuffer', 'Atomics', 'WeakRef'])
		delete root[name];
	let seed = 1;
	const chance = () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	Math.random = chance;
	const sow = (n: number) => {
		seed = n;
	};
	return { chance, sow };
}

/** Collects what the script asks for until the step is over. */
function penOf(w: Words) {
	let out: number[] = [];
	return {
		place(list: readonly string[], word: string, what: string) {
			const i = list.indexOf(word);
			if (i < 0) throw new Error(`there is no ${what} called ${word}`);
			return i;
		},
		ink: (c: unknown) => (typeof c === 'string' ? Number.parseInt(c.slice(1), 16) : -1),
		letters: (text: unknown) => Array.from(String(text), (c) => c.codePointAt(0)!),
		ask(what: keyof Words['OPS'], ...numbers: number[]) {
			out.push(w.OPS[what], numbers.length);
			for (const n of numbers) out.push(n);
		},
		answer() {
			const { buffer } = Float64Array.from(out);
			out = [];
			return buffer;
		}
	};
}
type Pen = ReturnType<typeof penOf>;

/** Shapes, and the things made after them. */
function thingsOf(w: Words, { ask, ink, place }: Pen) {
	const shapes = new Map<string, number>();
	let made = 0;
	const named = (name: string) => {
		if (!shapes.has(name)) shapes.set(name, shapes.size);
		return shapes.get(name)!;
	};
	const stuff = (name = 'paint') => place(w.MATERIALS, name, 'material');
	const piece = (p: Bag): number[] => {
		const { size = [1, 1, 1], at = [0, 0, 0], turn = [0, 0, 0], list = [], round = 0 } = p;
		const flat = list.flat();
		const kind = place(w.PIECES, p.kind, 'piece');
		return [
			kind,
			stuff(p.material),
			ink(p.colour),
			round,
			...size,
			...at,
			...turn,
			flat.length,
			...flat
		];
	};
	const shape = (name: string, pieces: Bag[]) => {
		ask('shape', named(name), pieces.length, ...pieces.flatMap(piece));
		return name;
	};
	const mesh = (name: string, { material, colour, corners, triangles }: Bag) => {
		const head = [named(name), stuff(material), ink(colour)];
		ask('mesh', ...head, corners.length / 3, triangles.length / 3, ...corners, ...triangles);
		return name;
	};
	const thing = (name: string, at: Bag = {}) => {
		if (!shapes.has(name)) throw new Error(`nobody made a shape called ${name}`);
		const id = made++;
		const now: Bag = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, size: 1 };
		const own = {
			id,
			at: now,
			move(to: Bag = {}) {
				Object.assign(now, to);
				ask('move', id, now.x, now.y, now.z, now.yaw, now.pitch, now.roll, now.size);
				return own;
			},
			gone: () => ask('gone', id),
			/** Nobody walks through it. */
			solid(r = 0.2, tall = 2) {
				ask('solid', 0, id, r, tall);
				return own;
			},
			/** In somebody's hand; for a player it is the hand they see themselves. */
			hold(who: Bag, { hand = 'right', x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0 } = {}) {
				const side = hand === 'left' ? 1 : 0;
				ask('hold', id, who?.looks === undefined ? -1 : who.id, side, x, y, z, yaw, pitch, roll);
				return own;
			}
		};
		ask('thing', id, named(name), ink(at.colour));
		return own.move(at);
	};
	return { shape, mesh, thing };
}

/** People who belong to the game. */
function folkOf(w: Words, { ask, ink, place }: Pen) {
	let made = 0;
	return ({ looks = 0, shirt, trousers, shoes, ...at }: Bag = {}) => {
		const id = made++;
		const now: Bag = { x: 0, y: 0, z: 0, yaw: 0 };
		const own = {
			id,
			looks,
			at: now,
			stand(to: Bag = {}) {
				Object.assign(now, to);
				ask('stand', id, now.x, now.y, now.z, now.yaw);
				return own;
			},
			act(clip: string, speed = 1) {
				ask('act', id, place(w.CLIPS, clip, 'clip'), speed);
				return own;
			},
			solid(r = 0.25, tall = 1.8) {
				ask('solid', 1, id, r, tall);
				return own;
			},
			leave: () => ask('leave', id)
		};
		ask('person', id, looks, ink(shirt), ink(trousers), ink(shoes));
		return own.stand(at);
	};
}

/** Everybody in the place now, each the same object for as long as they stay. */
function meetOf(w: Words, { ask, letters }: Pen) {
	const players = new Map<number, Bag>();
	const player = (id: number): Bag => {
		let said = '';
		return {
			id,
			/** Who joins or leaves has heard nothing yet. */
			anew: () => {
				said = '';
			},
			offer(text = '') {
				if (text !== said) ask('offer', id, ...letters((said = text)));
			},
			bind: (x: number, z: number, yaw: number) => ask('bind', id, x, z, yaw),
			free: () => ask('free', id),
			look: ({ from, to, lens = 55 }: Bag) => ask('look', id, ...from, ...to, lens),
			unlook: () => ask('unlook', id),
			out: () => ask('out', id),
			gift: () => ask('gift', id)
		};
	};
	return (m: Float64Array): Bag[] => {
		const here: Bag[] = [];
		for (let i = 0; i < m[1]!; i++) {
			const [id, plays, x, y, z, yaw, pitch, ahead, side, fast, key, eye, points, toYaw, toPitch] =
				m.subarray(w.STEP + i * w.PLAYER);
			let who = players.get(id!);
			if (!who) players.set(id!, (who = player(id!)));
			const joined = plays === 1 && !who.plays;
			const left = plays !== 1 && !!who.plays;
			// Whoever joins or leaves has no offer any more; what is said again is said anew.
			if (joined || left) who.anew();
			Object.assign(who, { x, y, z, yaw, pitch, ahead, side, fast, eye, joined, left });
			who.points = points ? { yaw: toYaw, pitch: toPitch } : null;
			here.push(Object.assign(who, { plays: plays === 1, key: key === 1, holds: key! > 0 }));
		}
		for (const [id, who] of players) if (!here.includes(who)) players.delete(id);
		return here;
	};
}

/** The floor of the place, and how high something solid stands there. */
function groundOf(w: Words, m: Float64Array) {
	const [, , , wide, , deep, nx, nz] = m as unknown as number[];
	const land = w.START + nx! * nz! * 2;
	const [around = 0, , mx = 0, mz = 0] = m.subarray(land, land + 4);
	// Its own cells, then those of the land around it: where they begin, how long, how many.
	const grids = [
		[w.START, wide!, deep!, nx!, nz!],
		[land + 4, wide! + around * 2, deep! + around * 2, mx, mz]
	] as const;
	const read = (x: number, z: number, solid: 0 | 1) => {
		for (const [first, long, far, across, down] of grids) {
			const i = Math.floor((x / long + 0.5) * across);
			const k = Math.floor((z / far + 0.5) * down);
			if (i < 0 || k < 0 || i >= across || k >= down) continue;
			return m[first + (k + solid * down) * across + i] ?? 0;
		}
		return 0;
	};
	return {
		floor: (x: number, z: number) => read(x, z, 0),
		solid: (x: number, z: number) => read(x, z, 1)
	};
}

const parts = { bare, penOf, thingsOf, folkOf, meetOf, groundOf };
type Parts = typeof parts;

function wake(w: Words, p: Parts) {
	const { chance, sow } = p.bare();
	const pen = p.penOf(w);
	const { ask, letters, place, answer } = pen;
	const meet = p.meetOf(w, pen);
	let game: Bag = {};
	const root = globalThis as Bag;
	const city: Bag = {
		...{ time: 0, step: 0, dt: 0, seed: 0, size: { wide: 0, high: 0, deep: 0 }, when: w.WHEN },
		...{ chance, ...p.thingsOf(w, pen), person: p.folkOf(w, pen) },
		sound: (name: string, { x = 0, y = 1, z = 0, loud = 1, pitch = 1 } = {}) =>
			ask('sound', place(w.SOUNDS, name, 'sound'), x, y, z, loud, pitch),
		score: (ours: number, theirs: number) => ask('score', ours, theirs),
		say: (text: string, seconds = 4) => ask('say', seconds, ...letters(text)),
		line: (row: number, text: string) => ask('line', row, ...letters(text))
	};
	root.city = city;
	root.play = (own: Bag) => {
		game = own;
	};
	return {
		start(message: ArrayBuffer) {
			const m = new Float64Array(message);
			const [, seed, steps, wide, high, deep] = m as unknown as number[];
			sow((city.seed = seed!));
			city.dt = 1 / steps!;
			Object.assign(city, { size: { wide, high, deep }, ...p.groundOf(w, m) });
			game.start?.();
			return answer();
		},
		step(message: ArrayBuffer) {
			const m = new Float64Array(message);
			city.step = m[0]!;
			city.time = city.step * city.dt;
			game.step?.(meet(m));
			return answer();
		}
	};
}

const text = () => Object.entries(parts).map(([name, f]) => `${name}: ${f}`);
export const PRELUDE = () => `(${wake})(${JSON.stringify(words)}, {${text().join(',\n')}})`;
