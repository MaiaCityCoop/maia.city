// The face of the stadium to its street, between the gates NORD and OST: a tall rendered wall with
// the name painted on it, hatches where tickets are sold, bent rails that keep the queues apart.
import type { Wall } from '../plan/ground';
import type { Form, V3 } from './form';
import { card, crate, front } from './front';

/** Where the wall stands along the street, and how high it is. */
export const FACE = { x: 83.45, from: -36.4, to: -0.5, high: 5.3, half: 0.2 } as const;
const HALF = (FACE.to - FACE.from) / 2;
const at = front(FACE.x, (FACE.from + FACE.to) / 2, Math.PI / 2);
/** Middles of the hatches, counted from the middle of the wall; the first one is a wide window. */
const WIDE = -14.6;
const HATCHES = Array.from({ length: 11 }, (_, i) => -11.6 + i * 2.35);
/** Metres from a hatch to the rail beside it, and how far that reaches out. */
const [ASIDE, REACH] = [1.17, 1.95];

/** The piece of the outer wall this one stands for. */
export const faces = ({ from, to }: Pick<Wall, 'from' | 'to'>): boolean =>
	Math.abs(from[0] - FACE.x) < 0.3 && from[1] < 0 && from[1] > -5 && to[1] < -30;

/** The rails as a walker bumps into them. */
export function queues(): Wall[] {
	return HATCHES.map((a) => {
		const [p, q] = [at(a + ASIDE, 0, FACE.half), at(a + ASIDE, 0, REACH)];
		const how = { low: 0, high: 1.05, thick: 0.07, kind: 'rail' as const, name: 'queue' };
		return { from: [p[0], p[2]], to: [q[0], q[2]], ...how };
	});
}

/** A hole in the wall with its pale surround: shut behind folding plates, or a lit window. */
function hatch(f: Form, a: number, wide: number, [y0, y1]: [number, number], open: boolean): void {
	const [w, o] = [wide / 2, FACE.half];
	f.of('paint', 0xe9e7e1, 0.7);
	crate(f, at, [a - w - 0.09, a - w], [y0 - 0.02, y1 + 0.09], [o, o + 0.05], '');
	crate(f, at, [a + w, a + w + 0.09], [y0 - 0.02, y1 + 0.09], [o, o + 0.05], '');
	crate(f, at, [a - w, a + w], [y1, y1 + 0.09], [o, o + 0.05], '');
	f.of('wall', 0xa79f92, 0.8);
	crate(f, at, [a - w - 0.13, a + w + 0.13], [y0 - 0.08, y0 - 0.02], [o, o + 0.12], '');
	if (open) {
		f.of('glass', 0x2c3436, 0.15, 1);
		const q = o + 0.012;
		f.quad(at(a - w, y0, q), at(a + w, y0, q), at(a + w, y1, q), at(a - w, y1, q));
		// Its shutters are folded back beside it.
		f.of('paint', 0xa39a8e, 0.65);
		for (const s of [-1, 1])
			crate(
				f,
				at,
				[a + s * (w + 0.3) - 0.2, a + s * (w + 0.3) + 0.2],
				[y0, y1],
				[o + 0.05, o + 0.08]
			);
		return;
	}
	f.of('paint', 0xa39a8e, 0.65);
	for (const s of [-1, 1])
		crate(
			f,
			at,
			[a + (s * w) / 2 - w / 2 + 0.008, a + (s * w) / 2 + w / 2 - 0.008],
			[y0, y1],
			[o, o + 0.025]
		);
	f.of('steel', 0x8b8378, 0.6, 0.8);
	for (const y of [y0 + 0.16, y1 - 0.18])
		crate(f, at, [a - w, a + w], [y, y + 0.05], [o + 0.025, o + 0.045], '');
}

/** The wall itself with pilasters, a coping of sheet and lamps of milky glass; alone from afar. */
export function faceWall(f: Form): void {
	const { half: o, high } = FACE;
	f.of('plaster', 0xdcd9d2, 0.9);
	crate(f, at, [-HALF, HALF], [0, high], [-o, o]);
	f.of('zinc', 0x7f888a, 0.5);
	crate(f, at, [-HALF - 0.04, HALF + 0.04], [high, high + 0.07], [-o - 0.08, o + 0.1], '');
	f.of('wall', 0x9d988d, 0.9);
	crate(f, at, [-HALF, HALF], [0, 0.24], [o, o + 0.03]);
	for (const a of [-HALF + 0.25, -12.95, 14.85, HALF - 0.25]) {
		f.of('plaster', 0xd3cfc6, 0.9);
		crate(f, at, [a - 0.25, a + 0.25], [0, high + 0.12], [o, o + 0.24]);
		f.of('zinc', 0x7f888a, 0.5);
		crate(f, at, [a - 0.3, a + 0.3], [high + 0.12, high + 0.17], [-0.1, o + 0.3], '');
	}
	for (const a of [-11.9, -2, 8, 16.3]) {
		f.of('steel', 0x8f9698, 0.5, 0.3);
		crate(f, at, [a - 0.18, a + 0.18], [2.92, 3.28], [o, o + 0.05], '');
		f.of('lamp', 0xf4ead2, 0.4);
		crate(f, at, [a - 0.14, a + 0.14], [2.96, 3.24], [o + 0.05, o + 0.11], '');
	}
}

export function frontage(f: Form): void {
	faceWall(f);
	const o = FACE.half;
	f.of('print', 0xffffff, 0.85);
	card(f, at, 'STADION', 1, 3.5, o + 0.006, 1.2, 14.6);
	card(f, at, 'KASSE in black', 13, 2.62, o + 0.006, 0.27, 1.1);
	hatch(f, WIDE, 1.15, [1.05, 2.45], false);
	HATCHES.forEach((a, i) => {
		hatch(f, a, 0.56, [1.12, 1.98], i % 3 === 1);
		if (i % 3 === 1) {
			f.of('print', 0xffffff, 0.6, 0.4);
			card(f, at, 'KASSE', a, 2.14, o + 0.01, 0.2);
		}
		f.of('paint', 0xb9b2a6, 0.45);
		const b = a + ASIDE;
		const bent: V3[] = [
			at(b, 1, o),
			at(b, 1, REACH - 0.14),
			at(b, 0.95, REACH - 0.03),
			at(b, 0.83, REACH),
			at(b, 0, REACH)
		];
		f.rod(bent, 0.035, 8);
	});
}
