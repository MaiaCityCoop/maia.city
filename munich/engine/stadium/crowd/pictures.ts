// Small pictures of spectators for everyone who is too far away to be a body: every movement at two
// moments, from eight sides and two heights, taken with the same models and poses as the near ones.
// A picture holds no colours but which cloth is where, and which way it faces, so that everybody
// keeps their own clothes and stands in the light of the stadium.
import {
	Color,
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
import { ORDINARY } from '../../people/build';
import { CHUNK_HEAD, ChunkMesh } from '../../people/chunks';
import type { Library } from '../../people/library';
import type { Wardrobe } from '../../people/wardrobe';
import { depthOf } from '../../render/once';
import { CLIPS } from './clips';
import { FAN_VERTEX, PAINTS } from './fan.glsl';

const [SIDES, MOMENTS] = [8, 2];
export const COLUMNS = SIDES * MOMENTS * 2;
export const LINES = CLIPS.length;
/** A picture is so many metres wide and high, and its middle is so high over the feet. */
const [WIDE, TALL, MIDDLE] = [1.5, 2.25, 1.03];
/** Radians from above for a look across the pitch and for one from the roofs. */
const [LOW, HIGH] = [0.06, 0.8];

export const PICTURE_GLSL = /* glsl */ `
const vec2 PICTURE = vec2(${WIDE}, ${TALL});
const vec2 PICTURES = vec2(${COLUMNS}.0, ${LINES}.0);
const float MIDDLE = ${MIDDLE};
/** Column and line of a movement seen from a side, at a moment, from beside or from above. */
vec2 cellOf(int which, float around, float phase, bool above) {
	int side = int(mod(floor(around / 6.28318531 * ${SIDES}.0 + 0.5), ${SIDES}.0));
	int moment = int(fract(phase) * ${MOMENTS}.0);
	return vec2(float((above ? ${SIDES * MOMENTS} : 0) + moment * ${SIDES} + side), float(which));
}`;

const VERTEX = /* glsl */ `
precision highp float;
precision highp int;
uniform float uTime;
${CHUNK_HEAD}
${FAN_VERTEX}
out vec4 vCloth;
out float vAccent;
out vec3 vFacing;
out vec2 vWithin;
void main() {
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x), column = id % ${COLUMNS}, line = id / ${COLUMNS};
	int side = column % ${SIDES}, moment = (column / ${SIDES}) % ${MOMENTS};
	Fan p;
	p.at = vec3(0.0);
	p.a = p.b = p.most = line;
	p.w = 0.0;
	p.pa = p.pb = (float(moment) + 0.5) / ${MOMENTS}.0;
	p.scale = 1.0;
	p.sky = 1.0;
	p.looks = vec4(0.37, ${ORDINARY.toFixed(1)}, 1.0, 0.0);
	vec3 place, turned;
	bodyAt(p, vec2(0.0), a, b, place, turned);
	float around = float(side) / ${SIDES}.0 * 6.28318531, tilt = column >= ${SIDES * MOMENTS} ? ${HIGH} : ${LOW};
	place = facing(place, around);
	turned = facing(turned, around);
	float c = cos(tilt), s = sin(tilt);
	vec3 up = vec3(0.0, c, -s), toward = vec3(0.0, s, c);
	vec3 from = place - vec3(0.0, ${MIDDLE.toFixed(3)}, 0.0);
	vec2 at = vec2(from.x / ${(WIDE / 2).toFixed(3)}, dot(from, up) / ${(TALL / 2).toFixed(4)});
	vec2 cell = vec2(float(column), float(line));
	gl_Position = vec4((cell + at * 0.5 + 0.5) / vec2(${COLUMNS}.0, ${LINES}.0) * 2.0 - 1.0, -dot(from, toward) * 0.2, 1.0);
	int paint = int(b.x) == 12 ? 2 : int(b.x);
	vCloth = vec4(paint == 2 ? 1.0 : 0.0, paint == 3 ? 1.0 : 0.0, paint == 0 ? 1.0 : 0.0, 1.0);
	vAccent = paint == ${PAINTS.scarf} ? 1.0 : 0.0;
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
	facing = vec4(normalize(vFacing) * (gl_FrontFacing ? 1.0 : -1.0) * 0.5 + 0.5, vAccent);
}`;

const WARM = ['jacket', 'trousers', 'long'];
const LIGHT = ['shirt', 'trousers', 'short'];

export class Pictures {
	readonly target: WebGLRenderTarget;
	constructor(private wide: number) {
		const target = new WebGLRenderTarget(COLUMNS * wide, LINES * wide * (TALL / WIDE), {
			...{ count: 2, format: RGBAFormat, type: UnsignedByteType, generateMipmaps: true },
			...{ minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }
		});
		for (const texture of target.textures) texture.anisotropy = 2;
		this.target = target;
	}

	/** Says whether pictures so many points wide are new, and have to be taken again. */
	resize(wide: number): boolean {
		if (wide === this.wide) return false;
		this.wide = wide;
		this.target.setSize(COLUMNS * wide, LINES * wide * (TALL / WIDE));
		return true;
	}

	/** Takes all of them anew, for people in jackets or in shirts. */
	take(
		renderer: WebGLRenderer,
		library: Library,
		wardrobe: Wardrobe,
		uniforms: Record<string, IUniform>,
		light: boolean
	): void {
		const material = new ShaderMaterial({
			glslVersion: GLSL3,
			uniforms: { ...uniforms, uTime: { value: 0 } },
			vertexShader: VERTEX,
			fragmentShader: FRAGMENT,
			blending: NoBlending,
			side: DoubleSide
		});
		const mesh = new ChunkMesh(material, 42000);
		mesh.begin();
		const pieces = [...(light ? LIGHT : WARM), 'head', 'hair-short', 'scarf-neck', 'scarf-held'];
		for (let i = 0; i < COLUMNS * LINES; i++)
			for (const piece of pieces) mesh.put(i, library.pieces[wardrobe.id(piece) + 1]!);
		mesh.end();
		const scene = new Scene();
		scene.add(mesh);
		const [before, colour, alpha] = [
			renderer.getRenderTarget(),
			renderer.getClearColor(new Color()),
			renderer.getClearAlpha()
		];
		const painted = depthOf(this.target);
		renderer.setRenderTarget(this.target);
		renderer.setClearColor(0x000000, 0);
		renderer.clear();
		renderer.render(scene, new OrthographicCamera());
		painted();
		renderer.setRenderTarget(before);
		renderer.setClearColor(colour, alpha);
		mesh.geometry.dispose();
		material.dispose();
		if (mesh.lost) console.error('pictures of the crowd: no room for', mesh.lost);
	}

	dispose(): void {
		this.target.dispose();
	}
}
