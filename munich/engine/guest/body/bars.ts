// The body as round bars: what a finger, an arm or a leg shades is worked out from these.
import { type Matrix4, Vector3, Vector4 } from 'three';
import {
	BODY,
	BONES,
	boneOf,
	handToBody,
	JOINTS,
	PALM,
	PER_SIDE,
	right,
	THUMB,
	trunk
} from './bones';
import { fromFinger, HAND, longOf, THUMB_ROOT, type V3 } from './hand/measure';

/** A multiple of eight: they are asked in groups that lie close together. */
export const BARS = 56;
/** Where the four bars of the right and of the left palm begin. */
export const PALMS = [16, 40] as const;

type Bar = { bone: number; from: V3; to: V3; thick: readonly [number, number] };
const mm = (a: number, b: number) => [a / 1000, b / 1000] as const;

/** A finger from joint to joint, a little under its skin so nothing shades itself. */
function finger(i: number): Bar[] {
	const f = HAND[i]!;
	const ends: V3[] = [
		...JOINTS[i]!.map((j) => j.at),
		handToBody(fromFinger(f, 0, longOf(f) - 8, -0.6))
	];
	const wide = i ? [9.6, 8.9, 8.1, 7.2] : [11, 9.4, 7.8];
	return ends.slice(1).map((to, j) => ({
		bone: PALM + boneOf(i, j),
		from: ends[j]!,
		to,
		thick: mm(wide[j]! * (i ? f.thick : 1), wide[j + 1]! * (i ? f.thick : 1))
	}));
}

function side(): Bar[] {
	const deep = (i: number, y: number, z: number): V3 =>
		handToBody([HAND[i]!.base[0] * (0.45 + 0.55 * (y / 90)), y, z]);
	const palm = [1, 2, 3, 4].map(
		(i): Bar => ({
			bone: PALM,
			from: deep(i, 14, 0),
			to: deep(i, 80, 0),
			thick: mm(12, 11)
		})
	);
	const [sx, sy, sz] = BODY.shoulder;
	const down = (d: number): V3 => [sx, sy - d, sz];
	const { upper, fore } = BODY;
	return [
		...[0, 1, 2, 3, 4].flatMap(finger),
		{
			bone: PALM + THUMB,
			from: handToBody(THUMB_ROOT),
			to: JOINTS[0]![0]!.at,
			thick: mm(12, 11.5)
		},
		// The ball of the thumb.
		{
			bone: PALM + THUMB,
			from: handToBody([-19, 24, -15]),
			to: handToBody([-35, 48, -21]),
			thick: mm(12, 10)
		},
		palm[3]!,
		palm[0]!,
		palm[1]!,
		palm[2]!,
		{ bone: right('fore'), from: down(upper), to: down(upper + fore * 0.5), thick: mm(43, 38) },
		{
			bone: right('twist'),
			from: down(upper + fore * 0.5),
			to: down(upper + fore),
			thick: mm(36, 25)
		},
		{ bone: right('upper'), from: down(0.03), to: down(upper), thick: mm(47, 43) },
		{ bone: right('collar'), from: BODY.collar, to: [sx - 0.03, sy, sz], thick: mm(50, 55) }
	];
}

function rest(): Bar[] {
	const [x, y, z] = BODY.hip;
	const [knee, ankle] = [y - BODY.thigh, BODY.ankle];
	const leg = (s: 0 | 1): Bar[] => {
		const on = (b: Parameters<typeof right>[0]) => right(b) + s * PER_SIDE;
		const k = s ? -x : x;
		return [
			{ bone: on('thigh'), from: [k, y - 0.06, z], to: [k, knee, z], thick: mm(86, 62) },
			{ bone: on('shin'), from: [k, knee, z], to: [k, ankle, z], thick: mm(58, 45) },
			{ bone: on('foot'), from: [k, 0.05, 0.03], to: [k, 0.035, -0.16], thick: mm(42, 34) }
		];
	};
	return [
		...leg(0),
		...leg(1),
		{ bone: trunk('hips'), from: [0, 0.93, 0], to: [0, 1.1, 0], thick: mm(125, 120) },
		{ bone: trunk('chest'), from: [0, 1.15, 0], to: [0, 1.38, 0], thick: mm(120, 115) }
	];
}

/** The bars where they are now, as the shader wants them. */
export class Bars {
	readonly ends = Array.from({ length: BARS * 2 }, () => new Vector4());
	/** A ball around each eight of them. */
	readonly balls = Array.from({ length: BARS / 8 }, () => new Vector4());
	readonly list: readonly Bar[];
	private readonly at = new Vector3();

	constructor() {
		const one = side();
		const twin = one.map(
			(b): Bar => ({
				...b,
				bone: b.bone + PER_SIDE,
				from: [-b.from[0], b.from[1], b.from[2]],
				to: [-b.to[0], b.to[1], b.to[2]]
			})
		);
		this.list = [...one, ...twin, ...rest()];
		if (this.list.length !== BARS || this.list.some((b) => b.bone >= BONES))
			throw new Error('the bars do not fit the bones');
	}

	/** `bulk` is how much thicker than bare the arms and legs are in their clothes. */
	update(bones: readonly Matrix4[], bulk = 1): void {
		const { ends, balls, list, at } = this;
		for (let i = 0; i < BARS; i++) {
			const { bone, from, to, thick } = list[i]!;
			const k = i % 24 > 19 || i >= 48 ? bulk : 1;
			at.set(...from).applyMatrix4(bones[bone]!);
			ends[i * 2]!.set(at.x, at.y, at.z, thick[0] * k);
			at.set(...to).applyMatrix4(bones[bone]!);
			ends[i * 2 + 1]!.set(at.x, at.y, at.z, thick[1] * k);
		}
		for (let g = 0; g < balls.length; g++) {
			at.set(0, 0, 0);
			for (let i = g * 16; i < g * 16 + 16; i++) {
				const e = ends[i]!;
				at.x += e.x / 16;
				at.y += e.y / 16;
				at.z += e.z / 16;
			}
			let far = 0;
			for (let i = g * 16; i < g * 16 + 16; i++) {
				const e = ends[i]!;
				far = Math.max(far, Math.hypot(e.x - at.x, e.y - at.y, e.z - at.z) + e.w);
			}
			balls[g]!.set(at.x, at.y, at.z, far);
		}
	}
}
