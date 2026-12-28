// The walls that hold the water where it has no bank: quays, the sides of the canals, the banks
// of the Eisbach. One mesh along the outline, from the ground down to the bed.
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { settle } from '../render/once';
import { weathered } from '../surface';
import { buttress, cap, face, foot, hem, rail, type Join, type Mark, type Shape } from './quay';
import type { Sheet } from './sheet';

/** Metres the face stands before the outline, where the lawn's own hem hangs down. */
const PROUD = 0.09;
/** Metres between two points along a wall. */
const PACE = 1.5;
/** Below this many metres of inland run per metre of rise a bank is a wall. */
const UPRIGHT = 0.08;

/** Says no where somebody else draws the water and its banks. */
export type Drawn = (x: number, z: number) => boolean;
/** Metres over the water from which on a wall of the Isar is a quay with buttresses. */
const QUAY = 1.7;

/** The faces of the walls, or whatever else `joins` build along them. */
export function wallsOf(
	sheet: Sheet,
	drawn?: Drawn,
	joins: readonly Join[] = [face],
	pace = PACE
): BufferGeometry {
	const shape: Shape = { at: [], stone: [], faces: [] };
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
			const steps = Math.max(Math.ceil(long / pace), 1);
			for (let s = 0; s <= steps; s++) {
				const t = s / steps;
				const mark = markAt(sheet, [ax + dx * t, az + dz * t, -dz / long, dx / long], drawn);
				if (!mark) {
					last = null;
					continue;
				}
				mark.along = along + long * t;
				if (last && s > 0) for (const join of joins) join(shape, last, mark);
				last = mark;
			}
			along += long;
		}
		first += size;
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(Float32Array.from(shape.at), 3));
	g.setAttribute('aStone', new BufferAttribute(Float32Array.from(shape.stone), 3));
	g.setIndex(shape.faces);
	g.computeVertexNormals();
	return g;
}

type Place = [x: number, z: number, nx: number, nz: number];
function markAt(sheet: Sheet, [x, z, nx, nz]: Place, drawn?: Drawn): Mark | null {
	const { here } = sheet;
	// The water lies on one side of the outline only.
	const left = sheet.read(x + nx * 0.8, z + nz * 0.8) ? here.edge : -12;
	const right = sheet.read(x - nx * 0.8, z - nz * 0.8) ? here.edge : -12;
	const side = left > right ? 1 : -1;
	const [ix, iz] = [x + nx * 0.8 * side, z + nz * 0.8 * side];
	if (!sheet.read(ix, iz) || here.edge < 0.2) return null;
	const grown = sheet.bankOf(ix, iz) > UPRIGHT;
	if (drawn && !drawn(ix, iz)) return null;
	const wet = here.level;
	const deep = Math.min(wet + here.bed, wet) - 0.6;
	const top = sheet.height(x - nx * 0.15 * side, z - nz * 0.15 * side);
	const [outX, outZ] = [nx * side, nz * side];
	return {
		...{ x: x + outX * PROUD, z: z + outZ * PROUD, outX, outZ, foot: deep, wet, side, grown },
		along: 0,
		// The cap stands a little over the lawn, so that no gap opens under the turf.
		top: Math.max(top + 0.05, wet + 0.12),
		great: !grown && here.swing > 0.6 && top - wet > QUAY
	};
}

const COLOUR = /* glsl */ `
	vec2 wall = vStone.xy;
	float wallPixel = max(length(dFdx(wall)), length(dFdy(wall)));
	float close = smoothstep(0.045, 0.012, wallPixel);
	// Concrete, poured in lengths of five and a half metres between boards, under a cap of stone.
	// A hundred winters have made one wall of it: its stains run on from length to length.
	float length_ = wall.x / 5.5, part = floor(length_);
	float tone = cityHash(vec2(part, 3.0));
	const mat2 lie = mat2(0.8, 0.6, -0.6, 0.8);
	float grain = mix(cityNoise(lie * wall * 9.0) * 0.5 + cityNoise(wall * lie * 31.0) * 0.5, 0.5, 1.0 - close);
	float blotch = cityNoise(wall * vec2(0.13, 0.42) + 5.0) * 0.5 + cityNoise(lie * wall * 1.1) * 0.3 + cityNoise(wall * lie * 3.4) * 0.2;
	diffuseColor.rgb = mix(vec3(0.3, 0.28, 0.235), vec3(0.54, 0.51, 0.44), smoothstep(0.2, 0.8, blotch + 0.12 * (tone - 0.5)));
	diffuseColor.rgb *= 0.84 + 0.32 * grain;
	float board = abs(fract(wall.y / 0.19 + 0.02 * cityNoise(vec2(wall.x * 0.8, 1.0))) - 0.5);
	diffuseColor.rgb *= 1.0 - 0.13 * close * smoothstep(0.44, 0.5, board);
	diffuseColor.rgb *= 1.0 - 0.6 * close * smoothstep(0.4972, 0.4988, abs(fract(length_) - 0.5));
	float kind = floor(vStone.z / 100.0 + 0.5);
	float under = vStone.z - kind * 100.0 - wall.y;
	float cap = smoothstep(0.24, 0.225, under);
	// The cap lies in slabs of a metre and a half, grey with lichen on top.
	float slab = abs(fract(wall.x / 1.5 + 0.13) - 0.5);
	vec3 lid = vec3(0.5, 0.475, 0.415) * (0.72 + 0.34 * grain + 0.24 * blotch) * (0.94 + 0.1 * cityHash(vec2(floor(wall.x / 1.5 + 0.13), 8.0)));
	lid = mix(lid, vec3(0.31, 0.3, 0.25), smoothstep(0.55, 0.75, cityNoise(wall * 4.7 + 3.0)) * 0.5);
	lid *= 1.0 - 0.55 * close * smoothstep(0.494, 0.498, slab);
	diffuseColor.rgb = mix(diffuseColor.rgb, lid, cap * step(kind, 0.5));
	if (kind > 2.5) {
		// Seen only from far off, where a grown bank is drawn too coarsely to close with the lawn.
		diffuseColor.rgb = mix(vec3(0.105, 0.09, 0.06), vec3(0.085, 0.1, 0.045), blotch) * (0.75 + 0.5 * grain);
	} else if (kind > 1.5) {
		// Buttresses of the first quay: courses of dark, mossy stone.
		vec2 course = vec2(wall.x / 0.76, wall.y / 0.3);
		course.x += 0.5 * mod(floor(course.y), 2.0);
		vec2 joint = abs(fract(course) - 0.5) * vec2(0.76, 0.3);
		float seam = max(smoothstep(0.355, 0.372, joint.x), smoothstep(0.128, 0.146, joint.y)) * close;
		diffuseColor.rgb = mix(vec3(0.1, 0.092, 0.072), vec3(0.27, 0.25, 0.205), cityHash(floor(course)) * 0.6 + blotch * 0.5) * (0.65 + 0.7 * grain);
		diffuseColor.rgb *= 1.0 - 0.6 * seam;
	} else if (kind > 0.5) {
		// The foot is concrete full of the river's own stones, washed bare.
		float bits = mix(cityNoise(wall * lie * 21.0) * 0.6 + cityNoise(lie * wall * 53.0) * 0.4, 0.5, 1.0 - close);
		diffuseColor.rgb = mix(vec3(0.15, 0.135, 0.105), vec3(0.5, 0.46, 0.38), smoothstep(0.3, 0.75, bits) * 0.75 + 0.35 * (blotch - 0.3));
	}
	diffuseColor.rgb *= 1.0 - 0.45 * step(kind, 0.5) * smoothstep(0.03, 0.0, abs(under - 0.245)) * smoothstep(0.06, 0.01, wallPixel);
	// Rain draws dark streaks down from the cap, broad and thin; lime weeps white out of some joints.
	float runs = cityNoise(vec2(wall.x * 2.3, wall.y * 0.18)) * 0.6 + cityNoise(vec2(wall.x * 7.1, wall.y * 0.3 + 4.0)) * 0.4;
	float streak = smoothstep(0.42, 0.8, runs) * smoothstep(0.25, 0.7, cityNoise(vec2(wall.x * 0.31, 7.0)));
	diffuseColor.rgb *= 1.0 - 0.55 * streak * smoothstep(-0.2, 1.4, wall.y) * (1.0 - cap * 0.7);
	float lime = smoothstep(0.75, 0.9, cityNoise(vec2(wall.x * 3.9 + 40.0, wall.y * 0.5))) * smoothstep(0.6, 0.8, cityNoise(vec2(wall.x * 0.17, 2.0)));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.59, 0.54), lime * 0.35 * (1.0 - cap));
	// The river leaves a brown and green band at its height, and moss climbs from it where it is damp.
	float line = wall.y + (cityNoise(vec2(wall.x * 0.9, 3.0)) - 0.5) * 0.5 + (cityNoise(vec2(wall.x * 4.1, 6.0)) - 0.5) * 0.2 + (grain - 0.5) * 0.12;
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.13, 0.08) * (0.7 + 0.6 * grain), smoothstep(kind > 0.5 && kind < 1.5 ? 0.3 : 0.75, 0.05, line) * 0.72);
	float moss = cityNoise(wall * vec2(0.35, 0.6) + 20.0) * 0.55 + cityNoise(lie * wall * 2.6) * 0.3 + grain * 0.15;
	moss = smoothstep(0.52, 0.74, moss + 0.16 * smoothstep(1.2, 0.0, line));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.145, 0.07) * (0.75 + 0.5 * grain), moss * 0.5 * (1.0 - 0.6 * cap));
	// The railing: grey paint on iron, rusty where the rain stands.
	if (kind > 3.5) diffuseColor.rgb = mix(vec3(0.05, 0.053, 0.055), vec3(0.11, 0.06, 0.035), smoothstep(0.62, 0.8, cityNoise(wall * 5.0)) * 0.6);
	float wallWet = smoothstep(0.22, 0.05, line);`;

/** Everything along the outlines, near and far, in the order in which it is drawn. */
export const wallParts = (sheet: Sheet, drawn?: Drawn): BufferGeometry[] => [
	wallsOf(sheet, drawn),
	wallsOf(sheet, drawn, [cap, foot, buttress]),
	wallsOf(sheet, drawn, [hem, rail], 8)
];

export function wallMaterial(): MeshStandardMaterial {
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
	return material;
}

export function buildWalls(sheet: Sheet, drawn?: Drawn): Mesh {
	const parts = wallParts(sheet, drawn);
	const mesh = new Mesh(mergeGeometries(parts), wallMaterial());
	for (const part of parts) part.dispose();
	mesh.name = 'walls of the water';
	mesh.receiveShadow = true;
	settle(mesh);
	return mesh;
}
