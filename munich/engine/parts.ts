// Every part of the city and what it is built from. Each lives in its own folder and is made once.
import type { Scene, WebGLRenderer } from 'three';
import type { HeightAt } from '../city/height';
import type { Walls } from '../city/outlines';
import type { Arrays } from '../city/pack';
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

export const PARTS: { name: string; build: Build }[] = [
	{ name: 'sky', build: buildSky },
	{ name: 'faces of the houses', build: buildFacades },
	{ name: 'landmarks', build: buildLandmarks },
	{ name: 'riverside', build: buildRiverside },
	{ name: 'trees', build: buildPlants },
	{ name: 'traffic', build: buildTraffic },
	{ name: 'people', build: buildPeople }
];
