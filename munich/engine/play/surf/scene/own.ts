// The player's own body: arms, legs and the board, as one sees them from one's own eyes, or whole
// when a camera elsewhere looks on. It moves as the ride says and never decides anything.
import { landAt, westAt, ZERO } from '../../../eisbach/plan';
import { mixPose, newBones, P, POSE, solve } from '../body/skeleton';
import type { Figures, Stage } from '../look/figures';
import { OUT, RIDE, WAIT } from '../poses';
import { lay, newRiding, type Riding } from '../ride/path';
import { HEAD, type Surfing } from '../ride/surfing';
import { between, clamp, ease } from './dice';
import { balance, shift, stageAt } from './motion';

const row = new Float64Array(POSE);
const bones = newBones();
const stage: Stage = new Float64Array(12);

export class Own {
	/** The board on the water, for the spray. */
	readonly riding: Riding = newRiding();

	constructor(
		private readonly figures: Pick<Figures, 'show' | 'pose'>,
		private readonly at: number
	) {}

	/** False when there is nobody to show. */
	update(s: Surfing, time: number): boolean {
		const { phase, since } = s;
		if (phase === 'none') return false;
		const { at } = s;
		const t = clamp(since, 0, 9);
		if (phase === 'wait') {
			row.set(WAIT.underRight);
			stageAt(stage, at.x, at.y, at.z, at.yaw, 1);
		} else if (phase === 'jump') this.leap(s, t / 0.95);
		else if (phase === 'ride') this.ride(s, time);
		else if (phase === 'fall') this.fall(s, ease(t / 0.75));
		else if (phase === 'under') {
			this.figures.show(this.at, -1);
			return true;
		} else if (phase === 'swim') {
			row.set(OUT.swim);
			for (const i of [0, 1] as const) {
				const way = time * 5 + i * Math.PI;
				row[P.hand[i] + 1]! += 0.14 * Math.sin(way);
				row[P.hand[i] + 2]! += 0.2 * Math.cos(way);
			}
			stageAt(stage, at.x, at.y - 1.35, at.z, at.yaw, 1);
		} else {
			const up = phase === 'climb' ? ease(t / 2.3) : 1;
			mixPose(
				up < 0.5 ? OUT.press : OUT.crouch,
				up < 0.5 ? OUT.crouch : WAIT.underRight,
				(up * 2) % 1.0001,
				row
			);
			const x = between(at.x, westAt(at.z) - 0.5, up);
			stageAt(stage, x, between(ZERO, landAt(westAt(at.z) - 0.5, at.z), up), at.z, -0.87, 1);
		}
		this.figures.show(this.at, 0);
		this.figures.pose(this.at, solve(row, bones), stage);
		return true;
	}

	private leap(s: Surfing, t: number): void {
		const { cam } = s;
		const go = ease(t);
		mixPose(WAIT.underRight, RIDE.low, go, row);
		const lead = Math.min(ease(t * 1.8), 1);
		for (let i = 0; i < 6; i++) row[P.thing + i] = WAIT.underRight[P.thing + i]! * (1 - lead);
		row[P.thing + 1]! -= 0.35 * Math.sin(Math.PI * t) * lead;
		// The feet land where the head will be over the board.
		const [sin, cos] = [Math.sin(cam.yaw) * go, Math.cos(cam.yaw) * go];
		const x = cam.x - cos * HEAD.right - sin * HEAD.ahead;
		const z = cam.z - sin * HEAD.right + cos * HEAD.ahead;
		stageAt(stage, x, cam.y - between(1.66, HEAD.up, go), z, cam.yaw, 1);
	}
	private ride(s: Surfing, time: number): void {
		const b = s.board_!;
		const { riding: r } = this;
		Object.assign(r, { x: b.x, y: b.y, z: b.z, yaw: b.yaw, v: b.across, going: b.vx });
		lay(r, time);
		r.roll = clamp(r.roll + b.edge * 0.9, -0.8, 0.8);
		r.turning = -b.yawRate * 2.2;
		r.tall = clamp(0.7 - Math.abs(b.edge) * 1.4, 0, 1);
		mixPose(RIDE.low, RIDE.tall, r.tall, row);
		// Seen from above both palms look at the water.
		row[P.hand[0] + 5] = row[P.hand[1] + 5] = 1.45;
		row[P.hand[0] + 4] = row[P.hand[1] + 4] = -0.5;
		balance(row, r, time, 3);
		// The body goes over with its own lean, whatever the board does.
		const more = Math.sin(b.lean) * 0.75 - Math.sin(r.roll * 0.55) * 0.42;
		shift(row, more, -0.12 * Math.abs(more), 0, 1.25);
		row[P.back + 1]! += 0.35 * (b.lean - b.even);
		row[P.thing] = row[P.thing + 1] = row[P.thing + 2] = row[P.thing + 3] = 0;
		row[P.thing + 4] = -r.pitch;
		row[P.thing + 5] = r.roll;
		stageAt(stage, r.x, r.y, r.z, r.yaw, 1);
	}
	private fall(s: Surfing, t: number): void {
		const { at, tips } = s;
		mixPose(RIDE.low, OUT.thrown, Math.min(t * 1.4, 1), row);
		const side = tips * 1.3 * t;
		row[P.thing] = -side * 0.8;
		row[P.thing + 1] = 0.7 * Math.sin(Math.PI * t * 0.8) + t * t * 0.8;
		row[P.thing + 4] = -1.2 * t;
		row[P.thing + 5] = -tips * 2.2 * t;
		const [x, z] = [at.x + Math.cos(at.yaw) * side, at.z + Math.sin(at.yaw) * side];
		stageAt(stage, x, at.y - 1.6 * t * t, z, at.yaw + tips * 0.8 * t, 1, -0.5 * t, tips * 1.1 * t);
	}
}
