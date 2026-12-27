// Sun, moon and the light of the sky for an hour of a day. The sun's direction is the real one, so
// every shadow on the ground points where it would in Munich at that minute; its colour is what the
// air leaves of it. The other files of the sky read what is worked out here.
import {
	Color,
	DirectionalLight,
	Group,
	HemisphereLight,
	type PerspectiveCamera,
	type Scene,
	Vector3
} from 'three';
import type { Air } from '../part';
import { DAY, sunAt, type Sun } from '../sun';
import { dayAt, newDay } from './daylight';
import { sky, view } from './uniforms';
import { LAMPS, wallsAgainstSky, whitened } from './walls';

const mix = (a: number, b: number, t: number) => a + (b - a) * Math.min(Math.max(t, 0), 1);
const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
const luma = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/** An eye takes back some of a low sun's orange, as a camera's white balance does. */
export const EVENS = 0.22;
function balanced(c: [number, number, number]): void {
	const grey = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
	for (let i = 0; i < 3; i++) c[i]! += (grey - c[i]!) * EVENS;
}
/** How far the lamps have taken over from the day, 0 to 1. */
export const lampsOut = (altitude: number) => Math.min(Math.max((3 - altitude) / 9, 0), 1);
const SHADOW = 4096;
/** Moonlight on a clear night, in the city's units: enough to see a roof by. */
const MOON = 0.8;
/** What is left of it on the ground of a city: beside lamps and shop windows an eye takes no moonlight
 * for light, only the sky and the roofs keep a hint of it. */
const BESIDE_LAMPS = 0.35;

/** A waxing moon, nine hours behind the sun and so four and a half months along its path. */
export const moonAt = (day: number, hour: number): Sun => sunAt(((day + 136) % 365) + 1, hour - 9);

export class Light {
	readonly sun = new DirectionalLight(0xffffff, 3);
	readonly fill = new HemisphereLight(0xbfd4ee, 0x6b6255, 1);
	/** Everything one sees up there. It rests with the sun while a kept version's light shines. */
	readonly heaven = new Group();
	now: Sun = sunAt(DAY.summer, 12);
	moon: Sun = moonAt(DAY.summer, 12);
	exposure = 1;
	/** Set by the sky: whether clouds are drawn, and whether its picture lights the city. */
	clouded: () => boolean = () => false;
	pictured = false;
	/** Called when the camera stands for a frame and before anything is drawn. */
	prepare?: (air: Air) => void;
	/** How much of the sky the clouds shut, 0 to 1, and how much sunlight is lifted (daylight.ts). */
	lid = 0;
	gain: readonly [number, number, number] = [0, 0, 0];
	moonlight = 0;
	glow = 0;
	/** Light on level ground from everything above, for whoever needs one number. */
	readonly level = new Color();
	readonly dir = new Vector3(0, 1, 0);
	private day = newDay();
	private above = new Color();
	private direct = new Color();
	/** The open sky's light with the white of its clouds in it, as the city gets it. */
	readonly open = new Color();
	private flashed = 0;
	private air?: Air;

	constructor(scene: Scene) {
		this.sun.castShadow = true;
		this.sun.shadow.mapSize.set(SHADOW, SHADOW);
		this.sun.shadow.bias = -0.00025;
		scene.add(this.sun, this.sun.target, this.fill, this.heaven);
		// The sky is built later and finds its light here.
		scene.userData.light = this;
	}

	set(air: Air): void {
		this.air = air;
		this.now = sunAt(DAY[air.season], air.hour);
		this.moon = moonAt(DAY[air.season], air.hour);
		const high = this.now.altitude;
		const day = dayAt(high, this.day);
		balanced(day.sun);
		balanced(day.low);
		balanced(day.high);
		balanced(day.sky);
		this.lid = this.clouded() ? smooth(0.6, 0.94, air.cover) : 0;
		this.gain = day.skyGain;
		const dark = smooth(-3, -10, high);
		this.moonlight = MOON * dark * smooth(-2, 10, this.moon.altitude);
		this.glow = 0.075 * smooth(2, -8, high);
		sky.uSunDir.value.set(...this.now.dir);
		sky.uMoonDir.value.set(...this.moon.dir);
		sky.uNightly.value = dark;
		sky.uPale.value = mix(1, 0.42, dark);
		// As bright as ever by day too, but then it is the sky around it that outshines it.
		sky.uMoonGlow.value = mix(0.7, 4, dark) * smooth(-1, 2, this.moon.altitude);
		this.shine(air);
		this.balance(air);
		this.haze(air);
		// Under a grey sky and in fog a photographer opens the lens, and so does an eye.
		const dull = Math.max(this.lid * (1 - 0.7 * smooth(0.6, 1, air.rain)), smooth(0.4, 1, air.fog));
		this.exposure =
			mix(0.5, 0.31, (high + 9) / 24) *
			(1 + dull * mix(0.1, 0.6, (high + 4) / 14)) *
			(1 + 0.2 * air.snowfall);
		this.flash(0);
	}

	/** Which light casts the shadows: the sun, or the moon once the sun is well gone. */
	private shine(air: Air): void {
		const { sun, day, lid } = this;
		const bySun = this.now.altitude > -2.5;
		this.dir.set(...(bySun ? this.now : this.moon).dir);
		sky.uLightDir.value.copy(this.dir);
		// Fog swallows the sun over the street as thick air does; what is left arrives from all sides.
		const open = Math.exp(-(air.fog ** 2.6) * 1.1) * (1 - 0.98 * lid);
		if (bySun) {
			sun.color.setRGB(...day.sun);
			sky.uLow.value.setRGB(...day.low);
			sky.uHigh.value.setRGB(...day.high);
		} else {
			sun.color.setRGB(0.66, 0.79, 1).multiplyScalar(this.moonlight * BESIDE_LAMPS);
			sky.uLow.value.copy(sun.color);
			sky.uHigh.value.copy(sun.color);
		}
		const { r, g, b } = sun.color;
		const strong = Math.max(r, g, b, 1e-5);
		sun.color.multiplyScalar(1 / strong);
		sun.intensity = strong * open;
	}

	/** Light on level ground, and what sky and city send to the clouds and the fog between them. */
	private balance(air: Air): void {
		const { day, level, above, lid } = this;
		const up = Math.max(this.dir.y, 0);
		above.setRGB(...day.sky);
		above.r += this.moonlight * 0.1 + this.glow * 2.4;
		above.g += this.moonlight * 0.13 + this.glow * 2.2;
		above.b += this.moonlight * 0.2 + this.glow * 2;
		sky.uFill.value.copy(above).multiplyScalar(1 / Math.PI);
		level.copy(sky.uLow.value).multiplyScalar(up).add(above);
		// Grey is what a closed cover lets down: half of the light, more over snow, a fifth in a storm.
		const lets = mix(0.5, 0.2, air.rain) * (1 + 0.35 * air.snow);
		const { uGrey, uLand, uBounce } = sky;
		uGrey.value.setScalar(luma(level) * 0.8).lerp(level, 0.2);
		// At night the lamps of the city light the clouds' undersides.
		const lamps = this.glow * lid * 1.6;
		const share = mix(mix(0.52, lets, lid), 0.85, smooth(0.4, 1, air.fog)) / Math.PI;
		uGrey.value.setRGB(
			uGrey.value.r * share + lamps,
			uGrey.value.g * share + lamps * 0.78,
			uGrey.value.b * share + lamps * 0.6
		);
		above.multiplyScalar(1 - lid);
		above.r += uGrey.value.r * Math.PI * lid;
		above.g += uGrey.value.g * Math.PI * lid;
		above.b += uGrey.value.b * Math.PI * lid;
		uLand.value.copy(sky.uLow.value).multiplyScalar((up * (1 - lid) * day.hold) / Math.PI);
		uLand.value.r += above.r / Math.PI;
		uLand.value.g += above.g / Math.PI;
		uLand.value.b += above.b / Math.PI;
		const direct = this.direct.copy(this.sun.color).multiplyScalar(this.sun.intensity);
		const night = lampsOut(this.now.altitude);
		whitened(above, sky.uLow.value, air.cover * (1 - lid), this.open);
		wallsAgainstSky(direct, this.open, up, air.snow, night, sky.uWalls.value);
		sky.uWhiteWall.value = (luma(this.open) / Math.PI) * (1 + LAMPS * night);
		uBounce.value.copy(uLand.value).multiplyScalar(mix(0.2, 0.5, air.snow));
		uBounce.value.r += this.glow * 0.9;
		uBounce.value.g += this.glow * 0.62;
		uBounce.value.b += this.glow * 0.4;
	}

	private haze(air: Air): void {
		const fog = 0.026 * air.fog ** 2.6 + air.snowfall * 0.0022 + air.rain * 0.0003;
		// Dust and damp in the air: little on a clear day, more under cloud and with a low sun.
		const damp =
			mix(1.1, 2.4, smooth(0.4, 0.9, air.cover)) + 0.8 * smooth(16, 3, this.now.altitude);
		sky.uThick.value.set(damp + air.rain * 2, fog, mix(160, 46, smooth(0.35, 1, air.fog)));
		sky.uLid.value = Math.max(this.lid, smooth(0.4, 1, air.fog));
		sky.uShine.value.copy(this.sun.color).multiplyScalar(this.sun.intensity * 0.5);
		sky.uWhite.value = air.snow;
	}

	/** Light of a stroke of lightning on everything at once; the bolt itself is in lightning.ts. */
	flash(strength: number): void {
		this.flashed = strength;
		const { fill, above } = this;
		if (this.pictured) {
			fill.color.setRGB(0.72, 0.84, 1);
			fill.groundColor.setRGB(0.3, 0.34, 0.4);
			fill.intensity = strength * 5;
			return;
		}
		fill.color.copy(above);
		fill.groundColor.copy(sky.uBounce.value).multiplyScalar(Math.PI);
		fill.intensity = 1.2 + this.flashed * 5;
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
		this.see(camera);
	}

	/** Tells the sky's shaders where the camera is and how a pixel turns into a ray. */
	private see(camera: PerspectiveCamera): void {
		camera.updateMatrixWorld();
		sky.uEye.value.copy(camera.position);
		view.uRay.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
		view.uFar.value.set(camera.near, camera.far);
		if (this.air) this.prepare?.(this.air);
	}
}
