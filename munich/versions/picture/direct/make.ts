import type { Kit, Picture } from '../../version';

export const make = ({ renderer, scene, camera }: Kit): Picture => ({
	size(width, height, ratio) {
		renderer.setPixelRatio(ratio);
		renderer.setSize(width, height, false);
	},
	render() {
		renderer.info.autoReset = true;
		renderer.setRenderTarget(null);
		renderer.render(scene, camera);
	}
});
