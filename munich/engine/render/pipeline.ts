// Draws a frame: first the maps of the sun's shadows, then the scene into a picture with more
// range than a screen, then the full-screen steps: hidden sky, reflections, the parts' own steps
// (clouds, fog), glow, and at last the development into what a screen can show.
import {
	DepthTexture,
	type PerspectiveCamera,
	type Scene,
	type Texture,
	UnsignedIntType,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { Frame } from '../part';
import type { HeightAt } from '../../city/height';
import { Ahead } from './ahead';
import { Ambient } from './ambient';
import { Attic } from './attic';
import { carry, FULL } from './carry';
import { Casting } from './casting';
import type { Crown } from './crowns';
import { compose, feed } from './compose';
import { Develop } from './develop';
import { Gather } from './gather';
import { installFiner } from './gather/finer';
import { Glow } from './glow';
import { Heights } from './heights';
import { Mirror } from './mirror';
import { paint, picture, sheet, written } from './quad';
import { LEVELS } from './quality';
import { SunShadows } from './shadows';
import { installSunlight } from './sunlight';
import { GpuTimer } from './timer';

/** A full-screen step on the lit picture, before tone mapping: clouds and fog are such steps. */
export type Pass = {
	render(
		renderer: WebGLRenderer,
		/** `seen`: how much sky each place sees, and how open its nearest metres are (ambient.ts). */
		from: { colour: Texture; depth: Texture; seen: Texture },
		to: WebGLRenderTarget,
		frame: Frame
	): void;
	/** True while it would only hand the picture on: then a small machine is spared the copy. */
	idle?(frame: Frame): boolean;
	size(width: number, height: number): void;
	dispose(): void;
};

export class Pipeline {
	readonly passes: Pass[] = [];
	/** Real milliseconds on the graphics card, per step. */
	readonly timer: GpuTimer;
	/** Gets parts ready for this picture before anyone sees them. */
	readonly ahead: Ahead;
	private readonly attic: Attic;
	private readonly lit = picture({ samples: 4, depthBuffer: true });
	private readonly spare: [WebGLRenderTarget, WebGLRenderTarget] = [picture(), picture()];
	private readonly compose = compose();
	private readonly casting: Casting;
	private readonly shadows: SunShadows;
	private readonly heights: Heights;
	private readonly ambient: Ambient;
	private readonly mirror: Mirror;
	private readonly glow: Glow;
	private readonly develop: Develop;
	/** Only while many frames make one picture. */
	private gather?: Gather;

	/** `gathers`: the page may ask for such pictures (`size`), so its surfaces are written for them. */
	constructor(
		private renderer: WebGLRenderer,
		private scene: Scene,
		private camera: PerspectiveCamera,
		gathers = false
	) {
		installSunlight();
		if (gathers) installFiner();
		this.lit.depthTexture = new DepthTexture(4, 4, UnsignedIntType);
		this.timer = new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
		this.casting = new Casting(renderer);
		this.ahead = new Ahead(renderer, scene, camera, this.casting.empty);
		this.attic = new Attic(renderer, scene);
		this.shadows = new SunShadows(renderer, scene, this.casting);
		this.heights = new Heights(renderer, scene, this.casting);
		this.ambient = new Ambient(renderer, this.heights);
		this.mirror = new Mirror(renderer);
		this.glow = new Glow(renderer);
		this.develop = new Develop(renderer);
	}

	/** `ratio`: pixels drawn for each of the page's. With `screen` the picture on the screen has more
	 * of them, so many for each of the page's, and gathers them from the frames before. */
	size(width: number, height: number, ratio: number, screen = 0): void {
		const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
		this.gathers(screen > 0);
		if (this.gather) this.gather.size(width, height, screen, [w, h]);
		else {
			this.renderer.setPixelRatio(ratio);
			this.renderer.setSize(width, height, false);
		}
		this.lit.setSize(w, h);
		for (const target of this.spare) target.setSize(w, h);
		for (const part of [this.ambient, this.mirror, this.glow, this.develop]) part.size(w, h);
		for (const pass of this.passes) pass.size(w, h);
	}

	/** Between drawing what is there and gathering it. Two pictures as fine as the screen need room; so
	 * the scene has one sample to a pixel then, and its own picture is painted over again: once it is
	 * composed nobody asks for it. */
	private gathers(on: boolean): void {
		if (on === !!this.gather) return;
		const { lit, spare, renderer } = this;
		this.gather?.dispose();
		this.gather = on ? new Gather(renderer) : undefined;
		this.develop.marks(this.gather?.mark);
		// Both of them forget their room on the card together, or one would paint into the other's.
		for (const target of [lit, spare[1]]) target.dispose();
		spare[1] = picture();
		if (on) spare[1].texture = lit.texture;
	}

	/** Puts a step into the picture. What it returns takes it out again: the part it belongs to calls
	 * that when it goes, or the step would hold on to all of the part, and draw for it. */
	join(pass: Pass): () => void {
		pass.size(this.lit.width, this.lit.height);
		this.passes.push(pass);
		return () => this.leave(pass);
	}

	/** Takes a step out again: its part has left the city. */
	leave(pass: Pass): void {
		const at = this.passes.indexOf(pass);
		if (at < 0) return;
		this.passes.splice(at, 1);
		pass.dispose();
	}

	/** Where trees stand, so the ground under them is as dark as it is in a wood. */
	shade(trees: readonly Crown[], height: HeightAt): void {
		this.ambient.shade(trees, height);
	}

	/** Compiles every full-screen step written so far, those of other weather and grades too. A phone
	 * keeps only those it draws with: rain that begins may cost it a frame, but no memory before. */
	async ready(): Promise<void> {
		const steps = [...written];
		written.clear();
		if (carry.side < FULL.side) return;
		await this.ahead.steps(steps, sheet);
	}

	/** After a frame of a city that stands. With little memory, what nobody looks at leaves the card;
	 * not from inside a room: whoever comes out wants the whole city back at once. */
	tidy(now: number): void {
		this.heights.stands();
		if (carry.side < FULL.side) this.attic.step(now);
	}

	render(frame: Frame): void {
		const { renderer, scene, camera, lit, timer } = this;
		const level = LEVELS[frame.quality];
		const samples = this.gather ? 0 : level.samples;
		if (lit.samples !== samples) {
			lit.samples = samples;
			lit.dispose();
		}
		// One count for the whole frame: the scene, its shadows and every step after it.
		renderer.info.autoReset = false;
		renderer.info.reset();
		timer.collect();
		// The shadows need every place in the city before the scene is drawn; once is enough.
		scene.updateMatrixWorld();
		camera.updateMatrixWorld();
		scene.matrixWorldAutoUpdate = false;
		timer.step('shadows');
		this.shadows.update(frame, level);
		this.heights.update(camera);
		timer.step('scene');
		this.gather?.begin(camera);
		renderer.setRenderTarget(lit);
		renderer.render(scene, camera);
		this.gather?.end(camera);
		scene.matrixWorldAutoUpdate = true;
		this.finish(frame);
	}

	private finish(frame: Frame): void {
		const { renderer, lit, timer } = this;
		const level = LEVELS[frame.quality];
		const depth = lit.depthTexture!;
		timer.step('ambient');
		// Whoever gathers frames pays for the screen's own pixels with what the drawn ones can spare.
		const lean = !!this.gather;
		this.ambient.render(frame, level, depth, lean);
		const { seen } = this.ambient;
		timer.step('reflections');
		const mirror = this.mirror.render(frame, level, lit.texture);
		feed(this.compose, lit.texture, depth, seen.texture, mirror);
		let [now, next] = this.spare;
		paint(renderer, this.compose, now);
		timer.step('sky');
		for (const pass of this.passes) {
			if (lean && pass.idle?.(frame)) continue;
			const from = { colour: now.texture, depth, seen: seen.texture };
			pass.render(renderer, from, next, frame);
			[now, next] = [next, now];
		}
		timer.step('glow');
		const { width, height } = lit;
		const light = renderer.toneMappingExposure;
		const glow = this.glow.render(now.texture, width, height, level.glow, light, lean);
		timer.step('film');
		// The film needs no picture of its own then: one of the two that were handed on is free.
		if (this.gather) {
			this.develop.expose(frame, now.texture, glow, this.glow.tiny, next);
			this.gather.show(frame, next.texture, depth);
		} else this.develop.render(frame, now.texture, glow, this.glow.tiny);
		timer.stop();
	}

	dispose(): void {
		for (const pass of this.passes) pass.dispose();
		for (const target of [this.lit, ...this.spare]) target.dispose();
		this.gather?.dispose();
		this.compose.dispose();
		this.timer.dispose();
		const own = [this.shadows, this.heights, this.ambient, this.mirror, this.glow, this.develop];
		for (const part of [...own, this.casting, this.ahead]) part.dispose();
	}
}
