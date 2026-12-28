// From above one sees the city around the place one looks at, and from the street the one around
// oneself: there whoever moves has to be, for whoever hovers over a small city on a phone.
import { expect, test } from 'bun:test';
import { PerspectiveCamera } from 'three';
import { placedAt } from '../engine/move/camera';
import { newCam } from '../engine/move/wish';
import { Ring } from '../engine/ring';
import { fovOn, place, type View } from '../engine/zoom';

const PHONE = 402 / 714;
/** The ring of a page that shows a view, told of it as the page tells it (ui/explore.ts). */
function ringOf(view: Partial<View>): { ring: Ring; camera: PerspectiveCamera } {
	const { eye, look } = place({ x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0, ...view }, () => 0);
	const [dx, dy, dz] = [look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]];
	const cam = Object.assign(newCam(), { x: eye[0], y: eye[1], z: eye[2] });
	[cam.yaw, cam.pitch] = [Math.atan2(dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))];
	const seen = placedAt(cam);
	const camera = new PerspectiveCamera(fovOn(38, PHONE), PHONE, 0.3, 9000);
	camera.position.set(...seen.eye);
	camera.lookAt(...seen.look);
	camera.updateMatrixWorld();
	const ring = new Ring({ rung: 'pocket', x: 0, z: 0 });
	ring.follow({ camera, above: eye[1] });
	return { ring, camera };
}

test('whoever hovers high over a place sees everybody who moves around it', () => {
	for (const zoom of [0.8, 0.85, 0.9, 0.95, 1])
		for (const yaw of [0, 1, 2.5, 4]) {
			const { ring } = ringOf({ zoom, yaw });
			// The place one looks at is the middle, or nearly so.
			expect([zoom, yaw, ring.from(0, 0) < ring.reach / 4]).toEqual([zoom, yaw, true]);
		}
});

test('in the street and over the roofs it is the place where one is oneself, wherever one looks', () => {
	for (const zoom of [0, 0.2, 0.4, 0.5])
		for (const yaw of [0, 1, 2.5, 4]) {
			const { ring, camera } = ringOf({ zoom, yaw, tilt: 0.3 });
			const { x, z } = camera.position;
			expect([zoom, yaw, ring.from(x, z) < 1]).toEqual([zoom, yaw, true]);
		}
});

test('whoever looks up to the horizon from high above has them ahead, and not beyond their sight', () => {
	const { ring, camera } = ringOf({ zoom: 0.8, tilt: 1.2 });
	const { x, z } = camera.position;
	// The foot of the picture is about as far away as the eye is high.
	expect([z - ring.z > 500, ring.from(x, z) <= ring.reach * 1.5]).toEqual([true, true]);
	// In the whole city there is no edge, and no middle either.
	const whole = new Ring();
	whole.follow({ camera, above: 480 });
	expect(whole.out(1e5, -1e5)).toBe(false);
});
