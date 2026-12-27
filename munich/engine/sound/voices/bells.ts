// Church bells. A bell is a chord: an octave under the note one hears lies the hum, above it prime,
// a minor third, a fifth and the nominal, and each of them is two tones a hair apart, because no
// bell is quite round; so it beats. The high parts die in a second, the hum carries for a minute.
import type { Tools } from '../tools';
import type { Voice } from './case';

/** One bell in one tower and the film's seconds at which its hammer falls. */
export type Toll = {
	id: number;
	/** The note one hears, in hertz. */
	hz: number;
	/** Seconds until the hum has died to a third: large bells sing longest. */
	long: number;
	strikes: readonly number[];
};

/** The bell itself: its partials, and what they do when the hammer falls. */
export function bronze(k: Tools) {
	const { chance, rate } = k;
	/** Part of the note, how strong right after the blow, how long against the hum. */
	const PARTIALS = [
		[0.5, 0.34, 1],
		[1, 0.42, 0.42],
		[1.198, 0.5, 0.36],
		[1.502, 0.16, 0.17],
		[2, 0.8, 0.2],
		[2.52, 0.26, 0.09],
		[2.68, 0.3, 0.085],
		[3.01, 0.5, 0.1],
		[4.17, 0.42, 0.062],
		[5.43, 0.32, 0.04],
		[6.79, 0.24, 0.026],
		[8.2, 0.18, 0.016]
	] as const;
	const newBronze = (id: number) => {
		const N = PARTIALS.length * 2;
		const all = () => new Float64Array(N);
		/** Each tone's newest sample, the one before it, and how high it still rings. */
		const [now, old, high] = [all(), all(), all()];
		const [back, lost, up, fades, turns] = [all(), all(), all(), all(), all()];
		const cast = ({ hz, long }: Toll) => {
			PARTIALS.forEach(([part, h, share], i) => {
				for (const m of [0, 1]) {
					const j = i * 2 + m;
					// The two halves of a partial lie a tenth to three quarters of a hertz apart.
					const beat = (0.1 + 0.65 * chance(id * 31 + i, 121)) * (m ? 0.5 : -0.5);
					const f = hz * part * (1 + 0.006 * (chance(id * 31 + i, 122) - 0.5)) + beat;
					fades[j] = long * share * (0.85 + 0.3 * chance(id * 31 + i, 123));
					turns[j] = 6.2832 * f;
					const r = Math.exp(-1 / (fades[j]! * rate));
					[back[j], lost[j]] = [2 * r * Math.cos(turns[j]! / rate), r * r];
					up[j] = h * (m ? 0.42 : 0.58);
				}
			});
		};
		/** The hammer falls; `ago` seconds have gone since, when one begins to listen later. */
		const strike = (moment: number, ago: number) => {
			const blow = 0.86 + 0.28 * chance(Math.round(moment * 10), 124 + id);
			for (let j = 0; j < N; j++) {
				const h = up[j]! * blow * Math.exp(-ago / fades[j]!);
				now[j]! += h * Math.sin(turns[j]! * ago);
				old[j]! += (h * Math.sin(turns[j]! * (ago - 1 / rate))) / Math.sqrt(lost[j]!);
				high[j]! += h;
			}
		};
		const sing = (wave: Float32Array, from: number, to: number) => {
			for (let j = 0; j < N; j += 2) {
				// Seventy decibels under the blow nobody hears it any more.
				if (high[j]! + high[j + 1]! < 3e-4) continue;
				let [x, x1, y, y1] = [now[j]!, old[j]!, now[j + 1]!, old[j + 1]!];
				const [a, b, c, d] = [back[j]!, lost[j]!, back[j + 1]!, lost[j + 1]!];
				for (let i = from; i < to; i++) {
					wave[i]! += x + y;
					const x2 = a * x - b * x1;
					const y2 = c * y - d * y1;
					x1 = x;
					x = x2;
					y1 = y;
					y = y2;
				}
				[now[j], old[j], now[j + 1], old[j + 1]] = [x, x1, y, y1];
				for (const m of [j, j + 1]) high[m]! *= Math.exp((from - to) / (fades[m]! * rate));
			}
		};
		return { cast, strike, sing };
	};
	return { newBronze };
}

export function bells(k: Tools & ReturnType<typeof bronze>) {
	const { clear, puff, ink, rate, newBronze } = k;
	let tolls: readonly Toll[] = [];
	/** Seconds the town's clock is ahead of the sound's own. */
	let ahead = 0;
	const tell = (list: readonly Toll[], seconds: number) => {
		tolls = list;
		ahead = seconds;
	};
	/** `a` is what the way is longer, in seconds, than the ears' own delay can hold. */
	const newBell = (id: number): Voice => {
		const { cast, strike, sing } = newBronze(id);
		let struck = Number.NaN;
		return {
			play(pen, at, n, p) {
				const toll = tolls.find((one) => one.id === id);
				if (!toll) return;
				const t0 = at / rate + ahead - p[0]!;
				const t1 = t0 + n / rate;
				if (Number.isNaN(struck)) {
					cast(toll);
					for (const one of toll.strikes) if (one < t0) strike(one, t0 - one);
					struck = t0;
				}
				const { wave } = k.sheet;
				clear();
				k.sheet.long = n;
				let from = 0;
				for (const one of toll.strikes) {
					if (one < struck || one >= t1) continue;
					const i = Math.min(Math.max(Math.round((one - t0) * rate), from), n);
					sing(wave, from, i);
					strike(one, 0);
					from = i;
				}
				sing(wave, from, n);
				ink(pen, at);
				for (const one of toll.strikes)
					if (one >= struck && one < t1)
						clang(pen, at + Math.floor((one - t0) * rate), one, toll.hz);
				struck = Math.max(t1, struck);
			}
		};
	};
	/** Iron on bronze, before the bell has found its note. */
	const clang = (pen: Parameters<Voice['play']>[0], at: number, one: number, hz: number) => {
		clear();
		puff([hz * 5, Math.min(hz * 26, 9000)], 0.0004, 0.006, 0.5, Math.round(one * 10));
		puff([hz * 2.5, hz * 9], 0.001, 0.03, 0.22, Math.round(one * 10) + 1);
		ink(pen, at);
	};
	return { bells: { tell }, newBell };
}
export type Bells = ReturnType<typeof bells>;
