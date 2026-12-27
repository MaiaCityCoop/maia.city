// Light for a scene without betraying the place: nothing is hung up that is not there. A shot may
// only turn what really shines (a window, a lamp, a tram, the moon's hour, a stroke of lightning),
// down to nothing or two stops up. Whoever draws such a light multiplies it by `dimmed()` in GLSL or
// by `dimmedAt` in TypeScript; where nobody films, both are 1.
import { Vector2, Vector4 } from 'three';
import type { Ground, Light, V3, Who } from '../../film/lens';
import type { Stroke } from '../sky/lightning';
import { numberAt } from './moving';

export const KINDS = { window: 0, lamp: 1, vehicle: 2 } as const;
export type Kind = keyof typeof KINDS;
/** Lights a shot can turn at once, and how far up one can be believed. */
const MOST = 8;
const UP = 4;

/** What stands in the shaders: a ball in the city, and for the lights in it a kind and a gain. */
export const dimming = {
	uDimmed: { value: Array.from({ length: MOST }, () => new Vector4()) },
	uDimmedTo: { value: Array.from({ length: MOST }, () => new Vector2(1, 0)) },
	uDimmedCount: { value: 0 },
	/** Metres to what is sharp, and the blur of a far point in heights of the picture. */
	uInFocus: { value: new Vector2(1, 0) }
};

/** For the head of any shader that draws lights; `kind` is one of KINDS as a float. */
export const DIMMED = /* glsl */ `
uniform vec4 uDimmed[${MOST}];
uniform vec2 uDimmedTo[${MOST}];
uniform int uDimmedCount;
float dimmed(vec3 at, float kind) {
	float much = 1.0;
	for (int i = 0; i < uDimmedCount; i++)
		if (uDimmedTo[i].y == kind && distance(at, uDimmed[i].xyz) <= uDimmed[i].w)
			much = uDimmedTo[i].x;
	return much;
}
`;
/**
 * For the shine that is drawn around a lamp (needs DIMMED's uniforms beside it): out of focus the
 * lens makes a disc of the lamp itself, and a shine over it would only fray that disc.
 */
export const BARE = /* glsl */ `
uniform vec2 uInFocus;
float bare(vec3 at) {
	float wide = uInFocus.y * abs(1.0 - uInFocus.x / distance(at, cameraPosition));
	return 1.0 - smoothstep(0.001, 0.005, wide);
}
`;

export type Ball = { x: number; y: number; z: number; within: number; much: number; kind: Kind };
export type Turned = {
	balls: Ball[];
	/** The clock hour whose moon stands in the sky, or null for the real one. */
	moon: number | null;
	/** The stroke of this second, dark between two of them; null leaves the storm to itself. */
	stroke: Stroke | null;
};
export const NOTHING: Turned = { balls: [], moon: null, stroke: null };

const chance = (n: number) => {
	const v = Math.sin(n * 57.31 + 1.7) * 43758.5453;
	return v - Math.floor(v);
};

/** Two to four flickers and an afterglow in the cloud, as the storm's own strokes have them. */
function powerOf(age: number, seed: number): number {
	if (age < 0) return 0;
	let power = 0;
	const flickers = 2 + Math.floor(chance(seed) * 3);
	for (let i = 0, at = 0; i < flickers; i++) {
		if (age >= at) power += Math.exp(-(age - at) / 0.05) * (1 - 0.22 * i);
		at += 0.05 + 0.11 * chance(seed + i * 0.13);
	}
	return Math.min(power + 0.16 * Math.exp(-age / 0.22), 1);
}

type Strike = Extract<Light, { turn: 'lightning' }>;
function strokeOf(strikes: readonly Strike[], second: number): Stroke | null {
	if (!strikes.length) return null;
	const past = strikes.filter((s) => s.second <= second);
	const last = past.sort((a, b) => b.second - a.second)[0] ?? strikes[0]!;
	const power = powerOf(second - last.second, last.second) * (last.strong ?? 1);
	return {
		power,
		bolt: true,
		x: last.towards[0],
		z: last.towards[1],
		shape: Math.floor(chance(last.second + 3) * 6),
		turn: chance(last.second + 5) * Math.PI * 2
	};
}

/** The place a light is turned at, in the city's own heights; null while nobody is there. */
function placeOf(at: V3 | Who, ground: Ground): V3 | null {
	if (Array.isArray(at)) return [at[0], at[1] + ground.height(at[0], at[2]), at[2]];
	const spot = ground.where?.(at, 0);
	return spot ? [spot.x, spot.y + 1.5, spot.z] : null;
}

/** What a shot's lights are at one of its seconds. */
export function resolve(
	lights: readonly Light[] | undefined,
	second: number,
	ground: Ground
): Turned {
	if (!lights?.length) return NOTHING;
	const balls: Ball[] = [];
	const strikes: Strike[] = [];
	let moon: number | null = null;
	for (const light of lights) {
		if (light.turn === 'moon') moon = numberAt(light.hour, second);
		else if (light.turn === 'lightning') strikes.push(light);
		else {
			const place = placeOf(light.at, ground);
			if (!place) continue;
			const much = Math.min(Math.max(numberAt(light.much, second), 0), UP);
			const [x, y, z] = place;
			balls.push({ x, y, z, within: light.within ?? 1, much, kind: light.turn });
		}
	}
	return { balls, moon, stroke: strokeOf(strikes, second) };
}

/** What the sky and everything that shines finds here while a frame is drawn. */
export const turned: Turned = { ...NOTHING };

/** Turns the lights for the next frame; `NOTHING` gives the city its own back. */
export function turn({ balls, moon, stroke }: Turned): void {
	Object.assign(turned, { balls: balls.slice(0, MOST), moon, stroke });
	dimming.uDimmedCount.value = turned.balls.length;
	turned.balls.forEach((b, i) => {
		dimming.uDimmed.value[i]!.set(b.x, b.y, b.z, b.within);
		dimming.uDimmedTo.value[i]!.set(b.much, KINDS[b.kind]);
	});
}

/** The same as `dimmed()` in GLSL, for lights that are worked out in TypeScript. */
export function dimmedAt(x: number, y: number, z: number, kind: Kind): number {
	let much = 1;
	for (const b of turned.balls)
		if (b.kind === kind && Math.hypot(x - b.x, y - b.y, z - b.z) <= b.within) much = b.much;
	return much;
}

/** Lights a shot turns that nobody ever hung up there: a gate fails on them. */
export function unreal(
	lights: readonly Light[],
	there: readonly { turn: Kind; at: V3 }[],
	ground: Ground
): Light[] {
	return lights.filter((light) => {
		if (light.turn === 'moon' || light.turn === 'lightning' || !Array.isArray(light.at))
			return false;
		const place = placeOf(light.at, ground)!;
		const reach = light.within ?? 1;
		return !there.some(
			(t) =>
				t.turn === light.turn &&
				Math.hypot(t.at[0] - place[0], t.at[1] - place[1], t.at[2] - place[2]) <= reach
		);
	});
}
