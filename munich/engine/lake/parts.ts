// Everything that stands, floats and lives at the Kleinhesseloher See. Each part has a folder of
// its own beside this file and adds one line to the list; where things are, it asks place.ts.
import type { Scene, WebGLRenderer } from 'three';
import type { HeightAt } from '../../city/height';
import type { Part } from '../part';
import { buildBoats } from '../play/boats';
import type { Pass } from '../render/pipeline';
import { buildLife, lifeJobs } from './life';
import { nearby } from './nearby';
import { buildSeehaus } from './seehaus';
import { buildBank } from './shore/bank';
import { buildFurniture } from './shore/furniture';
import { buildGround } from './shore/ground';
import type { Plan } from './shore/plan';
import { buildTrees } from './shore/trees';
import { buildWater } from './shore/water';

/** What a part may use while it is built. */
export type LakeKit = {
	scene: Scene;
	renderer: WebGLRenderer;
	/** groundAt() of place.ts. */
	height: HeightAt;
	/** Bank, ways and crowns as a picture for shaders, and as numbers. */
	plan: Plan;
	/** The city lies around the lake, so nothing has to stand in for it. */
	inCity?: boolean;
	/** Adds a full-screen step before tone mapping; what it returns takes the step out again. */
	pass: (pass: Pass) => () => void;
};
export type LakeBuild = (kit: LakeKit) => Part | Promise<Part>;

export const LAKE_PARTS: { name: string; build: LakeBuild }[] = [
	{ name: 'ground', build: buildGround },
	{ name: 'trees', build: buildTrees },
	{ name: 'bank', build: buildBank },
	{ name: 'furniture', build: buildFurniture },
	{ name: 'boats', build: buildBoats },
	{ name: 'seehaus', build: buildSeehaus },
	{ name: 'life', build: (kit) => nearby('people', 900, () => buildLife(kit), lifeJobs) },
	{ name: 'water', build: buildWater }
];
