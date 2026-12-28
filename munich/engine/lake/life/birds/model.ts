// From a kind's measures to its model, in four finenesses: for an arm's length, for across a path,
// for across a meadow, and a speck for the far shore. All four share bones and paint, so a bird that
// comes closer only gets rounder.
import { made } from '../../../render/queue';
import type { Rect } from './coats';
import { type Cut, type Kind, legAtRest, type Shape } from './kinds';
import { type Hold, Maker, STUFF, type V3 } from './maker';
import { ALONG, BONE } from './skeleton';
import { wings } from './wing';

/** Rows along trunk, neck and head, and corners around half a body, per fineness. */
const FINE = [
	{ trunk: 44, neck: 24, head: 18, half: 20 },
	{ trunk: 18, neck: 10, head: 9, half: 9 },
	{ trunk: 8, neck: 5, head: 5, half: 5 },
	{ trunk: 5, neck: 3, head: 3, half: 3 }
] as const;
export type Fine = 0 | 1 | 2 | 3;
export const FINENESS = [0, 1, 2, 3] as const;

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A cut between the given ones, on a curve that never overshoots them much. */
export function cutAt(cuts: readonly Cut[], t: number): Cut {
	const at = Math.min(Math.max(t, 0), 1) * (cuts.length - 1);
	const i = Math.min(Math.floor(at), cuts.length - 2);
	const f = at - i;
	const get = (k: number) => cuts[Math.min(Math.max(k, 0), cuts.length - 1)]!;
	return [0, 1, 2, 3, 4].map((n) => {
		const [p, a, b, q] = [get(i - 1)[n]!, get(i)[n]!, get(i + 1)[n]!, get(i + 2)[n]!];
		const [m0, m1] = [(b - p) / 2, (q - a) / 2];
		const f2 = f * f;
		const f3 = f2 * f;
		return (
			(2 * f3 - 3 * f2 + 1) * a + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * b + (f3 - f2) * m1
		);
	}) as unknown as Cut;
}

/** Length of the body's picture in metres, half the girth at a share of it, and where they lie. */
export function measure(shape: Shape) {
	const { trunk, neck } = shape;
	const [first, last] = [trunk[0]!, trunk[trunk.length - 1]!];
	const body = last[0] - first[0];
	const long = body + neck.long;
	/** From a share of the picture to a cut: on the trunk by `ahead`, on the neck by its radii. */
	const at = (u: number): { cut: Cut; along: number } => {
		const s = u * long;
		if (s <= body) {
			let low = 0;
			let high = 1;
			for (let i = 0; i < 18; i++) {
				const mid = (low + high) / 2;
				if (cutAt(trunk, mid)[0] - first[0] < s) low = mid;
				else high = mid;
			}
			return { cut: cutAt(trunk, low), along: -1 };
		}
		const t = (s - body) / neck.long;
		const f = t * (neck.radii.length - 1);
		const i = Math.min(Math.floor(f), neck.radii.length - 2);
		const g = f - i;
		const r = mix(neck.radii[i]!, neck.radii[i + 1]!, g * g * (3 - 2 * g));
		return { cut: [last[0], last[1], r * 0.94, r, r], along: t };
	};
	const girth = (u: number) => {
		const { cut } = at(u);
		return (Math.PI * (cut[2] + (cut[3] + cut[4]) / 2)) / 2;
	};
	return { long, body: body / long, at, girth };
}

/** How strongly each frame of the neck holds a point this far along it. */
function neckHold(t: number): Hold {
	let i = 0;
	while (i < ALONG.length - 2 && t > ALONG[i + 1]!) i++;
	const share = (t - ALONG[i]!) / (ALONG[i + 1]! - ALONG[i]!);
	return [BONE.neck + i, BONE.neck + i + 1, Math.min(Math.max(share, 0), 1)];
}

function trunkAndNeck(m: Maker, { shape, coat }: Kind, fine: Fine): void {
	const { trunk, neck: rows, half } = FINE[fine];
	const { fold, neck } = shape;
	const { at, body } = measure(shape);
	const rect = coat.body;
	const across = half * 2 + 1;
	const lean = [Math.cos(neck.lean), Math.sin(neck.lean)] as const;
	const n = trunk + rows;
	m.grid(
		n,
		across,
		(i, k) => {
			const u = i < trunk ? (i / trunk) * body : mix(body, 1, (i - trunk) / (rows - 1));
			const { cut, along } = at(u);
			const a = (k / half) * Math.PI;
			// From the back down the right side to the belly, and up again on the left.
			const v = a <= Math.PI ? a / Math.PI : 2 - a / Math.PI;
			const [s, c] = [Math.sin(a), Math.cos(a)];
			const edge = mix(fold.edge[0], fold.edge[1], smooth(fold.from, fold.to, u));
			const under = smooth(edge + 0.05, edge - 0.02, v);
			const there =
				smooth(fold.from - 0.02, fold.from + 0.05, u) * smooth(fold.to, fold.to - 0.08, u);
			const off = fine < 2 ? fold.high * under * there : 0;
			const shade =
				1 -
				0.42 * there * smooth(edge - 0.02, edge + 0.02, v) * smooth(edge + 0.13, edge + 0.02, v);
			const x = (cut[2] + off) * s;
			const y = (c > 0 ? cut[3] + off * 0.6 : cut[4]) * c;
			const p: V3 =
				along < 0
					? [x, cut[1] + y, -cut[0]]
					: [
							x,
							cut[1] + lean[1] * neck.long * along + y * lean[0],
							-cut[0] - lean[0] * neck.long * along + y * lean[1]
						];
			const hold: Hold =
				along < 0 ? [BONE.body, BONE.neck, smooth(body - 0.2, body, u) * 0.999] : neckHold(along);
			// A little inside its picture, or the next one would shine through at the belly.
			return { p, u: rect.x + rect.w * u, v: rect.y + rect.h * (0.006 + 0.982 * v), hold, shade };
		},
		{ layer: rect.layer, stuff: coat.sheen ? STUFF.sheen : STUFF.feather, colour: 0xffffff },
		{ round: true, flip: true }
	);
}

/** A body of cuts along the bill's way, closed at both ends, held by one bone. */
export function loft(
	m: Maker,
	cuts: readonly Cut[],
	rows: number,
	half: number,
	hold: Hold,
	paint: { rect: Rect | null; stuff: number; colour: number | ((t: number) => number) },
	power = 1
): void {
	const { rect, stuff, colour } = paint;
	const at = (i: number, k: number) => {
		const t = i / (rows - 1);
		const c = cutAt(cuts, t);
		const a = (k / half) * Math.PI;
		const v = a <= Math.PI ? a / Math.PI : 2 - a / Math.PI;
		const [s, up] = [Math.sin(a), Math.cos(a)];
		const bow = (x: number) => Math.sign(x) * Math.abs(x) ** power;
		const end = i === 0 || i === rows - 1 ? 0.02 : 1;
		return {
			p: [c[2] * bow(s) * end, c[1] + (up > 0 ? c[3] : c[4]) * bow(up) * end, -c[0]] as V3,
			u: rect ? rect.x + rect.w * t : t,
			v: rect ? rect.y + rect.h * v : v,
			hold
		};
	};
	const strip = (from: number, to: number, tint: number) =>
		m.grid(
			to - from + 1,
			half * 2 + 1,
			(i, k) => at(i + from, k),
			{ layer: rect ? rect.layer : -1, stuff, colour: tint },
			{ round: true, flip: true }
		);
	if (typeof colour === 'number') strip(0, rows - 1, colour);
	else for (let i = 0; i + 1 < rows; i++) strip(i, i + 1, colour(i / (rows - 2 || 1)));
}

function head(m: Maker, { shape, coat }: Kind, fine: Fine): void {
	const { head: rows, half } = FINE[fine];
	const hold: Hold = [BONE.head, BONE.head, 0];
	const jaw: Hold = [BONE.jaw, BONE.jaw, 0];
	const stuff = coat.sheen ? STUFF.sheen : STUFF.feather;
	const h = Math.max(Math.round(half * 0.7), 3);
	loft(m, shape.head, rows, h, hold, { rect: coat.head.rect, stuff, colour: 0xffffff });
	const { upper, lower, knob } = shape.bill;
	const { colour, tip, dark = colour } = coat.bill;
	const paint = (t: number) => (t > 0.86 ? tip : t < 0.12 ? dark : colour);
	const bills = Math.max(Math.round(rows * 0.6), 3);
	loft(
		m,
		upper,
		bills,
		Math.max(h - 2, 3),
		hold,
		{ rect: null, stuff: STUFF.horn, colour: paint },
		0.85
	);
	if (fine < 3)
		loft(
			m,
			lower,
			Math.max(bills - 2, 3),
			Math.max(h - 4, 3),
			jaw,
			{ rect: null, stuff: STUFF.horn, colour: coat.bill.lower ?? colour },
			0.85
		);
	const root = upper[0]!;
	if (knob && fine < 3)
		m.ball(
			[0, root[1] + root[3] * 0.95, -root[0] - knob * 0.5],
			[knob * 0.72, knob, knob * 0.95],
			hold,
			{ layer: -1, stuff: STUFF.horn, colour: dark },
			fine ? 4 : 8
		);
	eyes(m, shape, coat, fine);
}

function eyes(m: Maker, { eye }: Shape, coat: Kind['coat'], fine: Fine): void {
	if (fine > 2) return;
	const hold: Hold = [BONE.head, BONE.head, 0];
	const r = eye.size;
	for (const s of [1, -1]) {
		const at: V3 = [eye.at[0] * s, eye.at[1], eye.at[2]];
		// The ring of bare skin first, then the ball that looks out of it.
		if (fine < 2)
			m.ball(
				[at[0] - s * r * 0.34, at[1], at[2]],
				[r * 0.95, r * 1.22, r * 1.36],
				hold,
				{
					layer: -1,
					stuff: STUFF.skin,
					colour: coat.eye.ring
				},
				fine ? 4 : 8
			);
		m.ball(
			at,
			[r * 0.92, r, r],
			hold,
			{ layer: -1, stuff: STUFF.eye, colour: coat.eye.iris },
			fine ? 3 : 8
		);
	}
}

function legs(m: Maker, { shape, coat }: Kind, fine: Fine): void {
	const { leg } = shape;
	const { hipAt, ankleAt, toeAt } = legAtRest(leg);
	const rows = fine === 0 ? 7 : fine === 1 ? 4 : 2;
	const around = [8, 6, 4, 3][fine]!;
	const skin = { layer: -1, stuff: STUFF.skin, colour: coat.leg };
	const { layer, x: bx, y: by, w, h } = coat.body;
	// The thigh wears what the belly wears.
	const belly = [bx + w * 0.3, by + h * 0.78, w * 0.1, h * 0.17] as const;
	const down = { layer, stuff: STUFF.feather, colour: 0xffffff, rect: belly };
	for (const s of [1, -1] as const) {
		const r = s > 0;
		const thigh: Hold = [r ? BONE.thighR : BONE.thighL, r ? BONE.shankR : BONE.shankL, 0];
		const shank: Hold = [thigh[1], thigh[1], 0];
		const foot = r ? BONE.footR : BONE.footL;
		const x = hipAt[0] * s;
		const y = (t: number) => mix(hipAt[1], ankleAt[1], t);
		const steps = Array.from({ length: rows + 1 }, (_, i) => i / rows);
		// Feathers down to where the bare shin begins, then skin to the ankle's knuckle.
		const cloth = leg.trousers;
		m.stick(
			steps.map((t) => [x, y(t * cloth), hipAt[2]] as V3),
			steps.map((t) => leg.thick * mix(6.2, 1.2, t ** 1.5)),
			thigh,
			down,
			around
		);
		m.stick(
			steps.map((t) => [x, y(mix(cloth, 1, t)), hipAt[2]] as V3),
			steps.map((t) => leg.thick * mix(0.95, 1.25, smooth(0.6, 1, t))),
			thigh,
			skin,
			around
		);
		m.stick(
			steps.map((t) => [x, mix(ankleAt[1], toeAt[1], t), hipAt[2]] as V3),
			steps.map((t) => leg.thick * (1 + 0.3 * smooth(0.18, 0, t) + 0.2 * smooth(0.85, 1, t))),
			shank,
			skin,
			around
		);
		toes(m, shape, coat.leg, [foot, foot, 0], [x, toeAt[1], toeAt[2]], fine);
	}
}

function toes(m: Maker, { leg }: Shape, colour: number, hold: Hold, at: V3, fine: Fine): void {
	const skin = { layer: -1, stuff: STUFF.skin, colour };
	const long = leg.toe;
	const angles = [-0.52, 0, 0.52];
	const lengths = [0.88, 1, 0.84];
	const flat = leg.thick * 0.42;
	const tip = (k: number, t = 1): V3 => [
		at[0] + Math.sin(angles[k]!) * long * lengths[k]! * t,
		at[1] + (t < 1 ? flat * (1.4 - t) : flat * 0.5),
		at[2] - Math.cos(angles[k]!) * long * lengths[k]! * t
	];
	if (fine < 3)
		for (let k = 0; k < 3; k++) {
			const steps = fine === 0 ? [0, 0.3, 0.62, 0.9, 1] : [0, 0.6, 1];
			const lobe = leg.foot === 'lobes' ? 2.6 : 1;
			const size = (t: number) => flat * (1.5 - 0.85 * t) * (t > 0.95 ? 0.35 : lobe);
			m.stick(
				steps.map((t) => tip(k, t)),
				steps.map(size),
				hold,
				skin,
				fine ? 4 : 6
			);
		}
	const back: V3 = [at[0], at[1] + flat * 0.3, at[2] + long * (leg.foot === 'perch' ? 0.55 : 0.22)];
	if (fine < 2) m.stick([at, back], [flat * 1.2, flat * 0.3], hold, skin, 4);
	if (leg.foot !== 'web') return;
	for (let k = 0; k < 2; k++)
		m.grid(
			4,
			3,
			(i, j) => {
				const t = i / 3;
				const [a, b] = [tip(k, t), tip(k + 1, t)];
				const f = j / 2;
				// The web's edge hangs back between two toes.
				const slack = 1 - 0.16 * Math.sin(Math.PI * f) * t;
				const p: V3 = [
					at[0] + (mix(a[0], b[0], f) - at[0]) * slack,
					at[1] + flat * (0.9 - 0.55 * t),
					at[2] + (mix(a[2], b[2], f) - at[2]) * slack
				];
				return { p, u: f, v: t, hold };
			},
			{ ...skin, stuff: STUFF.web }
		);
}

/** All corners of a kind at one fineness, one part of the body after the other. */
export function* shaping(kind: Kind, fine: Fine): Generator<void, Maker> {
	const m = new Maker();
	trunkAndNeck(m, kind, fine);
	yield;
	head(m, kind, fine);
	yield;
	if (fine < 3) legs(m, kind, fine);
	yield;
	wings(m, kind, fine);
	return m;
}
export const modelOf = (kind: Kind, fine: Fine): Maker => made(shaping(kind, fine));
