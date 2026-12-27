// Wood at the river: trunks the last flood has left on the gravel, and the roots that hold the
// banks of the Eisbach and hang from them into the water.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Spot = readonly [number, number, number];
/** A piece of grown wood from one place to another: it bows, thins out and is nowhere quite round. */
export function limb(from: Spot, to: Spot, thick: number, thin: number, bow: number, sides = 7) {
	const STEPS = 9;
	const [at, faces]: [number[], number[]] = [[], []];
	const way = new Vector3(...to).sub(new Vector3(...from));
	const side = new Vector3(0, 1, 0).cross(way).normalize();
	const up = way.clone().cross(side).normalize();
	for (let i = 0; i <= STEPS; i++) {
		const t = i / STEPS;
		const off = bow * (Math.sin(t * Math.PI) + 0.3 * Math.sin(t * 8.3 + thick * 90));
		// Wood keeps its girth for a while and runs out quickly at the end.
		const round = thin + (thick - thin) * (1 - t ** 1.4);
		for (let k = 0; k < sides; k++) {
			const a = (k / sides) * Math.PI * 2;
			const r = round * (1 + 0.16 * Math.sin(a * 2 + t * 5) + 0.09 * Math.sin(a * 3 - t * 11));
			const [c, d] = [Math.cos(a) * r + off, Math.sin(a) * r + off * 0.3];
			at.push(
				from[0] + way.x * t + side.x * c + up.x * d,
				from[1] + way.y * t + side.y * c + up.y * d,
				from[2] + way.z * t + side.z * c + up.z * d
			);
			if (i === STEPS) continue;
			const [n, m] = [i * sides + k, i * sides + ((k + 1) % sides)];
			faces.push(n, m, n + sides, m, m + sides, n + sides);
		}
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(at, 3));
	g.setIndex(faces);
	return g;
}

/** A tree the last flood has left: bare, bent, its roots still on, its branches broken short. */
export function driftwood(): BufferGeometry {
	const roots: Spot[] = [
		[-0.6, 0.13, 0.05],
		[-0.58, 0.05, -0.13],
		[-0.61, -0.04, 0.12],
		[-0.55, 0.09, 0.14],
		[-0.59, -0.05, -0.07]
	];
	const g = mergeGeometries([
		limb([-0.5, 0, 0], [0.5, 0.015, 0.03], 0.036, 0.008, 0.055, 9),
		...roots.map((to, i) => limb([-0.47, 0, 0], to, 0.021, 0.004, 0.012 * (i - 2), 5)),
		limb([0.02, 0.01, 0.05], [0.3, 0.13, 0.19], 0.014, 0.004, 0.02, 5),
		limb([0.2, 0.01, 0.04], [0.42, 0.06, -0.09], 0.01, 0.003, -0.015, 5),
		limb([-0.18, 0.01, 0.04], [-0.06, 0.1, -0.05], 0.011, 0.006, 0.004, 5)
	]);
	g.computeVertexNormals();
	return g;
}

/** Roots of a tree on the bank: from the turf they run down the slope, x, into the water. */
export function roots(): BufferGeometry {
	const g = mergeGeometries(
		Array.from({ length: 7 }, (_, i) => {
			const [wide, own] = [(i - 3) * 0.17, Math.sin(i * 12.7) * 0.5 + 0.5];
			const end: Spot = [0.75 + 0.5 * own, -0.75 - 0.35 * own, wide * 2.3 + 0.2 * (own - 0.5)];
			return limb([-0.25, 0.12, wide * 0.6], end, 0.045 + 0.05 * own, 0.012, 0.1 * (own - 0.4), 6);
		})
	);
	g.computeVertexNormals();
	return g;
}
