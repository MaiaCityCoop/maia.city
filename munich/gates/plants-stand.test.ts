// Two stands of trees share the city: its own and the lake's. Each must know its own reach, and both
// draw far trees from one sheet of pictures, which has to follow the seasons whoever is in sight.
import { expect, setDefaultTimeout, test } from 'bun:test';
import {
	type Color,
	type Mesh,
	type MeshStandardMaterial,
	PerspectiveCamera,
	type Vector4,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { Frame } from '../engine/part';
import { growAll } from '../engine/plants';
import { Pictures } from '../engine/plants/pictures';
import { plants } from '../engine/plants/shade';
import { attributesOf, Stand, type Standing } from '../engine/plants/stand';

setDefaultTimeout(120_000);
const { models } = growAll();
const attributes = models.map(attributesOf);
const tree = (x: number, z: number, i: number): Standing => ({
	x,
	y: 0,
	z,
	turn: i,
	model: i % models.length,
	tall: 15,
	wide: 9
});
/** A tree every nine metres is a park, one every ninety a meadow. */
const wood = (step: number) =>
	Array.from({ length: 1600 }, (_, i) =>
		tree(((i % 40) - 20) * step, (Math.floor(i / 40) - 20) * step, i)
	);

/** The reach a material hands to its shader. */
function reachIn(material: unknown): Vector4 {
	const shader = {
		uniforms: {} as Record<string, { value: Vector4 }>,
		vertexShader: '',
		fragmentShader: ''
	};
	(material as MeshStandardMaterial).onBeforeCompile(shader as never, null as never);
	return shader.uniforms.uOwn!.value;
}

test('a tree is a model, a picture or both, however many stands there are', () => {
	const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 6000);
	camera.position.set(3, 1.7, 3);
	const frame = { camera, quality: 'high' } as unknown as Frame;
	const city = new Stand(wood(9), models, attributes);
	const lake = new Stand(wood(90), models, attributes);
	city.update(frame);
	const before = city.reach.clone();
	lake.update(frame);
	expect(lake.reach.w).toBeGreaterThan(before.w + 20);
	expect(city.reach).toEqual(before);
	for (const stand of [city, lake])
		for (const mesh of stand.group.children as Mesh[]) {
			// The pictures begin exactly where this stand's own models end, and so do both shadows.
			expect(reachIn(mesh.material)).toBe(stand.reach);
			if (mesh.customDepthMaterial) expect(reachIn(mesh.customDepthMaterial)).toBe(stand.reach);
		}
	// Nothing holds the stands back but a mirror while it draws.
	expect(plants.uReach.value.x).toBeGreaterThan(1e5);
});

test('a new season is photographed into the sheet in use, also while the lake is out of sight', () => {
	let drawnInto: WebGLRenderTarget | null = null;
	const renderer = {
		autoClear: true,
		shadowMap: { autoUpdate: true },
		getRenderTarget: () => null,
		getClearColor: (c: Color) => c,
		getClearAlpha: () => 1,
		setClearColor: () => {},
		clear: () => {},
		setRenderTarget: (t: WebGLRenderTarget | null) => {
			if (t) drawnInto = t;
		},
		render: () => {}
	} as unknown as WebGLRenderer;
	const city = new Pictures(renderer, models, attributes);
	city.take();
	expect(drawnInto!).toBe(city.target);
	const lake = new Pictures(renderer, [...models, models[0]!], [...attributes, attributes[0]!]);
	city.take();
	expect(drawnInto!).toBe(lake.target);
	expect(plants.uFar.value).toBe(lake.target.textures[0]!);
	lake.dispose();
	city.take();
	expect(drawnInto!).toBe(city.target);
});
