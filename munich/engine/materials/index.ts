// The one way to a true surface: material('brick') hands out a finished material in the
// real size and colour of the Munich surface, which takes part in the weather like all others.
//
//   material('plaster', { colour: 0xd9b264 })     the same plaster in a house's own colour
//   material('oak', { indoors: true, turn: true }) dry, with the grain lying level
//   material('setts', { deep: true })             joints you can look into, for close views
//
// It needs no map: walls, roofs and floors are measured in metres from the shape itself. Round
// things bring their own uv in metres and say map: 'uv'.
import { MeshStandardMaterial, Vector2, type WebGLRenderer } from 'three';
import { weathered, type Weathering } from '../surface';
import { loadPhotos, photos } from './arrays';
import { layerOf, lookOf, type MaterialName } from './names';
import { DEEP_GLSL, PHOTO_GLSL, PLACE_FRAGMENT, PLACE_VERTEX } from './shader';

export { loadPhotos, photos } from './arrays';
export { layerOf, lookOf, NAMES, type MaterialName } from './names';
export { PHOTO_GLSL } from './shader';

export type Use = {
	/** The average colour it shall have; without it the one of the real surface. */
	colour?: number;
	/** 'box' measures the shape in its own space, 'uv' reads the shape's uv as metres. */
	map?: 'box' | 'uv';
	/** Turns the picture by a quarter: wood grain runs up unless turned. */
	turn?: boolean;
	/** How large the picture lies, 1 is real size. */
	size?: number;
	/** Strength of the bumps, 1 is as photographed; average roughness, if it is not the usual. */
	bumps?: number;
	rough?: number;
	/** Lets you look into joints within 14 metres; only where walls, sett and brick are near. */
	deep?: boolean;
	/** No rain, no snow, no cloud shadows. */
	indoors?: boolean;
	/** The part's own weather and extra GLSL; `photo` and `photoAt` (metres) are known there. */
	weather?: Weathering;
};

const PLACES = {
	box: {
		names: (way: 'out' | 'in') => `${way} vec3 vPhotoAt;\nflat ${way} vec3 vPhotoFace;`,
		vertex: PLACE_VERTEX,
		head: PLACE_FRAGMENT,
		at: 'photoPlace()'
	},
	uv: {
		names: (way: 'out' | 'in') => `${way} vec2 vPhotoAt;`,
		vertex: 'vPhotoAt = uv;',
		head: '',
		at: 'vPhotoAt'
	}
};

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

/** Dust lets the pane through, and the pile of velvet catches light where one looks along it. */
const EXTRA: Partial<Record<MaterialName, { colour?: string; light?: string }>> = {
	glassDirt: { colour: 'diffuseColor.a *= smoothstep(0.75, 1.9, photo.rough) * 0.35;' },
	velvet: {
		light: `float photoPile = 1.0 - abs(dot(normal, normalize(vViewPosition)));
		diffuseColor.rgb *= 0.7 + 2.2 * photoPile * photoPile * photoPile;`
	}
};

function patch(shader: Shader, use: Use, name: MaterialName): void {
	const place = PLACES[use.map ?? 'box'];
	const after = (part: 'vertexShader' | 'fragmentShader', chunk: string, code: string) => {
		shader[part] = shader[part].replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
	};
	after('vertexShader', 'common', place.names('out'));
	after('vertexShader', 'begin_vertex', place.vertex);
	const deep = use.deep ? DEEP_GLSL : '';
	after(
		'fragmentShader',
		'common',
		`${place.names('in')}
		uniform int uLayer;
		uniform vec3 uLie;
		uniform vec2 uJump;
		${PHOTO_GLSL}${deep}${place.head}`
	);
	after(
		'fragmentShader',
		'color_fragment',
		`vec2 photoAt = ${place.at};
		if (uLie.y > 0.5) photoAt = photoAt.yx;
		vec2 photoFlat = photoAt;
		${use.deep ? 'photoAt = cityDeep(uLayer, photoAt, uLie.x, uJump, normalize(vNormal), -vViewPosition);' : ''}
		CityPhoto photo = cityPhoto(uLayer, photoAt / uLie.x, uJump);
		diffuseColor.rgb *= photo.tone;
		${EXTRA[name]?.colour ?? ''}`
	);
	after(
		'fragmentShader',
		'roughnessmap_fragment',
		'roughnessFactor = min(1.0, roughnessFactor * photo.rough);'
	);
	after(
		'fragmentShader',
		'normal_fragment_maps',
		`normal = cityLean(normal, photo.lean * uLie.z, photoFlat, -vViewPosition);
		${EXTRA[name]?.light ?? ''}`
	);
}

/** A material by name. Every call makes a new one; keep it and share it. */
export function material(name: MaterialName, use: Use = {}): MeshStandardMaterial {
	const look = lookOf(name);
	const glass = name === 'glassDirt';
	const made = new MeshStandardMaterial({
		color: use.colour ?? look.colour,
		roughness: use.rough ?? look.rough,
		metalness: look.metal ?? 0,
		transparent: glass,
		depthWrite: !glass
	});
	if (!use.indoors) weathered(made, { soak: look.soak, film: look.film, ...use.weather });
	const [before, key] = [made.onBeforeCompile, use.indoors ? '' : made.customProgramCacheKey()];
	const own = {
		uLayer: { value: layerOf(name) },
		uLie: { value: [look.metres * (use.size ?? 1), use.turn ? 1 : 0, use.bumps ?? 1] },
		uJump: { value: new Vector2(...(look.jump ?? [1, 1])) },
		uDeep: { value: look.deep ?? 0.01 }
	};
	made.onBeforeCompile = (shader, renderer: WebGLRenderer | undefined) => {
		before.call(made, shader, renderer as WebGLRenderer);
		Object.assign(shader.uniforms, photos, own);
		patch(shader, use, name);
		if (renderer) void loadPhotos(renderer);
	};
	made.customProgramCacheKey = () =>
		[key, 'photo', use.map ?? 'box', use.deep ?? false, EXTRA[name] ? name : ''].join();
	return made;
}
