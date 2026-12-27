// Looks through every wing of every house: where does a straight way, square to the front, lead from
// one open place into another? The picture finds them quickly, the outlines themselves then say
// whether each is sound: solid wall on both sides, nobody else's party wall, no landmark, no stair.
import type { Pt } from '../../city/geo';
import type { Stretch } from '../../engine/facades/houses';
import { type Mouth, RAMP } from '../../engine/yards/plan';
import { CELL, type Picture, RIM, SOLID, STREET } from './picture';
import { type Body, type Face, Town } from './town';

/** Square metres, wall to wall, from which an open place is a yard; what is smaller stays a light
 * well. */
export const YARD = 25;
/** The narrowest and lowest way, its widest, and the longest passage anybody would build. */
export const [NARROW, LOWEST, WIDEST, LONGEST] = [2.2, 2.6, 3.6, 48];
/** Wall left beside a way before the house's corner, and room kept free before its mouths. */
const [JAMB, FREE] = [0.25, 2];
/** What it costs, in metres of passage, to come from an open back yard instead of a real street. */
const BACK = 9;

/** A way that might be: where it starts on a front and how far it runs through the picture. */
export type Guess = {
	body: Body;
	face: Face;
	stretch: Stretch;
	/** Metres along the front to its middle. */
	u: number;
	at: Pt;
	dir: Pt;
	run: number;
	/** The open places at its start and at its end. */
	near: number;
	far: number;
	wide: number;
	cost: number;
};
/** A way that holds: its mouths lie on the outermost walls, `near` side first. */
export type Sound = Guess & {
	from: Pt;
	to: Pt;
	inner: { body: Body; mouth: Mouth };
	outer: Mouth;
	houses: Body[];
	high: number;
};

const steady = (x: number, z: number) => Math.abs(Math.sin(x * 127.1 + z * 311.7) * 43758.5453) % 1;

export class Seeker {
	constructor(
		private readonly town: Town,
		private readonly picture: Picture,
		/** Whether an open place is the street or a yard, by its number. */
		private readonly counts: Uint8Array
	) {}

	/** All ways that start square to one body's fronts. */
	*from(body: Body): Generator<Guess> {
		if (body.shut) return;
		for (const face of this.town.facesOf(body)) {
			const { front, starts } = face;
			if (front.facing === 'joined' || front.length < NARROW + 0.4) continue;
			for (const [k, stretch] of front.stretches.entries())
				for (const u of spots(face, starts[k]!, stretch.length)) {
					const guess = this.shoot(body, face, k, u);
					if (guess) yield guess;
				}
		}
	}

	private shoot(body: Body, face: Face, k: number, u: number): Guess | undefined {
		const stretch = face.front.stretches[k]!;
		const [ux, uz] = [
			(stretch.bx - stretch.ax) / stretch.length,
			(stretch.bz - stretch.az) / stretch.length
		];
		const along = u - face.starts[k]!;
		const at: Pt = [stretch.ax + ux * along, stretch.az + uz * along];
		// A ring runs so that outside is at (uz, -ux) of every stretch; a way in goes the other way.
		const dir: Pt = [-uz, ux];
		const near = this.open(at, [-dir[0], -dir[1]]);
		if (!near) return undefined;
		const end = this.march(at, dir, near);
		if (!end) return undefined;
		const room = 2 * Math.min(u, face.front.length - u) - 2 * JAMB;
		const wide = Math.min(2.6 + steady(...at) * (WIDEST - 2.6), room);
		if (wide < NARROW) return undefined;
		const guess = { body, face, stretch, u, at, dir, near, wide, run: end.run, far: end.place };
		return { ...guess, cost: this.price(guess) + end.gaps * 4 };
	}

	/** The open place a wall looks onto, or 0. */
	private open(at: Pt, out: Pt): number {
		for (let t = 0.75; t < 2.5; t += CELL) {
			const c = this.picture.at(at[0] + out[0] * t, at[1] + out[1] * t);
			if (c === SOLID) return 0;
			if (c && c < RIM) return this.counts[c] ? c : 0;
		}
		return 0;
	}

	/** Runs through walls and light wells to the next open place. */
	private march(at: Pt, dir: Pt, near: number) {
		let [last, gaps, wall] = [0, 0, false];
		for (let t = 0.5; t < LONGEST; t += CELL) {
			const c = this.picture.at(at[0] + dir[0] * t, at[1] + dir[1] * t);
			if (c === SOLID) {
				if (!wall && last) gaps++;
				[wall, last] = [true, t];
				continue;
			}
			wall = false;
			if (!c) return undefined;
			if (c >= RIM || !this.counts[c]) continue;
			return c === near || !last ? undefined : { run: last + CELL / 2, place: c, gaps };
		}
		return undefined;
	}

	/** What speaks against a way, in metres of passage. */
	private price({ body, face, u, at, dir, run, near, far, wide }: Omit<Guess, 'cost'>): number {
		const { town } = this;
		const { front } = face;
		const { ends } = town;
		let cost = run + steady(at[1], at[0]) * 2;
		if (front.grid.shops) cost += 6 + Math.min(u, front.length - u) * 0.3;
		if (front.grid.columns && Math.abs(offAxis(face, u)) > 0.3) cost += 2.5;
		if (body.h.style === 'glass') cost += 4;
		if (body.h.style === 'shed') cost += 6;
		if (body.h.style === 'solemn') cost += 25;
		if (wide < 2.6) cost += 5;
		if (near === STREET && front.facing === 'yard') cost += BACK;
		// Square to a yard's wall only: the street's front may stand at another angle.
		if (near !== STREET && far === STREET) cost += 5;
		const [sx, sz] = [at[0] + dir[0] * run, at[1] + dir[1] * run];
		// The map draws a way up to this very wall: here a real passage was.
		if (Town.off(ends, ...at, 2) < 1.6) cost -= 9;
		if (Town.off(ends, sx, sz, 2) < 1.6) cost -= 9;
		return cost;
	}

	/** Why guesses were turned down, for whoever wants to know what keeps a yard shut. */
	readonly why = new Map<string, number>();
	private no(reason: string): undefined {
		this.why.set(reason, (this.why.get(reason) ?? 0) + 1);
	}

	/** The guess as it can be built, or undefined. */
	hold(g: Guess): Sound | undefined {
		const { at, dir, wide, run } = g;
		const { town } = this;
		const p = (t: number, s: number): Pt => [
			at[0] + dir[0] * t - dir[1] * s,
			at[1] + dir[1] * t + dir[0] * s
		];
		const half = wide / 2;
		const lines = [0, -half + 0.02, half - 0.02, -half - JAMB, half + JAMB].map((s) =>
			this.line(p, s, run)
		);
		if (lines.some((l) => !l)) return this.no('no wall');
		const [middle, ...sides] = lines as Line[];
		const rims = [middle!, sides[0]!, sides[1]!];
		const from = Math.min(...rims.map((l) => l.from));
		const to = Math.max(...rims.map((l) => l.to));
		const skew = half * 0.9 + 0.3;
		for (const l of sides) if (l.from - from > skew || to - l.to > skew) return this.no('a corner');
		if (to - from > LONGEST) return this.no('too long');
		if (this.split(p, [-half + 0.02, half - 0.02], from + skew, to - skew))
			return this.no('a party wall');
		if (!this.clear(p, from, to, half)) return this.no('no room before it');
		const floor: Pt[] = [];
		for (let t = from - 0.05; t < to + 0.05; t += 0.1)
			for (let k = -5; k <= 5; k++) floor.push(p(t, (k / 5) * (half + 0.03)));
		const houses = town.crossed(floor);
		if (houses.some((b) => b.shut)) return this.no('a house nobody cuts');
		const [a, b] = [p(from, 0), p(to, 0)];
		if (Math.abs(town.height(...a) - town.height(...b)) > (to - from) * RAMP)
			return this.no('too steep');
		const high = this.high(houses, [a, b], g);
		if (!high) return this.no('too low');
		const start = middle!.who[0]!;
		const end = middle!.who.at(-1)!;
		const [outer, last] = [mouthOf(start, p(middle!.from, 0)), mouthOf(end, p(middle!.to, 0))];
		if (!outer || !last) return this.no('no stretch');
		const kin = new Set(houses.map((h) => h.kin)).size;
		const facing = end.h.rings.flat()[last.stretch]!.facing;
		const shops = facing === 'shops' ? 6 : g.far === STREET && facing === 'yard' ? BACK : 0;
		const eaves = Math.min(...houses.map(({ h }) => h.base + h.eaves));
		const portal = eaves < Math.max(town.height(...a), town.height(...b)) + high ? 30 : 0;
		const cost = g.cost + (kin - 1) * 6 + shops + portal;
		return { ...g, cost, from: a, to: b, outer, inner: { body: end, mouth: last }, houses, high };
	}

	/** Where one line through the wing enters and leaves it, and whose rooms it crosses. */
	private line(p: (t: number, s: number) => Pt, s: number, run: number): Line | undefined {
		const D = 0.1;
		const who: Body[] = [];
		let [from, to, open] = [Infinity, 0, 0];
		for (let t = -1.2; t < run + 2.5; t += D) {
			const body = this.town.who(...p(t, s));
			if (!body) {
				open = to ? t - to : 0;
				if (from === Infinity ? t > 1.6 : open > 0.6 && t > run) break;
				continue;
			}
			from = Math.min(from, t - D / 2);
			to = t + D / 2;
			if (who.at(-1) !== body) who.push(body);
		}
		if (from === Infinity) return undefined;
		// To the centimetre: whoever draws the gateway sets it into the wall's face.
		const edge = (out: number, inside: number) => {
			for (let i = 0; i < 5; i++) {
				const t = (out + inside) / 2;
				if (this.town.who(...p(t, s))) inside = t;
				else out = t;
			}
			return inside;
		};
		return { from: edge(from - D / 2, from + D / 2), to: edge(to + D / 2, to - D / 2), who };
	}

	/** Whether a wall between two buildings runs along inside the way. */
	private split(p: (t: number, s: number) => Pt, at: number[], from: number, to: number) {
		let apart = 0;
		for (let t = from; t < to; t += 0.25) {
			const [a, b] = at.map((s) => this.town.who(...p(t, s)));
			if (a && b && a.kin !== b.kin) apart += 0.25;
		}
		return apart > 0.8;
	}

	/** Whether one can step up to both mouths, and neither lies on a stair. */
	private clear(p: (t: number, s: number) => Pt, from: number, to: number, half: number) {
		const { town } = this;
		for (let t = 0.35; t <= FREE; t += 0.4)
			for (const s of [-half * 0.95, -half / 2, 0, half / 2, half * 0.95])
				if (town.who(...p(from - t, s)) || town.who(...p(to + t, s))) return false;
		for (let t = from - 1.5; t < to + 1.5; t += 1)
			if (Town.off(town.stairs, ...p(t, 0), half + 0.7) < half + 0.6) return false;
		return true;
	}

	/** From the floor to the ceiling: as high as its house and its ground storey allow. */
	private high(houses: Body[], ends: Pt[], { body, face, at }: Guess): number {
		const floor = Math.max(...ends.map((e) => this.town.height(...e)));
		const eaves = Math.min(...houses.map(({ h }) => h.base + h.eaves)) - floor - 0.35;
		const storey = body.h.base + face.front.grid.ground - 0.3 - floor;
		const most = storey < LOWEST ? eaves : Math.min(eaves, storey);
		const want = 3 + steady(at[0] + 7, at[1]) * 0.9;
		if (most >= LOWEST) return Math.min(want, most);
		// Under low eaves the gateway stands up as a portal of its own, as on a farm; only the roof
		// behind it has to be high enough.
		const ridge = Math.min(...houses.map(({ h }) => h.base + h.top)) - floor;
		return ridge > LOWEST + 0.25 ? LOWEST : 0;
	}
}
type Line = { from: number; to: number; who: Body[] };

/** Middles worth a look on one stretch: under the windows first, then every half metre. */
function spots({ front }: Face, start: number, long: number): number[] {
	const { margin, bay, columns } = front.grid;
	const [low, high] = [NARROW / 2 + JAMB, front.length - NARROW / 2 - JAMB];
	const out = Array.from({ length: columns }, (_, c) => margin + (c + 0.5) * bay);
	for (let u = low; u <= high; u += 0.5) out.push(u);
	if (high - low < 0.5) out.push((low + high) / 2);
	return out.filter((u) => u >= low && u <= high && u >= start && u < start + long);
}

/** Metres from the middle of the nearest window. */
function offAxis({ front }: Face, u: number): number {
	const { margin, bay } = front.grid;
	const c = (u - margin) / bay - 0.5;
	return (c - Math.round(c)) * bay;
}

/** The stretch of a house's wall that passes through a point, and the metres along it. */
function mouthOf({ h }: Body, [x, z]: Pt): Mouth | undefined {
	let best: Mouth | undefined;
	let least = 0.45;
	h.rings.flat().forEach((s, stretch) => {
		const [ux, uz] = [(s.bx - s.ax) / s.length, (s.bz - s.az) / s.length];
		const u = Math.min(Math.max((x - s.ax) * ux + (z - s.az) * uz, 0), s.length);
		const d = Math.hypot(s.ax + ux * u - x, s.az + uz * u - z);
		if (d < least && s.facing !== 'joined') [best, least] = [{ house: h.i, stretch, u }, d];
	});
	return best;
}
