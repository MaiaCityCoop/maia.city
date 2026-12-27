// Counts how often the grass paints a pixel: every fragment adds one, and the picture is read
// back. A tool for the one who tunes rings.ts; nothing of the city calls it.
import {
	AddEquation,
	CustomBlending,
	type Mesh,
	type MeshStandardMaterial,
	type Object3D,
	OneFactor,
	type PerspectiveCamera,
	Scene,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';

/** Mean fragments on a pixel of the picture, on a pixel that has any, and the most on one. */
export type Overdraw = { mean: number; covered: number; most: number };

/** The material that adds one step of 256 wherever it paints. */
function counting(of: MeshStandardMaterial, hidden: boolean): MeshStandardMaterial {
	const material = of.clone();
	const { onBeforeCompile } = of;
	material.onBeforeCompile = (shader, renderer) => {
		onBeforeCompile.call(of, shader, renderer);
		const end = shader.fragmentShader.lastIndexOf('}');
		shader.fragmentShader = `${shader.fragmentShader.slice(0, end)}\ngl_FragColor = vec4(1.0 / 255.0);\n}`;
	};
	material.customProgramCacheKey = () => `${of.customProgramCacheKey()} counting`;
	material.blending = CustomBlending;
	material.blendEquation = AddEquation;
	material.blendSrc = material.blendDst = OneFactor;
	material.toneMapped = material.alphaToCoverage = false;
	material.transparent = true;
	material.depthTest = material.depthWrite = !hidden;
	return material;
}

/** `hidden` counts also what other blades stand in front of. */
export function overdraw(
	renderer: WebGLRenderer,
	object: Object3D,
	camera: PerspectiveCamera,
	[width, height]: readonly [number, number],
	hidden: boolean
): Overdraw {
	const target = new WebGLRenderTarget(width, height);
	const [scene, home] = [new Scene(), object.parent];
	const worn = new Map<Mesh, Mesh['material']>();
	const made = new Map<unknown, MeshStandardMaterial>();
	object.traverse((o) => {
		const mesh = o as Mesh;
		if (!mesh.isMesh) return;
		worn.set(mesh, mesh.material);
		const own = mesh.material as MeshStandardMaterial;
		if (!made.has(own)) made.set(own, counting(own, hidden));
		mesh.material = made.get(own)!;
	});
	scene.add(object);
	renderer.setRenderTarget(target);
	renderer.setClearColor(0, 0);
	renderer.clear();
	renderer.render(scene, camera);
	const pixels = new Uint8Array(width * height * 4);
	renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
	renderer.setRenderTarget(null);
	home?.add(object);
	for (const [mesh, material] of worn) mesh.material = material;
	for (const material of made.values()) material.dispose();
	target.dispose();
	let [sum, some, most] = [0, 0, 0];
	for (let i = 0; i < pixels.length; i += 4) {
		sum += pixels[i]!;
		if (pixels[i]) some++;
		most = Math.max(most, pixels[i]!);
	}
	const two = (v: number) => Math.round(v * 100) / 100;
	return { mean: two(sum / (width * height)), covered: two(sum / Math.max(some, 1)), most };
}
