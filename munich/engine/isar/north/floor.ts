// The material of the walk's ground: its own floor (floor.glsl.ts), and the city's grass on it.
import { Color, MeshStandardMaterial, type WebGLRenderer } from 'three';
import type { Season } from '../../../film/types';
import { photos } from '../../materials';
import { weathered } from '../../surface';
import { holes } from '../../water/holes';
import { ASIDE } from './land';
import { SIDES } from './sheet';
import { FLOOR_COLOUR, FLOOR_HEAD, FLOOR_NORMAL, FLOOR_ROUGH } from './floor.glsl';

/** Share of the ground under fallen leaves, and their colour. */
const FALLEN: Record<Season, readonly [much: number, tone: number]> = {
	spring: [0.36, 0x7d6546],
	summer: [0.17, 0x7f6847],
	autumn: [0.92, 0xb27a34],
	winter: [0.7, 0x70563a]
};
const strewn = { uStrewn: { value: 0 }, uStrewnTone: { value: new Color() } };

export function dressFloor(season: Season): void {
	const [much, tone] = FALLEN[season];
	strewn.uStrewn.value = much;
	strewn.uStrewnTone.value.set(tone);
}

type Grown = <M extends MeshStandardMaterial>(material: M, own?: string) => M;

export function floorMaterial(onGreen: Grown): MeshStandardMaterial {
	const own = weathered(new MeshStandardMaterial({ roughness: 0.95 }), {
		...{ soak: 0.42, film: 0.5, head: FLOOR_HEAD, colour: FLOOR_COLOUR, rough: FLOOR_ROUGH }
	});
	const weather = own.onBeforeCompile;
	own.onBeforeCompile = (shader, renderer: WebGLRenderer) => {
		weather.call(own, shader, renderer);
		Object.assign(shader.uniforms, photos, strewn, holes);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				attribute vec4 aFloor;
				attribute vec4 aHold;
				varying vec4 vFloor;
				varying vec4 vHold;
				varying float vHalf;`
			)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				vFloor = aFloor;
				vHold = aHold;
				{
					// Half the width of the path: what lies between its middle and its edge.
					float side = abs(aHold.w * 2.0 - 1.0) * ${SIDES.toFixed(1)};
					float half_ = side - aFloor.x * ${(ASIDE + 2).toFixed(1)} + 2.0;
					vHalf = side < ${(SIDES - 0.1).toFixed(1)} ? clamp(half_, 0.4, 3.5) : 1.2;
				}`
			);
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <normal_fragment_maps>',
			`#include <normal_fragment_maps>\n${FLOOR_NORMAL}`
		);
	};
	own.customProgramCacheKey = () => 'isar-walk-floor';
	return onGreen(own, 'walkGreen');
}
