// Listens to three, which tells whoever stands at `__THREE_DEVTOOLS__` about each scene and each
// renderer it makes.
import type { Scene, WebGLRenderer } from 'three';

type Told = CustomEvent<{ isScene?: boolean; domElement?: unknown }>;

/** `heard` names the renderer and the city: of all scenes the one in which most hangs. The city
 * makes its own before the renderer, and pictures painted later have small ones of their own. */
export function ear() {
	const target = new EventTarget();
	const scenes: Scene[] = [];
	let renderer: WebGLRenderer | undefined;
	target.addEventListener('observe', (event) => {
		const { detail } = event as Told;
		if (detail.domElement) renderer = detail as WebGLRenderer;
		else if (detail.isScene) scenes.push(detail as Scene);
	});
	const heard = (): { scene: Scene; renderer: WebGLRenderer } | undefined => {
		const scene = scenes.reduce<Scene | undefined>(
			(most, it) => (it.children.length > (most?.children.length ?? 0) ? it : most),
			undefined
		);
		return scene && renderer ? { scene, renderer } : undefined;
	};
	return { target, heard };
}
