// The bandstand in the middle of the hall: a round or eight-sided floor as high as a man's chest,
// a painted wall and a rail round it, steps at the back, a roof on posts in some halls, and what
// a brass band needs before the players come with their own: stands with notes, loudspeakers.
import { FLOOR, type Hall } from '../plan';
import { ceilingAt } from '../hull';
import { Loam, type V3 } from './clay';
import { garland, hanging } from './green';
import { bulb } from './hanging';
import { at, type Stock } from './stock';

type P = readonly [number, number];
const ringOf = (r: number, sides: number): P[] =>
	Array.from({ length: sides }, (_, i): P => {
		const a = ((i + 0.5) / sides) * Math.PI * 2;
		return [Math.cos(a) * r, Math.sin(a) * r];
	});

/** Floor, wall and rail round the middle at nought, standing on the hall's floor. */
function stage(h: Hall, c: Loam): void {
	const { band, look } = h;
	const { r, y, steps } = band;
	const line = ringOf(r, band.sides === 8 ? 16 : 32);
	c.of(0x8a6a44, 'floor');
	const first = c.corner([0, y, 0], [0, 1, 0], [0, 0]);
	for (const [x, z] of line) c.corner([x, y, z], [0, 1, 0], [x, z]);
	line.forEach((_, i) => c.index.push(first, first + 1 + ((i + 1) % line.length), first + 1 + i));
	const gate = (x: number, z: number) => z < 0 && Math.abs(x) < steps.x1 + 0.15;
	line.forEach(([x0, z0], i) => {
		const [x1, z1] = line[(i + 1) % line.length]!;
		const long = Math.hypot(x1 - x0, z1 - z0);
		const wall = (low: number, top: number, out: number) => {
			const k = (r + out) / r;
			return [
				[x1 * k, low, z1 * k],
				[x0 * k, low, z0 * k],
				[x0 * k, top, z0 * k],
				[x1 * k, top, z1 * k]
			] as [V3, V3, V3, V3];
		};
		c.of(look.paint, 'boards').quad(...wall(FLOOR, y - 0.2, 0));
		c.of(look.wood, 'timber').quad(...wall(y - 0.24, y + 0.03, 0.06));
		c.quad(
			[x0 * 1.014, y + 0.03, z0 * 1.014],
			[x0 * 0.98, y + 0.03, z0 * 0.98],
			[x1 * 0.98, y + 0.03, z1 * 0.98],
			[x1 * 1.014, y + 0.03, z1 * 1.014]
		);
		c.of(0xe8dcba, 'ornament').pane(
			...wall(y - 1.25, y - 0.25, 0.012),
			[0, 0],
			[Math.max(Math.round(long / 1.2), 1) * 1.2, 1.2]
		);
		if (gate((x0 + x1) / 2, (z0 + z1) / 2)) return;
		const k = 0.985;
		const [a, b]: P[] = [
			[x0 * k, z0 * k],
			[x1 * k, z1 * k]
		];
		const at2 = (t: number, up: number): V3 => [
			a![0] + (b![0] - a![0]) * t,
			y + up,
			a![1] + (b![1] - a![1]) * t
		];
		c.of(look.wood, 'timber')
			.beam(at2(0, 0.98), at2(1, 0.98), 0.1, 0.07)
			.beam(at2(0, 0.14), at2(1, 0.14), 0.06, 0.06);
		c.box(at2(0, 0.5), [0.09, 1, 0.09], Math.atan2(x0, z0));
		c.of(look.paint);
		const n = Math.max(Math.round(long / 0.17), 2);
		for (let j = 1; j < n; j++) c.beam(at2(j / n, 0.16), at2(j / n, 0.95), 0.085, 0.02);
	});
	// The steps at the back.
	const n = Math.round((steps.y1 - steps.y0) / 0.18);
	for (let i = 0; i < n; i++) {
		const z = steps.foot - band.z + ((i + 0.5) / n) * (steps.head - steps.foot);
		const top = steps.y0 + ((i + 1) / n) * (steps.y1 - steps.y0);
		c.of(0xa98a5e, 'timber').box(
			[0, (top + FLOOR) / 2, z],
			[steps.x1 - steps.x0, top - FLOOR, (steps.head - steps.foot) / n + 0.01]
		);
	}
	for (const x of [steps.x0 - 0.03, steps.x1 + 0.03])
		c.of(look.wood, 'timber')
			.beam(
				[x, steps.y0 + 0.95, steps.foot - band.z],
				[x, steps.y1 + 0.98, steps.head - band.z - 0.1],
				0.06,
				0.07
			)
			.box([x, steps.y0 + 0.5, steps.foot - band.z], [0.07, 1, 0.07]);
}

/** A garland and bulbs all round the edge of the floor. */
function trimmed(h: Hall, c: Loam, fine: 0 | 1 | 2): void {
	const { r, y } = h.band;
	const kind = h.look.drape === 'hops' ? 'hops' : 'fir';
	const line = ringOf(r * 1.05, 8);
	line.forEach(([x0, z0], i) => {
		const [x1, z1] = line[(i + 1) % 8]!;
		if (z0 < 0 && z1 < 0 && Math.abs(x0 + x1) < 1) return;
		garland(
			c,
			kind,
			hanging([x0, y + 0.02, z0], [x1, y + 0.02, z1], 0.34, fine ? 8 : 5),
			0.12,
			fine
		);
	});
	for (const [x, z] of ringOf(r * 1.03, 44))
		if (z > 0 || Math.abs(x) > 1) bulb(c, [x, y + 0.06, z], 0.026);
}

/** A roof of boards on eight posts, its eaves cut in waves, with a crown of bulbs. */
function roof(h: Hall, c: Loam): void {
	const { band, look, tent } = h;
	const y = band.y;
	const eaves = Math.min(y + 2.75, ceilingAt(tent, look, band.r) - 1.3);
	const top = Math.min(eaves + 1.5, ceilingAt(tent, look, 0) - 0.4);
	const posts = ringOf(band.r * 0.94, 8);
	const out = ringOf(band.r * 1.16, 8);
	posts.forEach(([x, z], i) => {
		const turn = Math.atan2(x, z);
		c.of(look.wood, 'timber').box([x, (y + eaves) / 2, z], [0.16, eaves - y, 0.16], turn);
		const [x1, z1] = posts[(i + 1) % 8]!;
		c.beam([x, eaves - 0.08, z], [x1, eaves - 0.08, z1], 0.14, 0.2);
		const third = (t: number, up: number): V3 => [x + (x1 - x) * t, eaves + up, z + (z1 - z) * t];
		c.beam([x, eaves - 0.75, z], third(0.22, -0.12), 0.09, 0.1);
		c.beam([x1, eaves - 0.75, z1], third(0.78, -0.12), 0.09, 0.1);
		const [p, q] = [out[i]!, out[(i + 1) % 8]!];
		c.of(look.paint, 'boards').tri(
			[p[0], eaves - 0.12, p[1]],
			[q[0], eaves - 0.12, q[1]],
			[0, top, 0]
		);
		c.of(look.wood, 'boards').tri(
			[p[0], eaves - 0.16, p[1]],
			[q[0], eaves - 0.16, q[1]],
			[0, top - 0.1, 0]
		);
		// The board along the eaves with its waves.
		const n = 7;
		const along = (t: number, up: number): V3 => [
			p[0] + (q[0] - p[0]) * t,
			eaves + up,
			p[1] + (q[1] - p[1]) * t
		];
		c.of(0xe8dcba);
		for (let k = 0; k < n; k++) {
			const [s, m, e] = [k / n, (k + 0.5) / n, (k + 1) / n];
			c.quad(along(s, -0.24), along(e, -0.24), along(e, -0.02), along(s, -0.02));
			c.tri(along(s, -0.24), along(m, -0.4), along(e, -0.24));
		}
		for (let k = 0; k < 9; k++) {
			const b = along((k + 0.5) / 9, 0.02);
			bulb(c, [b[0] * 1.01, b[1], b[2] * 1.01], 0.03);
		}
	});
	c.of(0xd8b45a, 'brass').turned(
		[0, top - 0.06, 0],
		[
			[0.02, 0],
			[0.16, 0.14],
			[0.05, 0.3],
			[0.11, 0.42],
			[0.01, 0.62]
		],
		10
	);
}

/** A desk of steel wire with an open book of notes, for somebody who stands behind it at -z. */
function desk(): Loam {
	const c = new Loam();
	c.of(0x1c1c1e, 'steel').tube(
		[
			[0, 0.02, 0],
			[0, 1.02, 0]
		],
		0.011,
		5
	);
	for (let k = 0; k < 3; k++) {
		const a = (k / 3) * Math.PI * 2;
		c.tube(
			[
				[0, 0.22, 0],
				[Math.sin(a) * 0.24, 0.01, Math.cos(a) * 0.24]
			],
			0.008,
			4
		);
	}
	c.of(0x232326).quad(
		[-0.24, 0.98, 0.06],
		[0.24, 0.98, 0.06],
		[0.24, 1.3, 0.16],
		[-0.24, 1.3, 0.16]
	);
	for (const s of [-1, 1])
		c.of(0xf2efe4, 'paper').pane(
			[s * 0.115 - 0.105, 1, 0.045],
			[s * 0.115 + 0.105, 1, 0.045],
			[s * 0.115 + 0.105, 1.28, 0.14],
			[s * 0.115 - 0.105, 1.28, 0.14],
			[0, 0],
			[0.21, 0.29]
		);
	return c;
}
/** A black loudspeaker array on two wires. */
function speaker(): Loam {
	const c = new Loam();
	c.of(0x17181a);
	for (let k = 0; k < 4; k++) c.box([0, -0.27 * k, 0.05 * k - 0.02 * k * k], [0.72, 0.25, 0.42]);
	c.of(0x3a3c40, 'steel').box([0, 0.2, 0], [0.5, 0.04, 0.3]);
	for (const x of [-0.2, 0.2])
		c.tube(
			[
				[x, 0.2, 0],
				[x, 1.6, 0]
			],
			0.006,
			3
		);
	return c;
}

export function* bandstand(h: Hall, stock: Stock): Generator<void> {
	const { band, look, tent } = h;
	const c = new Loam();
	stage(h, c);
	if (band.over === 'roof') roof(h, c);
	stock.put(stock.kind({ shape: c, until: 1e6 }), at(0, 0, band.z));
	yield;
	const trim = ([2, 1, 0] as const).map((f) => {
		const t = new Loam();
		trimmed(h, t, f);
		return t;
	});
	stock.put(
		stock.kind(
			{ shape: trim[0]!, until: 13 },
			{ shape: trim[1]!, until: 30 },
			{ shape: trim[2]!, until: 1e6 }
		),
		at(0, 0, band.z)
	);
	yield;
	const note = stock.kind({ shape: desk(), until: 40 });
	const [r, y] = [band.r, band.y];
	// Before every player's place a stand, on the same two arcs as seats.ts has them.
	const arcs =
		r > 4
			? [
					[3, r - 2.4],
					[5, r - 1]
				]
			: [
					[2, r - 1.95],
					[3, r - 0.85]
				];
	for (const [n, by] of arcs as [number, number][])
		for (const side of [-1, 1])
			for (let i = 0; i < n; i++) {
				const [gap, end] = [1 / by, Math.PI * 0.53];
				const a = Math.PI * 1.5 + side * (gap + ((end - gap) * i) / (n - 1));
				const [x, z] = [Math.cos(a) * by, Math.sin(a) * by];
				stock.put(note, at(x, y, band.z + z + 0.52));
			}
	const loud = stock.kind({ shape: speaker(), until: 1e6 });
	for (const [x, z] of [
		[-r - 1.6, 1],
		[r + 1.6, 1],
		[-r - 1.6, -1],
		[r + 1.6, -1]
	] as const) {
		const over = ceilingAt(tent, look, x) - 1.7;
		stock.put(loud, at(x, over, band.z + z * (r + 1), z > 0 ? 0 : Math.PI));
	}
}
