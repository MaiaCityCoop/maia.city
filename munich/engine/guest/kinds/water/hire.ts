// The Kleinhesseloher See for a walker: boats with somebody at the oars or the pedals who takes a
// guest along, boats one rows or pedals oneself, the jetty to walk on, and the picture of the
// crewed ones. The lake's own boats (play/boats) go on as they are and only leave out what is
// moved from here.
import { chance } from '../../../people/random';
import type { Frame } from '../../../part';
import { BERTHS } from '../../../play/boats/lake/berths';
import { newFloat } from '../../../play/boats/lake/float';
import type { Obstacles } from '../../../play/boats/ride/around';
import { moulded } from '../../../play/boats/look/flotilla';
import type { Boating } from '../../../play/boats/ride/boating';
import type { Offers } from '../../offer';
import { type Afloat, afloat } from './hull';
import type { Lake } from './afloat';
import { crewed, lakeOf, surveyed } from './index';
import { floats, LakeLook, looking } from './look';
import { OwnBoats } from './own';
import { newPose } from '../../../move/ride';

/** With every boat out this share of the berths is empty, as play/boats/index.ts draws them. */
const EMPTY = 0.42;
const ALL = 30;

/** What play/boats asks before it draws a berth or lists what one can bump into. */
export type Others = { mine(berth: number): boolean; add(to: Obstacles): void };

const pose = newPose();
const float = newFloat();

/** The same made in pieces, for a lake somebody is just coming to. */
export function* hiring(boating: Boating): Generator<void, Hire> {
	yield* surveyed(BERTHS);
	yield* moulded();
	return yield* Hire.inPieces(boating);
}

export class Hire implements Others {
	readonly lake: Lake;
	readonly own: OwnBoats;
	readonly offers: readonly Offers[];
	private look?: LakeLook;
	private readonly crews = crewed(BERTHS);
	/** The outings of play/boats and the boat one rows, as the crews see them. */
	private readonly seen: Afloat[] = [];

	constructor(
		readonly boating: Boating,
		drawn = true
	) {
		this.lake = lakeOf(BERTHS, false);
		this.own = new OwnBoats(boating, BERTHS, (i) => this.mine(i));
		// Out with somebody else this hour: that berth lies empty.
		this.own.absent = (i) => chance(i, 81) < (boating.out / ALL) * EMPTY;
		this.offers = [this.lake, this.own];
		this.lake.others = (time, out) => this.around(time, out);
		// play/boats asks whoever is set here.
		Object.assign(boating, { others: this });
		if (drawn) this.look = new LakeLook(this.lake);
	}

	static *inPieces(boating: Boating): Generator<void, Hire> {
		const hire = new Hire(boating, false);
		yield;
		hire.look = yield* looking(hire.lake);
		return hire;
	}

	get object() {
		return this.look?.object;
	}

	mine(berth: number): boolean {
		return this.crews[berth]!;
	}

	/** Our boats, for whoever rows and must not go through them. */
	add(to: Obstacles): void {
		const { craft } = this.boating;
		for (const boat of this.lake.boats) {
			if (craft && Math.abs(boat.now.x - craft.x) + Math.abs(boat.now.z - craft.z) > 7) continue;
			boat.pose(this.lake.time, 0, pose);
			to.add(2000 + boat.no, BERTHS[boat.no]!.kind, floats(pose, float));
		}
	}

	/** Everybody else on the water at a second, with their speed. */
	private around(time: number, out: Afloat[]): void {
		const { boating, seen } = this;
		const { craft, fleet } = boating;
		const next = (n: number): Afloat => (seen[n] ??= afloat(0, 0, 0));
		let n = 0;
		for (; n < Math.min(boating.out, fleet.count); n++) {
			const a = next(n);
			fleet.at(n, time + 0.5, float);
			[a.vx, a.vz] = [float.x * 2, float.z * 2];
			fleet.at(n, time, float);
			a.x = float.x;
			a.z = float.z;
			a.yaw = float.yaw;
			a.vx -= float.x * 2;
			a.vz -= float.z * 2;
			out.push(a);
		}
		// Boats at their ropes: nobody is rowed through those either.
		for (const { berth, berthNo } of this.own.boats) {
			if (berthNo === boating.berth || this.own.absent(berthNo)) continue;
			const a = next(n++);
			Object.assign(a, { x: berth.x, z: berth.z, yaw: berth.yaw, vx: 0, vz: 0, w: 0 });
			out.push(a);
		}
		if (!craft) return;
		const [a, sin, cos] = [next(n), Math.sin(craft.yaw), Math.cos(craft.yaw)];
		Object.assign(a, { x: craft.x, z: craft.z, yaw: craft.yaw, w: craft.turn });
		a.vx = sin * craft.v + cos * craft.side;
		a.vz = -cos * craft.v + sin * craft.side;
		out.push(a);
	}

	update(frame: Pick<Frame, 'time' | 'dt' | 'camera' | 'air'>): void {
		const { wind } = this.own;
		// Between the trees half of the wind is left; which way it blows the hire knows no better.
		wind.y = frame.air.wind;
		wind.x = frame.air.wind * 0.5;
		wind.z = frame.air.wind * 0.3;
		this.look?.update(frame);
	}

	dispose(): void {
		if (this.boating.others === (this as unknown)) this.boating.others = null;
		this.look?.dispose();
	}
}
