// The field alone (../solo.ts), seen from the seats: the page for whoever builds at the rides.
// `seat` puts the camera into the head of somebody who sits there, with their own hands and knees.
import type { World } from '../../../film/types';
import { board } from '../../guest/aboard';
import { Guest } from '../../guest/body';
import type { Offer } from '../../guest/offer';
import { newTraveller } from '../../guest/travel';
import { newPose, outward } from '../../move/ride';
import { onField } from '../layout';
import { toField } from '../site';
import type { WiesnSolo } from '../solo';
import '../solo';
import { headIn } from './frame';
import { FairRides } from '.';

const solo = (globalThis as unknown as { solo: WiesnSolo }).solo;
type Inner = {
	height(x: number, z: number): number;
	parts: { update(frame: unknown): void; object: unknown }[];
};
let fair: FairRides | undefined;
let guest: Guest | undefined;

export type From = {
	ride: string;
	/** Which of its free seats, and the way the head is turned there: clockwise, and up. */
	seat: number;
	yaw: number;
	pitch: number;
	fov: number;
	second: number;
	world: World;
	/** Whether one's own body is there. */
	body?: boolean;
};
function seat({ ride, seat: k, yaw, pitch, fov, second, world, body = true }: From) {
	const { height } = solo as unknown as Inner;
	fair ??= new FairRides(onField(height));
	fair.to(second, world.hour);
	const offers: Offer[] = [];
	const { into } = fair.all.find((s) => s.ride.name === ride)!;
	fair.near(second, into.elements[12]!, 0, into.elements[14]!, 5, offers);
	const offer = offers.find((o) => o.id === `fair ${ride}`)!;
	const pose = newPose();
	const place = offer.cabins[k]!.seats[0]!;
	offer.pose(second, k, pose);
	const { at, eye = 1.2 } = place;
	const cam = outward(pose, at[0], at[1] + eye, at[2], { x: 0, y: 0, z: 0 });
	const head = { yaw: 0, pitch: 0, roll: 0 };
	headIn(pose, yaw - place.face, pitch, head);
	if (body) sit(offer, k, second, { ...cam, ...head, fov }, yaw - place.face, pitch);
	const [cy, sy, cp, sp] = [
		Math.cos(head.yaw),
		Math.sin(head.yaw),
		Math.cos(head.pitch),
		Math.sin(head.pitch)
	];
	const look = [cam.x + sy * cp * 9, cam.y + sp * 9, cam.z - cy * cp * 9] as const;
	const over = ([x, y, z]: readonly [number, number, number]): [number, number, number] => {
		const [a, b] = toField(x, z);
		return [a, y - height(x, z), b];
	};
	// The crown of the head, so that looking there also tips the picture.
	const [c, s] = [Math.cos(head.roll), Math.sin(head.roll)];
	solo.camera.up.set(-sy * sp * c + cy * s, cp * c, cy * sp * c + sy * s);
	if (guest) guest.object.visible = body;
	const shown = solo.look(over([cam.x, cam.y, cam.z]), over(look), fov, world, second, 'high', '');
	solo.camera.up.set(0, 1, 0);
	if (guest) guest.object.visible = false;
	return shown;
}
type Cam = ReturnType<typeof newTraveller>['m']['cam'];
function sit(ride: Offer, k: number, time: number, cam: Cam, yaw: number, pitch: number): void {
	if (!guest) {
		guest = new Guest(solo.renderer);
		solo.scene.add(guest.object);
		const own = guest;
		(solo as unknown as Inner).parts.push({
			object: own.object,
			update: (frame) => own.object.visible && own.show(frame as Parameters<Guest['show']>[0])
		});
	}
	const t = newTraveller({ x: cam.x, z: cam.z, zoom: 0, yaw: cam.yaw, tilt: 0 });
	const p = board(ride, k, 0, cam, time);
	Object.assign(p, { climb: null, yaw, pitch });
	t.on = p;
	const around = { floor: () => cam.y - 5 } as never;
	for (let i = 90; i >= 0; i--) {
		Object.assign(t.m.cam, cam);
		guest.follow(t, time, 1 / 30, around);
	}
}
Object.assign(globalThis, { seat });
