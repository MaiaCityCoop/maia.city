// Rain and snow through the lens. They leave no mark in the depth picture, so whatever blurs or
// sweeps the picture by depth would take them for a piece of the house behind them and rub them out.
// The sky therefore hands them over while a lens is open, and they are drawn after those steps: each
// drop as soft as its own distance makes it, and as long as it went over the film.
import { Vector3, Vector4 } from 'three';
import type { Texture, WebGLRenderer } from 'three';
import type { Frame } from '../part';

/** What stands in the shader of the drops; at rest all of it changes nothing. */
export const falls = {
	/** Metres to what is sharp, the blur of a far point and the widest one, in picture heights. */
	uOpen: { value: new Vector3(1, 0, 0) },
	/** Metres the camera went while the shutter was open. */
	uCarried: { value: new Vector3() },
	/** The mean light in each small square of the picture, and how much of it a drop takes in. */
	tShines: { value: null as Texture | null },
	uShines: { value: 0 },
	/** Where a second, denser box of drops hangs, from the eye, and how much of it is seen. */
	uAround: { value: new Vector4() }
};

/**
 * How much brighter than what stands around it a drop is. Rain that only shows the grey it falls
 * before cannot be seen, which is why film crews put a lamp behind it; this is that lamp. A number
 * chosen by eye and count, not physics.
 */
export const BEHIND = 3;
/** The box hangs around what is in focus, up to here; farther off a drop is less than a pixel. */
const REACH = 8;

/** Turns the dense box to what is in focus; false where it would not show, as before a pane. */
export function around(metres: number, ahead: Vector3): boolean {
	const much = Math.min(Math.max(metres - 1, 0), 1);
	const { x, y, z } = ahead.setLength(Math.min(metres, REACH));
	falls.uAround.value.set(x, y, z, much);
	return much > 0;
}

/** For the vertex shader, before main. */
export const FALLS = /* glsl */ `
uniform vec3 uOpen, uCarried;
uniform sampler2D tShines;
uniform float uShines;
uniform vec4 uAround;
varying vec3 vLit;
varying float vSoft;
void filmed(vec3 off, bool snow, inout vec3 along, inout vec3 across,
	inout float wide, inout float tall, inout float show) {
	float away = length(off), high = 2.0 * away / projectionMatrix[1][1];
	vec3 to = off / away;
	vLit = vec3(0.0);
	vSoft = 0.0;
	if (dot(uCarried, uCarried) > 0.0) {
		// What the camera went, the drop goes the other way over the film; from a tram it slants.
		vec3 went = (snow ? vec3(0.0) : along * tall) - uCarried * 0.5;
		went -= to * dot(went, to);
		float far = length(went), reach = far + (snow ? tall : 0.0);
		if (far > 1e-4) {
			along = went / far;
			across = normalize(cross(along, to));
			show *= min(tall / reach, 1.0);
			tall = max(reach, wide);
		}
	}
	float soft = min(uOpen.y * abs(1.0 - uOpen.x / away), uOpen.z) * high;
	show *= wide / (wide + soft) * tall / (tall + soft);
	vSoft = soft / (wide + soft);
	wide += soft;
	tall += soft;
	if (uShines <= 0.0) return;
	// A drop gathers the light of all that stands around it, the nearest most: beside a lamp it burns.
	vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * off, 1.0);
	vec2 here = at.xy / at.w * 0.5 + 0.5;
	for (int i = 0; i < 16; i++) {
		float r = (float(i) + 0.5) * 0.02, a = float(i) * 2.3999632;
		vec2 look = here + vec2(cos(a) * projectionMatrix[0][0] / projectionMatrix[1][1], sin(a)) * r;
		vLit += textureLod(tShines, look, 0.0).rgb * uShines / 16.0;
	}
}`;
/** For the fragment shader. */
export const LIT = 'varying vec3 vLit;\nvarying float vSoft;';

/** Rain or snow, as the sky draws them. */
type Falling = { draw(renderer: WebGLRenderer, frame: Frame, depth: Texture): void };

let waits: Falling | null = null;
let takes = () => false;

/** The lens says here whether it blurs or sweeps the frame that is being drawn. */
export function awaits(asked: () => boolean): void {
	takes = asked;
}

/** The sky asks this before it draws rain or snow; true: the lens draws them later in this frame. */
export function later(falling: Falling): boolean {
	waits = takes() ? falling : null;
	return waits !== null;
}

/** Whatever was handed over in this frame, once. */
export function handed(): Falling | null {
	const falling = waits;
	waits = null;
	return falling;
}
