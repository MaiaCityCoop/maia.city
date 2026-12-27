// The glass between the world and the film: water, mist and scratches on it, and the red breath around
// a lamp. What a shot does not ask for is not drawn; a shot that asks for nothing does not come here.
import {
	AddEquation,
	BufferAttribute,
	Color,
	CustomBlending,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	OneFactor,
	OneMinusSrcAlphaFactor,
	OrthographicCamera,
	RedFormat,
	Scene,
	ShaderMaterial,
	type Texture,
	Vector2,
	Vector3,
	Vector4,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { Taken } from '../../film/lens';
import type { Frame } from '../part';
import { paint, picture, step } from '../render/quad';
import { dropsAt, MOST_DROPS, WORDS } from './drops';
import { MOST } from './focus';
import * as glsl from './front.glsl';

const RAD = Math.PI / 180;
/** How far a point on the front of a wide open lens spreads, in heights of the picture. */
const FRONT = 0.03;
/** Metres of window seen from edge to edge, bottom to top, for which the drops are measured. */
const PANE = 0.162;

const value = <T>(v: T) => ({ value: v });
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/**
 * How soft the drops are, and how large against those on the lens itself. On a window pane it is
 * plain optics. On its own front a real lens sees no drop at all, only a veil; films show them as
 * soft lights, and so does this: the wider it is open, the softer.
 */
export function dropLook({ sharp, pane, fov }: Pick<Taken, 'sharp' | 'pane' | 'fov'>) {
	if (pane === null)
		return { blur: FRONT * (sharp ? 1 - smooth(1.4, 9, sharp.stop) : 0.2), scale: 1 };
	const high = 2 * pane * Math.tan((fov / 2) * RAD);
	const blur = sharp ? Math.min(sharp.far * Math.abs(1 - sharp.metres / pane), MOST) : 0;
	return { blur, scale: Math.min(Math.max(PANE / high, 0.6), 3) };
}

export class Front {
	private readonly quarter = picture();
	/** What stands in the drops: the street as it is, however soft it is behind them. */
	private readonly inside = picture();
	private readonly veil = picture();
	private readonly water = picture();
	private readonly back = [picture({ format: RedFormat }), picture({ format: RedFormat })] as const;
	private readonly shrink = step(glsl.QUARTER, {
		tFrom: value<Texture | null>(null),
		uPixel: value(new Vector2())
	});
	private readonly soften = step(glsl.BACK, {
		tFrom: value<Texture | null>(null),
		uWay: value(new Vector2()),
		uExposure: value(1)
	});
	private readonly u = {
		tColour: value<Texture | null>(null),
		tDepth: value<Texture | null>(null),
		tInside: value(this.inside.texture),
		tVeil: value(this.veil.texture),
		tDrops: value(this.water.texture),
		tBack: value(this.back[1].texture),
		uVeilStep: value(new Vector2()),
		uDrops: value(0),
		uMist: value(0),
		uBack: value(0),
		uExposure: value(1),
		uScratch: value(new Vector2()),
		uSunAt: value(new Vector4()),
		uSunLight: value(new Vector3())
	};
	private readonly through = step(glsl.THROUGH, this.u, {}, glsl.VERTEX);
	private readonly wet = new Scene();
	private readonly spots = new InstancedBufferAttribute(new Float32Array(MOST_DROPS * WORDS), 4);
	private readonly drops: Mesh<InstancedBufferGeometry, ShaderMaterial>;
	private readonly nobody = new OrthographicCamera();
	private readonly at = new Vector3();
	private readonly clear = new Color();
	private full: [number, number] = [4, 4];
	private ready = false;

	constructor() {
		const geometry = new InstancedBufferGeometry();
		const corners = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
		geometry.setAttribute('position', new BufferAttribute(corners, 3));
		geometry.setAttribute('spot', this.spots);
		geometry.setIndex([0, 1, 2, 0, 2, 3]);
		const material = new ShaderMaterial({
			uniforms: { uAspect: value(1), uBlur: value(0), uScale: value(1) },
			vertexShader: glsl.DROP_VERTEX,
			fragmentShader: glsl.DROP,
			depthTest: false,
			depthWrite: false,
			blending: CustomBlending,
			blendEquation: AddEquation,
			blendSrc: OneFactor,
			blendDst: OneMinusSrcAlphaFactor,
			toneMapped: false
		});
		this.drops = new Mesh(geometry, material);
		this.drops.frustumCulled = false;
		this.wet.add(this.drops);
	}

	size(width: number, height: number): void {
		this.full = [width, height];
		this.ready = false;
	}

	private fit(): void {
		if (this.ready) return;
		this.ready = true;
		const [w, h] = this.full.map((n) => Math.ceil(n / 4)) as [number, number];
		for (const target of [this.quarter, ...this.back]) target.setSize(w, h);
		this.veil.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
		this.u.uVeilStep.value.set(4 / w, 4 / h);
	}

	/** Whether a shot asks for anything of this at the second it is at. */
	asked(taken: Taken): boolean {
		const { drops, mist, scratch, colour } = taken;
		return drops > 0 || mist > 0 || !!scratch || (colour?.halation ?? 0) > 0;
	}

	render(
		renderer: WebGLRenderer,
		/** `clear` is the picture before the lens made anything of it soft. */
		from: { colour: Texture; depth: Texture; clear: Texture },
		to: WebGLRenderTarget,
		frame: Frame,
		taken: Taken,
		exposure: number
	): void {
		this.fit();
		const { u } = this;
		const { camera } = frame;
		u.tColour.value = from.colour;
		u.tDepth.value = from.depth;
		u.uExposure.value = exposure;
		u.uDrops.value = taken.drops;
		u.uMist.value = taken.mist;
		u.uBack.value = 0.05 * (taken.colour?.halation ?? 0);
		this.sunlit(frame, taken);
		if (taken.drops > 0) {
			this.enclose(renderer, from.clear, taken.pane !== null);
			this.rain(renderer, taken, camera.aspect);
		}
		if (taken.mist > 0 || u.uBack.value > 0) this.soft(renderer, from.colour);
		paint(renderer, this.through, to);
	}

	/** Where the sun stands in the picture; clouds, fog and the horizon take it from the glass. */
	private sunlit({ camera, sun, air }: Frame, { scratch }: Taken): void {
		const { u, at } = this;
		u.uSunAt.value.z = 0;
		if (!scratch || sun.altitude < -0.6) return;
		at.set(...sun.dir).transformDirection(camera.matrixWorldInverse);
		if (at.z > -0.05) return;
		const ty = Math.tan((camera.fov / 2) * RAD);
		const tx = ty * camera.aspect;
		const [x, y] = [(at.x / -at.z / tx) * 0.5 + 0.5, (at.y / -at.z / ty) * 0.5 + 0.5];
		const outside = Math.max(-x, x - 1, -y, y - 1, 0);
		const clear = (1 - air.cover ** 3) * (1 - air.fog) * (1 - air.rain);
		const strong = clear * (1 - smooth(0.02, 0.5, outside)) * smooth(-0.6, 0.6, sun.altitude);
		u.uSunAt.value.set(x, y, strong, camera.aspect);
		u.uScratch.value.set(scratch.angle * RAD, scratch.strong);
		const high = smooth(1, 25, sun.altitude);
		u.uSunLight.value.set(1.5, 0.78 + 0.5 * high, 0.34 + 0.74 * high);
	}

	/** A picture of a quarter the size. */
	private smaller(
		renderer: WebGLRenderer,
		from: Texture,
		[width, height]: readonly [number, number],
		to: WebGLRenderTarget
	): void {
		const { uniforms } = this.shrink;
		uniforms.tFrom!.value = from;
		(uniforms.uPixel!.value as Vector2).set(1 / width, 1 / height);
		paint(renderer, this.shrink, to);
	}

	/**
	 * The street for the drops, about as small as it stands in them: read from anything larger, each
	 * lamp in it would be a single glittering pixel. On the lens itself they are soft, and so is what
	 * they show: hardly more than the colours of above and below, turned over.
	 */
	private enclose(renderer: WebGLRenderer, clear: Texture, pane: boolean): void {
		const { quarter, veil, inside } = this;
		const from = pane ? quarter : veil;
		const by = pane ? 2 : 4;
		inside.setSize(Math.ceil(from.width / by), Math.ceil(from.height / by));
		this.smaller(renderer, clear, this.full, quarter);
		const size = [quarter.width, quarter.height] as const;
		if (!pane) this.smaller(renderer, quarter.texture, size, veil);
		this.smaller(renderer, from.texture, [from.width, from.height], inside);
	}

	/** Smaller and smaller pictures: what mist lets through, and what comes back out of the film. */
	private soft(renderer: WebGLRenderer, colour: Texture): void {
		const { soften, u, back, quarter } = this;
		this.smaller(renderer, colour, this.full, quarter);
		const { width, height } = quarter;
		if (u.uMist.value > 0) this.smaller(renderer, quarter.texture, [width, height], this.veil);
		if (u.uBack.value <= 0) return;
		const b = soften.uniforms;
		// As wide on every screen as it is on one of 1080 lines.
		const wide = this.full[1] / 1080;
		for (const [i, from] of [this.quarter.texture, back[0].texture].entries()) {
			b.tFrom!.value = from;
			b.uExposure!.value = i ? 0 : u.uExposure.value;
			(b.uWay!.value as Vector2).set(i ? 0 : wide / width, i ? wide / height : 0);
			paint(renderer, soften, back[i]!);
		}
	}

	private rain(renderer: WebGLRenderer, taken: Taken, aspect: number): void {
		const { drops, spots, full } = this;
		const { uniforms } = drops.material;
		const { blur, scale } = dropLook(taken);
		uniforms.uAspect!.value = aspect;
		uniforms.uBlur!.value = blur;
		uniforms.uScale!.value = scale;
		// Soft drops need few pixels, those on a pane that is in focus need all of them.
		const fine = taken.pane === null ? 4 : 1;
		this.water.setSize(Math.ceil(full[0] / fine), Math.ceil(full[1] / fine));
		const out = spots.array as Float32Array;
		drops.geometry.instanceCount = dropsAt(taken.second, taken.drops, taken.seed, aspect, out);
		spots.needsUpdate = true;
		const [colour, alpha] = [renderer.getClearColor(this.clear), renderer.getClearAlpha()];
		renderer.setRenderTarget(this.water);
		renderer.setClearColor(0x000000, 0);
		renderer.render(this.wet, this.nobody);
		renderer.setClearColor(colour, alpha);
	}

	dispose(): void {
		for (const target of [this.quarter, this.inside, this.veil, this.water, ...this.back])
			target.dispose();
		for (const m of [this.shrink, this.soften, this.through, this.drops.material]) m.dispose();
		this.drops.geometry.dispose();
	}
}
