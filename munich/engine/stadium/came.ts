// Whoever plays and watches in a stadium that streams comes and goes without the building, each as a
// thing of its own: with their own way into the stadium's metres, and known to whoever asks for
// the score.
import { Group, type Object3D, Vector3 } from 'three';
import type { Frame, Part } from '../part';
import { floodAt } from './build/flood';
import { Shades } from './build/shades';
import type { Guest, Host, Look, Make } from './hooks';
import { CENTRE, LEVEL, toStadium, TURN } from './plan/frame';

/** Those who are there now. */
export const came = new Set<Guest>();

/** Turns something that thinks in the stadium's metres, and sets it down on the high bank. */
export function setDown(object: Object3D): void {
	object.position.set(CENTRE[0], LEVEL, CENTRE[1]);
	object.rotation.y = -TURN;
	object.updateMatrix();
	object.matrixAutoUpdate = false;
}

/** What everybody there hears of a frame; `eye` is written. */
export function lookOf(frame: Frame, eye: Vector3): Look {
	const { x, y, z } = frame.camera.position;
	const own = toStadium(x, z);
	eye.set(own[0], y - LEVEL, own[1]);
	const { hour, night } = frame.air;
	return { frame, eye, far: eye.length(), hour, flood: floodAt(night) };
}

/** One of them as a part of the city. */
export function* asPart(make: Make, kit: Host['kit']): Generator<unknown, Part> {
	const object = new Group();
	setDown(object);
	const [shades, eye] = [new Shades(), new Vector3()];
	const making = make({ kit, shades });
	const guest = 'next' in making ? yield* making : making;
	object.name = guest.object.name;
	object.add(guest.object, shades.mesh);
	return {
		layer: 'people',
		object,
		update(frame) {
			// Not before they are seen: until then the board shows what it showed.
			if (object.parent) came.add(guest);
			guest.update(lookOf(frame, eye));
		},
		dispose() {
			came.delete(guest);
			guest.dispose();
			shades.dispose();
		}
	};
}
