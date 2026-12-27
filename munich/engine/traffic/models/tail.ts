// The back of a car: the rear glass with its round corners in a black field, the lip of the roof over
// it, the lines around the lid, the doors of a van, and the point in which the side glass ends.
import type { Face, Patch } from './bodies';
import type { Skin } from './body';
import { onEnd } from './panels';
import type { P3, Shape, Stuff } from './shape';

/** Half a sheet of glass around the middle of the tail, its outer corners round. */
function pane(
	shape: Shape,
	skin: Skin,
	stuff: Stuff,
	wide: (y: number) => number,
	[y0, y1]: [number, number],
	round: number,
	out: number,
	from = 0
): void {
	const at = (y: number): P3[] => {
		const near = Math.min(y - y0, y1 - y, round);
		const cut = round - Math.sqrt(Math.max(round * round - (round - near) ** 2, 0));
		const end = wide(y) - cut;
		const start = from ? from + cut : 0;
		return Array.from({ length: 6 }, (_, i) =>
			skin.onEnd(1, start + ((end - start) * i) / 5, y, out)
		);
	};
	const high = y1 - y0 - 2 * round;
	const up = [0, 0.15, 0.45, 1].map((t) => t * round);
	const heights = [
		...up.map((t) => y0 + t),
		y0 + round + high / 2,
		...up.toReversed().map((t) => y1 - t)
	];
	shape.of(stuff);
	for (let k = 0; k + 1 < heights.length; k++) {
		const [low, top] = [at(heights[k]!), at(heights[k + 1]!)];
		for (let i = 0; i < 5; i++) shape.quad(low[i + 1]!, low[i]!, top[i]!, top[i + 1]!);
	}
}

const box = (x0: number, y0: number, x1: number, y1: number): Patch => [
	[x0, y0],
	[x1, y0],
	[x1, y1],
	[x0, y1]
];

/** The grip over the plate, the lines around the lid, the exhaust under the apron. */
export function rear(shape: Shape, skin: Skin, face: Face): void {
	const { b } = skin;
	const on = (stuff: Stuff, x0: number, y0: number, x1: number, y1: number, out = 0.004) => {
		const cells: [number, number] = [x1 - x0 > 0.1 ? 4 : 1, y1 - y0 > 0.1 ? 4 : 1];
		onEnd(shape.of(stuff), skin, 1, box(x0, y0, x1, y1), cells, out);
	};
	if (b.length > 5) {
		doors(shape, skin, on);
		return;
	}
	const [plate, crease] = [face.plates[1], b.tail[6]![1]];
	on('plastic', 0, plate + 0.075, 0.2, plate + 0.1, 0.02);
	const low = face.tail[0]![1];
	if (low - crease > 0.03) on('inside', 0.56, crease, 0.565, low);
	if (b.hatch) hatch(shape, skin);
	if (!face.grille) return;
	const y = b.tail[9]![1] + 0.05;
	const [x, , z] = skin.onEnd(1, 0.52, y + 0.03, 0);
	shape.of('steel').bar([x, y, z + 0.12], [x, y, z - 0.012], 0.032, 0.034, 10);
	shape.of('inside').bar([x, y, z + 0.12], [x, y, z - 0.004], 0.028, 0.028, 10, true);
}

/** Half the width of the black field at a height, a bit less than where the metal begins. */
function field(skin: Skin): { at: (y: number) => number; low: number; high: number } {
	const [foot, head] = skin.end(1, 1, [5, 6]).map((row) => row[1]!) as [P3, P3];
	const middle = skin.end(1, 1, [5, 6]).map((row) => row[0]!) as [P3, P3];
	const [low, high] = [Math.max(foot[1], middle[0][1]), Math.min(head[1], middle[1][1])];
	const at = (y: number) => {
		const t = Math.min(Math.max((y - foot[1]) / (head[1] - foot[1]), 0), 1);
		return (foot[0] + (head[0] - foot[0]) * t) * (10 / 12);
	};
	return { at, low, high };
}

/** The glass of a hatch, its wiper, and the lip that the roof ends in, with a lamp under it. */
function hatch(shape: Shape, skin: Skin): void {
	const { at, low, high } = field(skin);
	pane(shape, skin, 'glass', (y) => at(y) - 0.035, [low + 0.03, high - 0.02], 0.055, 0.004);
	const p = (x: number, y: number, out: number) => skin.onEnd(1, x, y, out);
	shape.of('plastic').bar(p(0, low + 0.02, 0.012), p(0.3, low + 0.085, 0.014), 0.011, 0.007, 5);
	shape.bar(p(0.02, low + 0.06, 0.01), p(0.42, low + 0.075, 0.01), 0.006, 0.006, 4);
	lip(shape, skin, high, 6);
	corner(shape, skin);
}

/** The foot of the last side window rises to its end, so the glass runs out in a point. */
function corner(shape: Shape, skin: Skin): void {
	const [end, long, n] = [skin.b.windows[1] + 0.004, 0.34, 5];
	const at = (i: number, up: number, out: number): P3 => {
		const u = end - long + (long * i) / n;
		const foot = skin.section(u)[4]![1];
		return skin.onSide(u, foot + (up ? 0.026 + 0.15 * (i / n) ** 1.6 + (up - 1) : -0.006), out);
	};
	for (let i = 0; i < n; i++) {
		shape
			.of('paint')
			.quad(at(i, 0, 0.004), at(i + 1, 0, 0.004), at(i + 1, 1, 0.004), at(i, 1, 0.004));
		shape.of('plastic');
		shape.quad(at(i, 1, 0.004), at(i + 1, 1, 0.004), at(i + 1, 1.016, 0.004), at(i, 1.016, 0.004));
	}
}

function lip(shape: Shape, skin: Skin, high: number, n: number): void {
	const roof = skin.b.tail[2]![1];
	const wide = skin.end(1, 1, [6])[0]![1]![0] - 0.05;
	const row = (i: number): [P3, P3, P3, P3] => {
		const x = (wide * i) / n;
		const drop = 0.03 * (i / n) ** 4;
		const far = 0.075 * (1 - 0.45 * (i / n) ** 5);
		const top = skin.onEnd(1, x, roof - drop, 0.001);
		const under = skin.onEnd(1, x, high - 0.012 - drop, 0);
		const edge = Math.min(top[2], under[2]) - far;
		return [top, [x, roof - 0.014 - drop, edge], [x, roof - 0.032 - drop, edge + 0.006], under];
	};
	for (let i = 0; i < n; i++) {
		const [a, c] = [row(i), row(i + 1)];
		for (let k = 0; k < 3; k++) {
			shape.of(k < 2 ? 'paint' : 'inside');
			shape.quad(a[k]!, c[k]!, c[k + 1]!, a[k + 1]!);
		}
		if (i > 1 || n < 6) continue;
		const lamp = (q: P3, y: number): P3 => [q[0], q[1] + y, q[2] - 0.006];
		shape.of('taillight');
		shape.quad(lamp(a[2], 0.014), lamp(c[2], 0.014), lamp(c[2], 0.003), lamp(a[2], 0.003));
	}
}

/** Two doors with their hinges, and on a van for people a window in each. */
function doors(
	shape: Shape,
	skin: Skin,
	on: (stuff: Stuff, x0: number, y0: number, x1: number, y1: number, out?: number) => void
): void {
	on('inside', 0, 0.62, 0.006, 2.42);
	on('inside', 0.77, 0.62, 0.776, 2.42);
	on('inside', 0, 2.42, 0.776, 2.427);
	for (const y of [0.86, 1.4, 2.2]) on('plastic', 0.745, y, 0.81, y + 0.07, 0.02);
	on('plastic', 0.03, 1.02, 0.17, 1.06, 0.022);
	on('taillight', 0, 2.385, 0.14, 2.41, 0.01);
	if (skin.b.blind !== undefined) return;
	pane(shape, skin, 'plastic', () => 0.68, [1.3, 2.02], 0.07, 0.004, 0.07);
	pane(shape, skin, 'glass', () => 0.65, [1.33, 1.99], 0.055, 0.008, 0.1);
}

/** What of all that still counts further off. */
export function sketch(shape: Shape, skin: Skin): void {
	const { b } = skin;
	if (b.hatch) lip(shape, skin, field(skin).high, 1);
	if (b.length < 5) return;
	onEnd(shape.of('inside'), skin, 1, box(0, 0.62, 0.007, 2.42), [1, 3], 0.012);
	if (b.blind !== undefined) return;
	onEnd(shape.of('glass'), skin, 1, box(0.09, 1.32, 0.66, 2), [1, 2], 0.012);
}
