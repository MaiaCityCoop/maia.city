// Paints every coat once, at the start, on the graphics card: feather by feather over a ground, in
// a few milliseconds. The picture keeps colour (as its square root, which spends the bits where an
// eye sees them) and how high each point lies, from which the shader draws the feathers' edges.
import {
	CustomBlending,
	GLSL3,
	InstancedBufferGeometry,
	InstancedInterleavedBuffer,
	InterleavedBufferAttribute,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	NearestFilter,
	NoBlending,
	OneFactor,
	OneMinusSrcAlphaFactor,
	OrthographicCamera,
	Scene,
	ShaderMaterial,
	type Texture,
	Vector4,
	WebGLArrayRenderTarget,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { carry } from '../../../render/carry';
import type { Coat, Patch, Quill, Rect } from './coats';
import type { Kind } from './kinds';
import { measure } from './model';
import { layFeathers, type Metric, PER_FEATHER } from './tiles';

export const WIDE = 1024;
export const HIGH = 512;

const VERTEX = /* glsl */ `
precision highp float;
in vec4 aPlace;
in vec4 aSize;
in vec4 aColour;
in vec4 aSeam;
out vec2 vAt;
flat out vec4 vColour;
flat out vec4 vEdge;
flat out vec4 vCore;
flat out vec4 vSelf;
const float MARGIN = 0.3;
vec3 unpack(float c) {
	int n = int(c);
	return pow(vec3(float(n / 65536), float((n / 256) % 256), float(n % 256)) / 255.0, vec3(1.1));
}
void main() {
	vec2 corner = vec2(float(gl_VertexID % 2), float(gl_VertexID / 2));
	vAt = vec2((corner.x * 2.0 - 1.0) * (1.0 + MARGIN), corner.y * (1.0 + MARGIN));
	// In metres first, because the picture is not as wide for a metre as it is long.
	vec2 metre = vec2(aSize.z, aSize.w);
	vec2 size = aSize.xy * metre;
	vec2 way = vec2(-cos(aPlace.z), sin(aPlace.z)), side = vec2(sin(aPlace.z), cos(aPlace.z));
	vec2 at = aPlace.xy + ((vAt.y - 1.0) * size.x * way + vAt.x * 0.5 * size.y * side) / metre;
	vColour = aColour;
	vEdge = vec4(unpack(aSeam.x), aSeam.y);
	vCore = vec4(unpack(aSeam.z), aSeam.w);
	vSelf = vec4(size, aPlace.w, 0.0);
	gl_Position = vec4(at.x * 2.0 - 1.0, at.y * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vAt;
flat in vec4 vColour, vEdge, vCore, vSelf;
layout(location = 0) out vec4 oColour;
layout(location = 1) out vec4 oHigh;
float hash(float n) { return fract(sin(n * 91.345 + vSelf.z) * 47453.5453); }
float noise(float p) { float i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
float noise2(vec2 p) { return mix(noise(p.x + floor(p.y) * 17.0), noise(p.x + floor(p.y + 1.0) * 17.0), smoothstep(0.0, 1.0, fract(p.y))); }
void main() {
	float x = vAt.x, y = vAt.y, ax = abs(x);
	float metresLong = vSelf.x, metresWide = vSelf.y;
	int pattern = int(vColour.w) % 8;
	bool square = vColour.w >= 8.0;
	float lift = fract(vColour.w) / 0.9;
	// Which barb this is: they leave the shaft at a slant, one beside the other.
	float along = y * metresLong - ax * 0.5 * metresWide * 0.9;
	float strand = along / 0.0016 + (x < 0.0 ? 31.0 : 0.0);
	float fray = (noise(strand * 0.5) - 0.5) * 0.09;
	float root = y < 0.45 ? mix(0.72, 1.0, smoothstep(0.0, 0.45, y)) : 1.0;
	float r = y < 0.5 ? ax / root : pow(pow(ax, 2.3) + pow((y - 0.5) * 2.0, 2.3), 1.0 / 2.3);
	if (square) r = y < 0.74 ? ax / root : pow(pow(ax, 4.5) + pow((y - 0.74) / 0.26, 2.6), 1.0 / 4.0);
	float edge = 1.0 - r + fray * (square ? 0.45 : 1.0);
	float soft = max(fwidth(edge), 0.02);
	float cover = smoothstep(0.0, soft * 1.6, edge);
	// Beside and behind its end a feather leaves a little dark on those it lies on.
	float dark = (1.0 - cover) * 0.5 * lift * smoothstep(0.3, 0.02, -edge) * smoothstep(0.25, 0.6, y);
	vec3 c = vColour.rgb * mix(0.84, 1.04, smoothstep(0.1, 0.95, y));
	c = mix(c, vCore.rgb, vCore.a * smoothstep(0.62, 0.12, ax + 0.25 * fray) * smoothstep(1.0, 0.75, y));
	float rim = vEdge.a;
	if (pattern == 1) {
		// Fine waves right across, never quite straight: the flanks of a drake.
		float wave = sin((y * metresLong + 0.0011 * noise(x * 5.0 + 3.0) - x * x * 0.0012) / 0.0021 * 6.2832);
		c *= 0.84 + 0.2 * smoothstep(-0.5, 0.6, wave);
	} else if (pattern == 2) {
		// A dark feather with one pale loop inside it: a hen mallard.
		float loop = smoothstep(0.07, 0.02, abs(edge - 0.52 - fray)) * smoothstep(0.35, 0.55, y);
		c = mix(c, vEdge.rgb, 0.75 * loop);
	} else if (pattern == 3) {
		c = mix(c, vCore.rgb, 0.8 * smoothstep(0.3, 0.1, ax) * smoothstep(0.98, 0.8, y));
	} else if (pattern == 4) {
		// A goose's neck lies in folds, dark between them.
		c *= mix(0.6, 1.08, smoothstep(0.0, 0.5, edge));
	} else if (pattern == 5) {
		c = mix(c, vCore.rgb, 0.85 * smoothstep(0.4, 0.6, abs(fract(y * metresLong / 0.012) - 0.5) * 2.0));
	}
	float seam = rim > 0.0 ? 1.0 - smoothstep(rim * 0.55, rim * 1.1, edge) : 0.0;
	c = mix(c, vEdge.rgb, seam * (0.82 + 0.18 * noise(strand)) * smoothstep(0.15, 0.5, y));
	c *= 0.93 + 0.14 * noise(strand);
	c *= 0.96 + 0.08 * noise2(vec2(along / 0.004, x * 3.0));
	float shaft = smoothstep(0.075, 0.02, ax) * smoothstep(0.98, 0.85, y) * step(0.018, metresLong);
	c *= 1.0 - 0.22 * shaft;
	float high = mix(0.5, mix(0.3, 0.9, y) - 0.14 * x * x + 0.05 * noise(strand) + 0.06 * shaft, 0.3 + 0.7 * lift);
	oColour = vec4(c * cover, cover + dark);
	oHigh = vec4(high * cover, 0.0, 0.0, cover);
}`;

const FULL = /* glsl */ `
precision highp float;
out vec2 vUv;
void main() {
	vUv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
	gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}`;
const GROUND = /* glsl */ `
precision highp float;
uniform vec4 uColour;
layout(location = 0) out vec4 oColour;
layout(location = 1) out vec4 oHigh;
void main() { oColour = vec4(uColour.rgb, 1.0); oHigh = vec4(0.4, 0.0, 0.0, 1.0); }`;
const JOIN = /* glsl */ `
precision highp float;
uniform sampler2D tColour, tHigh;
in vec2 vUv;
out vec4 oOut;
void main() { oOut = vec4(texture(tColour, vUv).rgb, texture(tHigh, vUv).r); }`;

const flat = {
	glslVersion: GLSL3,
	depthTest: false,
	depthWrite: false,
	toneMapped: false
} as const;

type Job = { rect: Rect; base: number; feathers: number[] };
const quarter = (h: number, s: number) => (((h >> s) & 255) / 255) ** 1.1;

/** The long feathers as one patch each, filling its strip from root to tip. */
const strips = ({ rect, drape, tips, tail }: Coat['quill'], long: number): Job[] =>
	[drape, tips, tail].map((q: Quill, i) => {
		const patch: Patch = {
			...{
				u: [1, 1],
				v: [
					[0.5, 0.5],
					[0.5, 0.5]
				],
				long,
				wide: 0.034,
				free: 1,
				slant: 180
			},
			...{ loose: 0, vary: 0, lift: 0.3, ...q }
		};
		const metric: Metric = { long, girth: () => 0.036 };
		return {
			rect: { ...rect, y: rect.y + (rect.h * i) / 3, h: rect.h / 3 },
			base: q.seam ?? q.colour,
			feathers: layFeathers([patch], metric, 77 + i).slice(0, PER_FEATHER)
		};
	});

/** Everything there is to paint for a kind of bird. */
export function jobsOf({ shape, coat }: Kind, seed: number): Job[] {
	const body = measure(shape);
	const [back, front] = [shape.head[0]!, shape.head[shape.head.length - 1]!];
	const middle = shape.head[Math.floor(shape.head.length / 2)]!;
	const skull: Metric = {
		long: front[0] - back[0],
		girth: () => (Math.PI * (middle[2] + (middle[3] + middle[4]) / 2)) / 2
	};
	const { plan, quills } = shape.wing;
	const chord = plan[0]![1] - plan[0]![2];
	const wing: Metric = { long: plan[plan.length - 1]![0], girth: () => chord };
	const job = (
		part: { rect: Rect; base: number; patches: readonly Patch[] },
		m: Metric,
		n: number
	) => ({
		rect: part.rect,
		base: part.base,
		feathers: layFeathers(part.patches, m, seed * 8 + n)
	});
	return [
		job({ rect: coat.body, base: coat.base, patches: coat.patches }, body, 0),
		job(coat.head, skull, 1),
		job(coat.wing, wing, 2),
		job(coat.under, wing, 3),
		...strips(coat.quill, quills.long)
	];
}

export class Plumage {
	readonly target: WebGLArrayRenderTarget;
	/** Feathers painted, for whoever wants to know. */
	feathers = 0;

	/** The feathers of one kind after the other, then all of them at once onto the card. */
	static *painted(renderer: WebGLRenderer, kinds: readonly Kind[]): Generator<void, Plumage> {
		const jobs: Job[] = [];
		for (const [i, kind] of kinds.entries()) {
			jobs.push(...jobsOf(kind, i));
			yield;
		}
		return new Plumage(renderer, kinds, jobs);
	}

	constructor(
		renderer: WebGLRenderer,
		kinds: readonly Kind[],
		jobs = kinds.flatMap((k, i) => jobsOf(k, i))
	) {
		const layers = Math.max(...jobs.map((j) => j.rect.layer)) + 1;
		const [wide, high] = [WIDE * carry.painted, HIGH * carry.painted];
		this.target = new WebGLArrayRenderTarget(wide, high, layers, {
			depthBuffer: false,
			generateMipmaps: true,
			minFilter: LinearMipmapLinearFilter,
			magFilter: LinearFilter,
			anisotropy: 4
		});
		this.paint(renderer, jobs, layers);
	}

	get texture(): Texture {
		return this.target.texture;
	}

	private paint(renderer: WebGLRenderer, jobs: Job[], layers: number): void {
		const { width, height } = this.target;
		const wet = new WebGLRenderTarget(width, height, {
			count: 2,
			depthBuffer: false,
			minFilter: NearestFilter,
			magFilter: NearestFilter
		});
		const [scene, camera] = [new Scene(), new OrthographicCamera()];
		const feathers = new ShaderMaterial({
			...flat,
			vertexShader: VERTEX,
			fragmentShader: FRAGMENT,
			transparent: true,
			blending: CustomBlending,
			blendSrc: OneFactor,
			blendDst: OneMinusSrcAlphaFactor,
			blendSrcAlpha: OneFactor,
			blendDstAlpha: OneMinusSrcAlphaFactor
		});
		const ground = new ShaderMaterial({
			...flat,
			vertexShader: FULL,
			fragmentShader: GROUND,
			uniforms: { uColour: { value: new Vector4() } },
			blending: NoBlending
		});
		const join = new ShaderMaterial({
			...flat,
			vertexShader: FULL,
			fragmentShader: JOIN,
			uniforms: { tColour: { value: wet.textures[0] }, tHigh: { value: wet.textures[1] } },
			blending: NoBlending
		});
		const all = new InstancedBufferGeometry();
		all.setDrawRange(0, 3);
		all.instanceCount = 1;
		const sheet = new Mesh(all, ground);
		sheet.frustumCulled = false;
		const [before, auto] = [renderer.getRenderTarget(), renderer.autoClear];
		renderer.autoClear = false;
		const draw = (mesh: Mesh, to: WebGLRenderTarget, layer = 0) => {
			scene.children.length = 0;
			scene.add(mesh);
			renderer.setRenderTarget(to, layer);
			renderer.render(scene, camera);
		};
		for (let layer = 0; layer < layers; layer++) {
			for (const { rect, base, feathers: list } of jobs) {
				if (rect.layer !== layer) continue;
				const [x, y] = [Math.round(rect.x * width), Math.round(rect.y * height)];
				const [w, h] = [Math.round(rect.w * width), Math.round(rect.h * height)];
				wet.viewport.set(x, y, w, h);
				wet.scissor.set(x, y, w, h);
				wet.scissorTest = true;
				ground.uniforms.uColour!.value.set(
					quarter(base, 16),
					quarter(base, 8),
					quarter(base, 0),
					1
				);
				sheet.material = ground;
				draw(sheet, wet);
				if (!list.length) continue;
				const mesh = new Mesh(quads(list), feathers);
				mesh.frustumCulled = false;
				draw(mesh, wet);
				mesh.geometry.dispose();
				this.feathers += list.length / PER_FEATHER;
			}
			sheet.material = join;
			draw(sheet, this.target, layer);
		}
		renderer.setRenderTarget(before);
		renderer.autoClear = auto;
		for (const m of [feathers, ground, join, wet, all]) m.dispose();
	}

	dispose(): void {
		this.target.dispose();
	}
}

function quads(list: number[]): InstancedBufferGeometry {
	const geometry = new InstancedBufferGeometry();
	geometry.setIndex([0, 1, 3, 0, 3, 2]);
	const buffer = new InstancedInterleavedBuffer(new Float32Array(list), PER_FEATHER);
	['aPlace', 'aSize', 'aColour', 'aSeam'].forEach((name, i) =>
		geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, i * 4))
	);
	geometry.instanceCount = list.length / PER_FEATHER;
	return geometry;
}
