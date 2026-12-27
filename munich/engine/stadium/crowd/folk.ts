// Who comes to the derby: one person for every place of the plan, the drummers and the big flags in
// the standing curves, stewards in yellow along the grass, and those who queue in the break. Only
// places and seeds here; what they wear is told in clothes.ts, what they do in fan.glsl.ts.
import { chance } from '../../people/random';
import { at } from '../plan/edge';
import { HUTS } from '../plan/ground';
import { everyPlace, lot, type Place, place, placesIn } from '../plan/places';
import { blockAt, length } from '../plan/rows';
import { STANDS } from '../plan/stands';
import { floor } from '../plan/walk';
import { looks } from '../plan/frame';
import { ROOFS } from '../plan/things';
import { SOLD_OUT } from './when';

export type Job = 'fan' | 'drum' | 'flag' | 'steward' | 'queue';
export type FanAt = {
	x: number;
	y: number;
	z: number;
	face: number;
	seat: boolean;
	/** 0 light blue, 1 red, 2 neither. */
	side: 0 | 1 | 2;
	job: Job;
	/** Who comes first and who last: the plan's own number, so seats fold down under them. */
	turn: number;
	/** 0 to 1: how much of what the curve does together they join. */
	keen: number;
	/** 0 to 1: how late a song or a cheer that starts in the middle of the curve gets here. */
	late: number;
	/** Share of the sky that is seen from under the roof. */
	sky: number;
	seed: number;
	place: Place | null;
};

const SIDES = { blue: 0, red: 1, neutral: 2 } as const;
/** The curve's singers stand behind the goal: how near a place is to their middle, 1 to 0. */
function middle(p: Place): number {
	if (p.stand === 'west')
		return Math.max(1 - Math.hypot((p.z + 2) / 42, (p.y - 6) / 14, (p.x + 72) / 60), 0);
	if (p.stand === 'east') return Math.max(1 - Math.abs(p.z) / 46, 0);
	return p.stand === 'corner' ? 0.35 : 0;
}
/** A roof hides more of the sky the further back one sits. */
function skyOver(p: Place): number {
	const roof = ROOFS.find((r) => r.stand === p.stand);
	if (!roof) return 1;
	const rows = p.stand === 'long' ? 23 : 12;
	return 0.8 - 0.42 * (p.row / rows) ** 0.8;
}

function fan(p: Place, n: number): FanAt {
	const seed = 8_000_000 + n;
	const seat = p.kind === 'seat';
	const [sway, step] = seat ? [0.04, 0.03] : [0.17, 0.09];
	const [ax, az] = looks(p.face);
	const side = (chance(seed, 3) - 0.5) * 2 * sway;
	const back = (chance(seed, 4) - 0.5) * 2 * step;
	const near = middle(p);
	// Nobody steps aside into the open stairs of a mouth.
	const [x, z] = [p.x - az * side - ax * back, p.z + ax * side - az * back];
	const firm = seat || Math.abs((floor(x, z, p.y + 0.1) ?? -9) - p.y) < 0.02;
	const curve = p.stand === 'west' ? 0.62 + 0.55 * near : p.stand === 'east' ? 0.9 : 0.3;
	return {
		x: firm ? x : p.x,
		y: p.y,
		z: firm ? z : p.z,
		face: p.face + (chance(seed, 5) - 0.5) * (seat ? 0.12 : 0.4),
		...{ seat, side: SIDES[p.crowd], job: 'fan', turn: lot(p, 1) },
		...{ keen: Math.min(curve + 0.2 * chance(seed, 6), 1), late: 1 - near, sky: skyOver(p) },
		...{ seed, place: p }
	};
}

/** Those with drums and with poles take the place of whoever stands nearest to the wanted spot. */
const DRUMS = [
	[-60.5, -1.6],
	[-60.6, 0.4],
	[-60.4, 2.6]
] as const;
const FLAGS = [
	[-60.2, -9],
	[-61, -4.2],
	[-61.2, 5.4],
	[-60, 11],
	[-64.5, -14],
	[-65.5, 0.9],
	[-64.5, 16],
	[-69, -7],
	[-69.5, 8],
	[64.3, -12],
	[64.6, 3],
	[64.3, 15]
] as const;
function bearers(fans: FanAt[]): void {
	const take = (job: Job, [x, z]: readonly [number, number]) => {
		let [best, least] = [fans[0]!, Infinity];
		for (const f of fans) {
			const far = Math.hypot(f.x - x, f.z - z);
			if (far < least && !f.seat && f.job === 'fan' && f.turn < 0.7) [best, least] = [f, far];
		}
		best.job = job;
		best.turn *= 0.2;
		// A stick needs room: nobody stands right beside it.
		if (job === 'drum') best.face = best.place!.face;
	};
	for (const spot of DRUMS) take('drum', spot);
	for (const spot of FLAGS) take('flag', spot);
}

/**
 * On the cinders before the fence of every stand, a few steps apart, their backs to the game or to
 * the rows; the walk behind the fence stays free for whoever looks for a place.
 */
function stewards(): FanAt[] {
	const out: FanAt[] = [];
	STANDS.forEach((stand, k) => {
		const long = length(stand);
		const start = stand.sides?.[0] ?? 0;
		for (let s = start + 4, i = 0; s < long - 3; s += 11.5, i++) {
			const seed = 8_400_000 + k * 64 + i;
			const spot = at(stand.edge, s + chance(seed, 1) * 4, -0.62);
			const block = blockAt(stand, s);
			const watches = chance(seed, 2) < 0.6;
			out.push({
				...{ x: spot.x, y: 0, z: spot.z, face: spot.face + (watches ? Math.PI : 0) },
				...{ seat: false, side: 2, job: 'steward', turn: chance(seed, 3), keen: 0, late: 1 },
				...{ sky: 0.9, seed: seed + (block.crowd === 'red' ? 1 : 0), place: null }
			});
		}
	});
	return out;
}

/** Two loose lines before every counter, in the break and before the match. */
function queues(): FanAt[] {
	const out: FanAt[] = [];
	HUTS.filter((h) => h.what === 'kiosk' || h.what === 'toilets').forEach((h, k) => {
		const [ax, az] = looks(h.face);
		for (let i = 0; i < 26; i++) {
			const seed = 8_500_000 + k * 64 + i;
			const line = (i % 2 ? 1 : -1) * h.long * 0.22 + (chance(seed, 1) - 0.5) * 0.4;
			const off = h.wide / 2 + 0.7 + Math.floor(i / 2) * 0.72 + chance(seed, 2) * 0.2;
			out.push({
				...{ x: h.x + ax * off - az * line, y: 0, z: h.z + az * off + ax * line },
				face: h.face + Math.PI + (chance(seed, 3) - 0.5) * 0.7,
				...{ seat: false, side: (h.x > 60 ? 1 : 0) as 0 | 1, job: 'queue' as Job },
				...{ turn: 0.05 + (Math.floor(i / 2) / 13) * 0.9, keen: 0, late: 1, sky: 0.95 },
				...{ seed, place: null }
			});
		}
	});
	return out;
}

/** Metres of a square of people who are shown or left out together. */
const CELL = 12;
export type Cell = {
	from: number;
	to: number;
	min: [number, number, number];
	max: [number, number, number];
};
export type Folk = { list: readonly FanAt[]; cells: readonly Cell[] };

/** Everybody, sorted so that a cell is a run of the list; gathered a thousand at a time. */
export function* gathering(): Generator<void, Folk> {
	const fans: FanAt[] = [];
	const open: FreePlace[] = [];
	// The order of everyPlace(), a row at a time.
	for (const stand of STANDS)
		for (let row = 0; row < stand.rows; row++) {
			for (let n = 0, m = placesIn(stand, row); n < m; n++) {
				const p = place(stand, row, n);
				if (!p) continue;
				fans.push(fan(p, fans.length));
				if (staysFree(p)) open.push(freeAt(p));
			}
			yield;
		}
	free ??= open;
	bearers(fans);
	yield;
	const all = [...fans, ...stewards(), ...queues()];
	const cell = (f: FanAt) => Math.floor(f.x / CELL) * 1000 + Math.floor(f.z / CELL);
	const keyed = all.map((f) => [cell(f), f] as const).sort((a, b) => a[0] - b[0]);
	yield;
	const list = keyed.map(([, f]) => f);
	const cells: Cell[] = [];
	keyed.forEach(([key, f], i) => {
		if (!i || keyed[i - 1]![0] !== key)
			cells.push({ from: i, to: i, min: [f.x, f.y, f.z], max: [f.x, f.y, f.z] });
		const c = cells.at(-1)!;
		c.to = i + 1;
		[f.x, f.y, f.z].forEach((v, k) => {
			c.min[k] = Math.min(c.min[k]!, v);
			c.max[k] = Math.max(c.max[k]!, v);
		});
	});
	return { list, cells };
}
export function gather(): Folk {
	const work = gathering();
	for (;;) {
		const { done, value } = work.next();
		if (done) return value;
	}
}

/** Whether this place stays free however full it gets, for a visitor to sit down on. */
export const staysFree = (p: Place): boolean => lot(p, 1) >= SOLD_OUT;
export type FreePlace = { x: number; y: number; z: number; face: number; place: Place };
let free: FreePlace[] | null = null;
const freeAt = (place: Place): FreePlace => ({
	...{ x: place.x, y: place.y, z: place.z },
	...{ face: place.face, place }
});
/**
 * Every place that is never taken: spot, floor height and heading in the stadium's metres. Seats
 * and standing places; `place.kind` says which.
 */
export function freePlaces(): readonly FreePlace[] {
	free ??= everyPlace().filter(staysFree).map(freeAt);
	return free;
}
/** The nearest of them, for a click or a key next to a seat. */
export function freeNear(x: number, z: number, reach = 2): FreePlace | null {
	let [best, least]: [FreePlace | null, number] = [null, reach];
	for (const f of freePlaces()) {
		const far = Math.hypot(f.x - x, f.z - z);
		if (far < least) [best, least] = [f, far];
	}
	return best;
}
