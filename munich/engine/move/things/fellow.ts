// A passenger as a thing of the garage: the city's own people, dressed from their own wardrobe,
// brought into one pose for good and painted with the vehicles' materials. Seen from the seat
// behind, that is all a passenger does anyway.
import { BufferAttribute, BufferGeometry, type Matrix4, Vector3 } from 'three';
import { armsOf, type Cut, legsOf, PAINT, trunkOf } from '../../people/models/body';
import { type Hair, hairOf, headOf } from '../../people/models/head';
import type { Shape as Person } from '../../people/models/shape';
import { isMeasured } from '../../people/measured';
import { B, moved, type Pose, solve } from '../../people/motion/bones';
import { type P3, Shape, STUFF, type Stuff } from '../../traffic/models/shape';

type Figure = {
	cut: Cut;
	hair: Hair;
	colour: Stuff;
	/** Both arms at the phone in the lap, folded, or one hand on the pole. */
	pose: Pose;
	legs: Stuff;
	/** Without legs: those on pedals move, and belong to the bicycle. */
	bust?: boolean;
};

const SEATED: Pose = {
	shift: [0, -0.4, 0.02],
	hips: [0.05, 0, 0],
	thighL: [1.5, 0.12, 0],
	shinL: [-1.5, 0, 0],
	thighR: [1.5, -0.1, 0],
	shinR: [-1.38, 0, 0],
	footR: [-0.1, 0, 0]
};
const LAP: Pose = {
	...SEATED,
	upperL: [0.32, 0, -0.08],
	foreL: [0.85, -0.45, 0.1],
	upperR: [0.32, 0, 0.08],
	foreR: [0.8, 0.5, -0.1]
};
/** Reading in the hand: the head is down, as most heads in a tram are. */
const PHONE: Pose = {
	...SEATED,
	chest: [-0.1, 0, 0],
	head: [-0.42, 0.05, 0],
	upperL: [0.3, 0, -0.08],
	foreL: [0.9, -0.5, 0.1],
	upperR: [0.5, 0, 0.12],
	foreR: [1.5, 0.35, -0.1]
};
const WINDOW: Pose = { ...LAP, chest: [0.02, 0.12, 0], head: [-0.03, 0.75, 0.05] };
const POLE: Pose = {
	shift: [0.025, -0.012, 0],
	hips: [0, 0.05, 0.05],
	chest: [0.02, 0, -0.06],
	head: [-0.12, 0.2, 0.02],
	thighL: [0.12, 0.06, -0.12],
	shinL: [-0.2, 0, 0],
	thighR: [0, -0.05, -0.07],
	upperR: [1.75, 0, 0.35],
	foreR: [0.85, 0, 0],
	upperL: [0.05, 0, -0.08],
	foreL: [0.25, 0, 0]
};

/** The first ones sit, the last ones stand. */
export const FIGURES: readonly Figure[] = [
	{ cut: 'jacket', hair: 'short', colour: 'helmet', pose: LAP, legs: 'trousers' },
	{ cut: 'shirt', hair: 'long', colour: 'helmet', pose: PHONE, legs: 'trousers' },
	{ cut: 'coat', hair: 'bun', colour: 'leather', pose: WINDOW, legs: 'box' },
	{ cut: 'jacket', hair: 'beanie', colour: 'leather', pose: PHONE, legs: 'box' },
	{ cut: 'puffer', hair: 'short', colour: 'grey', pose: LAP, legs: 'leather' },
	{ cut: 'jacket', hair: 'short', colour: 'leather', pose: POLE, legs: 'trousers' },
	{ cut: 'coat', hair: 'long', colour: 'helmet', pose: POLE, legs: 'leather' }
];
export const SITTING = 5;

function stuffOf(paint: number, f: Figure): Stuff {
	switch (paint) {
		case PAINT.skin:
			return 'skin';
		case PAINT.hair:
			return f.colour;
		case PAINT.top:
		case PAINT.open:
			return 'shirt';
		case PAINT.bottom:
			return f.legs;
		case PAINT.shirt:
		case PAINT.white:
		// The measured head has eyes of its own.
		case PAINT.eye:
			return 'white';
		case PAINT.accent:
			return 'box';
		default:
			return 'leather';
	}
}

/** From the people's frame, face to the north, into a vehicle's: left, up, ahead. */
const turned = ({ x, y, z }: { x: number; y: number; z: number }): P3 => [-x, y, -z];

/** What the garage's material reads of every corner, filled part by part. */
type Corners = { position: number[]; normal: number[]; part: number[] };

function wear(to: Corners, part: Person, bones: Matrix4[], f: Figure): void {
	for (const { p, n, paint, hold } of part.corners) {
		const [a, b, share] = [bones[hold[0]]!, bones[hold[1]]!, hold[2]];
		to.position.push(...turned(moved(a, p).lerp(moved(b, p), share)));
		// A normal turns with the bone but does not move with it.
		const out = facing.set(...n).transformDirection(a);
		if (share > 0) out.lerp(other.set(...n).transformDirection(b), share).normalize();
		to.normal.push(...turned(out));
		to.part.push(STUFF[stuffOf(paint, f)], 0);
	}
}
const facing = new Vector3();
const other = new Vector3();

/** Eyes, brows and a mouth, which the people's own shader paints and this one does not know. */
function face(head: Matrix4, f: Figure): Shape {
	const s = new Shape();
	const put = (stuff: Stuff, x: number, y: number, z: number, half: P3) =>
		s.of(stuff).egg(turned(moved(head, [x, y, z])), half, 6, 4);
	const brow = f.colour === 'grey' ? 'grey' : 'leather';
	if (isMeasured()) {
		// Its lids stand before the eyes, its brows and lips further out than those of the grown one.
		for (const x of [-0.031, 0.031]) {
			put('leather', x, 1.6535, -0.0795, [0.0056, 0.0056, 0.003]);
			put(brow, x * 1.05, 1.678, -0.0915, [0.018, 0.003, 0.005]);
		}
		put('bellows', 0, 1.583, -0.1005, [0.022, 0.0018, 0.004]);
		return s;
	}
	for (const x of [-0.031, 0.031]) {
		put('white', x, 1.653, -0.082, [0.0125, 0.0058, 0.006]);
		put('leather', x, 1.6535, -0.087, [0.0052, 0.0052, 0.003]);
		put(brow, x, 1.677, -0.0878, [0.018, 0.003, 0.004]);
	}
	put('bellows', 0, 1.5915, -0.0985, [0.021, 0.0016, 0.004]);
	return s;
}

/** One figure in its pose, in the form of all the garage's models. */
export function fellow(f: Figure): BufferGeometry {
	const to: Corners = { position: [], normal: [], part: [] };
	const bones = solve(f.pose);
	const long = f.cut === 'puffer' || f.cut === 'coat' ? 'thick' : 'long';
	for (const part of [
		...(f.bust ? [] : [legsOf('trousers', false)]),
		trunkOf(f.cut, true),
		armsOf(long, true),
		headOf(true),
		hairOf(f.hair, true)
	])
		wear(to, part, bones, f);
	const traits = face(bones[B.head]!, f).build(60).toNonIndexed();
	for (const name of ['position', 'normal', 'part'] as const)
		for (const v of traits.attributes[name]!.array) to[name].push(v);
	const count = to.position.length / 3;
	const g = new BufferGeometry();
	const put = (name: string, data: Float32Array, size: number) =>
		g.setAttribute(name, new BufferAttribute(data, size));
	put('position', new Float32Array(to.position), 3);
	put('normal', new Float32Array(to.normal), 3);
	put('uv', new Float32Array(count * 2), 2);
	put('part', new Float32Array(to.part), 2);
	put('pivot', new Float32Array(count * 3), 3);
	g.setIndex(
		new BufferAttribute(
			Uint32Array.from({ length: count }, (_, i) => i),
			1
		)
	);
	return g;
}
