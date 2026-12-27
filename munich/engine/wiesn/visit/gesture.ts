// The walker's own glass at every second: on the boards, in a waitress' arms, at the lips, against
// the glasses of the others. Told in the metres of the place one sits at: to the right, up from the
// floor, and back from the table (minus is towards it), as people/ tells its bodies.
import { ease } from '../../move/wish';
import { BENCH } from '../inside/measure';
import { MUG } from '../inside/life/mug';
import { MEET, SPOT } from '../inside/life/keys';
import { meeting, rightOf } from '../inside/life/who';
import type { Hall, Place } from '../inside/plan';
import { TABLE } from '../inside/measure';
import { type Cup, DRAUGHT, HANDED, lastOf, TOAST, type Tab } from './tab';

type V3 = [number, number, number];
export type Glass = {
	/** The middle of its foot, how far it is tipped towards the face, where its handle points. */
	foot: V3;
	tip: number;
	handle: V3;
	/** Whether the hand is on it, and whether it stands on the boards. */
	held: boolean;
	stands: boolean;
};
export const newGlass = (): Glass => ({
	...{ foot: [0, 0, 0], tip: 0, handle: [1, 0, 0], held: false, stands: true }
});

/** Eyes of whoever sits, and the lips under them. */
const EYE = BENCH.high + 0.77;
const LIPS: V3 = [0.004, EYE - 0.088, -0.07 - 0.1];
/** The handle to the right and a little back, where the hand lies by itself. */
const REST = 0.57;
/** Where the glass stands, and the arms it comes from: over the end of the bench. */
const STANDS: V3 = [SPOT[0], TABLE.high, SPOT[2]];
const ARMS = { up: 1.16, off: 0.42 } as const;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 to 1 between two seconds, without a jolt. */
const part = (t: number, from: number, to: number) => ease((t - from) / (to - from));

/** At the lips, tipped as far as it has to be for what is left. */
function sips(level: number, out: Glass): void {
	const tip = 0.42 + 1.12 * (1 - level) ** 0.75;
	const [c, s] = [Math.cos(tip), Math.sin(tip)];
	// Its own up leans away over the rim; its rim's near point lies at the lips.
	const { high, r } = MUG;
	out.tip = tip;
	out.foot[0] = LIPS[0];
	out.foot[1] = LIPS[1] - c * high + s * (r - 0.004);
	out.foot[2] = LIPS[2] - s * high - c * (r - 0.004);
}

/** Where the glasses of the table meet, as the others have it. */
function meets(hall: Hall, p: Place, out: Glass): void {
	const { per, along } = hall.tables[p.table]!;
	const { with: other, twos } = meeting(per, p.seat);
	const [rx, rz] = rightOf(p.face);
	const right = Math.sign(along ? rz : rx) || 1;
	const side = twos ? ((other - p.seat) / 2) * (TABLE.long / per) * right : 0;
	out.foot[0] = side - Math.sign(side) * (MUG.r + 0.0015);
	out.foot[1] = MEET.y - 0.1;
	out.foot[2] = MEET.z + 0.02;
	out.tip = 0.1;
}

const [there, here] = [newGlass(), newGlass()];
/** Goes from the glass as it is in `out` towards `to`, by a share of the way. */
function towards(out: Glass, to: Glass, k: number, lift = 0): void {
	for (let i = 0; i < 3; i++) out.foot[i] = mix(out.foot[i]!, to.foot[i]!, k);
	out.foot[1] += lift * 4 * k * (1 - k);
	out.tip = mix(out.tip, to.tip, k);
}

/** From the arms of whoever brings it down to the boards. */
function comes(cup: Cup, time: number, out: Glass): void {
	const { place, hall } = cup;
	const k = part(time, cup.service.comes, cup.service.comes + HANDED);
	const [rx, rz] = rightOf(place.face);
	const [x, z] = place.from!;
	const beside = (x - place.x) * rx + (z - place.z) * rz;
	here.foot = [beside * (1 - ARMS.off), ARMS.up, STANDS[2] * 0.6];
	here.tip = 0;
	const goal = [...out.foot] as V3;
	for (let i = 0; i < 3; i++) out.foot[i] = mix(here.foot[i]!, goal[i]!, k);
	// Over the edge of the table first, and only then down.
	out.foot[1] = mix(here.foot[1], goal[1], k * k);
	out.held = false;
	out.stands = k >= 1 && !!hall;
}

/** The glass of the walker at a second; false while there is none. */
export function glassAt(tab: Tab, time: number, out: Glass): boolean {
	const { cup } = tab;
	if (!cup || time < cup.service.comes) return false;
	out.foot = [...STANDS];
	out.tip = 0;
	out.held = out.stands = true;
	let turn = REST;
	if (time < cup.service.comes + HANDED) comes(cup, time, out);
	const toast = lastOf(cup.toasts, time);
	const last = Math.max(lastOf(cup.draughts, time), toast);
	const t = time - last;
	const clinks = toast === last;
	const [up, down] = clinks ? [2.9, 5] : [0.95, 2.55];
	if (t >= 0 && t < (clinks ? TOAST : DRAUGHT)) {
		out.stands = t < 0.12 || t > (clinks ? TOAST : DRAUGHT) - 0.12;
		if (clinks) {
			meets(cup.hall, cup.place, there);
			// Ready a hand's breadth before the others', then together at once.
			towards(out, there, 0.88 * part(t, 0.1, 1.3) + 0.12 * part(t, 1.8, 2.05), 0.03);
		}
		sips(tab.level(time), there);
		const drinks = part(t, clinks ? 2.3 : 0.1, up);
		const back = part(t, down, clinks ? TOAST : DRAUGHT);
		towards(out, there, drinks, 0.02);
		turn = mix(REST, 0.12, drinks);
		if (back > 0) {
			there.foot = [...STANDS];
			there.tip = 0;
			towards(out, there, back, 0.02);
			turn = mix(turn, REST, back);
		}
	}
	out.handle[0] = Math.cos(turn);
	out.handle[1] = 0;
	out.handle[2] = Math.sin(turn);
	return true;
}

/** How far the head goes back with a draught, radians. */
export function headBack(tab: Tab, time: number): number {
	const { cup } = tab;
	if (!cup) return 0;
	const [d, t] = [lastOf(cup.draughts, time), lastOf(cup.toasts, time)];
	const [since, from] = d > t ? [time - d, 0.5] : [time - t, 2.5];
	if (since < 0) return 0;
	const k = part(since, from, from + 0.8) * (1 - part(since, from + 1.5, from + 2.5));
	return k * (0.1 + 0.22 * (1 - tab.level(time)));
}
