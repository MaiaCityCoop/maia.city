// The Hackerbrücke in a city that streams: the iron, the tracks and the trains are the place, and
// whoever sits on its arches, walks and drives over it comes after it and goes before it.
import { Group } from 'three';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import type { Piece } from '../stream/pieces';
import { gathered } from './life/folk';
import { Bottles } from './life/left';
import { mouldTraffic, Traffic } from './life/traffic';
import { MIDDLE } from './plan';
import { bareOfHacker, hackerLand } from './seam';

function* people(kit: Pick<Kit, 'height' | 'renderer' | 'now'>): Generator<unknown, Part> {
	const land = bareOfHacker(kit.height);
	const folk = yield* gathered(kit, hackerLand(land), land);
	yield;
	const bottles = new Bottles();
	yield;
	const traffic = new Traffic(yield* mouldTraffic());
	const all = [folk, bottles, traffic];
	const object = new Group();
	object.name = 'people on the Hackerbrücke';
	object.add(...all.map((it) => it.object));
	return {
		layer: 'people',
		object,
		update(frame: Frame) {
			const { x, y, z } = frame.camera.position;
			const far = Math.hypot(x - MIDDLE[0], y, z - MIDDLE[1]);
			for (const it of all) it.update(frame, far);
		},
		dispose() {
			for (const it of all) it.dispose();
		}
	};
}

/** From farther away than this a head on the bridge is smaller than a pixel. */
export const HACKER_PIECES: readonly Piece[] = [
	{ name: 'people on the Hackerbrücke', reach: 520, build: people }
];
