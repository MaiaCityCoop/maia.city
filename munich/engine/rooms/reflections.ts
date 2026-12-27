// What polished stone and gold mirror: the room itself, seen from its middle into all six
// directions with the light it has now. Taken anew when the light has changed, one side a frame.
import {
	CubeCamera,
	HalfFloatType,
	LinearFilter,
	type PerspectiveCamera,
	PMREMGenerator,
	type Scene,
	type Texture,
	Vector3,
	type WebGLCubeRenderTarget,
	WebGLCubeRenderTarget as CubeTarget,
	type WebGLRenderer
} from 'three';
import type { Hall } from './hall';

const WIDE = 256;

export class Reflections {
	private readonly cube = new CubeTarget(WIDE, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: LinearFilter
	});
	private readonly eye = new CubeCamera(0.2, 300, this.cube);
	private readonly blur: PMREMGenerator;
	private made: WebGLCubeRenderTarget;
	private hall?: Hall;
	private due = 0;
	private readonly from = new Vector3();
	private readonly shown: boolean[] = [];

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly scene: Scene
	) {
		this.blur = new PMREMGenerator(renderer);
		this.made = this.blur.fromCubemap(this.cube.texture, null) as WebGLCubeRenderTarget;
	}

	/** The picture every material of every room mirrors; only one room is ever drawn. */
	get texture(): Texture {
		return this.made.texture;
	}

	/** `now` takes all six sides at once: after a cut, or when the room has just come into view. */
	update(hall: Hall, changed: boolean, now: boolean): void {
		if (hall !== this.hall) {
			this.hall = hall;
			now = true;
			hall.uniforms.uMirrored.value = 0;
		}
		if (changed || now) this.due = Math.max(this.due, 6);
		if (!this.due) return;
		const sides = now ? 6 : 1;
		for (let i = 0; i < sides; i++) this.take(hall, 6 - this.due--);
		if (this.due) return;
		this.made = this.blur.fromCubemap(this.cube.texture, this.made) as WebGLCubeRenderTarget;
		hall.uniforms.uMirrored.value = 1;
		const { x, y, z } = hall.light?.at(hall.mirror) ?? { x: 1, y: 1, z: 1 };
		hall.uniforms.uMirrorKey.value = 0.21 * x + 0.72 * y + 0.07 * z;
	}

	private take(hall: Hall, side: number): void {
		const { renderer, scene, eye, cube, from, shown } = this;
		const u = hall.uniforms;
		const [roofed, card] = [u.uRoofed.value, hall.cards.visible];
		from.copy(u.uRoomEye.value);
		// The six sides lie along the room's own walls, not along north and east.
		eye.position.copy(u.uMirrorAt.value).applyMatrix4(hall.stand.toCity);
		if (eye.coordinateSystem !== renderer.coordinateSystem) {
			eye.coordinateSystem = renderer.coordinateSystem;
			eye.updateCoordinateSystem();
		}
		eye.quaternion.setFromRotationMatrix(hall.stand.toCity);
		eye.updateMatrixWorld();
		u.uRoofed.value = 1;
		u.uRoomEye.value.copy(u.uMirrorAt.value);
		hall.cards.visible = true;
		// Lights stay: a program is made for as many as there are.
		scene.children.forEach((o, i) => {
			shown[i] = o.visible;
			o.visible = o === hall.object.parent || (o.visible && 'isLight' in o);
		});
		const [to, clears, shadows] = [
			renderer.getRenderTarget(),
			renderer.autoClear,
			renderer.shadowMap.autoUpdate
		];
		renderer.autoClear = true;
		renderer.shadowMap.autoUpdate = false;
		renderer.setRenderTarget(cube, side);
		renderer.render(scene, eye.children[side] as PerspectiveCamera);
		renderer.setRenderTarget(to);
		renderer.autoClear = clears;
		renderer.shadowMap.autoUpdate = shadows;
		scene.children.forEach((o, i) => (o.visible = shown[i]!));
		u.uRoofed.value = roofed;
		u.uRoomEye.value.copy(from);
		hall.cards.visible = card;
	}

	dispose(): void {
		this.cube.dispose();
		this.made.dispose();
		this.blur.dispose();
	}
}
