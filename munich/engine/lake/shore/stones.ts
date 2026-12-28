// The row of rough stones that holds the lawn against the water, as in every photograph of the
// lake: fist to head size, half sunk, wet and green at the foot, with gaps where the bank is flat
// and lies open to the ducks.
import {
	type BufferGeometry,
	IcosahedronGeometry,
	type MeshStandardMaterial,
	Vector3
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { material as photographed } from '../../materials';
import { chance } from '../../plants/species';
import { made } from '../../render/queue';
import { groundAt, LEVEL, PIERS, SHORE, toBank } from '../place';
import { beach, lumps } from './land';
import type { Spot } from './scatter';

export const SHAPES = 5;

/** A boulder as frost and water leave it: a few flat faces broken off a round lump. */
export function stone(seed: number, detail = 3): BufferGeometry {
	const geometry = mergeVertices(new IcosahedronGeometry(1, detail).deleteAttribute('uv'));
	geometry.deleteAttribute('normal');
	const whole = mergeVertices(geometry);
	const cuts = Array.from({ length: 9 }, (_, i) => {
		const turn = chance(seed, i) * Math.PI * 2;
		const y = chance(i, seed + 3) * 1.8 - 0.8;
		const flat = Math.sqrt(Math.max(1 - y * y, 0));
		return {
			face: new Vector3(flat * Math.cos(turn), y, flat * Math.sin(turn)).normalize(),
			off: 0.62 + 0.28 * chance(seed + 9, i)
		};
	});
	const at = whole.getAttribute('position');
	const p = new Vector3();
	for (let i = 0; i < at.count; i++) {
		p.fromBufferAttribute(at, i).normalize();
		const bump = lumps(p.x * 2.1 + seed * 7, p.y * 2.1 + p.z * 1.7) - 0.5;
		const grit = lumps(p.x * 7 + seed, p.z * 7 + p.y * 6) - 0.5;
		p.multiplyScalar(1 + bump * 0.26 + grit * 0.07);
		for (const { face, off } of cuts) {
			const over = p.dot(face) - off;
			if (over > 0) p.addScaledVector(face, -over * 0.88);
		}
		at.setXYZ(i, p.x, p.y * 0.72, p.z * 0.86);
	}
	whole.computeVertexNormals();
	return whole;
}

/** Where the lawn comes down to the water as a small step, a stone every foot or two. */
export const stoneSpots = (): Spot[] => made(strewing());
/** The same in pieces. */
export function* strewing(): Generator<void, Spot[]> {
	const out: Spot[] = [];
	const n = SHORE.length;
	for (let i = 0; i < n; i++) {
		if (i % 60 === 59) yield;
		const [a, b] = [SHORE[i]!, SHORE[(i + 1) % n]!];
		const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
		const long = Math.hypot(ux, uz) || 1;
		for (let s = 0; s < 1; s += 0.3 / long) {
			const [x, z] = [a[0] + ux * s, a[1] + uz * s];
			const dice = chance(x * 1.3, z * 0.7);
			const flat = beach(x, z);
			// Some stretches were laid with care, others have lost half of their stones.
			const kept = 0.35 + 0.75 * lumps(x / 9 + 4, z / 9);
			if (dice > kept * (1 - flat * 0.94)) continue;
			if (PIERS.some((p) => p.some((q) => Math.hypot(q[0] - x, q[1] - z) < 4))) continue;
			const size = 0.075 + 0.15 * chance(z, x) ** 1.8;
			const off = (chance(x, z + 3) - 0.45) * 0.32;
			const [px, pz] = [x - (uz / long) * off, z + (ux / long) * off];
			const luck = chance(x + 9, z);
			const grey = 0.75 + 0.5 * luck;
			out.push({
				...{ x: px, y: Math.min(groundAt(px, pz), LEVEL + 0.2) + size * 0.12, z: pz, size },
				...{ turn: chance(z + 5, x) * 6.283, lean: (chance(x, z) - 0.5) * 0.7 },
				shape: Math.floor(luck * SHAPES * 0.999),
				tone: [grey * (1 + 0.1 * chance(x, 3)), grey, grey * (0.96 - 0.1 * chance(z, 4))]
			});
		}
	}
	yield;
	// A few lie out in the shallows and up on the grass.
	return out.filter((s) => Math.abs(toBank(s.x, s.z)) < 1.2);
}

/** Limestone and river stone, from the photograph of granite; wet, dark and green at the water. */
export function stoneMaterial(): MeshStandardMaterial {
	const material = photographed('sandstone', {
		...{ colour: 0x8f897b, size: 0.5, bumps: 1.3, rough: 0.9 },
		weather: {
			soak: 0.4,
			head: 'varying vec3 vStoneTone;',
			colour: /* glsl */ `
				diffuseColor.rgb *= vStoneTone;
				{
					float over = vCity.y - ${LEVEL.toFixed(3)};
					float spot = cityNoise(vCity.xz * 9.0 + vCity.y * 13.0);
					float slime = smoothstep(0.07, -0.02, over + (spot - 0.5) * 0.06);
					float moss = smoothstep(0.45, 0.75, spot * 0.5 + normalize(vUpward).y * 0.45) * smoothstep(0.02, 0.1, over);
					diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.062, 0.028), slime * 0.8);
					diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.115, 0.04), moss * 0.45);
					diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.12, 0.03, over + (spot - 0.5) * 0.05);
				}`
		}
	});
	return toned(material, 'lake-stone');
}

/** Hands `iTone` of scatter.ts on to a material's fragment shader. */
export function toned(material: MeshStandardMaterial, key: string): MeshStandardMaterial {
	const [inner, before] = [material.onBeforeCompile, material.customProgramCacheKey()];
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec3 iTone;\nvarying vec3 vStoneTone;'
			)
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStoneTone = iTone;');
	};
	material.customProgramCacheKey = () => `${before},${key}`;
	return material;
}
