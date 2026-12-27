// The film camera as one step of the picture: what is out of focus, what the open shutter draws out,
// the rain and snow that fall between, and what the glass adds. It comes after every other step
// (clouds, fog and lamplight are part of the world that it films) and before the glow. While nobody
// films it is idle and the picture goes past it.
import { Vector3, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { Taken } from '../../film/lens';
import type { Frame } from '../part';
import type { Pass } from '../render/pipeline';
import { paint, picture, step } from '../render/quad';
import { around, awaits, BEHIND, falls, handed } from './falls';
import { Focus, MOST } from './focus';
import { Front } from './front';
import { exposed } from './joins';
import { camera, stock } from './stock';
import { Sweep } from './sweep';

export { camera, hold } from './stock';
export { pose } from './sweep';

type Seen = { colour: Texture; depth: Texture };
const still = new Vector3();
const ahead = new Vector3();

export class Lens implements Pass {
	readonly name = 'lens';
	private readonly focus = new Focus();
	private readonly sweep = new Sweep();
	private readonly front = new Front();
	private readonly between = [picture(), picture()] as const;
	private readonly copy = step(
		'uniform sampler2D tFrom; void main() { gl_FragColor = textureLod(tFrom, vUv, 0.0); }',
		{ tFrom: { value: null } }
	);
	private full: [number, number] = [4, 4];

	size(width: number, height: number): void {
		this.full = [width, height];
		// A pipeline sizes a step when it takes it in; from then on rain may be left to this one.
		awaits(() => {
			const { focus, sweep } = this.needs();
			return focus || sweep;
		});
		for (const part of [this.focus, this.sweep, this.front]) part.size(width, height);
		stock.uGrain.value.y = Math.max(height / 1080, 1);
		camera.fine = Math.min(height / 1080, 1);
	}

	/** The steps this frame needs. */
	private needs(): { focus: boolean; sweep: boolean; front: boolean } {
		const { now } = camera;
		return {
			focus: !!now?.sharp && this.focus.opens(now.sharp),
			sweep: !!now?.opened,
			front: !!now && this.front.asked(now)
		};
	}

	idle(): boolean {
		const { focus, sweep, front } = this.needs();
		return !focus && !sweep && !front;
	}

	render(renderer: WebGLRenderer, from: Seen, to: WebGLRenderTarget, frame: Frame): void {
		const { now } = camera;
		const { focus, sweep, front } = this.needs();
		if (!now || (!focus && !sweep && !front)) {
			this.copy.uniforms.tFrom!.value = from.colour;
			paint(renderer, this.copy, to);
			return;
		}
		const { depth } = from;
		const exposure = this.exposure(renderer, frame);
		let left = [focus, sweep, front].filter(Boolean).length;
		let last = to;
		let { colour } = from;
		const next = () => {
			last = --left ? this.between[left % 2]! : to;
			if (left) last.setSize(...this.full);
			return last;
		};
		if (focus) {
			const { near, far: end } = frame.camera;
			const { metres, far } = now.sharp!;
			this.focus.render(renderer, from, next(), { metres, far, exposure, near, end });
			colour = last.texture;
		}
		if (sweep) {
			this.sweep.render(renderer, { colour, depth }, next(), frame, now);
			colour = last.texture;
		}
		if (focus || sweep) this.fall(renderer, now, last, depth, frame, focus);
		const seen = { colour, depth, clear: from.colour };
		if (front) this.front.render(renderer, seen, next(), frame, now, exposure);
	}

	/** Rain and snow over the picture that is soft already, each drop as this lens sees it. */
	private fall(
		renderer: WebGLRenderer,
		{ sharp, eye, opened }: Taken,
		over: WebGLRenderTarget,
		depth: Texture,
		frame: Frame,
		lit: boolean
	): void {
		const falling = handed();
		if (!falling) return;
		const { uOpen, uCarried, tShines, uShines } = falls;
		uOpen.value.set(sharp?.metres ?? 1, sharp?.far ?? 0, MOST);
		if (opened) uCarried.value.set(...eye).sub(still.set(...opened.eye));
		tShines.value = this.focus.light;
		uShines.value = lit ? BEHIND : 0;
		renderer.setRenderTarget(over);
		falling.draw(renderer, frame, depth);
		const { air, camera: seen } = frame;
		if (sharp && air.rain > air.snowfall && around(sharp.metres, seen.getWorldDirection(ahead)))
			falling.draw(renderer, frame, depth);
		falls.uAround.value.set(0, 0, 0, 0);
		uOpen.value.set(1, 0, 0);
		uCarried.value.set(0, 0, 0);
		uShines.value = 0;
	}

	/** About how light the picture will be developed; what the eye adds to it is not known here. */
	private exposure(renderer: WebGLRenderer, { air }: Frame): number {
		const { uHeld, uStop } = stock;
		return (uHeld.value || exposed(renderer.toneMappingExposure, air.night)) * uStop.value;
	}

	dispose(): void {
		awaits(() => false);
		for (const part of [this.focus, this.sweep, this.front, this.copy, ...this.between])
			part.dispose();
	}
}
