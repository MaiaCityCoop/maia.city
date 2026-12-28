// The Eisbach wave as one part of the city. Three builders each own a folder beside this file whose
// index.ts exports `build`; plan.ts tells all of them where things are and what the water does. A
// part that is missing or broken is left out and named, so it never blinds the others.
import { Group, type Scene, type WebGLRenderer } from 'three';
import type { HeightAt } from '../../city/height';
import { Moulds, type Stands } from '../mould';
import type { Frame, Part, Turn } from '../part';
import type { Pass } from '../render/pipeline';
import { waveMould } from './bodies';
import { waveSeam } from './seam';

/** What a part may use while it is built. */
export type EisbachKit = {
	scene: Scene;
	renderer: WebGLRenderer;
	/** landAt() of plan.ts. */
	height: HeightAt;
	/** Adds a full-screen step before tone mapping. */
	pass: (pass: Pass) => () => void;
	/** Long work in pieces; without it all at once. */
	turn?: Turn;
};
export type EisbachBuild = (kit: EisbachKit) => Part | Promise<Part>;
export const EISBACH_PARTS = ['place', 'people', 'water'] as const;
export type EisbachName = (typeof EISBACH_PARTS)[number];

/** Solid things first, the water last: it mirrors what stands around it. */
const LOAD: Record<EisbachName, () => Promise<{ build?: EisbachBuild }>> = {
	// biome-ignore-start lint/suspicious/noTsIgnore: a folder may be missing today and there tomorrow
	// @ts-ignore The builder's folder may not be there yet.
	place: () => import('./place'),
	// @ts-ignore The same.
	people: () => import('./people'),
	// @ts-ignore The same.
	water: () => import('./water')
	// biome-ignore-end lint/suspicious/noTsIgnore: up to here
};

const missing = (name: string, error: unknown) =>
	console.error(`the wave stands without its ${name}:`, error);

/** A part that fails while it moves is taken away once, instead of failing in every frame. */
function guarded(name: string, part: Part): Part {
	let broken = false;
	return {
		layer: part.layer,
		object: part.object,
		update(frame: Frame) {
			if (broken) return;
			try {
				part.update(frame);
			} catch (error) {
				broken = true;
				part.object.visible = false;
				missing(name, error);
			}
		},
		dispose: () => part.dispose()
	};
}

/** Builds the place. `only` names the parts to build, for whoever works on one of them. */
export async function buildEisbach(
	kit: EisbachKit,
	only: readonly string[] = EISBACH_PARTS
): Promise<Map<EisbachName, Part>> {
	const parts = new Map<EisbachName, Part>();
	for (const name of EISBACH_PARTS) {
		if (!only.includes(name)) continue;
		try {
			const { build } = await LOAD[name]();
			if (build) parts.set(name, guarded(name, await build(kit)));
			else missing(name, 'its folder exports no build() yet');
		} catch (error) {
			missing(name, error);
		}
	}
	return parts;
}

/** The same as one part, for the city's own list: from now on city ground and water make room. */
export async function eisbachPart(kit: EisbachKit): Promise<Part & Stands> {
	const parts = [...(await buildEisbach(kit)).values()];
	const object = new Group();
	object.name = 'eisbach';
	for (const part of parts) object.add(part.object);
	waveSeam.uWaveThere.value = 1;
	const bodies = new Moulds([waveMould(kit.height)], kit.height);
	return {
		layer: 'map',
		object,
		indoors: bodies.indoors,
		update(frame: Frame) {
			bodies.near(frame);
			for (const part of parts) part.update(frame);
		},
		dispose() {
			waveSeam.uWaveThere.value = 0;
			for (const part of parts) part.dispose();
		}
	};
}
