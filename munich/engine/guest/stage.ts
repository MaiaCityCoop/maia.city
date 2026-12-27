// The page behind a look at the lake as the walker has it: a journey is played by a script, from
// the jetty into a boat and out again, and the picture is taken from their eyes or from beside.
import '../lake/shore/stage';
import type { LakeStage } from '../lake/shore/stage';
import { airFor } from '../air';
import { groundAt, LEVEL } from '../lake/place';
import { newPose, outward } from '../move/ride';
import { Space } from '../move/space';
import type { Wish } from '../move/wish';
import type { Part } from '../part';
import type { Boating } from '../play/boats/ride/boating';
import { BERTHS } from '../play/boats/lake/berths';
import { DAY, sunAt } from '../sun';
import { Hire } from './kinds/water/hire';
import { jetty, wet } from './kinds/water/shore';
import type { Town } from './travel';
import { Trial } from './trial';

type V3 = [number, number, number];
type Doing = { go?: number; press?: boolean; until?: string; most?: number; wish?: Partial<Wish> };
export type Script = {
	/** The berth beside whose boat one stands, and the second it begins. */
	berth: number;
	from: number;
	acts: Doing[];
	/** The head at the end: radians to the right and up. */
	turn?: number;
	tilt?: number;
	/** Metres ahead of the boat, to its left and up from which one looks at it instead; the lens. */
	beside?: [number, number, number, number];
};
export type Seen = { eye: V3; look: V3; fov: number; time: number; say: string };

declare global {
	var journey: (script: Script) => Seen;
}

const over = (x: number, y: number, z: number): V3 => [x, y - Math.max(groundAt(x, z), LEVEL), z];
let hire: Hire | undefined;

/** The part of the lake that has the boats, with ours joined to it. */
function joined(): Hire {
	if (hire) return hire;
	const stage = (globalThis as unknown as { lake: LakeStage }).lake;
	const boating = stage.scene.getObjectByName('boats')!.userData.boating as Boating;
	const ours = (hire = new Hire(boating));
	const object = ours.object!;
	stage.scene.add(object);
	const { parts } = stage as unknown as { parts: Part[] };
	parts.push({ layer: 'traffic', object, update: (f) => ours.update(f), dispose() {} });
	return ours;
}

globalThis.journey = (s) => {
	const { lake, own, offers } = joined();
	const { camera } = (globalThis as unknown as { lake: LakeStage }).lake;
	const space = new Space(groundAt, []);
	space.rooms.push(jetty);
	const air = airFor('summer', 'clear', 17, sunAt(DAY.summer, 17));
	const b = BERTHS[s.berth]!;
	const [sin, cos] = [Math.sin(b.yaw), Math.cos(b.yaw)];
	const back = b.stern ? -2.95 : 2.9;
	const at = { x: b.x + sin * back, y: LEVEL + 0.45, z: b.z - cos * back };
	lake.time = s.from;
	const town = { space, air, offers, yards: [], wet } as unknown as Town;
	const yaw = b.stern ? b.yaw : b.yaw + Math.PI;
	const go = new Trial(town, s.from, { ...at, yaw }, 1 / 30);
	for (const { go: long = 0, press, until, most = 60, wish } of s.acts) {
		if (press) go.press();
		go.go(long, wish);
		if (until) go.until(() => go.t.say.does === until, most, wish);
	}
	const { cam } = go.t.m;
	const seen = { time: go.time, say: `${go.t.say.does} ${go.t.on?.ride.id ?? 'foot'}` };
	camera.up.set(0, 1, 0);
	own.boating.watched = !!s.beside;
	if (s.beside) {
		const pose = newPose();
		const ride = go.t.on?.ride ?? lake.boats.find((o) => o.no === s.berth)!;
		ride.pose(go.time, 0, pose);
		const [ahead, left, up, fov] = s.beside;
		const eye = { x: 0, y: 0, z: 0 };
		outward(pose, left, up, ahead, eye);
		const look = over(pose.x, LEVEL + 0.5, pose.z);
		return { eye: over(eye.x, LEVEL + up, eye.z), look, fov, ...seen };
	}
	const yawed = cam.yaw + (s.turn ?? 0);
	const pitch = cam.pitch + (s.tilt ?? 0);
	const [sy, cy, sp, cp] = [Math.sin(yawed), Math.cos(yawed), Math.sin(pitch), Math.cos(pitch)];
	camera.up.set(cy * Math.sin(cam.roll), Math.cos(cam.roll), sy * Math.sin(cam.roll));
	const [fx, fy, fz] = [cam.x + sy * cp * 9, cam.y + sp * 9, cam.z - cy * cp * 9];
	return { eye: over(cam.x, cam.y, cam.z), look: over(fx, fy, fz), fov: cam.fov, ...seen };
};
