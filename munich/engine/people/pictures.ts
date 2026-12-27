// Small pictures of people for everyone who is too far away to be a body. They are taken at the
// start with the same models and poses: twenty kinds of people, from eight sides and two heights,
// in four moments of their stride. A picture holds no colours but which cloth is where, and the
// direction it faces, so each person still wears their own clothes and stands in the city's light.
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
import { carry } from '../render/carry';
import { depthOf } from '../render/once';
import { HEAVIER, MEAN_WEIGHT, ORDINARY, packed } from './build';
import { CHUNK_HEAD, ChunkMesh } from './chunks';
import { type Library, table } from './library';
import { clip, hold } from './motion/clips';
import { PEOPLE_ROW, PER_PERSON, PERSON_VERTEX } from './people-glsl';
import { isMeasured } from './measured';
import type { Wardrobe } from './wardrobe';

type Sitter = {
	doing: string;
	pieces: string[];
	right?: string;
	left?: string;
	umbrella?: boolean;
	/** Cut for a woman, where the wardrobe has such a cut. */
	woman?: boolean;
	child?: boolean;
};
const body = (cut: string, legs: string, arms: string, hair: string) => [
	cut,
	legs,
	arms,
	'head',
	`hair-${hair}`
];
const KINDS: Record<string, Sitter> = {
	jacket: { doing: 'walk1', pieces: body('jacket', 'trousers', 'long', 'short') },
	coat: { doing: 'walk1', pieces: body('coat', 'trousers', 'long', 'long'), woman: true },
	puffer: { doing: 'walk1', pieces: body('puffer', 'trousers', 'thick', 'short') },
	shirt: { doing: 'walk1', pieces: body('shirt', 'trousers', 'short', 'long'), woman: true },
	shorts: { doing: 'walk1', pieces: body('shirt', 'shorts', 'short', 'short') },
	dress: { doing: 'walk1', pieces: body('dress', 'bare', 'short', 'long'), woman: true },
	rainy: {
		doing: 'walk1',
		pieces: [...body('jacket', 'trousers', 'long', 'short'), 'umbrella'],
		umbrella: true
	},
	rainyStill: {
		doing: 'stand',
		pieces: [...body('coat', 'trousers', 'long', 'long'), 'umbrella'],
		umbrella: true,
		woman: true
	},
	talkWarm: { doing: 'talk', pieces: body('jacket', 'trousers', 'long', 'short') },
	talkLight: { doing: 'talk', pieces: body('shirt', 'trousers', 'short', 'long'), woman: true },
	sitWarm: { doing: 'dine', pieces: body('jacket', 'trousers', 'long', 'short') },
	sitLight: { doing: 'dine', pieces: body('shirt', 'trousers', 'short', 'long'), woman: true },
	pram: {
		doing: 'walk1',
		pieces: [...body('jacket', 'trousers', 'long', 'long'), 'pram'],
		right: 'push',
		left: 'push',
		woman: true
	},
	wheelchair: {
		doing: 'sit',
		pieces: [...body('jacket', 'trousers', 'long', 'short'), 'wheelchair'],
		right: 'wheels',
		left: 'wheels'
	},
	dog: { doing: 'dogWalk', pieces: ['dog'] },
	// Added later, so that nobody's number changed: the other sex in the commonest clothes, and children.
	shirtMan: { doing: 'walk1', pieces: body('shirt', 'trousers', 'short', 'short') },
	jacketWoman: {
		doing: 'walk1',
		pieces: body('jacket', 'trousers', 'long', 'long'),
		woman: true
	},
	shortsWoman: { doing: 'walk1', pieces: body('shirt', 'shorts', 'short', 'long'), woman: true },
	child: { doing: 'walk1', pieces: body('shirt', 'trousers', 'long', 'short'), child: true },
	talkLightMan: { doing: 'talk', pieces: body('shirt', 'trousers', 'short', 'short') }
};
export const PICTURES = Object.keys(KINDS);
export const pictureNumber = (name: string) => Math.max(PICTURES.indexOf(name), 0);

const [SIDES, MOMENTS, HEIGHTS] = [8, 4, 2];
const EACH = SIDES * MOMENTS * HEIGHTS;
const COLS = 32;
const ROWS = 40;
/** Those that walk: their second half stride is the first one mirrored. */
const WALKS = PICTURES.flatMap((name, i) => (KINDS[name]!.doing.startsWith('walk') ? [i] : []));
/** A picture is this many metres, centred this high over the feet and this far ahead. */
const WIDE = 1.5;
const TALL = 2.4;
const MIDDLE = 1.1;
/** Radians the two sets are taken from above: a walker's view, and one from the roofs. */
const LOW = 0.1;
const HIGH = 0.85;

export const PICTURE_GLSL = /* glsl */ `
const vec2 PICTURE = vec2(${WIDE}, ${TALL});
const vec2 PICTURES = vec2(${COLS}.0, ${ROWS}.0);
const float MIDDLE = ${MIDDLE};
const float LOOKDOWN = ${((LOW + HIGH) / 2).toFixed(3)};
/** The pram's picture is taken further ahead, or it would be cut off. */
float aheadOf(int kind) { return kind == ${PICTURES.indexOf('pram')} ? 0.42 : 0.0; }
bool walks(int kind) { return ${WALKS.map((i) => `kind == ${i}`).join(' || ')}; }
/** Column and row of a picture; the second half of a stride is the first one mirrored. */
vec2 cellOf(int kind, float around, float phase, bool above, out bool mirrored) {
	float turn = around / 6.28318531 * ${SIDES}.0;
	mirrored = walks(kind) && fract(phase) >= 0.5;
	int side = int(mod(floor((mirrored ? -turn : turn) + 0.5), ${SIDES}.0));
	int moment = walks(kind) ? int(fract(phase * 2.0) * ${MOMENTS}.0) : int(fract(phase) * ${MOMENTS}.0);
	int n = kind * ${EACH} + (above ? ${SIDES * MOMENTS} : 0) + moment * ${SIDES} + side;
	return vec2(float(n % ${COLS}), float(n / ${COLS}));
}`;

const VERTEX = /* glsl */ `
precision highp float;
precision highp int;
uniform float uTime;
${CHUNK_HEAD}
${PERSON_VERTEX}
out vec4 vCloth;
out float vAccent;
out vec3 vFacing;
out vec2 vWithin;
${PICTURE_GLSL}
void main() {
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	Person p = personAt(id, 0.0);
	p.umbrella = p.looks.w > 0.5;
	vec3 place, turned;
	bodyAt(p, a, b, place, turned);
	place.z += p.at.y;
	place = facing(place, p.heading);
	turned = facing(turned, p.heading);
	float c = cos(p.at.z), s = sin(p.at.z);
	vec3 up = vec3(0.0, c, -s), toward = vec3(0.0, s, c);
	vec3 from = place - vec3(0.0, ${MIDDLE.toFixed(3)}, 0.0);
	vec2 at = vec2(from.x / ${(WIDE / 2).toFixed(3)}, dot(from, up) / ${(TALL / 2).toFixed(4)});
	vec2 cell = vec2(float(id % ${COLS}), float(id / ${COLS}));
	gl_Position = vec4((cell + at * 0.5 + 0.5) / PICTURES * 2.0 - 1.0, -dot(from, toward) * 0.2, 1.0);
	int paint = int(b.x) == 12 ? 2 : int(b.x);
	// What shows of the head between two locks is dark as they are, no bright spot.
	if (paint == 0 && a.y > 1.55 && (a.z > 0.03 || a.y > 1.735)) paint = 1;
	vCloth = vec4(paint == 2 ? 1.0 : 0.0, paint == 3 ? 1.0 : 0.0, paint == 0 ? 1.0 : 0.0, 1.0);
	vAccent = paint == 7 || paint == 6 ? 1.0 : 0.0;
	vFacing = vec3(turned.x, dot(turned, up), dot(turned, toward));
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
	if (max(abs(vWithin.x), abs(vWithin.y)) > 0.98) discard;
	cloth = vCloth;
	vec3 n = normalize(vFacing) * (gl_FrontFacing ? 1.0 : -1.0);
	facing = vec4(n * 0.5 + 0.5, vAccent);
}`;

/** Who sits for them weighs what most people do; far.ts makes each one broader or slimmer. */
const MEAN = () =>
	isMeasured()
		? packed(1 + HEAVIER * MEAN_WEIGHT, { shoulders: -1, belly: 1, stoop: 1, clear: 1 })
		: ORDINARY;

/** One row per picture in a table shaped like the people's. */
function sitters(): Float32Array {
	const count = PICTURES.length * EACH;
	const width = PEOPLE_ROW * PER_PERSON;
	const rows = new Float32Array(width * Math.ceil(count / PEOPLE_ROW) * 4);
	for (let i = 0; i < count; i++) {
		const { doing, right, left, umbrella, child } = KINDS[PICTURES[Math.floor(i / EACH)]!]!;
		const side = i % SIDES;
		const moment = Math.floor(i / SIDES) % MOMENTS;
		const above = Math.floor(i / (SIDES * MOMENTS)) % HEIGHTS;
		const phase = (moment + 0.5) / MOMENTS / (doing.startsWith('walk') ? 2 : 1);
		const ahead = PICTURES[Math.floor(i / EACH)] === 'pram' ? 0.42 : 0;
		const at = (Math.floor(i / PEOPLE_ROW) * width + (i % PEOPLE_ROW) * PER_PERSON) * 4;
		rows.set([0, ahead, above ? HIGH : LOW, (side / SIDES) * Math.PI * 2], at);
		const arms = (right ? hold(right) + 1 : 0) + (left ? hold(left) + 1 : 0) * 16;
		rows.set([0, 0, clip(doing), arms], at + 4);
		rows.set([1, 0, 0, 9], at + 8);
		rows.set([phase, MEAN(), child ? 1.24 : 1, umbrella ? 1 : 0], at + 20);
	}
	return rows;
}

const target = (w: number, h: number) => {
	const t = new WebGLRenderTarget(w, h, {
		count: 2,
		format: RGBAFormat,
		type: UnsignedByteType,
		minFilter: LinearMipmapLinearFilter,
		magFilter: LinearFilter,
		generateMipmaps: true
	});
	for (const texture of t.textures) texture.anisotropy = 4;
	return t;
};

export function takePictures(
	renderer: WebGLRenderer,
	library: Library,
	wardrobe: Wardrobe,
	uniforms: Record<string, IUniform>,
	size = carry.person
): WebGLRenderTarget {
	const out = target(COLS * size, ROWS * size * (TALL / WIDE));
	const people = table(
		sitters(),
		PEOPLE_ROW * PER_PERSON,
		Math.ceil((PICTURES.length * EACH) / PEOPLE_ROW)
	);
	const material = new ShaderMaterial({
		glslVersion: GLSL3,
		uniforms: { ...uniforms, uTime: { value: 0 }, uPeople: { value: people } },
		vertexShader: VERTEX,
		fragmentShader: FRAGMENT,
		blending: NoBlending,
		side: DoubleSide
	});
	const mesh = new ChunkMesh(material, 40000);
	mesh.begin();
	PICTURES.forEach((name, k) => {
		for (let i = 0; i < EACH; i++)
			for (const piece of KINDS[name]!.pieces) {
				const id = KINDS[name]!.woman ? wardrobe.womans(piece) : wardrobe.id(piece);
				// Taken of the models people have right before they become pictures.
				mesh.put(k * EACH + i, library.pieces[id + (isMeasured() ? 2 : 1)]!);
			}
	});
	mesh.end();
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
	material.dispose();
	people.dispose();
	return out;
}
