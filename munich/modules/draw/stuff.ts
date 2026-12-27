// What the things of games are made of: one material draws all of it, and it takes part in rain,
// snow and cloud shadow like everything else. What it says to the graphics card is in paint.ts.
import { type IUniform, MeshStandardMaterial, type WebGLRenderer } from 'three';
import { loadPhotos, photos } from '../../engine/materials';
import { CHUNK_HEAD } from '../../engine/people/chunks';
import { graft, type Graft, shadowOf } from '../../engine/people/graft';
import { READ_LIBRARY } from '../../engine/people/library';
import { weathered } from '../../engine/surface';
import type { Paint } from './paint';

export type Stuff = { material: MeshStandardMaterial; shadow: ReturnType<typeof shadowOf> };

/** The material of all things of one game, and the one that throws their shadow. */
export function stuffOf(uniforms: Record<'uThings' | 'uLibrary', IUniform>, p: Paint): Stuff {
	const g: Graft = {
		name: 'game things',
		uniforms: { ...uniforms, ...photos },
		head: `${CHUNK_HEAD}\n${READ_LIBRARY}\n${p.head}`,
		body: p.place + p.painted,
		normal: p.bump,
		// Balls and turned pieces: without this they throw dots of their own shade on themselves.
		clear: 0.02
	};
	const lit = weathered(new MeshStandardMaterial(), {
		...{ soak: 0.12, film: 0.2, snow: false, head: p.surface, colour: p.colour },
		rough: `roughnessFactor = clamp(stuffRough[vStuff] * stuffSheen, 0.05, 1.0);`,
		glow: p.glow
	});
	const before = lit.onBeforeCompile;
	lit.onBeforeCompile = (shader, renderer) => {
		before.call(lit, shader, renderer);
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <metalnessmap_fragment>',
			'float metalnessFactor = stuffLie[vStuff].w;'
		);
		if (renderer) void loadPhotos(renderer as WebGLRenderer);
	};
	const material = graft(lit, g);
	const cut = { head: 'varying float vCord;\nvarying vec2 vMesh;', body: p.holes };
	const shadow = shadowOf({ ...g, name: 'game things', body: p.place, cut });
	return { material, shadow };
}
