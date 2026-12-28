// People close enough to be bodies: skinned on the graphics card from the table of poses, clothed
// from the library. Which ones, is decided here every frame from where they are at that second.
import {
	type Camera,
	type DataTexture,
	DoubleSide,
	Group,
	type IUniform,
	MeshStandardMaterial,
	Vector3
} from 'three';
import type { Frame } from '../part';
import { Movers } from '../render/gather/movers';
import { weathered } from '../surface';
import { CHUNK_HEAD, ChunkMesh } from './chunks';
import { SCENES } from './crowd';
import { graft, shadowOf } from './graft';
import type { Library } from './library';
import { TELLS } from './look/chin.glsl';
import { LIMB_GLSL, Limbs } from './limbs';
import { GLOVED, MARKS, SCALPED, TRUNK_MARK } from './models/paint';
import { B } from './motion/bones';
import { PERSON_VERTEX } from './people-glsl';
import { pictureNumber } from './pictures';
import { COLOUR, LIGHT, RELIEF, ROUGH, SKIN } from './skin';
import { DRESSED, GLOVES, type People, type Place, PUFFED, THINNED, WOVEN, WOMANS } from './table';
import type { Look, Wardrobe } from './wardrobe';
import { off } from '../render/off';
import { made } from '../render/queue';

/** Metres: bodies one could touch, fine ones, plain ones, all, and those with a shadow of their own. */
const CLOSEST = 4.2;
export const FINE = 11;
const PLAIN = 24;
export const BODIES = 44;
export const SHADOWS = 30;
/** Where many stand together only so many of the nearest get the closest, fine and plain models. */
const MOST = [6, 13, 70] as const;
/** Half metres in which the people around are counted. */
const BINS = BODIES * 2 + 1;
const ROOM = 2048;

const HEAD = /* glsl */ `
${CHUNK_HEAD}
${PERSON_VERTEX}
${TELLS}
varying vec3 vTint;
varying vec3 vRest;
varying float vShade;
varying float vPaint;
varying float vSeed;
varying vec3 vUnder;
varying vec4 vLock;
varying vec3 vLimb;
flat varying int vCode;
vec3 paintOf(int id, int paint) {
	if (paint == 8) return vec3(0.022);
	if (paint == 9) return vec3(0.42, 0.43, 0.45);
	if (paint == 10) return vec3(0.8);
	if (paint == 11) return vec3(0.05, 0.07, 0.1);
	if (paint == 12) paint = 2;
	if (paint == 13) return vec3(0.6, 0.57, 0.54);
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
/** The far pictures of those who wear a shirt or a dress and nothing over it. */
const LIGHT_ONES = [
	...['shirt', 'shorts', 'dress', 'talkLight', 'sitLight'],
	...['shirtMan', 'shortsWoman', 'child', 'talkLightMan']
].map(pictureNumber);
const PAINTED = /* glsl */ `
	vPaint = b.x;
	vTint = paintOf(id, int(b.x));
	vRest = a.xyz;
	vShade = b.w;
	vSeed = p.looks.x;
	int kind = int(p.looks.w) % 64;
	bool light = ${LIGHT_ONES.map((n) => `kind == ${n}`).join(' || ')};
	// Hair needs to know the scalp under it, skin the hair of brows and beard, a coat the shirt and
	// a shirt the skin.
	bool overSkin = vPaint < 2.0 || vPaint > 12.5 || light;
	vUnder = paintOf(id, vPaint < 1.0 ? 1 : overSkin ? 0 : 5);
	// A ribbon of hair says where on it a corner lies: across, along, and which one it is.
	int code = int(fract(b.x) * ${MARKS}.0 + 0.5);
	int more = int(p.looks.w);
	vCode = code + (vPaint < 1.0 && (more / ${GLOVES}) % 2 == 1 ? ${GLOVED} : 0)
		+ (vPaint < 1.0 && a.y > 1.5 ? (more / ${THINNED}) % 8 * ${SCALPED} : 0);
	// A sleeve has the pattern of what it is sewn to.
	if (vPaint > 1.9 && vPaint < 2.9 && (code / ${TRUNK_MARK.trunk}) % 2 == 0)
		vCode += (more / ${WOMANS}) % 2 * ${TRUNK_MARK.woman} + (more / ${DRESSED}) % 2 * ${TRUNK_MARK.gown}
			+ (more / ${PUFFED}) % 2 * ${TRUNK_MARK.down} + (more / ${WOVEN}) % 8 * ${TRUNK_MARK.lapel};
	vLock = lockOf(vPaint, code);
	int bone = int(b.y) % 32;
	// The seat of trousers creases with the leg on its side.
	if (vPaint > 2.5 && vPaint < 3.9 && vCode < 4 && bone < 2) bone = a.x < 0.0 ? ${B.thighL} : ${B.thighR};
	vLimb = vec3(bone > 2 && bone < 9 ? 1.0 : bone > 8 && bone < 15 ? 2.0 : 0.0,
		distance(p.at, cameraPosition) < ${FINE}.0 ? limbBend(p, bone) : bodyBend,
		light ? 1.0 : 0.0);
	if (headLooks != vec3(0.0)) {
		// Skin round the neck has neither folds nor a cut, and cloth is no lock of hair: there these
		// numbers say how far the head over it has moved, so 0 is right for whoever knows nothing.
		vec3 moved = underHead - a.xyz;
		if (vPaint < 1.0) vLimb = moved.yxz;
		else {
			vLock.xy = moved.xz;
			vLimb.z = tellCloth(vLimb.z, p.looks.z > 1.08 ? 1.0 : 0.0, moved.y);
		}
		// The way it looks over the ground, as long as 1 and by how much it looks up.
		vec2 over = facing(headLooks, p.heading).xz;
		vLock.zw = over / max(length(over), 0.0001) * (1.0 + headLooks.y);
	}
`;

/** What each person is made of: the fine pieces, as numbers in the library. */
export type Outfits = {
	first: Uint32Array;
	pieces: Uint16Array;
	/** Per piece of the library: 1 when the plain body's shadow stands for it. */
	small: Uint8Array;
	/** Per person that plain body, or 0 for a dog. */
	shade: Uint16Array;
	/** Per piece of the library the one for whoever stands within arm's reach. */
	closest: Uint16Array;
};

/** Writes down what everyone wears, in pieces: thousands of people take longer than a frame. */
export function* wearing(
	looks: Iterable<Look>,
	count: number,
	wardrobe: Wardrobe
): Generator<void, Outfits> {
	const out: Outfits = {
		first: new Uint32Array(count + 1),
		pieces: new Uint16Array(count * 12),
		small: wardrobe.small(),
		shade: new Uint16Array(count),
		closest: wardrobe.closest()
	};
	let [i, at] = [0, 0];
	for (const look of looks) {
		out.first[i] = at;
		for (const name of look.pieces) out.pieces[at++] = wardrobe.worn(look, name);
		out.shade[i++] = look.shade ? wardrobe.id(look.shade) : 0;
		if (i % 500 === 0) yield;
	}
	out.first[count] = at;
	return out;
}
/** The same at once; the season changes it. */
export const wear = (looks: Iterable<Look>, count: number, wardrobe: Wardrobe): Outfits =>
	made(wearing(looks, count, wardrobe));

export class Near {
	readonly object = new Group();
	readonly bodies: ChunkMesh;
	readonly shadows: ChunkMesh;
	private readonly place: Place = { x: 0, y: 0, z: 0, heading: 0 };
	private readonly ahead = new Vector3();
	private readonly right = new Vector3();
	private readonly up = new Vector3();
	private crowd: Float32Array = new Float32Array(SCENES.length);
	/** Whoever is in view this frame: number, distance, and whether an umbrella is up. */
	private readonly who = new Uint32Array(ROOM);
	private readonly off = new Float32Array(ROOM);
	private readonly wet = new Uint8Array(ROOM);
	private readonly bins = new Uint16Array(BINS);
	private seen = 0;
	private readonly movers = new Movers();
	private readonly limbs?: Limbs;

	constructor(
		private people: People,
		private library: Library,
		public outfits: Outfits,
		uniforms: Record<string, IUniform>,
		private umbrella: number
	) {
		const g = {
			...{ name: 'people', uniforms, head: HEAD, body: BODY + PAINTED },
			...{ normal: RELIEF, light: LIGHT, clear: 0.06 }
		};
		const cloth = graft(
			// Edges of hair are finer than a pixel: they cover some of its samples.
			weathered(
				new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, alphaToCoverage: true }),
				{
					soak: 0.3,
					film: 0.6,
					snow: false,
					head: SKIN,
					colour: COLOUR,
					rough: ROUGH
				}
			),
			g
		);
		this.movers.drawnBy(cloth, LIMB_GLSL);
		const poses = (uniforms.uPoses?.value as DataTexture | undefined)?.image.data;
		if (poses) this.limbs = new Limbs(this.movers, people, poses as Float32Array);
		this.bodies = new ChunkMesh(cloth, 12000);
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
		this.seen = 0;
		this.bins.fill(0);
		for (const b of this.people.blocks) {
			if (x < b.minX - BODIES || x > b.maxX + BODIES) continue;
			if (z < b.minZ - BODIES || z > b.maxZ + BODIES) continue;
			for (let i = b.from; i < b.to; i++) this.consider(i, camera, time, rain);
		}
		const [closest, fine, plain] = [
			this.within(MOST[0], CLOSEST),
			this.within(MOST[1], FINE),
			this.within(MOST[2], PLAIN)
		];
		for (let k = 0; k < this.seen; k++) {
			const far = this.off[k]!;
			const less = far < closest ? 0 : far < fine ? 1 : far < plain ? 2 : 3;
			this.wear(this.bodies, this.who[k]!, less, this.wet[k] === 1);
		}
	}

	/** The distance within which there are at most so many, and never more than `far`. */
	private within(most: number, far: number): number {
		let sum = 0;
		for (let b = 0; b < BINS; b++) if ((sum += this.bins[b]!) > most) return Math.min(b / 2, far);
		return far;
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
		if (this.seen === ROOM) return;
		this.who[this.seen] = i;
		this.off[this.seen] = far;
		this.wet[this.seen++] = wet ? 1 : 0;
		this.bins[Math.floor(far * 2)]!++;
		this.limbs?.tell(i, far, time, wet, p, this.object.matrix);
	}

	private wear(mesh: ChunkMesh, i: number, less: 0 | 1 | 2 | 3, wet: boolean): void {
		const { first, pieces, closest } = this.outfits;
		const all = this.library.pieces;
		for (let k = first[i]!; k < first[i + 1]!; k++) {
			const piece = pieces[k]!;
			mesh.put(i, all[less ? piece + less - 1 : closest[piece] || piece]!);
		}
		if (wet) mesh.put(i, all[this.umbrella + Math.max(less - 1, 0)]!);
	}

	private cast(i: number, wet: boolean): void {
		const { first, pieces, small, shade } = this.outfits;
		if (shade[i]) this.shadows.put(i, this.library.pieces[shade[i]!]!);
		for (let k = first[i]!; k < first[i + 1]!; k++)
			if (!small[pieces[k]!]) this.shadows.put(i, this.library.pieces[pieces[k]! + 1]!);
		if (wet) this.shadows.put(i, this.library.pieces[this.umbrella + 1]!);
	}

	dispose(): void {
		off(this.bodies, this.shadows);
	}
}
