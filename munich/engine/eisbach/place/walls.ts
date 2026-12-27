// What holds the stream: the stained concrete wall in the east with its split and its board fence,
// the kerbs worn round by a thousand wetsuits, the timber deck in the west where the queue stands,
// and the wire fence in front of the wood.
import { DECK, EAST, FENCE, INNER, landAt, PERCH, type P3, WALL, WEST, ZERO } from '../plan';
import { Dice, mix, type V3 } from './dice';
import { type Paint, type Solid, stand } from './solid';

const CONCRETE: Paint = { stuff: 'concrete', tint: 0x79745f };
const KERB: Paint = { stuff: 'kerb', tint: 0x625a44, wet: 0.8 };
const GREEN: Paint = { stuff: 'steel', tint: 0x24402f };
const RUST: Paint = { stuff: 'steel', tint: 0x86603f };

/** Points along a line of the plan, a short step apart, between two places along z. */
function pathOf(line: readonly P3[], from: number, to: number, step: number, y = 0): V3[] {
	const out: V3[] = [];
	line.slice(1).forEach(([x, z], i) => {
		const [px, pz] = line[i]!;
		const [a, b] = [Math.min(pz, from), Math.max(z, to)];
		if (a <= b) return;
		const n = Math.max(Math.ceil((a - b) / step), 1);
		for (let k = out.length ? 1 : 0; k <= n; k++) {
			const at = mix(a, b, k / n);
			out.push([px + ((x - px) * (pz - at)) / (pz - z), ZERO + y, at]);
		}
	});
	return out;
}

/** Kerb from its wet foot over the worn edge to the ground behind. */
const kerbOutline = (top: number, wide: number): [number, number][] => [
	[0.02, -1.5],
	[0.02, top - 0.16],
	[0, top - 0.09],
	[-0.03, top - 0.03],
	[-0.09, top],
	[-wide + 0.04, top + 0.005],
	[-wide, top - 0.03],
	[-wide - 0.02, top - 0.3]
];

function kerbs(c: Solid): void {
	const east = pathOf(EAST.slice(2), -679.6, -730, 0.45).reverse();
	c.sweep(kerbOutline(0.45, 0.42), east, KERB, 0.022);
	// Below the wall's corner the bank begins with a step of concrete.
	c.box(stand([918.25, ZERO - 1.5, -679.75], 0), [1.1, 1.93, 0.9], KERB, 0.04);
	c.sweep(kerbOutline(0.45, 0.36), pathOf(WEST.slice(1), -688, -730, 0.45), KERB, 0.022);
	c.sweep(kerbOutline(0.45, 0.34), pathOf(INNER, -671, -688, 0.45), KERB, 0.02);
}

/** The wall in the east: one tall face that turns the corner at its end and runs back into the bank,
 * and in front of its lower half a thicker foot, which stops short with a black slot (may14). */
function eastWall(c: Solid): void {
	const gap = -678.35;
	const xAt = (z: number) => EAST[0]![0] + ((EAST[1]![0] - EAST[0]![0]) * (EAST[0]![1] - z)) / 13.2;
	const face: [number, number][] = [
		[-0.13, -1.6],
		[-0.13, 1.2],
		[-0.14, 2.52],
		[-0.05, 2.56],
		[-0.05, 2.68],
		[-0.08, WALL.top],
		[-0.6, WALL.top + 0.01]
	];
	const long = pathOf(EAST, -666.2, WALL.end, 0.5);
	const corner: V3 = [EAST[1]![0], ZERO, WALL.end];
	const [bx, bz] = WALL.back;
	const back = Array.from({ length: 8 }, (_, i): V3 => {
		const t = (i + 1) / 8;
		return [mix(corner[0], bx, t), ZERO, mix(corner[2], bz, t)];
	});
	c.sweep(face, [...long, ...back].reverse(), CONCRETE, 0.014);
	const foot = long.filter((p) => p[2] > gap + 0.1);
	foot.push([xAt(gap), ZERO, gap]);
	c.sweep(
		[
			[0.02, -1.6],
			[0.02, WALL.step - 0.05],
			[-0.01, WALL.step],
			[-0.2, WALL.step + 0.025]
		],
		foot.reverse(),
		CONCRETE,
		0.013
	);
	const dark: Paint = { ...CONCRETE, tint: 0x2a2820, light: 0 };
	c.box(stand([xAt(gap) + 0.12, ZERO - 1.5, gap - 0.05], 0), [0.04, 2.84, 0.11], dark, 0);
	c.box(stand([xAt(gap) + 0.09, ZERO - 1.5, gap + 0.01], 0), [0.2, 2.78, 0.03], dark, 0);
}

/** Upright split boards between steel posts (2014). Seen from the bridge they stand on the wall; but
 * in 2022 somebody took a picture from the wall's end, so they must stand some metres behind it. */
function boardFence(c: Solid): void {
	const dice = new Dice(12);
	const line: V3[] = [
		[921.72, 0, -683.6],
		[921.62, 0, -668.2]
	];
	line.slice(1).forEach((b, i) => {
		const a = line[i]!;
		const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
		const turn = Math.atan2(b[2] - a[2], b[0] - a[0]);
		const put = (t: number, up: number, off: number) =>
			stand(
				[
					mix(a[0], b[0], t) - Math.sin(turn) * off,
					ZERO + up,
					mix(a[2], b[2], t) + Math.cos(turn) * off
				],
				turn,
				0
			);
		// Farther off than the wall it stands higher, to be seen in the same place.
		const top = WALL.fence + 0.12;
		const footAt = (t: number) =>
			Math.min(landAt(mix(a[0], b[0], t), mix(a[2], b[2], t)) - ZERO + 0.06, WALL.top + 0.1);
		const n = Math.round(long / 0.104);
		for (let k = 0; k < n; k++) {
			if (dice.next() < 0.015) continue;
			const tone = dice.pick([0x8a7355, 0x96805f, 0x7a654a, 0xa28a68]);
			const foot = footAt((k + 0.5) / n);
			const high = top - foot + dice.swing() * 0.035;
			const base = stand([0, 0, 0], 0, 0);
			const frame = put((k + 0.5) / n, foot, 0.02 * dice.swing());
			const tilt = dice.swing() * 0.012;
			c.box(
				(p) => frame([base(p)[0] + p[1] * tilt, p[1], p[2]]),
				[0.099 * (0.84 + 0.18 * dice.next()), high, 0.018],
				{ stuff: 'lath', tint: tone },
				0.004
			);
		}
		const bar = (up: number, paint: Paint, thick: number, off: number) =>
			c.rod(put(0, up, off)([0, 0, 0]), put(1, up, off)([0, 0, 0]), thick, paint);
		// The rails run on the side one sees from the water.
		bar(WALL.top + 0.22, RUST, 0.034, 0.06);
		bar(WALL.top + 1.62, RUST, 0.034, 0.06);
		const posts = Math.max(Math.round(long / 2.3), 1);
		for (let k = 0; k <= posts; k++) {
			const p = put(k / posts, footAt(k / posts) - 0.2, 0.1)([0, 0, 0]);
			c.rod(p, [p[0], ZERO + top + 0.15, p[2]], 0.032, GREEN, 7);
		}
		c.rod(
			put(0, WALL.fence + 0.12, 0.1)([0, 0, 0]),
			put(1, WALL.fence + 0.16, 0.1)([0, 0, 0]),
			0.004,
			GREEN,
			3
		);
	});
	const [x, , z] = line[0]!;
	c.rod(
		[x - 0.1, ZERO + 1.3, z - 0.1],
		[x - 0.04, ZERO + WALL.fence + 0.24, z - 0.06],
		0.045,
		RUST,
		8
	);
}

/** Posts and strands of the fence behind the queue; its mesh hangs in the leaves' picture. */
function wireFence(c: Solid): void {
	FENCE.slice(1).forEach(([bx, bz], i) => {
		const [ax, az] = FENCE[i]!;
		const n = Math.max(Math.round(Math.hypot(bx - ax, bz - az) / 2.2), 1);
		let last: V3 | undefined;
		for (let k = 0; k <= n; k++) {
			const [x, z] = [mix(ax, bx, k / n), mix(az, bz, k / n)];
			const y = landAt(x, z);
			const head: V3 = [x, y + 1.72, z];
			if (k || !i) c.rod([x, y - 0.2, z], head, 0.027, GREEN, 6);
			if (last)
				for (const down of [0.04, 0.85, 1.62])
					c.rod([last[0], last[1] - down, last[2]], [x, head[1] - down, z], 0.003, GREEN, 3);
			last = head;
		}
	});
}

const WOOD: Paint = { stuff: 'timber', tint: 0x4b332a, wet: 1 };

/** Long beams beside the stream, and boards on them where the queue stands. */
function deck(c: Solid): void {
	const dice = new Dice(31);
	const river = pathOf(WEST, DECK.beams, DECK.to, 0.7);
	const [first, last] = [river[0]!, river.at(-1)!];
	const turn = Math.atan2(last[2] - first[2], last[0] - first[0]);
	const long = Math.hypot(last[0] - first[0], last[2] - first[2]);
	/** `t` metres down the stream, `off` metres from the river's edge to the land. */
	const at = (t: number, off: number, up: number) =>
		stand(
			[
				first[0] + Math.cos(turn) * t + Math.sin(turn) * off,
				ZERO + up,
				first[2] + Math.sin(turn) * t - Math.cos(turn) * off
			],
			turn + dice.swing() * 0.004
		);
	// Two beams, one on the other, in lengths that do not quite meet.
	for (const [up, off, high, shift] of [
		[-1.2, 0.16, 1.32, 0],
		[0.12, 0.13, 0.2, 1.1],
		[0.325, 0.15, 0.2, 0.2]
	] as const)
		for (let t = shift; t < long; t += 3.42) {
			const piece = Math.min(3.4, long - t);
			const tone = dice.pick([0x4b332a, 0x3f2c24, 0x573c30]);
			c.box(
				at(t + piece / 2, off + dice.swing() * 0.012, up),
				[piece, high, 0.3],
				{ ...WOOD, tint: tone },
				0.025
			);
		}
	const start = Math.abs(DECK.from - DECK.beams);
	const boards = 7;
	for (let i = 0; i < boards; i++) {
		const wide = DECK.wide / boards;
		const cut = dice.next() * 0.14;
		const tone = dice.pick([0x553a30, 0x49322a, 0x5e4336, 0x412d26]);
		const up = DECK.top - 0.055 + dice.swing() * 0.007;
		c.box(
			at((start + long) / 2 + cut / 2, wide * (i + 0.5), up),
			[long - start - cut, 0.055, wide - 0.014],
			{ ...WOOD, tint: tone },
			0.012
		);
	}
	for (const t of [start + 0.15, (start + long) / 2, long - 0.3])
		c.box(at(t, DECK.wide / 2, 0), [0.16, 0.54, DECK.wide - 0.05], WOOD, 0.02);
	// A lid on the deck's upper end, a loose board on the beams, and the steel straps.
	c.box(at(start + 0.75, 0.95, DECK.top), [1.35, 0.09, 1.1], { ...WOOD, tint: 0x4f2f28 }, 0.015);
	c.box(at(4.1, 0.24, 0.53), [1.5, 0.035, 0.17], { ...WOOD, tint: 0x9a6b45, wet: 0.3 }, 0.006);
	c.box(at(3.2, 0.34, 0.53), [1.1, 0.03, 0.14], { ...WOOD, tint: 0x6d5038, wet: 0.5 }, 0.006);
	for (let t = 1.2; t < long; t += 1.45)
		c.box(at(t, -0.005, 0.16), [0.07, 0.36, 0.03], { stuff: 'steel', tint: 0x67614f }, 0.004);
	c.box(at(7.2, 0.1, 0.52), [0.07, 0.22, 0.07], { stuff: 'steel', tint: 0xa9a89c }, 0.02);
}

/** The seat beside the bridge: a low wing of its masonry, on whose worn top people sit, and that
 * steps down into the shallows at its end. Whether it stood like this no photograph shows. */
function perch(c: Solid): void {
	const [[ax, az], [bx, bz]] = [PERCH.from, PERCH.to];
	const turn = Math.atan2(bz - az, bx - ax);
	const long = Math.hypot(bx - ax, bz - az);
	const block = (t: number, piece: number, top: number, wide: number, paint: Paint) =>
		c.box(
			stand([ax + Math.cos(turn) * t, ZERO + top - piece, az + Math.sin(turn) * t], turn),
			[wide, piece, 0.44],
			paint,
			0.045
		);
	const stone: Paint = { stuff: 'stone', tint: 0x5d533f };
	const cap: Paint = { stuff: 'stone', tint: 0x625842 };
	block(long / 2 - 0.7, PERCH.top + 0.4, PERCH.top - 0.16, long + 1.4, stone);
	for (let i = 0; i < 5; i++) {
		const wide = (long + 1.45) / 5;
		block(wide * (i + 0.5) - 1.42, 0.17, PERCH.top - 0.004 * (i % 2), wide - 0.012, cap);
	}
	block(long + 0.32, 1.5, 1.02, 0.62, stone);
	block(long + 0.86, 1.2, 0.62, 0.5, stone);
}

export function walls(c: Solid): void {
	kerbs(c);
	eastWall(c);
	boardFence(c);
	wireFence(c);
	deck(c);
	perch(c);
}
