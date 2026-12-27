// Moves the drawn vehicles as the simulation says, and works their lamps.
import { Color } from 'three';
import { type Fleet, LAMP } from './fleet';
import { AJAR, ajar, clear, glassOf, type Sides, sidesOf, town } from './look/beside';
import { boardOf, PLATE_COUNT } from './look/paper';
import type { Shine } from './look/shine';
import { clothOf, IVORY, paintOf } from './look/stuff';
import type { Paths } from './network/paths';
import type { Model } from './models/library';
import { BODY, type CarKind } from './models/bodies';
import { MORE, type More } from './models/more';
import { chance, type Kind, SIZE, TRAM } from './sim/kinds';
import { carPose, newPose, type Pose, reach, tramPose } from './sim/pose';
import { BIKES, TRAMS, VEHICLES } from './sim/state';
import type { World } from './sim/world';

/** Every how many cars of the estate kind is a taxi: they fill the streets around the station. */
const TAXIS = 0.34;
const VANS = [0xd2d3d1, 0xd2d3d1, 0xd8a800, 0x23395c, 0x7f868b, 0xcdd0d0, 0x53585d];

/** Length, width, height of the front and the rear lamps, half the distance between them. */
export const LAMPS: Record<Kind | 'tram', number[]> = {
	compact: [4.28, 1.79, 0.67, 0.87, 0.7],
	estate: [4.76, 1.85, 0.63, 0.85, 0.73],
	suv: [4.72, 1.89, 0.83, 0.98, 0.74],
	saloon: [4.69, 1.85, 0.61, 0.89, 0.72],
	van: [5.93, 2.02, 0.88, 0.95, 0.82],
	bus: [12.18, 2.55, 0.73, 1.1, 1],
	bike: [1.8, 0.4, 0.88, 0.62, 0.01],
	cargo: [2.55, 0.5, 0.88, 0.62, 0.01],
	tram: [TRAM.section, 2.3, 0.7, 0.7, 0.62]
};

/** Metres up to which a vehicle knows the houses beside it. */
const MIRRORS = 60;
const WHITE: [number, number, number] = [1, 1, 1];
const c = new Color();
export const light = (hex: number): [number, number, number] => {
	c.set(hex);
	return [c.r, c.g, c.b];
};
export function paintFor(kind: Kind, id: number): { hex: number; taxi: boolean } {
	const taxi = kind === 'estate' && chance(id, 51) < TAXIS;
	if (taxi) return { hex: IVORY, taxi };
	if (kind === 'van') return { hex: VANS[Math.floor(chance(id, 52) * VANS.length)]!, taxi };
	if (kind === 'bike' || kind === 'cargo') return { hex: clothOf(chance(id, 53)), taxi };
	return { hex: paintOf(chance(id, 54)), taxi };
}

const TWINS = Object.fromEntries(
	Object.entries(MORE).map(([name, { kind }]) => [kind, name as More])
) as Partial<Record<Kind, More>>;
/** Which of the bodies of its kind a vehicle has; all taxis have the same. */
export const modelOf = (kind: Kind, id: number, taxi = false): Model =>
	(!taxi && chance(id, 58) < 0.5 && TWINS[kind]) || (kind as Model);

/** Where the front seats stand, so heads and rests can be seen through the glass. */
export function seatOf(kind: Kind): [number, number] {
	if (!(kind in BODY)) return [0, 0];
	const b = BODY[kind as CarKind];
	const roof = Math.max(...b.top.map(([, y]) => y));
	return [roof - (kind === 'van' ? 1 : 0.36), b.length / 2 - b.screen[1] - 0.42];
}

const [here, soon] = [0, 1].map(() => ({ x: 0, y: 0, z: 0, dx: 0, dz: 0 }));
/** The indicator of a bus, which knows its whole way: does the street turn within thirty metres? */
function bends(paths: Paths, path: number, s: number): number {
	paths.at(path, s - 4, here!);
	paths.at(path, Math.min(s + 26, paths.length[path]!), soon!);
	const turn = here!.dx * soon!.dz - here!.dz * soon!.dx;
	return turn > 0.6 ? LAMP.right : turn < -0.6 ? LAMP.left : 0;
}

/** Which door of a tram's body is a hole in its side now: metres ahead of the middle, coded. */
const doorOf = (bodies: number, k: number): number =>
	AJAR.tram + (k === 0 ? -2.7 : k === 1 && bodies > 2 ? -2.65 : 2.65);

export class Drive {
	private readonly cars: number[] = [];
	private readonly taxi = new Uint8Array(VEHICLES);
	/** Three sections for each tram, a fourth for the long ones. */
	private readonly sections: number[][] = [];
	private readonly pose = newPose();
	/** The line each bus has on its boards. */
	private readonly shown: unknown[] = [];
	private readonly sides: Sides = [0, 0, 0, 0];

	constructor(
		private readonly world: World,
		private readonly fleet: Fleet
	) {
		const boards = world.plan.tramSigns.length;
		world.kinds.forEach((kind, i) => {
			const { hex, taxi } = paintFor(kind, i);
			const id = fleet.add(modelOf(kind, i, taxi));
			this.cars.push(id);
			this.taxi[i] = taxi ? 1 : 0;
			fleet.dress(id, light(hex), boards, Math.floor(chance(i, 55) * PLATE_COUNT));
			fleet.seats(id, ...seatOf(kind));
		});
		for (let t = 0; t < TRAMS; t++) {
			const long = world.trams.sections[t]! > 3;
			const kinds: Model[] = long ? ['head', 'power', 'middle', 'tail'] : ['head', 'power', 'tail'];
			this.sections.push(kinds.map((kind) => fleet.add(kind)));
		}
	}

	update(shine: Shine, lit: boolean): void {
		const { world, fleet } = this;
		const { now } = world;
		for (let i = 0; i < VEHICLES; i++) {
			const id = this.cars[i]!;
			if (now.path[i] === -1) {
				fleet.hide(id);
				continue;
			}
			const kind = world.kinds[i]!;
			const p = carPose(world, i, kind, this.pose);
			if (!fleet.show(id, p.x, p.y, p.z)) continue;
			const [v, a] = [now.v[i]! + now.a[i]! * world.into, now.a[i]!];
			const run = now.run[i]! + reach(world, i) - now.s[i]!;
			const cycle = i >= VEHICLES - BIKES;
			// Who rides leans into the curve; who drives is pushed the other way, a little.
			const pull = (v * v * p.steer) / SIZE[kind].base;
			const lean = cycle ? Math.atan(pull / 9.8) : -pull * 0.006;
			const sway = cycle && v > 0.5 ? 0.02 * Math.sin(run * 1.25) : 0;
			if (kind === 'bus') {
				this.sign(i, id);
				fleet.seats(id, -(clear.get(glassOf(true, i, 0)) ?? 0), ajar.bus === i ? AJAR.bus : 0);
			}
			fleet.place(id, p, lean + sway, cycle ? 0 : Math.max(Math.min(a, 2), -4) * 0.004);
			if (!cycle) this.mirror(id, p);
			let on = this.taxi[i] ? LAMP.taxi : 0;
			if (lit) on |= LAMP.low | this.close(i);
			else if (!cycle && kind !== 'van' && chance(i, 57) < 0.7) on |= LAMP.day;
			if (!cycle) on |= this.signs(i, v, a) | (kind === 'bus' ? LAMP.cabin : 0);
			fleet.drive(
				id,
				on,
				(run / SIZE[kind].wheel) % (Math.PI * 2),
				p.steer,
				(run * 1.25) % (Math.PI * 2)
			);
			shine.put(p, LAMPS[kind], on);
		}
		for (let t = 0; t < TRAMS; t++) this.tram(t, shine, lit);
	}

	/** Writes on a bus which line it runs now and where it goes. */
	private sign(i: number, id: number): void {
		const { world, fleet } = this;
		const line = world.buses.lineOf(i);
		if (!line || this.shown[i] === line) return;
		this.shown[i] = line;
		const board = world.plan.tramSigns.length + boardOf(line.line, line.sign);
		const plate = Math.floor(chance(i, 55) * PLATE_COUNT);
		fleet.dress(id, light(paintFor('bus', i).hex), board, plate);
	}

	/** Looks for the houses it passes, while it is near enough to see them in its doors. */
	private mirror(id: number, p: Pose): void {
		if (town.walls && this.fleet.close(p, MIRRORS))
			this.fleet.beside(id, sidesOf(town.walls, p, this.sides));
	}

	/** Whether somebody drives so close in front that the beam falls on their boot. */
	private close(i: number): number {
		const { now } = this.world;
		const front = now.ahead[i]!;
		if (front === -1) return 0;
		const gap = now.s[front]! - SIZE[this.world.kinds[front]!].length - now.s[i]!;
		return gap < 13 ? LAMP.short : 0;
	}

	/** Brake lamps and indicators. */
	private signs(i: number, v: number, a: number): number {
		const { now, plan } = this.world;
		let on = a < -0.9 || v < 0.15 ? LAMP.brake : 0;
		const path = now.path[i]!;
		if (now.halt[i]! > 0) return on | LAMP.right;
		if (path >= plan.rails) return on | bends(plan.paths, path, now.s[i]!);
		const link = path < plan.lanes ? now.next[i]! : path;
		if (link === -1) return on;
		if (path < plan.lanes && plan.paths.length[path]! - now.s[i]! > 45) return on;
		const { bend } = plan.net.links[link - plan.lanes]!;
		if (bend > 0.6) on |= LAMP.right;
		else if (bend < -0.6) on |= LAMP.left;
		return on;
	}

	private tram(t: number, shine: Shine, lit: boolean): void {
		const { world, fleet } = this;
		const { now } = world;
		const list = this.sections[t]!;
		const run = now.tramS[t]! + now.tramV[t]! * world.into;
		const stands = now.tramA[t]! < -0.4 || now.tramV[t]! < 0.15;
		const line = now.tramRun[t]!;
		const sign = line < 0 ? 0 : world.plan.service.sign(line, now.tramS[t]!);
		for (let k = 0; k < list.length; k++) {
			const id = list[k]!;
			if (now.tramRoute[t] === -1) {
				fleet.hide(id);
				continue;
			}
			const p = tramPose(world, t, k, TRAM.section, this.pose);
			if (!fleet.show(id, p.x, p.y, p.z)) continue;
			fleet.place(id, p);
			this.mirror(id, p);
			let on = LAMP.cabin as number;
			// Only the first and the last section have lamps on the road.
			if (lit || k === 0 || k === list.length - 1) on |= LAMP.low;
			if (stands) on |= LAMP.brake;
			fleet.dress(id, WHITE, sign, 0);
			const hole = ajar.tram === t && ajar.bodies & (1 << k) ? doorOf(list.length, k) : 0;
			fleet.seats(id, -(clear.get(glassOf(false, t, k)) ?? 0), hole);
			fleet.drive(id, on, (run / 0.33) % (Math.PI * 2), 0);
			const ends = k === 0 ? LAMP.low : k === list.length - 1 ? on & LAMP.brake : 0;
			shine.put(p, LAMPS.tram, lit ? ends : 0);
		}
	}
}
