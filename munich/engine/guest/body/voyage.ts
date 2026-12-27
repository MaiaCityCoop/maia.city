// The body on the real Kleinhesseloher See: a walker steps from the jetty into a boat of the hire,
// rows or is rowed, and the picture is what their own eyes see. The page behind the lake views of
// film/guest.ts; the lake itself is lake/shore/stage.ts.
import '../../lake/shore/stage';
import type { World } from '../../../film/types';
import { airFor } from '../../air';
import { groundAt, LEVEL } from '../../lake/place';
import type { LakeStage } from '../../lake/shore/stage';
import { newPose, outward } from '../../move/ride';
import { Space } from '../../move/space';
import type { Wish } from '../../move/wish';
import type { Part } from '../../part';
import type { Boating } from '../../play/boats/ride/boating';
import { DAY, sunAt } from '../../sun';
import { Hire } from '../kinds/water/hire';
import { jetty, wet } from '../kinds/water/shore';
import type { Town } from '../travel';
import { Trial } from '../trial';
import { Guest } from '.';
import { selfOf } from './self';

type V3 = [number, number, number];
export type Voyage = {
	/** The boat one takes: one's own to row or pedal, or a crewed one to sit in. */
	boat: 'rowboat' | 'pedalo' | 'crew';
	/** Seconds and what is asked for in them, one after the other; the first presses the key. */
	acts: readonly (readonly [seconds: number, wish: Partial<Wish>])[];
	/** The head at the end: degrees to the right and up. */
	head: readonly [number, number];
	fov: number;
	world: World;
};

const DT = 1 / 30;
const over = (x: number, y: number, z: number): V3 => [x, y - Math.max(groundAt(x, z), LEVEL), z];

export class VoyageStage {
	private readonly lake = (globalThis as unknown as { lake: LakeStage }).lake;
	private hire!: Hire;
	private guest!: Guest;

	async open(width: number, height: number): Promise<Record<string, number>> {
		const { lake } = this;
		// Boats and water alone, without the photographed materials: the banks take most of the time.
		const took = await lake.open(width, height, ['boats', 'water'], 'no');
		const boats = lake.scene.getObjectByName('boats')!;
		const boating = boats.userData.boating as Boating;
		this.hire = new Hire(boating);
		this.guest = new Guest(lake.renderer, selfOf('stage', { tall: 1.8, brown: 0.12, age: 34 }));
		const { parts } = lake as unknown as { parts: Part[] };
		// The lake's own rower is somebody else's body in one's own seat: while the boats are drawn,
		// nobody sits there yet.
		const own = parts.find((p) => p.object === boats)!;
		const { update } = own;
		own.update = (frame) => {
			const { seated } = boating;
			boating.seated = Math.min(seated, 0.79);
			update.call(own, frame);
			boating.seated = seated;
		};
		const { hire, guest } = this;
		parts.push({
			layer: 'traffic',
			object: hire.object!,
			update: (f) => hire.update(f),
			dispose() {}
		});
		parts.push(guest);
		lake.scene.add(hire.object!, guest.object);
		return { ...took, guest: guest.triangles };
	}

	look({ boat, acts, head, fov, world }: Voyage) {
		const { lake, hire, guest } = this;
		const { season, weather, hour } = world;
		const space = new Space(groundAt, []);
		space.rooms.push(jetty);
		const air = airFor(season, weather, hour, sunAt(DAY[season], hour));
		const { lake: rowed, own } = hire;
		const mine =
			boat === 'crew'
				? rowed.boats[0]!
				: own.boats.find((b) => b.kind === boat && !own.absent(b.berthNo))!;
		const [pose, at] = [newPose(), { x: 0, y: 0, z: 0 }];
		mine.pose(0, 0, pose);
		const stern = boat !== 'pedalo';
		outward(pose, 0, 0.45, stern ? -2.95 : 2.7, at);
		at.y = Math.max(groundAt(at.x, at.z), LEVEL + 0.45);
		const yaw = Math.atan2(pose.fx, -pose.fz) + (stern ? 0 : Math.PI);
		const town = { ...{ space, air, offers: hire.offers, yards: [] }, wet } as unknown as Town;
		const go = new Trial(town, 0, { ...at, yaw }, DT);
		const step = (wish: Partial<Wish>) => {
			go.step(wish);
			guest.follow(go.t, go.time, DT, town, air.night);
		};
		step({});
		acts.forEach(([seconds, wish], k) => {
			for (let i = 0; i < seconds / DT; i++) step({ ...wish, act: !k && !i });
		});
		const turn = ((head[0] / 45) * Math.PI) / 180;
		const tilt = ((head[1] / 45) * Math.PI) / 180;
		const last = acts.at(-1)?.[1] ?? {};
		for (let i = 0; i < 45; i++) step({ ...last, act: false, turn, tilt });
		const { cam } = go.t.m;
		const [sy, cy, sp, cp] = [
			...[Math.sin(cam.yaw), Math.cos(cam.yaw)],
			...[Math.sin(cam.pitch), Math.cos(cam.pitch)]
		] as [number, number, number, number];
		const { camera } = lake;
		camera.up.set(cy * Math.sin(cam.roll), Math.cos(cam.roll), sy * Math.sin(cam.roll));
		camera.near = 0.08;
		const eye = over(cam.x, cam.y, cam.z);
		const to = over(cam.x + sy * cp * 9, cam.y + sp * 9, cam.z - cy * cp * 9);
		const hands = guest.doing.hands.map((h) => h.does).join(' ');
		const on = go.t.on?.ride.id ?? 'nothing';
		return { ...lake.look(eye, to, fov, world, go.time), on, hands, jump: go.seen.jump };
	}
}

(globalThis as unknown as { guest: VoyageStage }).guest = new VoyageStage();
