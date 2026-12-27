// Depth of field from the depth picture, at half size. What is behind the focus and what is in front
// of it are gathered apart, so an edge that is sharp keeps no halo from the blur behind it, and
// something close softens over whatever stands farther off. Lamps are taken out first and drawn as
// the discs they become: a handful of looks per pixel would only find some of them.
import {
	AddEquation,
	BufferAttribute,
	BufferGeometry,
	CustomBlending,
	GLSL3,
	LinearFilter,
	NearestFilter,
	OneFactor,
	OrthographicCamera,
	Points,
	Scene,
	type ShaderMaterial,
	type Texture,
	Vector2,
	Vector3,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import { paint, picture, step } from '../render/quad';
import * as glsl from './focus.glsl';

const { CELL } = glsl;
/** The widest blur, as a radius in heights of the picture; a cell reaches this many cells far. */
export const MOST = 0.044;
/**
 * Looks for each small pixel. Few in every quality, as long as nobody has measured the lens on a
 * real graphics card; the step after it takes the mean of sixteen neighbours.
 */
const LOOKS = 16;
/** Metres at which somebody may walk past the lens: from there on what is near must soften too. */
const PASSES = 1.5;
/** Times brighter than a middle grey from which on a light is a lamp. */
const LAMPS = 11;

const VERTEX =
	'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const crisp = { minFilter: NearestFilter, magFilter: NearestFilter } as const;

/** What the lens is set to for one frame. */
export type Setting = {
	metres: number;
	/** Radius of a far point in heights of the picture. */
	far: number;
	/** The exposure the picture is about to get. */
	exposure: number;
	/** The camera's nearest and farthest metre. */
	near: number;
	end: number;
};

export class Focus {
	private readonly blur = {
		uRange: { value: new Vector2(0.3, 9000) },
		uFocus: { value: new Vector3() },
		uBright: { value: 1 },
		uPixel: { value: new Vector2() },
		uStep: { value: new Vector2() },
		uCells: { value: 3 },
		uLooks: { value: LOOKS },
		...{ tDepth: { value: null as Texture | null }, tColour: { value: null as Texture | null } }
	};
	private readonly cells = picture({ ...crisp, count: 2 });
	private readonly reach = picture();
	private readonly small = picture(crisp);
	private readonly raw = picture({ count: 2 });
	private readonly calm = picture({ count: 2, magFilter: LinearFilter });
	private readonly steps = this.build();
	private readonly lamps = new Scene();
	private readonly points: Points<BufferGeometry, ShaderMaterial>;
	private readonly nobody = new OrthographicCamera();
	private full: [number, number] = [4, 4];
	private ready = false;
	/** The mean light of every cell, from the last call of render. */
	readonly light = this.cells.textures[1]!;

	constructor() {
		this.light.minFilter = this.light.magFilter = LinearFilter;
		this.points = new Points(new BufferGeometry(), this.steps.lamp);
		this.points.frustumCulled = false;
		this.lamps.add(this.points);
	}

	private build() {
		const { blur } = this;
		const tCells = { value: this.cells.texture };
		const tReach = { value: this.reach.texture };
		const tSmall = { value: this.small.texture };
		const [tRawFar, tRawNear] = this.raw.textures.map((value) => ({ value }));
		const [tFar, tNear] = this.calm.textures.map((value) => ({ value }));
		const make = (code: string, own = {}, vertex = VERTEX) =>
			step(code, { ...blur, ...own }, {}, vertex);
		const lamp = make(glsl.LAMP, { tReach, tSmall }, glsl.LAMP_VERTEX);
		lamp.blending = CustomBlending;
		lamp.blendEquation = AddEquation;
		lamp.blendSrc = lamp.blendDst = OneFactor;
		const steps = {
			cells: make(glsl.CELLS),
			reach: make(glsl.REACH, { tCells }),
			small: make(glsl.SMALL, { tReach }),
			gather: make(glsl.GATHER, { tSmall, tReach }),
			settle: make(glsl.SETTLE, { tFar: tRawFar!, tNear: tRawNear! }),
			lamp,
			lay: make(glsl.LAY, { tFar: tFar!, tNear: tNear! })
		};
		for (const two of [steps.cells, steps.gather, steps.settle, steps.lamp])
			two.glslVersion = GLSL3;
		return steps;
	}

	size(width: number, height: number): void {
		this.full = [width, height];
		this.ready = false;
	}

	/** Memory is taken only when a shot first opens its lens. */
	private fit(): void {
		if (this.ready) return;
		this.ready = true;
		const [width, height] = this.full;
		const [w, h] = [Math.ceil(width / 2), Math.ceil(height / 2)];
		for (const target of [this.small, this.raw, this.calm]) target.setSize(w, h);
		const [cw, ch] = [Math.ceil(w / CELL), Math.ceil(h / CELL)];
		this.cells.setSize(cw, ch);
		this.reach.setSize(cw, ch);
		this.blur.uPixel.value.set(1 / width, 1 / height);
		this.blur.uStep.value.set(1 / w, 1 / h);
		const at = new Float32Array(cw * ch * 3);
		for (let i = 0; i < cw * ch; i++) at.set([i % cw, Math.floor(i / cw), 0], i * 3);
		this.points.geometry.dispose();
		this.points.geometry = new BufferGeometry();
		this.points.geometry.setAttribute('position', new BufferAttribute(at, 3));
	}

	/** Whether anything behind the focus, or somebody who passes in front, would spread at all. */
	opens({ far, metres }: { far: number; metres: number }): boolean {
		const wide = far * this.full[1];
		return wide > 0.7 || wide * (metres / PASSES - 1) > 1.5;
	}

	render(
		renderer: WebGLRenderer,
		from: { colour: Texture; depth: Texture },
		to: WebGLRenderTarget,
		setting: Setting
	): void {
		this.fit();
		const { blur, steps } = this;
		const small = this.full[1] / 2;
		const most = MOST * small;
		blur.uRange.value.set(setting.near, setting.end);
		blur.uFocus.value.set(setting.metres, setting.far * small, most);
		blur.uBright.value = (0.18 * LAMPS) / setting.exposure;
		blur.uCells.value = Math.ceil(most / CELL);
		blur.tColour.value = from.colour;
		blur.tDepth.value = from.depth;
		paint(renderer, steps.cells, this.cells);
		paint(renderer, steps.reach, this.reach);
		paint(renderer, steps.small, this.small);
		paint(renderer, steps.gather, this.raw);
		paint(renderer, steps.settle, this.calm);
		const clear = renderer.autoClear;
		renderer.autoClear = false;
		renderer.setRenderTarget(this.calm);
		renderer.render(this.lamps, this.nobody);
		renderer.autoClear = clear;
		paint(renderer, steps.lay, to);
	}

	dispose(): void {
		for (const target of [this.cells, this.reach, this.small, this.raw, this.calm])
			target.dispose();
		for (const material of Object.values(this.steps)) material.dispose();
		this.points.geometry.dispose();
	}
}
