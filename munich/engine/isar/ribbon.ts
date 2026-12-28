// The paths as they are worn: gravel or old asphalt in the middle, thinning out into the grass on
// both sides, with the tracks people have trodden from them down to the water. They lie as one thin
// skin over the city's own paths, whose edges the map has cut with a knife.
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import type { Pt } from '../../city/geo';
import { made } from '../render/queue';
import { weathered } from '../surface';
import type { Floor } from './floor';
import { fine, type Way } from './ways';

/** Metres the worn edge reaches out over the grass at most, and the skin's height over the ground. */
const EDGE = 1.15;
const OVER = 0.022;
/** What a path is made of, as the shader is told it. */
export const MADE = { gravel: 0, asphalt: 1, trodden: 2 } as const;
export type Skin = { line: readonly Pt[]; half: number; made: number };

const LOOK = /* glsl */ `
	float off_ = abs(vWay.x), half_ = vWay.y, made_ = vWay.z;
	float big = cityNoise(vCity.xz * 0.45), mid_ = cityNoise(vCity.xz * 1.9 + 7.0), fine_ = cityNoise(vCity.xz * 11.0);
	// Noise on a square grid shows its weave from a man's height; turned and bent it looks strewn.
	float px = length(fwidth(vCity.xz));
	vec2 turned = mat2(0.79, 0.61, -0.61, 0.79) * vCity.xz + vec2(0.014 * fine_, 0.02 * mid_);
	float coarse = cityNoise(turned * 29.0);
	vec2 again = mat2(0.42, 0.91, -0.91, 0.42) * turned + 0.005 * coarse;
	float dust = mix(cityNoise(again * 71.0), 0.5, smoothstep(0.003, 0.011, px));
	float grain = mix(0.5 * coarse + 0.5 * dust, 0.5, smoothstep(0.008, 0.028, px));
	// Single pebbles lie on it, pale and dark, one to every three centimetres.
	vec2 spot = floor(turned * 36.0);
	vec2 lies = 0.3 + 0.4 * vec2(cityHash(spot + vec2(17.0, 0.0)), cityHash(spot + vec2(41.0, 0.0)));
	float wide_ = 0.1 + 0.2 * cityHash(spot);
	float pebble = smoothstep(wide_, 0.6 * wide_, distance(fract(turned * 36.0), lies))
		* (cityHash(spot + vec2(5.0, 9.0)) - 0.42) * 1.6 * smoothstep(0.012, 0.004, px);
	vec3 grit = mix(vec3(0.33, 0.295, 0.235), vec3(0.5, 0.46, 0.385), 0.45 * big + 0.55 * mid_);
	// Feet and wheels keep two lines clean; between and beside them dust and leaves stay.
	float lane = exp(-pow((off_ - half_ * 0.45) / (half_ * 0.3), 2.0));
	grit *= 0.84 + 0.16 * lane + 0.34 * (grain - 0.5) + 0.2 * pebble;
	vec3 tar = mix(vec3(0.155, 0.15, 0.142), vec3(0.235, 0.226, 0.21), 0.6 * big + 0.4 * mid_) * (0.88 + 0.3 * (grain - 0.5));
	tar *= 1.0 - 0.45 * smoothstep(0.02, 0.0, abs(mid_ - 0.5) - 0.004) * step(0.55, big);
	vec3 soil = mix(vec3(0.2, 0.158, 0.108), vec3(0.34, 0.285, 0.205), 0.5 * mid_ + 0.5 * fine_) * (0.86 + 0.3 * (grain - 0.5));
	float hem = smoothstep(half_ - 0.35, half_ + 0.35, off_ + 0.5 * (mid_ - 0.5));
	vec3 way = made_ > 1.5 ? soil : mix(made_ > 0.5 ? tar : grit, mix(soil, grit, 0.35), hem);
	diffuseColor.rgb = way;
	float ragged = off_ - half_ - 0.95 * (0.5 * mid_ + 0.32 * fine_ + 0.18 * big) + 0.12;
	float cover_ = 1.0 - smoothstep(-0.16, 0.2, ragged);
	if (made_ > 1.5) cover_ *= 0.35 + 0.65 * smoothstep(0.3, 0.6, big * 0.4 + mid_ * 0.6);
	diffuseColor.a = cover_ * vWay.w;
	if (diffuseColor.a < 0.02) discard;`;

function skinned(): MeshStandardMaterial {
	const own = weathered(new MeshStandardMaterial({ roughness: 0.95, transparent: true }), {
		soak: 0.4,
		film: 0.3,
		head: 'varying vec4 vWay;',
		colour: LOOK
	});
	own.depthWrite = false;
	own.polygonOffset = true;
	own.polygonOffsetFactor = -1;
	own.polygonOffsetUnits = -4;
	const weather = own.onBeforeCompile;
	own.onBeforeCompile = (shader, renderer) => {
		weather.call(own, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec4 aWay;\nvarying vec4 vWay;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = aWay;');
	};
	own.customProgramCacheKey = () => 'worn paths by the river';
	return own;
}

const HARD = new Set<string>([
	...['pavement', 'road', 'kerb', 'setts', 'plates', 'slabs', 'yard', 'lane', 'bank'],
	...['platform', 'redlane', 'gutter', 'tactile', 'symbol', 'trackpad']
]);

/** The points a skin needs: one every few metres, and every bend. */
function sparse(line: readonly Pt[]): Pt[] {
	const all = fine(line, 2.5);
	const out: Pt[] = [all[0]!];
	for (let i = 1; i < all.length - 1; i++) {
		const [a, b, c] = [out.at(-1)!, all[i]!, all[i + 1]!];
		const [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
		const [run, on] = [Math.hypot(ux, uz), Math.hypot(vx, vz)];
		const bend = Math.abs(ux * vz - uz * vx) / (run * on || 1);
		if (run > 4 || bend > 0.06) out.push(b);
	}
	if (all.length > 1) out.push(all.at(-1)!);
	return out;
}

/** Points of the lines laid in one go. */
const AT_ONCE = 250;

/** Where across a path its corners lie, as shares of its reach. */
const ACROSS = [-1, -0.5, 0, 0.5, 1] as const;

export const shapeOf = (skins: readonly Skin[], floor: Floor): BufferGeometry =>
	made(shaping(skins, floor));

function* shaping(skins: readonly Skin[], floor: Floor): Generator<void, BufferGeometry> {
	const [at, way, index]: number[][] = [[], [], []];
	let seen = 0;
	for (const { line, half, made } of skins) {
		const points = made === MADE.trodden ? line : sparse(line);
		const reach = half + EDGE;
		if ((seen += points.length) > AT_ONCE) {
			seen = 0;
			yield;
		}
		points.forEach(([x, z], i) => {
			const [a, b] = [points[Math.max(i - 1, 0)]!, points[Math.min(i + 1, points.length - 1)]!];
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const [rx, rz] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
			// A trodden track fades out at both ends, a path only meets the next one.
			const ends = Math.min(i, points.length - 1 - i);
			const full = made === MADE.trodden ? Math.min((ends + 0.4) / 1.6, 1) : 1;
			// On paving the city's own path is right; only a side that lies in the green is worn.
			const green = [-1, 1].map((side) => {
				const kind = floor.kind(x + rx * side * (half + 0.9), z + rz * side * (half + 0.9));
				return kind && HARD.has(kind) ? 0 : 1;
			});
			const first = at.length! / 3;
			for (const t of ACROSS) {
				const side = t < 0 ? green[0]! : t > 0 ? green[1]! : Math.max(...green);
				const [px, pz] = [x + rx * t * reach, z + rz * t * reach];
				at!.push(px, floor.at(px, pz) + OVER, pz);
				way!.push(t * reach, half, made, full * side);
			}
			if (!i) return;
			const run = Math.hypot(x - points[i - 1]![0], z - points[i - 1]![1]);
			for (let k = 0; k < ACROSS.length - 1; k++) {
				const [p, q] = [first - ACROSS.length + k, first + k];
				// A skin hangs over no wall: where the ground drops at once it is cut.
				const high = [p, p + 1, q, q + 1].map((n) => at![n * 3 + 1]!);
				if (Math.max(...high) - Math.min(...high) > 0.2 + 0.42 * run) continue;
				index!.push(p, p + 1, q, p + 1, q + 1, q);
			}
		});
	}
	yield;
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at!), 3));
	g.setAttribute('aWay', new BufferAttribute(new Float32Array(way!), 4));
	g.setIndex(index!);
	g.computeVertexNormals();
	return g;
}

export const layPaths = (skins: readonly Skin[], floor: Floor): Mesh =>
	made(layingPaths(skins, floor));

/** The same path by path, for a picture that is running already. */
export function* layingPaths(skins: readonly Skin[], floor: Floor): Generator<void, Mesh> {
	const mesh = new Mesh(yield* shaping(skins, floor), skinned());
	mesh.name = 'worn paths by the river';
	mesh.receiveShadow = true;
	mesh.renderOrder = 1;
	return mesh;
}
export const skinsOf = (ways: readonly Way[]): Skin[] =>
	ways
		.filter((w) => !w.steps && w.line.every(([, z]) => z > 644))
		.map(({ line, half, cycle }) => ({
			line,
			half,
			made: cycle ? MADE.asphalt : MADE.gravel
		}));
