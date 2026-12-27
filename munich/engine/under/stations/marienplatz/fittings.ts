// What stands and hangs in the mezzanine under the square: shops round the blocks in its middle,
// boards with light behind them, ticket machines, steel doors, and the signs over the stairs down.
import { type BufferGeometry, Mesh } from 'three';
import type { RoomKit, V2, V3 } from '../../../rooms/contract';
import { block, joined, Sheet } from '../../../rooms/shapes';
import { stationOf } from '../../boards';
import type { Ways } from '../../data';
import type { LineName } from '../../lines';
import { badge, FONT } from '../../trains/sheet';
import { places } from '../furniture';
import type { Built } from '../plain';
import { onWall, type Run, runsOf, shining, stairBefore } from '../runs';
import { wellFrame } from '../shape';
import { letter, lettered } from '../signs';
import { type Box, MACHINE, NAMES, PLAN, POSTERS, print, TALL, uvOf, WIDE } from './print';
import { kindOf, SHOP, SHOP_HEAD, WIDE as SHOP_WIDE } from './shop.glsl';

/** Metres: a shop's glass from the plinth to the board with its name, and that board's height. */
const [SILL, HEAD, BOARD] = [0.14, 2.24, 0.42];
/** A lit board, its foot, and metres from the middle of one to the next. */
const [POSTER, EVERY] = [[1.2, 1.74] as V2, 6.25];
const FOOT = 0.42;

type Parts = {
	steel: BufferGeometry[];
	dark: BufferGeometry[];
	blue: BufferGeometry[];
	glass: Sheet;
	print: Sheet;
};

/** A box on a wall: middle along it, its foot, and how far it stands into the room. */
const on = (run: Run, s: number, y: number, [w, h, d]: V3, off = 0) =>
	onWall(block([0, y, off + d / 2], [w, h, d]), run, s);

/** An upright picture `off` metres before a wall, from s0 to s1. */
function pane(sheet: Sheet, run: Run, [s0, s1]: V2, [y0, y1]: V2, off: number, box?: Box): void {
	const [l, r] = [run.at(s0, off), run.at(s1, off)];
	const [u0, v0, u1, v1] = box ? uvOf(box) : [s0, y0, s1, y1];
	sheet.face(
		[
			[l[0], y0, l[1]],
			[r[0], y0, r[1]],
			[r[0], y1, r[1]],
			[l[0], y1, l[1]]
		],
		[
			[u0, v0],
			[u1, v0],
			[u1, v1],
			[u0, v1]
		]
	);
}

/** Glass from corner to corner with thin posts, a dark board over it, a name every few metres. */
function shop(p: Parts, run: Run): void {
	const [from, to] = [0.25, run.long - 0.25];
	pane(p.glass, run, [from, to], [SILL, HEAD], 0.035);
	p.steel.push(on(run, run.long / 2, 0, [to - from, SILL, 0.06]));
	p.dark.push(on(run, run.long / 2, HEAD, [to - from + 0.06, BOARD, 0.1]));
	const n = Math.max(1, Math.round((to - from) / 1.9));
	for (let i = 0; i <= n; i++)
		p.steel.push(on(run, from + ((to - from) * i) / n, SILL, [0.05, HEAD - SILL, 0.07]));
	// One shop after the other in steps of the picture behind the glass, counted from the room's middle.
	const start = run.a[0] * run.u[0] + run.a[1] * run.u[1];
	const off = run.at(0, 0.035);
	const plane = off[0] * run.n[0] + off[1] * run.n[1];
	for (let k = Math.floor((start + from) / SHOP_WIDE); k * SHOP_WIDE < start + to; k++) {
		const s0 = Math.max(k * SHOP_WIDE - start, from);
		const s1 = Math.min((k + 1) * SHOP_WIDE - start, to);
		if (s1 - s0 < 1.7) continue;
		const half = Math.min(1.35, (s1 - s0) / 2 - 0.05);
		const m = (s0 + s1) / 2;
		const y = HEAD + (BOARD - half * 0.28) / 2;
		const name = NAMES[kindOf(k, plane)]!;
		pane(p.print, run, [m - half, m + half], [y, y + half * 0.28], 0.104, name);
	}
}

function board(p: Parts, run: Run, s: number, box: Box): void {
	const [w, h] = POSTER;
	pane(p.print, run, [s - w / 2, s + w / 2], [FOOT, FOOT + h], 0.085, box);
	for (const [x, y, size] of [
		[s, FOOT - 0.05, [w + 0.1, 0.05, 0.1]],
		[s, FOOT + h, [w + 0.1, 0.05, 0.1]],
		[s - w / 2 - 0.025, FOOT, [0.05, h, 0.1]],
		[s + w / 2 + 0.025, FOOT, [0.05, h, 0.1]]
	] as const)
		p.steel.push(on(run, x, y, size as V3));
}

function machines(p: Parts, run: Run, s: number): void {
	for (const x of [s - 0.88, s, s + 0.88]) {
		p.blue.push(on(run, x, 0.1, [0.78, 1.86, 0.42]));
		p.dark.push(on(run, x, 0, [0.7, 0.1, 0.38]));
		pane(p.print, run, [x - 0.36, x + 0.36], [0.13, 1.93], 0.424, MACHINE);
	}
}

/** Two leaves of grey steel, with handles; nobody but the staff goes through. */
function door(p: Parts, run: Run, s: number): void {
	p.dark.push(on(run, s, 0, [2.0, 2.16, 0.02]));
	for (const e of [-1, 1]) {
		p.steel.push(on(run, s + e * 0.49, 0.02, [0.94, 2.1, 0.03]));
		p.dark.push(on(run, s + e * 0.09, 1.02, [0.03, 0.14, 0.09]));
	}
}

/** What a wall gets, a place every few metres; the same wall always gets the same. */
function wall(p: Parts, b: Built, run: Run, k: number): void {
	const n = Math.floor((run.long - 1.6) / EVERY) + 1;
	for (let i = 0; i < n; i++) {
		const s = run.long / 2 + (i - (n - 1) / 2) * EVERY;
		if (stairBefore(b, run, s)) continue;
		const what = (k * 3 + i) % 7;
		if (what === 2 && run.long > 5) machines(p, run, s);
		else if (what === 5) door(p, run, s);
		else if (what === 3) board(p, run, s, PLAN);
		else board(p, run, s, POSTERS[(k + i * 3) % 4]!);
	}
}

/** Lines of the platforms a stair down leads to. */
const linesOf = (ways: Ways, name: string): LineName[] => {
	const keys = ways.floors.find((f) => f.name === name)?.halls ?? [];
	const tracks = ways.halls
		.filter((h) => keys.includes(h.place))
		.flatMap((h) => h.rails.map((r) => r.track));
	const own = ways.tracks.filter((t) => tracks.includes(t.name));
	return [...new Set(own.flatMap((t) => t.lines.split(' ')))].sort();
};

const SIGN: V2 = [2.6, 0.4];
/** Over the head of every stair down, for whoever comes towards it: the letter and the lines. */
function downwards(kit: RoomKit, b: Built, ways: Ways, p: Parts): void {
	const kinds = [...new Set(b.wells.down.map((w) => linesOf(ways, w.from).join()))];
	if (!kinds.length) return;
	const sheet = new Sheet();
	const high = Math.min(...b.floor.cells.map((c) => c.high));
	for (const w of b.wells.down) {
		const { at, run } = wellFrame(w, b.turn, b.floor.y);
		const k = kinds.indexOf(linesOf(ways, w.from).join());
		// Read by somebody who looks down the stairs: his left is the right of whoever comes up.
		const [l, r] = [at(run + 0.35, SIGN[0] / 2), at(run + 0.35, -SIGN[0] / 2)];
		const y = high - SIGN[1] - 0.12;
		const [v0, v1] = [1 - (k + 1) / kinds.length, 1 - k / kinds.length];
		sheet.face(
			[
				[l[0], y, l[1]],
				[r[0], y, r[1]],
				[r[0], y + SIGN[1], r[1]],
				[l[0], y + SIGN[1], l[1]]
			],
			[
				[0, v0],
				[1, v0],
				[1, v1],
				[0, v1]
			]
		);
		const [x, z] = at(run + 0.28, 0);
		const turn = Math.atan2(l[1] - r[1], r[0] - l[0]);
		const box = (size: V3, foot: number, s = 0) =>
			block([s, 0, 0], size).rotateY(turn).translate(x, foot, z);
		p.dark.push(box([SIGN[0] + 0.04, SIGN[1] + 0.04, 0.1], y - 0.02));
		for (const s of [-1, 1]) p.steel.push(box([0.03, 0.14, 0.03], high - 0.12, s));
	}
	const map = lettered(832, 128 * kinds.length, (c) =>
		kinds.forEach((kind, k) => {
			const y = k * 128;
			c.fillStyle = '#0d1a33';
			c.fillRect(0, y, 832, 128);
			const lines = kind.split(',') as LineName[];
			letter(c, lines[0]![0] === 'U' ? 'u' : 's', 28, y + 20, 88);
			const wide = Math.min(92, 566 / lines.length - 8);
			lines.forEach((line, i) =>
				badge(c, line, [142 + i * (wide + 8), y + 34, wide, Math.min(60, wide * 0.7)])
			);
			c.fillStyle = '#ffffff';
			c.font = `bold 92px ${FONT}`;
			c.textAlign = 'right';
			c.fillText('\u2193', 808, y + 68);
		})
	);
	kit.add(
		new Mesh(
			sheet.geometry(),
			shining(
				kit,
				{ colour: [1, 1, 1], rough: 0.25, map },
				'shine = diffuseColor.rgb * 70.0; diffuseColor.rgb *= 0.2;'
			)
		),
		{ bakes: false }
	);
}

const parts = (): Parts => ({
	...{ steel: [], dark: [], blue: [] },
	...{ glass: new Sheet(), print: new Sheet() }
});

/** The printed picture, one for all floors. */
let printed: ReturnType<typeof lettered> | undefined;

/** Puts together what the walls got. */
function hang(kit: RoomKit, p: Parts, ways: Ways): void {
	const { u, s } = stationOf(ways, 'marienplatz');
	printed ??= lettered(WIDE, TALL, (c) => print(c, [...u, ...s]));
	const add = (g: BufferGeometry, m: ReturnType<RoomKit['surface']>) =>
		kit.add(new Mesh(g, m), { bakes: false });
	add(
		p.print.geometry(),
		shining(
			kit,
			{ colour: [1, 1, 1], rough: 0.12, map: printed },
			'shine = diffuseColor.rgb * 62.0; diffuseColor.rgb *= 0.25;'
		)
	);
	add(joined(p.steel), kit.surface({ colour: [0.5, 0.5, 0.49], rough: 0.32, metal: 0.9 }));
	if (p.dark.length)
		add(joined(p.dark), kit.surface({ colour: [0.03, 0.031, 0.034], rough: 0.35 }));
	if (p.blue.length) add(joined(p.blue), kit.surface({ colour: [0.02, 0.08, 0.27], rough: 0.3 }));
}

/** Metres from board to board along a platform. */
const ALONG = 11;
/** Lit boards and the network's plan on the wall behind whoever waits, between the benches. */
export function platform(kit: RoomKit, b: Built, ways: Ways): void {
	const p = parts();
	const benches = places(b, ways).map(({ at }) => at);
	let k = 0;
	for (const cell of b.floor.cells.filter((c) => c.kind === 'hall'))
		for (const run of runsOf(b, ways, cell, 2.6)) {
			if (run.low < -0.01) continue;
			const n = Math.floor((run.long - 1.6) / ALONG) + 1;
			for (let i = 0; i < n; i++) {
				const s = run.long / 2 + (i - (n - 1) / 2) * ALONG;
				const [x, z] = run.at(s, 0.5);
				if (stairBefore(b, run, s)) continue;
				if (benches.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2)) continue;
				board(p, run, s, ++k % 4 === 2 ? PLAN : POSTERS[(k * 3) % 4]!);
			}
		}
	if (k) hang(kit, p, ways);
}

export function fittings(kit: RoomKit, b: Built, ways: Ways): void {
	const p = parts();
	let [shops, walls] = [false, 0];
	for (const cell of b.floor.cells)
		for (const run of runsOf(b, ways, cell, 2.4)) {
			if (run.inner && run.long > 3) {
				shop(p, run);
				shops = true;
			} else if (!run.inner) wall(p, b, run, walls++);
		}
	downwards(kit, b, ways, p);
	if (shops) {
		// To the light the windows are as bright as a pale wall: the shops shine out into the hall.
		const glass = { colour: kit.baking ? [0.6, 0.58, 0.52] : [0.012, 0.013, 0.014], rough: 0.04 };
		const window = shining(kit, { ...glass, colour: glass.colour as V3, head: SHOP_HEAD }, SHOP);
		kit.add(new Mesh(p.glass.geometry(), window), { bakes: true });
	}
	hang(kit, p, ways);
}
