// Who sits and stands behind the windows. Through dark glass one sees no more of them than a head,
// shoulders and the colour of a coat, so that is all there is.
import type { BufferGeometry } from 'three';
import { chance } from '../../people/random';
import { Form, type P3, type Stuff } from '../../under/form';
import { zones } from '../../under/trains/body';
import type { Make } from '../../under/trains/makes';

const COATS: P3[] = [
	[0.02, 0.025, 0.04],
	[0.1, 0.1, 0.1],
	[0.3, 0.28, 0.25],
	[0.03, 0.07, 0.16],
	[0.24, 0.04, 0.035],
	[0.07, 0.1, 0.05],
	[0.42, 0.42, 0.4]
];
const SKIN: P3[] = [
	[0.52, 0.31, 0.22],
	[0.42, 0.24, 0.16],
	[0.16, 0.08, 0.05]
];
const HAIR: P3[] = [
	[0.015, 0.011, 0.01],
	[0.07, 0.035, 0.018],
	[0.25, 0.15, 0.06],
	[0.32, 0.31, 0.3]
];
const cloth = (colour: P3): Stuff => ({ colour, rough: 0.9, inside: 1 });

/** An egg round a middle, `r` wide and `h` high. */
function egg(f: Form, [x, y, z]: P3, r: number, h: number): void {
	const rows = Array.from({ length: 5 }, (_, i) => {
		const a = (i / 4) * Math.PI;
		return Array.from({ length: 7 }, (_, k): P3 => {
			const b = (k / 6) * Math.PI * 2;
			const w = Math.max(Math.sin(a), 0.02) * r;
			return [x + Math.cos(b) * w, y - Math.cos(a) * h, z - Math.sin(b) * w];
		});
	});
	f.grid(rows, true);
}

function rider(f: Form, x: number, foot: number, z: number, seed: number): void {
	const pick = <T>(list: T[], n: number): T => list[Math.floor(chance(seed, n) * list.length)]!;
	const head = foot + 0.13 * chance(seed, 4);
	f.of(cloth(pick(COATS, 1)));
	egg(f, [x, head - 0.52, z], 0.235, 0.36);
	f.of(cloth(pick(SKIN, 2)));
	egg(f, [x, head - 0.02, z], 0.098, 0.135);
	f.of(cloth(pick(HAIR, 3)));
	egg(f, [x * 0.985, head + 0.035, z - 0.012], 0.106, 0.105);
}

/** About half of the seats at the windows are taken, and a few people stand by the doors. */
export function ridersOf(m: Make): BufferGeometry {
	const f = new Form();
	let n = Math.round(m.long * 10);
	for (const { from, to, kind } of zones(m)) {
		if (kind !== 'window') continue;
		for (const side of [-1, 1])
			for (const u of [0.24, 0.76])
				if (chance(++n, 7) < 0.5) rider(f, side * 1.02, m.floor + 1.18, from + (to - from) * u, n);
	}
	for (const door of m.doors)
		for (const side of [-1, 1])
			if (chance(++n, 8) < 0.55)
				rider(f, side * (0.5 + 0.4 * chance(n, 9)), m.floor + 1.62, door + chance(n, 10) - 0.5, n);
	return f.build();
}
