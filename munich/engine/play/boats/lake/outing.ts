// The picture of everybody out on the lake: who sits in which boat, what they do at this second,
// the wake behind them and the drops from their oars.
import { Matrix4 } from 'three';
import { LEVEL } from '../../../lake/place';
import { takeWake, type Wake } from '../../../lake/shore/wakes';
import { chance, clamp } from '../../../people/random';
import type { Crew, Someone } from '../crew/crew';
import { type Doing, pose, type Role } from '../crew/poses';
import type { Vessel, Vessels } from '../look/vessels';
import type { Wet } from '../look/wet';
import { OUTBOARD, PRESS } from '../model/oar';
import { BEAT, byClock, DRIVE, onOar } from '../ride/strokes';
import type { Fleet } from './fleet';
import { floatMatrix, newFloat, place } from './float';

const ROLES: Record<string, readonly Role[]> = {
	'row couple': ['row', 'stern'],
	'row friends': ['row', 'stern', 'bow'],
	'row family': ['row', 'stern', 'child'],
	'row circles': ['row', 'stern'],
	'row alone': ['row'],
	'row asleep': ['asleep'],
	'pedal couple': ['left', 'right'],
	'pedal friends': ['left', 'right', 'backLeft'],
	'pedal family': ['left', 'right', 'backLeft', 'backRight']
};
const isChild = (role: Role, crew: string) =>
	role === 'child' || (crew === 'family' && role.startsWith('back'));

type Boat = { vessel: Vessel; wake: Wake; first: number; roles: readonly Role[]; own: number };
export const newDoing = (): Doing => ({
	arms: [
		{ sweep: 0, dip: 0, flat: 0 },
		{ sweep: 0, dip: 0, flat: 0 }
	],
	...{ crank: 0, rudder: 0, effort: 0, child: 0 }
});

/** Everyone aboard, in the order they are drawn: `first` of a boat counts into this list. */
export function crews(fleet: Fleet): Someone[] {
	return fleet.rounds.flatMap((r) =>
		ROLES[`${r.kind} ${r.crew}`]!.map((role, k) => ({
			seed: 7001 + r.seed * 17 + k,
			child: isChild(role, r.crew),
			hat: role === 'asleep'
		}))
	);
}

export class Outing {
	private readonly boats: Boat[];
	private readonly float = newFloat();
	private readonly matrix = new Matrix4();
	private readonly doing = newDoing();

	constructor(
		private readonly fleet: Fleet,
		private readonly vessels: Vessels,
		from: number
	) {
		let first = from;
		this.boats = fleet.rounds.map((r, i) => {
			const roles = ROLES[`${r.kind} ${r.crew}`]!;
			const no = r.kind === 'row' ? 19 + i : i * 5 + 3;
			const vessel = vessels.add(r.kind, no, chance(i, 91));
			const wake = takeWake(r.kind === 'row' ? 1.3 : 1.6);
			wake.off = true;
			first += roles.length;
			return { vessel, wake, first: first - roles.length, roles, own: chance(i, 92) };
		});
	}

	/** Draws the first `count` boats at a second, seen from a place. */
	update(
		count: number,
		time: number,
		eye: { x: number; y: number; z: number },
		crew: Crew,
		wet: Wet
	) {
		const { float, matrix } = this;
		this.boats.forEach((boat, i) => {
			boat.wake.off = i >= count;
			if (i >= count) {
				this.vessels.hide(boat.vessel);
				return;
			}
			this.fleet.at(i, time, float);
			floatMatrix(float, matrix);
			const far = Math.hypot(eye.x - float.x, eye.y - LEVEL, eye.z - float.z);
			const { crew: kind } = this.fleet.rounds[i]!;
			this.act(boat, kind, time);
			const { wake } = boat;
			wake.x = float.x;
			wake.z = float.z;
			wake.turn = float.yaw;
			wake.speed = kind === 'asleep' ? 0 : this.fleet.speed;
			this.vessels.show(boat.vessel, matrix, far, kind === 'asleep' ? undefined : this.doing);
			boat.roles.forEach((role, k) => {
				const who = boat.first + k;
				pose(crew.body(who), role, this.doing, who * 31, time);
				crew.put(who, matrix, far);
			});
			if (far < 70 && boat.vessel.kind === 'pedal')
				wet.paddle(
					float.x,
					float.z,
					float.yaw,
					wake.speed,
					this.doing.effort * 0.7,
					time,
					far < 16
				);
			if (far < 30 && boat.vessel.kind === 'row' && this.doing.effort > 0.4 && kind !== 'asleep')
				this.water(i, time, wet);
		});
	}

	/** What the crew does at this second. */
	private act(boat: Boat, kind: string, time: number): void {
		const { doing, fleet } = this;
		const { speed } = fleet;
		doing.rudder = clamp(fleet.turning * 3, -0.7, 0.7);
		doing.child = kind === 'family' ? (boat.own < 0.5 ? 1 : -1) : 0;
		if (boat.vessel.kind === 'pedal') {
			doing.effort = clamp((speed - 0.08) / 0.15, 0, 1);
			doing.crank = fleet.gone / 0.27;
			return;
		}
		doing.effort = clamp((speed - 0.12) / 0.25, 0, 1);
		const share = time / BEAT + boat.own;
		byClock(share, doing.effort, doing.arms[0]);
		// Whoever goes in circles has only ever found one of the oars.
		byClock(share + 0.012, kind === 'circles' ? 0 : doing.effort, doing.arms[1]);
	}

	/** Drops from the blades in the air, and rings where the last strokes ended. */
	private water(i: number, time: number, { drops, rings }: Wet): void {
		const boat = this.boats[i]!;
		const share = time / BEAT + boat.own;
		const since = (share - Math.floor(share) - DRIVE) * BEAT;
		for (const side of [0, 1] as const) {
			const arm = this.doing.arms[side];
			if (arm.dip > 0.2 || (side && this.fleet.rounds[i]!.crew === 'circles')) continue;
			place(this.matrix, onOar(arm, side, OUTBOARD - 0.4, near), a);
			place(this.matrix, onOar(arm, side, OUTBOARD - 0.02, near), b);
			drops.drip(a, b, Math.max(0.9 - since * 0.55, 0), i * 7 + side, time);
		}
		// Where the boat was at the end of a stroke, its blades came out abreast of the stern seat.
		for (let back = 0; back < 2; back++) {
			const age = since + back * BEAT + (since < 0 ? BEAT : 0);
			this.fleet.at(i, time - age, this.float);
			floatMatrix(this.float, this.matrix);
			byClock(DRIVE, 1, this.doing.arms[0]);
			for (const side of [0, 1] as const) {
				if (side && this.fleet.rounds[i]!.crew === 'circles') continue;
				place(this.matrix, onOar(this.doing.arms[0], side, PRESS, near), a);
				rings.put(a[0], a[2], age, 0.28, 0.105);
			}
		}
	}
}
const near = [0, 0, 0];
const a: [number, number, number] = [0, 0, 0];
const b: [number, number, number] = [0, 0, 0];
