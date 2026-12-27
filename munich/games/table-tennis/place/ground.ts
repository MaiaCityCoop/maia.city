// What years of running round the tables have done to the meadow: bare earth with grit in it, dug
// out a little at both ends of every table, fraying out into the grass. Water stands in the hollows
// after rain. In autumn leaves lie on it, on the tables and on the benches.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial } from 'three';
import type { HeightAt } from '../../../city/height';
import { weathered } from '../../../engine/surface';
import { toCity } from '../../../modules/play/place';
import { BENCH, BENCHES, PLACE, planeOf, TABLE, TABLES, toBare } from './plan';

/** Metres over the ground, and from corner to corner of the skin. */
const [OVER, STEP] = [0.02, 0.75];
const [WIDE, DEEP] = [6, 9.75];

/** A corner of a slab carries this and its number instead of the way to the meadow. */
const SLAB = 100;
/** Years on a slab of concrete: grime along the rims and under the net, green where water stands,
 * pale where most balls come down, and the grit of the stone. */
const WORN = /* glsl */ `
	float seed = vBare.z * 7.3, px = length(fwidth(own));
	float big = cityNoise(own * 2.1 + seed), mid_ = cityNoise(own * 7.0 + seed), fine_ = cityNoise(own * 33.0 + seed);
	float near_ = smoothstep(0.004, 0.0012, px);
	float grit = (cityHash(floor(own * 260.0) + seed) - 0.5) * near_;
	vec2 rim = vec2(1.36, 0.755) - abs(own);
	float edge = smoothstep(0.2, 0.0, min(rim.x, rim.y) + 0.12 * (mid_ - 0.5));
	float foot = smoothstep(0.13, 0.0, abs(own.x) + 0.07 * (fine_ - 0.5));
	float grime = 0.5 * edge + 0.55 * foot + 0.5 * smoothstep(0.5, 0.78, 0.55 * big + 0.45 * mid_);
	float rubbed = exp(-pow((abs(own.x) - 0.95) / 0.42, 2.0) - pow(own.y / 0.5, 2.0)) * (0.5 + mid_);
	float chip = step(min(rim.x, rim.y), 0.035 * smoothstep(0.7, 0.86, cityNoise(own * 9.0 + seed * 3.0)));
	vec3 dirt = mix(vec3(0.085, 0.078, 0.06), vec3(0.12, 0.135, 0.065), smoothstep(0.35, 0.8, big));
	diffuseColor.rgb = mix(dirt, vec3(0.5, 0.49, 0.45), clamp(rubbed * 0.8 - grime + 0.25 * step(0.0, grit), 0.0, 1.0));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.36), chip);
	diffuseColor.a = clamp(0.62 * grime * (0.7 + 0.6 * fine_) + 0.16 * rubbed + 0.5 * abs(grit), 0.0, 0.8);
	diffuseColor.a = max(diffuseColor.a, chip);
	puddle = uWet * smoothstep(0.45, 0.6, big);
	diffuseColor.a = max(diffuseColor.a, 0.4 * puddle);`;
const EARTH = /* glsl */ `
	float big = cityNoise(vCity.xz * 0.5), mid_ = cityNoise(vCity.xz * 1.9 + 7.0), fine_ = cityNoise(vCity.xz * 11.0);
	float px = length(fwidth(vCity.xz));
	vec2 bent = mat2(0.79, 0.61, -0.61, 0.79) * vCity.xz + vec2(0.014 * fine_, 0.02 * mid_);
	float coarse = cityNoise(bent * 29.0);
	vec2 again = mat2(0.42, 0.91, -0.91, 0.42) * bent + 0.005 * coarse;
	// Each fades before a pixel is as large as its grains, or it would weave a pattern far away.
	float powder = mix(cityNoise(bent * 163.0), 0.5, smoothstep(0.001, 0.003, px));
	float dust = mix(0.55 * cityNoise(again * 71.0) + 0.45 * powder, 0.5, smoothstep(0.002, 0.007, px));
	float grain = mix(0.3 * coarse + 0.7 * dust, 0.5, smoothstep(0.006, 0.02, px));
	vec2 spot = floor(bent * 30.0);
	vec2 lies = 0.3 + 0.4 * vec2(cityHash(spot + vec2(17.0, 0.0)), cityHash(spot + vec2(41.0, 0.0)));
	float wide_ = 0.08 + 0.2 * cityHash(spot);
	float pebble = smoothstep(wide_, 0.6 * wide_, distance(fract(bent * 30.0), lies))
		* (cityHash(spot + vec2(5.0, 9.0)) - 0.42) * smoothstep(0.008, 0.003, px);
	// Shoes have scuffed it: short smears, heel marks, and small stones that lie loose on top.
	float scuff = cityNoise(vec2(dot(bent, vec2(0.8, 0.6)) * 3.1, dot(bent, vec2(-0.6, 0.8)) * 9.0) + 3.0 * mid_);
	vec2 heap = floor(bent * 9.0);
	vec2 rests = 0.25 + 0.5 * vec2(cityHash(heap + vec2(3.0, 8.0)), cityHash(heap + vec2(29.0, 2.0)));
	float big_ = 0.04 + 0.12 * cityHash(heap + vec2(7.0, 7.0)) * cityHash(heap + vec2(6.0, 1.0));
	float stone = smoothstep(big_, 0.72 * big_, distance(fract(bent * 9.0), rests)) * step(0.8, cityHash(heap));
	// Where one stands to strike: a hollow at both ends of each table.
	float row = abs(fract(own.y / 3.0 + 0.5) - 0.5) * 3.0;
	float hollow = exp(-pow((abs(own.x) - 2.1) / 0.62, 2.0) - pow(row / 0.8, 2.0)) * step(abs(own.y), 7.5);
	vec3 soil = mix(vec3(0.19, 0.145, 0.096), vec3(0.4, 0.325, 0.225), 0.3 * big + 0.4 * mid_ + 0.3 * fine_);
	// Dry dust is pale where shoes have ground it, darker crumbs lie under the tables.
	soil = mix(soil, vec3(0.45, 0.385, 0.285), 0.45 * hollow + 0.18 * smoothstep(0.3, -0.8, vBare.z));
	float under = smoothstep(1.35, 1.0, abs(own.x)) * smoothstep(0.75, 0.5, row) * step(abs(own.y), 7.0);
	soil *= (1.0 - 0.2 * under) * (0.8 + 0.8 * (grain - 0.5) + 0.8 * pebble + 0.12 * fine_ + 0.16 * scuff);
	soil = mix(soil, vec3(0.36, 0.33, 0.28) * (0.5 + 0.6 * cityHash(heap + vec2(11.0, 4.0))), 0.7 * stone);
	diffuseColor.rgb = soil;
	puddle = uWet * smoothstep(0.62, 0.8, hollow * 0.9 + 0.3 * mid_);
	diffuseColor.rgb *= 1.0 - 0.45 * puddle;
	float frayed = vBare.z + 0.75 * (0.5 * mid_ + 0.34 * fine_ + 0.16 * coarse - 0.5);
	diffuseColor.a = 1.0 - smoothstep(-0.12, 0.34, frayed);
`;
const LOOK = /* glsl */ `
	vec2 own = vBare.xy;
	float puddle = 0.0;
	if (vBare.z > 50.0) {${WORN}
	} else {${EARTH}
	}
	if (diffuseColor.a < 0.02) discard;`;

function skin(): MeshStandardMaterial {
	const own = weathered(new MeshStandardMaterial({ roughness: 0.96, transparent: true }), {
		...{ soak: 0.42, film: 0.5, head: 'varying vec3 vBare;', colour: LOOK },
		rough: 'roughnessFactor = mix(roughnessFactor, 0.06, puddle);'
	});
	Object.assign(own, { depthWrite: false, polygonOffset: true });
	Object.assign(own, { polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
	const weather = own.onBeforeCompile;
	own.onBeforeCompile = (shader, renderer) => {
		weather.call(own, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec3 aBare;\nvarying vec3 vBare;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBare = aBare;');
	};
	own.customProgramCacheKey = () => 'bare ground round the stone tables';
	return own;
}

type Corners = { at: number[]; bare: number[]; index: number[] };
/** What years have left on each slab lies on it as a skin of its own. */
function slabs({ at, bare, index }: Corners, plane: (x: number, z: number) => number): void {
	const [long, wide] = [TABLE.long / 2 - 0.012, TABLE.wide / 2 - 0.012];
	TABLES.forEach((tz, i) => {
		const k = at.length / 3;
		for (const [x, z] of [
			[-long, -wide],
			[-long, wide],
			[long, wide],
			[long, -wide]
		] as const) {
			at.push(x, plane(0, tz) + TABLE.high + 0.0025, tz + z);
			bare.push(x, z, SLAB + i);
		}
		index.push(k, k + 1, k + 2, k, k + 2, k + 3);
	});
}

/** The skin over the meadow, in the metres of the place, `zero` being its own height. */
export function bareGround(height: HeightAt, zero: number): Mesh {
	const [nx, nz] = [Math.round((WIDE * 2) / STEP), Math.round((DEEP * 2) / STEP)];
	const corners: Corners = { at: [], bare: [], index: [] };
	const { at, bare, index } = corners;
	for (let j = 0; j <= nz; j++)
		for (let i = 0; i <= nx; i++) {
			const [x, z] = [-WIDE + 0.6 + i * STEP, -DEEP + j * STEP];
			const c = toCity(PLACE, x, z);
			at.push(x, height(c.x, c.z) - zero + OVER, z);
			bare.push(x, z, toBare(x, z));
			if (!i || !j) continue;
			const k = j * (nx + 1) + i;
			const four = [k - nx - 2, k - nx - 1, k - 1, k];
			if (four.every((n) => bare[n * 3 + 2]! > 0.9)) continue;
			index.push(four[0]!, four[2]!, four[1]!, four[1]!, four[2]!, four[3]!);
		}
	slabs(corners, planeOf(height));
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setAttribute('aBare', new BufferAttribute(new Float32Array(bare), 3));
	g.setIndex(index);
	g.computeVertexNormals();
	const mesh = new Mesh(g, skin());
	mesh.name = 'bare ground round the stone tables';
	mesh.receiveShadow = true;
	return mesh;
}

/** Always the same dice, so that a picture taken twice is the same picture. */
const dice = (seed: number) => () => {
	seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
	return seed / 2 ** 32;
};
/** Half a leaf from stalk to tip: how far along, how wide. */
const LEAF = [
	[0, 0.02],
	[0.22, 0.3],
	[0.5, 0.42],
	[0.78, 0.24],
	[1, 0]
] as const;
const HUES = [0xb9812a, 0xa8641f, 0x7d4a1e, 0xc79a35, 0x8f3d1c, 0x6a4a26, 0xb5922f];

type Lying = { x: number; y: number; z: number; lean: number };
function spots(plane: (x: number, z: number) => number): Lying[] {
	const roll = dice(77);
	const out: Lying[] = [];
	for (const tz of TABLES) {
		const y = plane(0, tz) + TABLE.high + 0.005;
		// The wind lays them against the steel of the net.
		for (let i = 0; i < 26; i++) {
			const near = roll() < 0.55 ? 0.03 + 0.16 * roll() ** 2 : 0.1 + 1.2 * roll();
			const x = near * (roll() < 0.62 ? -1 : 1);
			out.push({ x, y: y + 0.012 * roll(), z: tz + (roll() - 0.5) * 1.45, lean: 0.35 });
		}
	}
	for (const b of BENCHES)
		for (let i = 0; i < 9; i++) {
			const [x, z] = [b.x - 0.07 + (roll() - 0.5) * 0.3, b.z + (roll() - 0.5) * BENCH.long];
			out.push({ x, y: plane(b.x, b.z) + BENCH.seat, z, lean: 0.25 });
		}
	while (out.length < 900) {
		const [x, z] = [(roll() - 0.45) * 12, (roll() - 0.5) * 19];
		// Few stay where people run, most gather under the tables and at the rim.
		const under = Math.abs(x) < 1.2 && TABLES.some((tz) => Math.abs(z - tz) < 0.7);
		const rim = toBare(x, z);
		if (rim > 1.4 || roll() > (under ? 0.75 : rim > -0.5 ? 0.8 : 0.22)) continue;
		out.push({ x, y: plane(x, z) + 0.03 + 0.012 * roll(), z, lean: 0.3 });
	}
	return out;
}

export function leaves(height: HeightAt): Mesh {
	const roll = dice(5);
	const [at, ink]: [number[], number[]] = [[], []];
	for (const { x, y, z, lean } of spots(planeOf(height))) {
		const [long, turn] = [0.055 + 0.05 * roll(), roll() * Math.PI * 2];
		const [c, s, curl, tip] = [
			Math.cos(turn),
			Math.sin(turn),
			lean * roll(),
			(roll() - 0.3) * lean
		];
		const hue = HUES[Math.floor(roll() * HUES.length)]!;
		const shade = 0.6 + 0.5 * roll();
		const paint = [16, 8, 0].map((b) => (((hue >> b) & 255) / 255) ** 2.2 * shade);
		const corner = (u: number, w: number) => {
			const [a, b] = [(u - 0.5) * long, w * long];
			at.push(
				x + a * c - b * s,
				y + Math.abs(b) * curl + a * tip * 0.5 + 0.02 * tip,
				z + a * s + b * c
			);
			ink.push(...paint);
		};
		for (let i = 1; i < LEAF.length; i++) {
			const [[u, p], [v, q]] = [LEAF[i - 1]!, LEAF[i]!];
			for (const side of [-1, 1])
				for (const [a, b] of [
					[u, 0],
					[u, p * side],
					[v, q * side],
					[u, 0],
					[v, q * side],
					[v, 0]
				] as const)
					corner(a, b);
		}
	}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setAttribute('color', new BufferAttribute(new Float32Array(ink), 3));
	g.computeVertexNormals();
	const paper = new MeshStandardMaterial({ roughness: 0.8, vertexColors: true, side: DoubleSide });
	const mesh = new Mesh(g, weathered(paper, { snow: false }));
	mesh.name = 'leaves on the stone tables';
	mesh.receiveShadow = true;
	return mesh;
}
