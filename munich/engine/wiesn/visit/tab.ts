// What the walker has ordered, drunk and clinked in the tents, and what it does to them. Everything
// follows from the seconds at which they asked for something, so any second can be asked again.
// The picture is in mug.ts, the waitress in serve.ts.
import { type Cam, clamp } from '../../move/wish';
import { type Hall, isThere, type Place, placesOf } from '../inside/plan';
import { LAST } from '../inside/life/when';
import { type Service, serviceFor } from './serve';

/** Seconds of a draught, of a toast with the draught that belongs to it, and of being served. */
export const [DRAUGHT, TOAST, HANDED] = [3.6, 6.4, 1.3] as const;
/** Draughts in a litre for somebody who presses a key for each. */
export const GULPS = 10;
/** Seconds until beer is felt, and until two thirds of it are gone again. */
const [FELT, GONE] = [12, 150] as const;
/** Litres after which it gets no worse. */
const MOST = 3;

export type Cup = {
	hall: Hall;
	place: Place;
	service: Service;
	/** When each draught and each toast began. */
	draughts: number[];
	toasts: number[];
};
/** What the one key does for whoever sits at a table. */
export type Asks = '' | 'order' | 'again' | 'served' | 'clink' | 'drink';

const soft = (from: number, to: number, v: number): number => {
	const f = clamp((v - from) / (to - from), 0, 1);
	return f * f * (3 - 2 * f);
};

/** The last of some seconds that is not after another, or long ago. */
export const lastOf = (list: readonly number[], time: number): number =>
	list.findLast((at) => at <= time) ?? -1e9;

export class Tab {
	cup: Cup | null = null;
	/** Every draught of the evening: when, and how much. */
	private readonly had: { time: number; litres: number }[] = [];
	/** Whether beer may move the picture: one setting, and off for whoever wants less motion. */
	sways = true;

	/** The end of what the hands do now. */
	private busy(time: number): boolean {
		const { draughts = [], toasts = [] } = this.cup ?? {};
		return time < lastOf(draughts, time) + DRAUGHT || time < lastOf(toasts, time) + TOAST;
	}

	/** How full the glass is, 1 to 0. */
	level(time: number): number {
		const { cup } = this;
		if (!cup) return 0;
		let gone = 0;
		for (const at of cup.draughts) gone += soft(1, 2.4, time - at);
		for (const at of cup.toasts) gone += soft(3.4, 4.8, time - at);
		return Math.max(1 - gone / GULPS, 0);
	}
	private spent({ draughts, toasts }: Cup): boolean {
		return draughts.length + toasts.length >= GULPS;
	}

	/** What the key would do for somebody at this place now. */
	asks(place: Place, time: number, hour: number): Asks {
		const { cup } = this;
		const mine = cup?.place === place ? cup : null;
		if (!mine || (this.spent(mine) && !this.busy(time)))
			return hour >= 10 && hour < LAST ? (mine ? 'again' : 'order') : '';
		if (time < mine.service.comes + HANDED) return 'served';
		return !mine.toasts.length && this.friends(mine, hour) ? 'clink' : 'drink';
	}
	/** Whether anybody else sits at the table. */
	private friends({ hall, place }: Cup, hour: number): boolean {
		return placesOf(hall).some((p) => p.table === place.table && isThere(p, hour));
	}

	does(word: string, hall: Hall, place: Place, time: number): void {
		if (word === 'order' || word === 'again') {
			const service = serviceFor(hall, place, time);
			this.cup = { hall, place, service, draughts: [], toasts: [] };
			return;
		}
		if (!this.cup || this.busy(time)) return;
		if (word !== 'clink' && word !== 'drink') return;
		(word === 'clink' ? this.cup.toasts : this.cup.draughts).push(time);
		this.had.push({ time: time + (word === 'clink' ? 3.4 : 1), litres: 1 / GULPS });
	}

	/** The toast a table of a hall is asked to join, by the second it began. */
	toastAt(hall: Hall, table: number): number | null {
		const { cup } = this;
		if (cup?.hall !== hall || cup.place.table !== table) return null;
		return cup.toasts.at(-1) ?? null;
	}

	/** 0 sober to 1: it comes slowly and goes within some minutes of the city's clock. */
	merry(time: number): number {
		let sum = 0;
		for (const h of this.had) {
			const since = time - h.time;
			if (since > 0) sum += h.litres * (1 - Math.exp(-since / FELT)) * Math.exp(-since / GONE);
		}
		return Math.min(sum / MOST, 1);
	}

	/** Lets the picture sway a little: slowly, never far, and the same at the same second. */
	moves(cam: Cam, time: number, calm = 1): void {
		const m = this.sways ? this.merry(time) * calm : 0;
		if (m < 0.002) return;
		const wave = (round: number, off: number) => Math.sin((time / round + off) * Math.PI * 2);
		cam.yaw += m * 0.045 * (0.6 * wave(5.3, 0) + 0.4 * wave(8.9, 0.2));
		cam.pitch += m * 0.028 * (0.7 * wave(6.7, 0.6) + 0.3 * wave(3.9, 0.1));
		cam.roll += m * 0.06 * (0.65 * wave(7.9, 0.35) + 0.35 * wave(4.7, 0));
	}
	/** How soft the picture is, in thousandths of its height. */
	blur(time: number): number {
		return this.sways ? 3 * this.merry(time) ** 1.2 : 0;
	}
}

/** How bright the hall is in which the eye is, for one's own hands; 0 outside: ../index.ts. */
export const glow = { now: 0 };

/** The one walker's. */
export const tab = new Tab();
