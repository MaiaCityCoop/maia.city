// Whoever stands or walks in a hall is somebody one cannot walk through: waitresses on their rounds,
// those who dance round the band, queue, or guard a door. Guests on the benches need none of it:
// a table with its benches is a wall to a walker already (inside/solids.ts).
import type { HeightAt } from '../../../city/height';
import { Matrix4 } from 'three';
import type { Space } from '../../move/space';
import {
	cityToHall,
	type Hall,
	hallOf,
	hallToCity,
	headingOf,
	isThere,
	type Place,
	placesOf,
	tentAt
} from '../inside/plan';
import { type Rounds, roundsFor, type Walker } from '../inside/life/rounds';
import { fullAt, hallClock } from '../inside/life/when';
import { CROSSING, type Tent, toField } from '../site';
import { met, swerve } from './swerve';

/** Half of somebody across, corner to corner: a square on its corner, so that whoever meets one
 * slides off to a side and is never pushed along before a tray. */
const HALF = 0.19;
const REACH = 1.7;
const [HERE, GONE] = [9, 23.8] as const;

type Folk = { rounds: Rounds; standing: Place[] };
/** Somebody on their feet: where in the city, and which way they go; 0, 0 for who stands. */
type Each = (x: number, y: number, z: number, vx: number, vz: number) => void;
/** One steps aside for whoever comes this near, metres ahead of them and beside their way. */
const [COMES, WIDE, ASIDE] = [1.3, 0.5, 1.7] as const;
/** Metres of that step, and how near to it somebody may stand. */
const [STEP, STANDS] = [0.4, 0.5] as const;

/** Brings a hall's own metres to the city's; the same as the hall itself uses. */
export function placeOf(tent: Tent, height: HeightAt): Matrix4 {
	const [x, z] = hallToCity(tent, 0, 0);
	const [ax, az] = hallToCity(tent, 1, 0);
	const [bx, bz] = hallToCity(tent, 0, 1);
	const m = new Matrix4();
	m.elements.splice(
		0,
		16,
		ax - x,
		0,
		az - z,
		0,
		0,
		1,
		0,
		0,
		bx - x,
		0,
		bz - z,
		0,
		x,
		height(x, z),
		z,
		1
	);
	return m;
}

/** Where somebody on a round is at a second of the hall's clock: the city's x and z. */
export function walkerAt(w: Walker, { at }: Rounds, t: number): [number, number] {
	const s = ((w.offset + w.pace * t) / w.step) % w.count;
	const k = Math.floor(s);
	const [a, b] = [(w.start + k) * 4, (w.start + ((k + 1) % w.count)) * 4];
	const f = s - k;
	const turn = ((at[b + 3]! - at[a + 3]! + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
	const way = at[a + 3]! + turn * f;
	const [cos, sin] = [Math.cos(way), Math.sin(way)];
	const x = at[a]! + (at[b]! - at[a]!) * f + cos * w.side;
	const z = at[a + 2]! + (at[b + 2]! - at[a + 2]!) * f + sin * w.side;
	const off = swerve(x, at[a + 1]!, z, way);
	return [x + cos * off, z + sin * off];
}

export class Throng {
	height: HeightAt = () => 0;
	private time = 0;
	/** When the walker was last on their own feet. */
	private met = -1;
	private hour = 0;
	private readonly known = new Map<Hall, Folk>();

	constructor(private readonly there: () => boolean) {}

	to(time: number, hour: number): void {
		this.time = time;
		// Whoever sits, rides or flies is met by nobody.
		if (Math.abs(time - this.met) > 0.3) met.value.w = 0;
		this.hour = hour;
	}
	/** Whether a place lies on the field at all, while there is a fair. */
	over(x: number, z: number): boolean {
		return Math.abs(x - CROSSING[0]) < 330 && Math.abs(z - CROSSING[1]) < 760 && this.there();
	}
	private folk(hall: Hall): Folk {
		let own = this.known.get(hall);
		if (!own) {
			const rounds = roundsFor(hall, placeOf(hall.tent, this.height));
			const standing = placesOf(hall).filter((p) => p.does !== 'sit');
			this.known.set(hall, (own = { rounds, standing }));
		}
		return own;
	}

	/** Everybody on their feet within `r` metres of a place. */
	around(x: number, z: number, r: number, each: Each): void {
		if (!this.over(x, z)) return;
		const tent = tentAt(...toField(x, z));
		if (!tent) return;
		const hall = hallOf(tent);
		const { rounds, standing } = this.folk(hall);
		const { hour, time } = this;
		const land = this.height(...hallToCity(tent, 0, 0));
		const [u, v] = cityToHall(tent, x, z);
		for (const p of standing)
			if (Math.abs(p.x - u) < r && Math.abs(p.z - v) < r && isThere(p, hour)) {
				const [px, pz] = hallToCity(tent, p.x, p.z);
				each(px, land + p.y, pz, 0, 0);
			}
		if (hour < HERE || hour > GONE) return;
		const [t, full] = [hallClock(hall.n, time), fullAt(hour)];
		for (const w of rounds.walkers) {
			if (w.rank >= full) continue;
			const [px, pz] = walkerAt(w, rounds, t);
			if (Math.abs(px - x) > r || Math.abs(pz - z) > r) continue;
			const [qx, qz] = walkerAt(w, rounds, t + 0.1);
			const far = Math.max(Math.hypot(qx - px, qz - pz), 1e-6);
			each(px, land, pz, (qx - px) / far, (qz - pz) / far);
		}
	}

	/** Lets a walker step out of the way of somebody who comes with ten glasses, if there is room. */
	aside(at: { x: number; y: number; z: number }, dt: number, space: Space): void {
		this.met = this.time;
		Object.assign(met.value, { x: at.x, y: at.y, z: at.z, w: 1 });
		if (!this.over(at.x, at.z)) return;
		let [dx, dz] = [0, 0];
		// Whoever stands there already leaves no room to step into.
		const taken: [number, number][] = [];
		this.around(at.x, at.z, COMES, (x, y, z, vx, vz) => {
			if (!vx && !vz && Math.abs(y - at.y) < 1.2) taken.push([x, z]);
		});
		const room = (x: number, z: number) =>
			!taken.some(([a, b]) => Math.hypot(a - x, b - z) < STANDS);
		this.around(at.x, at.z, COMES, (x, y, z, vx, vz) => {
			const ahead = (at.x - x) * vx + (at.z - z) * vz;
			const beside = (at.z - z) * vx - (at.x - x) * vz;
			if (Math.abs(y - at.y) > 1.2 || ahead < 0.05 || Math.abs(beside) > WIDE) return;
			// To the side one is on already, unless a table is there.
			const side = beside < 0 ? -1 : 1;
			const full = !room(at.x - vz * side * STEP, at.z + vx * side * STEP);
			for (const s of full ? [-side, side] : [side, -side]) {
				const [a, b] = [-vz * s, vx * s];
				const { crowded } = space;
				space.crowded = 0;
				const free = space.free(at.x + a * 0.12, at.y + 0.05, at.z + b * 0.12, 0.26, 1.7);
				space.crowded = crowded;
				if (!free) continue;
				[dx, dz] = [a, b];
				return;
			}
		});
		at.x += dx * ASIDE * dt;
		at.z += dz * ASIDE * dt;
	}

	/** People round a walker as boxes, in the manner of engine/move/yard.ts. */
	crowd(space: Space, x: number, z: number): void {
		const tent = this.over(x, z) && tentAt(...toField(x, z));
		if (!tent) return;
		const way = headingOf(tent, Math.PI / 4);
		const [fx, fz] = [Math.sin(way), -Math.cos(way)];
		this.around(x, z, REACH, (px, y, pz) => {
			const box = (space.boxes[space.crowded++] ??= {
				...{ x: 0, y: 0, z: 0, fx: 0, fz: 0, half: 0, wide: 0, tall: 0 }
			});
			Object.assign(box, { x: px, y, z: pz, fx, fz, half: HALF, wide: HALF, tall: 1.8 });
		});
	}
	/** Nobody here can be driven away. */
	parked(): number {
		return -1;
	}
}
