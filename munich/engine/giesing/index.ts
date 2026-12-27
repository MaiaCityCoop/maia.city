// What stands and lies in Giesing beside the houses: the viaduct of the ring road at Candidplatz
// and the rails of the tram around the stadium. Each is made when the eye first comes near, and
// never before.
import { Group, Mesh } from 'three';
import { Clay } from '../landmarks/kit/clay';
import { masonry } from '../landmarks/material';
import type { Frame, Part } from '../part';
import type { Kit, Place } from '../parts';
import { tramsOf } from '../riverside';
import { bareOf } from '../riverside/decks';
import { paving } from '../riverside/paving';
import { viaduct } from './form';
import { LAID, railsOn, STADIUM } from './rails';

export const CANDID: Place = [-400, 2830];
/** Metres to the eye at which the viaduct is built, and up to which a rail is wider than nothing. */
const [BUILT, SEEN] = [900, LAID + 250];

/** One piece of Giesing: made once, shown while it is near, and put away with its materials. */
type Piece = { show(near: boolean): void; hour(hour: number): void; dispose(): void };

function ringRoad({ height, renderer }: Kit, into: Group): Piece {
	const clay = new Clay(1);
	viaduct(clay, bareOf(height));
	const { material, texture, lamps } = masonry(renderer);
	const mesh = new Mesh(clay.geometry(), material);
	mesh.name = 'viaduct at Candidplatz';
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	into.add(mesh);
	return {
		show() {},
		hour(hour) {
			lamps.uHour.value = hour;
			lamps.uFlood.value = 0;
		},
		dispose() {
			for (const one of [mesh.geometry, material, texture]) one.dispose();
		}
	};
}

function rails({ height, baked }: Kit, into: Group): Piece {
	const land = bareOf(height);
	const material = paving();
	const mesh = new Mesh(railsOn(tramsOf(baked.streets), baked.ground.arrays, land), material);
	mesh.name = 'tram rails in Giesing';
	mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	into.add(mesh);
	return {
		show(near) {
			mesh.visible = near;
		},
		hour() {},
		dispose() {
			mesh.geometry.dispose();
			material.dispose();
		}
	};
}

export function buildGiesing(kit: Kit): Part {
	const object = new Group();
	object.name = 'Giesing';
	const pieces = [
		{ at: CANDID, seen: BUILT, make: ringRoad, made: undefined as Piece | undefined },
		{ at: STADIUM, seen: SEEN, make: rails, made: undefined as Piece | undefined }
	];
	return {
		layer: 'facades',
		object,
		update({ camera, air }: Frame) {
			const { x, y, z } = camera.position;
			for (const piece of pieces) {
				const near = Math.hypot(x - piece.at[0], z - piece.at[1]) < piece.seen;
				// From high up nobody sees a rail, and the viaduct is seen from its sides as well.
				if (near && !piece.made) piece.made = piece.make(kit, object);
				piece.made?.show(near && y < 400);
				piece.made?.hour(air.hour);
			}
		},
		dispose() {
			for (const { made } of pieces) made?.dispose();
		}
	};
}
