// The loop of the full-screen steps: a step that has nothing to do in a frame costs nothing in it,
// not even a copy of the picture, and one that has a name gets a line of its own in the timer.
import type { Texture, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Frame } from '../part';
import type { Pass } from '../render/pipeline';

export type Step = Pass & {
	/** True leaves the step out of this frame. */
	idle?(): boolean;
	/** The name of its line in the timer; without one it counts to the line before it. */
	name?: string;
};

/** Runs the steps one after the other between two targets and returns the last picture. */
export function through(
	renderer: WebGLRenderer,
	steps: readonly Step[],
	from: { colour: Texture; depth: Texture; seen: Texture },
	spare: readonly WebGLRenderTarget[],
	frame: Frame,
	timer: { step(name: string): void }
): Texture {
	let { colour } = from;
	let used = 0;
	for (const step of steps) {
		if (step.idle?.()) continue;
		if (step.name) timer.step(step.name);
		// The first picture lies in the first target.
		const to = spare[++used % 2]!;
		step.render(renderer, { ...from, colour }, to, frame);
		colour = to.texture;
	}
	return colour;
}
