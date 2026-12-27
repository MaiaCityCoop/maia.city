// The light of the four masts, without a single lamp in the scene: every surface in the stadium asks
// this one function how much of it arrives. Both roofs keep it off the seats under them. By day the
// same function tells what the bright pitch throws back under the roofs.
//
//   floodlit(material)      lets a weathered material of somebody else stand in this light: players,
//                           crowd, blades of grass
import type { MeshStandardMaterial } from 'three';
import { also } from '../../lake/seehaus/skins';
import { sky } from '../../sky/uniforms';
import { CENTRE, LEVEL, TURN } from '../plan/frame';
import { MAST, MASTS, ROOFS } from '../plan/things';
import { STANDS } from '../plan/stands';
import { at } from '../plan/edge';

/** Middle of the frame of lamps. */
export const LAMP_HIGH = MAST.high - MAST.head.high / 2;

export const flood = {
	/** 0 off, 1 lit. */
	uFlood: { value: 0 },
	/** What white ground under the open sky looks like right now: the city's own number. */
	uWhiteGround: { value: sky.uLand.value }
};
/** The lamps come on with the first dusk and stay on for as long as the city's own lamps burn. */
export const floodAt = (night: number): number => {
	const t = Math.min(Math.max((night - 0.12) / 0.25, 0), 1);
	return t * t * (3 - 2 * t);
};

const f = (v: number) => v.toFixed(4);
const [C, S] = [Math.cos(TURN), Math.sin(TURN)];

/** Each roof as a box over the ground: middle, half sizes and height in the stadium's frame. */
const slabs = ROOFS.map((r) => {
	const { edge } = STANDS.find((s) => s.name === r.stand)!;
	const [a, b] = [at(edge, r.from, r.front), at(edge, r.to, r.back)];
	return {
		x: (a.x + b.x) / 2,
		z: (a.z + b.z) / 2,
		hx: Math.abs(a.x - b.x) / 2,
		hz: Math.abs(a.z - b.z) / 2,
		y: (r.low.front + r.low.back) / 2
	};
});

const mast = ({ x, z, aim }: (typeof MASTS)[number]) =>
	`floodFrom(at, n, vec3(${f(x)}, ${f(LAMP_HIGH)}, ${f(z)}), vec2(${f(aim[0])}, ${f(aim[1])}))`;

/** Brightness of the grass under all four, in the renderer's units. */
const STRONG = 4.4;
export const FLOOD_GLSL = /* glsl */ `
uniform float uFlood;
uniform vec3 uWhiteGround;
/** A place of the city in the stadium's own metres, and a direction. */
vec3 toStadium(vec3 city) {
	vec2 d = city.xz - vec2(${f(CENTRE[0])}, ${f(CENTRE[1])});
	return vec3(d.x * ${f(C)} + d.y * ${f(S)}, city.y - ${f(LEVEL)}, d.y * ${f(C)} - d.x * ${f(S)});
}
vec3 turnStadium(vec3 n) {
	return vec3(n.x * ${f(C)} + n.z * ${f(S)}, n.y, n.z * ${f(C)} - n.x * ${f(S)});
}
/** 0 where a roof stands between a place and the lamp. */
float underRoof(vec3 at, vec3 way) {
	float open_ = 1.0;
	${slabs
		.map(
			({ x, z, hx, hz, y }) => `
	if (at.y < ${f(y)}) {
		vec2 hit = at.xz + way.xz * ((${f(y)} - at.y) / max(way.y, 0.02));
		vec2 in_ = vec2(${f(hx)}, ${f(hz)}) - abs(hit - vec2(${f(x)}, ${f(z)}));
		open_ *= 1.0 - smoothstep(-0.25, 0.35, min(in_.x, in_.y));
	}`
		)
		.join('')}
	return open_;
}
float floodFrom(vec3 at, vec3 n, vec3 lamp, vec2 aim) {
	vec3 way = lamp - at;
	float far2 = dot(way, way);
	way /= sqrt(far2);
	// The frame is a wide wall of lamps: bright towards the pitch, nothing behind it.
	vec3 look = normalize(vec3(aim.x, 0.0, aim.y) - lamp);
	float cone = smoothstep(0.34, 0.86, dot(-way, look));
	float lit = max(dot(n, way), 0.0) * cone * 5200.0 / far2;
	return lit > 0.0 ? lit * underRoof(at, way) : 0.0;
}
/**
 * By day: grass in the sun and full stands across it light whatever looks at them, from below and
 * from the front; from behind only what roof and wall pass on.
 */
vec3 pitchLight(vec3 at, vec3 n) {
	vec2 to = clamp(at.xz, vec2(-52.0, -34.0), vec2(52.0, 34.0)) - at.xz;
	float far = length(to);
	float facing = dot(n.xz, to / max(far, 1.0));
	float from = (0.5 - 0.5 * n.y) * (0.5 + 0.5 * facing) + 0.16 * max(facing, 0.0);
	vec3 grass = vec3(0.2, 0.235, 0.195) * from + vec3(0.05) * (1.0 - 0.6 * n.y);
	return dot(uWhiteGround, vec3(0.2126, 0.7152, 0.0722)) * grass * exp(-far / 48.0) * smoothstep(0.0, 9.0, far + 3.0);
}
/** 1 for whatever is under one of the roofs, its lower side too; \`up\` is how much it looks up. */
float roofOver(vec3 at, float up) {
	float most = 0.0;
	float room = up > 0.5 ? -1.5 : 2.5;
	${slabs
		.map(
			({ x, z, hx, hz, y }) => `
	if (at.y < ${f(y)} + room) {
		vec2 in_ = vec2(${f(hx)}, ${f(hz)}) - abs(at.xz - vec2(${f(x)}, ${f(z)}));
		most = max(most, smoothstep(-2.0, 2.0, min(in_.x, in_.y)));
	}`
		)
		.join('')}
	return most;
}
/**
 * The city's light from below is that of streets in the sun. Under a roof one sees concrete, grass
 * and people instead: as bright, but without the yellow. \`skin_\` is what the surface throws back.
 */
vec3 stadiumShade(vec3 city, vec3 n_, vec3 got, vec3 skin_) {
	float over = roofOver(toStadium(city), n_.y);
	if (over < 0.01) return got;
	vec3 light = got / max(skin_, vec3(0.0001));
	float even = dot(light, vec3(0.2126, 0.7152, 0.0722));
	return mix(got, skin_ * even * vec3(0.97, 1.0, 1.01), 0.85 * over);
}
/** Light of the masts at a place of the city on something that looks along n (city). */
vec3 floodLight(vec3 city, vec3 n_) {
	vec3 at = toStadium(city);
	if (abs(at.x) > 150.0 || abs(at.z) > 130.0 || at.y > 60.0) return vec3(0.0);
	vec3 n = turnStadium(n_);
	vec3 day = pitchLight(at, n);
	if (uFlood < 0.004) return day;
	float direct = ${MASTS.map(mast).join('\n\t\t+ ')};
	// What the grass and the opposite stands throw back, strongest near the pitch.
	vec2 off = max(abs(at.xz) - vec2(52.0, 34.0), 0.0);
	float back = 0.11 * exp(-length(off) / 26.0) * (0.75 - 0.25 * n.y);
	return day + (direct * vec3(0.96, 1.0, 1.02) + back * vec3(0.9, 1.0, 0.82)) * ${f(STRONG / 4)} * uFlood;
}
`;

/** The one line a material needs where its lights are summed up; `vCity` is weathered()'s. */
export const FLOOD_ADD = /* glsl */ `
	{
		vec3 outward = inverseTransformDirection(normal, viewMatrix);
		vec3 lambert = BRDF_Lambert(material.diffuseColor);
		reflectedLight.indirectDiffuse = stadiumShade(vCity, outward, reflectedLight.indirectDiffuse, lambert);
		reflectedLight.indirectDiffuse += lambert * PI * floodLight(vCity, outward);
	}`;

/** Lets a weathered material of somebody else stand in the light of the masts. */
export function floodlit<M extends MeshStandardMaterial>(m: M): M {
	return also(m, 'stadium masts', (shader) => {
		Object.assign(shader.uniforms, flood);
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${FLOOD_GLSL}\nvoid main() {`)
			.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FLOOD_ADD}`);
	}) as M;
}
