// The two floors of the roof: red rubber granules with the lines of two games on them, worn where
// people run, and the slabs of the terrace. In winter the pitch is trodden free and snow stays along
// the nets.
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { material } from '../../../engine/materials';
import { CAGE, GOAL, ROOF, TERRACE } from './plan';

/** A flat piece at height y whose picture lies in its own metres. */
function flat(x0: number, z0: number, x1: number, z1: number, y: number): BufferGeometry {
	const spots = [
		[x0, z0],
		[x0, z1],
		[x1, z1],
		[x1, z0]
	] as const;
	const g = new BufferGeometry();
	g.setAttribute(
		'position',
		new BufferAttribute(Float32Array.from(spots.flatMap(([x, z]) => [x, y, z])), 3)
	);
	g.setAttribute(
		'normal',
		new BufferAttribute(Float32Array.from(spots.flatMap(() => [0, 1, 0])), 3)
	);
	g.setAttribute('uv', new BufferAttribute(Float32Array.from(spots.flat()), 2));
	g.setIndex([0, 1, 2, 0, 2, 3]);
	return g;
}

const LINES = /* glsl */ `
float pitchBox(vec2 p, vec2 b) {
	vec2 q = abs(p) - b;
	return abs(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
}
float pitchLine(float d, float half_, float px) {
	return (1.0 - smoothstep(half_ - px * 0.5, half_ + px * 0.5, d)) * min(1.0, half_ * 2.0 / px + 0.15);
}`;
const PAINT = /* glsl */ `{
	vec2 at = photoAt, q = abs(at);
	float px = max(length(fwidth(at)), 1e-4);
	float slow = cityNoise(at * 0.7 + 3.0), mid = cityNoise(at * 5.0), fine = cityNoise(at * 38.0);
	float grain = cityNoise(at * 330.0) * (1.0 - smoothstep(0.0015, 0.006, px));
	diffuseColor.rgb *= 0.86 + 0.16 * slow + 0.1 * mid + 0.06 * fine + 0.24 * (grain - 0.4 * step(px, 0.004));
	// Feet and balls polish it before the goals and in the middle; dust gathers along the nets.
	float feet = exp(-pow(length(vec2(at.x * 0.8, q.y - 4.4)), 2.0) * 0.5) + 0.7 * exp(-dot(at, at) * 0.4);
	diffuseColor.rgb *= 1.0 - 0.2 * feet * (0.6 + 0.6 * mid);
	float edge = max(smoothstep(3.6, 4.75, q.x), smoothstep(5.5, 6.6, q.y));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.21, 0.17), 0.3 * edge * (0.4 + mid));
	// Mats of a metre, laid side by side.
	vec2 seam = abs(fract(at / vec2(1.25, 1.25) + 0.5) - 0.5) * 1.25;
	diffuseColor.rgb *= 1.0 - 0.22 * pitchLine(min(seam.x, seam.y), 0.0025, px);
	float ball = pitchBox(at - vec2(0.0, 3.6), vec2(1.8, 1.9));
	ball = min(ball, max(abs(length(at - vec2(0.0, 1.7)) - 1.8), at.y - 1.7));
	float worn = 0.62 + 0.38 * smoothstep(0.25, 0.55, fine * 0.5 + mid * 0.5);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.42, 0.09), 0.72 * worn * pitchLine(ball, 0.02, px));
	float white = pitchBox(at, vec2(4.3, ${GOAL.z.toFixed(1)}));
	white = min(white, max(q.y, q.x - 4.3));
	white = min(white, abs(length(at) - 1.5));
	white = min(white, max(abs(length(vec2(at.x, q.y - ${GOAL.z.toFixed(1)})) - 2.3), q.y - ${GOAL.z.toFixed(1)}));
	white = min(white, max(length(at) - 0.07, 0.0));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.69, 0.64), 0.86 * worn * pitchLine(white, 0.025, px));
	float lies = smoothstep(0.1, 0.7, uSnow) * smoothstep(0.5, 0.74, edge * 0.7 + slow * 0.34 + mid * 0.24);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.83, 0.88), 0.92 * lies);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.67), 0.3 * smoothstep(0.1, 0.8, uSnow) * (0.35 + fine) * (1.0 - 0.6 * feet));
}`;

export function pitch(): Mesh {
	const { x, z } = CAGE;
	const red = material('asphalt', {
		...{ colour: 0x7f5044, map: 'uv', rough: 0.86, bumps: 0.6 },
		weather: { soak: 0.35, film: 0.3, snow: false, head: LINES, colour: PAINT }
	});
	const mesh = new Mesh(flat(-x, -z, x, z, 0.004), red);
	mesh.name = 'pitch on the roof';
	return mesh;
}

export function terrace(): Mesh {
	const { left, right, back } = TERRACE;
	const mesh = new Mesh(flat(left, back, right, ROOF.back, 0), material('slabs', { map: 'uv' }));
	mesh.name = 'terrace on the roof';
	return mesh;
}
