// The walls that hold the water where it has no bank: quays, the sides of the canals, the banks
// of the Eisbach. One mesh along the outline, from the ground down to the bed.
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import { weathered } from '../surface';
import type { Sheet } from './sheet';

/** Metres between two points along a wall. */
const PACE = 1.5;
/** Below this many metres of inland run per metre of rise a bank is a wall. */
const UPRIGHT = 0.08;

/** Says no where somebody else draws the water and its banks. */
type Drawn = (x: number, z: number) => boolean;
type Mark = { x: number; z: number; top: number; foot: number; wet: number; along: number };

export function wallsOf(sheet: Sheet, drawn?: Drawn): BufferGeometry {
	const at: number[] = [];
	const stone: number[] = [];
	const faces: number[] = [];
	const sizes = sheet.arrays.ringSizes as Uint16Array;
	const points = sheet.arrays.ringPoints as Int32Array;
	let first = 0;
	for (const size of sizes) {
		let last: Mark | null = null;
		let along = 0;
		for (let i = 0; i < size; i++) {
			const a = (first + i) * 2;
			const b = (first + ((i + 1) % size)) * 2;
			const [ax, az] = [points[a]! / 100, points[a + 1]! / 100];
			const [dx, dz] = [points[b]! / 100 - ax, points[b + 1]! / 100 - az];
			const long = Math.hypot(dx, dz);
			if (long < 0.01) continue;
			const steps = Math.max(Math.ceil(long / PACE), 1);
			for (let s = 0; s <= steps; s++) {
				const t = s / steps;
				const mark = markAt(sheet, ax + dx * t, az + dz * t, -dz / long, dx / long, drawn);
				if (!mark) {
					last = null;
					continue;
				}
				mark.along = along + long * t;
				if (last && s > 0) join(at, stone, faces, last, mark, mark.side);
				last = mark;
			}
			along += long;
		}
		first += size;
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(Float32Array.from(at), 3));
	g.setAttribute('aStone', new BufferAttribute(Float32Array.from(stone), 3));
	g.setIndex(faces);
	g.computeVertexNormals();
	return g;
}

function markAt(sheet: Sheet, x: number, z: number, nx: number, nz: number, drawn?: Drawn) {
	const { here } = sheet;
	// The water lies on one side of the outline only.
	const left = sheet.read(x + nx * 0.8, z + nz * 0.8) ? here.edge : -12;
	const right = sheet.read(x - nx * 0.8, z - nz * 0.8) ? here.edge : -12;
	const side = left > right ? 1 : -1;
	const [ix, iz] = [x + nx * 0.8 * side, z + nz * 0.8 * side];
	if (!sheet.read(ix, iz) || here.edge < 0.2 || sheet.bankOf(ix, iz) > UPRIGHT) return null;
	if (drawn && !drawn(ix, iz)) return null;
	const wet = here.level;
	const foot = Math.min(wet + here.bed, wet) - 0.6;
	const top = sheet.height(x - nx * 0.15 * side, z - nz * 0.15 * side);
	// The cap stands a little over the lawn, so that no gap opens under the turf.
	return { x, z, top: Math.max(top + 0.05, wet + 0.12), foot, wet, along: 0, side };
}

/** Told to the shader: metres along the wall, metres over the water, height of the wall. */
function join(at: number[], stone: number[], faces: number[], a: Mark, b: Mark, side: number) {
	const n = at.length / 3;
	for (const m of [a, b]) {
		at.push(m.x, m.top, m.z, m.x, m.foot, m.z);
		stone.push(m.along, m.top - m.wet, m.top - m.wet, m.along, m.foot - m.wet, m.top - m.wet);
	}
	if (side > 0) faces.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
	else faces.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
}

const COLOUR = /* glsl */ `
	vec2 wall = vStone.xy;
	float wallPixel = max(length(dFdx(wall)), length(dFdy(wall)));
	// Concrete, poured in lengths of five and a half metres between boards, under a cap of stone.
	float length_ = wall.x / 5.5, part = floor(length_);
	float tone = cityHash(vec2(part, 3.0));
	float grain = cityNoise(wall * 9.0) * 0.5 + cityNoise(wall * 31.0) * 0.5;
	float blotch = cityNoise(wall * vec2(0.45, 0.8) + tone * 9.0) * 0.6 + cityNoise(wall * 1.9) * 0.4;
	diffuseColor.rgb = mix(vec3(0.37, 0.345, 0.285), vec3(0.52, 0.49, 0.415), tone * 0.5 + blotch * 0.5);
	diffuseColor.rgb *= 0.84 + 0.3 * grain;
	float close = smoothstep(0.045, 0.012, wallPixel);
	float board = abs(fract(wall.y / 0.19 + 0.02 * cityNoise(vec2(wall.x * 0.8, 1.0))) - 0.5);
	diffuseColor.rgb *= 1.0 - 0.16 * close * smoothstep(0.44, 0.5, board);
	diffuseColor.rgb *= 1.0 - 0.6 * close * smoothstep(0.4972, 0.4988, abs(fract(length_) - 0.5));
	float under = vStone.z - wall.y;
	float cap = smoothstep(0.24, 0.225, under);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.53, 0.46) * (0.8 + 0.35 * grain), cap);
	diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.03, 0.0, abs(under - 0.245)) * smoothstep(0.06, 0.01, wallPixel);
	// Rain draws dark streaks from the top; the river leaves a green and black line at its height.
	float streak = cityNoise(vec2(wall.x * 2.3, wall.y * 0.18)) * cityNoise(vec2(wall.x * 0.31, 7.0));
	diffuseColor.rgb *= 1.0 - 0.5 * streak * smoothstep(0.0, 1.6, wall.y);
	float line = wall.y + (cityNoise(vec2(wall.x * 1.7, 3.0)) - 0.5) * 0.3 + (grain - 0.5) * 0.12;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.125, 0.07) * (0.7 + 0.6 * grain), smoothstep(0.5, 0.08, line) * 0.66);
	float moss = smoothstep(0.62, 0.78, cityNoise(wall * vec2(0.7, 1.1) + 20.0) * 0.7 + grain * 0.3);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.125, 0.045), moss * 0.55);
	float wallWet = smoothstep(0.22, 0.05, line);`;

export function buildWalls(sheet: Sheet, drawn?: Drawn): Mesh {
	const material = weathered(new MeshStandardMaterial({ roughness: 0.9 }), {
		soak: 0.3,
		head: 'varying vec3 vStone;',
		colour: COLOUR,
		rough: 'roughnessFactor = mix(0.92, 0.3, wallWet);'
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec3 aStone;\nvarying vec3 vStone;'
			)
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStone = aStone;');
	};
	const mesh = new Mesh(wallsOf(sheet, drawn), material);
	mesh.name = 'walls of the water';
	mesh.receiveShadow = true;
	return mesh;
}
