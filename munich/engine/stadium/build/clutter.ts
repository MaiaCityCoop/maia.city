// Small things nobody plans and every place is full of: bicycles leaning in their racks, bins, cones
// and barriers, paper cups after the first half.
import type { Form, V3 } from './form';
import { crate, front } from './front';

const luck = (i: number) => Math.abs(Math.sin(i * 91.17) * 43758.5453) % 1;

function wheel(f: Form, p: ReturnType<typeof front>, a: number, y: number, o: number): void {
	const at = (r: number, k: number): V3 =>
		p(a + Math.cos((k / 14) * Math.PI * 2) * r, y + Math.sin((k / 14) * Math.PI * 2) * r, o);
	f.of('paint', 0x17191a, 0.8);
	f.rod(
		Array.from({ length: 15 }, (_, k) => at(0.33, k)),
		0.018,
		4
	);
	f.of('zinc', 0x8c9295, 0.4);
	for (let k = 0; k < 14; k += 2) f.rod([p(a, y, o), at(0.32, k)], 0.003, 3);
}

/** One bicycle, `a` along its length; its colour and lean are its own. */
function bicycle(f: Form, x: number, z: number, face: number, i: number): void {
	const p = front(x, z, face);
	const paints = [0x1f3f66, 0x7c1f1c, 0x2c2f31, 0x9aa0a0, 0x2f5a3a, 0xbfa14a, 0x86b6dd];
	wheel(f, p, -0.52, 0.34, 0);
	wheel(f, p, 0.52, 0.34, 0);
	f.of('paint', paints[Math.floor(luck(i) * paints.length)]!, 0.4);
	const tube = (...v: V3[]) => f.rod(v, 0.016, 5);
	const [hub, crank, seat, head, fork] = [
		p(-0.52, 0.34, 0),
		p(-0.08, 0.3, 0),
		p(-0.24, 0.8, 0),
		p(0.34, 0.84, 0),
		p(0.52, 0.34, 0)
	];
	tube(hub, crank, seat, hub);
	tube(crank, p(0.36, 0.72, 0), head, p(-0.22, 0.72, 0));
	tube(fork, p(0.4, 0.66, 0), head, p(0.3, 1.02, 0));
	f.of('zinc', 0xa4aaac, 0.35);
	tube(p(0.24, 1.03, -0.28), p(0.32, 1.04, 0), p(0.24, 1.03, 0.28));
	tube(seat, p(-0.27, 0.95, 0));
	f.of('paint', 0x201d1b, 0.7);
	crate(f, p, [-0.4, -0.14], [0.95, 1.0], [-0.07, 0.07], '');
	if (luck(i + 9) > 0.55) return;
	// A basket or a bag behind.
	f.of('paint', luck(i + 3) > 0.5 ? 0x4b4f50 : 0x7a5a36, 0.8);
	crate(f, p, [-0.76, -0.42], [0.72, 0.95], [-0.15, 0.15]);
}

function bin(f: Form, x: number, z: number, i: number): void {
	const p = front(x, z, i);
	f.of('paint', i % 3 ? 0x4a5358 : 0xc7611c, 0.6);
	crate(f, p, [-0.24, 0.24], [0.08, 0.92], [-0.22, 0.22]);
	f.of('paint', 0x23282b, 0.7);
	crate(f, p, [-0.27, 0.27], [0.92, 1.0], [-0.25, 0.25], '');
	for (let k = 0; k < 5; k++)
		cup(f, x + 0.6 * (luck(i * 7 + k) - 0.5) * 2, z + 0.6 * (luck(i * 5 + k) - 0.5) * 2, i * 9 + k);
}

/** A paper cup or a napkin on the ground. */
export function cup(f: Form, x: number, z: number, i: number, y = 0.03): void {
	const turn = luck(i) * 6.3;
	const [c, s] = [Math.cos(turn) * 0.06, Math.sin(turn) * 0.06];
	f.of('paint', luck(i + 4) > 0.6 ? 0xe8e6de : luck(i + 5) > 0.5 ? 0x86b6dd : 0xb8322a, 0.8);
	if (luck(i + 2) > 0.45)
		f.rod(
			[
				[x - c, y + 0.03, z - s],
				[x + c, y + 0.035, z + s]
			],
			0.033,
			6
		);
	else
		f.quad(
			[x - c, y, z - s],
			[x - s, y + 0.01, z + c],
			[x + c, y, z + s],
			[x + s, y + 0.012, z - c]
		);
}

function cone(f: Form, x: number, z: number): void {
	const ring = (r: number, y: number, k: number): V3 => [
		x + Math.cos((k * Math.PI) / 4) * r,
		y,
		z + Math.sin((k * Math.PI) / 4) * r
	];
	for (const [y0, y1, r0, r1, colour] of [
		[0.03, 0.22, 0.13, 0.1, 0xe2521a],
		[0.22, 0.34, 0.1, 0.075, 0xe9e8e2],
		[0.34, 0.5, 0.075, 0.03, 0xe2521a]
	] as const) {
		f.of('paint', colour, 0.6);
		for (let k = 0; k < 8; k++)
			f.quad(ring(r0, y0, k + 1), ring(r0, y0, k), ring(r1, y1, k), ring(r1, y1, k + 1));
	}
	f.of('paint', 0x2a2b2c, 0.8);
	f.box([x - 0.17, 0, z - 0.17], [x + 0.17, 0.035, z + 0.17], 'b');
}

export function clutter(f: Form): void {
	// Racks along the eastern wall and by the southern gates, two bicycles to a hoop.
	const rack = (x: number, z: number, along: 'x' | 'z', n: number, seed: number) => {
		for (let i = 0; i < n; i++) {
			const u = i * 0.75;
			const [a, b] = along === 'x' ? [x + u, z] : [x, z + u];
			f.of('zinc', 0x8f9598, 0.45);
			const hoop: V3[] =
				along === 'x'
					? [
							[a, 0, b - 0.35],
							[a, 0.8, b - 0.35],
							[a, 0.8, b + 0.35],
							[a, 0, b + 0.35]
						]
					: [
							[a - 0.35, 0, b],
							[a - 0.35, 0.8, b],
							[a + 0.35, 0.8, b],
							[a + 0.35, 0, b]
						];
			f.rod(hoop, 0.02, 5);
			if (luck(seed + i) > 0.24)
				bicycle(
					f,
					a + (along === 'x' ? 0.13 : 0.1 * luck(i)),
					b + (along === 'z' ? 0.13 : 0.1 * luck(i)),
					along === 'x' ? Math.PI / 2 : 0,
					seed + i
				);
		}
	};
	rack(84.9, 8.5, 'z', 13, 3);
	rack(38, 63.6, 'x', 15, 57);
	const bins: [number, number][] = [
		[82.4, 12],
		[82.4, -33],
		[77, -9],
		[57.4, 57],
		[70, -52],
		[-20.2, 60.4],
		[60, 50],
		[77.4, 32],
		[84.6, 26],
		[66, 60.6]
	];
	bins.forEach(([x, z], i) => bin(f, x, z, i));
	for (let i = 0; i < 6; i++) cone(f, 79 - i * 1.1, -46.4 + 0.3 * luck(i));
	for (let i = 0; i < 90; i++) cup(f, 60 + luck(i + 200) * 22, -44 + luck(i + 300) * 100, i);
}
