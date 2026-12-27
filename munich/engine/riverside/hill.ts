// The hill of the Monopteros. It is made ground, heaped up for the temple in 1836, and the baked
// terrain is far too coarse to hold it, so it is told here as a sum: whoever walks up asks
// hillAt(), and this file draws the grass on it.
import { BufferAttribute, BufferGeometry, MeshStandardMaterial } from 'three';
import type { Pt } from '../../city/geo';
import { weathered } from '../surface';

export const HILL = {
	at: [1148.7, -1387.8] as Pt,
	/** Published as about 15 metres; the flat top and the foot are by eye. */
	high: 14,
	top: 8.5,
	/** It runs out further to the west, where people sit on the meadow and look at the towers. */
	foot: (turn: number) => 44 + 10 * Math.cos(turn - Math.PI) ** 2 * (Math.cos(turn) < 0 ? 1 : 0)
};
export const HILL_REACH = 56;

/** Metres the hill adds to the land at a place. */
export function hillAt(x: number, z: number): number {
	const [u, v] = [x - HILL.at[0], z - HILL.at[1]];
	const far = Math.hypot(u, v);
	if (far > HILL_REACH) return 0;
	const foot = HILL.foot(Math.atan2(v, u));
	const t = Math.min(Math.max((far - HILL.top) / (foot - HILL.top), 0), 1);
	return HILL.high * (1 - t * t * (3 - 2 * t));
}

/** Its slope as one sheet that ends flush with the meadow. */
export function hillShape(land: (x: number, z: number) => number): BufferGeometry {
	const [rings, sides] = [30, 72];
	const pos: number[] = [];
	const nor: number[] = [];
	const index: number[] = [];
	const [cx, cz] = HILL.at;
	const high = (x: number, z: number) => {
		const far = Math.hypot(x - cx, z - cz);
		// Its last metres dive under the meadow, so no edge can be seen there.
		return land(x, z) + hillAt(x, z) - 0.25 * Math.max(far / HILL_REACH - 0.86, 0) * 8;
	};
	for (let i = 0; i <= rings; i++)
		for (let k = 0; k <= sides; k++) {
			const a = (k / sides) * Math.PI * 2;
			const r = (i / rings) * HILL_REACH;
			const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
			pos.push(x, high(x, z), z);
			const [dx, dz] = [high(x + 0.5, z) - high(x - 0.5, z), high(x, z + 0.5) - high(x, z - 0.5)];
			const l = Math.hypot(dx, 1, dz);
			nor.push(-dx / l, 1 / l, -dz / l);
			if (i === rings || k === sides) continue;
			const p = i * (sides + 1) + k;
			index.push(p, p + 1, p + sides + 1, p + 1, p + sides + 2, p + sides + 1);
		}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
	g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
	g.setIndex(index);
	return g;
}

/** Short park grass: clumps, dry patches, and the bare track people have worn straight up. */
export const hillGrass = (): MeshStandardMaterial =>
	weathered(new MeshStandardMaterial({ color: 0x5d6b35, roughness: 1 }), {
		soak: 0.35,
		colour: /* glsl */ `
			vec2 hill = vCity.xz - vec2(${HILL.at[0]}, ${HILL.at[1]});
			float clump = cityNoise(vCity.xz * 5.3), wide = cityNoise(vCity.xz * 0.21);
			// Tufts at three sizes, each turned against the last, so no weave can be seen in them.
			vec2 a = mat2(0.8, 0.6, -0.6, 0.8) * vCity.xz, b = mat2(0.28, 0.96, -0.96, 0.28) * vCity.xz;
			float px = length(fwidth(vCity.xz));
			float tuft = cityNoise(a * 13.0) + 0.6 * cityNoise(b * 29.0) + 0.4 * cityNoise(a * 71.0);
			float blade = mix(0.5, tuft * 0.5, 1.0 - smoothstep(0.012, 0.06, px));
			diffuseColor.rgb *= 0.62 + 0.4 * wide + 0.22 * clump + 0.7 * (blade - 0.5);
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.2, 0.09), 0.45 * smoothstep(0.55, 0.85, wide));
			float worn = abs(hill.y - hill.x * 0.35 + 1.2 * sin(hill.x * 0.21));
			float bare = (1.0 - smoothstep(0.4, 1.3, worn + 0.8 * clump)) * step(hill.x, -7.0);
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.165, 0.115), 0.75 * bare);`
	});
