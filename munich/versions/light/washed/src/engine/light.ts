// Sun, sky and haze for an hour of a day. The sun's direction is the real one, so every shadow on
// the ground points where it would in Munich at that minute.
import {
	Color,
	DirectionalLight,
	FogExp2,
	HemisphereLight,
	type Scene,
	Vector3,
	type PerspectiveCamera
} from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { DAY, sunAt, type Sun } from './sun';
import type { World } from '../film/types';

const mix = (a: number, b: number, t: number) => a + (b - a) * Math.min(Math.max(t, 0), 1);
const SHADOW = 4096;

export class Light {
	readonly sun = new DirectionalLight(0xffffff, 3);
	readonly fill = new HemisphereLight(0xbfd4ee, 0x6b6255, 1);
	readonly sky = new Sky();
	now: Sun = sunAt(DAY.summer, 12);
	exposure = 1;
	private dir = new Vector3(0, 1, 0);

	constructor(private scene: Scene) {
		this.sun.castShadow = true;
		this.sun.shadow.mapSize.set(SHADOW, SHADOW);
		this.sun.shadow.bias = -0.0004;
		this.sun.shadow.normalBias = 0.6;
		this.sky.scale.setScalar(20000);
		scene.fog = new FogExp2(0xc4d2de, 0.00016);
		scene.add(this.sun, this.sun.target, this.fill, this.sky);
	}

	set(world: World, hour: number): void {
		this.now = sunAt(DAY[world.season], hour);
		const high = this.now.altitude;
		this.dir.set(...this.now.dir);
		const day = mix(0, 1, (high + 2) / 14);
		const warm = new Color(1, 0.56, 0.28).lerp(
			new Color(1, 0.95, 0.88),
			Math.min(Math.max(high / 28, 0), 1)
		);
		this.sun.color.copy(warm);
		this.sun.intensity = mix(0, 3.6, (high + 0.5) / 12);
		this.fill.intensity = mix(0.1, 1.15, (high + 8) / 24);
		this.fill.color.setHSL(0.59, mix(0.5, 0.42, day), mix(0.4, 0.78, day));
		this.exposure = mix(0.75, 0.5, day);
		const fog = this.scene.fog as FogExp2;
		fog.color.copy(new Color(0.02, 0.03, 0.06)).lerp(new Color(0.62, 0.7, 0.79), day);
		fog.color.lerp(warm, 0.25 * day * (1 - Math.min(Math.max(high / 25, 0), 1)));
		const u = this.sky.material.uniforms;
		u.turbidity!.value = 3.2;
		u.rayleigh!.value = mix(2.6, 1.1, high / 25);
		u.mieCoefficient!.value = 0.004;
		u.mieDirectionalG!.value = 0.82;
		u.sunPosition!.value.copy(this.dir);
	}

	/** Fits the shadow map to what the camera sees: wide from above, tight in the street. */
	follow(camera: PerspectiveCamera, look: Vector3): void {
		const reach = Math.min(Math.max(camera.position.distanceTo(look) * 1.15, 90), 1500);
		const texel = (2 * reach) / SHADOW;
		const x = Math.round(look.x / texel) * texel;
		const z = Math.round(look.z / texel) * texel;
		this.sun.target.position.set(x, look.y, z);
		this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 2600);
		const c = this.sun.shadow.camera;
		c.left = c.bottom = -reach;
		c.right = c.top = reach;
		c.near = 200;
		c.far = 5200;
		c.updateProjectionMatrix();
		this.sun.target.updateMatrixWorld();
	}
}
