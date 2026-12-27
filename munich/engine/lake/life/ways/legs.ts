// A flock's timetable: how long it stays at each stop and when it is on its way to the next, all
// within one loop.
import type { Flight } from './flight';
import type { Pt, Stop } from './flock';
import type { Mood } from './habits';
import { LOOP } from './track';

export type Leg = {
	from: number;
	to: number;
	a: Pt;
	b: Pt;
	stop: Stop | null;
	mood: Mood;
	fly?: Flight;
	face?: number;
};

/** The leader's timetable. The stays are stretched or cut so that the loop closes. */
export function timetable(stops: readonly Stop[], pace: number): Leg[] {
	const legs: Leg[] = [];
	const way = stops.map((s, i) => {
		const next = stops[(i + 1) % stops.length]!;
		if (s.fly) return s.fly.lasts;
		return Math.hypot(next.at[0] - s.at[0], next.at[1] - s.at[1]) / (s.pace ?? pace);
	});
	const going = way.reduce((a, b) => a + b, 0);
	const staying = stops.reduce((a, s) => a + s.stay, 0);
	if (going > LOOP * 0.95) throw new Error(`a flock needs ${going.toFixed(0)} s to go round`);
	const k = (LOOP - going) / staying;
	let t = 0;
	stops.forEach((s, i) => {
		const next = stops[(i + 1) % stops.length]!;
		const { at: a, mood, face, fly } = s;
		legs.push({ from: t, to: (t += s.stay * k), a, b: a, stop: s, mood, face });
		legs.push({ from: t, to: (t += way[i]!), a, b: next.at, stop: null, mood, fly });
	});
	return legs;
}

export const wrap = (t: number) => t - Math.floor(t / LOOP) * LOOP;
export const legAt = (legs: Leg[], t: number) =>
	legs.find((l) => t < l.to) ?? legs[legs.length - 1]!;
