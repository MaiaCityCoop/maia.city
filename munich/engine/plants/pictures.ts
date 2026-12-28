// Pictures of the grown trees for the distance. Each model is photographed from eight sides at three
// heights whenever the season changes; a far tree is one card that mixes the nearest four pictures.
import {
	type BufferAttribute,
	Color,
	DoubleSide,
	GLSL3,
	InstancedBufferGeometry,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	NearestFilter,
	NoBlending,
	OrthographicCamera,
	RGFormat,
	ShaderMaterial,
	Sphere,
	Vector2,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { carry } from '../render/carry';
import { HELD, TONE } from './light';
import { meanOf, type Model, type V3 } from './model';
import { DITHER, plants } from './shade';

export const SIDES = 8;
/** Degrees over the horizon a tree is photographed from: the street, the roofs, the sky. */
export const HEIGHTS = [2, 36, 74] as const;
const FRAME = [80, 120] as const;
const [WIDE, TALL] = [FRAME[0] * SIDES, FRAME[1] * HEIGHTS.length];
const RAD = Math.PI / 180;

/** Models across and down in one sheet: no empty places, and no side longer than cards can take. */
export const sheetOf = (count: number): [number, number] => {
	let best: [number, number] = [count, 1];
	const rate = ([a, b]: [number, number]) =>
		a * b * 1e6 + Math.max(a * WIDE, b * TALL) + (a * WIDE > 8192 ? 1e12 : 0);
	for (let across = 1; across <= count; across++) {
		const next: [number, number] = [across, Math.ceil(count / across)];
		if (rate(next) < rate(best)) best = next;
	}
	return best;
};
export const sheetBytes = (count: number) => {
	const [a, b] = sheetOf(count);
	return a * b * WIDE * TALL * (4 + 2) * (4 / 3);
};

const photo = () =>
	new ShaderMaterial({
		glslVersion: GLSL3,
		side: DoubleSide,
		blending: NoBlending,
		uniforms: {
			uLeaves: plants.uLeaves,
			uLeafy: plants.uLeafy,
			uBox: { value: new Vector2(1, 1) }
		},
		vertexShader: /* glsl */ `
			in vec3 leaf;
			in vec4 tint;
			in vec4 sway;
			out vec3 vLeaf;
			out vec4 vTint;
			out vec2 vFace;
			uniform vec2 uBox;
			uniform float uLeafy;
			${HELD}
			void main() {
				float side = float(gl_InstanceID % ${SIDES}), row = float(gl_InstanceID / ${SIDES});
				float turn = side / ${SIDES}.0 * 6.2831853;
				float high = vec3(${HEIGHTS.map((h) => (h * RAD).toFixed(4)).join(', ')})[int(row)];
				vec3 back = vec3(sin(turn) * cos(high), sin(high), cos(turn) * cos(high));
				vec3 right = vec3(cos(turn), 0.0, -sin(turn));
				vec3 top = cross(back, right);
				vec3 at = position - vec3(0.0, uBox.x, 0.0);
				vec2 spot = vec2(dot(at, right) / uBox.y,
					dot(at, top) / (uBox.x * cos(high) + uBox.y * sin(high)));
				vLeaf = leaf;
				vTint = vec4(tint.rgb * sqrt(plantHeld(tint.a > 0.4 ? sway.w : mix(0.85, sway.w, uLeafy))), tint.a);
				vFace = vec2(dot(normal, right), dot(normal, top));
				vec2 frame = (vec2(side, row) + spot * 0.5 + 0.5) / vec2(${SIDES}.0, ${HEIGHTS.length}.0);
				gl_Position = vec4(frame * 2.0 - 1.0, -dot(at, back) / 60.0, 1.0);
			}`,
		fragmentShader: /* glsl */ `
			precision mediump sampler2DArray;
			uniform sampler2DArray uLeaves;
			in vec3 vLeaf;
			in vec4 vTint;
			in vec2 vFace;
			layout(location = 0) out vec4 colour;
			layout(location = 1) out vec4 face;
			${DITHER}
			${TONE}
			void main() {
				// Sharper than it should be: a far crown is a grain of leaves and gaps, never smooth.
				vec2 texel = texture(uLeaves, vLeaf, vTint.a > 0.4 ? -1.75 : 0.0).rg;
				// A leaf has an edge; of a fine twig only a share of the dots is drawn.
				float mask = vTint.a > 0.4 ? step(0.32, texel.g) : step(plantDither(gl_FragCoord.xy), texel.g);
				if (mask < 0.5) discard;
				colour = vec4(vTint.rgb * sqrt(plantTone(texel.r)), 1.0);
				face = vec4(vFace / max(length(vFace), 1.0) * 0.5 + 0.5, 0.0, 1.0);
			}`
	});

/** Copies a photo into the sheet and lets its colour run past the edge, so no dark rim shows. */
const develop = () =>
	new ShaderMaterial({
		glslVersion: GLSL3,
		blending: NoBlending,
		depthTest: false,
		depthWrite: false,
		uniforms: { tColour: { value: null }, tFace: { value: null }, uMean: { value: new Color() } },
		vertexShader:
			'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
		fragmentShader: /* glsl */ `
			uniform sampler2D tColour, tFace;
			uniform vec3 uMean;
			in vec2 vUv;
			layout(location = 0) out vec4 colour;
			layout(location = 1) out vec4 face;
			void main() {
				vec2 texel = 1.0 / vec2(textureSize(tColour, 0));
				vec4 here = texture(tColour, vUv);
				// Edges are averaged with nothing, so both sums are divided by what was covered.
				vec4 sum = here * 6.0;
				vec3 side = texture(tFace, vUv).rga * 6.0;
				for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
					vec2 at = vUv + vec2(x, y) * texel;
					sum += texture(tColour, at);
					side += texture(tFace, at).rga;
				}
				vec3 near = sum.a > 0.01 ? sum.rgb / sum.a : uMean;
				// Inside the crown every leaf keeps its own tone; the blur is for the edge alone.
				near = mix(near, here.rgb / max(here.a, 0.01), smoothstep(0.3, 0.8, here.a) * 0.8);
				colour = vec4(near, here.a);
				face = vec4(side.z > 0.01 ? side.xy / side.z : vec2(0.5, 0.6), 0.0, 1.0);
			}`
	});

/** The sheet all far trees are drawn from. The lake's is the city's with willows at its end. */
type InUse = { target: WebGLRenderTarget; across: number; frame: readonly [number, number] };
let inUse: InUse | null = null;

/** What it takes to photograph a model. Whoever keeps none of its numbers tells the middle colour of
 * its cards, which fills the empty parts of its pictures. */
export type Shot = Pick<Model, 'near' | 'half' | 'radius'> & (Model | { mean: V3 });

export class Pictures {
	readonly target: WebGLRenderTarget;
	private photo = photo();
	private develop = develop();
	private quad = new FullScreenQuad(this.develop);
	private raw: WebGLRenderTarget;
	/** The models, each with all its corners. */
	readonly shapes: InstancedBufferGeometry[];
	private camera = new OrthographicCamera();
	readonly across: number;
	/** Pixels of one model's part of the sheet. */
	readonly frame: readonly [number, number];
	private down: number;
	/** The sheet, for a stand whose cards are drawn from this one alone. */
	readonly uniforms: Pick<typeof plants, 'uFar' | 'uFarFace' | 'uSheet'>;

	/** `alone`: a few models more that somebody brings and takes away again. Nobody else's cards are
	 * drawn from their sheet, and the city's stays in use. */
	constructor(
		private renderer: WebGLRenderer,
		private models: readonly Shot[],
		attributes: BufferAttribute[][],
		private readonly alone = false
	) {
		this.shapes = attributes.map((list) => {
			const g = new InstancedBufferGeometry();
			// Never culled, only sorted; its corners may be on the card alone by the time it is asked.
			g.boundingSphere = new Sphere();
			['position', 'hub', 'normal', 'leaf', 'tint', 'sway'].forEach((n, i) =>
				g.setAttribute(n, list[i]!)
			);
			return g.setIndex(list[6]!);
		});
		[this.across, this.down] = sheetOf(models.length);
		// Half as wide on a phone: each dot is then the middle of four, as in its own smaller copies.
		this.frame = [WIDE * carry.painted, TALL * carry.painted];
		this.target = new WebGLRenderTarget(this.frame[0] * this.across, this.frame[1] * this.down, {
			count: 2,
			depthBuffer: false,
			minFilter: LinearMipmapLinearFilter,
			magFilter: LinearFilter,
			generateMipmaps: true,
			anisotropy: 2
		});
		this.target.textures[1]!.format = RGFormat;
		this.raw = new WebGLRenderTarget(WIDE, TALL, {
			count: 2,
			samples: 4,
			minFilter: carry.painted < 1 ? LinearFilter : NearestFilter,
			magFilter: carry.painted < 1 ? LinearFilter : NearestFilter
		});
		this.uniforms = {
			uFar: { value: this.target.textures[0]! },
			uFarFace: { value: this.target.textures[1]! },
			uSheet: { value: new Vector2(this.across, this.down) }
		};
		if (alone) return;
		inUse = this;
		for (const name of ['uFar', 'uFarFace', 'uSheet'] as const)
			plants[name].value = this.uniforms[name].value as never;
	}

	/** Takes all pictures again; the models already wear the new season. They go into the sheet that is
	 * in use, also when another stand has brought it: that one may be out of sight and not awake. */
	take(): void {
		for (const _ of this.shots());
	}

	/** The same a model at a step, for whoever has to draw in between. */
	*shots(): Generator<void, void> {
		for (const i of this.models.keys()) {
			this.aside(() => this.paint(i));
			yield;
		}
		// The sheet the single shots are taken on weighs more than all they become, and is needed again
		// in the next season at the earliest: it is made anew then.
		this.raw.dispose();
	}

	/** Leaves the renderer as it was found. */
	private aside(work: () => void): void {
		const { renderer } = this;
		const before = renderer.getRenderTarget();
		const clear = renderer.getClearColor(new Color());
		const alpha = renderer.getClearAlpha();
		const auto = renderer.autoClear;
		const shadows = renderer.shadowMap.autoUpdate;
		renderer.shadowMap.autoUpdate = false;
		renderer.autoClear = false;
		renderer.setClearColor(0x000000, 0);
		work();
		renderer.setRenderTarget(before);
		renderer.setClearColor(clear, alpha);
		renderer.autoClear = auto;
		renderer.shadowMap.autoUpdate = shadows;
	}

	private paint(i: number): void {
		const { target, across, frame } = (!this.alone && inUse) || this;
		const [wide, tall] = frame;
		const model = this.models[i]!;
		this.shoot(model, this.shapes[i]!);
		target.viewport.set((i % across) * wide, Math.floor(i / across) * tall, wide, tall);
		target.scissor.copy(target.viewport);
		target.scissorTest = true;
		for (const t of target.textures) t.mipmapsAutoUpdate = i === this.models.length - 1;
		const u = this.develop.uniforms;
		u.tColour!.value = this.raw.textures[0];
		u.tFace!.value = this.raw.textures[1];
		(u.uMean!.value as Color).setRGB(...('mean' in model ? model.mean : meanOf(model)));
		this.renderer.setRenderTarget(target);
		this.quad.render(this.renderer);
	}

	/** All sides and heights in one go: each instance lands in its own frame of the picture. */
	private shoot(model: Shot, geometry: InstancedBufferGeometry): void {
		const { raw, renderer } = this;
		const mesh = new Mesh(geometry, this.photo);
		mesh.frustumCulled = false;
		(this.photo.uniforms.uBox!.value as Vector2).set(model.half, model.radius);
		geometry.setDrawRange(model.near.start, model.near.count);
		geometry.instanceCount = SIDES * HEIGHTS.length;
		renderer.setRenderTarget(raw);
		renderer.clear();
		renderer.render(mesh, this.camera);
	}

	dispose(): void {
		if (inUse === this) inUse = null;
		this.target.dispose();
		this.raw.dispose();
		for (const geometry of this.shapes) geometry.dispose();
		this.photo.dispose();
		this.develop.dispose();
		this.quad.dispose();
	}
}
