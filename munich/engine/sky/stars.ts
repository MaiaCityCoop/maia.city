// The stars over Munich: the brightest at their real places, turned by the hour and the day of the
// year, and a few hundred faint ones between them. Over a city more would be a lie.
import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	Matrix3,
	Points,
	ShaderMaterial
} from 'three';
import { ORIGIN } from '../../city/geo';
import { sky } from './uniforms';

/** Right ascension in hours, declination in degrees, magnitude, and warmth: -1 blue to 1 red. */
// prettier-ignore
const BRIGHT = [
	6.752, -16.72, -1.46, -0.6, 14.261, 19.18, -0.05, 0.6, 18.616, 38.78, 0.03, -0.5, 5.278, 46.0,
	0.08, 0.2, 5.242, -8.2, 0.13, -0.8, 7.655, 5.22, 0.34, 0, 5.919, 7.41, 0.5, 1, 19.846, 8.87, 0.77,
	-0.3, 4.599, 16.51, 0.85, 0.8, 16.49, -26.43, 0.96, 1, 13.42, -11.16, 0.97, -0.9, 7.755, 28.03,
	1.14, 0.5, 22.961, -29.62, 1.16, -0.4, 20.69, 45.28, 1.25, -0.4, 10.139, 11.97, 1.35, -0.7, 6.977,
	-28.97, 1.5, -0.8, 7.577, 31.89, 1.58, -0.4, 5.419, 6.35, 1.64, -0.8, 5.438, 28.61, 1.65, -0.6,
	5.604, -1.2, 1.69, -0.9, 5.679, -1.94, 1.77, -0.9, 5.533, -0.3, 2.23, -0.9, 5.796, -9.67, 2.09,
	-0.9, 11.062, 61.75, 1.79, 0.5, 11.031, 56.38, 2.37, -0.4, 11.897, 53.69, 2.44, -0.4, 12.257,
	57.03, 3.31, -0.4, 12.9, 55.96, 1.77, -0.4, 13.399, 54.93, 2.04, -0.4, 13.792, 49.31, 1.86, -0.8,
	2.53, 89.26, 1.98, 0.1, 14.845, 74.16, 2.08, 0.7, 15.345, 71.83, 3.0, -0.3, 0.675, 56.54, 2.24,
	0.6, 0.153, 59.15, 2.28, 0, 0.945, 60.72, 2.47, -0.8, 1.43, 60.24, 2.68, -0.3, 1.907, 63.67, 3.37,
	-0.7, 3.405, 49.86, 1.8, 0.1, 3.136, 40.96, 2.12, -0.6, 0.14, 29.09, 2.06, -0.6, 1.162, 35.62,
	2.05, 0.9, 2.065, 42.33, 2.26, 0.6, 23.079, 15.21, 2.49, -0.4, 23.063, 28.08, 2.42, 0.9, 0.22,
	15.18, 2.84, -0.8, 21.736, 9.88, 2.39, 0.7, 2.12, 23.46, 2.0, 0.6, 0.726, -17.99, 2.04, 0.5,
	20.371, 40.26, 2.23, 0.1, 20.77, 33.97, 2.48, 0.5, 19.75, 45.13, 2.87, -0.5, 19.512, 27.96, 3.05,
	0.5, 18.835, 33.36, 3.5, -0.4, 18.982, 32.69, 3.25, -0.5, 19.771, 10.61, 2.72, 0.7, 10.333, 19.84,
	2.08, 0.6, 11.818, 14.57, 2.14, -0.3, 11.235, 20.52, 2.56, -0.3, 6.629, 16.4, 1.93, -0.4, 5.992,
	44.95, 1.9, -0.4, 9.46, -8.66, 1.98, 0.7, 14.75, 27.07, 2.35, 0.5, 15.578, 26.71, 2.22, -0.4,
	16.504, 21.49, 2.78, 0.3, 17.582, 12.56, 2.08, -0.3, 17.943, 51.49, 2.23, 0.7, 16.006, -22.62,
	2.29, -0.8, 18.403, -34.38, 1.85, -0.4, 18.921, -26.3, 2.05, -0.8, 21.31, 62.59, 2.45, -0.2,
	3.791, 24.11, 2.87, -0.7, 3.77, 24.11, 3.7, -0.7, 3.819, 24.05, 3.63, -0.7, 3.763, 24.37, 4.3,
	-0.7, 3.772, 23.95, 4.18, -0.7, 12.263, -17.54, 2.59, -0.5, 7.14, -26.39, 1.83, 0.1, 6.378,
	-17.96, 1.98, -0.8
];
const FAINT = 420;
const RAD = Math.PI / 180;

/** Turns the fixed stars into the city's frame (east, up, south) for a day of 2026 and UTC hour. */
export function turnOfStars(day: number, utc: number, out: Matrix3): Matrix3 {
	const angle = (100.46 + 0.985647 * (9496.5 + day - 1 + utc / 24) + ORIGIN.lon + 15 * utc) * RAD;
	const [s, c] = [Math.sin(angle), Math.cos(angle)];
	const [up, flat] = [Math.sin(ORIGIN.lat * RAD), Math.cos(ORIGIN.lat * RAD)];
	return out.set(-s, c, 0, flat * c, flat * s, up, up * c, up * s, -flat);
}

export function starPlace(ra: number, dec: number): [number, number, number] {
	const [a, d] = [ra * 15 * RAD, dec * RAD];
	return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

const DRAW = {
	vertex: /* glsl */ `
	attribute vec2 light;
	uniform mat3 uTurn;
	uniform float uClock, uNightly;
	uniform vec2 uScreen;
	varying vec3 vLight;
	void main() {
		vec3 dir = uTurn * position;
		gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * dir * 20000.0, 1.0);
		gl_Position.z = gl_Position.w;
		float up = max(dir.y, 0.0);
		// Low stars shine through more air: fainter, redder and restless.
		float air = exp(-0.28 / max(up, 0.02)) * 1.3;
		float seed = fract(position.x * 91.7 + position.y * 37.3) * 6.28;
		float flicker = 1.0 + (0.35 - 0.3 * up) * sin(uClock * (5.0 + 3.0 * sin(seed)) + seed)
			* sin(uClock * 3.1 + seed * 7.0);
		float power = pow(10.0, -0.4 * light.x);
		vec3 tint = mix(vec3(1.0, 0.95, 0.9), light.y > 0.0 ? vec3(1.0, 0.72, 0.5) : vec3(0.7, 0.82, 1.0),
			abs(light.y));
		vLight = tint * min(pow(power, 0.6) * 1.7, 3.0) * air * flicker * uNightly * step(0.01, dir.y);
		gl_PointSize = clamp(2.0 + 1.3 * power, 2.0, 4.0) * max(uScreen.y / 900.0, 0.9);
	}`,
	fragment: /* glsl */ `
	varying vec3 vLight;
	uniform sampler2D uCloudView;
	uniform vec2 uScreen;
	uniform bool uCloudy;
	void main() {
		float r = length(gl_PointCoord - 0.5) * 2.0;
		float clear = uCloudy ? texture2D(uCloudView, gl_FragCoord.xy / uScreen).a : 1.0;
		gl_FragColor = vec4(vLight * clear * exp(-r * r * 3.0), 1.0);
	}`
};

export class Stars {
	readonly points: Points<BufferGeometry, ShaderMaterial>;
	private turn = new Matrix3();

	constructor() {
		const count = BRIGHT.length / 4 + FAINT;
		const at = new Float32Array(count * 3);
		const light = new Float32Array(count * 2);
		const rand = (n: number) => {
			const v = Math.sin(n * 78.233) * 43758.5453;
			return v - Math.floor(v);
		};
		for (let i = 0; i < count; i++) {
			const real = i * 4 < BRIGHT.length;
			const ra = real ? BRIGHT[i * 4]! : rand(i) * 24;
			const dec = real ? BRIGHT[i * 4 + 1]! : Math.asin(rand(i + 0.3) * 2 - 1) / RAD;
			at.set(starPlace(ra, dec), i * 3);
			light[i * 2] = real ? BRIGHT[i * 4 + 2]! : 3.3 + 1.7 * rand(i + 0.6) ** 0.6;
			light[i * 2 + 1] = real ? BRIGHT[i * 4 + 3]! : rand(i + 0.8) * 1.4 - 0.8;
		}
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new BufferAttribute(at, 3));
		geometry.setAttribute('light', new BufferAttribute(light, 2));
		const material = new ShaderMaterial({
			uniforms: {
				uTurn: { value: this.turn },
				uClock: sky.uClock,
				uNightly: sky.uNightly,
				uScreen: sky.uScreen,
				uCloudView: sky.uCloudView,
				uCloudy: { value: false }
			},
			vertexShader: DRAW.vertex,
			fragmentShader: DRAW.fragment,
			blending: AdditiveBlending,
			depthWrite: false,
			transparent: true
		});
		this.points = new Points(geometry, material);
		this.points.name = 'stars';
		this.points.frustumCulled = false;
		this.points.renderOrder = 1001;
	}

	update(day: number, utc: number): void {
		this.points.visible = sky.uNightly.value > 0.01;
		if (!this.points.visible) return;
		turnOfStars(day, utc, this.turn);
		this.points.material.uniforms.uCloudy!.value = sky.uCloudView.value !== null;
	}

	dispose(): void {
		this.points.geometry.dispose();
		this.points.material.dispose();
	}
}
