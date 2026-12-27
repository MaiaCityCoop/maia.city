// The traffic of the streets, open to whoever walks. It is built from the same pieces as the plain
// part of traffic/index.ts and looks the same; on top of that it stops for somebody in the road,
// lends its parked cars, and draws a car that has left its place in the simulation to give a lift.
import { Group } from 'three';
import { track } from '../lines/tracked';
import type { Offers } from '../move/offers';
import { type Road, streetOf } from '../move/street';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import { settling } from '../people/plan/kept';
import { made, pause } from '../render/queue';
import { bareOf, bridged } from '../riverside/decks';
import { tooFar } from '../small';
import { VANS } from '../stadium/plan/guard';
import { Drive, LAMPS, paintFor } from '../traffic/drive';
import { Fleet, LAMP } from '../traffic/fleet';
import { cut } from '../traffic/network/line';
import { Guard } from '../traffic/guard';
import { writePaper } from '../traffic/look/paper';
import { Shine } from '../traffic/look/shine';
import { readStreets } from '../traffic/network/streets';
import { allTracks } from '../traffic/network/tracks';
import { Parked } from '../traffic/parked';
import { parkedIn, peopled } from '../traffic/folk/town';
import { planning } from '../traffic/network/plan';
import type { Bars } from '../traffic/sim/bars';
import { SIZE } from '../traffic/sim/kinds';
import { TRAMS, VEHICLES } from '../traffic/sim/state';
import type { World } from '../traffic/sim/world';
import { layWires, Wires } from '../traffic/wires';
import type { Cast } from './cast';

/** The simulation with a place for guests: somebody in the road, and cars that are elsewhere. */
export type Open = Road & { cast?: Cast | null };
/** What the simulation keeps to itself; the two steps below are the only ones that are widened. */
type Inner = { bars: Bars; remember(): void };

/**
 * Lets a guest put bars across the lanes they block, right after the trams have put theirs. What
 * happens with a guest in the road is never kept as a moment of the film.
 */
export function opened(world: World): Open {
	const open = world as Open;
	const inner = world as unknown as Inner;
	const announce = world.trams.announce.bind(world.trams);
	world.trams.announce = () => {
		announce();
		open.guest?.(inner.bars);
	};
	const remember = inner.remember.bind(world);
	inner.remember = () => {
		if (!open.guest) remember();
	};
	return open;
}

type Lamps = Pick<Shine, 'put'>;
type Bodies = Pick<Fleet, 'show' | 'place' | 'drive'>;

/** Draws cars where their lift takes them, and nothing in the places they have left. */
export class Strays {
	/** The vehicles that are away in this frame, and the path each has in the simulation. */
	private readonly away: number[] = [];
	private readonly paths: number[] = [];

	constructor(
		private readonly world: Open,
		private readonly fleet: Bodies,
		/** The number the fleet gave vehicle `i`. */
		private readonly idOf: (i: number) => number
	) {}

	/** Takes them off the road while the others are drawn. */
	hide(): void {
		const { cast, now } = this.world;
		this.away.length = this.paths.length = 0;
		if (!cast) return;
		for (let i = 0; i < VEHICLES; i++) {
			if (!cast.away(i)) continue;
			this.away.push(i);
			this.paths.push(now.path[i]!);
			now.path[i] = -1;
		}
	}

	/** Gives the simulation back what it knows, and draws them where they really are. */
	draw(shine: Lamps, lit: boolean): void {
		const { world, fleet, away } = this;
		away.forEach((i, k) => {
			world.now.path[i] = this.paths[k]!;
		});
		for (const i of away) {
			const at = world.cast!.drawn(i);
			const id = this.idOf(i);
			if (!at || !fleet.show(id, at.pose.x, at.pose.y, at.pose.z)) continue;
			const kind = world.kinds[i]!;
			const { base, wheel } = SIZE[kind];
			// The body is pushed outward in a curve, and dips when it brakes.
			const lean = ((at.v * at.v * at.pose.steer) / base) * -0.006;
			fleet.place(id, at.pose, lean, Math.max(Math.min(at.a, 2), -4) * 0.004);
			const taxi = paintFor(kind, i).taxi ? LAMP.taxi : 0;
			const on = at.on | taxi | (lit ? LAMP.low : 0);
			fleet.drive(id, on, (at.run / wheel) % (Math.PI * 2), at.pose.steer);
			shine.put(at.pose, LAMPS[kind], on);
		}
	}
}

/** The traffic part, with everything a mover and their guests need of it. */
export const buildStreets = (kit: Kit): Part & Offers => made(layStreets(kit));

/** The same step by step. It is the longest work of all, and the picture goes on meanwhile. */
export function* layStreets(kit: Kit): Generator<void, Part & Offers> {
	const { baked, height: land, walls, small } = kit;
	// Whoever drives over the river drives on the deck of its bridge.
	const height = bridged(bareOf(land));
	const asked = { baked, height: land, list: walls.list };
	const plan = yield* planning(baked, height, (x, z, r) => walls.blocks(x, z, r));
	yield* settling(asked);
	// In a small city cars stand only as far as it has trees and kerbs.
	const bare = tooFar(small);
	const all = yield* pause(parkedIn(plan, height, walls, asked));
	const places = all.filter(({ x, z }) => !bare(x, z));
	// The ways the buses were planned along are a third of what the streets hold in memory. They drive
	// by `paths`, and by now no parked car stands in them; whoever sends buses out asks where a way
	// begins, and that is what a phone keeps.
	if (small) for (const bus of plan.buses) bus.path = cut(bus.path, 0, bus.begins + 1);
	const world = yield* pause(opened(peopled(plan, asked)));
	const untrack = track(world);
	const most = VEHICLES + TRAMS * 4 + places.length + VANS.length;
	const fleet = yield* pause(new Fleet(most, small));
	fleet.paint.paper.value = writePaper(plan.tramSigns);
	const drive = new Drive(world, fleet);
	const parked = new Parked(places, fleet);
	const guard = new Guard(fleet);
	const shine = new Shine(most);
	const object = new Group();
	object.name = 'traffic';
	const wires = new Wires(layWires(plan, allTracks(readStreets(baked)), height, walls));
	object.add(fleet.mesh, shine.object, wires.object);
	const { cars } = drive as unknown as { cars: readonly number[] };
	const strays = new Strays(world, fleet, (i) => cars[i]!);
	const { ids } = parked as unknown as { ids: readonly number[] };
	return {
		layer: 'traffic',
		object,
		street: streetOf(world, places, fleet, ids),
		road: { world, parked: places },
		update(frame: Frame) {
			const { air, camera } = frame;
			world.to(frame.time, air.hour);
			// Lamps go on at dusk, in rain and in fog.
			const lit = air.night > 0.08 || air.rain > 0.25 || air.fog > 0.4;
			fleet.look(frame);
			shine.begin();
			strays.hide();
			drive.update(shine, lit);
			strays.draw(shine, lit);
			parked.update(shine);
			guard.update(shine, air.hour, frame.time);
			fleet.paint.lamps.value = 2.2 + 1.8 * (1 - air.night);
			fleet.send();
			const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / 1080;
			const gain = lit ? 0.5 + 0.9 * air.night : 0;
			wires.update(frame, pixel);
			shine.end(air.night, gain, pixel, air.fog * 0.003, Math.max(air.rain, air.cover));
		},
		dispose() {
			untrack();
			fleet.dispose();
			shine.dispose();
			wires.dispose();
		}
	};
}
