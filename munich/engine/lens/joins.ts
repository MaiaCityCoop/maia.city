// The places in other people's shaders where the film camera is laid in, as text: what stands there,
// and what stands there once it is joined. Five materials take part: the two steps that develop the
// picture (render/develop.ts), what falls from the sky (sky/falling.ts), and a street lamp's shine
// and its light on the street (people/lamplight.ts). The gate holds the texts against the files, and
// the lens's own stage puts them into the running shaders, so what it shows is what joining gives.
import type { IUniform, ShaderMaterial } from 'three';
import { FALLS, falls, LIT } from './falls';
import { BARE, DIMMED, dimming } from './lights';
import { GRAIN, STOCK, stock } from './stock';

export type Join = { from: string; to: string; code: string };
/** A change whose new text is also what a joined file shows. */
const laid = (from: string, code: string): Join => ({ from, to: code, code });

/** How render/develop.ts exposes a picture: by day, and what a night takes from it. */
export const DEVELOPED = { day: 3.05, night: 1.66 };
/** The exposure a frame is developed with, before the eye adds its own to it. */
export const exposed = (toneMapping: number, night: number) =>
	toneMapping * (DEVELOPED.day - DEVELOPED.night * night);

/** In the step that develops: exposure in its vertex shader, colours before its curve. */
export const DEVELOP: readonly Join[] = [
	laid('uniform float uExposure, uAdapt;', 'uniform float uExposure, uAdapt, uStop, uHeld;'),
	{
		from: 'vExposure = uExposure * clamp(exp2((log2(0.2) - sum / all) * uAdapt), 0.75, 1.8);',
		to: 'vExposure *= uStop;',
		// A held exposure does not follow the hour, but the eye still opens in the shade, a little less
		// than by itself: held altogether, a wood in the evening sun is one black mass.
		code: `float eye = clamp(exp2((log2(0.2) - sum / all) * uAdapt), 0.75, 1.8);
		vExposure = uHeld > 0.0 ? uHeld * mix(1.0, eye, 0.6) : uExposure * eye;
		vExposure *= uStop;`
	},
	{
		from: 'uniform vec3 uLights, uShades;',
		to: '{STOCK}',
		code: `uniform vec3 uLights, uShades;\n${STOCK}`
	},
	laid(
		'vec3 c = clamp(film(light * vExposure), 0.0, 1.0);',
		'vec3 c = clamp(film(stock(light * vExposure)), 0.0, 1.0);'
	)
];

/** In the last step: grain over the finished picture. */
export const FINISH: readonly Join[] = [
	{
		from: 'uniform float uSharp;',
		to: '{GRAIN}',
		code: `uniform float uSharp;\n${GRAIN}`
	},
	laid(
		'gl_FragColor = vec4(c + (grain - 0.5) / 255.0, 1.0);',
		'gl_FragColor = vec4(grained(c, gl_FragCoord.xy) + (grain - 0.5) / 255.0, 1.0);'
	)
];

/** In what falls: each drop and flake is as soft and as long as this lens draws it. */
export const FALLING: readonly Join[] = [
	{
		from: 'uniform float uSnowing, uClock;',
		to: '{FALLS}',
		code: `uniform float uSnowing, uClock;\n${FALLS}`
	},
	laid('bool near = seed.w < 0.3,', 'bool near = seed.w < (uAround.w > 0.0 ? 1.1 : 0.3),'),
	laid(
		'vec3 off = mod(at - uEye + box * 0.5, box) - box * 0.5;',
		`vec3 aside = uAround.w > 0.0 ? vec3(3.1, 1.7, 2.3) - uAround.xyz : vec3(0.0);
	vec3 off = mod(at - uEye + aside + box * 0.5, box) - box * 0.5 + uAround.xyz;`
	),
	laid(
		'* (1.0 - smoothstep(box * 0.36, box * 0.5, away));',
		`* (uAround.w > 0.0 ? uAround.w * (1.0 - smoothstep(box * 0.36, box * 0.5, length(off - uAround.xyz)))
		: 1.0 - smoothstep(box * 0.36, box * 0.5, away));`
	),
	{
		from: 'off += across * position.x * wide + along * position.y * tall;',
		to: 'filmed(off, uSnowing > 0.5, along, across, wide, tall, vShow);',
		code: `filmed(off, uSnowing > 0.5, along, across, wide, tall, vShow);
	off += across * position.x * wide + along * position.y * tall;`
	},
	laid(
		'gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * off, 1.0);',
		`gl_Position = vShow < 0.004 ? vec4(2.0) : projectionMatrix * vec4(mat3(viewMatrix) * off, 1.0);`
	),
	{
		from: 'uniform vec3 uGrey, uLand, uFill;',
		to: '{LIT}',
		code: `uniform vec3 uGrey, uLand, uFill;\n${LIT}`
	},
	laid(
		'float shape = uSnowing > 0.5 ? smoothstep(1.0, 0.2, length(vSide))',
		'float shape = uSnowing > 0.5 ? smoothstep(1.0, mix(0.2, 0.85, vSoft), length(vSide))'
	),
	laid('gl_FragColor = vec4(light, show);', 'gl_FragColor = vec4(light + vLit, show);')
];

/** In the shine around each street lamp: turned by a shot, and gone where the lens draws a disc. */
export const SHINE: readonly Join[] = [
	{
		from: 'attribute vec4 at;',
		to: '{DIMMED}{BARE}',
		code: `${DIMMED}${BARE}\nattribute vec4 at;`
	},
	{
		from: 'float far = -seen.z;',
		to: 'vOn *= dimmed(at.xyz, 1.0) * bare(at.xyz);',
		code: 'vOn *= dimmed(at.xyz, 1.0) * bare(at.xyz);\nfloat far = -seen.z;'
	}
];

/** In the light each street lamp lays over the picture. */
export const POOL: readonly Join[] = [
	{ from: 'attribute vec4 at;', to: '{DIMMED}', code: `${DIMMED}\nattribute vec4 at;` },
	{
		from: 'float far = distance(at.xyz, uEye);',
		to: 'on *= dimmed(at.xyz, 1.0);',
		code: 'on *= dimmed(at.xyz, 1.0);\nfloat far = distance(at.xyz, uEye);'
	}
];

/** What each of the materials reads from the camera. */
const READS = new Map<readonly Join[], Record<string, IUniform>>([
	[DEVELOP, stock],
	[FINISH, stock],
	[FALLING, falls],
	[SHINE, dimming],
	[POOL, dimming]
]);

/** Joins a shader that is not joined yet, and says so when a place is no longer there. */
export function join(material: ShaderMaterial, joins: readonly Join[]): void {
	for (const { from, code } of joins) {
		const { vertexShader, fragmentShader } = material;
		if (!`${vertexShader}${fragmentShader}`.includes(from)) throw new Error(`not found: ${from}`);
		material.vertexShader = vertexShader.replace(from, () => code);
		material.fragmentShader = fragmentShader.replace(from, () => code);
	}
	Object.assign(material.uniforms, READS.get(joins));
	material.needsUpdate = true;
}
