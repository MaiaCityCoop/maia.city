// The door into three's own shadow drawing. It knows every kind of mesh (instances, cut-out leaves,
// materials with a depth shader of their own), but draws each light's map once a frame and whole.
// Through this door the city asks for exactly the maps it needs, before the picture is drawn.
import {
	type Camera,
	DirectionalLight,
	type Frustum,
	type Light,
	type Object3D,
	type OrthographicCamera,
	Scene,
	Vector2,
	Vector4,
	type WebGLRenderer
} from 'three';

/** A map seen from one side: a view, and the tile of the light's texture it is drawn into. */
export type View = { camera: OrthographicCamera; frustum: Frustum };

export class Caster {
	readonly light: DirectionalLight;
	private view?: View;
	private readonly tile = new Vector4(0, 0, 1, 1);

	/** `across` tiles stand side by side in the texture, and as many below each other. */
	constructor(across = 1, light = new DirectionalLight()) {
		this.light = light;
		const tiles = new Vector2(across, across);
		const { shadow } = light;
		Object.assign(shadow, {
			getCamera: () => this.view!.camera,
			getFrustum: () => this.view!.frustum,
			getViewport: () => this.tile,
			getFrameExtents: () => tiles,
			// The view is laid already; the materials get the plain place in the city.
			updateMatrices: () => shadow.matrix.identity()
		});
	}

	select(view: View, x = 0, y = 0): void {
		this.view = view;
		this.tile.set(x, y, 1, 1);
		const { map, mapSize } = this.light.shadow;
		map!.scissorTest = true;
		map!.scissor.set(x * mapSize.x, y * mapSize.y, mapSize.x, mapSize.y);
	}
}

/** One map to draw: `ready` selects its view and puts what casts into the list. */
export type Cast = { caster: Caster; ready(list: Object3D[]): void };

export class Casting {
	private readonly own: WebGLRenderer['shadowMap']['render'];
	/** What three draws while the maps are drawn: a scene with nothing in it, not even a light. */
	readonly empty = new Scene();
	private readonly casters = new Scene();
	private readonly lights: Light[] = [];
	private casts: readonly Cast[] | null = null;
	/** The light whose maps are drawn through here and nowhere else. */
	mine?: Light;

	constructor(private readonly renderer: WebGLRenderer) {
		this.own = renderer.shadowMap.render;
		renderer.shadowMap.render = (lights, scene, camera) => {
			if (this.casts) this.drawAll(this.casts, camera);
			else this.drawOthers(lights, scene, camera);
		};
	}

	draw(casts: readonly Cast[], camera: Camera): void {
		const { renderer } = this;
		// three draws shadows only while it draws a scene, so it gets one with nothing in it.
		const clear = renderer.autoClear;
		renderer.autoClear = false;
		this.casts = casts;
		renderer.render(this.empty, camera);
		this.casts = null;
		renderer.autoClear = clear;
	}

	private drawAll(casts: readonly Cast[], camera: Camera): void {
		for (const { caster, ready } of casts) {
			this.casters.children.length = 0;
			this.lights.length = 0;
			this.lights.push(caster.light);
			ready(this.casters.children);
			this.own.call(this.renderer.shadowMap, this.lights, this.casters, camera);
		}
	}

	/** Lamps with shadows of their own, and other scenes, are drawn as three always did. */
	private drawOthers(lights: Light[], scene: Scene, camera: Camera): void {
		this.lights.length = 0;
		for (const light of lights) if (light !== this.mine) this.lights.push(light);
		if (this.lights.length) this.own.call(this.renderer.shadowMap, this.lights, scene, camera);
	}

	dispose(): void {
		this.renderer.shadowMap.render = this.own;
	}
}
