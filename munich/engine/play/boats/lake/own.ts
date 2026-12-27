// The picture of the boat one rows oneself: hands on the oars, knees, the wake, drops and rings
// where the blades came out. The ride itself is ride/boating.ts.
import { Matrix4 } from 'three';
import { takeWake } from '../../../lake/shore/wakes';
import type { Crew } from '../crew/crew';
import { pose } from '../crew/poses';
import type { Wet } from '../look/wet';
import type { Vessel, Vessels } from '../look/vessels';
import { OUTBOARD } from '../model/oar';
import type { Boating } from '../ride/boating';
import { onOar } from '../ride/strokes';
import { floatMatrix, place } from './float';
import { newDoing } from './outing';

export class Own {
	private readonly matrix = new Matrix4();
	private readonly doing = newDoing();
	private readonly wake = takeWake(1.3);

	constructor(private readonly vessels: Vessels) {
		this.wake.off = true;
	}

	update(
		ride: Boating,
		vessel: Vessel | undefined,
		time: number,
		crew: Crew,
		who: number,
		wet: Wet
	) {
		const c = ride.craft;
		this.wake.off = !c;
		if (!c || !vessel) return;
		const { matrix, doing, wake } = this;
		floatMatrix(c, matrix);
		const row = c.kind === 'row';
		wake.x = c.x;
		wake.z = c.z;
		wake.speed = Math.hypot(c.v, c.side);
		wake.turn = Math.atan2(
			Math.sin(c.yaw) * c.v + Math.cos(c.yaw) * c.side,
			Math.cos(c.yaw) * c.v - Math.sin(c.yaw) * c.side
		);
		wake.wide = row ? 1.3 : 1.6;
		doing.arms = c.oars;
		doing.crank = c.crank;
		doing.rudder = c.rudder;
		doing.effort = Math.min(Math.abs(c.cadence) / 3, 1);
		this.vessels.show(vessel, matrix, 0, doing);
		// Until one sits, nobody sits there.
		if (ride.seated > 0.8) {
			const body = crew.body(who);
			pose(body, row ? 'row' : 'right', doing, 11, time);
			body.turn = body.tilt = 0;
			crew.put(who, matrix, 0, !ride.watched);
		}
		if (row) this.blades(ride, time, wet);
		else wet.paddle(c.x, c.z, c.yaw, c.v, doing.effort, time, true);
	}

	/** Rings and drops of both blades. */
	private blades(ride: Boating, time: number, { drops, rings }: Wet): void {
		rings.trail(ride.marks.list, time);
		ride.craft!.oars.forEach((o, i) => {
			const side = i as 0 | 1;
			const blade = ride.marks.blades[i]!;
			const seed = Math.round(blade.born * 60);
			drops.splash(blade.x, blade.z, time - blade.born, seed, blade.in ? 1 : 0.5);
			if (o.dip > 0.2) return;
			place(this.matrix, onOar(o, side, OUTBOARD - 0.4, near), a);
			place(this.matrix, onOar(o, side, OUTBOARD - 0.02, near), b);
			drops.drip(a, b, o.wet * 0.9, 900 + i, time);
		});
	}
}
const near = [0, 0, 0];
const a: [number, number, number] = [0, 0, 0];
const b: [number, number, number] = [0, 0, 0];
