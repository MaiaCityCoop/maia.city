// The Wehrsteg: a walkway on the old weir above the Kleine Isar. Its shape is read from a
// photograph taken on the gravel below it: stout piers that slope down to the stones, dark gates
// between them, and an apron the water runs down. The number of its openings is counted there too.
import { BufferAttribute, BufferGeometry, MeshStandardMaterial } from 'three';
import type { Clay, V3 } from '../../landmarks/kit/clay';
import { box } from '../../landmarks/kit/shapes';
import { dim, skin } from '../../landmarks/kit/skins';
import { weathered } from '../../surface';
import { still, waterAt } from '../../water/surface';
import { onMapAt } from '../decks';
import { railings, STEEL, ZINC } from './rail';
import { beam } from './slim';
import {
	bodyOf,
	type Bridge,
	CONCRETE,
	CONCRETE_OLD,
	every,
	level,
	type Pier,
	type Site
} from './types';

const LONG = 143.1;
const BAYS = 12;
/** Half a pier's thickness, the depth of the beam, and where the piers begin to slope. */
const HALF = 0.95;
const BEAM = 0.7;
const EDGE = 1.75;
const GATE = 0.5;

const piers: readonly Pier[] = Array.from({ length: BAYS - 1 }, (_, i) => {
	const at = ((i + 1) * LONG) / BAYS;
	return { from: at - HALF, to: at + HALF };
});

type Fall = { under: number; gate: number; low: number; out: number };
/** The heights of one opening: the beam, the foot of the gate, the lower river; and how far out. */
function fallAt(site: Site, s: number): Fall {
	const [x, z] = onMapAt(site.laid.deck, s, 14);
	const low = waterAt(x, z, 0, still())?.level ?? site.water - 0.9;
	const under = level(site)(s, 0) - BEAM;
	const below = Math.min(low, under - 1.2);
	return {
		under,
		gate: under + (below - under) * 0.45,
		low: below,
		out: EDGE + 1.4 + (under - below) * 0.55
	};
}

/** One pier: upright under the walkway, then falling to the gravel like the side of a roof. */
function pier(c: Clay, mid: number, { under, low, out }: Fall, foot: number): void {
	const [l, r, back] = [mid - HALF, mid + HALF, -3.6];
	const wet = 0.5;
	const side = (x: number): V3[] => [
		[x, foot, out],
		[x, foot, back],
		[x, under, back],
		[x, under, EDGE],
		[x, low + 0.15, out]
	];
	const shade = [wet, wet, 0.8, 0.95, wet];
	c.flat(side(r), CONCRETE, { shade });
	c.flat(side(l).reverse(), CONCRETE, { shade: [...shade].reverse() });
	const across = (y: number, z: number): [V3, V3] => [
		[l, y, z],
		[r, y, z]
	];
	const face = (a: [V3, V3], b: [V3, V3], dark: number[]) =>
		c.flat([a[0], a[1], b[1], b[0]], CONCRETE_OLD, { shade: dark });
	face(across(low + 0.15, out), across(under, EDGE), [0.55, 0.55, 0.95, 0.95]);
	face(across(foot, out), across(low + 0.15, out), [wet, wet, wet, wet]);
	c.flat(
		[
			[r, foot, back],
			[l, foot, back],
			[l, under, back],
			[r, under, back]
		],
		CONCRETE_OLD,
		{ shade: [wet, wet, 0.9, 0.9] }
	);
}

const GATES = skin('planks', 0x35332d);

export const wehrsteg: Bridge = {
	name: 'Wehrsteg',
	over: 5,
	section: { left: -1.45, strips: [{ to: 1.45, kind: 'path' }] },
	lamps: { at: every(LONG, 5), off: 1.62, kind: 'globe', sides: [-1] },
	piers,
	build(c, site) {
		const { long, wide } = site;
		for (const { from, to } of piers) pier(c, (from + to) / 2, fallAt(site, from), site.water - 4);
		for (let i = 0; i < BAYS; i++) {
			const [a, b] = [(i * long) / BAYS, ((i + 1) * long) / BAYS];
			const { under, gate } = fallAt(site, (a + b) / 2);
			const mid: V3 = [(a + b) / 2, gate - 0.4, GATE - 0.15];
			box(c, mid, [b - a, under - gate + 0.4, 0.2], GATES, 'e w');
			// Over the gate a second beam, half hidden, on which the gates hang.
			box(
				c,
				[(a + b) / 2, under - 0.45, GATE + 0.1],
				[b - a, 0.45, 0.35],
				dim(CONCRETE, 0.8),
				'e w up'
			);
			const [ya, yb] = [level(site)(a, 0), level(site)(b, 0)];
			beam(c, [a, ya, 0], [b, yb, 0], wide, BEAM, CONCRETE);
			// The steel rail along the beam's lower edge.
			for (const z of [-wide / 2 - 0.05, wide / 2 + 0.05])
				beam(c, [a, ya - BEAM + 0.1, z], [b, yb - BEAM + 0.1, z], 0.1, 0.14, dim(STEEL, 0.4));
		}
		railings(c, bodyOf(site, { arches: [], stone: STEEL }), {
			...{ high: 1.1, posts: 2, bars: 0.13 },
			...{ skin: ZINC, inset: 0.1 }
		});
	}
};

/** The water on gates and apron: metres along, metres down the way, and 0 at the gate's foot to 1. */
export function veil(site: Site): BufferGeometry {
	const [pos, run, index]: [number[], number[], number[]] = [[], [], []];
	const n = 9;
	for (let i = 0; i < BAYS; i++) {
		const [a, b] = [(i * site.long) / BAYS, ((i + 1) * site.long) / BAYS];
		const { under, gate, low, out } = fallAt(site, (a + b) / 2);
		let way = 0;
		let last: [number, number] = [under - 0.45, GATE + 0.02];
		for (let k = 0; k <= n; k++) {
			const t = (k - 1) / (n - 1);
			const y = k ? low + 0.04 + (gate - low) * (0.5 + 0.5 * Math.cos(Math.PI * t)) : last[0];
			const z = k ? GATE + 0.02 + (out + 0.5 - GATE) * t : last[1];
			way += Math.hypot(y - last[0], z - last[1]);
			last = [y, z];
			for (const s of [a, b]) {
				const [x, south] = onMapAt(site.laid.deck, s, z);
				pos.push(x, y, south);
				run.push(s, way, t);
			}
			if (!k) continue;
			const o = pos.length / 3 - 4;
			index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
		}
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
	g.setAttribute('aFall', new BufferAttribute(new Float32Array(run), 3));
	g.setIndex(index);
	g.computeVertexNormals();
	return g;
}

/** Thin over the dark boards, torn white on the apron, all foam where it meets the river. */
export function falling(): MeshStandardMaterial {
	const material = weathered(new MeshStandardMaterial({ roughness: 0.4 }), {
		soak: 0,
		snow: false,
		head: 'varying vec3 vFall;',
		colour: /* glsl */ `
			float t = vFall.z, way = vFall.y - uTime * 2.7;
			float strand = cityNoise(vec2(vFall.x * 5.0, way * 0.7)) * 0.55
				+ cityNoise(vec2(vFall.x * 17.0 + 3.0, way * 1.9)) * 0.3
				+ cityNoise(vec2(vFall.x * 41.0, way * 5.0)) * 0.15;
			float sheet_ = cityNoise(vec2(vFall.x * 0.7, uTime * 0.3)) - 0.5;
			float need = t < 0.0 ? 0.62 : mix(0.56, 0.3, smoothstep(0.0, 0.95, t));
			float white = smoothstep(need, need + 0.22, strand + 0.16 * sheet_);
			vec3 wetBoard = mix(vec3(0.03, 0.03, 0.022), vec3(0.075, 0.07, 0.045), strand);
			diffuseColor.rgb = mix(wetBoard, vec3(0.7, 0.74, 0.74), white * 0.92);`,
		rough: 'roughnessFactor = mix(0.12, 0.85, white);'
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, gl) => {
		weather.call(material, shader, gl);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec3 aFall;\nvarying vec3 vFall;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFall = aFall;');
	};
	return material;
}
