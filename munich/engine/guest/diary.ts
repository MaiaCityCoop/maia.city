// What a journey was, leg by leg, and the path of the eye through all of it. A film plays it again
// with its own camera keys, and because everything that moves follows from the second, the same
// tram, the same car and the same boat are there.
import type { HeightAt } from '../../city/height';
import type { Shot } from '../../film/types';
import { Record, shotOf } from '../move/record';
import type { Cam } from '../move/wish';
import { type Passenger, trip } from './aboard';
import type { Say } from './travel';

export type Leg = {
	/** 'foot', or what one rode in and its name. */
	kind: string;
	id: string;
	line: string;
	to: string;
	/** Seconds of the city's clock. */
	from: number;
	until: number;
};

export class Diary {
	readonly record = new Record();
	readonly legs: Leg[] = [];
	/** Seconds from the first note to the begin of each leg, and until now. */
	private readonly started: number[] = [];
	private noted = 0;

	/** Called once a step with the finished camera. */
	note(cam: Cam, on: Passenger | null, _say: Say, time: number, dt: number): void {
		this.record.note(cam, dt);
		if (this.legs.length) this.noted += dt;
		const id = on?.ride.id ?? '';
		let leg = this.legs.at(-1);
		if (!leg || leg.id !== id) {
			on?.ride.trip(time, trip);
			const kind = on?.ride.kind ?? 'foot';
			const [line, to] = on ? [trip.line, trip.to] : ['', ''];
			leg = { kind, id, line, to, from: time, until: time };
			this.legs.push(leg);
			this.started.push(this.noted);
		}
		leg.until = time;
	}

	clear(): void {
		this.record.clear();
		this.legs.length = this.started.length = this.noted = 0;
	}

	/**
	 * The whole journey, or the legs `from` to `to`, as one shot without a cut. The record forgets
	 * what is older than ten minutes, so a leg from before that begins where it still remembers.
	 */
	shot(
		height: HeightAt,
		shot: Omit<Shot, 'keys' | 'lasts' | 'cues'>,
		from = 0,
		to = this.legs.length - 1
	): Shot {
		const { lasts } = this.record;
		const lost = Math.max(this.noted - lasts, 0);
		const kept = (leg: number, or: number) => Math.max((this.started[leg] ?? or) - lost, 0);
		return shotOf(this.record, height, shot, kept(from, 0), kept(to + 1, lasts + lost));
	}
}
