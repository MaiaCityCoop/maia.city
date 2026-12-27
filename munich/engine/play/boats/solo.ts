// The page behind film/boats.ts: the lake's own stage, and a ride that is rowed by a script
// instead of by hands, so the same shot always shows the same stroke.
import { HIRE, LEVEL } from '../../lake/place';
import type { LakeStage } from '../../lake/shore/stage';
import '../../lake/shore/stage';
import { type Cam, newCam, newWish, type Wish } from '../../move/wish';
import { BERTHS } from './lake/berths';
import type { Boating } from './ride/boating';
import type { Craft } from './ride/physics';

/** Seconds and what is wished for in them; the head turns to `turn` and `tilt` at the end. */
export type Script = {
	berth: number;
	moves: [seconds: number, wish: Partial<Wish>][];
	/** Seconds since stepping in began; without it one sits already. */
	entering?: boolean;
	turn?: number;
	tilt?: number;
	/** The second at which the picture is taken. */
	second: number;
	wind?: [number, number];
	/** Looks at the boat from outside instead: metres ahead, to its right, up; and the lens. */
	from?: [number, number, number, number];
};
type V3 = [number, number, number];
export type Seen = { eye: V3; look: V3; fov: number };

declare global {
	var lake: LakeStage;
	var ride: (script: Script) => Seen;
	/** Nobody rows: for a still after a ride in the same page. */
	var ashore: () => void;
}

/** The eyes of somebody on the pier or the quay who is about to step into a boat. */
function standing(berth: number): Cam {
	const { x, z, yaw, stern } = BERTHS[berth]!;
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	const back = stern ? -3 : 3;
	const y = LEVEL + HIRE.deck + 1.62;
	const [px, pz] = [x + sin * back, z - cos * back];
	return { ...newCam(), x: px, y, z: pz, yaw: stern ? yaw : yaw + Math.PI, pitch: -0.45, fov: 62 };
}

const ours = () => globalThis.lake.scene.getObjectByName('boats')!.userData.boating as Boating;
globalThis.ashore = () => {
	const boating = ours();
	boating.craft = null;
	boating.berth = -1;
	globalThis.lake.camera.near = 0.3;
	globalThis.lake.camera.up.set(0, 1, 0);
};

globalThis.ride = (s) => {
	const boating = ours();
	const long = s.moves.reduce((sum, [t]) => sum + t, 0);
	let time = s.second - long;
	const [x, z] = s.wind ?? [1.7, 1];
	const wind = { x, z };
	boating.craft = null;
	boating.board(s.berth, time, s.entering ? standing(s.berth) : undefined);
	const wish = newWish();
	for (const [seconds, wanted] of s.moves) {
		Object.assign(wish, newWish(), wanted);
		for (let i = 0; i < Math.round(seconds * 60); i++, time += 1 / 60)
			boating.step(wish, 1 / 60, time, wind);
	}
	if (s.turn !== undefined) boating.head.turn = s.turn;
	if (s.tilt !== undefined) boating.head.tilt = s.tilt;
	const cam = boating.step(newWish(), 1e-6, time, wind);
	boating.watched = s.from !== undefined;
	const craft = boating.craft as Craft | null;
	const { camera } = globalThis.lake;
	camera.up.set(0, 1, 0);
	// One's own arms are nearer than the city's usual first distance.
	camera.near = s.from ? 0.3 : 0.1;
	if (s.from && craft) {
		const [ahead, side, up, fov] = s.from;
		const [sin, cos] = [Math.sin(craft.yaw), Math.cos(craft.yaw)];
		return {
			eye: [craft.x + sin * ahead + cos * side, up, craft.z - cos * ahead + sin * side],
			look: [craft.x, 0.35, craft.z],
			fov
		};
	}
	const [sy, cy, sp, cp] = [cam.yaw, cam.pitch].flatMap((a) => [Math.sin(a), Math.cos(a)]) as [
		...[number, number, number, number]
	];
	// Leaning to the right turns the picture's upright that way.
	camera.up.set(cy * Math.sin(cam.roll), Math.cos(cam.roll), sy * Math.sin(cam.roll));
	return {
		eye: [cam.x, cam.y - LEVEL, cam.z],
		look: [cam.x + sy * cp * 9, cam.y - LEVEL + sp * 9, cam.z - cy * cp * 9],
		fov: cam.fov
	};
};
