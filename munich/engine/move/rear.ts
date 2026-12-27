// What stands in the mirrors of whatever one drives. The city is not drawn a second time for them:
// every point of a mirror looks along its own reflected ray into a plain street, and the houses of
// that street stand as far away and as high as the real ones do some metres behind.
import { Vector2, Vector4 } from 'three';
import { sky } from '../sky/uniforms';
import type { Wheels } from './drive';
import type { Space } from './space';
import { MIRROR } from './things/mirror';
import { share } from './wish';

/** How far behind the houses are measured, how often a second, and how far one looks for them. */
export const BEHIND = 14;
const [OFTEN, WIDEST] = [8, 48];
/** Where no house stands the far side is a low green edge. */
const OPEN = 5;

/** Metres to the house on one side of a place and its height; `side` is 1 on the left. */
export function houseBeside(
	space: Space,
	w: Pick<Wheels, 'x' | 'y' | 'z' | 'yaw'>,
	side: 1 | -1,
	out: Vector2
): Vector2 {
	const [sin, cos] = [Math.sin(w.yaw), Math.cos(w.yaw)];
	const [x, z] = [w.x - sin * BEHIND, w.z + cos * BEHIND];
	const [lx, lz] = [-cos * side, -sin * side];
	for (let d = 2.5; d < WIDEST; d *= 1.12) {
		if (space.free(x + lx * d, w.y + 2.6, z + lz * d, 0.15, 0.5)) continue;
		let tall = 5;
		const [u, v] = [x + lx * (d + 2.5), z + lz * (d + 2.5)];
		while (tall < 32 && !space.free(u, w.y + tall, v, 0.15, 0.5)) tall += 2.5;
		return out.set(d, tall);
	}
	return out.set(WIDEST, OPEN);
}

const found = new Vector2();

export class Rear {
	readonly uniforms = {
		/** Metres to the left and to the right house, and their heights. */
		uRear: { value: new Vector4(9, 9, 16, 16) },
		/** The light's way in the frame of the body: how much from its left, and from above. */
		uRearSun: { value: new Vector2(0, 1) },
		uRearLand: sky.uLand,
		uRearFill: sky.uFill,
		uRearBounce: sky.uBounce
	};
	private readonly aim = new Vector4(9, 9, 16, 16);
	private looked = -1;
	private last = -1;

	update(w: Wheels | null, now: number, space: Space): void {
		if (!w) return;
		const beat = Math.floor(now * OFTEN);
		if (beat !== this.looked) {
			this.looked = beat;
			// One side at a time, so that no picture has to wait for both.
			if (beat % 2 || this.last < 0) {
				houseBeside(space, w, 1, found);
				this.aim.x = found.x;
				this.aim.z = found.y;
			}
			if (!(beat % 2) || this.last < 0) {
				houseBeside(space, w, -1, found);
				this.aim.y = found.x;
				this.aim.w = found.y;
			}
		}
		const dt = now - this.last;
		this.last = now;
		this.uniforms.uRear.value.lerp(this.aim, dt > 0 && dt < 0.5 ? share(dt, 0.35) : 1);
		const l = sky.uLightDir.value;
		this.uniforms.uRearSun.value.set(-l.x * Math.cos(w.yaw) - l.z * Math.sin(w.yaw), l.y);
	}
}

export const REAR_HEAD = /* glsl */ `
uniform vec4 uRear;
uniform vec2 uRearSun;
uniform vec3 uRearLand, uRearFill, uRearBounce;
float rearDice(vec2 p) {
	p = fract(p * vec2(0.1031, 0.1130));
	p += dot(p, p.yx + 33.33);
	return fract((p.x + p.y) * p.x * 7.13);
}
/** Into the street behind, from a place on the body along a ray: left, up, ahead. */
vec3 rearView(vec3 from, vec3 r) {
	bool left = r.x > 0.0;
	float d = left ? uRear.x : uRear.y, tall = left ? uRear.z : uRear.w, over = left ? uRear.w : uRear.z;
	float side = d / max(abs(r.x), 1e-4);
	float down = r.y < 0.0 ? from.y / -r.y : 1e5;
	vec3 shade = uRearFill * 0.42 + uRearBounce * 0.35;
	vec3 sun = max(uRearLand - uRearFill, 0.0) / max(uRearSun.y, 0.12);
	vec3 air = uRearFill * mix(1.35, 0.8, clamp(r.y * 2.0, 0.0, 1.0));
	float far = min(side, down);
	vec3 at = from + r * far;
	vec3 seen;
	if (down < side) {
		// The road: worn dark lanes, a dashed line, paler paving towards the houses.
		float paved = smoothstep(0.55, 0.62, abs(at.x) / d);
		float worn = rearDice(floor(at.xz * 3.0)) * 0.012;
		float line = step(abs(at.x - 1.9), 0.07) * step(fract(at.z / 9.0), 0.4);
		vec3 own = mix(vec3(0.06 + worn), vec3(0.2, 0.19, 0.18) + worn, paved) + line * 0.4;
		float by = uRearSun.x > 0.0 ? uRear.x - at.x : uRear.y + at.x;
		float roof = uRearSun.x > 0.0 ? uRear.z : uRear.w;
		float lit = step(roof * abs(uRearSun.x) / max(uRearSun.y, 0.05), by);
		seen = own * (shade * 1.5 + sun * uRearSun.y * lit);
	} else if (at.y < tall) {
		// Houses of fourteen metres, each in its own plaster, storeys of windows, shops below.
		float house = floor(at.z / 14.0) + (left ? 0.0 : 57.0);
		float tint = rearDice(vec2(house, 3.0));
		vec3 own = tint < 0.3 ? vec3(0.62, 0.55, 0.4) : tint < 0.55 ? vec3(0.6, 0.58, 0.54)
			: tint < 0.8 ? vec3(0.55, 0.44, 0.33) : vec3(0.42, 0.44, 0.45);
		own *= 0.85 + 0.3 * rearDice(vec2(house, 8.0));
		vec2 cell = vec2(at.z / 2.4, at.y / 3.5), in_ = abs(fract(cell) - 0.5);
		float fine = max(fwidth(cell.x), fwidth(cell.y));
		float window = smoothstep(0.27, 0.23, in_.x) * smoothstep(0.32, 0.28, in_.y);
		window = mix(window, 0.24, clamp(fine * 1.6 - 0.3, 0.0, 1.0));
		if (tall < ${OPEN}.5) { own = vec3(0.05, 0.08, 0.03); window = 0.0; }
		float to = left ? -uRearSun.x : uRearSun.x;
		float edge = over - (uRear.x + uRear.y) * uRearSun.y / max(to, 1e-3);
		vec3 light = shade + sun * max(to, 0.0) * smoothstep(edge - 0.3, edge + 0.3, at.y);
		seen = mix(own, vec3(0.05), window) * light;
		float home = step(0.62, rearDice(floor(cell) + house));
		seen += window * home * vec3(1.0, 0.7, 0.38) * uNight * uLamps * 0.1;
	} else seen = air;
	return mix(seen, air, 1.0 - exp(-far / 700.0)) * 0.86;
}
`;

/** Written where the light of a face is summed up. */
export const REAR_LOOK = /* glsl */ `
if (stuff == ${MIRROR}) {
	vec3 see = normalize(vSeen);
	vec3 n = normalize(cross(dFdx(vBody), dFdy(vBody)));
	n = faceforward(n, see, n);
	// The glass bulges a little towards its rim.
	vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), n));
	n = normalize(n + across * vPaper.x + cross(n, across) * vPaper.y);
	outgoingLight = rearView(vBody, reflect(see, n));
}
#include <opaque_fragment>
`;
