// Coaches in the open halls of the bus station: they stand nose out between the pillars, some bays
// are empty. No name is on any of them.
import type { Form, Stuff } from '../kit/form';

const PAINT = [0xe8e8e4, 0x1f4f86, 0xd9dcdc, 0x7a1f1c, 0xe0ddd2, 0x2f5d46, 0x33373b];
const GLASS: Stuff = { kind: 'glass', colour: 0x14191c, rough: 0.08 };
const DARK: Stuff = { kind: 'plain', colour: 0x1b1d1f, rough: 0.7 };
const LAMP: Stuff = { kind: 'plain', colour: 0xe9ecec, rough: 0.15 };

const luck = (n: number): number => {
	const v = Math.sin(n * 91.7) * 43758.5453;
	return v - Math.floor(v);
};

/** One coach whose nose is at `s` and looks south; its rear is lost in the dark of the hall. */
function coach(f: Form, s: number, ground: number, t: number, colour: number): void {
	const y = (h: number) => ground + h;
	const [half, back] = [1.26, s + 3.2];
	f.of({ kind: 'plain', colour, rough: 0.3 });
	f.box([s, y(0.62), t - half], [back, y(3.5), t + half], 'e');
	f.box([s + 0.35, y(3.5), t - half + 0.18], [back, y(3.66), t + half - 0.18], 'eb');
	f.of(DARK).box([s + 0.03, y(0.3), t - half + 0.04], [back, y(0.62), t + half - 0.04], 'e');
	// Windscreen, the panes along both sides, lamps, and the mirrors like a snail's horns.
	f.of(GLASS).box([s - 0.02, y(1.35), t - half + 0.07], [s, y(3.2), t + half - 0.07], 'e');
	for (const side of [-1, 1]) {
		const [a, b] = [t + side * half, t + side * (half + 0.015)].sort((p, q) => p - q) as [
			number,
			number
		];
		f.of(GLASS).box([s + 0.25, y(1.75), a], [back, y(3.1), b], 'e');
		const [c, d] = [t + side * 1.12, t + side * 0.76].sort((p, q) => p - q) as [number, number];
		f.of(LAMP).box([s - 0.02, y(0.78), c], [s, y(0.95), d], 'e');
		const [m, n] = [t + side * 1.2, t + side * 1.42].sort((p, q) => p - q) as [number, number];
		f.of(DARK).box([s - 0.34, y(2.35), m], [s - 0.2, y(2.85), n]);
		f.box([s - 0.24, y(2.85), Math.min(m, n)], [s + 0.05, y(2.92), Math.max(m, n)]);
	}
}

/** `wall` gives the front of the hall at `t`; pillars stand every `bay` metres from `from` on. */
export function coaches(
	f: Form,
	ground: number,
	wall: (t: number) => number,
	{ from, to, bay }: { from: number; to: number; bay: number }
): void {
	for (let t = from + bay / 2, i = 0; t < to; t += bay, i++) {
		if (luck(i + 3) < 0.42) continue;
		coach(f, wall(t) - 1.1 - luck(i) * 0.7, ground, t, PAINT[Math.floor(luck(i + 9) * 7)]!);
	}
}
