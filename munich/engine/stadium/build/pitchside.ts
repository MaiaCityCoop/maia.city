// Round the grass: boards of firms nobody knows, the shelters of both benches, corner flags, the
// tunnel the teams come out of, small things that lie about beside a pitch on a match day.
import type { Pt } from '../../../city/geo';
import { PITCH } from '../plan/frame';
import { PITCHSIDE } from '../plan/ground';
import { SHIRTS } from '../plan/things';
import type { Form, V3 } from './form';
import { cardOf, FIRMS } from './print';
import { boardLines } from './solid';

/** Boards of seven metres and a bit, each on two props, none quite in line with the next. */
export function boards(f: Form): void {
	const { high, thick } = PITCHSIDE.boards;
	let n = 0;
	for (const [from, to] of boardLines()) {
		const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
		const long = Math.hypot(dx, dz);
		const many = Math.round(long / 7.1);
		const [ux, uz] = [dx / long, dz / long];
		// The printed side looks at the pitch, and so at the stands across it.
		const [mx, mz] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
		const inward = -uz * -mx + ux * -mz > 0 ? 1 : -1;
		const [nx, nz] = [-uz * inward, ux * inward];
		for (let i = 0; i < many; i++, n++) {
			const jog = 0.05 * Math.sin(n * 12.9);
			const at = (u: number, y: number, o: number): V3 => {
				const d = (long * i) / many + 0.05 + u * (long / many - 0.1);
				return [from[0] + ux * d + nx * (o + jog), y, from[1] + uz * d + nz * (o + jog)];
			};
			const t = thick / 2;
			const face = [at(0, 0.06, t), at(1, 0.06, t), at(1, high, t), at(0, high, t)] as const;
			const [a, b, c, d] = inward > 0 ? face : ([face[1], face[0], face[3], face[2]] as const);
			f.of('print', 0xffffff, 0.45, 0.05);
			f.quad(a, b, c, d, cardOf(FIRMS[(n * 5 + 3) % FIRMS.length]!));
			f.of('zinc', 0x8b9194, 0.5);
			const [e, g] = [at(0, 0.06, -t), at(1, 0.06, -t)];
			const [h, k] = [at(1, high, -t), at(0, high, -t)];
			if (inward > 0) f.quad(g, e, k, h);
			else f.quad(e, g, h, k);
			f.both(at(0, high, t), at(1, high, t), h, k);
			for (const u of [0.14, 0.86])
				f.bar(at(u, 0.02, -0.55), at(u, high * 0.8, -t), [ux, 0, uz], 0.04, 0.04);
		}
	}
}

/** Fourteen seats under a bent roof of clear plastic. */
export function benches(f: Form, veil: Form): void {
	const { bench } = PITCHSIDE;
	for (const { team, x, z, long, seats } of PITCHSIDE.benches) {
		const colour = team === 'home' ? SHIRTS.home.shirt : 0x9c2a30;
		const [a, b] = [x - long / 2, x + long / 2];
		const side: Pt[] = [
			[bench.deep / 2, 0],
			[bench.deep / 2, 1.35],
			[bench.deep / 2 - 0.22, 1.82],
			[bench.deep / 2 - 0.6, bench.high],
			[-bench.deep / 2, bench.high + 0.02]
		];
		f.of('paint', 0x8f9599, 0.6);
		f.box([a, 0, z - bench.deep / 2], [b, 0.12, z + bench.deep / 2], 'b');
		f.of('steel', colour, 0.45, 0.6);
		for (let i = 0; i <= 4; i++) {
			const u = a + (long * i) / 4;
			f.rod(
				side.map(([o, y]) => [u, y, z + o] as V3),
				0.03,
				6
			);
		}
		for (const [o, y] of side)
			f.rod(
				[
					[a, y, z + o],
					[b, y, z + o]
				],
				0.02,
				5
			);
		// Its lower back is a printed board, the rest one looks through.
		f.of('steel', colour, 0.5, 0.35);
		f.both(
			[a, 0.1, z + bench.deep / 2 - 0.01],
			[b, 0.1, z + bench.deep / 2 - 0.01],
			[b, 0.95, z + bench.deep / 2 - 0.01],
			[a, 0.95, z + bench.deep / 2 - 0.01]
		);
		veil.of('glass', 0xcfd8dc, 0.15, 0);
		for (let i = 1; i < side.length; i++) {
			const [[o, y], [p, h]] = [side[i - 1]!, side[i]!];
			veil.quad(
				[a, Math.max(y, 0.95), z + o],
				[b, Math.max(y, 0.95), z + o],
				[b, h, z + p],
				[a, h, z + p]
			);
		}
		for (let i = 0; i < seats; i++) {
			const u = a + (long * (i + 0.5)) / seats;
			f.of('paint', colour, 0.5);
			f.box([u - 0.23, 0.44, z - 0.12], [u + 0.23, 0.5, z + 0.34], '');
			f.bar([u, 0.5, z + 0.36], [u, 1.02, z + 0.44], [1, 0, 0], 0.46, 0.05);
		}
		// Crates of bottles and a bag beside the bench.
		f.of('paint', team === 'home' ? 0x2b5e93 : 0x8c1d22, 0.6);
		f.box([b + 0.3, 0, z], [b + 0.7, 0.3, z + 0.3], 'b');
		f.of('paint', 0x23272b, 0.8);
		f.box([a - 0.95, 0, z + 0.05], [a - 0.35, 0.32, z + 0.38], 'b');
	}
}

export function cornerFlags(f: Form): void {
	for (const sx of [-1, 1])
		for (const sz of [-1, 1]) {
			const [x, z] = [(sx * PITCH.long) / 2, (sz * PITCH.wide) / 2];
			f.of('paint', 0xf1c62c, 0.5);
			f.rod(
				[
					[x, 0, z],
					[x, PITCH.flag, z]
				],
				0.018,
				6
			);
			cloth(f, [x + 0.02, PITCH.flag, z], 0.42, 0.32, [0xd8322c], 3);
		}
}

/** A flag that hangs from its upper corner and blows along x: stripes from top to bottom. */
export function cloth(
	f: Form,
	[x, y, z]: V3,
	long: number,
	high: number,
	stripes: readonly number[],
	n = 8
): void {
	const across = stripes.length;
	for (let k = 0; k < across; k++)
		for (let i = 0; i < n; i++) {
			const [u, v] = [i / n, (i + 1) / n];
			const [a, b] = [y - (high * (k + 1)) / across, y - (high * k) / across];
			f.of('cloth', stripes[k]!, 0.85, 0);
			// Every corner blows by its own distance from the pole: told as a sheet of its own.
			f.sway(
				[x + u * long, a, z],
				[x + v * long, a, z],
				[x + v * long, b, z],
				[x + u * long, b, z],
				u * long,
				v * long
			);
		}
}

/** The way out from under the main stand: a hood of canvas on hoops, white and light blue. */
export function tunnel(f: Form): void {
	const { x, z, wide, high, out } = PITCHSIDE.tunnel;
	const arch = (t: number): [number, number] => {
		const a = Math.PI * t;
		return [(-Math.cos(a) * wide) / 2, Math.min(1.15 + Math.sin(a) * (high - 1.15), high)];
	};
	const n = 10;
	const from = z + 1.2;
	for (let k = 0; k < 6; k++) {
		const [c, d] = [from - (out * k) / 6, from - (out * (k + 1)) / 6];
		f.of('paint', k % 2 ? 0xe4e8ea : SHIRTS.home.shirt, 0.7);
		const ring: [number, number][] = [
			[-wide / 2, 0],
			...Array.from({ length: n + 1 }, (_, i) => arch(i / n)),
			[wide / 2, 0]
		];
		for (let i = 1; i < ring.length; i++) {
			const [[a, p], [b, q]] = [ring[i - 1]!, ring[i]!];
			f.both([x + a, p, c], [x + a, p, d], [x + b, q, d], [x + b, q, c]);
		}
	}
	f.of('paint', 0x0d0f10, 0.95);
	f.quad(
		[x + wide / 2, 0, from - 0.02],
		[x - wide / 2, 0, from - 0.02],
		[x - wide / 2, high, from - 0.02],
		[x + wide / 2, high, from - 0.02]
	);
	f.of('paint', 0x2f5f3c, 0.95);
	f.box([x - 1.1, 0, from - out - 3], [x + 1.1, 0.03, from], 'b');
}
