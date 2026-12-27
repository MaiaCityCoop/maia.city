// What things in the beer garden are made of: varnished boards with years of glasses on them,
// painted steel, gravel under a hundred thousand feet. Photographs from engine/materials give the
// grain; the wear on top is worked out from where a thing stands, so no two tables look alike.
import { CustomBlending, DoubleSide, MeshStandardMaterial, OneFactor, ZeroFactor } from 'three';
import { material, type MaterialName } from '../../materials';
import { shared, weathered } from '../../surface';

/** Rings that wet glasses leave: in every third of a metre there may be one, half of it wiped. */
const RINGS = /* glsl */ `
float glassRings(vec2 at) {
	float all = 0.0;
	for (int k = 0; k < 2; k++) {
		vec2 p = at * 3.1 + float(k) * vec2(0.37, 0.61);
		vec2 cell = floor(p);
		float luck = cityHash(cell + float(k) * 7.0);
		if (luck > 0.55) continue;
		vec2 middle = vec2(cityHash(cell + 3.1), cityHash(cell + 9.7)) * 0.66 + 0.17;
		vec2 off = (p - cell - middle) / 3.1;
		float far = length(off);
		float r = 0.043 + 0.008 * cityHash(cell + 5.3);
		float thin = max(fwidth(far), 0.0016);
		float ring = 1.0 - smoothstep(0.0, thin + 0.0012, abs(far - r) - 0.0012);
		float wiped = smoothstep(0.25, 0.7, cityNoise(off * 31.0 + cell));
		all = max(all, ring * wiped * (0.35 + 0.65 * luck / 0.55));
	}
	return all;
}`;

const WORN = /* glsl */ `
	float lying = smoothstep(0.7, 0.95, normalize(vUpward).y);
	// Narrow boards glued side by side, each from a tree of its own, a dark line between them.
	float board = photoAt.x / BOARD;
	float own = cityHash(vec2(floor(board), floor(vTable * 977.0)));
	// Most tops are honey under new varnish; every fifth is an old one, red-brown and worn grey.
	float old = smoothstep(0.78, 0.82, fract(vTable * 57.0));
	diffuseColor.rgb *= mix(vec3(0.92, 0.9, 0.87), vec3(1.06, 1.05, 1.03), own);
	diffuseColor.rgb *= mix(vec3(0.94), vec3(1.05, 1.08, 1.16), fract(vTable * 91.0));
	diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.42, 0.46), old);
	float joint = abs(fract(board) - 0.5) * 2.0;
	float soft = max(fwidth(board) * 2.0, 0.02);
	diffuseColor.rgb *= 1.0 - (0.24 + 0.36 * old) * smoothstep(1.0 - soft - 0.012, 1.0, joint) * min(1.0, 0.03 / soft);
	// Varnish goes where elbows, trays and rain have been: first along the grain, in dark streaks.
	float used = cityNoise(vCity.xz * 0.47 + 11.0) * 0.5 + cityNoise(vCity.xz * 2.9) * 0.3
		+ cityNoise(vCity.xz * 11.0) * 0.2;
	float wide = max(fwidth(photoAt.x), 0.0001);
	float close = 1.0 - smoothstep(0.0015, 0.006, wide);
	float grain = cityNoise(vec2(photoAt.x * 150.0, photoAt.y * 2.6)) * 0.62
		+ cityNoise(vec2(photoAt.x * 390.0, photoAt.y * 7.0)) * 0.38;
	float bare = lying * smoothstep(0.44, 0.72, mix(0.5, grain, close) * 0.55 + used * 0.62 - 0.02);
	vec3 weatheredWood = vec3(0.125, 0.105, 0.088) * (0.6 + 0.9 * grain);
	diffuseColor.rgb = mix(diffuseColor.rgb, weatheredWood, bare * (0.1 + 0.6 * old));
	diffuseColor.rgb *= 0.84 + 0.3 * cityNoise(vCity.xz * 0.8 + 4.0);
	// The varnish is worn pale right at the edges of the grain.
	diffuseColor.rgb *= 1.0 + (0.07 + 0.1 * old) * smoothstep(0.3, 0.6, grain) * (1.0 - bare) * lying * close;
	// Dirt keeps to the lee of the edges and to the underside.
	diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.4, 0.5, normalize(vUpward).y));
	float ring = lying * glassRings(vCity.xz);
	diffuseColor.rgb *= 1.0 - 0.34 * ring;
`;

/** Table tops and benches. */
export function boards(colour = 0xc79463): MeshStandardMaterial {
	const m = material('oak', {
		...{ map: 'uv', colour, rough: 0.58, bumps: 0.7 },
		weather: {
			...{ soak: 0.42, film: 0.1, head: `varying float vTable;\n${RINGS}` },
			colour: WORN.replaceAll('BOARD', '0.14'),
			rough:
				'roughnessFactor = clamp(roughnessFactor + bare * 0.25 * old - ring * 0.12, 0.08, 1.0);'
		}
	});
	m.vertexColors = true;
	// Every table shows its own piece of the picture, moved by whole boards.
	return also(m, 'table', (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying float vTable;')
			.replace(
				'vPhotoAt = uv;',
				`vTable = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
				vPhotoAt = uv + vec2(0.14 * floor(vTable * 23.0), vTable * 17.0);`
			);
	});
}

/**
 * Whatever is built once and only stands: timber, slabs, plaster, stones, tiles. All of them share
 * one program, because a browser needs a good part of a second for each new one.
 */
export function built(name: MaterialName, colour: number, rough?: number): MeshStandardMaterial {
	const m = material(name, { map: 'uv', colour, rough, weather: { soak: 0.36, film: 0.2 } });
	m.vertexColors = true;
	return m;
}

/** Paint or bare metal in one plain colour; the shape's own tint may change it. */
export function painted(colour: number, rough = 0.5, metal = 0): MeshStandardMaterial {
	const m = weathered(
		new MeshStandardMaterial({ color: colour, roughness: rough, metalness: metal }),
		{ soak: 0.08, film: 0.14 }
	);
	m.vertexColors = true;
	return m;
}

/** Leaves lying about; both sides show. */
export function leaves(): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.72, side: DoubleSide }), {
		...{ soak: 0.4, film: 0.3, snow: false },
		colour: 'diffuseColor.rgb *= 0.75 + 0.5 * cityNoise(vCity.xz * 160.0);'
	});
	m.vertexColors = true;
	return m;
}

type Compile = MeshStandardMaterial['onBeforeCompile'];
/** Adds a change to a material's shader after all the others, under a name of its own. */
export function also(m: MeshStandardMaterial, name: string, change: Compile): MeshStandardMaterial {
	const [before, key] = [m.onBeforeCompile, m.customProgramCacheKey()];
	m.onBeforeCompile = (shader, renderer) => {
		before.call(m, shader, renderer);
		change(shader, renderer);
	};
	m.customProgramCacheKey = () => `${key} ${name}`;
	return m;
}

/**
 * Cloth, beer and paper let light through: what falls on the far side glows on this one, most of
 * all when one looks towards the sun. `clear` metres towards the sun a thing no longer stands in
 * its own shadow.
 */
export function glowing(
	m: MeshStandardMaterial,
	through: readonly [number, number, number],
	{ back = 0.6, against = 1.2, narrow = 5, clear = 0.2, own = false } = {}
): MeshStandardMaterial {
	const n = (v: number) => v.toFixed(3);
	const code = /* glsl */ `
#include <lights_physical_pars_fragment>
#undef RE_Direct
void RE_Direct_Through(const in IncidentLight directLight, const in vec3 geometryPosition,
	const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
	const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir,
		geometryClearcoatNormal, material, reflectedLight);
	float behind = max(-dot(geometryNormal, directLight.direction), 0.0);
	float at = pow(saturate(dot(-geometryViewDir, directLight.direction)), ${n(narrow)});
	reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * vec3(${through.map(n).join(', ')})
		* ${own ? 'material.diffuseColor *' : ''} throughShare * (behind * ${n(back)} + at * ${n(against)});
}
#define RE_Direct RE_Direct_Through`;
	return also(m, `through ${[through, back, against, narrow, clear, own].join()}`, (shader) => {
		Object.assign(shader.uniforms, { uSun: shared.uSun });
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nuniform vec3 uSun;')
			.replace(
				'#include <worldpos_vertex>',
				`#include <worldpos_vertex>
				#ifdef USE_SHADOWMAP
					worldPosition.xyz += uSun * ${n(clear)};
				#endif`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nfloat throughShare = 1.0;')
			.replace('#include <lights_physical_pars_fragment>', code);
	});
}

/**
 * Light beer in a glass, foam on top (the corner's blue tells which). A full glass is a lens: it
 * shows the brightness from behind it, turned round, less what so much beer swallows.
 */
export function beer(): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.12 }), { snow: false, soak: 0 });
	m.vertexColors = true;
	glowing(m, [0.95, 0.38, 0.02], { back: 0.3, against: 0.85, narrow: 7, clear: 0.14 });
	return also(m, 'beer', (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <emissivemap_fragment>',
			`#include <emissivemap_fragment>
				float foam = step(0.3, vColor.b);
				throughShare = mix(1.0, 0.4, foam);
				roughnessFactor = mix(roughnessFactor, 0.85, foam);
				#ifdef ENVMAP_TYPE_CUBE_UV
				if (foam < 0.5) {
					vec3 ray = -normalize(vViewPosition);
					vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
					vec3 flatRay = normalize(ray - up * dot(ray, up));
					vec3 right = normalize(cross(flatRay, up));
					vec3 n = normalize(vNormal);
					float s = clamp(dot(n, right), -0.98, 0.98);
					float inner = asin(s / 1.34);
					float bend = -2.0 * (asin(s) - inner);
					vec3 out3 = normalize(flatRay * cos(bend) + right * sin(bend) + up * dot(ray, up) * 0.7);
					vec3 far = (vec4(out3, 0.0) * viewMatrix).xyz;
					vec3 seen = textureCubeUV(envMap, envMapRotation * far, 0.35).rgb * envMapIntensity;
					float chord = 0.094 * cos(inner);
					vec3 kept = exp(-vec3(1.9, 9.4, 46.0) * chord);
					// Bubbles and the foam above keep it from ever being quite clear.
					// Towards its rim a round glass shows what stands beside it: dark.
					float rim = 1.0 - 0.6 * smoothstep(0.55, 1.0, abs(s));
					totalEmissiveRadiance += seen * kept * rim * 0.46 * vColor.r / 0.5;
				}
				#endif`
		);
	});
}

/** The glass itself is only what it reflects, laid over whatever is behind it. */
export function glass(): MeshStandardMaterial {
	const m = weathered(
		new MeshStandardMaterial({ color: 0x030404, roughness: 0.06, transparent: true }),
		{ snow: false, soak: 0, film: 0.05 }
	);
	m.vertexColors = true;
	return onlyShine(m);
}
/** Adds light to the picture and leaves its alpha, which holds the share of the sun, alone. */
export function onlyShine(m: MeshStandardMaterial): MeshStandardMaterial {
	m.transparent = true;
	m.depthWrite = false;
	m.blending = CustomBlending;
	m.blendSrc = m.blendDst = m.blendDstAlpha = OneFactor;
	m.blendSrcAlpha = ZeroFactor;
	return m;
}

/** Roof metal in bays half a metre wide with standing seams, streaked where water runs down. */
export function sheets(): MeshStandardMaterial {
	const m = material('zinc', {
		...{ map: 'uv', colour: 0x756c5e, rough: 0.6 },
		weather: {
			...{ soak: 0.16, film: 0.2 },
			colour: /* glsl */ `
				float bay = photoAt.x / 0.52;
				float seam = abs(fract(bay) - 0.5) * 2.0;
				float wide = max(fwidth(bay) * 2.0, 0.03);
				float line = smoothstep(1.0 - 0.07 - wide, 1.0 - 0.02, seam) * min(1.0, 0.1 / wide);
				float own = cityHash(vec2(floor(bay), floor(photoAt.y / 2.9 + cityHash(vec2(floor(bay), 3.0)))));
				float runs = cityNoise(vec2(photoAt.x * 5.0, photoAt.y * 0.35));
				float stain = cityNoise(vec2(photoAt.x * 0.9, photoAt.y * 0.22) + 7.0);
				diffuseColor.rgb *= 0.84 + 0.2 * own;
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.18, 0.155), 0.5 * runs * stain);
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.085, 0.07), 0.5 * smoothstep(0.45, 0.8, stain) * (1.0 - runs));
				diffuseColor.rgb *= 1.0 - 0.42 * line;`
		}
	});
	m.vertexColors = true;
	m.side = DoubleSide;
	return m;
}

/** Windows: the sky by day, warm rooms by night; as bright and as warm as a corner's tint says. A
 * tint with more blue than red is the light of tubes, and those burn all day. */
export function panes(): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ color: 0x15171a, roughness: 0.07 }), {
		...{ snow: false, soak: 0, film: 0.05 },
		glow: /* glsl */ `
			float lamp = 0.35 + 0.65 * cityNoise(vCity.xz * 0.7 + vCity.y);
			float curtain = 0.55 + 0.45 * smoothstep(0.3, 0.7, cityNoise(vec2((vCity.x + vCity.z) * 4.0, 2.0)));
			totalEmissiveRadiance += vColor.rgb * vec3(1.0, 0.6, 0.27) * lamp * curtain
				* (0.025 + 0.5 * step(vColor.r * 1.5, vColor.b) + 1.1 * uNight);`
	});
	m.vertexColors = true;
	return m;
}

/** Awnings, umbrellas, flags: woven cloth in the colour of its corner and its instance. */
export function cloth(): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.92, side: DoubleSide }), {
		...{ soak: 0.3, film: 0.5 },
		colour: 'diffuseColor.rgb *= 0.9 + 0.16 * cityNoise(vCity.xz * 1.3 + vCity.y * 2.0);'
	});
	m.vertexColors = true;
	return glowing(m, [1.15, 1, 0.8], {
		back: 0.75,
		against: 0.5,
		narrow: 3,
		clear: 0.45,
		own: true
	});
}

/** The white and blue lozenges of the country's flag, leaning as they do on it. */
export function lozenges(): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.8, side: DoubleSide }), {
		...{ soak: 0.3, film: 0.5, head: 'varying vec2 vCloth;' },
		colour: /* glsl */ `
			vec2 at = vec2(vCloth.x / 0.245, vCloth.y / 0.42);
			at.y += at.x * 0.28;
			vec2 cross = vec2(at.x + at.y, at.x - at.y);
			vec2 soft = max(fwidth(cross), vec2(0.002));
			vec2 wave = clamp((abs(fract(cross * 0.5) - 0.5) - 0.25) / soft * 2.0, -1.0, 1.0);
			float white = 0.5 + 0.5 * wave.x * wave.y;
			diffuseColor.rgb = mix(vec3(0.025, 0.2, 0.56), vec3(0.8, 0.81, 0.82), white);`
	});
	glowing(m, [1, 1, 1], { back: 0.7, against: 0.5, narrow: 3, clear: 0.3, own: true });
	return also(m, 'flag', (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vCloth;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = uv;');
	});
}

/** Milky lantern glass and light bulbs: dull by day, `strength` times bright once it gets dark. */
export function lamplit(strength: number): MeshStandardMaterial {
	const m = new MeshStandardMaterial({ color: 0xaaa89e, roughness: 0.35 });
	m.emissive.setRGB(1, 0.64, 0.33);
	m.emissiveIntensity = strength;
	m.vertexColors = true;
	const glow = 'totalEmissiveRadiance *= smoothstep(0.15, 0.4, uNight) * vColor.r;';
	return weathered(m, { snow: false, soak: 0, glow });
}
