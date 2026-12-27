// The trains as things one can board: the plain type of engine/move/ride.ts over the timetable.
import {
	type Cabin,
	type Door,
	newPose,
	type Pose,
	type Ride,
	type Rides,
	type Seat,
	type Trip
} from '../../move/ride';
import { type Car, carsOf, poseCar } from '../cars';
import type { Ways } from '../data';
import { SHUTS, type Train, type Trains } from '../trains';
import { zones } from './body';
import { MAKES } from './makes';

/** A body as passengers know it. A turned one is told the way its train runs, not its own way. */
function cabinOf(car: Car, first: boolean, last: boolean): Cabin {
	const make = MAKES[car.look];
	const w = car.turned ? -1 : 1;
	const widest = Math.max(...make.profile.map((p) => p[0]));
	const back = -make.long / 2;
	const front = make.long / 2 - make.cab;
	const doors = make.doors.flatMap((ahead): Door[] =>
		([1, -1] as const).map((side) => ({
			at: [side * widest, make.floor, ahead * w],
			wide: make.wide,
			side
		}))
	);
	const seats = zones(make).flatMap(({ from, to, kind }): Seat[] => {
		if (kind !== 'window' || to - from < 1.1 || to > front) return [];
		return ([1, -1] as const).flatMap((side) =>
			([1, -1] as const).map(
				(dir): Seat => ({
					at: [side * 0.98, make.floor, ((from + to) / 2 + dir * 0.72) * w],
					// Whoever sits at the front end of a bay looks back; the window is beside him.
					face: (dir * w > 0 ? Math.PI : 0) + side * (dir * w > 0 ? -0.9 : 0.9),
					sit: true
				})
			)
		);
	});
	const ends = car.turned ? [-front, -back] : [back, front];
	return {
		...{ length: make.long, width: widest * 2, height: make.profile.at(-1)![1] },
		floor: { half: 1.3, back: ends[0]!, front: ends[1]!, up: make.floor, ceiling: make.ceiling },
		...{ doors, seats, open: { front: !first, back: !last } }
	};
}

const cabins = new Map<number, readonly Cabin[]>();
function cabinsOf(long: number): readonly Cabin[] {
	let list = cabins.get(long);
	if (!list) {
		const cars = carsOf(long);
		// One can walk through a whole U-Bahn, but only through one unit of an S-Bahn.
		const unit = long < 120 ? cars.length : 4;
		list = cars.map((car, i) => cabinOf(car, i % unit === 0, i % unit === unit - 1));
		cabins.set(long, list);
	}
	return list;
}

/** A station's name as on its walls. */
const titleOf = ({ halls }: Ways, station: string): string =>
	halls.find((h) => h.place === station)?.title ?? '';

/** One train for as long as it is under the city. */
class Underground implements Ride {
	readonly id: string;
	readonly kind;
	readonly cabins: readonly Cabin[];
	private readonly own: Train;
	private readonly cars: readonly Car[];
	private readonly life: readonly [number, number];

	constructor(
		private readonly trains: Trains,
		private readonly ways: Ways,
		train: Train
	) {
		const { track } = trains.runs[train.track]!;
		this.own = { ...train };
		this.id = `${track.name} ${train.slot} ${train.turn}`;
		this.kind = track.system === 'u' ? ('ubahn' as const) : ('sbahn' as const);
		this.cars = carsOf(train.long);
		this.cabins = cabinsOf(train.long);
		this.life = [...trains.life(train.track, train.first, train.last)];
	}

	private at(time: number): Train | null {
		const age = time - this.own.start;
		if (age < this.life[0] || age > this.life[1]) return null;
		return this.trains.move(this.own, age);
	}

	pose(time: number, body: number, out: Pose): boolean {
		const train = this.at(time);
		if (!train) return false;
		poseCar(this.ways.tracks[train.track]!.line, train.at, this.cars[body]!, out);
		return true;
	}

	ends(time: number): number {
		const train = this.at(time);
		if (train?.halt !== this.own.last) return Infinity;
		const { halts } = this.trains.runs[train.track]!.motion;
		return halts[train.halt]!.leaves - SHUTS - train.age;
	}

	trip(time: number, out: Trip): void {
		const train = this.at(time) ?? this.own;
		const { motion } = this.trains.runs[train.track]!;
		const halt = motion.halts[train.halt];
		out.line = train.line;
		out.to = train.to;
		out.stop = halt ? titleOf(this.ways, halt.station) : '';
		out.speed = train.speed;
		out.doors = Math.max(train.left, train.right);
		out.side = train.left > 0.6 === train.right > 0.6 ? 0 : train.left > train.right ? 1 : -1;
	}
}

const pose = newPose();

export class TrainRides implements Rides {
	private readonly known = new Map<number, Underground>();

	constructor(
		private readonly trains: Trains,
		private readonly ways: Ways
	) {}

	to(time: number, hour: number): void {
		this.trains.to(time, hour);
	}

	near(time: number, x: number, y: number, z: number, r: number, out: Ride[]): number {
		let n = 0;
		const { trains, ways, known } = this;
		for (let i = 0; i < trains.count; i++) {
			const train = trains.list[i]!;
			// Its number in the day and the round in one, so that asking allocates nothing.
			const key = train.turn * 8192 + train.slot;
			let ride = known.get(key);
			if (!ride) {
				const { line } = ways.tracks[train.track]!;
				line.read(train.at, spotAt);
				if (Math.hypot(spotAt.x - x, spotAt.z - z) > train.long + r + 40) continue;
				if (known.size > 40) known.clear();
				known.set(key, (ride = new Underground(trains, ways, train)));
			}
			for (let b = 0; b < ride.cabins.length; b++) {
				if (!ride.pose(time, b, pose) || Math.abs(pose.y - y) > 5) continue;
				if (Math.hypot(pose.x - x, pose.z - z) > ride.cabins[b]!.length / 2 + r) continue;
				out[n++] = ride;
				break;
			}
		}
		return n;
	}
}
const spotAt = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lean: 0 };
