// Reeds: where nobody mows, feeds or lands a boat they stand in the shallow water in broken
// fringes, some still brown from last year. One clump is a hand's breadth of stems with long bent
// leaves; clumps of three shapes are strewn along the bank and lean with the wind.
import { BufferAttribute, BufferGeometry, DoubleSide, MeshStandardMaterial } from 'three';
import type { Season } from '../../../film/types';
import type { Pt } from '../../../city/geo';
import { chance } from '../../plants/species';
import { sways } from '../../render/gather/movers';
import { made } from '../../render/queue';
import { weathered } from '../../surface';
import { groundAt, HIRE, ISLANDS, LEVEL, PIERS, SHORE, toBank } from '../place';
import { beach, lumps } from './land';
import type { Spot } from './scatter';
import { toned } from './stones';

export const REEDS = 3;

/** A ribbon from the ground up: rows of two points, bent over towards its tip. */
function ribbon(
	out: { at: number[]; normal: number[]; kind: number[]; index: number[] },
	foot: Pt,
	way: { turn: number; lean: number; bend: number; long: number; wide: number; base: number },
	kind: number,
	rows = 5
): void {
	const first = out.at.length / 3;
	const [cx, cz] = [Math.cos(way.turn), Math.sin(way.turn)];
	let [r, y, a] = [0, way.base, way.lean];
	for (let i = 0; i <= rows; i++) {
		const t = i / rows;
		const w = way.wide * (kind > 1.5 ? 1 - 0.3 * t : Math.min(0.5 + t * 2, 1) * (1 - t ** 2.2));
		const [x, z] = [foot[0] + cx * r, foot[1] + cz * r];
		for (const s of [-1, 1]) {
			out.at.push(x - cz * w * s, y, z + cx * w * s);
			// Lit as the round tuft it is part of, not as a sheet of paper.
			const n = [cx * 0.5 - cz * s * 0.35, 0.75, cz * 0.5 + cx * s * 0.35];
			const l = Math.hypot(...n);
			out.normal.push(...n.map((v) => v / l));
			out.kind.push(kind, y);
		}
		if (i) {
			const k = first + i * 2;
			out.index.push(k - 2, k - 1, k, k, k - 1, k + 1);
		}
		const step = way.long / rows;
		r += Math.sin(a) * step;
		y += Math.cos(a) * step;
		a += way.bend / rows;
	}
}

/** One clump. From twenty metres on half the ribbons, twice as wide, are the same clump. */
export function reed(seed: number, fine = true): BufferGeometry {
	const out = { at: [], normal: [], kind: [], index: [] } as Parameters<typeof ribbon>[0];
	let n = 0;
	const dice = () => chance(seed + 11, ++n);
	const more = fine ? 1 : 1.7;
	for (let i = 0; i < 15; i++) {
		const [turn, off] = [dice() * 6.283, 0.34 * Math.sqrt(dice())];
		const foot: Pt = [Math.cos(turn) * off, Math.sin(turn) * off];
		const tall = 1.25 + dice() * 0.75;
		const lean = dice() * 0.12;
		const stem = { turn, lean, bend: 0.12, long: tall, wide: 0.0035 * more, base: -0.5 };
		ribbon(out, foot, stem, 0, fine ? 3 : 1);
		const leaves = 4 + Math.floor(dice() * 3);
		for (let k = 0; k < leaves; k++) {
			const up = 0.16 + (0.78 * (k + dice() * 0.5)) / leaves;
			const at: Pt = [
				foot[0] + Math.cos(turn) * tall * up * lean,
				foot[1] + Math.sin(turn) * tall * up * lean
			];
			const side = turn + k * 2.6 + dice();
			const way = { turn: side, lean: 0.3 + dice() * 0.35, bend: 0.9 + dice() * 1.1 };
			const long = 0.36 + dice() * 0.32;
			const wide = (0.007 + dice() * 0.004) * more;
			if (fine || (i + k) % 2)
				ribbon(out, at, { ...way, long, wide, base: tall * up - 0.5 }, 1, fine ? 5 : 2);
		}
		if (dice() < 0.3) {
			const tip: Pt = [
				foot[0] + Math.cos(turn) * tall * 0.13,
				foot[1] + Math.sin(turn) * tall * 0.13
			];
			const way = { turn, lean: 0.15 + dice() * 0.2, bend: 0.9, long: 0.2, wide: 0.012 };
			ribbon(out, tip, { ...way, base: tall - 0.52 }, 2, fine ? 3 : 1);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(out.at), 3));
	geometry.setAttribute('normal', new BufferAttribute(new Float32Array(out.normal), 3));
	geometry.setAttribute('kind', new BufferAttribute(new Float32Array(out.kind), 2));
	geometry.setIndex(out.index);
	return geometry;
}

/** How reedy a stretch of the bank is, 0 to 1. */
export const reedy = (x: number, z: number): number =>
	Math.min(
		Math.max((lumps(x / 21 + 70, z / 21) * 0.7 + lumps(x / 6, z / 6 + 9) * 0.3 - 0.56) * 6, 0),
		1
	);

export const reedSpots = (): Spot[] => made(reeding());
/** The same in pieces. */
export function* reeding(): Generator<void, Spot[]> {
	const out: Spot[] = [];
	for (const ring of [SHORE, ...ISLANDS.map((i) => i.outline)])
		for (let i = 0; i < ring.length; i++) {
			if (i % 60 === 59) yield;
			const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!];
			for (let k = 0; k < 9; k++) {
				const [x0, z0] = [a[0] + (b[0] - a[0]) * (k / 9), a[1] + (b[1] - a[1]) * (k / 9)];
				const much = reedy(x0, z0) * (1 - beach(x0, z0));
				if (chance(x0 * 3, z0) > much * 0.9) continue;
				const turn = chance(z0, x0) * 6.283;
				const off = 0.2 + chance(x0, z0 * 2) ** 1.4 * 1.5;
				const [x, z] = [x0 + Math.cos(turn) * off, z0 + Math.sin(turn) * off];
				const bank = toBank(x, z);
				if (bank > 0.1 || bank < -1.7) continue;
				const hire = Math.hypot(x - HIRE.house[0], z - HIRE.house[1]) < 40;
				if (hire || PIERS.some((p) => p.some((q) => Math.hypot(q[0] - x, q[1] - z) < 7))) continue;
				const old = chance(x, z * 3);
				out.push({
					...{ x, y: Math.max(groundAt(x, z), LEVEL - 0.5) + 0.46, z, turn },
					...{ lean: (chance(x * 2, z) - 0.5) * 0.14, size: 0.72 + 0.36 * chance(x, z), tall: 1 },
					shape: Math.floor(chance(z, x * 2) * REEDS * 0.999),
					tone: [0.85 + 0.3 * chance(x, 7), old, 0]
				});
			}
		}
	return out;
}

const season = { uReedOld: { value: 0 } };
export const reedSeason = (now: Season): void => {
	season.uReedOld.value = { spring: 0.55, summer: 0.1, autumn: 0.72, winter: 1 }[now];
};

export function reedMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.62, side: DoubleSide });
	sways(
		material,
		// How far they lean goes with the square of the height, as below.
		'length(uWind) * 0.04 * position.y * position.y',
		'distance(cameraPosition, instanceMatrix[3].xyz)'
	);
	weathered(material, {
		...{
			soak: 0.15,
			film: 0.35,
			head: 'varying vec2 vReed;\nvarying vec3 vStoneTone;\nuniform float uReedOld;'
		},
		colour: /* glsl */ `
			float old = smoothstep(vStoneTone.y - 0.15, vStoneTone.y + 0.15, uReedOld);
			vec3 fresh = vReed.x < 0.5 ? vec3(0.21, 0.24, 0.09) : vec3(0.14, 0.205, 0.06);
			vec3 dead = vec3(0.36, 0.28, 0.15);
			diffuseColor.rgb = vReed.x > 1.5 ? vec3(0.22, 0.165, 0.12) : mix(fresh, dead, old);
			// The oldest leaves stand lowest; between the stems it is dark.
			diffuseColor.rgb = mix(dead * 0.8, diffuseColor.rgb, smoothstep(-0.1, 0.45, vReed.y));
			diffuseColor.rgb *= vStoneTone.x * (0.55 + 0.45 * smoothstep(-0.2, 0.5, vReed.y));`
	});
	toned(material, 'lake-reed');
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, season);
		// Thin leaves pass the sun on: seen against the light they are bright too, not black.
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <normal_fragment_maps>',
			/* glsl */ `#include <normal_fragment_maps>
			normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz),
				vReed.x > 0.5 && vReed.x < 1.5 ? 0.72 : 0.4));`
		);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec2 kind;\nvarying vec2 vReed;\nuniform float uTime;\nuniform vec2 uWind;'
			)
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `#include <begin_vertex>
				vReed = kind;
				{
					vec2 at = instanceMatrix[3].xz;
					float speed = length(uWind), high = max(position.y, 0.0);
					float gust = 0.55 + 0.45 * sin(uTime * 0.9 - dot(at, uWind) * 0.35 / max(speed, 0.5));
					float shake = sin(uTime * 3.7 + at.x * 5.1 + at.y * 3.3 + position.x * 9.0);
					vec2 push = uWind * (0.028 * gust + 0.008 * shake) * high * high;
					transformed += (vec3(push.x, -dot(push, push), push.y) * mat3(instanceMatrix)) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
				}`
			);
	};
	return material;
}
