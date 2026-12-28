// Fallen leaves: heaps and single leaves on the ground around every tree, and leaves on their way
// down. In spring the same shader lays blossom under the cherries. Where a leaf is follows only
// from the clock of the film and from fixed dice, so a second always looks the same.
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
import type { Season } from '../../film/types';
import type { Frame } from '../part';
import type { Cells } from './cells';
import { type Model, tileLayer } from './model';
import { DITHER, planted } from './shade';
import { chance, HABIT, type Species } from './species';
import type { Standing } from './stand';

/** Heaps on the ground and leaves in the air, per tree. */
const HEAPS = 110;
const FALLING = 18;
/** Metres at which the last heaps have faded. */
export const LITTER_REACH = 90;
/** Trees drawn with litter at most, and the numbers each needs. */
export const ROOM = 260;
export const WORDS = 12;

/** Trees that have dropped something in a season, and how much of it. */
export function dropped(species: Species, season: Season): number {
	if (season === 'spring') return species === 'cherry' ? 0.8 : 0;
	if (season !== 'autumn' || species === 'spruce' || species === 'bush') return 0;
	return species === 'clipped' ? 0.6 : 1;
}

const PLACE = /* glsl */ `
	// position: corner of the card (x, y) and its number; iPlace: the tree's foot and its dice;
	// iSpread: crown radius, height, slope of the ground; iHue: colour, and how much has fallen.
	float litterId = position.z;
	bool litterAir = litterId >= ${HEAPS}.0;
	vec4 litterDice = fract(sin(vec4(1.0, 2.3, 3.7, 5.1) * (litterId * 12.9898 + iPlace.w * 78.233)) * 43758.5453);
	float litterAway = distance(uEye, iPlace.xyz);
	float litterLoss = smoothstep(16.0, ${LITTER_REACH}.0, litterAway);
	vec2 litterWind = uWind;
	float litterSpeed = length(litterWind);
	vec2 litterFrom = vec2(cos(litterDice.x * 6.2832), sin(litterDice.x * 6.2832))
		* sqrt(litterDice.y) * iSpread.x;
	vec3 plantAt;
	vec3 plantUp = vec3(-iSpread.z, 1.0, -iSpread.w);
	float litterTurn = litterDice.z * 6.2832;
	vec2 litterCorner = position.xy - 0.5;
	if (!litterAir) {
		// Heaps go one by one with distance; those that stay grow, so the ground keeps its colour.
		float rank = litterId / ${HEAPS}.0;
		float size = (0.8 + 0.9 * litterDice.w) * iHue.w * mix(1.0, 1.6, litterLoss)
			* clamp((mix(1.15, 0.0, litterLoss) - rank) * 8.0, 0.0, 1.0);
		vec2 out2 = litterFrom * (0.55 + 0.85 * litterDice.w);
		vec2 c = mat2(cos(litterTurn), sin(litterTurn), -sin(litterTurn), cos(litterTurn)) * litterCorner * size;
		vec2 at = out2 + c;
		plantAt = iPlace.xyz + vec3(at.x, dot(at, iSpread.zw) + 0.012 + rank * 0.012, at.y);
		vLeaf = vec3((vec2(mod(litterId, 3.0) == 1.0 ? 1.0 : 0.0, mod(litterId, 3.0) == 2.0 ? 1.0 : 0.0)
			+ position.xy) * 0.5, ${tileLayer('litter').toFixed(1)});
	} else {
		// One leaf after the other lets go, rocks from side to side and drifts with the wind.
		float drop = 0.75 + 0.5 * litterDice.w;
		float high = iSpread.y * (0.35 + 0.55 * litterDice.z);
		float life = high / drop + 5.0;
		float age = mod(uTime + litterDice.y * life * 7.0, life);
		float gone = min(age, high / drop);
		float rock = uTime * (2.2 + litterDice.x) + litterDice.w * 6.0;
		vec2 at = litterFrom * 0.8 + litterWind * gone * 0.32
			+ vec2(sin(rock), cos(rock * 0.83)) * 0.35;
		float lying = step(high / drop, age);
		vec3 flat3 = vec3(litterCorner.x, 0.0, litterCorner.y);
		float a = rock * (1.0 - lying);
		vec3 side = vec3(cos(a), 0.6 * sin(a * 1.3), sin(a));
		vec3 fore = normalize(cross(side, vec3(sin(a * 0.7), 1.0, cos(a * 0.9))));
		float size = 0.13 * iHue.w * (1.0 - smoothstep(30.0, 48.0, litterAway))
			* (1.0 - smoothstep(life - 1.0, life, age));
		// The ground is wavier than the tree's own slope tells once the wind has carried a leaf off.
		plantAt = iPlace.xyz + vec3(at.x, dot(at, iSpread.zw) + high - gone * drop + 0.03, at.y)
			+ mix(normalize(side) * litterCorner.x + fore * litterCorner.y, flat3, lying) * size;
		plantUp = normalize(mix(cross(fore, side), vec3(0.0, 1.0, 0.0), lying));
		plantUp.y = abs(plantUp.y);
		vLeaf = vec3((vec2(1.0) + position.xy) * 0.5, ${tileLayer('litter').toFixed(1)});
	}
	plantUp = normalize(plantUp);
	float plantClear = 0.05;
	vFacing = plantUp;
	vHue = vec4(iHue.rgb * (0.7 + 0.55 * litterDice.w) * mix(vec3(1.0), vec3(0.72, 0.6, 0.55), litterDice.z * 0.8), 1.0);
`;

function litterMaterial(lying: boolean): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.8, side: DoubleSide });
	material.alphaToCoverage = true;
	// It lies on the paving: with a depth of its own it would flicker from afar and get dark rims.
	material.depthWrite = !lying;
	Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
	const head = /* glsl */ `
		uniform mediump sampler2DArray uLeaves;
		varying vec3 vLeaf, vFacing;
		varying vec4 vHue;
		vec3 plantUpward = vec3(0.0, 1.0, 0.0);
		float plantLeaf = 0.0;
		float plantLight = 1.0;
		${DITHER}`;
	const colour = /* glsl */ `
		vec2 litterTexel = texture(uLeaves, vLeaf, -0.6).rg;
		float litterMip = max(log2(max(max(fwidth(vLeaf.x), fwidth(vLeaf.y)) * 300.0, 1e-4)), 0.0);
		float litterMask = litterTexel.g * (1.0 + litterMip * 0.15);
		litterMask = clamp((litterMask - 0.42) / max(fwidth(litterMask), 0.03) + 0.5, 0.0, 1.0);
		if (litterMask < 0.05) discard;
		plantUpward = normalize(vFacing);
		// Every leaf has a tone of its own: the dark ones are the oldest and brown, the light ones fresh.
		float litterFresh = smoothstep(0.42, 0.92, litterTexel.r);
		vec3 litterHue = mix(vec3(0.17, 0.085, 0.035), mix(vHue.rgb, vec3(0.52, 0.32, 0.05), 0.35), litterFresh);
		diffuseColor = vec4(mix(vHue.rgb * 0.8, litterHue, 0.75) * (0.45 + 0.75 * litterTexel.r), litterMask);`;
	return planted(material, { soak: 0.45, film: 0.55, head, colour }, 'plants-litter', {
		head: /* glsl */ `
			attribute vec4 iPlace, iSpread, iHue;
			uniform vec3 uEye;
			uniform float uTime;
			uniform vec2 uWind;
			varying vec3 vLeaf, vFacing;
			varying vec4 vHue;`,
		place: PLACE
	});
}

/** The heaps, or the leaves in the air. */
function cards(
	buffer: InstancedInterleavedBuffer,
	from: number,
	to: number
): InstancedBufferGeometry {
	const geometry = new InstancedBufferGeometry();
	const corners: number[] = [];
	const index: number[] = [];
	for (let i = from; i < to; i++) {
		corners.push(0, 0, i, 1, 0, i, 1, 1, i, 0, 1, i);
		index.push(...[0, 2, 1, 0, 3, 2].map((k) => (i - from) * 4 + k));
	}
	geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
	geometry.setAttribute('normal', new Float32BufferAttribute(corners, 3));
	geometry.setIndex(index);
	for (const [i, name] of ['iPlace', 'iSpread', 'iHue'].entries())
		geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, i * 4));
	geometry.instanceCount = 0;
	return geometry;
}

/** The numbers of a tree that has dropped so `much`: where, how far, on which slope, which colour. */
export function litterOf(
	{ x, z, wide, tall }: Pick<Standing, 'x' | 'z' | 'wide' | 'tall'>,
	{ species, season, much }: { species: Species; season: Season; much: number },
	height: HeightAt
): number[] {
	const { autumn, bloom } = HABIT[species];
	const luck = chance(x, z + 3);
	colour.set(season === 'spring' ? bloom : autumn[1 + Math.floor(luck * (autumn.length - 1))]!);
	const slope = (dx: number, dz: number) => (height(x + dx, z + dz) - height(x - dx, z - dz)) / 8;
	return [
		...[x, height(x, z), z, luck],
		...[wide / 2, tall, slope(4, 0), slope(0, 4)],
		...[colour.r, colour.g, colour.b, much]
	];
}
const colour = new Color();

/** What lies and what falls, around so many trees as somebody writes into `list`. */
export class Fallen {
	readonly group = new Group();
	private readonly meshes: Mesh[];
	private readonly buffer = new InstancedInterleavedBuffer(new Float32Array(ROOM * WORDS), WORDS);
	readonly list = this.buffer.array as Float32Array;

	constructor() {
		this.buffer.setUsage(DynamicDrawUsage);
		this.meshes = [true, false].map((lying) => {
			const [from, to] = lying ? [0, HEAPS] : [HEAPS, HEAPS + FALLING];
			const mesh = new Mesh(cards(this.buffer, from, to), litterMaterial(lying));
			mesh.frustumCulled = false;
			mesh.receiveShadow = true;
			mesh.renderOrder = lying ? 1 : 0;
			return mesh;
		});
		this.group.name = 'litter';
		this.group.add(...this.meshes);
	}

	/** The first `n` of the list are there from now on. */
	send(n: number): void {
		for (const mesh of this.meshes) {
			(mesh.geometry as InstancedBufferGeometry).instanceCount = n;
			mesh.visible = n > 0;
		}
		if (!n) return;
		this.buffer.clearUpdateRanges();
		this.buffer.addUpdateRange(0, n * WORDS);
		this.buffer.needsUpdate = true;
	}

	dispose(): void {
		for (const mesh of this.meshes) {
			mesh.geometry.dispose();
			(mesh.material as MeshStandardMaterial).dispose();
		}
	}
}

export class Litter {
	private readonly fallen = new Fallen();
	readonly group = this.fallen.group;
	private words: Float32Array;
	private hits = new Uint32Array(4000);
	private any = false;

	constructor(
		private trees: Standing[],
		private models: Model[],
		private cells: Cells,
		private height: HeightAt
	) {
		this.words = new Float32Array(trees.length * WORDS);
	}

	season(season: Season): void {
		this.any = false;
		this.trees.forEach((t, i) => {
			const { species } = this.models[t.model]!;
			const much = dropped(species, season);
			this.words[i * WORDS + 11] = much;
			if (!much) return;
			this.any = true;
			this.words.set(litterOf(t, { species, season, much }, this.height), i * WORDS);
		});
	}

	update({ camera, above }: Frame): void {
		const { x, z } = camera.position;
		const on = this.any && above < LITTER_REACH;
		const found = on ? this.cells.around(x, z, LITTER_REACH, this.hits) : 0;
		const to = this.fallen.list;
		let n = 0;
		// Two rounds: should there be too many trees, the far ones are left out, not the near ones.
		for (let round = 0; round < 2; round++)
			for (let k = 0; k < found && n < ROOM; k++) {
				const at = this.hits[k]! * WORDS;
				const d = Math.hypot(this.words[at]! - x, this.words[at + 2]! - z);
				if (!this.words[at + 11] || d > LITTER_REACH || d > 45 !== round > 0) continue;
				for (let w = 0; w < WORDS; w++) to[n * WORDS + w] = this.words[at + w]!;
				n++;
			}
		this.fallen.send(n);
	}

	dispose(): void {
		this.fallen.dispose();
	}
}
