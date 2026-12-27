// Giant chess on the bank of the Isar: the rules against numbers everybody knows, the same game out
// of the same inputs, a whole game against the old man, and a board one can walk to.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { EVERY, middle, type Move, moveOf, NOW, rulesOf, Table } from '../games/giant-chess/robot';
import { type Manifest, MOST, OPS } from '../modules/door/contract';
import { type Done, Player } from '../modules/door/player';
import { wrongWith } from '../modules/door/reader';
import { GAMES } from '../modules/list';
import { bodiesOf, toCity } from '../modules/play/place';

const HOME = `${import.meta.dir}/../games/giant-chess/`;
const file = new Uint8Array(readFileSync(`${HOME}game.wasm`));
/** a1 is 0, h8 is 63. */
const at = (name: string) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8;
const move = (text: string): Move => ({
	...{ from: at(text), to: at(text.slice(2)), makes: '..nbrq'.indexOf(text[4] ?? '.') },
	...(text[4] ? {} : { makes: 0 })
});

/** Positions with the number of games of so many half moves that can follow. */
const COUNTED: [fen: string, ...counts: number[]][] = [
	[EVERY, 20, 400, 8902, 197281],
	['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 48, 2039, 97862],
	['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 14, 191, 2812, 43238, 674624],
	['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 6, 264, 9467, 422333],
	['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 44, 1486, 62379],
	['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 46, 2079, 89890]
];

test('it knows every move there is, castling, passing and new queens too', async () => {
	const { door, position } = await rulesOf(file);
	for (const [fen, ...counts] of COUNTED) {
		position(fen);
		expect([fen, counts.map((_, i) => door.chess_perft(i + 1))]).toEqual([fen, counts]);
	}
});

test('it knows when a game is over, and why', async () => {
	const { door, position } = await rulesOf(file);
	const after = (fen: string, moves: string) => {
		position(fen);
		for (const text of moves.split(' ').filter(Boolean)) {
			const { from, to, makes } = move(text);
			expect([text, door.chess_play(from, to, makes)]).toEqual([text, 1]);
		}
		return door.chess_end();
	};
	const [none, mate, stale, again, fifty, bare] = [0, 1, 2, 3, 4, 5];
	expect(after(EVERY, 'f2f3 e7e5 g2g4 d8h4')).toBe(mate);
	expect(after('7k/5Q2/8/8/8/8/8/K7 w - - 0 1', 'f7g6')).toBe(stale);
	const round = 'g1f3 g8f6 f3g1 f6g8 ';
	expect(after(EVERY, round)).toBe(none);
	expect(after(EVERY, round + round)).toBe(again);
	expect(after('7k/8/8/8/8/8/R7/K7 w - - 98 80', 'a2a3')).toBe(none);
	expect(after('7k/8/8/8/8/8/R7/K7 w - - 98 80', 'a2a3 h8g8')).toBe(fifty);
	expect(after('7k/8/8/8/8/2n5/1K6/8 w - - 0 1', 'b2c3')).toBe(bare);
	expect(after('7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8n')).toBe(bare);
	// What the rules do not allow is not played.
	position(EVERY);
	expect(door.chess_play(at('e2'), at('e5'), 0)).toBe(0);
});

test('he sees a mate, and thinks the same whether at one go or in slices', async () => {
	const { door, position } = await rulesOf(file);
	const best = (fen: string, slice: number) => {
		position(fen);
		return moveOf(door.chess_think(0, slice));
	};
	expect(best('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 1e6)).toEqual(move('a1a8'));
	const open = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
	expect(best(open, 1e6)).toEqual(move('h5f7'));
	const middle = COUNTED[5]![0];
	expect(best(middle, 1500)).toEqual(best(middle, 1e6));
});

const digest = (all: Float64Array[]) => {
	const hash = new Bun.CryptoHasher('sha256');
	for (const one of all) hash.update(new Uint8Array(one.buffer));
	return hash.digest('hex');
};

test('the same inputs give the same afternoon, bit for bit', async () => {
	const plays = async (seed: number) => {
		const table = await Table.open(file, seed, true);
		for (let n = 0; n < 900; n++) table.goes(n < 200);
		expect(table.until(() => table.state === NOW.yours, 120)).toBe(true);
		expect(table.makes(move('e2e4'))).toBe(true);
		expect(table.until(() => table.state === NOW.yours, 60)).toBe(true);
		return digest(table.all);
	};
	const once = await plays(5);
	expect(await plays(5)).toBe(once);
	expect(await plays(6)).not.toBe(once);
}, 60_000);

/** Nobody stands in a piece, in another or in the chest; no piece stands in another. */
function crowded({ things, people, firm, held, you }: Table): string[] {
	const wrong: string[] = [];
	const men = [...people].map(([id, p]) => ({ id: `man ${id}`, ...p, r: 0.17 }));
	const pieces = [...firm.keys()].flatMap((id) =>
		held.has(id) || things.get(id)!.lies ? [] : [{ id: `piece ${id}`, ...things.get(id)!, r: 0.12 }]
	);
	const all = [...men, ...pieces];
	for (const [i, a] of all.entries())
		for (const b of all.slice(i + 1)) {
			const d = Math.hypot(a.x - b.x, a.z - b.z);
			if (d < a.r + b.r - 0.02) wrong.push(`${a.id} in ${b.id} by ${(a.r + b.r - d).toFixed(2)}`);
		}
	for (const man of men)
		if (Math.hypot(man.x - you.x, man.z - you.z) < 0.24) wrong.push(`${man.id} in the player`);
	return wrong;
}

test('a robot plays a whole game to its end, and every limit is kept', async () => {
	const table = await Table.open(file, 11);
	const { door, position } = await rulesOf(file);
	const wrong = new Map<string, number>();
	const looks = () => {
		if (table.step % 5) return;
		for (const text of crowded(table)) wrong.set(text.replace(/ by.*/, ''), table.step);
	};
	expect(table.until(() => table.state === NOW.yours, 120, looks)).toBe(true);
	position(EVERY);
	let made = 0;
	const turn = () => table.state === NOW.yours || table.state === NOW.over;
	while (made < 300) {
		expect(table.until(turn, 90, looks)).toBe(true);
		if (table.moves > made) {
			const { from, to, makes } = table.last;
			expect([made, door.chess_play(from, to, makes)]).toEqual([made, 1]);
			made++;
		}
		// Every piece stands where the rules have it, or among those that are taken.
		expect([made, table.strays]).toEqual([made, 0]);
		if (table.state === NOW.over) break;
		const own = moveOf(door.chess_think(4, 1e6));
		expect([made, own, table.makes(own, looks)]).toEqual([made, own, true]);
		door.chess_play(own.from, own.to, own.makes);
		made++;
	}
	expect(door.chess_end()).toBeGreaterThan(0);
	table.goes();
	expect([table.gifts, table.offer]).toEqual([1, 'Play once more']);
	expect(table.broken).toBe(0);
	expect(table.most).toBeLessThan(MOST.requests / 2);
	expect([...wrong]).toEqual([]);
	// Once more, now with the black ones.
	table.you.key = 1;
	table.goes();
	expect(table.until(() => table.moves === 1 && turn(), 240, looks)).toBe(true);
	expect(table.black).toBe(true);
	expect(table.broken).toBe(0);
	// Half of all steps may take 40 % of their time at most; even while he thinks he needs a third.
	const tile = (all: number[], part: number) =>
		all.toSorted((a, b) => a - b)[Math.floor(all.length * part)]!;
	expect(tile(table.took, 0.5)).toBeLessThan((1000 / 30) * MOST.share * 0.1);
	expect(tile(table.thought, 0.9)).toBeLessThan((1000 / 30) * MOST.share * 0.33);
	expect(wrongWith(file)).toEqual([]);
}, 240_000);

test('alone he plays his old game, sets up again, and turns to whoever comes by', async () => {
	const table = await Table.open(file, 3);
	expect(table.state).toBe(NOW.over);
	expect([...table.things.values()].filter(({ lies }) => lies).length).toBe(1);
	const seen = new Set<number>();
	for (let n = 0; n < 30 * 260; n++) {
		table.goes(true);
		seen.add(table.state);
		if (n % 5 === 0) expect([n, crowded(table)]).toEqual([n, []]);
	}
	expect([...seen].sort()).toEqual([NOW.setting, NOW.alone, NOW.moving, NOW.over].sort());
	expect([table.said, table.broken]).toEqual([[], 0]);
	// Somebody passes on the path, eight metres away: he looks up, and says nothing yet.
	Object.assign(table.you, { plays: 0, x: -7, z: -3 });
	const faces = () => {
		const { x, z, yaw } = table.people.get(0)!;
		const to = Math.atan2(table.you.x - x, z - table.you.z);
		return Math.cos(to - yaw) > 0.95;
	};
	expect(table.until(faces, 60)).toBe(true);
	expect([table.said.length, table.offer]).toEqual([0, '']);
	Object.assign(table.you, { x: -2.9, z: 0 });
	expect(table.until(() => table.said.length > 0, 5)).toBe(true);
	expect(table.offer).toBe('Play a game of chess');
}, 60_000);

test('after a move one stands on one’s own side again, where the whole board is to be seen', async () => {
	const table = await Table.open(file, 8);
	expect(table.until(() => table.state === NOW.yours, 120)).toBe(true);
	// Their king's bishop's way is open after this, then it goes far out among the pieces.
	for (const [from, to] of [
		['e2', 'e4'],
		['f1', 'c4']
	] as const) {
		expect(table.until(() => table.state === NOW.yours && table.idle, 60)).toBe(true);
		expect(table.makes({ from: at(from), to: at(to), makes: 0 })).toBe(true);
		expect(table.until(() => table.idle, 12)).toBe(true);
		const { x, z } = table.you;
		expect([z > 2.4 && z < 3.4, Math.abs(x) < 1]).toEqual([true, true]);
	}
	expect(table.broken).toBe(0);
}, 60_000);

test('whoever leaves in the middle leaves nothing behind in their hands', async () => {
	const table = await Table.open(file, 8);
	expect(table.until(() => table.state === NOW.yours, 120)).toBe(true);
	table.pointsAt(at('g1'), 0.3);
	expect(table.until(() => table.held.size > 0, 20)).toBe(true);
	table.you.plays = 0;
	for (let n = 0; n < 60; n++) table.goes();
	const [x, z] = middle(at('g1'));
	expect(table.until(() => table.state === NOW.alone, 90)).toBe(true);
	expect([table.held.size, table.offer !== '']).toEqual([0, true]);
	const near = [...table.things.values()].filter((p) => Math.hypot(p.x - x, p.z - z) < 0.05);
	expect(near.length).toBeGreaterThan(0);
	expect(table.broken).toBe(0);
}, 60_000);

test('one gets to the board on foot from the street, and nothing of the city stands in it', async () => {
	const { bodies, height, space } = await import('./solid/town');
	const { place } = GAMES.find(({ name }) => name === 'giant-chess') as Manifest;
	const [cx, cz] = place.at;
	const own = new Set(['chest', 'bench']);
	const near = bodies().filter(({ body, x, z, r }) => {
		if (own.has(body.what) && body.of === 'games') return false;
		return Math.hypot(x - cx, z - cz) < 2.1 + r && Math.hypot(x - cx, z - cz) > r;
	});
	expect(near.map(({ body }) => body.what)).toEqual([]);
	expect(bodiesOf([GAMES.find(({ name }) => name === 'giant-chess')!], height).length).toBe(2);
	const free = (x: number, z: number) => space().free(x, height(x, z), z, 0.28, 1.8);
	// Seven steps before the board, on all four sides of it, there is room to stand and look.
	for (const [x, z] of [
		[0, 3.1],
		[0, -3],
		[-3.1, 0],
		[3.1, 0]
	] as const) {
		const spot = toCity(place, x, z);
		expect([x, z, free(spot.x, spot.z)]).toEqual([x, z, true]);
	}
	// From the carriageway west of the river bank, over anything one can walk on.
	const [CELL, STREET] = [0.5, [147.6, 1203]] as const;
	const start = toCity(place, 0, 3.1);
	let edge = [[Math.round(start.x / CELL), Math.round(start.z / CELL)] as const];
	const seen = new Set(edge.map(String));
	let arrived = false;
	while (edge.length && !arrived) {
		const next: typeof edge = [];
		for (const [i, k] of edge)
			for (const [a, b] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			] as const) {
				const [u, v] = [i + a, k + b];
				const [x, z] = [u * CELL, v * CELL];
				if (seen.has(`${u},${v}`) || Math.hypot(x - cx, z - cz) > 110) continue;
				seen.add(`${u},${v}`);
				if (Math.abs(height(x, z) - height(i * CELL, k * CELL)) > 0.38 || !free(x, z)) continue;
				if (Math.hypot(x - STREET[0], z - STREET[1]) < 2) arrived = true;
				next.push([u, v]);
			}
		edge = next;
	}
	expect(arrived).toBe(true);
}, 200_000);

test('a full board stays under the triangles a game may cost, shadows and people included', async () => {
	const start = new Float64Array(8 + 32 * 32 * 2);
	start.set([1, 11, 30, 16, 4, 16, 32, 32]);
	const said: Done[] = [];
	const player = new Player((word) => void said.push(word as Done));
	const { print } = JSON.parse(readFileSync(`${HOME}manifest.json`, 'utf8')) as Manifest;
	const open = { kind: 'play', size: [16, 4, 16], bytes: file, runs: 'wasm', print } as const;
	await player.open({ ...open, steps: 30, start } as unknown as Parameters<Player['open']>[0]);
	const { out, shapes } = said[0]!;
	const cost = new Map(shapes.map(({ id, triangles }) => [id, triangles]));
	let sum = 0;
	for (let at = 0; at < out.length; at += out[at + 1]! + 2)
		if (out[at] === OPS.thing) sum += cost.get(out[at + 3]!)!;
	// Seen from close by all of it is drawn once, and once more in each of two shadow maps. The three
	// people take some 12,000.
	expect(sum).toBeGreaterThan(20_000);
	expect(sum * 3 + 12_000).toBeLessThan(120_000);
});
