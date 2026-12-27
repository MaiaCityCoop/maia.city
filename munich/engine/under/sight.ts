// What an eye has got used to below the street where no station's light is known: in the dark of a
// tunnel, on the first metres into it, and in a lit carriage that runs through it.
import type { Vector3 } from 'three';
import { inward, newPose, type Ride, type Rides } from '../move/ride';
import type { Ways } from './data';
import { spot } from './line';

/** Mean light over pi, in lux: on a platform, between a tunnel's lamps, in a carriage. */
const STATION = 60;
const TUNNEL = 1.5;
export const CABIN = 60;
/** Metres into the tunnel within which one gets used to the dark. */
const DARK = 50;

export class Sight {
	/** Where every track leaves a station: x, y, z. */
	private readonly ports: Float32Array;
	private readonly rides: Ride[] = [];
	private readonly pose = newPose();
	private readonly at = { x: 0, y: 0, z: 0 };

	constructor(
		ways: Ways,
		private readonly trains: Rides
	) {
		const at = spot();
		const ports = ways.halls.flatMap(({ rails }) =>
			rails.flatMap(({ track, from, to }) => {
				const { line } = ways.tracks.find((t) => t.name === track)!;
				return [from, to].flatMap((s) => {
					const { x, y, z } = line.read(s, at);
					return [x, y, z];
				});
			})
		);
		this.ports = new Float32Array(ports);
	}

	/** Whether an eye is among the passengers of a train; the driver's cab stays dark. */
	aboard({ x, y, z }: Vector3, time: number): boolean {
		const { rides, pose, at } = this;
		const n = this.trains.near(time, x, y, z, 0.5, rides);
		for (let i = 0; i < n; i++) {
			const { cabins } = rides[i]!;
			for (let body = 0; body < cabins.length; body++) {
				if (!rides[i]!.pose(time, body, pose)) continue;
				inward(pose, x, y, z, at);
				const { half, back, front, up, ceiling } = cabins[body]!.floor;
				if (Math.abs(at.x) > half + 0.1 || at.y < up || at.y > ceiling) continue;
				if (at.z > back - 0.2 && at.z < front + 0.2) return true;
			}
		}
		return false;
	}

	/** Mean light over pi, in lux, that an eye outside of the stations has got used to. */
	used(eye: Vector3, time: number): number {
		if (this.aboard(eye, time)) return CABIN;
		const { ports } = this;
		let best = Infinity;
		for (let i = 0; i < ports.length; i += 3) {
			if (Math.abs(ports[i + 1]! + 2 - eye.y) > 6) continue;
			best = Math.min(best, Math.hypot(ports[i]! - eye.x, ports[i + 2]! - eye.z));
		}
		const t = Math.min(best / DARK, 1);
		return STATION * (TUNNEL / STATION) ** (t * t * (3 - 2 * t));
	}
}
