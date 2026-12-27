// Wings and tail. The spread wing is two sheets, one seen from above and one from below, with every
// flight feather of the hand a leaf of its own, as they stand apart against the sky. The folded one
// is the trunk's own bulge plus the few long feathers that lie over the rump and make a goose's back
// look like a goose's back.
import type { Rect } from './coats';
import type { Cut, Kind, Shape } from './kinds';
import { type Hold, type Maker, STUFF, type V3 } from './maker';
import type { Fine } from './model';
import { BONE } from './skeleton';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Leading and trailing edge at a distance from the shoulder. */
export function chordAt(plan: Shape['wing']['plan'], out: number): readonly [number, number] {
	let i = 0;
	while (i < plan.length - 2 && out > plan[i + 1]![0]) i++;
	const [a, b] = [plan[i]!, plan[i + 1]!];
	const t = Math.min(Math.max((out - a[0]) / (b[0] - a[0]), 0), 1);
	const s = t * t * (3 - 2 * t) * 0.4 + t * 0.6;
	return [mix(a[1], b[1], s), mix(a[2], b[2], s)];
}

type Side = 1 | -1;
const bonesOf = (s: Side) =>
	s > 0 ? [BONE.armR, BONE.foreR, BONE.handR] : [BONE.armL, BONE.foreL, BONE.handL];

/** Which bones hold a point of the spread wing; they change hands over a palm's width. */
function wingHold({ wing }: Shape, s: Side, out: number): Hold {
	const [arm, fore, hand] = bonesOf(s) as [number, number, number];
	const [e, w] = [wing.elbow[0] - wing.shoulder[0], wing.wrist[0] - wing.shoulder[0]];
	const soft = e * 0.35;
	const over = (at: number) => Math.min(Math.max((out - at + soft) / (2 * soft), 0), 1);
	return out < (e + w) / 2 ? [arm, fore, over(e)] : [fore, hand, over(w)];
}

function sheet(m: Maker, { shape, coat }: Kind, fine: Fine, s: Side, top: boolean): void {
	const { plan, shoulder } = shape.wing;
	const span = plan[plan.length - 1]![0];
	const rows = [22, 11, 6, 4][fine]!;
	const across = [9, 5, 3, 3][fine]!;
	const { rect } = top ? coat.wing : coat.under;
	m.grid(
		rows,
		across,
		(i, k) => {
			const out = (i / (rows - 1)) * span;
			const [lead, trail] = chordAt(plan, out);
			const f = k / (across - 1);
			const chord = lead - trail;
			// Thick at the bones in front, a feather's breadth behind, and arched over the air.
			const thick = 0.075 * chord * Math.sqrt(f) * (1 - f) * 2.6 * (1 - 0.7 * (out / span));
			const arch = 0.1 * chord * Math.sin(Math.PI * f ** 0.7);
			const scallop = f === 1 && fine === 0 ? -(i % 2) * 0.012 * chord * 4 : 0;
			const p: V3 = [
				(shoulder[0] + out) * s,
				shoulder[1] + arch + (top ? thick : -thick * 0.4),
				shoulder[2] - (lead - f * (chord - scallop))
			];
			return {
				p,
				u: rect.x + rect.w * (i / (rows - 1)),
				v: rect.y + rect.h * f,
				hold: wingHold(shape, s, out)
			};
		},
		{ layer: rect.layer, stuff: STUFF.feather, colour: 0xffffff },
		{ flip: top === s < 0 }
	);
}

/** The strip of the feathers' picture that shows one kind of long feather. */
const strip = ({ x, y, w, h }: Rect, n: number) => [x, y + (h * n) / 3, w, h / 3] as const;
const [DRAPE, TIPS, TAIL] = [0, 1, 2];

/** The hand's flight feathers, fanned from the wrist to the tip. */
function quills(m: Maker, { shape, coat }: Kind, fine: Fine, s: Side): void {
	if (fine === 3) return;
	const { quills: q, plan, shoulder, wrist } = shape.wing;
	const span = plan[plan.length - 1]![0];
	const from = (wrist[0] - shoulder[0]) * 1.12;
	const count = fine === 0 ? q.count : Math.ceil(q.count / 2);
	for (let i = 0; i < count; i++) {
		const t = i / (count - 1);
		const root = mix(from, span * 0.97, t ** 0.9);
		const [lead, trail] = chordAt(plan, root);
		const at = mix(trail, lead, 0.35 + 0.3 * t);
		// The first ones point back, the last ones out.
		const angle = mix(0.1, 1.22, t ** 1.15);
		const long = q.long * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(t * 0.75 + 0.15, 1)));
		const steps = fine === 0 ? [0, 0.35, 0.7, 0.88, 0.97, 1] : [0, 0.6, 1];
		const y = shoulder[1] + 0.004 - i * 0.0011;
		m.leaf(
			steps.map((d) => [
				(shoulder[0] + root + Math.sin(angle) * long * d) * s,
				y - 0.02 * long * d * d,
				shoulder[2] - at + Math.cos(angle) * long * d
			]),
			[0, 1, 0],
			q.wide,
			wingHold(shape, s, root),
			{
				layer: coat.quill.rect.layer,
				stuff: STUFF.feather,
				colour: 0xffffff,
				rect: strip(coat.quill.rect, TIPS)
			},
			{ fine: fine === 0, arch: 0.08 }
		);
	}
}

/** The trunk's cut at this distance ahead, straight between the given ones. */
function cutNear(trunk: readonly Cut[], ahead: number): Cut {
	let i = 0;
	while (i < trunk.length - 2 && ahead > trunk[i + 1]![0]) i++;
	const [a, b] = [trunk[i]!, trunk[i + 1]!];
	const t = Math.min(Math.max((ahead - a[0]) / (b[0] - a[0]), 0), 1);
	return a.map((v, n) => mix(v, b[n]!, t)) as unknown as Cut;
}

/** Tertials and wing tips of the folded wing, which lie over rump and tail. */
function drape(m: Maker, { shape, coat }: Kind, fine: Fine): void {
	if (fine === 3) return;
	const { drape: d, trunk } = shape;
	const rump = trunk[0]![0];
	const { rect } = coat.quill;
	const hold: Hold = [BONE.folded, BONE.folded, 0];
	const steps = fine === 0 ? [0, 0.3, 0.55, 0.78, 0.93, 1] : [0, 0.5, 1];
	// From where a feather leaves the wing to where it ends: over the rump, closing towards the
	// middle, following the back's own slope down to the tail.
	const lay = (k: number, n: number, long: number, over: number, low: number, look: number) => {
		const t = n > 1 ? k / (n - 1) : 0;
		const start = rump + over * mix(1, 0.8, t);
		const end = start - long * mix(1, 0.8, t);
		const at = cutNear(trunk, start);
		const rise = trunk[0]![1] + trunk[0]![3];
		for (const s of [1, -1] as const) {
			const round = mix(0.24, 1.12, t);
			const x = at[2] * Math.sin(round) * 1.03;
			const y = at[1] + at[3] * Math.cos(round) * 1.04 + low;
			const path = steps.map((f): V3 => {
				const drop = f * f * (3 - 2 * f);
				return [x * (1 - 0.66 * drop) * s, mix(y, rise + 0.012 + low, drop), -mix(start, end, f)];
			});
			const up: V3 = [s * Math.sin(round), Math.cos(round) + 0.35, 0.15];
			m.leaf(
				path,
				up,
				d.wide * mix(1.2, 0.95, t),
				hold,
				{ layer: rect.layer, stuff: STUFF.feather, colour: 0xffffff, rect: strip(rect, look) },
				{ fine: fine === 0, arch: 0.1, blunt: 0.72 }
			);
		}
	};
	const tips = fine === 0 ? d.tips : Math.min(d.tips, 2);
	for (let k = 0; k < tips; k++) lay(k, tips, d.tipLong, 0.35 * d.tipLong, -0.004, TIPS);
	const tertials = fine === 0 ? d.tertials : Math.min(d.tertials, 3);
	for (let k = 0; k < tertials; k++) lay(k, tertials, d.long, 0.86 * d.long, 0.003, DRAPE);
}

function tail(m: Maker, { shape, coat }: Kind, fine: Fine): void {
	const { at, long, wide, count } = shape.tail;
	const n = [count, Math.ceil(count / 2) + 1, 4, 3][fine]!;
	const { rect } = coat.quill;
	const steps = fine === 0 ? [0, 0.4, 0.75, 0.93, 1] : [0, 0.65, 1];
	for (let i = 0; i < n; i++) {
		const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
		const angle = t * 0.42;
		const l = long * (1 - 0.14 * t * t);
		const w = (wide / n) * 2.1;
		m.leaf(
			steps.map((d) => [
				Math.sin(angle) * l * d + t * wide * 0.16,
				at[1] - Math.abs(t) * 0.007 - 0.05 * l * d,
				-at[0] - 0.03 * long + Math.cos(angle) * l * d
			]),
			[0, 1, 0],
			w,
			[BONE.tail, BONE.tail, 0],
			{
				layer: rect.layer,
				stuff: STUFF.feather,
				colour: 0xffffff,
				rect: strip(rect, TAIL)
			},
			{ fine: fine === 0, arch: 0.1, blunt: 0.75 }
		);
	}
}

export function wings(m: Maker, kind: Kind, fine: Fine): void {
	for (const s of [1, -1] as const) {
		sheet(m, kind, fine, s, true);
		sheet(m, kind, fine, s, false);
		quills(m, kind, fine, s);
	}
	drape(m, kind, fine);
	tail(m, kind, fine);
}
