// What the landmarks and the bridges have in common: a model moulded for its place in the city,
// moved here to the origin, in the one stone that all of them are cut from.
import { type BufferGeometry, Mesh, MeshStandardMaterial, type WebGLRenderer } from 'three';
import { masonry } from '../../engine/landmarks/material';
import type { Frame } from '../../engine/part';
import type { Limits } from '../limits';
import type { Shown } from '../families';
import { alone } from './alone';

export type Monument = {
	/** 1 as the street sees it, 0 as the skyline does. */
	fine: number;
	/** How strongly its floodlights burn at night, and how many window boxes are in flower. */
	flood: number;
	bloom: number;
};
export const LIMITS: Limits = { fine: [0, 1], flood: [0, 1.5], bloom: [0, 1] };
export const wrong = ({ fine }: Monument) =>
	Number.isInteger(fine) ? [] : ['fine is 0 or 1: the model is moulded twice'];

/** Lamps come on at dusk; after midnight most of them go off (engine/landmarks/index.ts). */
const share = (hour: number, night: number) => night * (hour > 0.5 && hour < 5 ? 0.35 : 1);

export function stood(geometry: BufferGeometry, row: Monument): Shown {
	const blank = new MeshStandardMaterial({ color: 0xb8ad97, roughness: 0.85 });
	const mesh = new Mesh(geometry, blank);
	mesh.castShadow = mesh.receiveShadow = true;
	let stone: ReturnType<typeof masonry> | undefined;
	return alone(
		[mesh],
		{
			update({ air }: Frame, renderer?: WebGLRenderer) {
				// Its skins are drawn by the graphics card, so without one it stays plain.
				if (renderer && !stone) mesh.material = (stone = masonry(renderer)).material;
				if (!stone) return;
				stone.lamps.uHour.value = air.hour;
				stone.lamps.uFlood.value = share(air.hour, air.night) * row.flood;
				stone.lamps.uBloom.value = air.season === 'winter' ? 0 : row.bloom;
			},
			dispose() {
				geometry.dispose();
				blank.dispose();
				stone?.material.dispose();
				stone?.texture.dispose();
			}
		},
		row
	);
}
