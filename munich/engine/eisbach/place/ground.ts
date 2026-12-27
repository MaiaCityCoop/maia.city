// The ground on both banks: trodden earth on the ledge, a slope of leaf mould and roots, asphalt
// paths, and behind the deck the shallow brown water over concrete. The mesh follows the kerbs in
// rows, close together where people stand and wide where the wood begins.
import {
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	MeshStandardMaterial,
	type DataArrayTexture
} from 'three';
import { weathered } from '../../surface';
import { HOME, southOf, WAVE_SEAM_GLSL, waveSeam } from '../seam';
import { bridgeZ, EAST, eastAt, INNER, landAt, WALL, westAt, ZERO } from '../plan';
import { clamp, noise, smooth, type V3 } from './dice';
import { GRIT_GLSL, GRIT_NORMAL, gritOf } from './grit';
import { layerOf } from './sheet';
import { SHADE_GLSL, stone } from './stone';

export const ground = {
	uSheet: { value: null as DataArrayTexture | null },
	/** Share of the ground's leaves that lie there now, and how brown or bright they are. */
	uLitter: { value: 0.5 },
	uBright: { value: 0 }
};

/** Metres from the water's edge at which the rows of points stand. */
const FAR = [
	...[0, 0.36, 0.6, 0.95, 1.35, 1.8, 2.4, 3.1, 3.9, 4.8, 5.8, 7, 8.5, 10.5, 13],
	...[16, 20, 25, 31, 38, 47]
] as const;
const LEDGE = 0.42;
/** Where the outline of the shallows bends. */
const SHALLOW = [-670.1, -671.2, -674.5, -677.5, -680.5, -683, -684.3, -686, -688] as const;
/** Edge of the land in the west where the deck's shallows cut into it. */
function innerAt(z: number): number {
	let x = INNER[0]![0];
	INNER.slice(1).forEach(([bx, bz], i) => {
		const [ax, az] = INNER[i]!;
		x += ((bx - ax) * clamp(az - z, 0, az - bz)) / (az - bz);
	});
	return z > -688 ? x : westAt(z);
}

/** The land without its small bumps. The plan lets the high bank behind the concrete wall sink to the
 * ledge in one smooth ramp; here the wall's end face holds it back, and the step lies inside it. */
function heldAt(x: number, z: number, far: number): number {
	if (x < 911 || z < -684.2 || z > -660) return landAt(x, z);
	if (z > WALL.end) return far < 0.5 ? ZERO + 0.35 : landAt(x, z);
	const low = landAt(x, -682.8);
	const behind = (x - EAST[1]![0]) * 0.835 + (z - WALL.end) * 0.551;
	const bank = smooth(0.12, 0.55, behind) * smooth(-684.2, -682, z);
	return low + (Math.max(ZERO + WALL.top - 0.05, low) - low) * bank;
}

/** Metres this ground runs on under the city's, a little lower, so that no gap opens between them. */
export const SKIRT = 1.6;
const DIP = 0.07;
function dip(x: number, z: number): number {
	const out = Math.max(HOME.west - x, x - HOME.east, HOME.north - z, z - southOf(x));
	return DIP * smooth(-0.1, 1, out);
}

/** Uneven by a hand's breadth, but not where people stand or where a wall holds it. */
function groundAt(x: number, z: number, far: number): number {
	const wild = smooth(0.4, 2.5, far) * (1 - smooth(-3, 0, z - bridgeZ(x)));
	const bumps = (noise(x * 0.9, z * 0.9) - 0.5) * 0.16 + (noise(x * 2.7 + 7, z * 2.7) - 0.5) * 0.07;
	return heldAt(x, z, far) + bumps * wild + (1 - wild) * 0.02 * (noise(x * 2, z * 2) - 0.5);
}

/** How trodden a place is, 0 to 1, and whether it is a paved path. */
export function trodden(x: number, z: number): [feet: number, paved: number] {
	const east = x > 911;
	const far = east ? x - eastAt(z) : innerAt(z) - x;
	const queue = 1 - smooth(east ? 1.7 : 2.2, east ? 3.4 : 5, far);
	const here = smooth(-697, -688, z);
	const patch = noise(x * 0.5, z * 0.5) - 0.5;
	const path = Math.abs(east ? x - (923.6 - 0.016 * (z + 690)) : x - 888.6);
	const paved = east
		? (1 - smooth(1, 1.5, path)) * smooth(-676, -684, z)
		: 1 - smooth(1.6, 2, path);
	return [clamp(queue * (0.35 + 0.65 * here) + patch * 0.7 * queue), paved];
}

type Light = (at: V3, normal: V3) => number;

export function groundGeometry(light: Light, alone = true): BufferGeometry {
	const rows: number[] = [];
	for (let z = -654; z > -777; z -= z > -657 || z < -735 ? 2.4 : z > -696 ? 0.55 : 1.1)
		rows.push(z);
	const wide = FAR.length;
	const n = rows.length * wide * 2;
	const position = new Float32Array((n + SHALLOW.length * 2) * 3);
	const look = new Uint8Array((n + SHALLOW.length * 2) * 4);
	const index: number[] = [];
	let v = 0;
	const put = (at: V3, feet: number, paved: number, shallow: number) => {
		position.set(at, v * 3);
		const seen = light([at[0], at[1] + 0.25, at[2]], [0, 1, 0]);
		look.set(
			[seen, feet, paved, shallow].map((k) => Math.round(clamp(k) * 255)),
			v * 4
		);
		v++;
	};
	for (const east of [false, true])
		rows.forEach((z, r) => {
			FAR.forEach((far, k) => {
				const edge = east ? eastAt(z) + 0.03 : innerAt(z) - 0.03;
				const x = east ? edge + far : edge - far;
				// Under the kerb's own top; a gap beside it would show the void.
				const y = groundAt(x, z, far) - (far < LEDGE ? 0.07 : 0) - (alone ? 0 : dip(x, z));
				put([x, y, z], ...trodden(x, z), 0);
				if (!r || !k) return;
				const [a, b, c, d] = [v - 1, v - 2, v - 2 - wide, v - 1 - wide];
				if (east) index.push(a, b, c, a, c, d);
				else index.push(a, c, b, a, d, c);
			});
		});
	// The shallows: a sheet between the deck's beams and the kerb behind them.
	SHALLOW.forEach((z, r) => {
		put([innerAt(z) - 0.1, ZERO + 0.3, z], 0, 0, 1);
		put([Math.max(westAt(z) - 0.02, innerAt(z)), ZERO + 0.3, z], 0, 0, 1);
		if (r) index.push(v - 4, v - 3, v - 1, v - 4, v - 1, v - 2);
	});
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(position, 3));
	g.setAttribute('look', new BufferAttribute(look, 4, true));
	g.setIndex(index);
	g.computeVertexNormals();
	return g;
}

const HEAD = /* glsl */ `
#define SKIRT ${SKIRT.toFixed(1)}
varying vec4 vLookG;
uniform mediump sampler2DArray uSheet;
uniform float uLeafy, uLitter, uBright;
${WAVE_SEAM_GLSL}
${GRIT_GLSL}
float solidLight = 1.0;
float solidRough = 0.95;
/** Dead leaves: which one lies on top here, and its colour between fresh fallen and rotten. */
vec4 fallen(vec2 at, float share, out vec3 tone) {
	vec4 t = texture(uSheet, vec3(at, ${layerOf('litter')}.0));
	float shown = 1.0 - smoothstep(share - 0.02, share + 0.02, t.b);
	vec3 rot = mix(vec3(0.09, 0.057, 0.037), vec3(0.26, 0.155, 0.09), t.g);
	vec3 bright = mix(vec3(0.24, 0.1, 0.05), vec3(0.8, 0.48, 0.22), t.g * t.g * t.g);
	tone = mix(rot, bright, uBright * (0.45 + 0.55 * fract(t.g * 5.0))) * (0.12 + 1.35 * t.r * t.r)
		* (1.0 + 1.6 * uBright * step(0.74, fract(t.g * 11.0)));
	float turn = t.g * 40.0;
	gritLean = mix(gritLean, vec3(cos(turn), 0.0, sin(turn)) * 0.45, shown);
	return vec4(t.rgb, shown);
}
`;

const COLOUR = /* glsl */ `
	// In the city the rest of it is the city's.
	if (uWaveThere > 0.5 && !atWave(vCity.xz, -SKIRT)) discard;
	vec2 at = vCity.xz;
	// A steep bank is looked at from the side, or its leaves would be drawn out to streaks.
	vec3 faces = normalize(cross(dFdx(vCity), dFdy(vCity)));
	float bank = step(abs(faces.y), 0.66);
	if (bank > 0.5) at = vec2(dot(at, normalize(vec2(-faces.z, faces.x))), 1.2 * vCity.y);
	float feet = vLookG.y, paved = vLookG.z;
	vec3 X = vec3(1.0, 0.0, 0.0), Z = vec3(0.0, 0.0, -1.0);
	float wide = cityNoise(at * 0.33), middle = cityNoise(at * 1.3 + 5.0);
	vec4 t = grit(vec2(at.x, -at.y) / 1.9, ${gritOf('earth')}.0, X, Z, 1.0);
	vec4 fine = grit(vec2(at.y, at.x) * 1.4, ${gritOf('earth')}.0, X, Z, 0.45);
	vec3 made = mix(vec3(0.04, 0.0245, 0.0145), vec3(0.2, 0.128, 0.078), t.a * 0.7 + fine.a * 0.4)
		* (0.7 + 0.6 * wide);
	// Where feet have been the earth is bare, pale when dry and polished when wet.
	made *= mix(1.0, 1.12, feet);
	vec3 leaf_;
	float share = uLitter * mix(1.15, 0.5, smoothstep(0.1, 0.8, feet + 0.4 * (middle - 0.5)))
		* mix(0.75, 1.15, wide) * (1.0 - 0.75 * paved) * (1.0 - 0.6 * bank);
	vec4 top = fallen(at / 1.35 + 0.02 * vec2(middle, wide), share, leaf_);
	made = mix(made, leaf_, top.a);
	// Moss and seedlings in the quiet corners.
	float moss = smoothstep(0.62, 0.85, cityNoise(at * 0.8 + 40.0) * 0.7 + 0.35 * fine.a) * (1.0 - feet) * (1.0 - top.a);
	made = mix(made, vec3(0.08, 0.11, 0.025) * (0.5 + fine.r), moss * 0.7);
	vec3 road = vec3(0.2, 0.185, 0.165) * (0.6 + 0.5 * t.r + 0.35 * (fine.a - 0.5));
	made = mix(made, mix(road, leaf_, top.a * 0.9), smoothstep(0.35, 0.65, paved + 0.15 * (middle - 0.5)));
	// The kerb is splashed all day: dark, and a film of water in every hollow.
	float splash = smoothstep(0.62, 0.18, vCity.y - (${ZERO.toFixed(3)}) - 0.3 + 0.3 * (middle - 0.5) - 0.35 * feet);
	made *= mix(1.0, 0.45, splash);
	solidRough = mix(0.96, 0.16 + 0.5 * t.a, splash * (0.4 + 0.6 * feet));
	// Far off its lumps are finer than a pixel and would only stripe.
	gritLean *= smoothstep(45.0, 9.0, length(vViewPosition));
	if (vLookG.w > 0.5) {
		// Ankle-deep and brown, over concrete with leaves on it; small rings run over it.
		float wave = sin(dot(at, vec2(7.0, 3.0)) + uTime * 1.9 + 3.0 * cityNoise(at * 2.0))
			+ sin(dot(at, vec2(-4.0, 9.0)) - uTime * 2.4 + 4.0 * cityNoise(at * 1.4 + 3.0));
		gritLean = vec3(0.022 * wave, 0.0, 0.03 * (cityNoise(at * 3.0 + uTime * 0.4) - 0.5));
		made = mix(vec3(0.05, 0.029, 0.009), vec3(0.14, 0.085, 0.03), cityNoise(at * 0.9) * 0.7 + 0.3 * middle);
		made = mix(made, leaf_ * 0.5, top.a * 0.6 * smoothstep(0.45, 0.8, middle));
		solidRough = 0.12;
	}
	diffuseColor.rgb = made;
	solidLight = mix(1.0 - (1.0 - vLookG.x) * 0.4, vLookG.x, uLeafy) * (vLookG.w > 0.5 ? 0.75 : 1.0);
`;

export function groundMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.95, side: DoubleSide });
	weathered(material, {
		...{ soak: 0.42, film: 0.2, head: HEAD, colour: COLOUR },
		rough: 'roughnessFactor = solidRough;'
	});
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, stone, ground, waveSeam);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec4 look;\nvarying vec4 vLookG;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLookG = look;');
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${GRIT_NORMAL}`)
			.replace('#include <aomap_fragment>', SHADE_GLSL);
	};
	material.customProgramCacheKey = () => 'eisbach-ground';
	return material;
}
