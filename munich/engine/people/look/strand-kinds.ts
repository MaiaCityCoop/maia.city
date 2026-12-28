// How the kinds of locks are put together, and the locks and the ground painted out of hairs.
import type { Lock } from '../measured/hair-locks';
import { chance } from '../random';
import { draw, type Hair, mix, type Sheet, soft } from './strand-sheet';

/** How one kind of lock is put together. */
export type Kind = {
	hairs: number;
	/** Bunches the hairs keep to, and how much closer each bunch gets towards its tip, 0 to 1. */
	bunches: number;
	close: number;
	/** The shortest hair and the longest, as shares of the lock, and how many of them are short. */
	short: number;
	long: number;
	bias: number;
	/** How much of the width it fills, and how far a bunch wanders from side to side. */
	fills: number;
	wanders: number;
	/** Bows along its length, and how wide they swing. */
	bows?: number;
	swing?: number;
	/** Long hair lies close: hardly any shade between its bunches. */
	calm?: boolean;
	/** Over how much of the lock its hairs begin. */
	starts?: number;
	/** How much shorter hair is at the sides of the lock than in its middle, 0 to 1. */
	point: number;
};

export const KINDS: Partial<Record<Lock, Kind>> = {
	long: {
		hairs: 300,
		starts: 0.2,
		bunches: 10,
		calm: true,
		close: 0.3,
		short: 0.74,
		long: 0.985,
		bias: 0.6,
		fills: 0.8,
		wanders: 0.05,
		point: 0.12
	},
	longB: {
		hairs: 280,
		starts: 0.2,
		bunches: 9,
		calm: true,
		close: 0.45,
		short: 0.66,
		long: 0.985,
		bias: 0.7,
		fills: 0.8,
		wanders: 0.08,
		point: 0.2
	},
	loose: {
		hairs: 150,
		starts: 0.2,
		bunches: 8,
		calm: true,
		close: 0.6,
		short: 0.55,
		long: 0.985,
		bias: 0.8,
		fills: 0.84,
		wanders: 0.11,
		point: 0.25
	},
	looseB: {
		hairs: 120,
		starts: 0.2,
		bunches: 7,
		calm: true,
		close: 0.72,
		short: 0.5,
		long: 0.985,
		bias: 0.9,
		fills: 0.86,
		wanders: 0.14,
		point: 0.3
	},
	short: {
		hairs: 300,
		bunches: 12,
		close: 0.32,
		short: 0.5,
		long: 0.97,
		bias: 1,
		fills: 0.8,
		wanders: 0.06,
		point: 0.5
	},
	shortB: {
		hairs: 270,
		bunches: 12,
		close: 0.4,
		short: 0.46,
		long: 0.97,
		bias: 1,
		fills: 0.82,
		wanders: 0.09,
		point: 0.55
	},
	shortC: {
		hairs: 210,
		bunches: 13,
		close: 0.45,
		short: 0.42,
		long: 0.97,
		bias: 1.1,
		fills: 0.84,
		wanders: 0.12,
		point: 0.5
	},
	wisps: {
		hairs: 120,
		bunches: 19,
		close: 0.4,
		short: 0.4,
		long: 0.97,
		bias: 1.1,
		fills: 0.86,
		wanders: 0.12,
		point: 0.35
	},
	wave: {
		hairs: 260,
		starts: 0.2,
		bunches: 8,
		calm: true,
		close: 0.4,
		short: 0.66,
		long: 0.98,
		bias: 0.8,
		fills: 0.62,
		wanders: 0.05,
		bows: 2.2,
		swing: 0.085,
		point: 0.2
	},
	waveB: {
		hairs: 210,
		starts: 0.2,
		bunches: 7,
		calm: true,
		close: 0.55,
		short: 0.55,
		long: 0.98,
		bias: 0.9,
		fills: 0.64,
		wanders: 0.07,
		bows: 1.7,
		swing: 0.1,
		point: 0.25
	},
	single: {
		hairs: 12,
		bunches: 12,
		close: 0,
		short: 0.5,
		long: 0.97,
		bias: 1,
		fills: 0.8,
		wanders: 0.2,
		point: 0
	}
};

/** A lock out of bunches: in the middle of each hair lies high, and it is dark between them. */
export function lock(s: Sheet, k: Kind, seed: number): void {
	const r = (i: number, salt: number) => chance(seed * 1013 + i, salt);
	const { bunches } = k;
	const middles = Array.from({ length: bunches }, (_, b) => {
		const share = bunches > 1 ? (b + 0.5) / bunches : 0.5;
		const at = 0.5 + (share - 0.5 + (r(b, 1) - 0.5) * (0.7 / bunches)) * k.fills;
		const [p, q, light] = [r(b, 2) * 6.28, r(b, 3) * 6.28, r(b, 4) - 0.5];
		return { at, p, q, light, high: r(b, 5) };
	});
	const hairs = Array.from({ length: k.hairs }, (_, i): Hair => {
		const b = middles[i % bunches]!;
		const out = (r(i, 6) + r(i, 7) - 1) * (1.15 * k.fills) * (1 / bunches);
		const own = (r(i, 8) - 0.5) * 0.02;
		const [wild, turn] = [(r(i, 9) - 0.5) * k.wanders * 0.8, r(i, 10) * 6.28];
		const at = (v: number) => {
			const close = 1 - k.close * soft(v * 1.1) ** 1.2;
			// Bunches lean over one another; a whole lock gets narrower towards its tips.
			const lean = k.wanders * v * Math.sin(b.p + v * 3.1);
			const swings = k.swing
				? k.swing * Math.sin(v * k.bows! * 6.283 + b.q * 0.12 + turn * 0.03)
				: 0;
			const x =
				b.at +
				lean +
				(out * 1.35 + own) * close +
				wild * v * v +
				0.006 * Math.sin(turn + v * 9) +
				swings;
			return mix(x, 0.5, 0.22 * soft((v - 0.35) / 0.65));
		};
		const round = 1 - Math.min((Math.abs(out) * bunches) / (0.8 * k.fills), 1) ** 2;
		const high = k.calm
			? 0.42 + 0.2 * round + 0.12 * b.high + 0.24 * (r(i, 11) - 0.5)
			: 0.32 + 0.26 * round + 0.16 * b.high + 0.24 * (r(i, 11) - 0.5);
		return {
			at,
			from: (k.starts ?? 0.1) * r(i, 12) ** 1.3,
			to:
				mix(k.long, k.short, r(i, 13) ** k.bias) *
				(1 - k.point * Math.min(Math.abs(at(0.5) - 0.5) * 2, 1) ** 1.6),
			half: k === KINDS.single ? 0.55 : 0.75 + 0.65 * r(i, 14),
			tone: 0.5 + 0.07 * b.light + 0.16 * (r(i, 15) - 0.5),
			high,
			shift: 0.5 + 0.3 * b.light + 0.5 * (r(i, 16) - 0.5)
		};
	});
	for (const h of hairs.sort((a, b) => a.high - b.high)) draw(s, h);
}

/** Hair on hair, without a seam on any side: first single hairs all over, then bunches of them. */
export function ground(s: Sheet, seed: number): void {
	const r = (i: number, salt: number) => chance(seed * 1013 + i, salt);
	s.cover.fill(1);
	s.tone.fill(0.48);
	s.high.fill(0.42);
	const [loose, bunches] = [260, 40];
	const hairs = Array.from({ length: loose + bunches * 14 }, (_, i): Hair => {
		const b = i % bunches;
		const alone = i < loose;
		const out = alone ? 0 : r(i, 1) + r(i, 2) - 1;
		const middle = alone ? (i + r(i, 3)) / loose : (b + 0.8 * r(b, 3)) / bunches;
		const from = alone ? r(i, 4) : r(b, 4) + 0.14 * (r(i, 8) - 0.5);
		const [p, slope] = [r(b, 5) * 6.28, (r(b, 6) - 0.5) * 0.1];
		const long = alone ? 0.6 : 0.36 + 0.4 * r(b, 7);
		return {
			at: (v) => {
				const t = (v - from) / long;
				return middle + out * mix(0.05, 0.026, soft(t)) + slope * t + 0.01 * Math.sin(p + t * 4);
			},
			from,
			to: from + long * (0.7 + 0.3 * r(i, 9)),
			half: 0.7 + 0.6 * r(i, 10),
			tone: 0.5 + (alone ? 0 : 0.07 * (r(b, 11) - 0.5)) + 0.17 * (r(i, 12) - 0.5),
			high: alone
				? 0.42 + 0.16 * r(i, 13)
				: 0.45 + 0.24 * (1 - out * out) + 0.18 * (r(b, 13) - 0.4),
			shift: 0.5 + 0.2 * (r(b, 14) - 0.5) + 0.5 * (r(i, 15) - 0.5),
			round: true
		};
	});
	for (const h of hairs.sort((a, b) => a.high - b.high)) draw(s, h);
}
