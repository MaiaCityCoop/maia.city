// Draws the hedges and flower beds: one mesh each for their bodies, and one for the tufts of
// flowers and twigs that stand on them near the viewer. Tufts shrink into the body with distance,
// and the body carries the flowers' colours on, so nothing appears or goes.
import {
	Color,
	DoubleSide,
	DynamicDrawUsage,
	Float32BufferAttribute,
	Group,
	InstancedBufferGeometry,
	InstancedInterleavedBuffer,
	InterleavedBufferAttribute,
	Mesh,
	MeshStandardMaterial
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Arrays } from '../../city/pack';
import type { Season } from '../../film/types';
import type { Frame } from '../part';
import { bodies, readPlots, type Tuft, tuftsOf } from './beds';
import { Cells } from './cells';
import { layerOf, tileLayer } from './model';
import { DITHER, planted, plants } from './shade';
import { chance } from './species';
import { FLOWERS } from './tiles';

/** What the city's gardeners plant: tulips, begonias and salvias, then chrysanthemums. */
const PETALS: Record<Season, number[]> = {
	spring: [0xd8322b, 0xf2c230, 0xf3eee2, 0xe77fa6, 0x7b3f8f, 0xee7a2a],
	summer: [0xc9262e, 0xf1ece4, 0xf09a1e, 0x5a4aa8, 0xe0709c, 0xf3cf3f],
	autumn: [0xa8431f, 0xe0a92a, 0x7c1f33, 0xe9e2d3, 0xd06a24, 0x8c4f8d],
	winter: [0x4b5a3a, 0x55613f, 0x4b5a3a, 0x59603f, 0x4b5a3a, 0x55613f]
};
/** Metres at which tufts have shrunk into their bed. */
export const REACH = 34;
const ROOM = 6000;
const WORDS = 8;

const own = {
	uPetals: { value: PETALS.summer.map((hex) => new Color(hex)) },
	uBloom: { value: 1 },
	uTuftReach: { value: REACH }
};

const FRAGMENT = /* glsl */ `
	uniform mediump sampler2DArray uLeaves;
	uniform vec3 uPetals[6];
	uniform float uBloom;
	varying vec3 vLeaf;
	varying vec4 vBed;
	varying vec3 vFacing;
	vec3 plantUpward = vec3(0.0, 1.0, 0.0);
	vec3 plantLying = vec3(0.0, 1.0, 0.0);
	float plantLeaf = 0.0;
	float plantLight = 1.0;
	${DITHER}
	#define vUpward plantLying
	// The number is blended between equal corners and may come a hair short: cut off, not rounded,
	// it named the colour beside it, and a tulip got a grid of another one.
	vec3 petalOf(float patchOf) { return uPetals[int(mod(floor(patchOf + 0.5), 6.0))]; }
`;

/** vBed: number of the patch, how deep in the leaves, kind of ground (0 hedge, 1 bed, 2 ribbon). */
const COLOUR = /* glsl */ `
	plantUpward = normalize(vFacing);
	plantLight = vBed.y;
	plantLying = plantLies(plantUpward.y);
	float bedAway = distance(cameraPosition, vCity);
	vec3 bedGreen = vec3(0.054, 0.08, 0.025);
	#ifdef BED_TUFT
		vec2 bedTexel = texture(uLeaves, vLeaf, -0.8).rg;
		float bedMask = clamp((bedTexel.g - 0.42) / max(fwidth(bedTexel.g), 0.02) + 0.5, 0.0, 1.0);
		if (bedMask < 0.05) discard;
		if (vBed.z < 0.5) {
			// A twig of a hedge: hidden when seen from its edge, and as dark as the leaves behind it.
			vec3 bedFlat = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
			bedMask *= smoothstep(0.2, 0.5, abs(dot(bedFlat, normalize(vViewPosition))));
			if (bedMask < 0.05) discard;
		}
		plantLeaf = vBed.z > 0.5 ? 1.0 : 0.3;
		// Tones over a half are petals, the others leaves.
		float bedPetal = vBed.z > 0.5 ? smoothstep(0.46, 0.56, bedTexel.r) : 0.0;
		vec3 bedLeaves = vBed.z > 0.5 ? bedGreen * (0.5 + 2.6 * min(bedTexel.r, 0.7))
			: vec3(0.058, 0.082, 0.023) * (0.25 + 1.9 * bedTexel.r);
		diffuseColor = vec4(mix(bedLeaves, petalOf(vBed.x) * (0.55 + 0.6 * bedTexel.r), bedPetal), bedMask);
	#else
		if (vBed.z < 0.5) {
			vec2 bedTexel = texture(uLeaves, vLeaf).rg;
			plantLeaf = 0.5;
			// Leaves at the shears' edge lie every way; between them one looks into the dark.
			float bedOwn = bedTexel.r * 61.0;
			plantUpward = normalize(plantUpward + 0.7 * vec3(cos(bedOwn), 0.6 * sin(bedOwn * 1.7), sin(bedOwn)));
			// A hedge is thin in places, and new shoots are lighter than old leaves.
			float bedThick = cityNoise(vec2(vCity.x + vCity.z, vCity.y * 1.6) * 1.3);
			diffuseColor.rgb = mix(bedGreen, bedGreen * vec3(1.35, 1.2, 0.9), smoothstep(0.5, 0.9, bedThick))
				* (0.1 + 0.5 * bedTexel.r + 2.1 * bedTexel.r * bedTexel.r) * (0.65 + 0.7 * bedThick);
		} else {
			float bedBase = vBed.x + (vBed.z > 1.5 ? 0.0 : floor(vCity.x / 4.0) + floor(vCity.z / 3.0));
			float bedFine = cityNoise(vCity.xz * 9.0) * 0.6 + cityNoise(vCity.xz * 23.0) * 0.4;
			// Close by it is earth under leaves; from afar the flowers close over it.
			float bedFar = smoothstep(10.0, ${REACH.toFixed(1)}, bedAway);
			vec3 bedLow = mix(vec3(0.075, 0.055, 0.038), bedGreen * 1.3, smoothstep(0.3, 0.55, bedFine));
			vec3 bedOne = petalOf(bedBase + floor(cityHash(floor(vCity.xz / 0.4)) * 3.0));
			vec3 bedAll = (petalOf(bedBase) + petalOf(bedBase + 1.0) + petalOf(bedBase + 2.0)) / 3.0;
			// From the street the flowers hide their leaves, from above the leaves show between them.
			float bedSeen = mix(0.75, 0.42, clamp((cameraPosition.y - vCity.y) / bedAway * 2.0, 0.0, 1.0));
			float bedBlur = smoothstep(30.0, 80.0, bedAway);
			vec3 bedHigh = mix(bedGreen * 1.5, mix(bedOne, bedAll, bedBlur),
				mix(smoothstep(0.42, 0.62, bedFine), bedSeen, bedBlur));
			diffuseColor.rgb = mix(bedLow, bedHigh, bedFar);
		}
	#endif
`;

const VARYINGS = 'varying vec3 vLeaf;\nvarying vec4 vBed;\nvarying vec3 vFacing;';

/** What the beds of the whole city, or of a tile, wear in a season. */
export function bloom(season: Season): void {
	own.uBloom.value = FLOWERS[season];
	PETALS[season].forEach((hex, i) => own.uPetals.value[i]!.set(hex));
}

export function bodyMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.85 });
	return planted(
		material,
		{ soak: 0.25, film: 0.45, head: FRAGMENT, colour: COLOUR },
		'plants-bed',
		{
			head: `attribute vec3 leaf;\nuniform vec3 uEye;\n${VARYINGS}`,
			place: /* glsl */ `
			vec3 plantAt = position;
			// From high above a bed is only a hand over its lawn; lifting it a little keeps the two apart.
			// An offset of its depth alone did that too, and the hidden sky made dark blots of it.
			if (leaf.z < 0.0) plantAt.y += min(distance(uEye, position) * 0.0006, 0.6);
			vec3 plantUp = normalize(normal);
			float plantClear = 0.0;
			vLeaf = leaf;
			vFacing = plantUp;
			// Below the leaves it is dark: a hedge's foot, a bed's edge.
			vBed = leaf.z < 0.0 ? vec4(leaf.x, 0.9, leaf.y, 0.0)
				: vec4(0.0, mix(0.45, 1.0, max(step(0.5, normal.y), smoothstep(0.0, 0.7, leaf.y))), 0.0, 0.0);`
		}
	);
}

export function tuftMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.8, side: DoubleSide });
	material.alphaToCoverage = true;
	material.defines = { ...material.defines, BED_TUFT: 1 };
	return planted(
		material,
		{ soak: 0.2, film: 0.45, head: FRAGMENT, colour: COLOUR },
		'plants-tuft',
		{
			head: `${VARYINGS}
			attribute vec4 iPlace;
			attribute vec4 iTuft;
			uniform vec3 uEye;
			uniform float uTime, uBloom, uTuftReach;
			uniform vec2 uWind;`,
			place: /* glsl */ `
			// iPlace: point and size (below zero for a hedge's twig). iTuft: lean, patch, luck.
			bool bedTwig = iPlace.w < 0.0;
			float bedSize = abs(iPlace.w)
				* (1.0 - smoothstep(uTuftReach * 0.7, uTuftReach, distance(uEye, iPlace.xyz)));
			float bedTurn = iTuft.w * 6.28 + position.z * 1.5708;
			vec3 bedUp = bedTwig
				? normalize(vec3(iTuft.x, 0.75, iTuft.y) + 0.5 * vec3(sin(bedTurn), 0.0, cos(bedTurn)))
				: vec3(0.0, 1.0, 0.0);
			vec3 bedSide = normalize(cross(bedUp, vec3(sin(bedTurn), 0.12, cos(bedTurn))));
			vec3 plantAt = iPlace.xyz + (bedSide * position.x + bedUp * position.y) * bedSize;
			float bedWind = length(uWind);
			plantAt.xz += uWind / max(bedWind, 0.01) * min(bedWind, 16.0) * 0.004 * position.y
				* (1.0 + sin(uTime * 3.1 + iPlace.x * 1.7 + iPlace.z * 1.3 + iTuft.w * 3.0));
			vec3 plantUp = normalize(vec3(iTuft.x, bedTwig ? 0.45 : 1.1, iTuft.y) + bedSide * position.x * 0.8);
			float plantClear = 0.1;
			vFacing = plantUp;
			vec2 bedCell = bedTwig ? vec2(0.0) : vec2(mod(uBloom, 2.0), floor(uBloom / 2.0));
			vec2 bedSpot = vec2(position.x + 0.5, 1.0 - position.y);
			vLeaf = vec3((bedCell + bedSpot) * 0.5,
				bedTwig ? ${layerOf('bush').toFixed(1)} : ${tileLayer('flowers').toFixed(1)});
			vBed = vec4(iTuft.z, 0.55 + 0.45 * position.y, bedTwig ? 0.0 : 1.0, 0.0);`
		}
	);
}

export class Bedding {
	readonly group = new Group();
	private bodies: Mesh[];
	private tufts: Mesh;
	private buffer = new InstancedInterleavedBuffer(new Float32Array(ROOM * WORDS), WORDS);
	private cells: Cells;
	private words: Float32Array;
	private hits = new Uint32Array(ROOM);

	constructor(arrays: Arrays, height: HeightAt) {
		this.group.name = 'beds';
		const plots = readPlots(arrays);
		const material = bodyMaterial();
		this.bodies = [true, false].map((hedge) => {
			const mesh = new Mesh(bodies(plots, hedge, height), material);
			// A bed is too low to throw a shadow a map could hold.
			mesh.castShadow = hedge;
			mesh.receiveShadow = true;
			return mesh;
		});
		const list = tuftsOf(plots, height);
		this.cells = new Cells(list, 12);
		this.words = new Float32Array(list.length * WORDS);
		list.forEach((t, i) => this.words.set(wordsOf(t), i * WORDS));
		this.buffer.setUsage(DynamicDrawUsage);
		this.tufts = new Mesh(crossed(this.buffer), tuftMaterial());
		this.tufts.frustumCulled = false;
		this.tufts.receiveShadow = true;
		this.group.add(...this.bodies, this.tufts);
	}

	season(season: Season): void {
		bloom(season);
	}

	/** Copies the tufts around the viewer. */
	update({ camera, above }: Frame): void {
		const geometry = this.tufts.geometry as InstancedBufferGeometry;
		const { x, z } = camera.position;
		const found = above > REACH ? 0 : this.cells.around(x, z, REACH, this.hits);
		const to = this.buffer.array as Float32Array;
		let n = 0;
		for (let k = 0; k < found; k++) {
			const at = this.hits[k]! * WORDS;
			if (Math.hypot(this.words[at]! - x, this.words[at + 2]! - z) > REACH) continue;
			for (let w = 0; w < WORDS; w++) to[n * WORDS + w] = this.words[at + w]!;
			n++;
		}
		geometry.instanceCount = n;
		this.tufts.visible = n > 0;
		if (!n) return;
		this.buffer.clearUpdateRanges();
		this.buffer.addUpdateRange(0, n * WORDS);
		this.buffer.needsUpdate = true;
	}

	dispose(): void {
		for (const mesh of [...this.bodies, this.tufts]) {
			mesh.geometry.dispose();
			(mesh.material as MeshStandardMaterial).dispose();
		}
	}
}

const wordsOf = (t: Tuft): number[] => [
	t.x,
	t.y,
	t.z,
	t.kind ? t.size : -t.size,
	t.lean[0],
	t.lean[1],
	t.patch,
	chance(t.x, t.z)
];

/** Two upright cards that cross; position.z tells which of the two a corner belongs to. */
export function crossed(buffer: InstancedInterleavedBuffer): InstancedBufferGeometry {
	const geometry = new InstancedBufferGeometry();
	const corners = [0, 1].flatMap((k) => [-0.5, 0, k, 0.5, 0, k, 0.5, 1, k, -0.5, 1, k]);
	geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
	geometry.setAttribute('normal', new Float32BufferAttribute(corners, 3));
	geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
	geometry.setAttribute('iPlace', new InterleavedBufferAttribute(buffer, 4, 0));
	geometry.setAttribute('iTuft', new InterleavedBufferAttribute(buffer, 4, 4));
	geometry.instanceCount = 0;
	return geometry;
}

Object.assign(plants, own);
