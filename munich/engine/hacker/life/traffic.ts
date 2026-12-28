// A few cars, a bus and many bicycles over the bridge. The city's own traffic ends far to the east,
// so these run by themselves: everybody in a lane has the same speed, and their place follows from
// the second alone.
import { Group } from 'three';
import type { Frame } from '../../part';
import { LAMPS, light, paintFor, seatOf } from '../../traffic/drive';
import { roads } from '../../render/carry';
import { Fleet, LAMP } from '../../traffic/fleet';
import { Shine } from '../../traffic/look/shine';
import { type Model, type Models, modelling } from '../../traffic/models/library';
import { chance, type Kind, SIZE } from '../../traffic/sim/kinds';
import type { Pose } from '../../traffic/sim/pose';
import { KERB, level, RAMPS, street } from '../plan';
import { passingNow } from './crowd';
import { Bicycles, LEANED } from './left';

type Ride = {
	kind: Kind;
	id: number;
	way: 1 | -1;
	t: number;
	fast: number;
	at: number;
	rank: number;
};
/** Metres from where they appear to where they vanish, behind the houses at both ends. */
const [FROM, LONG] = [RAMPS.from + 5, RAMPS.to - RAMPS.from - 10];
/** Metres after which the same ride comes again. */
const ROUND = 960;

function rides(): Omit<Ride, 'id'>[] {
	const out: Omit<Ride, 'id'>[] = [];
	const cars: Kind[] = ['estate', 'compact', 'van', 'suv', 'compact', 'estate', 'saloon'];
	for (const way of [1, -1] as const) {
		cars.forEach((kind, i) => {
			const at = ((i + 0.55 * chance(i, 3 + way)) / cars.length) * ROUND + (way > 0 ? 0 : 60);
			out.push({ kind, way, t: 1.75, fast: 8.2, at, rank: chance(i, 7 + way) });
		});
		for (let i = 0; i < 16; i++) {
			const at = ((i + 0.8 * chance(i, 13 + way)) / 16) * ROUND;
			const kind = i % 9 === 4 ? 'cargo' : 'bike';
			out.push({ kind, way, t: 2.95, fast: 5.1, at, rank: chance(i, 17 + way) });
		}
	}
	return out;
}

/** Whoever drives there and leans there, moulded in pieces beside a running picture. */
export const mouldTraffic = (): Generator<void, Models> =>
	modelling(roads.finest, [...new Set<Model>(rides().map(({ kind }) => kind)), 'bike left']);

export class Traffic {
	readonly object = new Group();
	private readonly fleet: Fleet;
	private readonly shine: Shine;
	private readonly rides: Ride[];
	private readonly leaned: Bicycles;
	private readonly pose: Pose = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, steer: 0 };

	constructor(models?: Models) {
		const list = rides();
		this.fleet = new Fleet(list.length + LEANED, undefined, 0, models);
		this.shine = new Shine(list.length + LEANED);
		this.rides = list.map((r, i) => {
			const id = this.fleet.add(r.kind);
			// Nobody here waits for a fare: a colour that is no taxi's.
			let n = 900 + i;
			while (paintFor(r.kind, n).taxi) n += 131;
			this.fleet.dress(id, light(paintFor(r.kind, n).hex), 0, Math.floor(chance(n, 55) * 8));
			this.fleet.seats(id, ...seatOf(r.kind));
			return { ...r, id };
		});
		this.leaned = new Bicycles(this.fleet);
		this.object.name = 'traffic of the bridge';
		this.object.add(this.fleet.mesh, this.shine.object);
	}

	update(frame: Frame): void {
		const { air, camera, time } = frame;
		const { fleet, shine, pose } = this;
		const lit = air.night > 0.08 || air.rain > 0.25 || air.fog > 0.4;
		const share = passingNow(air);
		fleet.look(frame);
		this.leaned.update(frame);
		shine.begin();
		for (const r of this.rides) {
			const run = time * r.fast + r.at;
			const s = run % ROUND;
			const cycle = r.kind === 'bike' || r.kind === 'cargo';
			// Rain and the night keep some of them at home; cars run on longer than bicycles.
			if (s > LONG || r.rank > share * (cycle ? 1 : 1.2)) {
				fleet.hide(r.id);
				continue;
			}
			const along = r.way > 0 ? FROM + s : FROM + LONG - s;
			const p = street(along, r.way * r.t);
			const rise = (level(along + 1) - level(along - 1)) / 2;
			pose.x = p.x;
			pose.y = level(along) - KERB + 0.05 * (1 - r.t / 3.45);
			pose.z = p.z;
			pose.fx = p.ux * r.way;
			pose.fy = rise * r.way;
			pose.fz = p.uz * r.way;
			if (!fleet.show(r.id, pose.x, pose.y, pose.z)) continue;
			fleet.place(r.id, pose, cycle ? 0.02 * Math.sin(run * 1.25) : 0);
			const on = lit ? LAMP.low : !cycle && r.rank < 0.7 ? LAMP.day : 0;
			fleet.drive(
				r.id,
				on,
				(run / SIZE[r.kind].wheel) % (Math.PI * 2),
				0,
				(run * 1.25) % (Math.PI * 2)
			);
			shine.put(pose, LAMPS[r.kind], on);
		}
		fleet.paint.lamps.value = 2.2 + 1.8 * (1 - air.night);
		fleet.send();
		const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / 1080;
		const gain = lit ? 0.5 + 0.9 * air.night : 0;
		shine.end(air.night, gain, pixel, air.fog * 0.003, Math.max(air.rain, air.cover));
	}

	dispose(): void {
		this.fleet.dispose();
		this.shine.dispose();
	}
}
