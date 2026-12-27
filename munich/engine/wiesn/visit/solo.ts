// The fair alone (../solo.ts), seen by its visitor: on foot through the door of a tent, on a bench
// with one's own glass and hands, or in the seat of a ride. The page behind film/bench.ts.
import type { World } from '../../../film/types';
import { board } from '../../guest/aboard';
import { Guest } from '../../guest/body';
import type { Offer } from '../../guest/offer';
import { newTraveller } from '../../guest/travel';
import { newPose, outward } from '../../move/ride';
import { headingOf as headed } from '../../move/ride';
import { EYE } from '../../move/walk';
import { floorAt, hallOf, hallToCity, headingOf, wayTo } from '../inside/plan';
import { STEP } from '../inside/measure';
import { onField } from '../layout';
import { FairRides } from '../ride';
import { headIn } from '../ride/frame';
import { TENTS, toField } from '../site';
import type { WiesnSolo } from '../solo';
import '../solo';
import { tentSeats } from './benches';
import { headBack } from './gesture';
import { paced } from './serve';
import { tab } from './tab';

const solo = (globalThis as unknown as { solo: WiesnSolo }).solo;
type Inner = {
	height(x: number, z: number): number;
	parts: { update(frame: unknown): void; object: unknown }[];
};
type Eye = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
export type Shot = {
	/** A tent and one of its free places, or a ride and one of its seats. */
	tent?: string;
	ride?: string;
	seat?: number;
	/** Metres on foot before that place; left out: one sits on it. */
	before?: number;
	/** The same, counted from the middle of the central street. */
	after?: number;
	/** What one has done, and how many seconds ago. */
	did?: [ago: number, word: string][];
	yaw: number;
	pitch: number;
	fov: number;
	second: number;
	world: World;
};
let guest: Guest | undefined;
let fair: FairRides | undefined;

function body(
	offer: Offer,
	k: number,
	time: number,
	cam: Eye & { fov: number },
	yaw: number
): void {
	if (!guest) {
		guest = new Guest(solo.renderer);
		const own = guest;
		solo.scene.add(own.object);
		(solo as unknown as Inner).parts.push({
			object: own.object,
			update: (frame) => own.object.visible && own.show(frame as Parameters<Guest['show']>[0])
		});
	}
	const t = newTraveller({ x: cam.x, z: cam.z, zoom: 0, yaw: cam.yaw, tilt: 0 });
	const p = board(offer, k, 0, cam, time);
	Object.assign(p, { climb: null, yaw, pitch: cam.pitch });
	t.on = p;
	const around = { floor: () => cam.y - 5 } as never;
	for (let i = 90; i >= 0; i--) {
		Object.assign(t.m.cam, cam);
		guest.follow(t, time, 1 / 30, around);
	}
}

/** From a seat, with one's own body. */
function sits(offer: Offer, k: number, s: Shot): Eye {
	const pose = newPose();
	const place = offer.cabins[k]!.seats[0]!;
	offer.pose(s.second, k, pose);
	const { at, eye = 1.2 } = place;
	const cam = { ...outward(pose, at[0], at[1] + eye, at[2], { x: 0, y: 0, z: 0 }) };
	const head = { yaw: 0, pitch: 0, roll: 0 };
	const pitch = s.pitch + (offer.kind === 'bench' ? headBack(tab, s.second) : 0);
	const yaw = s.yaw - place.face;
	if (offer.tumbles) headIn(pose, yaw, pitch, head);
	else Object.assign(head, { yaw: headed(pose) + yaw, pitch });
	const all = { ...cam, ...head, fov: s.fov };
	body(offer, k, s.second, all, yaw);
	if (offer.kind === 'bench') tab.moves(all, s.second);
	return all;
}

function atTent(s: Shot): Eye {
	const { height } = solo as unknown as Inner;
	const tent = TENTS.find((t) => t.name.toLowerCase().includes(s.tent!.toLowerCase()))!;
	tentSeats.opens(height, () => true);
	tentSeats.to(s.second, s.world.hour);
	const { offer, place } = tentSeats.seatsOf(tent)[s.seat ?? 0]!;
	if (s.before === undefined && s.after === undefined) {
		for (const [ago, word] of s.did ?? []) offer.does!(word, s.second - ago);
		return sits(offer, 0, s);
	}
	const hall = hallOf(tent);
	const way = paced(wayTo(hall, place), 0.25);
	const at = s.after ?? (way.length - 1) / 4 - (s.before ?? 0);
	const k = Math.min(Math.max(Math.round(at * 4), 0), way.length - 1);
	const [u, v] = way[k]!;
	const [p, q] = way[Math.min(k + 6, way.length - 1)]!;
	let y = 0;
	for (const [a, b] of way.slice(0, k + 1)) y = floorAt(hall, a, y + STEP, b) ?? y;
	const [x, z] = hallToCity(tent, u, v);
	const yaw = headingOf(tent, Math.atan2(p - u, q - v)) + s.yaw;
	return { x, y: height(...hallToCity(tent, 0, 0)) + y + EYE, z, yaw, pitch: s.pitch, roll: 0 };
}

function onRide(s: Shot): Eye {
	fair ??= new FairRides(onField((solo as unknown as Inner).height));
	fair.to(s.second, s.world.hour);
	const { into } = fair.all.find(({ ride }) => ride.name === s.ride)!;
	const near: Offer[] = [];
	fair.near(s.second, into.elements[12]!, 0, into.elements[14]!, 5, near);
	return sits(near.find((o) => o.id === `fair ${s.ride}`)!, s.seat ?? 0, s);
}

function shoot(s: Shot) {
	const { height } = solo as unknown as Inner;
	if (guest) guest.object.visible = false;
	const cam = s.ride ? onRide(s) : atTent(s);
	const [cy, sy] = [Math.cos(cam.yaw), Math.sin(cam.yaw)];
	const [cp, sp] = [Math.cos(cam.pitch), Math.sin(cam.pitch)];
	const over = (x: number, y: number, z: number): [number, number, number] => {
		const [a, b] = toField(x, z);
		return [a, y - height(x, z), b];
	};
	// The crown of the head, so that looking there also tips the picture.
	const [c, r] = [Math.cos(cam.roll), Math.sin(cam.roll)];
	solo.camera.up.set(-sy * sp * c + cy * r, cp * c, cy * sp * c + sy * r);
	const at = over(cam.x + sy * cp * 9, cam.y + sp * 9, cam.z - cy * cp * 9);
	const eye = over(cam.x, cam.y, cam.z);
	const shown = solo.look(eye, at, s.fov, s.world, s.second, 'high', '');
	solo.camera.up.set(0, 1, 0);
	return { ...shown, blur: tab.blur(s.second) };
}
Object.assign(globalThis, { shoot });
