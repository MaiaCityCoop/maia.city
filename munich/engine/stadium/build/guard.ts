// What stands in front of the gates on the day of a match and on no other: blue stripes and lamps on
// the vans of the police, barriers for the queue, and the man with the scarves.
import { made } from '../../traffic/models/more';
import { Skin } from '../../traffic/models/body';
import { onVan, type Van, VANS } from '../plan/guard';
import type { Form, V3 } from './form';
import { crate, front } from './front';

const [BLUE, SKY, WHITE] = [0x12439b, 0x86b6dd, 0xe9ebea];
/** Along the kerb between the trees, and where the scarves are sold: place and heading. */
const EAST = Math.PI / 2;
const BARRIERS = [-29.2, -26.7, -21.1, -18.6, -7.3, -4.8, 5.4, 7.9].map(
	(z) => [88.4, z, EAST] as const
);
const SELLERS = [
	[87.7, 14.6, -EAST],
	[84.5, 56.6, -EAST - 0.2]
] as const;
const luck = (i: number) => Math.abs(Math.sin(i * 57.31) * 24634.6345) % 1;

/** A band along the side of a van, a paper's width over its paint. */
function band(f: Form, van: Van, skin: Skin, low: number, high: number): void {
	const { length } = skin.b;
	const steps = 14;
	for (const side of [-1, 1]) {
		const at = (k: number, j: number): V3 => {
			const [x, y, z] = skin.at(0.95 + ((length - 1.35) * k) / steps, j);
			return onVan(van, side * (x + 0.006), y, z);
		};
		for (let k = 0; k < steps; k++) {
			const corners = [at(k, low), at(k + 1, low), at(k + 1, high), at(k, high)] as const;
			// The left side is seen from the other side, so its corners run the other way.
			if (side > 0) f.quad(...corners);
			else f.quad(corners[1], corners[0], corners[3], corners[2]);
		}
	}
}

function livery(f: Form, van: Van): void {
	const { body } = made('crew');
	const skin = new Skin(body);
	f.of('paint', BLUE, 0.4);
	band(f, van, skin, 2.35, 2.92);
	const roof = 2.46;
	const box = (ahead: number, half: number, from: number, to: number, y0: number, y1: number) => {
		const a = onVan(van, half * from, y0, ahead - 0.13);
		const [b, c] = [
			onVan(van, half * to, y0, ahead - 0.13),
			onVan(van, half * from, y0, ahead + 0.13)
		];
		f.block(a, [b[0] - a[0], 0, b[2] - a[2]], [c[0] - a[0], 0, c[2] - a[2]], y1 - y0);
	};
	const ahead = body.length / 2 - 2.42;
	f.of('paint', 0x2a2d30, 0.6);
	box(ahead, 0.62, -0.9, 0.9, roof, roof + 0.1);
	f.of('paint', 0x1530c8, 0.18);
	box(ahead, 0.68, -1, -0.34, roof + 0.1, roof + 0.23);
	box(ahead, 0.68, 0.34, 1, roof + 0.1, roof + 0.23);
	f.of('paint', WHITE, 0.4);
	box(ahead, 0.68, -0.34, 0.34, roof + 0.1, roof + 0.21);
}

/** One barrier of bent tube, two and a half metres long, as they are hung into each other. */
function barrier(f: Form, x: number, z: number, face: number): void {
	const p = front(x, z, face);
	f.of('zinc', 0x9ba1a3, 0.42);
	f.rod(
		[
			p(-1.2, 0.06, 0),
			p(-1.2, 1.02, 0),
			p(-1.12, 1.1, 0),
			p(1.12, 1.1, 0),
			p(1.2, 1.02, 0),
			p(1.2, 0.06, 0)
		],
		0.019,
		5
	);
	f.rod([p(-1.2, 0.22, 0), p(1.2, 0.22, 0)], 0.014, 4);
	for (let a = -1.08; a < 1.1; a += 0.12) f.rod([p(a, 0.22, 0), p(a, 1.1, 0)], 0.007, 3);
	for (const a of [-0.9, 0.9]) f.rod([p(a, 0.03, -0.3), p(a, 0.22, 0), p(a, 0.03, 0.3)], 0.014, 4);
}

/** A trestle table under a rail full of scarves, in both shades of blue and in white. */
function scarves(f: Form, x: number, z: number, face: number): void {
	const p = front(x, z, face);
	f.of('zinc', 0x8f9597, 0.45);
	for (const a of [-1.15, 1.15]) f.rod([p(a, 0, -0.35), p(a, 2.15, -0.35)], 0.016, 5);
	f.rod([p(-1.15, 2.12, -0.35), p(1.15, 2.12, -0.35)], 0.016, 5);
	f.rod([p(-1.15, 1.35, -0.35), p(1.15, 1.35, -0.35)], 0.012, 5);
	f.of('paint', 0x2f5f9f, 0.85);
	crate(f, p, [-1.1, 1.1], [0.06, 0.8], [-0.3, 0.36]);
	const cloths = [SKY, WHITE, SKY, 0x2459a8, SKY, WHITE];
	const hung = (a: number, top: number, i: number) => {
		const long = 0.62 + luck(i) * 0.12;
		const wide = 0.15;
		const off = -0.33 + (luck(i + 7) - 0.5) * 0.02;
		// Stripes across, as they are knitted.
		for (let k = 0; k < 7; k++) {
			f.of('paint', cloths[(i + (k % 2) * 3) % cloths.length]!, 0.95);
			const [y0, y1] = [top - (long * (k + 1)) / 7, top - (long * k) / 7];
			f.both(p(a, y0, off), p(a + wide, y0, off), p(a + wide, y1, off), p(a, y1, off));
		}
		f.of('paint', WHITE, 0.95);
		for (let k = 0; k < 6; k++)
			f.both(
				p(a + k * 0.026, top - long - 0.07, off),
				p(a + k * 0.026 + 0.012, top - long - 0.07, off),
				p(a + k * 0.026 + 0.012, top - long, off),
				p(a + k * 0.026, top - long, off)
			);
	};
	for (let i = 0; i < 12; i++) hung(-1.08 + i * 0.18, 2.13, i);
	// Folded ones lie in heaps on the table.
	for (let i = 0; i < 9; i++) {
		f.of('paint', cloths[i % cloths.length]!, 0.95);
		const a = -0.98 + i * 0.22;
		crate(f, p, [a, a + 0.17], [0.8, 0.86 + luck(i + 20) * 0.1], [-0.12, 0.24]);
	}
}

/** Everything that is carried away again when the match is over. */
export function* matchday(f: Form): Generator<unknown> {
	for (const van of VANS) livery(f, van);
	yield;
	for (const [x, z, face] of BARRIERS) barrier(f, x, z, face);
	yield;
	for (const [x, z, face] of SELLERS) scarves(f, x, z, face);
}
