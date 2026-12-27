// The one material of the whole ground. The kind of a piece picks its colour and picture on the
// way in; the rest is decided point by point in shader/.
import {
	Color,
	type DataArrayTexture,
	type DataTexture,
	MeshStandardMaterial,
	Vector3,
	Vector4,
	type WebGLProgramParametersWithUniforms
} from 'three';
import { CORE } from '../../city/geo';
import { WALK_GLSL, walkSeam } from '../isar/north/plan';
import { SEAM_GLSL, seam } from '../lake/seam';
import { STADIUM_SEAM_GLSL, stadiumSeam } from '../stadium/floor.glsl';
import { weathered } from '../surface';
import { HOLES_GLSL, holes } from '../water/holes';
import { WIESN_SEAM_GLSL, wiesnSeam } from '../wiesn/seam';
import { FIELD, KINDS } from './kinds';
import { PAVE } from './shader/pave';
import { TOOLS } from './shader/tools';
import { WATER } from './shader/water';

const PLACE = /* glsl */ `
#define CITY_X ${CORE.minX.toFixed(1)}
#define CITY_Z ${CORE.minZ.toFixed(1)}
#define CITY_SPAN ${(FIELD.size * FIELD.step).toFixed(1)}
`;

/** Runs where the colour is worked out; everything later in the shader reads `g`. */
const COLOUR = /* glsl */ `
	int kind = int(vPaved.x + 0.5);
	bool upright = vPaved.w > 0.5;
	vec2 at = vCity.xz;
	vec2 grainWay = normalize(vPaved.yz);
	vec2 uv = vec2(dot(at, grainWay), dot(at, vec2(-grainWay.y, grainWay.x)));
	if (upright) uv.y = vCity.y;
	vec2 wide = fwidth(uv);
	float px = max(wide.x, wide.y);
	vec4 near = fieldAt(at);
	vec4 worn = wearAt(at);
	float lane = laneAt(near.r, px);
	bool mixed = !(IS_SETT || upright) && px < 0.6;
	vec4 pic = picture(uv / vPicture.y, vPicture.x, mixed);
	Ground g;
	g.colour = vTone.rgb * pic.b * 2.0;
	g.rough = vTone.a;
	g.metal = 0.0;
	g.slope = (pic.rg * 2.0 - 1.0) * vPicture.z;
	g.wet = uWet;
	g.pool = 0.0;
	g.snow = 0.0;
	if (IS_WATER && !upright) {
		water(g, kind, at, uv, near.b, px);
	} else {
		if (IS_TAR) {
			if (IS_PAINT) {
				// Paint wears off where wheels pass and flakes on the high grains of the tar.
				float gone = smoothstep(0.5, 0.9, pic.a * 0.5 + worn.g * 0.55 + 0.25 * swell(at * 3.0)
					- 0.12 + 0.12 * exp(-pow((lane - 0.25) / 0.09, 2.0)));
				g.colour = mix(g.colour, vec3(0.09, 0.09, 0.095) * pic.b * 2.0, gone * 0.75);
			}
			tar(g, kind, at, uv, worn, lane, px, pic.a);
			if (kind == ${KINDS.findIndex((k) => k.name === 'road')} && !upright) manhole(g, at, max(px, 0.002));
		} else if (IS_SLAB || IS_PLATE || IS_STONE || IS_RIBBED) 
			stones(g, kind, at, uv, grainWay, wide, worn, px);
		else if (IS_GREEN) lawn(g, at, worn, px, pic.a);
		else g.colour *= 0.8 + 0.4 * worn.b;
		if (IS_SETT && !upright) g.colour *= mix(vec3(1.0), vec3(0.93, 0.98, 0.86), smoothstep(0.5, 0.2, pic.a) * worn.g);
		if (IS_STEEL) { g.metal = 0.55; g.rough = 0.3 + 0.25 * worn.g; g.colour *= 0.6 + 0.6 * worn.b; }
		if (IS_GROOVE) g.colour *= 0.6;
		// Dirt and shade where the ground meets a wall, and grit in the gutter.
		float corner = smoothstep(0.0, 0.32, near.a);
		g.colour *= mix(0.62, 1.0, corner);
		if (IS_DRIVEN) g.colour *= mix(0.8, 1.0, smoothstep(0.0, 0.2, near.b));
		if (upright) g.colour *= 0.86;
		if (g.wet > 0.0) rain(g, kind, at, worn, lane, near.b, pic.a);
		snow(g, kind, at, lane, near.b, near.a, pic.a, px);
	}
	float raining = smoothstep(0.93, 1.0, uWet);
	if (raining > 0.0 && px < 0.06 && g.pool > 0.05)
		g.slope += rings(at) * raining * 0.35 * smoothstep(0.06, 0.01, px) * g.pool;
	diffuseColor.rgb = g.colour;
`;

const NORMAL = /* glsl */ `
	#include <normal_fragment_maps>
	{
		vec3 up = normalize(vUpward);
		vec3 along = upright ? vec3(grainWay.x, 0.0, grainWay.y) : normalize(vec3(grainWay.x, 0.0, grainWay.y) - up * dot(up, vec3(grainWay.x, 0.0, grainWay.y)));
		vec3 beside = upright ? vec3(0.0, 1.0, 0.0) : cross(along, up);
		if (IS_WATER && !upright) { along = vec3(-1.0, 0.0, 0.0); beside = vec3(0.0, 0.0, -1.0); }
		normal = normalize((viewMatrix * vec4(up + along * g.slope.x + beside * g.slope.y, 0.0)).xyz);
	}
`;

/** Without a picture of the sky to reflect, water and wet stone mirror its two known colours. */
const GLOW = /* glsl */ `
	#ifndef USE_ENVMAP
	{
		vec3 seen = normalize(cameraPosition - vCity);
		vec3 up = inverseTransformDirection(normal, viewMatrix);
		float graze = pow(1.0 - clamp(dot(seen, up), 0.0, 1.0), 5.0);
		float mirror = (0.02 + 0.98 * graze) * smoothstep(0.5, 0.05, g.rough) * (1.0 - g.metal);
		vec3 sky = vec3(0.4);
		#if NUM_HEMI_LIGHTS > 0
			sky = hemisphereLights[0].skyColor * 0.4;
		#endif
		#ifdef USE_FOG
			sky = mix(fogColor, sky, clamp(reflect(-seen, up).y * 1.6, 0.0, 1.0));
		#endif
		totalEmissiveRadiance += sky * mirror;
	}
	#endif
`;

const HELD = KINDS.length;
function tables() {
	const colour = new Color();
	const tones = KINDS.map((k) => {
		colour.set(k.colour);
		return new Vector4(colour.r, colour.g, colour.b, k.rough);
	});
	const pictures = KINDS.map((k) => new Vector3(k.layer, k.tile, k.bump));
	return { uTones: { value: tones }, uPictures: { value: pictures } };
}

export function groundMaterial(paving: DataArrayTexture, field: DataTexture): MeshStandardMaterial {
	const material = weathered(new MeshStandardMaterial({ roughness: 1 }), {
		soak: 0,
		film: 0.5,
		snow: false,
		head: `${HOLES_GLSL}${SEAM_GLSL}${WIESN_SEAM_GLSL}${STADIUM_SEAM_GLSL}${WALK_GLSL}${PLACE}${TOOLS}${PAVE}${WATER}`,
		// River and lake bring their own bed and banks; the city's ground makes room for them.
		colour: `if (inWater(vCity.xz) || atWiesn(vCity.xz, 0.3) || atStadium(vCity.xz) || (uLakeThere > 0.5 && atLake(vCity.xz))
			|| (vPaved.w < 0.5 && walkBrings(int(vPaved.x + 0.5), vCity.xz))) discard;\n${COLOUR}`,
		glow: GLOW
	});
	const weather = material.onBeforeCompile;
	const uniforms = { ...tables(), uPaving: { value: paving }, uField: { value: field } };
	material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, wiesnSeam, stadiumSeam, uniforms, holes, seam, walkSeam);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				attribute vec4 paved;
				uniform vec4 uTones[${HELD}];
				uniform vec3 uPictures[${HELD}];
				varying vec4 vPaved;
				varying vec4 vTone;
				varying vec3 vPicture;`
			)
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				float way = paved.y * ${((Math.PI * 2) / 256).toFixed(9)};
				vPaved = vec4(paved.x, cos(way), sin(way), paved.z);
				vTone = uTones[int(paved.x + 0.5)];
				vPicture = uPictures[int(paved.x + 0.5)];`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_fragment_maps>', NORMAL)
			// After the common weather has had its say: this ground knows its own film and polish.
			.replace(
				'#include <metalnessmap_fragment>',
				`#include <metalnessmap_fragment>
				roughnessFactor = clamp(g.rough, 0.03, 1.0);
				metalnessFactor = g.metal;`
			);
	};
	return material;
}
