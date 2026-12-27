// The light on whatever stands in a stairwell. The picture for reflections was taken in the middle
// of the hall, and the baked light ends at the top step; steel and stone that reach up to the
// pavement stand in the open air and need the sky.
import { BufferAttribute, type BufferGeometry, type MeshPhysicalMaterial } from 'three';
import type { Well } from '../plan';
import { type Turn, wellFrame } from './shape';

/** Told to every corner whose stairs lead to another floor: no sky is near. */
const NONE = -99;

/** Gives every corner the metres it stands over the pavement its own stairs lead to. */
export function underSky(
	g: BufferGeometry,
	wells: readonly Well[],
	turn: Turn,
	y: number
): BufferGeometry {
	const frames = wells.map((w) => {
		const { at, up, run, high } = wellFrame(w, turn, y);
		return { foot: at(0, 0), up, run, high: w.to === 'street' ? high : null };
	});
	const place = g.getAttribute('position');
	const over = new Float32Array(place.count).fill(NONE);
	for (let i = 0; i < place.count; i++) {
		let least = Infinity;
		for (const { foot, up, run, high } of frames) {
			const [dx, dz] = [place.getX(i) - foot[0], place.getZ(i) - foot[1]];
			const along = dx * up[0] + dz * up[1];
			const off = Math.abs(dz * up[0] - dx * up[1]) + Math.max(-along, along - run, 0);
			if (off >= least) continue;
			least = off;
			over[i] = high === null ? NONE : place.getY(i) - high;
		}
	}
	return g.setAttribute('aOver', new BufferAttribute(over, 1));
}

const LIT_HERE = 'vec3 roomLit = lightAt(vRoom, roomNormal);';
const OUTDOORS = /* glsl */ `
	vec3 openAir = uOutSky * (0.5 + 0.5 * roomNormal.y) + uOutLand * (0.5 - 0.5 * roomNormal.y);
	roomLit = mix(roomLit, max(roomLit, openAir), smoothstep(-1.7, 0.1, vOver));`;

/**
 * Brushed metal scatters widely, so half of what it sends back comes from all around and not from
 * one direction; steel under the open sky would shine red from the hall's ceiling.
 */
export function ownLight(m: MeshPhysicalMaterial): MeshPhysicalMaterial {
	const before = m.onBeforeCompile;
	const key = m.customProgramCacheKey();
	m.onBeforeCompile = (shader, renderer) => {
		before.call(m, shader, renderer);
		if (!shader.fragmentShader.includes(LIT_HERE))
			throw new Error('the rooms have changed their light');
		shader.vertexShader = shader.vertexShader
			.replace('void main() {', 'attribute float aOver;\nvarying float vOver;\nvoid main() {')
			.replace('#include <project_vertex>', '#include <project_vertex>\nvOver = aOver;');
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'void main() {',
				'uniform vec3 uOutSky, uOutLand;\nvarying float vOver;\nvoid main() {'
			)
			.replace(LIT_HERE, `${LIT_HERE}${OUTDOORS}`)
			.replace(
				/uMirrored\) \* roofed/g,
				'0.0) * roofed; radiance = mix(radiance, roomLit * roofed, 0.5)'
			);
	};
	m.customProgramCacheKey = () => `${key} own light`;
	return m;
}
