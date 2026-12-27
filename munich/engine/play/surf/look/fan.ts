// The white fan off the rail and the wake behind a board. Every drop is born at some second at the
// place where the board was then, flies its arc and is gone: a function of the second, asked from
// whoever rides. Whoever falls in throws up a crown of water. The board's last second and a half stand in a small table, written anew in every
// frame, so no drop has to remember anything.
import {
	BufferAttribute,
	DataTexture,
	FloatType,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	NearestFilter,
	RGBAFormat,
	ShaderMaterial,
	Vector2,
	type WebGLRenderer
} from 'three';
import { sky } from '../../../sky/uniforms';
import { shared } from '../../../surface';
import { SURFACE_GLSL, ZERO } from '../../../eisbach/plan';
import { newRiding, type Riding } from '../ride/path';
import { chance } from '../scene/dice';

/** Moments of the past the table holds, how far apart, and how much of what flies. */
export const PAST = 48;
export const EVERY = 1 / 32;
const DROPS = 2600;
const FLECKS = 260;
const PUFFS = 340;

const VERTEX = /* glsl */ `
in vec4 seed;
in float kind;
uniform float uTime, uSince;
uniform vec2 uScreen;
uniform highp sampler2D uPast;
out vec2 vSide;
out vec3 vShow;
${SURFACE_GLSL}
vec4 dice(vec2 p) {
	vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
	q += dot(q, q.wzxy + 33.33);
	return fract((q.xxyz + q.yzzw) * q.zywx);
}
/** Place and heading of the board so many seconds ago; below, how hard its rail cuts. */
vec4 past(float ago, int line) {
	// The first column is now, the second the last full beat, then one for every beat before.
	float beats = ago / ${EVERY.toFixed(6)};
	float at = beats < uSince ? beats / max(uSince, 1e-4) : min(1.0 + beats - uSince, ${(PAST - 1.01).toFixed(2)});
	ivec2 cell = ivec2(int(at), line);
	return mix(texelFetch(uPast, cell, 0), texelFetch(uPast, cell + ivec2(1, 0), 0), fract(at));
}
void main() {
	bool fleck = kind > 0.5 && kind < 1.5, puff = kind > 1.5;
	float life = fleck ? 0.9 + 0.5 * seed.x : (puff ? 0.22 + 0.3 * seed.x : 0.28 + 0.62 * seed.x * seed.x);
	float beat = uTime / life + seed.y * 13.0;
	float turn = floor(beat), age = (beat - turn) * life;
	vec4 a = dice(vec2(seed.z * 511.0, seed.w * 733.0) + mod(turn, 512.0) * vec2(1.37, 3.11));
	vec4 b = dice(vec2(seed.w * 377.0, seed.x * 911.0) + mod(turn, 512.0) * vec2(2.17, 0.73));
	vec4 place = past(age, 0), cut = past(age, 1);
	vec2 nose = vec2(sin(place.w), -cos(place.w)), right = vec2(cos(place.w), sin(place.w));
	float side = sign(cut.x), hard = abs(cut.x);
	vec3 at, way;
	float wide, tall, show;
	if (fleck) {
		// Foam that lies behind the tail and runs off with the water.
		vec2 p = place.xz - nose * (0.72 + 0.1 * a.x) + right * (a.y - 0.5) * 0.3;
		p += vec2(0.0, -1.0) * age * (1.9 + 1.3 * a.z) + right * side * age * hard * 0.8 * a.w;
		vec4 here = eisbachSurface(p);
		at = vec3(p.x, ${ZERO.toFixed(3)} + here.x + 0.02, p.y);
		way = vec3(nose.x, 0.0, nose.y);
		wide = 0.03 + 0.07 * a.x + 0.07 * age;
		tall = wide * (0.5 + 0.5 * b.x);
		p += cut.z * (a.wx - 0.5) * 1.6 * (0.6 + age);
		show = cut.y * (0.25 + 0.75 * min(hard * 1.5, 1.0)) * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.45, 1.0, age / life));
	} else {
		// Off the rail that cuts, from under the front foot to the tail, most of it from the tail.
		float along = mix(0.32, -0.8, sqrt(a.x));
		vec3 from = vec3(place.x, place.y, place.z);
		from.xz += nose * along + right * side * (0.2 - 0.09 * smoothstep(-0.4, -0.8, along));
		float speed = (1.1 + 3.4 * a.y * a.y) * (0.35 + 0.75 * hard);
		float rise = mix(0.35, 1.15, b.y * b.y) * (0.5 + 0.6 * hard);
		vec3 go = vec3((right * side * (0.8 + 0.3 * b.z) - nose * (0.25 + 0.9 * b.w)).x, rise, 0.0);
		go.z = (right * side * (0.8 + 0.3 * b.z) - nose * (0.25 + 0.9 * b.w)).y;
		way = go * speed + vec3(0.0, 0.25, -0.6);
		if (cut.z > 0.5) {
			// A body goes in: a ring of water stands up around it, highest where it is thinnest.
			float around = 6.2832 * a.x, high = b.y * b.y;
			vec3 ring = vec3(cos(around), 0.0, sin(around));
			from = place.xyz + ring * (0.15 + 0.3 * b.z);
			way = ring * mix(1.7, 0.5, high) * (0.6 + 0.6 * a.y) + vec3(0.0, mix(0.9, 4.1, high) * (0.7 + 0.3 * b.w), -0.9);
		}
		// Air stops small drops soon; they hang and drift, big ones fall.
		float light = puff ? 1.0 : 1.0 - a.z * a.z, held = (1.0 - exp(-age * (1.0 + 4.0 * light))) / (1.0 + 4.0 * light);
		at = from + vec3(way.x, 0.0, way.z) * held;
		at.y += way.y * held - 4.9 * age * age * mix(1.0, 0.6, light);
		way.y -= 9.8 * age;
		// Drops are millimetres wide and drawn out by a shutter of a hundred and sixtieth.
		wide = puff ? (0.02 + 0.05 * a.z) * (1.0 + 4.0 * age) : mix(0.0011, 0.0042, a.z * a.z * a.z);
		tall = puff ? wide * (1.2 + 0.25 * length(way)) : wide + length(way) * 0.0031;
		show = cut.y * step(a.w, 0.12 + 1.15 * hard) * (1.0 - smoothstep(puff ? 0.25 : 0.7, 1.0, age / life));
		if (puff) show *= 0.62 * smoothstep(0.0, 0.03, age);
		if (at.y < ${ZERO.toFixed(3)} + eisbachSurface(at.xz).x - 0.03) show = 0.0;
	}
	vec3 toEye = cameraPosition - at;
	float away = length(toEye);
	float pixel = away * 2.0 / (projectionMatrix[1][1] * uScreen.y);
	float least = pixel * 0.6;
	show *= min(wide / max(wide, least), 1.0) * smoothstep(0.12, 0.4, away);
	wide = max(wide, least);
	tall = max(tall, least);
	vec3 across, up;
	if (fleck) {
		across = vec3(way.z, 0.0, -way.x);
		up = way;
	} else {
		across = normalize(cross(way, toEye));
		up = normalize(way);
	}
	at += across * position.x * wide + up * position.y * tall;
	vSide = position.xy;
	vShow = vec3(show, kind, a.x * 40.0);
	gl_Position = show < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
const FRAGMENT = /* glsl */ `
in vec2 vSide;
in vec3 vShow;
uniform vec3 uLand;
void main() {
	float r = dot(vSide, vSide);
	float show = vShow.x * (1.0 - smoothstep(0.3, 1.0, r));
	if (vShow.y > 0.5) {
		vec2 q = vSide * 3.0 + vShow.z;
		float torn = sin(q.x * 2.3 + sin(q.y * 1.9)) * sin(q.y * 2.7 + sin(q.x * 1.3));
		show *= vShow.y > 1.5 ? smoothstep(-0.7, 0.9, torn) : smoothstep(-0.3, 0.5, torn - r * 0.6);
	}
	if (show < 0.004) discard;
	gl_FragColor = vec4(uLand * (0.95 + 0.1 * vSide.y), show);
}`;

const drops = (): InstancedBufferGeometry => {
	const g = new InstancedBufferGeometry();
	const corners = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
	g.setAttribute('position', new BufferAttribute(corners, 3));
	g.setIndex([0, 1, 2, 0, 2, 3]);
	const all = DROPS + FLECKS + PUFFS;
	const [seed, kind] = [new Float32Array(all * 4), new Float32Array(all)];
	for (let i = 0; i < all; i++) {
		kind[i] = i < FLECKS ? 1 : i < FLECKS + PUFFS ? 2 : 0;
		for (let k = 0; k < 4; k++) seed[i * 4 + k] = chance(i * 4 + k, 77);
	}
	g.setAttribute('seed', new InstancedBufferAttribute(seed, 4));
	g.setAttribute('kind', new InstancedBufferAttribute(kind, 1));
	g.instanceCount = all;
	return g;
};

/** What there is to throw water at a second: nothing, a board, or somebody falling in. */
export const [NOTHING, RIDES, FALLS] = [0, 1, 2] as const;
/** Answers where the board, or the body, was at a second. */
export type Rode = (time: number, out: Riding) => 0 | 1 | 2;

export class Fan {
	readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
	private readonly data = new Float32Array(PAST * 2 * 4);
	private readonly beats = new Float64Array(PAST * 8);
	private readonly keys = new Float64Array(PAST).fill(Number.NaN);
	private readonly riding = newRiding();
	private readonly past = new DataTexture(this.data, PAST, 2, RGBAFormat, FloatType);

	constructor(private readonly renderer?: WebGLRenderer) {
		this.past.minFilter = this.past.magFilter = NearestFilter;
		const material = new ShaderMaterial({
			uniforms: {
				uTime: shared.uTime,
				uSince: { value: 0 },
				uLand: sky.uLand,
				uPast: { value: this.past },
				uScreen: { value: new Vector2(1, 1) }
			},
			...{ vertexShader: VERTEX, fragmentShader: FRAGMENT },
			...{ transparent: true, depthWrite: false, toneMapped: false }
		});
		this.mesh = new Mesh(drops(), material);
		this.mesh.name = 'surf-spray';
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 6;
	}

	/** `rode` is asked once for every beat, and the answer kept for as long as it is in the table. */
	update(time: number, rode: Rode): void {
		const { data, beats, keys } = this;
		const now = Math.floor(time / EVERY);
		let any = this.ask(time, rode, 0);
		for (let i = 1; i < PAST; i++) {
			const beat = now - i + 1;
			const slot = ((beat % PAST) + PAST) % PAST;
			if (keys[slot] !== beat) {
				keys[slot] = beat;
				this.ask(beat * EVERY, rode, i);
				for (let k = 0; k < 4; k++) {
					beats[slot * 8 + k] = data[i * 4 + k]!;
					beats[slot * 8 + 4 + k] = data[(PAST + i) * 4 + k]!;
				}
			}
			for (let k = 0; k < 4; k++) {
				data[i * 4 + k] = beats[slot * 8 + k]!;
				data[(PAST + i) * 4 + k] = beats[slot * 8 + 4 + k]!;
			}
			any ||= data[(PAST + i) * 4 + 1]! > 0;
		}
		this.mesh.visible = any;
		if (!any) return;
		const { uniforms } = this.mesh.material;
		uniforms.uSince!.value = time / EVERY - now;
		this.past.needsUpdate = true;
		this.renderer?.getDrawingBufferSize(uniforms.uScreen!.value);
	}
	private ask(time: number, rode: Rode, column: number): boolean {
		const { data, riding: r } = this;
		const on = rode(time, r);
		const [p, q] = [column * 4, (PAST + column) * 4];
		data[p] = r.x;
		data[p + 1] = r.y;
		data[p + 2] = r.z;
		data[p + 3] = r.yaw;
		// The rail that cuts is on the side the board leans to.
		const cut = Math.abs(r.roll) * 1.5 + Math.abs(r.turning) * 0.11;
		data[q] = (r.roll < 0 ? -1 : 1) * Math.min(Math.max(cut - 0.1, 0.02), 1);
		data[q + 1] = on ? 1 : 0;
		data[q + 2] = on === FALLS ? 1 : 0;
		if (on === FALLS) data[q] = 1;
		return on !== NOTHING;
	}
	/** What was kept is no longer true: another crowd, another rider. */
	forget(): void {
		this.keys.fill(Number.NaN);
	}
	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
		this.past.dispose();
	}
}
