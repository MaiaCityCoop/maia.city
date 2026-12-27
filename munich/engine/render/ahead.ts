// Gets ready whatever is about to be seen: its shaders are compiled beside the running picture, in
// the light they will stand in, and its corners and pictures go to the card piece by piece. When it
// is shown at last, the frame that shows it has nothing left to do but draw.
import {
	BackSide,
	type Camera,
	DoubleSide,
	FrontSide,
	HalfFloatType,
	type Light,
	type Material,
	type Mesh,
	MeshDepthMaterial,
	Object3D,
	type Scene,
	Sphere,
	Texture,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { carry } from './carry';
import { once } from './once';
import type { Work } from './queue';
import { slim } from './slim';

type Drawn = Mesh & { material: Material | Material[] };
type Program = { getUniforms(): unknown };
type Loaded = { __webglInit?: boolean };
type Known = { uniforms?: Record<string, { value: unknown }>; currentProgram?: Program };

const several = <T>(one: T | T[]): T[] => (Array.isArray(one) ? one : [one]);
/** A shadow is drawn from the other side of a sheet, as three does it. */
const TURNED = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };

/** All that can be drawn below an object, whether it shows right now or not. */
export function drawnIn(root: Object3D): Drawn[] {
	const all: Drawn[] = [];
	root.traverse((o) => {
		const { isMesh, isPoints, isLine, isSprite } = o as unknown as Record<string, boolean>;
		if ((isMesh || isPoints || isLine || isSprite) && (o as Drawn).material) all.push(o as Drawn);
	});
	return all;
}

/** Metres from the eye within which a thing is sent ahead. All of the city at once would fill the
 * card with pictures nobody looks at; what stands further goes there when it is first seen. */
const NEAR = 700;
const ball = new Sphere();

function isNear(mesh: Drawn, eye: Object3D, within: number): boolean {
	// What must not be culled says nothing true about where it is.
	if (!mesh.frustumCulled) return true;
	const own = mesh as Drawn & { boundingSphere?: Sphere | null; computeBoundingSphere?(): void };
	if (own.boundingSphere === null) own.computeBoundingSphere?.();
	if (!own.boundingSphere && !mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
	ball.copy(own.boundingSphere ?? mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
	// A shape without a size of its own gets no answer here either.
	return !(ball.distanceToPoint(eye.position) > within);
}

/** Everything about a mesh, besides its material, that asks for a program of its own. */
function kindOf(o: Drawn): string {
	const { attributes, morphAttributes } = o.geometry;
	const sizes = ['position', 'normal', 'tangent', 'color', 'uv'].map(
		(name) => attributes[name]?.itemSize ?? 0
	);
	const { isInstancedMesh, isBatchedMesh, isSkinnedMesh, isPoints, instanceColor, morphTexture } =
		o as unknown as Record<string, unknown>;
	const flags = [isInstancedMesh, isBatchedMesh, isSkinnedMesh, isPoints, instanceColor];
	return [...sizes, ...flags, morphTexture, ...Object.keys(morphAttributes)]
		.map((v) => (v === true || (v && typeof v === 'object') ? 1 : v || 0))
		.join();
}

/** One mesh for each program: material by material, kind by kind. */
export function apart(all: Drawn[], material: (o: Drawn, own: Material) => Material): Object3D[] {
	const seen = new Set<string>();
	const row: Object3D[] = [];
	for (const o of all)
		for (const own of several(o.material)) {
			const asked = material(o, own);
			const key = `${asked.uuid} ${kindOf(o)}`;
			if (seen.has(key)) continue;
			seen.add(key);
			// It is the mesh itself in everything but the material.
			row.push(Object.create(o, { material: { value: asked }, children: { value: [] } }));
		}
	return row;
}

/** A row of objects that three may walk through, though none of them hangs in it. */
function rowOf(objects: Object3D[]): Object3D {
	const row = new Object3D();
	row.traverse = (tell) => objects.forEach(tell);
	// The lights belong to the scene; three would count those of the row a second time.
	row.traverseVisible = () => {};
	return row;
}

export class Ahead {
	/** A picture nobody sees: a program for the screen is another one than for a picture. */
	private readonly aside = new WebGLRenderTarget(4, 4, { type: HalfFloatType });
	private readonly shades = new Map<string, MeshDepthMaterial>();
	/** Pictures looked at for each object: who is made ready twice shall not get its signs halved twice. */
	private readonly slimmed = new WeakMap<Object3D, WeakSet<Texture>>();

	/** `dark` is the scene without lights in which the shadow maps are drawn. */
	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene,
		private readonly camera: Camera,
		private readonly dark: Scene
	) {}

	/** Compiles all that is drawn below an object, and its shadows. The page goes on meanwhile. */
	async compile(root: Object3D): Promise<void> {
		const all = drawnIn(root);
		const lit = apart(all, (_, own) => own);
		const casting = apart(
			all.filter((o) => o.castShadow && (o as { isMesh?: boolean }).isMesh),
			(o, own) => this.shade(o, own)
		);
		await this.aim(() => [
			this.renderer.compileAsync(rowOf(lit), this.camera, this.scene),
			this.renderer.compileAsync(rowOf(casting), this.camera, this.dark)
		]);
	}

	/** Compiles steps that paint a whole picture; they know no light. */
	async steps(materials: readonly Material[], shape: Drawn): Promise<void> {
		const row = materials.map((material) =>
			Object.create(shape, { material: { value: material }, children: { value: [] } })
		);
		await this.aim(() => [this.renderer.compileAsync(rowOf(row), this.camera)]);
	}

	/** Sends pictures and corners to the card, one after the other. Nothing of it is seen. */
	*send(root: Object3D, within = NEAR): Work {
		const sent = new Set<unknown>();
		const isNew = (it: unknown) => !sent.has(it) && !!sent.add(it);
		yield* this.slim(root);
		for (const mesh of drawnIn(root)) {
			if (!isNear(mesh, this.camera, within)) continue;
			const materials = several(mesh.material).filter(isNew);
			for (const texture of materials.flatMap((m) => this.texturesOf(m)))
				if (isNew(texture)) {
					this.renderer.initTexture(texture);
					yield;
				}
			// Copies bring places of their own, even if shape and material are here already.
			const own = isNew(mesh.geometry) || !!(mesh as { isInstancedMesh?: boolean }).isInstancedMesh;
			if (!own && !materials.length) continue;
			this.show(mesh);
			yield;
		}
		for (const shade of this.shades.values()) {
			this.known(shade).currentProgram?.getUniforms();
			yield;
		}
	}

	/** Makes the pictures of everything below an object as small as this machine needs them, those of
	 * things far away too. */
	private *slim(root: Object3D): Generator<void, void> {
		const materials = new Set(drawnIn(root).flatMap((mesh) => several(mesh.material)));
		const textures = new Set([...materials].flatMap((m) => this.texturesOf(m)));
		const known = this.slimmed.get(root) ?? new WeakSet();
		this.slimmed.set(root, known);
		for (const texture of textures) {
			if (known.has(texture)) continue;
			known.add(texture);
			const large = texture.image as unknown;
			yield* slim(texture, carry.side);
			// Some lie on the card already, such as the leaves the far trees were painted from. Their
			// place there has a size, which a smaller one would not fill, so they begin anew.
			const { __webglInit: there } = this.renderer.properties.get(texture) as Loaded;
			if (texture.image === large) continue;
			if (there) texture.dispose();
			// Nobody but the card asks for the smaller one: the page need not keep it as well.
			if (!(texture as { isCanvasTexture?: boolean }).isCanvasTexture) once(texture);
		}
	}

	private async aim(ask: () => Promise<unknown>[]): Promise<void> {
		const { renderer, aside } = this;
		const before = renderer.getRenderTarget();
		renderer.setRenderTarget(aside);
		const asked = ask();
		renderer.setRenderTarget(before);
		await Promise.all(asked);
	}

	/** What three draws a mesh with into a shadow map: see getDepthMaterial in its WebGLShadowMap. */
	private shade(o: Drawn, own: Material): Material {
		const { map = null, alphaMap = null } = own as { map?: Texture; alphaMap?: Texture };
		const side = own.shadowSide ?? TURNED[own.side];
		const cut = own.alphaTest > 0 && (map || alphaMap);
		const key = `${side} ${cut ? own.uuid : ''}`;
		let shade = o.customDepthMaterial as MeshDepthMaterial | undefined;
		if (!shade) this.shades.set(key, (shade = this.shades.get(key) ?? new MeshDepthMaterial()));
		return Object.assign(shade, { side, map, alphaMap, alphaTest: own.alphaTest });
	}

	private known(material: Material): Known {
		return this.renderer.properties.get(material) as Known;
	}

	private texturesOf(material: Material): Texture[] {
		const held = Object.values(this.known(material).uniforms ?? {}).map(({ value }) => value);
		return [...Object.values(material), ...held.flat()].filter(
			(it): it is Texture =>
				it instanceof Texture &&
				it.version > 0 &&
				!(it as { isRenderTargetTexture?: boolean }).isRenderTargetTexture
		);
	}

	/** Draws one corner of a mesh aside, alone in the scene with its lights. */
	private show(mesh: Drawn): void {
		const { renderer, scene, camera } = this;
		const { visible, frustumCulled, geometry } = mesh;
		const { start, count } = geometry.drawRange;
		const { children, matrixWorldAutoUpdate } = scene;
		const before = renderer.getRenderTarget();
		const lights = children.filter((o) => (o as Partial<Light>).isLight);
		mesh.visible = true;
		mesh.frustumCulled = false;
		geometry.setDrawRange(start, Math.min(count, 3));
		scene.children = [...lights, mesh];
		scene.matrixWorldAutoUpdate = false;
		try {
			renderer.setRenderTarget(this.aside);
			renderer.render(scene, camera);
		} finally {
			renderer.setRenderTarget(before);
			scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
			scene.children = children;
			geometry.setDrawRange(start, count);
			mesh.frustumCulled = frustumCulled;
			mesh.visible = visible;
		}
	}

	dispose(): void {
		this.aside.dispose();
		for (const shade of this.shades.values()) shade.dispose();
	}
}
