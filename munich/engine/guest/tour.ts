// Lifts by those the traffic does not know: a rickshaw or a motorcycle comes from round a corner
// where nobody sees it begin. And a drive all alone from one kerb to another, for whoever finds no
// place among the others to go on in. Both touch nobody's known course, like everything here.
import type { Plan } from '../traffic/network/plan';
import { chance } from '../traffic/sim/kinds';
import { STEP } from './ahead';
import { onOwn } from './alone';
import type { Body } from './crowd';
import { type Halt, slant } from './kerb';
import type { Lift } from './lift';
import type { Own, Pull, Sees, Start, Stop } from './pull';
import { driven, speed } from './pace';
import { along, aside, type Route, type Shift } from './route';
import { actAt, type Stand } from './script';

/** Metres before the kerb at which one looks whether anybody sees a place. */
const COMES = [50, 75, 105, 140, 190, 250, 320, 400];
/** Speeds one may have there, m/s: as fast as the street allows. */
const AT = [6, 4, 2.6];
/** Metres one takes a guest along alone, and drives thought through in one go. */
const TOUR = [130, 620] as const;
const TRIES = 3;
/** Seconds one stands at the other end at least. */
const REST = 9;

const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

/** Pulls aside so that the front stands at `u`. */
export function shiftIn(halt: Halt, body: Body, u: number): Shift | null {
	const long = slant(halt.off);
	return long
		? { from: u - body.nose - body.base - long, long, wide: halt.off, back: false }
		: null;
}

/** The first of some speeds with which a drive can begin or end. */
function first(plan: Plan, route: Route, u: number, top: number): number[] {
	let k = route.paths.length - 1;
	while (k > 0 && u < route.from[k]!) k--;
	const most = Math.min(plan.paths.speedAt(route.paths[k]!, u - route.from[k]!) * 0.9, top);
	return AT.filter((v) => v <= most);
}

/** Somebody who comes from out of sight and stops at a halt, or null. */
export function appears(
	pull: Pull,
	halt: Halt,
	body: Body,
	from: number,
	least: number,
	sees: Sees,
	may: (halt: Halt) => boolean,
	/** Seconds after which it has to be there. */
	soon = Infinity
): Stop | null {
	const { plan, crowd } = pull;
	let tries = 0;
	for (const far of COMES)
		for (const { lane, at, route } of pull.lanes(halt.path, body.use, false).values()) {
			// Counted from the beginning of the lane one comes from.
			const u = at + halt.s;
			const begin = u - far;
			if (begin < body.length + 1 || begin > plan.paths.length[lane]!) continue;
			along(plan, route, begin - body.length / 2, spot);
			if (sees(spot.x, spot.z)) continue;
			const way = { plan, route, shift: shiftIn(halt, body, u), top: body.top };
			const v = first(plan, route, begin, body.top)[0];
			const acts = v && onOwn(way, [begin, v], [u, 0], from * STEP);
			if (!acts || acts.at(-1)!.to > from * STEP + soon) continue;
			if (!crowd.free(acts, body, -1, -1)) continue;
			const stop = stays(pull, acts, halt, body, u, least);
			if (!stop) continue;
			const { stand } = stop;
			const after = stand.from + least;
			const place = pull.leaves(stand, halt, body, after, -1);
			const good = place && (!place.vain || pull.anyway);
			const next = good ? place : tour(pull, stand, halt, body, after, -1, may);
			if (next) return { ...stop, waits: next.from - after, next };
			if (++tries === TRIES) return null;
		}
	return null;
}

/** The stand at the end of a drive, if one may stay there for `least` seconds. */
function stays(pull: Pull, way: Own[], halt: Halt, body: Body, u: number, least: number) {
	const { route, shift, to: from } = way.at(-1)!;
	const until = pull.crowd.stands(route, u, body, shift, Math.ceil(from / STEP), -1, -1) * STEP;
	if (until - from < least) return null;
	const stand: Stand = { does: 'stand', route, from, to: until, u, shift };
	return { way, stand, halt };
}

/** From one kerb to another, some streets away. `may` tells where a guest can get out. */
export function tour(
	pull: Pull,
	stand: Stand,
	halt: Halt,
	body: Body,
	after: number,
	away: number,
	may: (halt: Halt) => boolean
): Start | null {
	if (after > stand.to) return null;
	const { plan, kerb, crowd } = pull;
	const lanes = [...pull.lanes(halt.path, body.use, true).values()]
		.filter(({ at }) => at > TOUR[0] && at < TOUR[1])
		// Others in every step, until one leads somewhere.
		.sort((a, b) => chance(a.lane, pull.ahead.last) - chance(b.lane, pull.ahead.last));
	let tries = 0;
	for (const { lane, at, route } of lanes)
		for (let s = 14; s < plan.paths.length[lane]!; s += 11) {
			const off = kerb.allows(lane, s, body, body.width, body.use);
			if (off === null || !may({ path: lane, s, off })) continue;
			const to = { path: lane, s, off };
			const way = across(pull, route, halt, to, body, after, at + s);
			if (!way) break;
			if (crowd.free(way, body, away, -1)) {
				const end = stays(pull, way, to, body, at + s, REST);
				if (end) return { way, from: after, who: -1, step: 0, end };
			}
			if (++tries === TRIES) return null;
			break;
		}
	return null;
}

/** Seconds before a kerb from which on nobody looks for a nearer one. */
const NEARLY = 8;

/**
 * A guest says stop while their car still drives alone, to its next place among the others or to
 * another kerb. That can take a minute and a half, so it turns in at a nearer kerb on that way.
 */
export function sooner(
	pull: Pull,
	{ acts, body, lead, slot, lets, stand }: Lift,
	step: number,
	allows: (path: number, s: number) => Halt | null,
	sees: (halt: Halt) => Sees
): Stop | null {
	const { plan } = pull;
	const time = (step + 1) * STEP;
	const act = actAt(acts, time);
	if (act?.does !== 'drive' || (stand && stand.from < time + NEARLY)) return null;
	const { route, table, shift } = act;
	const [at, v] = [driven(table, time - act.from), speed(table, time - act.from)];
	// Not before it is all on the lane.
	if (v < 1 || aside(shift, at - body.nose - body.base) > 0.01) return null;
	let tries = 0;
	for (let u = at + 12 + (step % 9); u < table.u.at(-1)!; u += 9) {
		const k = route.from.findLastIndex((begin) => begin <= u);
		const path = route.paths[k]!;
		const halt = path < plan.lanes ? allows(path, u - route.from[k]!) : null;
		const into = halt && shiftIn(halt, body, u);
		if (!halt || (into && into.from < at - body.nose)) continue;
		const part = { ...route, paths: route.paths.slice(0, k + 1), from: route.from.slice(0, k + 1) };
		const way = onOwn({ plan, route: part, shift: into, top: body.top }, [at, v], [u, 0], time);
		if (!way) continue;
		const stop = pull.stands(way, lead, halt, body, lets, slot, sees(halt));
		if (stop) {
			acts.length = acts.indexOf(act) + 1;
			act.to = time;
			return stop;
		}
		if (++tries === TRIES) return null;
	}
	return null;
}

/** Out from one kerb, and aside again to another; in between one is in the middle of the lane. */
function across(
	{ plan }: Pull,
	route: Route,
	halt: Halt,
	to: Halt,
	body: Body,
	after: number,
	u: number
): Own[] | null {
	const long = slant(halt.off);
	const out: Shift | null = long
		? { from: halt.s - body.nose, long, wide: halt.off, back: true }
		: null;
	const middle = halt.s + body.base + body.nose + long + 2;
	const back = shiftIn(to, body, u);
	if (back && back.from < middle) return null;
	for (const v of first(plan, route, middle, body.top)) {
		const one = onOwn({ plan, route, shift: out, top: body.top }, [halt.s, 0], [middle, v], after);
		if (!one) continue;
		const { to: then } = one.at(-1)!;
		const two = onOwn({ plan, route, shift: back, top: body.top }, [middle, v], [u, 0], then);
		if (two) return [...one, ...two];
	}
	return null;
}
