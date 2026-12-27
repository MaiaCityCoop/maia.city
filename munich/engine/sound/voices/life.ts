// Things that people and boats touch: a mug against a mug, a plate, a chair, wood on wood, a rope.
import type { Heard } from '../rows';
import type { Pen, Tools } from '../tools';
import type { Birds } from './birds';
import type { WaterSounds } from './water';

/** What stands on a table, and the chairs around it. */
export function tables(k: Tools) {
	const { chance, due, clear, ping, puff, ink } = k;
	/** A litre mug is thick: it clacks more than it rings, and less the fuller it is. */
	const mugs = (seed: number) => {
		const full = chance(seed, 201);
		for (const [i, side] of [0, 1].entries()) {
			const base = (1720 - 480 * full) * (0.9 + 0.2 * chance(seed + side, 202));
			for (const [part, long, h] of [
				[1, 0.045, 0.5],
				[1.63, 0.05, 0.4],
				[2.57, 0.032, 0.35],
				[3.9, 0.018, 0.25]
			] as const)
				ping(
					base * part,
					long * (1.1 - 0.5 * full),
					h * (0.4 + 0.7 * chance(seed + i, part)),
					side * 0.0004
				);
		}
		ping(410, 0.008, 0.25);
		puff([2500, 9000], 0.0003, 0.0012, 0.25, seed);
	};
	const setDown = (seed: number) => {
		ping(165 + 60 * chance(seed, 203), 0.022, 0.7);
		ping(390 + 80 * chance(seed, 204), 0.013, 0.45);
		ping(1450 + 400 * chance(seed, 205), 0.012, 0.16);
	};
	const cutlery = (seed: number) => {
		const plate = 2500 + 700 * chance(seed, 206);
		const taps = 1 + Math.floor(chance(seed, 207) * 3.5);
		for (let i = 0; i < taps; i++) {
			const when = i * (0.11 + 0.17 * chance(seed + i, 208));
			const h = 0.3 * (0.4 + chance(seed + i, 209));
			for (const [part, long] of [
				[1, 0.035],
				[1.87, 0.028],
				[2.93, 0.016]
			] as const)
				ping(plate * part, long, h / part ** 0.5, when);
			ping(5200 + 1500 * chance(seed, 210), 0.022, h * 0.6, when + 0.001);
		}
	};
	const chair = (seed: number) => {
		const lasts = 0.16 + 0.25 * chance(seed, 211);
		// Legs that stick and slip over gravel or stone.
		for (let when = 0, i = 0; when < lasts; i++) {
			ping(310 + 140 * chance(seed, 212), 0.01, 0.16 * chance(seed + i, 213), when);
			puff([700, 4800], 0.001, 0.005, 0.07 * chance(seed + i, 214), seed + i, when);
			when += 0.008 + 0.009 * chance(seed + i, 215);
		}
	};
	/** `p[0]`: tables around. */
	const table = (pen: Pen, at: number, n: number, p: Float32Array, id: number, height: number) =>
		due(at, n, 0.16, 5, id, (i, moment) => {
			if (chance(i, 216) > p[0]! / 14) return;
			const [what, seed] = [chance(i, 217), i * 29 + id];
			clear();
			if (what < 0.22) mugs(seed);
			else if (what < 0.52) setDown(seed);
			else if (what < 0.92) cutlery(seed);
			else chair(seed);
			ink(pen, moment, height * 0.8 * (0.25 + chance(i, 218) ** 1.7));
		});
	return { atTable: table };
}

/** Boats that lie at their posts. */
export function posts(k: Tools) {
	const { chance, due, clear, ping, ink } = k;
	const knocks = (seed: number, id: number) => {
		const hollow = 0.82 + 0.4 * chance(id, 221);
		const times = chance(seed, 222) < 0.35 ? 2 : 1;
		for (let i = 0; i < times; i++) {
			const when = i * (0.13 + 0.2 * chance(seed, 223));
			const h = (0.4 + 0.6 * chance(seed + i, 224)) * (i ? 0.55 : 1);
			for (const [hz, long, g] of [
				[88, 0.055, 0.55],
				[171, 0.045, 0.7],
				[297, 0.03, 0.55],
				[512, 0.018, 0.4],
				[905, 0.009, 0.3],
				[1650, 0.004, 0.15]
			] as const)
				ping(hz * hollow * (0.97 + 0.06 * chance(seed + i, hz)), long, 0.6 * g * h, when);
		}
	};
	const rope = (seed: number) => {
		const lasts = 0.35 + 0.7 * chance(seed, 225);
		const tight = 640 + 380 * chance(seed, 226);
		for (let when = 0, i = 0; when < lasts; i++) {
			const u = when / lasts;
			ping(
				tight * (1 + 0.25 * u),
				0.0045,
				0.1 * Math.sin(Math.PI * u) * (0.4 + chance(seed + i, 227)),
				when
			);
			ping(tight * 2.3, 0.002, 0.05 * Math.sin(Math.PI * u), when);
			when += (0.017 + 0.022 * chance(seed + i, 228)) * (1.2 - 0.6 * u);
		}
	};
	/** Boats at their posts. `p[0]`: how restless the water is. */
	const wood = (pen: Pen, at: number, n: number, p: Float32Array, id: number, height: number) =>
		due(at, n, 2.3, 1.1, id, (i, moment) => {
			const seed = i * 23 + id;
			if (chance(seed, 229) > 0.35 + 0.6 * p[0]!) return;
			clear();
			if (chance(seed, 230) < 0.3) rope(seed);
			else knocks(seed, id);
			ink(pen, moment, height * (0.3 + 0.7 * chance(seed, 231)));
		});
	return { atPosts: wood };
}

export function life(
	k: Tools & Birds & WaterSounds & ReturnType<typeof tables> & ReturnType<typeof posts>
) {
	const { birds, water, atTable, atPosts } = k;
	const call = (
		kind: Heard,
		pen: Pen,
		[at, n]: readonly [number, number, number],
		p: Float32Array,
		id: number,
		height: number
	) => {
		if (kind === 'lap' || kind === 'drip') water[kind](pen, at, n, p, id, height);
		else if (kind === 'table') atTable(pen, at, n, p, id, height);
		else if (kind === 'wood') atPosts(pen, at, n, p, id, height);
		else birds.cry(kind as Parameters<typeof birds.cry>[0], pen, at, n, p, id, height);
	};
	return { life: { call } };
}
export type Life = ReturnType<typeof life>;
