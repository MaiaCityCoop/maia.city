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
import type { Air } from '../part';
import { DAY, sunAt, type Sun } from '../sun';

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
		this.sun.shadow.bias = -0.00025;
		this.sky.scale.setScalar(20000);
		scene.fog = new FogExp2(0xc4d2de, 0.00013);
		scene.add(this.sun, this.sun.target, this.fill, this.sky);
	}

	set(air: Air): void {
		this.now = sunAt(DAY[air.season], air.hour);
		const grey = air.cover ** 3;
		const high = this.now.altitude;
		this.dir.set(...this.now.dir);
		const day = mix(0, 1, (high + 2) / 14);
		const warm = new Color(1, 0.56, 0.28).lerp(
			new Color(1, 0.95, 0.88),
			Math.min(Math.max(high / 28, 0), 1)
		);
		this.sun.color.copy(warm);
		this.sun.intensity = mix(0, 9, (high + 0.5) / 14) * (1 - 0.94 * grey);
		this.fill.intensity = mix(0.25, 3.6, (high + 8) / 24) * (1 + 0.5 * grey) + air.flash * 30;
		this.fill.color.setHSL(0.59, mix(0.5, 0.42, day), mix(0.4, 0.78, day));
		this.exposure = mix(0.5, 0.24, day);
		const fog = this.scene.fog as FogExp2;
		fog.color.copy(new Color(0.02, 0.03, 0.06)).lerp(new Color(1.5, 1.95, 2.5), day);
		fog.color.lerp(warm, 0.25 * day * (1 - Math.min(Math.max(high / 25, 0), 1)));
		fog.color.lerp(new Color(1.1, 1.2, 1.3).multiplyScalar(0.1 + 0.9 * day), grey * 0.7);
		fog.density = 0.00013 + air.fog ** 2 * 0.006 + (air.rain + air.snowfall) * 0.0007;
		const u = this.sky.material.uniforms;
		u.turbidity!.value = 2.2 + grey * 16;
		u.rayleigh!.value = mix(3, 1.7, high / 25) * (1 - 0.8 * grey);
		u.mieCoefficient!.value = 0.0025;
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
		// A surface may not shade itself: step off it by the size of the shadow map's own pixels.
		this.sun.shadow.normalBias = texel * 2.4;
		const c = this.sun.shadow.camera;
		c.left = c.bottom = -reach;
		c.right = c.top = reach;
		c.near = 200;
		c.far = 5200;
		c.updateProjectionMatrix();
		this.sun.target.updateMatrixWorld();
	}
}
