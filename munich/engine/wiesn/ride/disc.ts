// The devil's disc: a polished round of wood that turns faster and faster under everybody who sits
// on it. Whoever sits far out goes first; the one in the very middle stays to the end.
import { Matrix4 } from 'three';
import type { V3 } from '../look/clay';
import {
	type Body,
	type Carrier,
	fence,
	type Mate,
	nook,
	type Riding,
	round,
	slope
} from './kinds';
import { clamp, G, luck, soft, TAU, within } from './pace';

export const DISC = { r: 2.6, rim: 3.7, floor: 0.4, high: 0.62, cycle: 96, stands: 26 } as const;
const [GROWS, STAYS, SLOWS] = [44, 8, 9] as const;
/** Radians a second at the most: 22.6 turns a minute, so that it stands again after 13 whole ones. */
const MOST = (13 * TAU) / (GROWS / 2 + STAYS + SLOWS / 2);
/** How well cloth holds on polished wood. */
const HOLDS = 0.3;

export function whirls(time: number): number {
	const t = within(time, DISC.cycle) - DISC.stands;
	if (t < 0) return 0;
	if (t < GROWS) return MOST * (0.55 * (t / GROWS) + 0.45 * soft(t / GROWS));
	return MOST * (1 - soft((t - GROWS - STAYS) / SLOWS));
}
/** How far it has turned since it stood, and whole turns by the time it stands again. */
export function whirled(time: number): number {
	const t = within(time, DISC.cycle) - DISC.stands;
	if (t <= 0) return 0;
	const grown = (u: number) => u ** 3 - u ** 4 / 2;
	const first = Math.min(t, GROWS) / GROWS;
	let a = MOST * GROWS * (0.275 * first * first + 0.45 * grown(first));
	if (t > GROWS) a += MOST * Math.min(t - GROWS, STAYS);
	if (t > GROWS + STAYS) {
		const u = Math.min((t - GROWS - STAYS) / SLOWS, 1);
		a += MOST * SLOWS * (u - grown(u));
	}
	return a;
}
const COUNT = 14;
/** Where each sits at first: near the middle, and further out. */
const seatOf = (k: number): readonly [r: number, a: number] =>
	k === 0
		? [0.42, Math.PI / 2]
		: k < 5
			? [1.02 + 0.06 * (k % 2), Math.PI / 2 + ((k - 0.1) / 5) * TAU + 0.3]
			: [1.95 + 0.12 * (k % 2), 0.5 + ((k - 5) / 9) * TAU];
/** The second at which somebody loses hold: the pull out is more than the wood can give. */
export function slips(k: number, round = 0): number {
	const [r] = seatOf(k);
	const grip = HOLDS * (0.85 + 0.35 * luck(k, round));
	const w = Math.sqrt((grip * G) / r);
	if (k === 0 || w >= MOST * 0.985) return 1e9;
	let [low, high]: [number, number] = [0, GROWS];
	for (let i = 0; i < 24; i++) {
		const mid = (low + high) / 2;
		if (whirls(DISC.stands + mid) < w) low = mid;
		else high = mid;
	}
	return DISC.stands + low;
}

/** Where somebody comes to sit at the padding, and what one of them takes of it, in metres. */
const [REST, WIDE] = [DISC.rim - 0.45, 0.66];
/** How far round the slide carries whoever loses hold at a second, in radians. */
const carried = (falls: number): number => (whirls(falls) * 0.9) / 1.6;
const lately = new Map<number, Float64Array>();
/** How much further, or less far, each one slides in a round so that nobody lands in another. */
function shifts(round: number): Float64Array {
	const known = lately.get(round);
	if (known) return known;
	const off = new Float64Array(COUNT);
	const all = Array.from({ length: COUNT - 1 }, (_, i) => {
		const falls = slips(i + 1, round);
		return { k: i + 1, falls, a: seatOf(i + 1)[1] + whirled(falls) + carried(falls) };
	}).filter(({ falls }) => falls < DISC.cycle);
	const places = all.map(({ k, a }) => ({ k, a: a - TAU * Math.floor(a / TAU) }));
	places.sort((p, q) => p.a - q.a);
	for (let pass = 0; pass < 200; pass++)
		for (const [i, p] of places.entries()) {
			const q = places[(i + 1) % places.length]!;
			const gap = q.a - p.a + (i + 1 === places.length ? TAU : 0);
			const push = Math.max(WIDE / REST - gap, 0) / 2;
			p.a -= push;
			q.a += push;
			off[p.k]! -= push;
			off[q.k]! += push;
		}
	if (lately.size > 3) lately.clear();
	lately.set(round, off);
	return off;
}

export const sitterAt = (k: number): Body['at'] => {
	const [r, a] = seatOf(k);
	return (time, out) => {
		const t = within(time, DISC.cycle);
		const turn = Math.floor(time / DISC.cycle);
		const falls = slips(k, turn);
		if (t < falls) {
			const u = a + whirled(time);
			// The last ones to lose hold lean in against the pull.
			const lean = (whirls(time) ** 2 * r) / G;
			return out
				.makeRotationY(Math.PI / 2 - u)
				.setPosition(Math.cos(u) * r, DISC.high, Math.sin(u) * r)
				.multiply(nod.makeRotationX(clamp(lean, 0, 0.32)));
		}
		// Off along the floor, still turning, until the padding of the rim takes them.
		const w = whirls(falls);
		const gone = t - falls;
		const pace = w * r + 1.1;
		const far = Math.min(1, gone / ((REST - r) / pace + 0.35));
		const back = soft((t - DISC.cycle + 13 - (k % 5) * 1.3) / 5.5);
		const out1 = r + (REST - r) * far * (2 - far);
		const from = a + whirled(falls);
		const slid = from + (carried(falls) + shifts(turn)[k]!) * (1 - Math.exp(-gone * 1.6));
		// When the wood stands again they shuffle back to where they sat.
		const home = a + TAU * Math.round((slid - a) / TAU);
		const u = slid + (home - slid) * back;
		const v = out1 + (r - out1) * back;
		const low = DISC.high - 0.16 * soft((v - DISC.r + 0.1) / 0.3);
		const spin = 2.4 * w * Math.exp(-gone * 1.1) * Math.min(gone * 2, 1) * (1 - back);
		return out
			.makeRotationY(Math.PI / 2 - u + spin + Math.PI * soft(gone / 1.4) * (1 - back))
			.setPosition(Math.cos(u) * v, low, Math.sin(u) * v);
	};
};
const nod = new Matrix4();
export const discAt: Body['at'] = (time, out) => out.makeRotationY(-whirled(time));

export function discRide(): Riding {
	const list = Array.from({ length: COUNT }, (_, k) => k);
	const seat: V3 = [0, 0.04, 0];
	return {
		...{ name: 'disc', kind: 'fair disc', sign: 'Teufelsscheibe' },
		carriers: [
			{
				...{ id: 'disc 0', at: sitterAt(0) },
				open: (time) => {
					const t = within(time, DISC.cycle);
					return t > 1 && t < DISC.stands - 4;
				},
				room: nook({
					...{ seat, size: [0.8, 1.4, 0.8], deep: 0.04, turn: 2.6 },
					doors: [{ at: [0, 0, 0.75], wide: 1.1, side: 1, turn: 0, takes: 2.4 }]
				})
			} satisfies Carrier
		],
		mates: list.slice(1).map(
			(k): Mate => ({
				...{ body: { at: sitterAt(k) }, seat, seed: 9000 + k, sure: true, pose: 'mat' },
				round: (time) => Math.floor(time / DISC.cycle / 400),
				cheers: (time) => {
					const t = within(time, DISC.cycle) - slips(k, Math.floor(time / DISC.cycle));
					return t > 0 && t < 1.8;
				}
			})
		),
		decks: [
			round(DISC.r, DISC.high),
			round(8, DISC.floor, DISC.r - 0.01),
			slope([-2.6, 2.6], [7.6, 8.8], DISC.floor, 0)
		],
		blocks: fence([9.6, 9.6], [-2.8, 2.8]),
		numbers: {
			...{ high: DISC.high + 0.8, pace: MOST * seatOf(0)[0], lasts: DISC.cycle - 10 },
			felt: Math.hypot(1, (MOST * MOST * seatOf(0)[0]) / G)
		},
		holds: {
			hands: { at: [0.3, 0.02, -0.06], way: [0, 1, 0], thick: 0.012, flat: true },
			feet: [0.13, 0.05, 0.62]
		},
		way: [
			[0, 0, 11],
			[0, 0, 9.2],
			[0, DISC.floor, 5],
			[0, DISC.high, 2]
		]
	};
}
