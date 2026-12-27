// A hand of few corners, for its shadow on the ground and its image in a dark window.
import { boneOf, BODY, handToBody, JOINTS, PALM } from '../bones';
import { Clay } from '../clay';
import { ARM, armHold } from '../cloth/coat';
import { ring, sheet } from '../cloth/sheet';
import { fromFinger, HAND, longOf, type V3 } from './measure';

const mix = (a: V3, b: V3, t: number): V3 => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t
];

export function plainHand(top: number): Clay {
	const clay = new Clay();
	HAND.forEach((f, i) => {
		const joints: V3[] = [
			...JOINTS[i]!.map((j) => j.at),
			handToBody(fromFinger(f, 0, longOf(f) - 2, 0))
		];
		const last = joints.length - 2;
		const r = 0.0085 * f.thick;
		sheet(clay, {
			stuff: 'skin',
			around: 5,
			rows: Array.from({ length: joints.length }, (_, k) => k),
			closed: true,
			at(u, v) {
				const k = Math.min(Math.floor(v), last);
				const [x, y, z] = mix(joints[k]!, joints[k + 1]!, v - k);
				const a = u * Math.PI * 2;
				const s = v > last + 0.9 ? r * 0.55 : r;
				return [x + Math.sin(a) * s, y, z + Math.cos(a) * s];
			},
			hold: (_u, v) => [[PALM + boneOf(i, Math.min(Math.floor(v), last)), 1]],
			uv: (u, v) => [u * 0.05, v * 0.03]
		});
	});
	const wrist = BODY.shoulder[1] - BODY.upper - BODY.fore;
	sheet(clay, {
		stuff: 'skin',
		around: 8,
		rows: 4 + (top - wrist > 0.1 ? 2 : 0),
		closed: true,
		at(u, v) {
			const end = wrist - 0.1;
			const y = top + (end - top) * v;
			const palm = Math.max((wrist - y) / 0.1, 0);
			const [w, d] = [ARM(y, 1) * (1 - 0.3 * palm), ARM(y, 2) * (1 + 0.42 * Math.min(palm * 2, 1))];
			const [x, z] = ring(u, w, d, d, 2.6);
			return [BODY.shoulder[0] + x, y, BODY.shoulder[2] + z];
		},
		hold: (_u, _v, [, y]) => (y < wrist + 0.01 ? [[PALM, 1]] : armHold(y)),
		uv: (u, v) => [u * 0.2, v * 0.2]
	});
	return clay;
}
