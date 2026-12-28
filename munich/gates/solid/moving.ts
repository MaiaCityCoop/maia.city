// Everything that moves, by the same clock the city uses: half a minute at each of five hours of a
// weekday, twice a second. Counted are meetings, not pictures: two that stay in each other for ten
// seconds are one. Whoever sits is left out, for a chair and a table are around them.
import { People } from '../../engine/people/table';
import { Waiters } from '../../engine/people/plan/behind';
import { crowdAt } from '../../engine/people/crowd';
import { SIZE, TRAM } from '../../engine/traffic/sim/kinds';
import { carPose, newPose, tramPose } from '../../engine/traffic/sim/pose';
import { BUSES, CARS, TRAMS, VEHICLES } from '../../engine/traffic/sim/state';
import { inBox, WORLD } from '../../city/geo';
import { once } from '../standing/town';
import { around, nameOf } from './fixed';
import type { Fault } from './lists';
import { hits, meet, type Turned } from './shape';
import { driven, height, parked, plan, town } from './town';

export const HOURS = [3, 8, 13, 18, 22] as const;
/** Seconds that are looked at in each hour, and between two looks. SOLID_SECONDS=60 looks longer. */
export const [LONG, EACH] = [Number(process.env.SOLID_SECONDS ?? 30), 0.5];
/** Two that touch by less are taken for passing closely. */
const LEAST = 0.05;

type Who = 'car' | 'bicycle' | 'bus' | 'tram' | 'person' | 'parked car';
type Mover = Turned & { id: string; who: Who; say: string };
export type Meeting = Fault & { hour: number; pair: string };

const pose = newPose();
const world = driven;

/** Beyond the drawn world or under its streets. */
function hidden(i: number): boolean {
	const { now } = world();
	const p = plan();
	const link = (n: number) => (n >= p.lanes && n < p.rails ? p.net.links[n - p.lanes]! : null);
	if (link(now.path[i]!)?.hidden) return true;
	return !!link(now.past[i]!)?.hidden && now.s[i]! < 8;
}

function vehicles(out: Mover[]): void {
	const w = world();
	for (let i = 0; i < VEHICLES; i++) {
		if (w.now.path[i] === -1 || hidden(i)) continue;
		const kind = w.kinds[i]!;
		const { x, y, z, fx, fz } = carPose(w, i, kind, pose);
		if (!inBox(x, z, WORLD)) continue;
		// In an underpass nothing of the street above is in the way.
		if (y < height(x, z) - 2) continue;
		const { length, width, height: tall } = SIZE[kind];
		const who: Who = i < CARS ? 'car' : i < CARS + BUSES ? 'bus' : 'bicycle';
		const line = who === 'bus' ? w.buses.lineOf(i) : null;
		// Handlebars reach over what a wheel passes; a mirror does not count.
		const wide = who === 'bicycle' ? 0.25 : width / 2;
		out.push({
			...{ id: `${who} ${i}`, who, say: line ? `bus ${line.line} to ${line.sign}` : who },
			...{ x, z, fx, fz, half: length / 2, wide, low: y + 0.35, high: y + tall }
		});
	}
	for (let t = 0; t < TRAMS; t++) {
		const [s, r] = [w.now.tramS[t]!, w.now.tramRoute[t]!];
		if (r === -1) continue;
		for (let k = 0; k < w.trams.sections[t]!; k++) {
			const at = s - k * TRAM.section;
			if (at < 0 || at > plan().paths.length[plan().rails + r]!) continue;
			const { x, y, z, fx, fz } = tramPose(w, t, k, TRAM.section, pose);
			if (!inBox(x, z, WORLD)) continue;
			out.push({
				...{ id: `tram ${t}`, who: 'tram', say: 'tram', x, z, fx, fz },
				...{ half: TRAM.section / 2, wide: TRAM.width / 2, low: y + 0.35, high: y + TRAM.height }
			});
		}
	}
}

const folk = once(() => new People(town().people, town().ways, height));
/** Puts everybody who waits for a tram where the city draws them. */
const waiters = once(() => new Waiters(folk(), town()));
const spot = { x: 0, y: 0, z: 0, heading: 0 };
/** Those who walk, or those who stay where they are, of all who are out at this hour. */
function people(time: number, hour: number, rests: boolean, out: Mover[]): void {
	const all = folk();
	const share = crowdAt({ hour, season: 'summer', rain: 0, snowfall: 0 });
	for (let i = 0; i < all.list.length; i++) {
		if (all.rank(i) >= share[all.scene[i]!]!) continue;
		const { kind, loop, doing } = all.list[i]!;
		// Whoever sits has a table before their knees; their own chair is no wall to them.
		if (kind === 'dog' || all.list[i]!.seated || !loop !== rests) continue;
		const { x, y, z, heading } = all.whereIs(i, time, spot);
		out.push({
			...{
				id: `person ${i}`,
				who: 'person',
				say: loop ? 'somebody walking' : `somebody (${doing})`
			},
			...{ x, z, fx: Math.sin(heading), fz: -Math.cos(heading), half: 0.12, wide: 0.2 },
			...{ low: y + 0.35, high: y + 1.7 }
		});
	}
}

const still = once((): Mover[] =>
	parked().map(({ x, y, z, fx, fz, kind }, i) => ({
		...{ id: `parked ${i}`, who: 'parked car' as const, say: 'a parked car', x, z, fx, fz },
		half: SIZE[kind].length / 2,
		wide: SIZE[kind].width / 2,
		...{ low: y + 0.35, high: y + SIZE[kind].height }
	}))
);

/** Parked cars against everything fixed and against each other: they are the same all day. */
export function parkedCars(): Fault[] {
	const out: Fault[] = [];
	for (const car of still())
		for (const b of around(car.x, car.z, 4)) {
			const much = hits(car, b);
			if (much > LEAST)
				out.push({
					x: car.x,
					z: car.z,
					much,
					what: `a parked car in ${b.body.of}: ${b.body.what}`
				});
		}
	const cells = new Cells();
	for (const c of still()) {
		for (const o of cells.near(c.x, c.z, 6)) {
			const much = meet(c, o);
			if (much > LEAST) out.push({ x: c.x, z: c.z, much, what: 'two parked cars' });
		}
		cells.put(c);
	}
	return out;
}

const pairOf = (a: Who, b: Who) => [a, b].sort().join(' and ');

/** Movers by the squares they stand in, eight metres wide. */
class Cells {
	private readonly all = new Map<number, Mover[]>();
	put(m: Mover): void {
		const key = Math.floor(m.x / 8) * 4096 + Math.floor(m.z / 8);
		const cell = this.all.get(key);
		if (cell) cell.push(m);
		else this.all.set(key, [m]);
	}
	*near(x: number, z: number, r: number): Generator<Mover> {
		for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++)
			for (let k = Math.floor((z - r) / 8); k <= Math.floor((z + r) / 8); k++)
				yield* this.all.get(i * 4096 + k) ?? [];
	}
}
const parkedIn = once(() => {
	const cells = new Cells();
	for (const m of still()) cells.put(m);
	return cells;
});

type Tell = (a: Mover, b: string, m: Fault, pair: string) => void;
/** Two that move, or one of them: told if they are deeper in each other than people brush past. */
function met(a: Mover, o: Mover, tell: Tell): void {
	if (o.id === a.id) return;
	const much = meet(a, o);
	if (much <= (a.who === 'person' && o.who === 'person' ? 0.12 : LEAST)) return;
	tell(a, o.id, { x: a.x, z: a.z, much, what: `${a.say} in ${o.say}` }, pairOf(a.who, o.who));
}
function fixed(a: Mover, tell: Tell): void {
	for (const b of around(a.x, a.z, a.half)) {
		const much = hits(a, b);
		if (much <= LEAST) continue;
		const what = `${a.say} in ${nameOf(b)}`;
		tell(a, `${b.x},${b.z}`, { x: a.x, z: a.z, much, what }, `${a.who} in something fixed`);
	}
}

/** Whoever stays where they are: looked at once, for they stand well or badly the whole time. */
function resting(hour: number, tell: Tell): { cells: Cells; many: number } {
	const [cells, list] = [new Cells(), [] as Mover[]];
	people(0, hour, true, list);
	for (const a of list) {
		fixed(a, tell);
		for (const o of parkedIn().near(a.x, a.z, 3.2)) met(a, o, tell);
		for (const o of cells.near(a.x, a.z, 0.5)) met(a, o, tell);
		cells.put(a);
	}
	return { cells, many: list.length };
}

/** One look at everybody who moves; vehicles come first in the list. */
function look(list: readonly Mover[], rest: Cells, tell: Tell): void {
	const [walking, vehicles] = [new Cells(), new Cells()];
	for (const a of list) {
		fixed(a, tell);
		const person = a.who === 'person';
		for (const o of vehicles.near(a.x, a.z, a.half + 6.5)) met(a, o, tell);
		for (const o of parkedIn().near(a.x, a.z, a.half + 3.2)) met(a, o, tell);
		for (const o of rest.near(a.x, a.z, a.half + 0.5)) met(a, o, tell);
		if (person) for (const o of walking.near(a.x, a.z, 0.5)) met(a, o, tell);
		(person ? walking : vehicles).put(a);
	}
}

/** Every meeting of one hour, each once with its worst moment, and who was about. */
export function meetings(hour: number): { found: Meeting[]; about: Record<string, number> } {
	const w = world();
	const known = new Map<string, Meeting & { last: number }>();
	const found: Meeting[] = [];
	let t = 0;
	const tell: Tell = (a, b, fault, pair) => {
		const key = a.id < b ? `${a.id}|${b}` : `${b}|${a.id}`;
		const was = known.get(key);
		// Apart for two seconds and together again is another meeting.
		if (was && t - was.last < 2) {
			was.last = t;
			if (fault.much > was.much) Object.assign(was, fault);
			return;
		}
		const made = { ...fault, hour, pair, last: t };
		known.set(key, made);
		found.push(made);
	};
	const { cells, many } = resting(hour, tell);
	const about: Record<string, number> = { 'person at rest': many };
	for (; t < LONG; t += EACH) {
		w.to(t, hour);
		waiters().update({ dt: EACH });
		const list: Mover[] = [];
		vehicles(list);
		people(t, hour, false, list);
		if (!t) for (const { who } of list) about[who] = (about[who] ?? 0) + 1;
		look(list, cells, tell);
	}
	return { found, about };
}
