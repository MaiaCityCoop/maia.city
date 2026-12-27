// Every part of the city and what it is built from. Each lives in its own folder and is made once.
import type { Scene, WebGLRenderer } from 'three';
import type { HeightAt } from '../city/height';
import type { Walls } from '../city/outlines';
import type { Arrays } from '../city/pack';
import type { Layer } from '../film/types';
import { buildFacades } from './facades';
import { buildLandmarks } from './landmarks';
import type { Part } from './part';
import { buildPeople } from './people';
import { buildPlants } from './plants';
import type { Pass } from './render/pipeline';
import { buildRiverside } from './riverside';
import { buildSky } from './sky';
import { buildTraffic } from './traffic';

export type Baked = Record<
	'ground' | 'buildings' | 'props' | 'streets',
	{ meta: unknown; arrays: Arrays }
>;

/** What a part may use while it is built. */
export type Kit = {
	baked: Baked;
	height: HeightAt;
	walls: Walls;
	scene: Scene;
	renderer: WebGLRenderer;
	/** Adds a full-screen step before tone mapping. */
	pass: (pass: Pass) => void;
};
export type Build = (kit: Kit) => Part;

/** The layer says which pictures need the part: a tool leaves out what none of its pictures shows. */
export const PARTS: { name: string; layer: Layer; build: Build }[] = [
	{ name: 'sky', layer: 'weather', build: buildSky },
	{ name: 'faces of the houses', layer: 'facades', build: buildFacades },
	{ name: 'landmarks', layer: 'facades', build: buildLandmarks },
	{ name: 'riverside', layer: 'facades', build: buildRiverside },
	{ name: 'trees', layer: 'trees', build: buildPlants },
	{ name: 'traffic', layer: 'traffic', build: buildTraffic },
	{ name: 'people', layer: 'people', build: buildPeople }
];
