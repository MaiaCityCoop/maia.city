// Every ride of the fair as something to get on: one offer each with all its free seats, and what
// one walks on to reach them. Where a seat is at a second is the ride's own business; here it only
// comes from the ride's frame into the city's.
import { Matrix4, Vector3 } from 'three';
import type { Entrance, Offer, Offers, Room } from '../../guest/offer';
import { besideOf } from '../../guest/queue';
import type { Indoors } from '../../move/space';
import type { Pose, Trip } from '../../move/ride';
import { HOURS, runsAt } from '../fest';
import type { FieldHeight } from '../layout';
import { CROSSING } from '../site';
import { type Standing, standing } from './all';
import { poseOfMatrix } from './frame';
import { teach } from './hands';

/** Half of somebody's shoulders, their height, and a step they take without thinking. */
const [BODY, TALL, STEP] = [0.24, 1.7, 0.35] as const;
const [m, spot, then] = [new Matrix4(), new Vector3(), new Vector3()];

class Fun implements Offer {
	readonly id: string;
	readonly kind: string;
	readonly sign: string;
	/** Its seats may stand on their heads: for eyes that turn with them (`headIn` in frame.ts). */
	readonly tumbles = true;
	private readonly rooms: Room[];
	private readonly turns: boolean;
	now = 0;
	runs = true;

	constructor(readonly at: Standing) {
		const { ride } = at;
		this.id = `fair ${ride.name}`;
		this.kind = ride.kind;
		this.sign = ride.sign;
		this.rooms = ride.carriers.map((c) => c.room);
		this.turns = ride.carriers.some((c) => c.other);
	}
	/** Where one first stands and then sits, the room changes with the second. */
	get cabins(): readonly Room[] {
		if (this.turns)
			this.at.ride.carriers.forEach((c, i) => {
				this.rooms[i] = c.other?.(this.now) ?? c.room;
			});
		return this.rooms;
	}
	private place(time: number, body: number): Matrix4 {
		return this.at.ride.carriers[body]!.at(this.runs ? time : 0, m).premultiply(this.at.into);
	}
	pose(time: number, body: number, out: Pose): boolean {
		poseOfMatrix(this.place(time, body), out);
		return true;
	}
	open(time: number, body: number, door: number): boolean {
		return this.runs && this.at.ride.carriers[body]!.open(time, door);
	}
	/** The pace of the first of its seats: enough for wind in the ears. */
	trip(time: number, out: Trip): void {
		spot.setFromMatrixPosition(this.place(time, 0));
		then.setFromMatrixPosition(this.place(time + 0.05, 0));
		const doors = this.open(time, 0, 0) ? 1 : 0;
		const speed = spot.distanceTo(then) / 0.05;
		Object.assign(out, { line: this.sign, to: '', stop: '', speed, doors, side: 0 });
	}
}

/** Metres before the first step of a way, and beside the way, from which its ride can be asked for. */
const [BEFORE, BESIDE] = [8, 1.8] as const;

function entranceOf(fun: Fun): Entrance {
	const { ride, into } = fun.at;
	const way = ride.way.map(([x, y, z]) => {
		const { x: a, y: b, z: c } = spot.set(x, y, z).applyMatrix4(into);
		return { x: a, y: b, z: c };
	});
	return {
		...{ offer: fun, way, reach: 1.9, hours: HOURS },
		runs: () => fun.runs,
		to: (time) => {
			fun.now = time;
		}
	};
}

export class FairRides implements Offers {
	private made?: { all: readonly Standing[]; fun: Fun[]; ways: Entrance[] };
	private now = 0;
	private runs = true;

	/** `there` is whether the fair stands at all. */
	constructor(
		private readonly height: FieldHeight,
		private readonly there: () => boolean = () => true
	) {}
	/** Laid out when the fair first stands, not when the city opens. */
	private get up(): NonNullable<FairRides['made']> {
		if (!this.made) {
			const all = standing(this.height);
			teach(all.map((s) => s.ride));
			const fun = all.map((s) => new Fun(s));
			this.made = { all, fun, ways: fun.map(entranceOf) };
			this.tell();
		}
		return this.made;
	}
	get all(): readonly Standing[] {
		return this.up.all;
	}
	private tell(): void {
		for (const f of this.made?.fun ?? []) {
			f.now = this.now;
			f.runs = this.runs;
		}
	}
	to(time: number, hour: number): void {
		this.now = time;
		this.runs = this.there() && runsAt(hour);
		this.tell();
	}
	near(_time: number, x: number, _y: number, z: number, r: number, out: Offer[]): number {
		out.length = 0;
		if (this.close(x, z, r))
			for (const f of this.up.fun) {
				const { into, far } = f.at;
				if (Math.hypot(x - into.elements[12]!, z - into.elements[14]!) < far + r) out.push(f);
			}
		return out.length;
	}

	enters(x: number, _y: number, z: number): Entrance | null {
		if (!this.close(x, z, BEFORE)) return null;
		let [best, least]: [Entrance | null, number] = [null, BEFORE];
		for (const it of this.up.ways) {
			const { way } = it;
			let far = Math.hypot(x - way[0]!.x, z - way[0]!.z);
			for (let i = 1; i < way.length; i++)
				if (besideOf(way[i - 1]!, way[i]!, { x, z }) < BESIDE) far = 0;
			if (far < least) [best, least] = [it, far];
		}
		return best;
	}

	/** The rides stand in the eastern half of the field: anywhere else nothing is asked further. */
	private close(x: number, z: number, r: number): boolean {
		return Math.hypot(x - CROSSING[0] - 200, z - CROSSING[1] + 80) < 340 + r && this.there();
	}
	/** Calls `ask` for the ride whose ground a place lies on, in that ride's own metres. */
	private on<T>(x: number, y: number, z: number, ask: (s: Standing, p: Vector3) => T): T | null {
		if (!this.close(x, z, 0)) return null;
		for (const s of this.all) {
			const { elements: e } = s.into;
			if (Math.abs(x - e[12]!) + Math.abs(z - e[14]!) > s.far * 1.5) continue;
			spot.set(x, y, z).applyMatrix4(s.back);
			const [a, b] = s.ground.half;
			// Turned by a quarter, a ride's half across is its depth; the wheel's round is wider.
			const [w, d] = s.ride.name === 'wheel' ? [14, 11] : [b + 1, a + 1];
			if (Math.abs(spot.x) <= w && Math.abs(spot.z) <= d) return ask(s, spot);
		}
		return null;
	}
	readonly indoors: Indoors = {
		floor: (x, y, z) =>
			this.on(x, y, z, ({ ride, into }, p) => {
				let best: number | null = null;
				for (const deck of ride.decks) {
					const h = deck(p.x, p.z);
					if (h !== null && h <= p.y + 1e-6 && (best === null || h > best)) best = h;
				}
				return best === null ? null : best + into.elements[13]!;
			}),
		free: (x, y, z) =>
			this.on(x, y, z, ({ ride }, p) => {
				for (const b of ride.blocks) {
					if (p.y + TALL < b.from || p.y + STEP > b.to) continue;
					if (Math.abs(p.x - b.x) < b.w + BODY && Math.abs(p.z - b.z) < b.d + BODY) return false;
				}
				return null;
			})
	};
}

/** Several insides told as one: the first that has a say about a place is right. */
export const roomsOf = (list: readonly Indoors[]): Indoors => ({
	floor(x, y, z) {
		let best: number | null = null;
		for (const { floor } of list) {
			const h = floor(x, y, z);
			if (h !== null && (best === null || h > best)) best = h;
		}
		return best;
	},
	free(x, y, z) {
		for (const { free } of list) {
			const say = free(x, y, z);
			if (say !== null) return say;
		}
		return null;
	},
	ceiling(x, y, z) {
		for (const { ceiling } of list) {
			const top = ceiling?.(x, y, z) ?? null;
			if (top !== null) return top;
		}
		return null;
	}
});
