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
import { VANS } from '../stadium/plan/guard';
import { CARS, Kerbside, LEFT } from '../traffic/kerbside';
import { wholeMap } from '../whole';
import { Drive, LAMPS, paintFor } from '../traffic/drive';
import { Fleet, LAMP } from '../traffic/fleet';
import { cut } from '../traffic/network/line';
import { Guard } from '../traffic/guard';
import { writePaper } from '../traffic/look/paper';
import { Shine } from '../traffic/look/shine';
import { readStreets } from '../traffic/network/streets';
import { allTracks } from '../traffic/network/tracks';
import { Parked } from '../traffic/parked';
import { parking, peopling } from '../traffic/folk/town';
import { planning } from '../traffic/network/plan';
import { restPlan } from '../traffic/network/rested';
import type { Bars } from '../traffic/sim/bars';
import { SIZE, STANDS } from '../traffic/sim/kinds';
import { TRAMS, VEHICLES } from '../traffic/sim/state';
import type { World } from '../traffic/sim/world';
import { Wires, wiring } from '../traffic/wires';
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

/** Steps a phone does not drive that nobody has seen: enough of them are left for queues to form. */
const UNSEEN = 800;
/** On a phone the traffic finds its place beside the picture: minutes of driving in one frame would
 * be a picture that stands for seconds. */
function patient(world: World, { turn }: Kit): void {
	world.skips = UNSEEN;
	if (turn)
		world.slowly = (way) => {
			void turn(() => way);
		};
}

/** Who draws the traffic, the body each car at the kerb has right now, or -1, and how many are near
 * and found none; for the gates. */
export type Drawn = { drawn: { fleet: Fleet; ids: readonly number[]; lost(): number } };

/** The traffic part, with everything a mover and their guests need of it. */
export const buildStreets = (kit: Kit): Part & Offers => made(layStreets(kit));

/** The same step by step. It is the longest work of all, and the picture goes on meanwhile. */
export function* layStreets(kit: Kit): Generator<void, Part & Offers & Drawn> {
	const { baked, height: land, walls, small } = kit;
	// Whoever drives over the river drives on the deck of its bridge.
	const height = bridged(bareOf(land));
	const asked = { baked, height: land, list: walls.list };
	const plan = yield* planning(wholeMap(baked), height, (x, z, r) => walls.blocks(x, z, r));
	const { floor } = yield* settling(asked);
	// Nothing more is put up on it: a phone has 26 MB less from here on, while all others still come.
	if (small) yield* floor.resting();
	const places = yield* parking(plan, height, walls, asked);
	// The ways the buses were planned along are a third of what the streets hold in memory. They drive
	// by `paths`, and by now no parked car stands in them; whoever sends buses out asks where a way
	// begins, and that is what a phone keeps.
	if (small) for (const bus of plan.buses) bus.path = cut(bus.path, 0, bus.begins + 1);
	const world = yield* pause(opened(yield* peopling(plan, asked)));
	if (small) patient(world, kit);
	const untrack = track(world);
	// Whoever stands at a kerb has a body for good, or in a small city as long as the eye is near.
	const bodies = small ? CARS + LEFT : places.length;
	const most = VEHICLES + TRAMS * 4 + bodies + VANS.length;
	const fleet = yield* Fleet.of(most, small, small ? 0 : STANDS);
	fleet.paint.paper.value = writePaper(plan.tramSigns);
	const drive = yield* pause(new Drive(world, fleet));
	const parked = yield* pause(small ? new Kerbside(places, fleet) : new Parked(places, fleet));
	const guard = new Guard(fleet, VEHICLES + TRAMS * 4 + places.length);
	const shine = new Shine(most, small ? 0 : STANDS);
	const object = new Group();
	object.name = 'traffic';
	const tracks = yield* pause(allTracks(yield* pause(readStreets(baked))));
	const strung = yield* wiring(plan, tracks, height, walls);
	const wires = yield* pause(new Wires(strung));
	yield* restPlan(plan);
	object.add(fleet.mesh, shine.object, wires.object);
	const { cars } = drive as unknown as { cars: readonly number[] };
	const strays = new Strays(world, fleet, (i) => cars[i]!);
	const { ids } = parked as unknown as { ids: readonly number[] };
	return {
		layer: 'traffic',
		object,
		drawn: { fleet, ids, lost: () => (parked instanceof Kerbside ? parked.lost : 0) },
		street: streetOf(world, places, fleet, ids),
		road: { world, parked: places },
		update(frame: Frame) {
			const { air, camera } = frame;
			world.to(frame.time, air.hour);
			// Lamps go on at dusk, in rain and in fog.
			const lit = air.night > 0.08 || air.rain > 0.25 || air.fog > 0.4;
			fleet.look(frame);
			shine.begin();
			if (world.there) {
				strays.hide();
				drive.update(shine, lit);
				strays.draw(shine, lit);
			}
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
