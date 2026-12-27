// How boats lie at their ropes: they lift with the ripple, swing as far as the ropes let them, and
// come back a little sharply when one pulls tight or a hull meets the planks. All of it is a
// function of time, so the same second of a film finds every boat where it was.
import { ripple } from '../../../lake/shore/ripple';
import { chance } from '../../../people/random';
import { type Berth, BERTHS } from './berths';
import type { Float } from './float';

/** Whether a boat and the next one lie side by side: the air between them and on which side. */
const PAIRS = BERTHS.map((a, i): { air: number; side: number } | null => {
	const b = BERTHS[i + 1];
	if (!b || b.kind !== a.kind || b.stern !== a.stern) return null;
	const [dx, dz] = [b.x - a.x, b.z - a.z];
	const off = dx * Math.cos(a.yaw) + dz * Math.sin(a.yaw);
	const air = Math.abs(off) - (a.kind === 'row' ? 1.52 : 1.62);
	return Math.hypot(dx, dz) < 2.8 && air < 0.45
		? { air: Math.max(air, 0.02), side: Math.sign(off) }
		: null;
});
const met = { near: 0, jolt: 0 };
/** Every few seconds two neighbours drift together and knock: how near they are, 1 is touching,
 * and how the knock still shakes them. */
function meeting(pair: number, time: number): typeof met {
	const every = 5.5 + 6 * chance(pair, 61);
	const n = Math.floor(time / every);
	met.near = met.jolt = 0;
	for (let k = n; k <= n + 1; k++) {
		const age = time - (k + 0.55 * chance(k, 62 + pair)) * every;
		if (age < 0) met.near = Math.max(met.near, Math.max(1 + age / 1.7, 0) ** 1.6);
		else {
			met.near = Math.max(met.near, Math.exp(-age / 1.1));
			met.jolt += Math.exp(-age / 0.55) * Math.sin((age / 0.95) * Math.PI * 2);
		}
	}
	return met;
}

/** A swing that is stopped at `most`: it bounces off there instead of slowing down. */
const stopped = (v: number, most: number): number => (v > most ? most - (v - most) * 0.6 : v);
const beat = (time: number, period: number, own: number, salt: number): number =>
	Math.sin((time / period + chance(own, salt)) * Math.PI * 2);

/** Writes where the boat of a berth is; `wind` in metres a second. */
export function lieAt(b: Berth, id: number, time: number, wind: number, out: Float): Float {
	const rough = 0.35 + 0.65 * Math.min(wind / 6, 1.6);
	const surge = stopped(
		(beat(time, 7.3, id, 1) * 0.6 + beat(time, 4.1, id, 2) * 0.4) * 0.075 * rough,
		0.035
	);
	let sway = (beat(time, 9.1, id, 3) * 0.7 + beat(time, 5.3, id, 4) * 0.3) * 0.05 * rough;
	let shaken = 0;
	for (const k of [0, -1]) {
		const pair = PAIRS[id + k];
		if (!pair) continue;
		const { near, jolt } = meeting(id + k, time);
		const to = k ? -pair.side : pair.side;
		sway += to * near * (pair.air / 2) * Math.min(rough * 1.3, 1);
		shaken -= to * jolt * 0.016 * rough;
	}
	const [ax, az] = [Math.sin(b.yaw), -Math.cos(b.yaw)];
	out.x = b.x + ax * surge - az * sway;
	out.z = b.z + az * surge + ax * sway;
	// The free end swings further than the tied one.
	out.yaw = b.yaw + (sway * (b.stern ? 1 : -1)) / 2.2 + beat(time, 11.7, id, 5) * 0.012 * rough;
	const fore = ripple(out.x + ax * 1.4, out.z + az * 1.4, time);
	const aft = ripple(out.x - ax * 1.4, out.z - az * 1.4, time);
	const left = ripple(out.x + az * 0.6, out.z - ax * 0.6, time);
	const right = ripple(out.x - az * 0.6, out.z + ax * 0.6, time);
	const own = 1.36 + 0.3 * chance(id, 6);
	out.y = (fore + aft + left + right) * 0.22 + 0.006 * beat(time, 2.3, id, 7) * rough;
	// An empty rowing boat lies with its bow up a little.
	out.pitch =
		(b.kind === 'row' ? 0.014 : 0) + (fore - aft) * 0.3 + 0.004 * beat(time, 1.9, id, 8) * rough;
	out.roll =
		(right - left) * 0.9 +
		0.013 * rough * beat(time, own, id, 9) * (0.6 + 0.4 * beat(time, 13, id, 10)) +
		(chance(id, 11) - 0.5) * 0.02 +
		shaken;
	return out;
}
