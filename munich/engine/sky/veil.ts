// The veils nine kilometres up: ice in long strands, and the trails of aeroplanes that spread for an
// hour. They are too thin to walk through; one look at a picture that repeats is enough.
import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGFormat,
	UnsignedByteType
} from 'three';
import type { Air } from '../part';
import { type Rgb, sunThrough } from './atmosphere';
import { type Day, dayAt, newDay } from './daylight';
import { Lattice } from './lattice';
import { cloud, sky } from './uniforms';

const SIZE = 512;
/** Metres after which the strands repeat, and their height over the city. */
const SPAN = 52000;
const HEIGHT = 9000;
/** Metres a second and the way the high wind blows, which is not the one below. */
const PACE = 24;
const WAY = [0.94, -0.34] as const;

export const VEIL_GLSL = /* glsl */ `
uniform sampler2D uVeil;
/** How much ice there is, how many trails, and the way they have come. */
uniform vec4 uVeils;
uniform vec3 uVeilLight;
/** One trail: a line that widens and breaks up with age. */
float trailAt(vec2 at, vec2 from, float turn, float wide, float rough) {
	vec2 to = at - from;
	to -= ${SPAN.toFixed(1)} * floor(to / ${SPAN.toFixed(1)} + 0.5);
	float along = dot(to, vec2(cos(turn), sin(turn))), off = dot(to, vec2(-sin(turn), cos(turn)));
	wide *= 0.75 + 0.6 * rough;
	off += (rough - 0.5) * wide * 1.4;
	float ends = smoothstep(26000.0, 15000.0, abs(along));
	return exp(-off * off / (wide * wide)) * ends * smoothstep(-0.25, 0.6, rough);
}
/** Light of the veils, and in w what they let through. */
vec4 veilAlong(vec3 dir) {
	if (uVeils.x + uVeils.y <= 0.0 || dir.y < 0.012) return vec4(0.0, 0.0, 0.0, 1.0);
	// Up there the earth's bend already shows: the layer sinks towards the horizon.
	float up = 6371000.0 * dir.y;
	float t = sqrt(up * up + 2.0 * 6371000.0 * ${HEIGHT}.0) - up;
	vec2 at = dir.xz * t - uVeils.zw;
	vec2 turned = vec2(at.x * ${WAY[0]} + at.y * ${WAY[1]}, at.y * ${WAY[0]} - at.x * ${WAY[1]});
	float lod = log2(max(t * uStuff.w / max(dir.y, 0.1) / ${(SPAN / SIZE).toFixed(1)}, 0.2));
	vec2 wide = textureLod(uVeil, turned / ${SPAN.toFixed(1)}, lod).rg;
	vec2 fine = textureLod(uVeil, turned / ${SPAN.toFixed(1)} * 5.0 + 0.37, lod + 2.3).rg;
	// A soft sheet, dense in the middle of its patch, with threads drawn into it.
	float ice = wide.g * (0.45 * wide.g + 0.5 * smoothstep(0.1, 1.05, wide.r * 0.85 + fine.r * 0.2)) * uVeils.x;
	float trails = trailAt(turned, vec2(-3000.0, 5200.0), 0.5, 420.0, fine.r)
		+ trailAt(turned, vec2(6000.0, -9000.0), 0.72, 900.0, fine.r) * 0.6
		+ trailAt(turned, vec2(-9000.0, -3000.0), 2.3, 190.0, 0.4 + 0.25 * fine.r) * 0.8;
	float loss = (ice * 0.55 + trails * uVeils.y * 0.3) * smoothstep(0.012, 0.09, dir.y);
	float kept = exp(-loss * min(1.0 / max(dir.y, 0.2), 3.0));
	float ahead = dot(dir, uLightDir);
	// Ice throws light forward, yet a veil is white on every side of the sky.
	vec3 light = uVeilLight * (0.15 + 0.25 * lobe(ahead, 0.72)) + uFill * 0.7;
	return vec4(light * (1.0 - kept), kept);
}`;

/** Red: strands, over four times as long as wide. Green: the patches they come in. */
export function veilPicture(size = SIZE): Uint8Array {
	const [long, bend, patch] = [new Lattice(6, 51), new Lattice(3, 52), new Lattice(4, 53)];
	const [mid, thin, hair] = [new Lattice(12, 54), new Lattice(24, 55), new Lattice(48, 56)];
	const out = new Uint8Array(size * size * 2);
	const spread = (v: number, a: number, b: number) => Math.min(Math.max((v - a) / (b - a), 0), 1);
	for (let j = 0, p = 0; j < size; j++)
		for (let i = 0; i < size; i++) {
			const [x, y] = [i / size, j / size];
			const [a, b] = [bend.noise(x, y, 0.3), bend.noise(x, y, 0.8)];
			// Strands fall and are left behind, so each one bends at its end.
			const [u, v] = [x + b * 0.03, y + a * 0.06 + long.noise(x, y, 0.1) * 0.016];
			const strand =
				long.noise(u, v * 3, 0.5) * 0.55 +
				mid.noise(u, v * 6, 0.5) * 0.5 +
				thin.noise(u, v * 8, 0.5) * 0.3 +
				hair.noise(u, v * 7, 0.5) * 0.16;
			out[p++] = Math.round(spread(strand, -0.42, 0.62) * 255);
			const where = patch.noise(x, y, 0.4) + a * 0.5 + long.noise(x, y, 0.9) * 0.4;
			const t = spread(where, -0.05, 0.75);
			out[p++] = Math.round(t * t * (3 - 2 * t) * 255);
		}
	return out;
}

export class Veil {
	private texture = new DataTexture(
		veilPicture() as Uint8Array<ArrayBuffer>,
		SIZE,
		SIZE,
		RGFormat,
		UnsignedByteType
	);
	private day: Day = newDay();
	private high: Rgb = [0, 0, 0];
	private seen = NaN;

	constructor() {
		const { texture } = this;
		texture.wrapS = texture.wrapT = RepeatWrapping;
		texture.minFilter = LinearMipmapLinearFilter;
		texture.magFilter = LinearFilter;
		texture.generateMipmaps = true;
		texture.needsUpdate = true;
		cloud.uVeil.value = texture;
	}

	/** How much ice a weather has, and the sun up there, which shines on for a while after sunset. */
	set(air: Air, altitude: number): void {
		const clear = Math.max(1 - air.rain * 3 - air.fog * 1.2 - air.snowfall * 2, 0);
		const { value } = cloud.uVeils;
		value.x = clear * (0.2 + 0.2 * Math.min(air.cover * 2, 1));
		value.y = clear * 0.65;
		if (altitude !== this.seen) sunThrough(HEIGHT, Math.sin((altitude * Math.PI) / 180), this.high);
		this.seen = altitude;
		const { gain } = dayAt(altitude, this.day);
		const [r, g, b] = this.high;
		const light = cloud.uVeilLight.value.setRGB(r * gain, g * gain, b * gain);
		// Once the sun has left the city its lamp up there is the moon, and that is what uLow holds.
		if (altitude < -2.5) light.add(sky.uLow.value);
	}

	/** Where the high wind has carried them by now. */
	drift(time: number): void {
		const way = (PACE * time) % SPAN;
		cloud.uVeils.value.z = WAY[0] * way;
		cloud.uVeils.value.w = WAY[1] * way;
	}

	dispose(): void {
		this.texture.dispose();
		cloud.uVeil.value = null;
	}
}
