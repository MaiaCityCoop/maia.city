// The things of the walk along the Isar, for both ends of it. Make a list of Thing, give it to
// `new Things(list)`, add its object to your part and call update(frame): that is all. Whatever is
// `brought` comes and goes with the sun. Steps, rows of stone and railings are laid by the helpers.
//
//   const things = new Things([
//     { kind: 'bench', x, y: height(x, z), z, turn },
//     { kind: 'bike', x, y: height(x, z), z, turn, lean: 0.16, tint: CLOTHS[3] },
//     ...flight([x0, y0, z0], [x1, y1, z1], 4),
//     ...fence([[x, z], [x, z]], height)
//   ]);
import type { HeightAt } from '../../../city/height';
import type { V3 } from './form';
import type { Thing } from './kinds';

export { fullness } from './air';
export { Things } from './field';
export { coat, Form } from './form';
export { KINDS, type KindName, type Thing } from './kinds';

/** Blankets, towels, frames and bags. */
export const CLOTHS = [
	0xa63a32, 0x2f5f8a, 0xc9962f, 0x3f6b4a, 0x7a3f6b, 0xd9d2c0, 0x2d3440, 0xc96f3f, 0x5a93a8, 0x8a8f3f
] as const;
/** Limestone: rows of it are never of one grey. */
const STONES = [0xffffff, 0xe6ded0, 0xd8d6d2, 0xf4eedd, 0xcfc8ba] as const;

const RISE = 0.17;

/**
 * Stone steps from the foot to the head, `wide` metres across. The treads are blocks with their
 * tops at even heights; the lowest may lie under water.
 */
export function flight(foot: V3, head: V3, wide: number): Thing[] {
	const [dx, dz] = [head[0] - foot[0], head[2] - foot[2]];
	const run = Math.hypot(dx, dz) || 1;
	const n = Math.max(Math.round((head[1] - foot[1]) / RISE), 1);
	// A block looks across the flight, so that its long side is the edge one treads over.
	const turn = Math.atan2(-dx, -dz);
	const [sx, sz] = [dz / run, -dx / run];
	const parts = Math.max(Math.round(wide / 1.2), 1);
	const out: Thing[] = [];
	for (let i = 1; i <= n; i++) {
		const t = (i - 0.5) / n;
		for (let k = 0; k < parts; k++) {
			const off = ((k + 0.5) / parts - 0.5) * wide;
			out.push({
				kind: 'block',
				...{ x: foot[0] + dx * t + sx * off, z: foot[2] + dz * t + sz * off },
				...{ y: foot[1] + ((head[1] - foot[1]) * i) / n, turn, wide: wide / parts },
				size: Math.max(run / n / 0.4, 1),
				tint: STONES[(i * 7 + k * 3) % STONES.length]!
			});
		}
	}
	// A step deeper than its block is wide too: take the size out of the width again.
	return out.map((t) => ({ ...t, wide: t.wide! / t.size! }));
}

/** Blocks in a line along the ground, as one sits on them: `over` metres above it. */
export function sill(
	line: readonly (readonly [number, number])[],
	height: HeightAt,
	over = 0.38
): Thing[] {
	const out: Thing[] = [];
	walk(line, 1.22, (x, z, turn, i) =>
		out.push({
			...{ kind: 'block', x, z, y: height(x, z) + over, turn, wide: 1.17 },
			...{ size: 1 + 0.12 * ((i * 0.37) % 1), tint: STONES[(i * 5) % STONES.length]! }
		})
	);
	return out;
}

/** Railing along a line, post after post. */
export function fence(line: readonly (readonly [number, number])[], height: HeightAt): Thing[] {
	const out: Thing[] = [];
	walk(line, 2, (x, z, turn) => out.push({ kind: 'railing', x, z, y: height(x, z), turn }));
	return out;
}

/** Calls for every whole `step` of a line with its middle and the turn that lays x along it. */
function walk(
	line: readonly (readonly [number, number])[],
	step: number,
	each: (x: number, z: number, turn: number, i: number) => void
): void {
	let i = 0;
	let rest = step / 2;
	for (let k = 1; k < line.length; k++) {
		const [a, b] = [line[k - 1]!, line[k]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
		for (; rest <= long; rest += step)
			each(a[0] + ((b[0] - a[0]) * rest) / long, a[1] + ((b[1] - a[1]) * rest) / long, turn, i++);
		rest -= long;
	}
}
