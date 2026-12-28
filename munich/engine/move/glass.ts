// The panes one looks through from a seat. Clean glass cannot be seen, so this draws what can: a
// thin film of dust that lights up against a low sun, the streaks of old rain, the drops of today,
// and by night the lamps of the ceiling, which hang in the window over the dark street.
import {
	AddEquation,
	CustomBlending,
	DoubleSide,
	Group,
	type Matrix4,
	Mesh,
	OneFactor,
	OneMinusSrcAlphaFactor,
	PlaneGeometry,
	ShaderMaterial,
	Vector4
} from 'three';
import type { Air } from '../part';
import { sky } from '../sky/uniforms';
import { share } from './wish';

const VERTEX = /* glsl */ `
varying vec2 vPane;
varying vec3 vWay, vRight, vUp, vOut;
void main() {
	vec4 at = modelMatrix * vec4(position, 1.0);
	vec3 across = modelMatrix[0].xyz, up = modelMatrix[1].xyz;
	vPane = (uv - vec2(0.5, 0.0)) * vec2(length(across), length(up));
	vRight = normalize(across);
	vUp = normalize(up);
	vOut = normalize(cross(vRight, vUp));
	vWay = at.xyz - cameraPosition;
	gl_Position = projectionMatrix * viewMatrix * at;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vPane;
varying vec3 vWay, vRight, vUp, vOut;
uniform vec3 uLightDir, uLow, uFill, uGrey, uLand;
uniform float uNight, uRain, uSunny, uClock, uPace, uWipes;
/** The ceiling over the pane's foot, half the room's length, where the lamps hang across, lit. */
uniform vec4 uRoom;
float rand(vec2 p) {
	p = fract(p * vec2(0.1031, 0.1130));
	p += dot(p, p.yx + 33.33);
	return fract((p.x + p.y) * p.x * 7.13);
}
float soft(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(rand(i), rand(i + vec2(1, 0)), f.x), mix(rand(i + vec2(0, 1)), rand(i + 1.0), f.x), f.y);
}
/** Drops on the outside: how much of one is here, and how high in it this place lies. */
vec2 drops(vec2 p, float size, float many) {
	vec2 cell = floor(p / size), at = fract(p / size) - 0.5;
	float own = rand(cell + 7.0);
	if (own > many) return vec2(0.0);
	vec2 off = (vec2(rand(cell + 3.0), rand(cell + 11.0)) - 0.5) * 0.5;
	float r = 0.08 + 0.2 * rand(cell + 19.0);
	vec2 d = (at - off) / (r * vec2(1.0, 1.15));
	return vec2(1.0 - smoothstep(0.7, 1.0, length(d)), d.y);
}
/** Two wipers: how far the drops have come back since the last stroke, and where a blade is. */
vec2 wiped(vec2 p) {
	const float TAKES = 1.35, WIDE = 1.75;
	vec2 best = vec2(1.0, 0.0);
	float now = fract(uClock / TAKES);
	float blade = (0.5 - 0.5 * cos(now * 6.2832)) * WIDE + 0.05;
	for (int i = 0; i < 2; i++) {
		vec2 d = p - vec2(i == 0 ? -0.62 : 0.02, -0.03);
		float r = length(d), a = atan(d.y, d.x) - 0.05;
		if (r < 0.08 || r > 0.66) continue;
		best.y = max(best.y, smoothstep(0.009, 0.005, abs(a + 0.05 - blade) * r) * step(0.14, r));
		if (a < 0.0 || a > WIDE) continue;
		float there = acos(1.0 - 2.0 * a / WIDE) / 6.2832;
		float since = min(fract(now - there), fract(now + there)) * TAKES;
		best.x = min(best.x, smoothstep(0.05, 1.6, since));
	}
	return best;
}
void main() {
	vec3 way = normalize(vWay);
	vec3 n = dot(vOut, way) > 0.0 ? vOut : -vOut;
	float flat_ = dot(n, way);
	float mirror = 0.04 + 0.96 * pow(1.0 - flat_, 5.0);
	mirror = 2.0 * mirror / (1.0 + mirror);

	// Rain runs down and leaves its dust behind, most of it near the frame below.
	float streaks = soft(vec2(vPane.x * 70.0, vPane.y * 2.6)) * soft(vec2(vPane.x * 9.0 + 4.0, vPane.y * 1.1));
	float smears = soft(vPane * vec2(3.1, 4.3) + 9.0);
	float dust = 0.006 + 0.03 * streaks * streaks + 0.012 * smears * smears;
	dust += 0.02 * smoothstep(0.16, 0.0, vPane.y) * (0.4 + smears);
	dust *= mix(1.0, 0.5, uRain) / max(flat_, 0.25);

	// Dust throws the sun's light mostly straight on, so it glares around the sun and is dim aside.
	float at = max(dot(way, uLightDir), 0.0);
	float ahead = 0.1 + 0.8 * pow(at, 7.0) + 6.0 * pow(at, 90.0);
	float lit = smoothstep(0.0, 0.25, dot(n, uLightDir)) * uSunny;
	vec3 light = uLow * ahead * lit * 0.32 + uFill * 0.7 + uLand * 0.12;
	vec3 colour = light * dust;
	float shut = 0.075 + dust * 0.6;

	// In the dark the room stands in the glass: the two rows of lamps, and a dim warm haze.
	vec3 back = reflect(way, n);
	vec3 r = vec3(dot(back, vRight), dot(back, vUp), abs(dot(back, n)));
	float rise = max(uRoom.x - vPane.y, 0.0) / max(r.y, 1e-3);
	vec2 hit = vec2(vPane.x + r.x * rise, r.z * rise);
	float blur = 0.012 + 0.012 * rise;
	float row = smoothstep(0.05 + blur, 0.05 - blur * 0.5, abs(hit.y - uRoom.z))
		+ smoothstep(0.05 + blur, 0.05 - blur * 0.5, abs(hit.y - uRoom.z - 0.9));
	row *= step(0.0, r.y) * smoothstep(uRoom.y, uRoom.y - 0.1, abs(hit.x));
	vec3 lamps = vec3(1.0, 0.9, 0.74) * (row * 2.4 + 0.05 + 0.05 * smoothstep(0.9, 0.0, vPane.y));
	colour += lamps * uRoom.w * mirror * (0.12 + 0.88 * uNight);
	shut += mirror * 0.8 * (1.0 - shut);

	if (uRain > 0.01) {
		// The wind of the ride pushes them back along the pane while they run.
		vec2 slanted = vec2(vPane.x - vPane.y * clamp(uPace * 0.07, 0.0, 1.4), vPane.y);
		vec2 dry = uWipes > 0.5 ? wiped(vPane) : vec2(1.0, 0.0);
		float many = uRain * dry.x;
		vec2 big = drops(slanted, 0.021, many * 0.55), small = drops(slanted + 5.0, 0.0085, many * 0.5);
		float lane = floor(slanted.x / 0.045);
		float fall = fract(vPane.y * 0.7 + uClock * (0.06 + 0.2 * rand(vec2(lane, 2.0))) + rand(vec2(lane, 5.0)));
		float line = abs(fract(slanted.x / 0.045) - 0.5 - 0.22 * (soft(vec2(lane, vPane.y * 14.0)) - 0.5));
		float trail = smoothstep(0.05, 0.02, line) * smoothstep(0.75, 0.0, fall) * step(rand(vec2(lane, 9.0)), many * 0.7);
		vec2 drop = big.x > small.x ? big : small;
		// A drop is a small lens: it shows the bright sky at its foot and the dark street on top.
		vec3 seen = mix(uGrey * 1.1 + uFill * 0.3, uLand * 0.18 + 0.004, smoothstep(-0.5, 0.6, drop.y));
		float much = max(drop.x * 0.62, trail * 0.3);
		seen = mix(uGrey * 0.8 + uFill * 0.2, seen, step(trail * 0.3, drop.x * 0.62));
		colour = mix(colour, seen, much);
		shut = mix(shut, 1.0, much);
		colour = mix(colour, vec3(0.004), dry.y);
		shut = mix(shut, 1.0, dry.y);
	}
	gl_FragColor = vec4(colour, shut);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

/** What the panes of a room are told. */
export type Room = {
	/** The ceiling over their foot, half the length of the room, the first row of lamps from here. */
	ceiling: number;
	half: number;
	lamps: number;
	lit: boolean;
	/** Metres a second, for the drops that the wind takes along; wipers keep a windscreen clear. */
	pace: number;
	wipes: boolean;
};

export class Glass {
	readonly object = new Group();
	private readonly panes: Mesh[] = [];
	private early = 6;
	private readonly own = {
		uNight: { value: 0 },
		uRain: { value: 0 },
		uSunny: { value: 1 },
		uPace: { value: 0 },
		uWipes: { value: 0 },
		uClock: { value: 0 },
		uRoom: { value: new Vector4(1.4, 5, 0.6, 0) }
	};
	private readonly material = new ShaderMaterial({
		uniforms: { ...sky, ...this.own },
		vertexShader: VERTEX,
		fragmentShader: FRAGMENT,
		transparent: true,
		depthWrite: false,
		side: DoubleSide,
		blending: CustomBlending,
		blendEquation: AddEquation,
		blendSrc: OneFactor,
		blendDst: OneMinusSrcAlphaFactor
	});

	constructor(count: number) {
		// Its foot is at 0 and it is one metre each way; its matrix makes it as large as the window.
		const pane = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
		for (let i = 0; i < count; i++) {
			const mesh = new Mesh(pane, this.material);
			mesh.matrixAutoUpdate = mesh.frustumCulled = mesh.visible = false;
			mesh.name = 'pane';
			this.panes.push(mesh);
			this.object.add(mesh);
		}
		this.object.matrixAutoUpdate = false;
	}

	dispose(): void {
		this.panes[0]?.geometry.dispose();
		this.material.dispose();
	}

	/** Puts pane number `i` in its place, or takes it away. */
	put(i: number, at: Matrix4 | null): void {
		const mesh = this.panes[i]!;
		// In the first pictures it is there without any size: so the graphics card has read its
		// recipe long before somebody sits down, and nobody waits at the door.
		mesh.visible = !!at || this.early > 0;
		if (!at) this.early--;
		if (!mesh.visible) return;
		if (at) mesh.matrix.copy(at);
		else mesh.matrix.makeScale(0, 0, 0);
		mesh.matrixWorldNeedsUpdate = true;
	}

	/** `sunny` tells whether the sun reaches this street just now; the glare follows softly. */
	set(room: Room, air: Air, sunny: boolean, time: number): void {
		const { uNight, uRain, uSunny, uPace, uWipes, uClock, uRoom } = this.own;
		uNight.value = air.night;
		uRain.value = air.rain;
		uPace.value = room.pace;
		uWipes.value = room.wipes ? 1 : 0;
		const dt = Math.min(Math.max(time - uClock.value, 0), 1);
		uSunny.value += ((sunny ? 1 : 0) - uSunny.value) * share(dt, 0.12);
		uClock.value = time;
		uRoom.value.set(room.ceiling, room.half, room.lamps, room.lit ? 1 : 0);
	}
}
