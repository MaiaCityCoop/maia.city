// The source spreads its fingers straight; those of a hand that hangs lie together and are half
// bent, the outer ones more. Each joint turns what lies beyond it, from the tip inwards.
import { Quaternion, Vector3 } from 'three';
import { joint, type Source } from './source';

/** Per finger how much of its spread goes, and how far its three joints bend, in degrees. */
const REST: Record<number, { close: number; bend: [number, number, number] }> = {
	1: { close: 0.62, bend: [0, 6, 10] },
	2: { close: 0.95, bend: [5, 11, 6] },
	3: { close: 0, bend: [9, 14, 8] },
	4: { close: 1, bend: [12, 16, 9] },
	5: { close: 1.1, bend: [15, 17, 9] }
};
const STILL = new Quaternion();
const turn = (axis: Vector3, degrees: number) =>
	new Quaternion().setFromAxisAngle(axis, (degrees * Math.PI) / 180);

function bent(s: Source, p: Float64Array, side: 'l' | 'r'): void {
	const at = (name: string) => new Vector3(...joint(s, p, `${side}-${name}`));
	const own = side === 'l' ? 'L' : 'R';
	const along = at('finger-3-3').sub(at('finger-3-1')).normalize();
	const across = at('finger-2-1').sub(at('finger-5-1')).normalize();
	// Out of the palm, to where the fingers bend.
	const palm = new Vector3().crossVectors(across, along).multiplyScalar(side === 'r' ? 1 : -1);
	palm.normalize();
	for (const [finger, { close, bend }] of Object.entries(REST)) {
		const joints = [1, 2, 3].map((k) => at(`finger-${finger}-${k}`));
		const way = joints[2]!.clone().sub(joints[0]!).normalize();
		const gather = new Quaternion().slerpQuaternions(
			STILL,
			new Quaternion().setFromUnitVectors(way, along),
			close
		);
		// The thumb bends across the palm, the others into it.
		const axis = new Vector3().crossVectors(along, palm).normalize();
		const turns = bend.map((degrees) => turn(axis, degrees));
		turns[0]!.multiply(gather);
		const held = [1, 2, 3].map((k) => s.bone(`finger${finger}-${k}.${own}`));
		for (const i of new Set(held.flatMap((map) => [...map.keys()]))) {
			const q = new Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
			let beyond = 0;
			for (const k of [2, 1, 0]) {
				beyond = Math.min(beyond + (held[k]!.get(i) ?? 0), 1);
				q.sub(joints[k]!).applyQuaternion(STILL.clone().slerp(turns[k]!, beyond)).add(joints[k]!);
			}
			q.toArray(p, i * 3);
		}
	}
}

/** Puts both hands of a body to rest. */
export function rested(s: Source, p: Float64Array): Float64Array {
	bent(s, p, 'l');
	bent(s, p, 'r');
	return p;
}
