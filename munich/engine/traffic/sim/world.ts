// The traffic as a function of the second and the hour. It runs in even steps from a start that is
// always the same, and keeps a copy every few seconds, so a film may jump to any moment.
import { BIKE, CAR } from '../network/lanes';
import { Folk } from '../folk';
import type { Rounds } from '../folk/rounds';
import { Yield } from '../folk/yield';
import type { Plan } from '../network/plan';
import { made } from '../../render/queue';
import { Bars } from './bars';
import { Buses } from './bus/buses';
import { Cars, STEP } from './cars';
import { carKind, chance, type Kind } from './kinds';
import { BIKES, BUSES, CARS, State, TRAMS, VEHICLES } from './state';
import { Trams } from './trams';

/** Steps driven before second 0, so queues have formed and buses stand at stops. */
const WARM = 450;
/** Steps between two kept moments, and how many are kept. */
const KEEP = 50;
const MOST = 40;
/** Up to this second the picture depends on the second and the hour alone. */
const FILM = 240;

/** The share of the busiest traffic at each hour, as counted on the Altstadtring on a weekday. */
const HOURS: [number, number][] = [
	[0.6, 0.25],
	[5, 0.1],
	[6.3, 0.45],
	[10.1, 1],
	[15, 0.8],
	[19.8, 1],
	[22.4, 0.55],
	[24, 0.25]
];
export const density = (hour: number) => HOURS.find(([until]) => hour <= until)?.[1] ?? 0.25;

const kinds = (): Kind[] =>
	Array.from({ length: VEHICLES }, (_, i) => {
		if (i < CARS) return carKind(i);
		if (i < CARS + BUSES) return 'bus';
		return chance(i, 31) < 0.17 ? 'cargo' : 'bike';
	});

export class World {
	readonly now: State;
	readonly kinds = kinds();
	readonly cars: Cars;
	readonly trams: Trams;
	readonly buses: Buses;
	/** Seconds into the current step. */
	into = 0;
	private readonly bars: Bars;
	/** Kept moments by share of traffic: the step they show and the copy. */
	private readonly kept = new Map<number, { step: number; block: ArrayBuffer }[]>();
	private share = -1;
	/** The step in which the hour last changed. */
	private since = 0;
	/** The hour of the timetable that is driven. */
	hour = -1;
	private readonly doors: number[];
	/** People on foot as those who drive see them, and the walker among them. */
	readonly people: Yield;
	/** Steps after which nobody can tell whether they were driven or passed over. */
	skips = 6000;
	/** Takes a long way in pieces, for whoever has a picture to keep moving. Without it the traffic is
	 * there at once, as a film needs it; with it, `there` says whether it is. */
	slowly?: (way: Generator<void, void>) => void;
	there = true;
	/** The step that was asked for last. */
	private goal = 0;

	/** `rounds` are the people of the city (folk/town.ts); without them only the walker is on foot. */
	constructor(
		readonly plan: Plan,
		readonly rounds: Rounds | null = null
	) {
		const paths = plan.rails + plan.routes.length;
		this.now = new State(paths, rounds?.start.length);
		this.bars = new Bars(paths);
		this.cars = new Cars(plan, this.now, this.bars, this.kinds);
		this.trams = new Trams(plan, this.now, this.bars, this.cars.length);
		this.buses = new Buses(plan, this.now, this.bars, this.cars.length, this.trams.length);
		this.trams.buses = this.buses.room;
		this.people = new Yield(rounds && new Folk(rounds, this.now), plan.paths);
		this.cars.folk = this.trams.folk = this.buses.folk = this.people;
		this.doors = plan.net.links.filter((l) => l.junction === -2).map((l) => l.b);
	}

	/** Whether a vehicle takes part at this share of traffic; buses go by their timetable. */
	private drives(i: number, share: number): boolean {
		if (i < CARS) return i < CARS * share;
		if (i < CARS + BUSES) return false;
		return i - CARS - BUSES < BIKES * Math.min(share * share * 1.1, 1);
	}

	/** Puts everybody on the road: the longer and busier a lane, the more likely. */
	private *start(share: number): Generator<void, void> {
		const { now, plan } = this;
		now.load(new State(plan.rails + plan.routes.length).block);
		// What the last step barred is over: a start must not depend on what was driven before.
		this.bars.clear();
		now.clock[0] = -WARM;
		now.hour[0] = this.hour;
		const weights = plan.net.lanes.map(
			(l) => plan.paths.length[l.id]! * plan.draw[l.id]! * (l.use & CAR ? 1 : 0.7)
		);
		const sum = (use: number) =>
			plan.net.lanes.reduce((n, l) => n + (l.use & use ? weights[l.id]! : 0), 0);
		const total = [0, sum(CAR), sum(BIKE)];
		for (let i = 0; i < VEHICLES; i++) {
			if (i % 16 === 0) yield;
			if (!this.drives(i, share)) continue;
			const use = this.cars.use[i]!;
			for (let tries = 0; tries < 60; tries++) {
				let pick = chance(i, tries, 41) * total[use]!;
				const lane = plan.net.lanes.findIndex(
					(l) => (l.use & use) > 0 && (pick -= weights[l.id]!) < 0
				);
				if (lane === -1) continue;
				const last = now.last[lane]!;
				const room =
					last === -1 ? plan.stop[lane]! - 1 : now.s[last]! - this.cars.length[last]! - 3;
				if (room < this.cars.length[i]! + 1) continue;
				this.cars.appear(i, lane, room);
				break;
			}
		}
		this.trams.place();
		this.buses.place(this.hour);
	}

	private step(): void {
		const { now, cars, trams, buses, people } = this;
		people.look();
		trams.announce();
		buses.announce();
		for (let i = 0; i < VEHICLES; i++) cars.decide(i);
		for (let t = 0; t < TRAMS; t++) trams.decide(t);
		for (let i = CARS; i < CARS + BUSES; i++) buses.decide(i);
		for (let i = 0; i < VEHICLES; i++) cars.move(i);
		for (let t = 0; t < TRAMS; t++) trams.move(t);
		for (let i = CARS; i < CARS + BUSES; i++) buses.move(i);
		buses.depart(this.hour);
		people.step();
		now.clock[0]!++;
	}

	/** Brings the traffic to a second of an hour. */
	to(time: number, hour: number): void {
		const want = density(hour);
		const step = (this.goal = Math.floor(time / STEP + 1e-4));
		this.into = time - step * STEP;
		if (!this.there) return;
		const at = this.now.clock[0]!;
		const film = time < FILM;
		const shift = Math.floor(((hour % 24) + 24) % 24);
		const other = want !== this.share || shift !== this.hour;
		// An hour of the clock that passes by itself changes nothing on the street at once.
		const leap = shift !== this.hour && (shift !== (this.hour + 1) % 24 || at < this.since + 3000);
		if (shift !== this.hour) this.since = at;
		this.hour = this.now.hour[0] = shift;
		this.people.at(shift);
		if (this.share < 0 || step < at || step > at + 60 || (film && other)) {
			this.there = false;
			const way = this.arrive(want);
			if (this.slowly) this.slowly(way);
			else made(way);
			if (!this.there) return;
		} else if (leap) {
			this.trams.place();
			this.buses.place(shift);
		}
		while (this.now.clock[0]! < step) {
			this.step();
			this.remember();
			if (!film && want !== this.share) this.adapt(want);
		}
	}

	/** The whole way to the step that is asked for by then: time goes on meanwhile. */
	private *arrive(share: number): Generator<void, void> {
		yield* this.jump(share);
		while (this.now.clock[0]! < this.goal) {
			this.step();
			this.remember();
			yield;
		}
		this.there = true;
	}

	/** Goes back to the nearest kept moment before a step, or to the start. */
	private *jump(share: number): Generator<void, void> {
		this.share = share;
		const key = share * 1000 + this.hour;
		let list = this.kept.get(key);
		if (!list) {
			yield* this.start(share);
			while (this.now.clock[0]! < 0) {
				this.step();
				yield;
			}
			this.kept.set(key, (list = [{ step: 0, block: this.now.keep() }]));
			// Six hours are enough to go back to; a day of them would fill the memory.
			if (this.kept.size > 6) this.kept.delete(this.kept.keys().next().value!);
		}
		const step = this.goal;
		let best = list[0]!;
		for (const k of list) if (k.step <= step && k.step > best.step) best = k;
		this.now.load(best.block);
		// Nobody can tell ten minutes later from ten minutes and an hour: skip what is not seen.
		if (step - best.step <= this.skips) return;
		this.now.clock[0] = step - ((step - best.step) % 400) - 400;
		this.trams.place();
		this.buses.place(this.hour);
	}

	private remember(): void {
		const step = this.now.clock[0]!;
		const list = this.kept.get(this.share * 1000 + this.hour);
		if (!list || step % KEEP || step > FILM / STEP || list.length >= MOST) return;
		if (list.at(-1)!.step < step) list.push({ step, block: this.now.keep() });
	}

	/** In the free city more or fewer cars come in at the edge as the hour changes. */
	private adapt(share: number): void {
		const { now, plan } = this;
		let open = false;
		for (let i = 0; i < VEHICLES; i++) {
			if (i === CARS) i += BUSES;
			const [on, should] = [now.path[i] !== -1, this.drives(i, share)];
			if (on === should) continue;
			open = true;
			if (!should) {
				this.cars.retire(i);
				continue;
			}
			if (now.clock[0]! % 5) continue;
			const lane = this.doors[(now.clock[0]! / 5 + i) % this.doors.length]!;
			const last = now.last[lane]!;
			const clear = last === -1 || now.s[last]! - this.cars.length[last]! > 14;
			if (!(plan.net.lanes[lane]!.use & this.cars.use[i]!) || !clear || now.stored[lane]! > 40)
				continue;
			now.v[i] = 5;
			this.cars.appear(i, lane, 0);
		}
		if (!open) this.share = share;
	}
}
