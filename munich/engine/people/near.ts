// People close enough to be bodies: skinned on the graphics card from the table of poses, clothed
// from the library. Which ones, is decided here every frame from where they are at that second.
import {
	type Camera,
	DoubleSide,
	Group,
	type IUniform,
	MeshStandardMaterial,
	Vector3
} from 'three';
import type { Frame } from '../part';
import { weathered } from '../surface';
import { CHUNK_HEAD, ChunkMesh } from './chunks';
import { SCENES } from './crowd';
import { graft, shadowOf } from './graft';
import type { Library } from './library';
import { PERSON_VERTEX } from './people-glsl';
import { COLOUR, RELIEF, ROUGH, SKIN } from './skin';
import type { People, Place } from './table';
import type { Look, Wardrobe } from './wardrobe';

/** Metres: fine bodies, plain ones, all bodies, and bodies that throw a shadow of their own. */
export const FINE = 9;
const PLAIN = 21;
export const BODIES = 44;
export const SHADOWS = 30;

const HEAD = /* glsl */ `
${CHUNK_HEAD}
${PERSON_VERTEX}
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
varying float vPaint;
varying float vSeed;
varying vec3 vUnder;
vec3 paintOf(int id, int paint) {
	if (paint == 8) return vec3(0.022);
	if (paint == 9) return vec3(0.42, 0.43, 0.45);
	if (paint == 10) return vec3(0.8);
	if (paint == 11) return vec3(0.05, 0.07, 0.1);
	if (paint == 12) paint = 2;
	float packedColour = row(id, 3 + paint / 4)[paint % 4];
	int c = int(packedColour);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
`;
const BODY = /* glsl */ `
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	Person p = personAt(id, uTime);
	vec3 place, turned;
	bodyAt(p, a, b, place, turned);
	placeNow = p.at + facing(place, p.heading);
	normalNow = facing(turned, p.heading);
`;
const PAINTED = /* glsl */ `
	vPaint = b.x;
	vTint = paintOf(id, int(b.x));
	vRest = a.xyz;
	vShade = b.w;
	vSeed = p.looks.x;
	vUnder = paintOf(id, 5);
`;

/** What each person is made of: the fine pieces, as numbers in the library. */
export type Outfits = {
	first: Uint32Array;
	pieces: Uint16Array;
	/** Per piece of the library: 1 when the plain body's shadow stands for it. */
	small: Uint8Array;
	/** Per person that plain body, or 0 for a dog. */
	shade: Uint16Array;
};

/** Writes down what everyone wears; the season changes it. */
export function wear(looks: Iterable<Look>, count: number, wardrobe: Wardrobe): Outfits {
	const out: Outfits = {
		first: new Uint32Array(count + 1),
		pieces: new Uint16Array(count * 10),
		small: wardrobe.small(),
		shade: new Uint16Array(count)
	};
	let [i, at] = [0, 0];
	for (const look of looks) {
		out.first[i] = at;
		for (const name of look.pieces) out.pieces[at++] = wardrobe.id(name);
		out.shade[i++] = look.shade ? wardrobe.id(look.shade) : 0;
	}
	out.first[count] = at;
	return out;
}

export class Near {
	readonly object = new Group();
	readonly bodies: ChunkMesh;
	readonly shadows: ChunkMesh;
	private readonly place: Place = { x: 0, y: 0, z: 0, heading: 0 };
	private readonly ahead = new Vector3();
	private readonly right = new Vector3();
	private readonly up = new Vector3();
	private crowd: Float32Array = new Float32Array(SCENES.length);

	constructor(
		private people: People,
		private library: Library,
		public outfits: Outfits,
		uniforms: Record<string, IUniform>,
		private umbrella: number
	) {
		const g = { name: 'people', uniforms, head: HEAD, body: BODY + PAINTED, normal: RELIEF };
		const cloth = graft(
			weathered(new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide }), {
				soak: 0.3,
				film: 0.6,
				snow: false,
				head: SKIN,
				colour: COLOUR,
				rough: ROUGH
			}),
			g
		);
		this.bodies = new ChunkMesh(cloth, 9000);
		this.bodies.receiveShadow = true;
		const only = shadowOf(g);
		this.shadows = new ChunkMesh(cloth, 4000).castOnly(only, 90);
		this.object.add(this.bodies, this.shadows);
	}

	update(frame: Frame, crowd: Float32Array, rain: number): void {
		this.crowd = crowd;
		this.bodies.begin();
		this.shadows.begin();
		if (frame.above < BODIES + 4) this.choose(frame, rain);
		this.bodies.end();
		this.shadows.end();
	}

	private choose({ camera, time }: Frame, rain: number): void {
		const { x, z } = camera.position;
		this.lens(camera);
		for (const b of this.people.blocks) {
			if (x < b.minX - BODIES || x > b.maxX + BODIES) continue;
			if (z < b.minZ - BODIES || z > b.maxZ + BODIES) continue;
			for (let i = b.from; i < b.to; i++) this.consider(i, camera, time, rain);
		}
	}

	private lens(camera: Camera): void {
		const e = camera.matrixWorld.elements;
		this.right.set(e[0]!, e[1]!, e[2]!);
		this.up.set(e[4]!, e[5]!, e[6]!);
		this.ahead.set(-e[8]!, -e[9]!, -e[10]!);
	}

	private consider(i: number, camera: Camera, time: number, rain: number): void {
		if (this.people.rank(i) >= this.crowd[this.people.scene[i]!]!) return;
		const p = this.people.whereIs(i, time, this.place);
		const dx = p.x - camera.position.x;
		const dy = p.y + 0.9 - camera.position.y;
		const dz = p.z - camera.position.z;
		const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
		if (far > BODIES) return;
		const wet = rain > this.people.umbrellaAt(i);
		if (far < SHADOWS) this.cast(i, wet);
		const deep = dx * this.ahead.x + dy * this.ahead.y + dz * this.ahead.z;
		if (deep < -1.2) return;
		const e = camera.projectionMatrix.elements;
		const across = Math.abs(dx * this.right.x + dy * this.right.y + dz * this.right.z) * e[0]!;
		const high = Math.abs(dx * this.up.x + dy * this.up.y + dz * this.up.z) * e[5]!;
		// A little more than the view, because a body is wider than its middle.
		if (across > deep + 1.6 * e[0]! || high > deep + 1.6 * e[5]!) return;
		this.wear(this.bodies, i, far < FINE ? 0 : far < PLAIN ? 1 : 2, wet);
	}

	private wear(mesh: ChunkMesh, i: number, less: 0 | 1 | 2, wet: boolean): void {
		const { first, pieces } = this.outfits;
		for (let k = first[i]!; k < first[i + 1]!; k++)
			mesh.put(i, this.library.pieces[pieces[k]! + less]!);
		if (wet) mesh.put(i, this.library.pieces[this.umbrella + less]!);
	}

	private cast(i: number, wet: boolean): void {
		const { first, pieces, small, shade } = this.outfits;
		if (shade[i]) this.shadows.put(i, this.library.pieces[shade[i]!]!);
		for (let k = first[i]!; k < first[i + 1]!; k++)
			if (!small[pieces[k]!]) this.shadows.put(i, this.library.pieces[pieces[k]! + 1]!);
		if (wet) this.shadows.put(i, this.library.pieces[this.umbrella + 1]!);
	}

	dispose(): void {
		for (const mesh of [this.bodies, this.shadows]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
	}
}
