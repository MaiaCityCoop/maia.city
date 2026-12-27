// What leaves the water: drops thrown up at the crest and along the walls, tufts of spray that
// fray the edge of the white water, and a low mist. Each one is born, flies and is gone again as a
// function of the second alone, so a film shows the same drop twice. One draw call for all.
import {
	BufferAttribute,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	NormalBlending,
	ShaderMaterial,
	Sphere,
	Vector2,
	Vector3,
	type WebGLRenderer
} from 'three';
import type { Frame } from '../../part';
import { sky } from '../../sky/uniforms';
import { shared } from '../../surface';
import { SURFACE_GLSL, WAVE, ZERO } from '../plan';
import { FLOW_GLSL } from './flow.glsl';
import type { WaterUniforms } from './material';
import { yearOf } from './year';

export const COUNT = { drops: 3600, tufts: 640, mist: 34 } as const;
export const FALL = 9.81;
/** Highest point a drop reaches over the water it left, metres; most stay low, few go high. */
export const hopOf = (luck: number): number => 0.12 + 0.88 * luck ** 3.2;
/** Seconds from the water up and back. */
export const flightOf = (hop: number): number => 2 * Math.sqrt((2 * hop) / FALL);

const VERTEX = /* glsl */ `
attribute vec4 seed;
attribute float kind;
uniform float uTime, uCold;
uniform vec2 uScreen;
uniform vec3 uDrift;
varying vec2 vSide;
varying vec3 vShow;
varying vec2 vPick;
${SURFACE_GLSL}
${FLOW_GLSL}
vec4 dice(vec2 p) {
	vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
	q += dot(q, q.wzxy + 33.33);
	return fract((q.xxyz + q.yzzw) * q.zywx);
}
/** A place on the water given by metres behind the crest and across the stream. */
vec2 streamOf(float s, float v) { return vec2(uCrest.x + v * (uCrest.y + v * uCrest.z) + s, v); }
vec3 onWater(vec2 p) {
	vec2 at = vec2(${WAVE.at[0].toFixed(3)}, ${WAVE.at[1].toFixed(3)}) + toCity(p);
	vec4 here = eisbachSurface(at);
	float s = behindCrest(p);
	return vec3(at.x, here.x + liftAt(p, s, foamHere(p, s, here.y), here.w), at.y);
}
/** Where white water breaks: at the edge of the break, on the heap, at the deck and the walls. */
void born(vec4 a, vec4 b, out vec2 p, out vec3 go) {
	float along = b.x * b.x;
	if (a.x < 0.42 * max(uStand.x, 0.15)) {
		float v = mix(2.6, 6.1, b.y);
		p = streamOf(mix(-0.9, -3.4 * uStand.x, smoothstep(2.4, 5.2, v)) + 0.1 + 2.6 * along, v);
		go = vec3(mix(-0.9, 0.7, a.y), 0.0, mix(-0.7, 0.7, a.z));
	} else if (a.x < 0.66) {
		p = streamOf(1.3 + 4.2 * along, mix(-4.8, 5.4, b.y));
		go = vec3(mix(-0.5, 1.5, a.y), 0.0, mix(-0.6, 0.6, a.z));
	} else if (a.x < 0.8) {
		p = streamOf(mix(-0.7, 2.0, b.x), mix(-6.0, -4.0, b.y));
		go = vec3(mix(-0.6, 0.9, a.y), 0.0, mix(-0.3, 1.0, a.z));
	} else {
		float z = mix(-676.0, -696.0, b.x);
		vec2 wall = eisbachWalls(z);
		vec2 at = a.x < 0.93 ? vec2(wall.y - 0.05 - 0.25 * b.y, z) : vec2(wall.x + 0.05 + 0.25 * b.y, z);
		p = toStream(at);
		go = vec3(mix(0.0, 1.4, a.y), 0.0, (a.x < 0.93 ? -1.0 : 1.0) * a.z * 0.9);
	}
}
void main() {
	bool drop = kind < 0.5, tuft = kind > 0.5 && kind < 1.5;
	float hop = drop ? 0.12 + 0.88 * pow(seed.x, 3.2) : 0.04 + 0.16 * seed.x;
	float rise = sqrt(2.0 * ${FALL.toFixed(2)} * hop);
	float life = drop ? 2.0 * rise / ${FALL.toFixed(2)} * 1.06 : tuft ? 0.34 + 0.3 * seed.x : 4.0 + 3.0 * seed.x;
	// Between two flights it rests a while, or the spray would be the same all the time.
	float beat = uTime / (life * (drop ? 1.5 : 1.0)) + seed.y * 17.0;
	float turn = floor(beat), age = (beat - turn) * life * (drop ? 1.5 : 1.0);
	vec2 own = vec2(seed.z * 511.0 + kind * 37.0, seed.w * 733.0) + mod(turn, 512.0) * vec2(1.37, 3.11);
	vec4 a = dice(own), b = dice(own + 17.31);
	vec2 p;
	vec3 go;
	born(a, b, p, go);
	vec3 at = onWater(p);
	vec3 way = vec3(toCity(go.xz), rise).xzy;
	float share = age / life, wide, tall, show;
	vec3 off, along;
	if (drop) {
		off = way * age + vec3(0.0, -0.5 * ${FALL.toFixed(2)} * age * age, 0.0);
		along = way + vec3(0.0, -${FALL.toFixed(2)} * age, 0.0);
		wide = 0.002 + 0.005 * b.w * b.w;
		// What a shutter of a 160th of a second makes of a drop that flies.
		tall = wide + length(along) * 0.0032;
		show = age < life ? 0.85 : 0.0;
	} else if (tuft) {
		off = way * age * 0.8 + vec3(0.0, -0.32 * ${FALL.toFixed(2)} * age * age, 0.0);
		along = vec3(0.0, 1.0, 0.0);
		wide = (0.05 + 0.1 * b.w) * (0.6 + 0.8 * share);
		tall = wide * (0.7 + 0.5 * b.z);
		show = 0.95 * smoothstep(0.0, 0.2, share) * (1.0 - smoothstep(0.45, 1.0, share));
	} else {
		off = uDrift * age + vec3(0.0, 0.12 + 0.1 * age, 0.0) + vec3(toCity(vec2(0.9 * age, 0.0)), 0.0).xzy;
		along = vec3(0.0, 1.0, 0.0);
		wide = 0.9 + 0.8 * b.w + 0.3 * share;
		tall = wide * 0.45;
		show = (0.02 + 0.115 * uCold) * sin(share * 3.14159);
	}
	vec3 world = vec3(at.x, ${ZERO.toFixed(3)} + at.y, at.z) + off;
	vec3 toEye = cameraPosition - world;
	float away = length(toEye);
	float pixel = away * 2.0 / (projectionMatrix[1][1] * uScreen.y);
	// Thinner than a pixel: keep the pixel and take its strength.
	float least = drop ? pixel * 0.6 : 0.0;
	show *= min(wide / max(wide, least), 1.0);
	wide = max(wide, least);
	tall = max(tall, least);
	vec3 across = normalize(cross(along, toEye));
	along = normalize(drop ? along : cross(toEye, across));
	world += across * position.x * wide + along * position.y * tall;
	// From close by a tuft is a cloud of cotton and a drop a grain of rice: glass is what they are.
	show *= drop ? mix(0.3, 1.0, smoothstep(2.0, 8.0, away)) : smoothstep(3.0, 8.0, away);
	show *= smoothstep(0.25, 0.9, away) * (1.0 - smoothstep(45.0, 80.0, away));
	vSide = position.xy;
	vPick = position.xy * (tuft ? 0.045 : 0.09) + a.zw;
	vShow = vec3(show, kind, away);
	gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vSide;
varying vec3 vShow;
varying vec2 vPick;
uniform sampler2D tMatter;
uniform vec3 uLand;
uniform float uLit, uNight;
void main() {
	float r = dot(vSide, vSide);
	float show = vShow.x;
	// White as the foam it comes from: sky and sun mixed, hardly any blue.
	vec3 light = mix(vec3(dot(uLand, vec3(0.2126, 0.7152, 0.0722))), uLand, 0.35) * uLit;
	// At night the street's lamps are nearly all it has, and darker than the foam it must not be.
	light += vec3(0.05, 0.033, 0.017) * uNight;
	if (vShow.y < 0.5) show *= 1.0 - smoothstep(0.35, 1.0, r);
	else {
		vec4 matter = texture2D(tMatter, vPick);
		if (vShow.y < 1.5) {
			float thin = 0.25 + 0.7 * r;
			show *= smoothstep(thin, thin + 0.55, matter.g * 0.7 + matter.b * 0.45) * (1.0 - smoothstep(0.6, 1.0, r));
			show *= 1.0 - 0.85 * uNight;
			light *= 0.72 + 0.35 * matter.r + 0.12 * vSide.y;
		} else show *= (1.0 - smoothstep(0.1, 1.0, r)) * (0.4 + 1.2 * matter.a);
	}
	if (show < 0.004) discard;
	gl_FragColor = vec4(light, show);
}`;

function quads(): InstancedBufferGeometry {
	const g = new InstancedBufferGeometry();
	g.setAttribute(
		'position',
		new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)
	);
	g.setIndex([0, 1, 2, 0, 2, 3]);
	const all = COUNT.drops + COUNT.tufts + COUNT.mist;
	const [seed, kind] = [new Float32Array(all * 4), new Float32Array(all)];
	const dice = (n: number) => {
		const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
		return v - Math.floor(v);
	};
	for (let i = 0; i < all; i++) {
		// Mist first: drops and tufts stand in front of it.
		kind[i] = i < COUNT.mist ? 2 : i < COUNT.mist + COUNT.tufts ? 1 : 0;
		for (let k = 0; k < 4; k++) seed[i * 4 + k] = dice(i * 4 + k);
	}
	g.setAttribute('seed', new InstancedBufferAttribute(seed, 4));
	g.setAttribute('kind', new InstancedBufferAttribute(kind, 1));
	g.instanceCount = all;
	g.boundingSphere = new Sphere(new Vector3(WAVE.at[0], ZERO, WAVE.at[1] - 5), 17);
	return g;
}

export class Spray {
	readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
	private readonly drift = new Vector3();

	constructor(
		water: WaterUniforms,
		private readonly renderer: WebGLRenderer
	) {
		const material = new ShaderMaterial({
			uniforms: {
				...water,
				uTime: shared.uTime,
				uNight: shared.uNight,
				uLand: sky.uLand,
				uScreen: { value: new Vector2(1, 1) },
				uDrift: { value: this.drift },
				uLit: { value: 1 },
				uCold: { value: 0 }
			},
			...{ vertexShader: VERTEX, fragmentShader: FRAGMENT },
			...{ transparent: true, depthWrite: false, blending: NormalBlending, toneMapped: false }
		});
		this.mesh = new Mesh(quads(), material);
		this.mesh.name = 'spray';
	}

	update({ air, sun }: Frame): void {
		const u = this.mesh.material.uniforms;
		this.renderer.getDrawingBufferSize(u.uScreen!.value as Vector2);
		this.drift.set(air.windTo[0], 0, air.windTo[1]).multiplyScalar(0.06 * air.wind);
		// The sun seldom gets down here, and nothing tells the spray whether it flies in the shade.
		u.uLit!.value = 1.25 * yearOf(air).reaches * (0.55 + 0.45 * air.cover);
		// The stream is warmer than a winter's night, and smokes.
		const cold = air.season === 'winter' ? 1 : air.season === 'summer' ? 0 : 0.35;
		const low = Math.min(Math.max((25 - sun.altitude) / 30, 0.15), 1);
		u.uCold!.value = cold * low * (1 - air.rain);
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
