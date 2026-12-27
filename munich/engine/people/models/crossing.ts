// Traffic lights: a post with lenses for the cars, a smaller pair for people, and on wide roads an
// arm that holds a second set over the lanes. Who drives towards it looks to its +z side.
import { Shape, type V3 } from './shape';
import { CODE, of, STEEL, type Stuff } from './stuff';

const lens = (code: number, colour: number): Stuff => ({ colour, code, gloss: 0.85 });
const HOUSING: Stuff = { colour: 0x1c2422, gloss: 0.4 };

function disc(s: Shape, [x, y, z]: V3, r: number, way: 1 | -1, sides: number): void {
	const points = Array.from({ length: sides }, (_, i): V3 => {
		const a = (i / sides) * Math.PI * 2 * way;
		return [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
	});
	s.cap({ points }, true);
}

/** Three lenses under each other with short hoods, looking to +z. */
function head(s: Shape, [x, y, z]: V3, fine: boolean): void {
	of(s, HOUSING).box([x, y, z], [0.34, 0.98, 0.2]);
	const lenses = [
		[CODE.red, 0xff2a1a],
		[CODE.amber, 0xffa011],
		[CODE.green, 0x19e08a]
	] as const;
	lenses.forEach(([code, colour], i) => {
		const h = y + 0.31 - i * 0.31;
		of(s, lens(code, colour));
		disc(s, [x, h, z + 0.103], 0.1, 1, fine ? 12 : 6);
		if (!fine) return;
		of(s, HOUSING);
		const arc = (d: number): V3[] =>
			Array.from({ length: 7 }, (_, k): V3 => {
				const a = (k / 6) * Math.PI;
				return [x + Math.cos(a) * 0.12, h + Math.sin(a) * 0.12, z + 0.1 + d];
			});
		const [back, front] = [arc(0), arc(0.17)];
		for (let k = 0; k < 6; k++) {
			s.quad(back[k]!, front[k]!, front[k + 1]!, back[k + 1]!);
			s.quad(back[k + 1]!, front[k + 1]!, front[k]!, back[k]!);
		}
	});
}

/** The red and the green figure, for people who cross in front of the waiting cars. */
function figures(s: Shape, y: number, fine: boolean): void {
	for (const side of [-1, 1] as const) {
		const x = side * 0.2;
		of(s, HOUSING).box([x, y, 0], [0.2, 0.62, 0.3]);
		(
			[
				[CODE.stop, 0xff2a1a, 0.15],
				[CODE.walk, 0x19e08a, -0.15]
			] as const
		).forEach(([code, colour, dy]) => {
			of(s, lens(code, colour));
			const face = side * 0.303;
			const points = Array.from({ length: fine ? 12 : 6 }, (_, i, all = fine ? 12 : 6): V3 => {
				const a = (i / all) * Math.PI * 2 * -side;
				return [face, y + dy + Math.sin(a) * 0.1, Math.cos(a) * 0.1];
			});
			const n = points.length;
			for (let i = 1; i + 1 < n; i++) s.face(points[0]!, points[i]!, points[i + 1]!);
		});
	}
}

export function signal(fine: boolean): Shape {
	const s = of(new Shape(), STEEL);
	s.turned(
		[0, 0, 0],
		[
			[0.075, 0],
			[0.075, 3.5],
			[0, 3.52]
		],
		fine ? 9 : 5
	);
	head(s, [0, 2.95, 0.19], fine);
	figures(s, 2.35, fine);
	if (fine) of(s, { colour: 0xd9b400, gloss: 0.4 }).box([0.08, 1.05, 0], [0.09, 0.16, 0.12]);
	return s;
}

/** Five and a half metres high, the arm to the left of who drives towards it. */
export function signalArm(fine: boolean): Shape {
	const s = of(new Shape(), STEEL);
	s.turned(
		[0, 0, 0],
		[
			[0.11, 0],
			[0.09, 5.4],
			[0, 5.42]
		],
		fine ? 9 : 5
	);
	s.tube(
		[
			[0, 5.2, 0],
			[-1.2, 5.55, 0],
			[-4.4, 5.6, 0]
		],
		[0.07, 0.06, 0.045],
		fine ? 7 : 4
	);
	head(s, [-4.1, 5.35, 0.14], fine);
	head(s, [0, 2.95, 0.22], fine);
	figures(s, 2.35, fine);
	return s;
}
