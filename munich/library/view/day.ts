// The place where an opened thing stands: a wide square under the real sky, with the city's own
// light, weather and picture steps. So it looks here as it will look in the street. A second
// version can stand on the same spot; a line across the picture parts the two.
import {
	CircleGeometry,
	Group,
	Mesh,
	MeshStandardMaterial,
	PerspectiveCamera,
	Scene,
	Vector3,
	type WebGLRenderer
} from 'three';
import type { World } from '../../film/types';
import { airFor, easeAir } from '../../engine/air';
import type { Air, Frame, Quality } from '../../engine/part';
import type { Kit } from '../../engine/parts';
import { Pipeline } from '../../engine/render/pipeline';
import { buildSky } from '../../engine/sky';
import { Light } from '../../engine/sky/light';
import { DAY, sunAt } from '../../engine/sun';
import { share, weathered } from '../../engine/surface';
import { type Box, orbit, type Pose } from './frame';
import type { Look } from './link';
import { person } from './person';
import type { Sight, Size } from './studio';

/** Large pale slabs. Their joints lie one metre apart, so the ground itself is a ruler. */
const SLABS = /* glsl */ `
	vec2 slab = abs(fract(vCity.xz) - 0.5);
	vec2 fine = max(fwidth(vCity.xz), 1e-4);
	vec2 joint = smoothstep(0.5 - 0.005 - fine, vec2(0.5 - 0.002), slab) * clamp(0.012 / fine, 0.0, 1.0);
	float own = cityHash(floor(vCity.xz) + 0.37);
	float cloudy = cityNoise(vCity.xz * 0.9) * 0.6 + cityNoise(vCity.xz * 7.0) * 0.4;
	diffuseColor.rgb *= 0.93 + 0.05 * own + 0.07 * cloudy;
	diffuseColor.rgb *= 1.0 - 0.45 * max(joint.x, joint.y);`;

function square(): Mesh {
	const stone = new MeshStandardMaterial({ color: 0x8f8b83, roughness: 0.9 });
	const mesh = new Mesh(
		new CircleGeometry(8000, 64).rotateX(-Math.PI / 2),
		weathered(stone, { soak: 0.3, film: 0.5, colour: SLABS })
	);
	mesh.name = 'ground';
	mesh.receiveShadow = true;
	return mesh;
}

/** Where somebody stands to be compared: beside the thing, a step in front of its middle. */
export function besides({ low, high }: Box): [number, number, number] {
	const deep = high[2] - low[2];
	const gap = Math.min(0.45 + (high[0] - low[0]) * 0.08, 2.5);
	return [low[0] - gap - 0.25, 0, high[2] - Math.min(deep * 0.3, 1.5)];
}

/** The room a thing and the person beside it take together. */
export function together({ object, box }: Sight): Box {
	if (object.under) return box;
	const [x, , z] = besides(box);
	return {
		low: [Math.min(box.low[0], x - 0.3), Math.min(box.low[1], 0), Math.min(box.low[2], z - 0.2)],
		high: [
			Math.max(box.high[0], x + 0.3),
			Math.max(box.high[1], 1.78),
			Math.max(box.high[2], z + 0.2)
		]
	};
}

/** From where one looks into a street: at eye level, a little from the side. */
export const CORNER: Look = { turn: 7, tilt: 3, near: 0.12 };

export class Day {
	private readonly scene = new Scene();
	private readonly camera = new PerspectiveCamera(34, 1.6, 0.1, 9000);
	private readonly light: Light;
	private readonly pipeline: Pipeline;
	private readonly sky: ReturnType<typeof buildSky>;
	private readonly stage = new Group();
	private readonly person = person();
	private readonly ground = square();
	private readonly at = new Vector3();
	/** The two sides of the line; the right one is the only one while nothing is compared. */
	private sides: { left?: Sight; right?: Sight } = {};
	private air?: Air;
	private wide = 4;
	private high = 4;
	private ratio = 1;
	quality: Quality = 'high';

	constructor(private readonly renderer: WebGLRenderer) {
		this.light = new Light(this.scene);
		this.pipeline = new Pipeline(renderer, this.scene, this.camera);
		const kit = {
			...{ scene: this.scene, renderer, height: () => 0 },
			pass: (pass: Parameters<Kit['pass']>[0]) => this.pipeline.join(pass)
		};
		this.sky = buildSky(kit as unknown as Kit);
		this.stage.add(this.ground, this.person);
		this.scene.add(this.sky.object, this.stage);
	}

	size(width: number, height: number, ratio: number): void {
		[this.wide, this.high, this.ratio] = [width, height, ratio];
		this.camera.aspect = width / height;
		this.pipeline.size(width, height, ratio);
	}

	/** Puts one or two versions on the spot. They belong to the gallery, which also frees them. */
	stand(right: Sight, left?: Sight): void {
		for (const side of [this.sides.left, this.sides.right])
			if (side) this.scene.remove(side.object);
		this.sides = { left, right };
		for (const side of new Set([left, right])) {
			if (!side) continue;
			side.object.rotation.y = 0;
			this.scene.add(side.object);
		}
		this.person.position.set(...besides(right.box));
		this.person.rotation.y = -0.5;
		// On a street corner people stand about already.
		this.person.visible = !right.object.under;
	}

	/**
	 * A small print of a place for the wall: paper with round corners, leaning on the shelf. It is
	 * drawn on the one canvas and copied off again before the browser shows anything of it.
	 */
	picture(sight: Sight, { width, height }: Size): HTMLCanvasElement {
		const { sides, wide, high, ratio, air, renderer } = this;
		const [w, h] = [Math.round(width * 0.84), Math.round(height * 0.68)];
		const scissor = renderer.getScissorTest();
		renderer.setScissorTest(false);
		this.size(w, h, 1);
		this.stand(sight);
		const pose = orbit(sight.box, CORNER, w / h);
		const { hour, season, weather } = sight.object.under!.air;
		for (let i = 0; i < 3; i++) this.draw({ hour, season, weather }, pose, 4, 0, 0);
		const print = document.createElement('canvas');
		[print.width, print.height] = [width, height];
		const pen = print.getContext('2d')!;
		const [x, y] = [(width - w) / 2, height * 0.8 - h];
		const paper = new Path2D();
		paper.roundRect(x, y, w, h, width * 0.03);
		[pen.shadowColor, pen.shadowBlur, pen.shadowOffsetY] = ['#0006', width * 0.04, width * 0.012];
		pen.fill(paper);
		pen.shadowColor = 'transparent';
		pen.clip(paper);
		pen.drawImage(renderer.domElement, x, y);
		this.air = air;
		this.size(wide, high, ratio);
		if (sides.right) this.stand(sides.right, sides.left);
		renderer.setScissorTest(scissor);
		return print;
	}

	/** Draws a second of the day. `wipe` is the share of the picture that shows the left side. */
	draw(world: World, pose: Pose, time: number, dt: number, wipe: number): void {
		const { renderer, sides } = this;
		const { right, left } = sides;
		if (!right) return;
		const to = airFor(
			world.season,
			world.weather,
			world.hour,
			sunAt(DAY[world.season], world.hour)
		);
		this.air = right.object.under?.air ?? (this.air && dt ? easeAir(this.air, to, dt * 4) : to);
		renderer.setClearColor(0x000000, 1);
		if (!left || wipe <= 0 || wipe >= 1) {
			this.pass(left && wipe >= 1 ? left : right, pose, time, dt);
			return;
		}
		const at = Math.round(this.wide * wipe);
		renderer.setScissorTest(true);
		renderer.setScissor(0, 0, at, this.high);
		// Two things share the shadow maps, so for each half they are drawn anew: a step of 0 says so.
		this.pass(left, pose, time, 0);
		renderer.setScissor(at, 0, this.wide - at, this.high);
		this.pass(right, pose, time, 0);
		renderer.setScissorTest(false);
	}

	private pass(shown: Sight, pose: Pose, time: number, dt: number): void {
		const { camera, light, renderer, at, sides, air } = this;
		for (const side of [sides.left, sides.right]) if (side) side.object.visible = side === shown;
		camera.fov = pose.fov;
		camera.position.set(...pose.eye);
		camera.lookAt(at.set(...pose.look));
		camera.near = Math.min(Math.max(camera.position.distanceTo(at) * 0.08, 0.02), 0.3);
		camera.updateProjectionMatrix();
		light.set(shown.object.under?.air ?? air!);
		light.follow(camera, at);
		renderer.toneMappingExposure = light.exposure;
		const frame: Frame = {
			...{ dt, time, camera, look: at, above: camera.position.y },
			...{ sun: light.now, air: air!, quality: this.quality }
		};
		share(frame);
		this.sky.update(frame);
		shown.object.update?.(frame, renderer);
		this.pipeline.render(frame);
	}

	dispose(): void {
		this.sky.dispose();
		this.pipeline.dispose();
		for (const { geometry, material } of [this.ground, this.person] as Mesh[]) {
			geometry.dispose();
			(material as MeshStandardMaterial).dispose();
		}
	}
}
