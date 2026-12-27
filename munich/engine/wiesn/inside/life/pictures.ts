// Small pictures for everybody too far away to be a body: twenty moments of the halls' own
// movements, each in breeches, dirndl, trousers and skirt, from eight sides. As in people/
// pictures.ts a picture holds no colours but which cloth is where and which way it faces. Which of
// the moments stands for a row of the poses is worked out from where hands, head and hips are.
import {
	DoubleSide,
	GLSL3,
	type IUniform,
	LinearFilter,
	LinearMipmapLinearFilter,
	NoBlending,
	OrthographicCamera,
	RGBAFormat,
	Scene,
	ShaderMaterial,
	UnsignedByteType,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { ORDINARY } from '../../../people/build';
import { CHUNK_HEAD, ChunkMesh } from '../../../people/chunks';
import { table } from '../../../people/library';
import { PEOPLE_ROW, PER_PERSON } from '../../../people/people-glsl';
import type { Look } from '../../../people/wardrobe';
import { depthOf } from '../../../render/once';
import type { Chest } from './chest';
import { CLIPS, clip, WIDTH } from './clips';
import { HALL_PERSON } from './person.glsl';

/** Movement and share of its round; four that look alike share a frame of their own size. */
export const MOMENTS: readonly (readonly [string, number])[] = [
	...([
		['listen', 0.1],
		['talk', 0.4],
		['hold', 0.3],
		['laugh', 0.45]
	] as const),
	...([
		['drink', 0.56],
		['toast', 0.26],
		['raise', 0.5],
		['linked', 0]
	] as const),
	...([
		['arms', 0],
		['swing', 0.25],
		['dance', 0.2],
		['draught', 0.45]
	] as const),
	...([
		['sing', 0],
		['toasts', 0.25],
		['claps', 0],
		['claps', 0.25]
	] as const),
	...([
		['guard', 0],
		['chat', 0.2],
		['laden', 0.1],
		['laden', 0.6]
	] as const)
];
/** Width, height and middle of each frame, in metres over the ground. */
const FRAMES = [
	[1.2, 1.8, 0.82],
	[1.2, 1.8, 0.95],
	[1.54, 2.3, 1.55],
	[1.54, 2.3, 1.62],
	[1.42, 2.13, 1.02]
] as const;
export const SIDES = 8;
const KINDS = 4;
const [COLS, ROWS] = [32, 20];
/** Pixels of a picture, across and up, on a good graphics card. */
export const CELL = [64, 96] as const;
/** Radians they are taken from above: what one sees standing, and hardly less from the balcony. */
const DOWN = 0.14;

const f = (v: number) => v.toFixed(4);
export const PICTURE_GLSL = /* glsl */ `
const vec3 FRAMES[5] = vec3[5](${FRAMES.map((v) => `vec3(${v.map(f).join(', ')})`).join(', ')});
const vec2 PICTURES = vec2(${COLS}.0, ${ROWS}.0);
vec2 cellOf(int moment, int kind, int side) {
	int n = (moment * ${KINDS} + kind) * ${SIDES} + side;
	return vec2(float(n % ${COLS}), float(n / ${COLS}));
}`;

const VERTEX = /* glsl */ `
#define STILL
precision highp float;
precision highp int;
uniform float uTime;
${CHUNK_HEAD}
${HALL_PERSON}
${PICTURE_GLSL}
out vec4 vCloth;
out float vAccent;
out vec3 vFacing;
out vec2 vWithin;
void main() {
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	Person p = personAt(id, 0.0);
	vec3 place, face;
	bodyAt(p, a, b, place, face);
	place = facing(place, p.heading);
	face = facing(face, p.heading);
	vec3 frame = FRAMES[id / ${4 * KINDS * SIDES}];
	const vec3 up = vec3(0.0, ${f(Math.cos(DOWN))}, ${f(-Math.sin(DOWN))});
	const vec3 toward = vec3(0.0, ${f(Math.sin(DOWN))}, ${f(Math.cos(DOWN))});
	vec3 from = place - vec3(0.0, frame.z, 0.0);
	vec2 at = vec2(from.x / (frame.x * 0.5), dot(from, up) / (frame.y * 0.5));
	vec2 cell = vec2(float(id % ${COLS}), float(id / ${COLS}));
	gl_Position = vec4((cell + at * 0.5 + 0.5) / PICTURES * 2.0 - 1.0, -dot(from, toward) * 0.2, 1.0);
	int paint = int(b.x);
	if (paint == 12 || paint > 13) paint = 2;
	vCloth = vec4(paint == 2 ? 1.0 : 0.0, paint == 3 ? 1.0 : 0.0, paint == 0 ? 1.0 : 0.0, 1.0);
	vAccent = paint == 7 || paint == 6 || paint == 5 ? 1.0 : 0.0;
	vFacing = vec3(face.x, dot(face, up), dot(face, toward));
	vWithin = at;
}`;
const FRAGMENT = /* glsl */ `
precision highp float;
in vec4 vCloth;
in float vAccent;
in vec3 vFacing;
in vec2 vWithin;
layout(location = 0) out vec4 cloth;
layout(location = 1) out vec4 facing;
void main() {
	if (max(abs(vWithin.x), abs(vWithin.y)) > 0.97) discard;
	cloth = vCloth;
	vec3 n = normalize(vFacing) * (gl_FrontFacing ? 1.0 : -1.0);
	facing = vec4(n * 0.5 + 0.5, vAccent);
}`;

/** What the four wear, as the names of the chest. */
const WORN = [
	['breeches', 'braces', 'rolled', 'head', 'hair-short'],
	['dirndl', 'bare', 'blouse', 'head', 'hair-long'],
	['shirt', 'trousers', 'short', 'head', 'hair-short'],
	['shirt', 'skirt', 'short', 'head', 'hair-long']
];

/** Row, by row of the poses: the moment that looks most like it, among those of its stance. */
export function momentsOf(poses: Float32Array): Float32Array {
	const points = [0, 2, 5, 8, 4, 7].map((bone) => bone * 3);
	const REST = {
		0: [0, 0.95, 0],
		6: [0, 1.6, 0],
		15: [-0.18, 0.8, 0],
		24: [0.18, 0.8, 0],
		12: [-0.19, 1.14, 0],
		21: [0.19, 1.14, 0]
	} as Record<number, number[]>;
	const body = (row: number) =>
		points.flatMap((x) =>
			[0, 1, 2].map((r) => {
				const at = (row * WIDTH + x + r) * 4;
				const [px, py, pz] = REST[x]! as [number, number, number];
				return poses[at]! * px + poses[at + 1]! * py + poses[at + 2]! * pz + poses[at + 3]!;
			})
		);
	const known = MOMENTS.map(([name, share]) => {
		const c = CLIPS[clip(name)]!;
		return { stance: c.stance, body: body(c.row + Math.round(share * c.poses)) };
	});
	const out = new Float32Array(Math.max(...CLIPS.map((c) => c.row + c.poses + 1)));
	for (const c of CLIPS)
		for (let k = 0; k <= c.poses; k++) {
			const own = body(c.row + k);
			let [best, least] = [0, Number.POSITIVE_INFINITY];
			known.forEach((m, i) => {
				if (m.stance !== c.stance) return;
				const off = m.body.reduce((sum, v, j) => sum + (v - own[j]!) ** 2, 0);
				if (off < least) [best, least] = [i, off];
			});
			out[c.row + k] = best;
		}
	return out;
}

function sitters() {
	const count = MOMENTS.length * KINDS * SIDES;
	const wide = PEOPLE_ROW * PER_PERSON;
	const high = Math.ceil(count / PEOPLE_ROW);
	const rows = new Float32Array(wide * high * 4);
	const now = new Float32Array(256 * high * 4);
	for (let i = 0; i < count; i++) {
		const [name, share] = MOMENTS[Math.floor(i / (KINDS * SIDES))]!;
		const c = CLIPS[clip(name)]!;
		const at = (Math.floor(i / PEOPLE_ROW) * wide + (i % PEOPLE_ROW) * PER_PERSON) * 4;
		rows.set([0, 0, 0, ((i % SIDES) / SIDES) * Math.PI * 2], at);
		rows.set([1, 0, 0, 1], at + 8);
		rows.set([0, ORDINARY, 1, 0], at + 20);
		const k = clip(name);
		now.set([k + 64 * k, c.row + share * c.poses, 0, 63], i * 4);
	}
	return { people: table(rows, wide, high), now: table(now, 256, high), count };
}

export const pictureSkin = (uniforms: Record<string, IUniform>): ShaderMaterial =>
	new ShaderMaterial({
		glslVersion: GLSL3,
		uniforms: {
			...uniforms,
			...{ uTime: { value: 0 }, uClock: { value: 0 }, uMerry: { value: 0 } },
			uMet: { value: { x: 0, y: 0, z: 0, w: 0 } }
		},
		vertexShader: VERTEX,
		fragmentShader: FRAGMENT,
		blending: NoBlending,
		side: DoubleSide
	});

export function takePictures(
	renderer: WebGLRenderer,
	{ library, wardrobe }: Chest,
	uniforms: Record<string, IUniform>,
	share: number
): WebGLRenderTarget {
	const out = new WebGLRenderTarget(COLS * CELL[0] * share, ROWS * CELL[1] * share, {
		...{ count: 2, format: RGBAFormat, type: UnsignedByteType, generateMipmaps: true },
		...{ minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }
	});
	for (const texture of out.textures) texture.anisotropy = 4;
	const { people, now, count } = sitters();
	const seats = { uPeople: { value: people }, uNow: { value: now }, uWays: { value: now } };
	const material = pictureSkin({ ...uniforms, ...seats });
	const mesh = new ChunkMesh(material, count * 60);
	mesh.begin();
	for (let i = 0; i < count; i++) {
		const kind = Math.floor(i / SIDES) % KINDS;
		const look = {
			pieces: WORN[kind]!,
			woman: kind % 2 === 1,
			face: 0,
			style: 0
		} as unknown as Look;
		for (const name of look.pieces) {
			// What belongs to the fair has cloth of its own for the distance (crowd/clothes.ts).
			wardrobe.posing = kind < 2;
			const far = wardrobe.id(name);
			wardrobe.posing = false;
			const worn = /^(head|hair)/.test(name) || kind > 1 ? wardrobe.worn(look, name) : far;
			mesh.put(i, library.pieces[worn + 1]!);
		}
	}
	mesh.end();
	if (mesh.lost) throw new Error(`${mesh.lost} pieces of the small pictures found no room`);
	const scene = new Scene();
	scene.add(mesh);
	const before = renderer.getRenderTarget();
	const painted = depthOf(out);
	renderer.setRenderTarget(out);
	renderer.setClearColor(0x000000, 0);
	renderer.clear();
	renderer.render(scene, new OrthographicCamera());
	painted();
	renderer.setRenderTarget(before);
	mesh.geometry.dispose();
	for (const it of [material, people, now]) it.dispose();
	return out;
}
