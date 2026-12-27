// Whether somebody drives where a foot wants to come down. Everybody near is noted once a moment
// and taken to go on as fast as now for the two seconds that count.
import { newPose, type Pose } from '../move/ride';
import { SIZE, TRAM } from '../traffic/sim/kinds';
import { carPose, tramPose } from '../traffic/sim/pose';
import { TRAMS, VEHICLES } from '../traffic/sim/state';
import type { World } from '../traffic/sim/world';

/** Metres around the foot within which anybody can matter. */
const NEAR = 42;
/** Air left between a body and a foot. */
const AIR = 0.45;

type Body = { x: number; z: number; fx: number; fz: number; half: number; wide: number; v: number };

const pose = newPose();

export class Busy {
	private readonly near: Body[] = [];
	private count = 0;
	private at = { time: -1, x: 0, z: 0 };

	/** `away` are vehicles that are not where the traffic has them. */
	constructor(
		private readonly world: World,
		private readonly away: (i: number) => boolean
	) {}

	private note(p: Pose, length: number, width: number, v: number): void {
		const { at } = this;
		if (Math.abs(p.x - at.x) > NEAR || Math.abs(p.z - at.z) > NEAR) return;
		const b = (this.near[this.count++] ??= {} as Body);
		const k = 1 / Math.max(Math.hypot(p.fx, p.fz), 1e-6);
		b.x = p.x;
		b.z = p.z;
		b.fx = p.fx * k;
		b.fz = p.fz * k;
		b.half = length / 2;
		b.wide = width / 2;
		b.v = v;
	}

	private gather(time: number, x: number, z: number): void {
		const { at, world } = this;
		const { now, kinds, trams } = world;
		if (at.time === time && Math.hypot(at.x - x, at.z - z) < 8) return;
		Object.assign(at, { time, x, z });
		this.count = 0;
		for (let i = 0; i < VEHICLES; i++) {
			if (now.path[i] === -1 || this.away(i)) continue;
			const { length, width } = SIZE[kinds[i]!];
			this.note(carPose(world, i, kinds[i]!, pose), length, width, now.v[i]!);
		}
		for (let t = 0; t < TRAMS; t++) {
			if (now.tramRoute[t] === -1) continue;
			for (let b = 0; b < trams.sections[t]!; b++)
				this.note(
					tramPose(world, t, b, TRAM.section, pose),
					TRAM.section,
					TRAM.width,
					now.tramV[t]!
				);
		}
	}

	/** Whether somebody is at a place within the next `soon` seconds. */
	readonly here = (x: number, z: number, time: number, soon: number): boolean => {
		this.gather(time, x, z);
		for (let i = 0; i < this.count; i++) {
			const b = this.near[i]!;
			const [dx, dz] = [x - b.x, z - b.z];
			const ahead = dx * b.fx + dz * b.fz;
			if (Math.abs(dx * b.fz - dz * b.fx) > b.wide + AIR) continue;
			if (ahead > -b.half - AIR && ahead < b.half + AIR + b.v * soon) return true;
		}
		return false;
	};
}
