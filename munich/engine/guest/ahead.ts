// What the traffic will do. It follows from the second alone, so a second copy of it can run ahead
// and tell a driver who will come past in half a minute. Nothing is ever asked to give way: whoever
// wants to stop or to pull out waits until the others leave room for it anyway.
//
// The copy costs as much as the traffic itself. It starts when somebody holds out a hand and
// catches up over some seconds, by the clock of the city and not by the speed of the computer.
import { TRAM } from '../traffic/sim/kinds';
import { Bars } from '../traffic/sim/bars';
import { Cars, STEP } from '../traffic/sim/cars';
import { carPose, newPose, tramPose } from '../traffic/sim/pose';
import { Buses } from '../traffic/sim/bus/buses';
import { BUSES, CARS, State, TRAMS, VEHICLES } from '../traffic/sim/state';
import { Trams } from '../traffic/sim/trams';
import type { World } from '../traffic/sim/world';
import type { Yield } from '../traffic/folk/yield';
import { hidden } from './route';

/** Steps that are kept, and how far ahead the copy runs: two minutes. */
const KEPT = 704;
const FAR = 600;
/** Steps in a second while it catches up. */
const RUSH = 60;
/** Sections of trams come after the vehicles. */
export const BODIES = VEHICLES + TRAMS * 4;
const PLACE = 4;

/** Seconds of one step of the traffic. */
export { STEP };

export class Ahead {
	/** The first and the last step that are known. */
	first = 0;
	last = -1;
	/** How often the traffic did something else than foreseen, because somebody stood in its way. */
	missed = 0;
	private readonly now: State;
	private readonly cars: Cars;
	private readonly trams: Trams;
	private readonly buses: Buses;
	private readonly people: Yield;
	private readonly view: World;
	/** What is known of every step. They are large, and most who walk never hold out a hand. */
	private places = new Float32Array(0);
	private paths = new Int16Array(0);
	private along = new Float32Array(0);
	private speeds = new Float32Array(0);
	private driven = new Float32Array(0);
	private readonly pose = newPose();
	private since = 0;

	constructor(readonly world: World) {
		const { plan, kinds, rounds } = world;
		const paths = plan.rails + plan.routes.length;
		this.now = new State(paths, rounds?.start.length);
		const bars = new Bars(paths);
		this.cars = new Cars(plan, this.now, bars, kinds);
		this.trams = new Trams(plan, this.now, bars, this.cars.length);
		this.buses = new Buses(plan, this.now, bars, this.cars.length, this.trams.length);
		this.trams.buses = this.buses.room;
		this.people = world.people.foreseen(this.now);
		this.cars.folk = this.trams.folk = this.buses.folk = this.people;
		// The drawing's own sums, asked of the copy.
		this.view = { plan, kinds, now: this.now, trams: this.trams, into: 0 } as unknown as World;
	}

	/** Seconds from `time` that are known. */
	seconds(time: number): number {
		return this.last * STEP - time;
	}

	/** Keeps up with the city, which stands at `time` now. */
	to(time: number): void {
		const step = this.world.now.clock[0]!;
		if (step < this.first || step > this.last || !this.agrees(step)) this.begin(step);
		const want = Math.min(
			step + FAR,
			this.since + Math.ceil((time / STEP - this.since) * RUSH * STEP)
		);
		// A slow frame must not make the next one slower still.
		for (let n = 0; this.last < want && n < 60; n++) this.step();
		this.first = Math.max(this.first, this.last - KEPT + 1);
	}

	/** Looks some seconds ahead at once: while the picture jumps to another place anyway. */
	rush(time: number, seconds: number): void {
		this.to(time);
		const want = this.world.now.clock[0]! + Math.min(seconds / STEP, FAR);
		while (this.last < want) this.step();
		this.first = Math.max(this.first, this.last - KEPT + 1);
	}

	/** Takes the city as it is now. */
	private begin(step: number): void {
		if (!this.places.length) this.room();
		if (this.last >= step && step >= this.first) this.missed++;
		this.now.load(this.world.now.keep());
		this.first = this.last = this.since = step;
		this.keep();
	}

	/** Keeps up for whoever still wants to know, and says whether somebody does. */
	follows(time: number, wanted: boolean): boolean {
		if (wanted) this.to(time);
		else this.forget();
		return wanted;
	}

	/** Lets go of it all once it has come to pass: it is worth nothing then, and large. */
	private forget(): void {
		const step = this.world.now.clock[0]!;
		if (!this.places.length || (step >= this.first && step <= this.last)) return;
		this.places = this.along = this.speeds = this.driven = new Float32Array(0);
		this.paths = new Int16Array(0);
		[this.first, this.last] = [0, -1];
	}

	/** Bytes in which it is kept. */
	get bytes(): number {
		const all = [this.places, this.paths, this.along, this.speeds, this.driven];
		return all.reduce((sum, { byteLength }) => sum + byteLength, 0);
	}

	private room(): void {
		this.places = new Float32Array(KEPT * BODIES * PLACE);
		this.paths = new Int16Array(KEPT * VEHICLES);
		this.along = new Float32Array(KEPT * VEHICLES);
		this.speeds = new Float32Array(KEPT * VEHICLES);
		this.driven = new Float32Array(KEPT * VEHICLES);
	}

	/** Whether what was foreseen for this step has come true. */
	private agrees(step: number): boolean {
		const at = (step % KEPT) * VEHICLES;
		const { s, path } = this.world.now;
		for (let i = 0; i < VEHICLES; i++) {
			if (path[i] !== this.paths[at + i]) return false;
			if (path[i] !== -1 && Math.abs(s[i]! - this.along[at + i]!) > 1e-3) return false;
		}
		return true;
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
		buses.depart(this.world.hour);
		people.step();
		now.clock[0]!++;
		this.last++;
		this.keep();
	}

	private keep(): void {
		const { now, view, pose, places } = this;
		const row = this.last % KEPT;
		const at = row * VEHICLES;
		for (let i = 0; i < VEHICLES; i++) {
			this.paths[at + i] = now.path[i]!;
			this.along[at + i] = now.s[i]!;
			this.speeds[at + i] = now.v[i]!;
			this.driven[at + i] = now.run[i]!;
			const k = (row * BODIES + i) * PLACE;
			if (now.path[i] === -1) {
				places[k] = Number.NaN;
				continue;
			}
			carPose(view, i, view.kinds[i]!, pose);
			this.put(k);
		}
		for (let t = 0; t < TRAMS; t++)
			for (let b = 0; b < 4; b++) {
				const k = (row * BODIES + VEHICLES + t * 4 + b) * PLACE;
				if (now.tramRoute[t] === -1 || b >= this.trams.sections[t]!) {
					places[k] = Number.NaN;
					continue;
				}
				tramPose(view, t, b, TRAM.section, pose);
				this.put(k);
			}
	}

	private put(k: number): void {
		const { places, pose } = this;
		places[k] = pose.x;
		places[k + 1] = pose.z;
		places[k + 2] = pose.fx;
		places[k + 3] = pose.fz;
	}

	private at(step: number, i: number): number {
		return (step % KEPT) * VEHICLES + i;
	}

	/** The path a vehicle is on at a known step, -1 when it is out of the world. */
	path(step: number, i: number): number {
		return this.paths[this.at(step, i)]!;
	}
	/** Metres of its front along that path. */
	s(step: number, i: number): number {
		return this.along[this.at(step, i)]!;
	}
	v(step: number, i: number): number {
		return this.speeds[this.at(step, i)]!;
	}
	/** Metres it has driven in all: a measure along its own way that never starts again. */
	run(step: number, i: number): number {
		return this.driven[this.at(step, i)]!;
	}

	/** The first known step from `from` on at which a vehicle is out of the drawn world. */
	rim(i: number, from: number): number {
		const { plan } = this.world;
		for (let n = Math.max(from, this.first); n <= this.last; n++) {
			const path = this.path(n, i);
			if (path === -1 || hidden(plan, path)) return n;
		}
		return Infinity;
	}

	/** The place of any body at a known step: x, z and the way it faces, from `where` on. */
	get bodies(): Float32Array {
		return this.places;
	}
	where(step: number, body: number): number {
		return ((step % KEPT) * BODIES + body) * PLACE;
	}
}
