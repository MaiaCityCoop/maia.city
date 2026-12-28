// The Kleinhesseloher See as one part of the city: every part of parts.ts under one roof.
import { Group } from 'three';
import { type Stands, standing } from '../mould';
import type { Frame, Part } from '../part';
import { lakeCrowns } from './life/ways/crowns';
import { LAKE_PARTS, type LakeKit } from './parts';
import { railBodies } from './shore/bodies';
import { loadPlan } from './shore/plan';

/** Builds the lake. `only` names the parts to build, for whoever works on one of them. */
export async function buildLake(kit: LakeKit, only?: readonly string[]): Promise<Part[]> {
	const parts: Part[] = [];
	for (const { name, build } of LAKE_PARTS) {
		if (only && !only.includes(name)) continue;
		try {
			parts.push(await build(kit));
		} catch (error) {
			// One broken part must not take the lake with it.
			console.error(`the lake stands without its ${name}:`, error);
		}
	}
	return parts;
}

/** The same as one part, for the city's own list; it fetches the baked picture of the ground. */
export async function lakePart(
	kit: Omit<LakeKit, 'plan'>,
	baked = new URL('../../assets/lake.bin', import.meta.url).href
): Promise<Part & Stands> {
	const plan = await loadPlan(baked);
	const parts = await buildLake({ ...kit, plan });
	const object = new Group();
	object.name = 'lake';
	for (const part of parts) object.add(part.object);
	let crowns: ReturnType<typeof lakeCrowns> | undefined;
	return {
		layer: 'map',
		object,
		indoors: { ...standing(railBodies(plan)), aloft: () => (crowns ??= lakeCrowns()) },
		update(frame: Frame) {
			for (const part of parts) if (part.object.visible) part.update(frame);
		},
		dispose() {
			for (const part of parts) part.dispose();
			plan.texture.dispose();
		}
	};
}
