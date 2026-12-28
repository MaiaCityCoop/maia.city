// A picture of the first days draws straight to the screen, and needs the screen's own depth for it.
// A machine that gathers frames has none: nobody else asks for it, and at the size of its screen it
// takes as much room as a picture. So an old one draws into a sheet with a depth, and that is shown.
import type { WebGLRenderer } from 'three';
import type { Picture } from '../../../versions/version';
import { paint, picture, step } from '../quad';

const shows = () => {
	const material = step(
		/* glsl */ `
		uniform sampler2D tOld;
		void main() {
			gl_FragColor = texture2D(tOld, vUv);
			#include <tonemapping_fragment>
			#include <colorspace_fragment>
		}`,
		{ tOld: { value: null } }
	);
	// three develops only what goes to the screen, so this step does it for the one before it.
	material.toneMapped = true;
	return material;
};

export function hosted(old: Picture, renderer: WebGLRenderer): Picture {
	if (renderer.getContextAttributes().depth) return old;
	const under = picture({ depthBuffer: true });
	const show = shows();
	show.uniforms.tOld!.value = under.texture;
	return {
		size(width, height, ratio, screen = 0) {
			// The canvas stays as fine as it was for the gathered picture: while one is wiped over the
			// other, a new size would wipe out the first of the two.
			const { domElement: canvas } = renderer;
			const shown = screen || ratio;
			const [wide, high] = [Math.floor(width * shown), Math.floor(height * shown)];
			if (canvas.width !== wide || canvas.height !== high) old.size(width, height, shown);
			under.setSize(Math.round(width * ratio), Math.round(height * ratio));
		},
		render(frame) {
			const to = renderer.setRenderTarget;
			renderer.setRenderTarget = (target, ...more) => to.call(renderer, target ?? under, ...more);
			try {
				old.render(frame);
			} finally {
				renderer.setRenderTarget = to;
			}
			paint(renderer, show, null);
		}
	};
}
