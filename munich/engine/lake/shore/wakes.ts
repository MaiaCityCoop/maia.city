// Who moves on the water, for its waves. A boat or a duck takes one wake once and keeps it; every
// frame it writes where it is, which way it goes and how fast. The water draws the rest: the V
// behind it, the foam at its bow, the rings while it lies still.
//
//   const wake = takeWake(1.4);                 // once: metres the hull is wide
//   Object.assign(wake, { x, z, turn, speed });  // every frame; speed 0 only rocks the water
//   wake.off = true;                            // out of sight or gone
import { Vector4 } from 'three';

export type Wake = {
	x: number;
	z: number;
	/** As a bench's: 0 goes north (-z), a quarter turn east. */
	turn: number;
	/** Metres a second. */
	speed: number;
	wide: number;
	off: boolean;
};

/** Wakes the water draws at once; the ones nearest to the viewer count. */
export const MOST = 12;
const all: Wake[] = [];

export function takeWake(wide: number): Wake {
	const wake: Wake = { x: 0, z: 0, turn: 0, speed: 0, wide, off: false };
	all.push(wake);
	return wake;
}

export const wakes = {
	/** x, z, and the way it goes times its speed. */
	uWake: { value: Array.from({ length: MOST }, () => new Vector4(0, 0, 0, 0)) },
	/** Width of the hull; 0 is an empty place. */
	uWakeWide: { value: new Float32Array(MOST) }
};

/** Tells of every boat and bird that moves on the water, however far from the viewer. */
export function everyWake(tell: (wake: Wake) => void): void {
	for (const wake of all) if (!wake.off) tell(wake);
}

const far = new Float32Array(MOST);

/** Writes the nearest wakes into the uniforms. */
export function gatherWakes(x: number, z: number): void {
	const wide = wakes.uWakeWide.value;
	let n = 0;
	wide.fill(0);
	for (const w of all) {
		if (w.off) continue;
		const d = Math.hypot(w.x - x, w.z - z) / (0.5 + w.wide);
		let at = n < MOST ? n++ : -1;
		if (at < 0) {
			for (let i = 0; i < MOST; i++) if (far[i]! > d && (at < 0 || far[i]! > far[at]!)) at = i;
			if (at < 0) continue;
		}
		far[at] = d;
		wide[at] = w.wide;
		const [dx, dz] = [Math.sin(w.turn) * w.speed, -Math.cos(w.turn) * w.speed];
		wakes.uWake.value[at]!.set(w.x, w.z, dx, dz);
	}
}
