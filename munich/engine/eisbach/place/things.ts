// The few things that lie about, each looked at closely: boards on a trunk and in the leaves, a
// towel over the fence, shoes in a row on the kerb, a bag, a bicycle at the parapet, a sign with a
// lifebelt. No names on any of them.
import { landAt, ZERO } from '../plan';
import { onBridge } from './bridge';
import { Dice, type V3 } from './dice';
import { type Paint, type Put, type Solid, stand } from './solid';

/** A surfboard lying with its deck up, nose to +x: outline and rocker of a shortboard. */
export function board(c: Solid, put: Put, long: number, tint: number, stripe: number): void {
	const n = 14;
	const rows = Array.from({ length: n + 1 }, (_, i) => {
		const t = i / n;
		const wide = 0.25 * Math.max(Math.sin(Math.PI * Math.min(t * 0.9 + 0.13, 1)), 0) ** 0.62;
		const lift = 0.13 * Math.max(t - 0.62, 0) ** 1.6 * 3.2 + 0.05 * Math.max(0.2 - t, 0);
		return { x: (t - 0.5) * long, w: Math.max(wide, 0.012), y: lift };
	});
	const skin: Paint = { stuff: 'gloss', tint };
	const across = [-1, -0.86, -0.4, 0, 0.4, 0.86, 1];
	const high = (v: number) => 0.062 * (1 - Math.abs(v) ** 3);
	for (const up of [1, -1]) {
		c.next();
		const at = rows.map(({ x, w, y }) =>
			across.map((v) => {
				const h = up > 0 ? high(v) : 0.012 * Math.abs(v) ** 2;
				const normal = put([0, 0, 0]).map((o, k) => put([0, up, v * 0.6])[k]! - o) as V3;
				const l = Math.hypot(...normal);
				return c.corner(
					{
						at: put([x, y + h, v * w]),
						normal: normal.map((q) => q / l) as V3,
						grain: [x, v * w]
					},
					Math.abs(v) > 0.9 || Math.abs(x + long * 0.2) < long * 0.045
						? { stuff: 'gloss', tint: stripe }
						: skin
				);
			})
		);
		for (let i = 1; i <= n; i++)
			for (let k = 1; k < across.length; k++) {
				const [a, b, d, e] = [at[i - 1]![k - 1]!, at[i]![k - 1]!, at[i]![k]!, at[i - 1]![k]!];
				if (up > 0) c.face(e, d, b, a);
				else c.face(a, b, d, e);
			}
	}
}

/** Turns a lying thing so that it stands on its tail and leans back against something. */
const leaning = (foot: V3, turn: number, long: number, back: number): Put => {
	const frame = stand(foot, turn);
	const [c, s] = [Math.cos(back), Math.sin(back)];
	return ([x, y, z]) => {
		const [up, off] = [x + long / 2, y];
		return frame([z, up * c - off * s, up * s + off * c]);
	};
};

/** Cloth hung over a rail: two falls with folds, longer on one side. */
function towel(c: Solid, at: V3, turn: number, tint: number): void {
	const put = stand(at, turn);
	const n = 12;
	const line = [-0.62, -0.45, -0.25, -0.08, 0, 0.08, 0.2, 0.34];
	const row = line.map((d) =>
		Array.from({ length: n + 1 }, (_, i): V3 => {
			const x = (i / n - 0.5) * 0.72;
			const fold = Math.sin(i * 1.9) * 0.028 * Math.min(Math.abs(d) * 4, 1);
			return put([x * (1 - 0.12 * Math.abs(d)), -Math.abs(d), Math.sign(d) * 0.022 + fold]);
		})
	);
	for (const back of [false, true])
		for (let k = 1; k < row.length; k++)
			for (let i = 1; i <= n; i++) {
				const [a, b] = [row[k - 1]![i - 1]!, row[k - 1]![i]!];
				const [d, e] = [row[k]![i]!, row[k]![i - 1]!];
				const paint: Paint = { stuff: 'plain', tint: k % 3 ? tint : 0x8d8a80 };
				if (back) c.quad(b, a, e, d, paint);
				else c.quad(a, b, d, e, paint);
			}
}

function shoe(c: Solid, put: Put, tint: number): void {
	c.box(put, [0.1, 0.028, 0.29], { stuff: 'plain', tint: 0xb9b4a6 }, 0.012);
	c.box(
		(p) => put([p[0], p[1] + 0.028, p[2] - 0.02]),
		[0.092, 0.05, 0.25],
		{ stuff: 'plain', tint },
		0.025
	);
	c.box(
		(p) => put([p[0], p[1] + 0.07, p[2] + 0.075]),
		[0.082, 0.05, 0.12],
		{ stuff: 'plain', tint },
		0.025
	);
}

function shoes(c: Solid, at: [number, number], n: number, turn: number, seed: number): void {
	const dice = new Dice(seed);
	const tints = [0x26282c, 0x7b2f27, 0xa9a598, 0x2e4256, 0x3d3a35, 0x8c8a86];
	for (let i = 0; i < n * 2; i++) {
		const along = Math.floor(i / 2) * 0.34 + (i % 2) * 0.125 + dice.swing() * 0.02;
		const [x, z] = [at[0] + Math.sin(turn) * along, at[1] + Math.cos(turn) * along];
		const frame = stand([x, landAt(x, z) + 0.004, z], 1.5 + turn + dice.swing() * 0.25);
		shoe(c, frame, tints[Math.floor(i / 2) % tints.length]!);
	}
}

function bag(c: Solid, [x, z]: [number, number], turn: number, tint: number): void {
	const y = landAt(x, z);
	const cloth: Paint = { stuff: 'plain', tint };
	c.box(stand([x, y, z], turn, 0.16), [0.32, 0.46, 0.19], cloth, 0.07);
	c.box(
		stand([x + Math.sin(turn) * 0.12, y + 0.04, z - Math.cos(turn) * 0.12], turn, 0.16),
		[0.24, 0.22, 0.08],
		{ stuff: 'plain', tint: 0x1f2023 },
		0.03
	);
}

/** A wheel as a ring of short bars, with spokes; the axle along z. */
function wheel(c: Solid, put: Put, r: number): void {
	const at = (a: number, k: number): V3 => put([Math.cos(a) * k, r + Math.sin(a) * k, 0]);
	const [black, bright]: [Paint, Paint] = [
		{ stuff: 'plain', tint: 0x17171a },
		{ stuff: 'steel', tint: 0x9a9c9e }
	];
	const n = 22;
	for (let i = 0; i < n; i++) {
		const [a, b] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832];
		c.rod(at(a, r - 0.016), at(b, r - 0.016), 0.017, black, 5);
		if (i % 2) c.rod(at(a, 0.02), at(a, r - 0.03), 0.0016, bright, 3);
	}
	c.rod(put([0, r, -0.05]), put([0, r, 0.05]), 0.022, bright, 6);
}

/** An old town bicycle, front wheel to +x. */
export function bicycle(c: Solid, put: Put, tint: number): void {
	const r = 0.34;
	const steel: Paint = { stuff: 'steel', tint };
	const dull: Paint = { stuff: 'plain', tint: 0x1b1a19 };
	wheel(c, (p) => put([p[0] - 0.53, p[1], p[2]]), r);
	wheel(c, (p) => put([p[0] + 0.54, p[1], p[2]]), r);
	const [axle, crank, seat, head, low, fork]: V3[] = [
		[-0.53, r, 0],
		[-0.07, 0.29, 0],
		[-0.24, 0.84, 0],
		[0.33, 0.88, 0],
		[0.36, 0.72, 0],
		[0.54, r, 0]
	] as V3[];
	const bars: [V3, V3, number, Paint][] = [
		[crank!, seat!, 0.016, steel],
		[crank!, low!, 0.018, steel],
		[[-0.2, 0.74, 0], head!, 0.015, steel],
		[axle!, crank!, 0.01, steel],
		[axle!, [-0.2, 0.74, 0], 0.009, steel],
		[low!, fork!, 0.013, steel],
		[low!, [0.3, 1.02, 0], 0.015, steel],
		[seat!, [-0.27, 0.95, 0], 0.012, { stuff: 'steel', tint: 0x9a9c9e }],
		[[0.28, 1.04, -0.29], [0.28, 1.04, 0.29], 0.012, dull],
		[[0.28, 1.04, 0.29], [0.14, 1.03, 0.3], 0.015, dull],
		[[0.28, 1.04, -0.29], [0.14, 1.03, -0.3], 0.015, dull],
		[[-0.72, 0.72, 0], [-0.3, 0.74, 0], 0.02, dull]
	];
	for (const [a, b, thick, paint] of bars) c.rod(put(a), put(b), thick, paint, 6);
	c.box((p) => put([p[0] - 0.29, p[1] + 0.94, p[2]]), [0.26, 0.06, 0.15], dull, 0.025);
	c.turned(
		([x, y, z]) => put([crank![0] + x, crank![1] + z, 0.05 + y]),
		[
			[0.09, 0],
			[0.09, 0.006],
			[0, 0.006]
		],
		dull,
		12
	);
}

/** A white sign on a post, and the orange belt that hangs beside it at every wild water. */
function sign(c: Solid, x: number, z: number, turn: number): void {
	const y = landAt(x, z);
	const put = stand([x, y, z], turn);
	const white: Paint = { stuff: 'plain', tint: 0xcfd2d0 };
	c.rod(put([0, 0, 0]), put([0, 2.5, 0]), 0.032, white, 8);
	c.box((p) => put([p[0], 2.05 + p[1], p[2] + 0.045]), [0.44, 0.5, 0.02], white, 0.004);
	c.box(
		(p) => put([p[0], 2.3 + p[1], p[2] + 0.058]),
		[0.3, 0.16, 0.004],
		{ stuff: 'plain', tint: 0x27507a },
		0
	);
	for (let i = 0; i < 18; i++) {
		const [a, b] = [(i / 18) * 6.2832, ((i + 1) / 18) * 6.2832];
		const tint = i % 5 ? 0xc8481c : 0xdedbd2;
		const at = (w: number) => put([Math.cos(w) * 0.28, 1.15 + Math.sin(w) * 0.28, 0.1]);
		c.rod(at(a), at(b), 0.055, { stuff: 'plain', tint }, 7);
	}
}

export function things(c: Solid): void {
	// On the maple behind the deck, on the fence behind the queue, and one in the leaves.
	const at = (x: number, z: number, up = 0): V3 => [x, landAt(x, z) + up, z];
	board(c, leaning(at(901.75, -688.2), 1.2, 1.85, 0.26), 1.85, 0xd9d6cc, 0x2f6f8e);
	board(c, leaning(at(919.35, -690.6), -1.5, 1.8, 0.2), 1.8, 0xdeddd4, 0xb5402c);
	board(c, stand(at(900.9, -675.4, 0.05), 1.3, 0.1), 1.95, 0x3f86b8, 0x2d6f9f);
	towel(c, at(920.02, -694.6, 1.66), 1.48, 0x465058);
	shoes(c, [919.12, -689.6], 4, 0.1, 5);
	shoes(c, [902.45, -686.6], 3, 0.3, 8);
	bag(c, [919.5, -688.9], -1.4, 0x5a3b2a);
	bag(c, [902.1, -687.3], 1.1, 0x23352d);
	const lean = onBridge(16.6, 3.4, -0.78);
	bicycle(c, stand([lean[0], ZERO + 3.4, lean[2]], 0.316, 0.09), 0x2f4a3b);
	bicycle(c, stand(at(893.6, -681.6), 0.5, 0.04), 0x7a2420);
	sign(c, 900.6, -703.2, 1.9);
}
