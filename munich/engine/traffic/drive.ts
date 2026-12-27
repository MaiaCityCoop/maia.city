// Moves the drawn vehicles as the simulation says, and works their lamps.
import { Color } from 'three';
import { type Fleet, LAMP } from './fleet';
import { BUS_LINES, PLATE_COUNT } from './look/paper';
import type { Shine } from './look/shine';
import { clothOf, IVORY, paintOf } from './look/stuff';
import type { Model } from './models/library';
import { BODY, type CarKind } from './models/bodies';
import { chance, type Kind, SIZE, TRAM } from './sim/kinds';
import { carPose, newPose, reach, tramPose } from './sim/pose';
import { BIKES, TRAMS, VEHICLES } from './sim/state';
import type { World } from './sim/world';

/** Every how many cars of the estate kind is a taxi: they fill the streets around the station. */
const TAXIS = 0.34;
const VANS = [0xdfe2e2, 0xdfe2e2, 0xe2b100, 0x23395c, 0x8f9599, 0xdfe2e2, 0x5b1f1f];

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

/** Where the front seats stand, so heads and rests can be seen through the glass. */
export function seatOf(kind: Kind): [number, number] {
	if (!(kind in BODY)) return [0, 0];
	const b = BODY[kind as CarKind];
	const roof = Math.max(...b.top.map(([, y]) => y));
	return [roof - (kind === 'van' ? 1 : 0.36), b.length / 2 - b.screen[1] - 0.42];
}

export class Drive {
	private readonly cars: number[] = [];
	private readonly taxi = new Uint8Array(VEHICLES);
	/** Three sections for each tram, a fourth for the long ones. */
	private readonly sections: number[][] = [];
	private readonly pose = newPose();

	constructor(
		private readonly world: World,
		private readonly fleet: Fleet
	) {
		const boards = world.plan.routes.length;
		world.kinds.forEach((kind, i) => {
			const id = fleet.add(kind as Model);
			this.cars.push(id);
			const { hex, taxi } = paintFor(kind, i);
			this.taxi[i] = taxi ? 1 : 0;
			const board = boards + (i % BUS_LINES.length);
			fleet.dress(id, light(hex), board, Math.floor(chance(i, 55) * PLATE_COUNT));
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
			fleet.place(id, p, lean + sway, cycle ? 0 : Math.max(Math.min(a, 2), -4) * 0.004);
			let on = this.taxi[i] ? LAMP.taxi : 0;
			if (lit) on |= LAMP.low | this.close(i);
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
		const link = path < plan.lanes ? now.next[i]! : path;
		if (now.halt[i]! > 0) return on | LAMP.right;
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
		for (let k = 0; k < list.length; k++) {
			const id = list[k]!;
			if (now.tramRoute[t] === -1) {
				fleet.hide(id);
				continue;
			}
			const p = tramPose(world, t, k, TRAM.section, this.pose);
			if (!fleet.show(id, p.x, p.y, p.z)) continue;
			fleet.place(id, p);
			let on = LAMP.cabin as number;
			// Only the first and the last section have lamps on the road.
			if (lit || k === 0 || k === list.length - 1) on |= LAMP.low;
			if (stands) on |= LAMP.brake;
			fleet.dress(id, WHITE, now.tramRoute[t]!, 0);
			fleet.drive(id, on, (run / 0.33) % (Math.PI * 2), 0);
			const ends = k === 0 ? LAMP.low : k === list.length - 1 ? on & LAMP.brake : 0;
			shine.put(p, LAMPS.tram, lit ? ends : 0);
		}
	}
}
