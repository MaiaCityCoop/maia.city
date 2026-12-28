// The art of getting a lift, joined to the city: finds everything that takes somebody along (the
// trams and buses of the street, the trains of the stations, whoever stops for a thumb, the boats
// of the lake), keeps the traveller and their diary, and draws what they sit in.
//
//   const guests = new Guests(mover, town, { road, boating });
//   const cam = guests.step(wish, dt, time);    // instead of step(mover, ...)
//   guests.update(frame);
import { Group } from 'three';
import { inLake } from '../lake/seam';
import { inRiver } from '../move/river';
import type { Mover, Town as Streets } from '../move/mover';
import type { Cam, Wish } from '../move/wish';
import type { Yard } from '../move/yard';
import type { Frame } from '../part';
import type { Boating } from '../play/boats/ride/boating';
import type { Playing } from '../../modules/play';
import type { Surfing } from '../play/surf/ride/surfing';
import { stadiumSeats } from '../stadium/sit';
import type { Place } from '../traffic/parked';
import type { World } from '../traffic/sim/world';
import type { Cells } from '../water/cells';
import { tentSeats } from '../wiesn/visit/benches';
import { headBack } from '../wiesn/visit/gesture';
import { tab } from '../wiesn/visit/tab';
import { Busy } from './busy';
import type { Cast } from './cast';
import { atRed } from './kinds/bus';
import type { Kerb } from './kerb';
import { Company } from './kinds/company';
import { Game } from './kinds/game';
import { Hire } from './kinds/water/hire';
import { jetty, wet } from './kinds/water/shore';
import { Wave } from './kinds/wave';
import { Lifts } from './lifts';
import { Lines } from './lines';
import { Swim } from './swim';
import { newTraveller, type Town, travel, type Traveller } from './travel';
import { WALK } from '../zoom';

/** The streets with everybody who drives there. `cast` is asked by whoever draws them. */
export type Road = { world: World & { cast?: Cast | null }; parked: readonly Place[] };
/** What the city has; whatever is missing is done without. */
export type Found = {
	road?: Road;
	boating?: Boating;
	surfing?: Surfing;
	sheet?: Cells;
	playing?: Playing;
	/** Made beforehand, if the picture had to go on meanwhile. */
	kerb?: Kerb;
	company?: Company;
};

export class Guests {
	readonly traveller: Traveller;
	readonly town: Town;
	readonly object = new Group();
	readonly lifts?: Lifts;
	hire?: Hire;
	wave?: Wave;
	readonly swim?: Swim;
	readonly game?: Game;
	private readonly road?: Road;
	private readonly company?: Company;
	private last = 0;

	constructor(
		mover: Mover,
		private readonly streets: Streets,
		{ road, boating, surfing, sheet, playing, kerb, company }: Found
	) {
		this.traveller = newTraveller(mover.view, mover);
		const { space, walls, rides } = streets;
		const town: Town = {
			...streets,
			offers: rides.map(
				(r) => new Lines(r, ({ id }, time) => !!road && atRed(road.world, id, time))
			),
			wet: (x, y, z) => (inLake(x, z) ? wet(x, y, z) : inRiver(x, z))
		};
		this.town = town;
		const offers = [...town.offers];
		if (road) {
			const lifts = new Lifts(road.world, road.parked, town, walls, kerb && { kerb });
			this.lifts = lifts;
			this.road = road;
			this.company = company ?? new Company();
			this.object.add(this.company.garage.mesh);
			road.world.cast = lifts;
			town.hail = lifts;
			town.fields = [lifts];
			town.busy = new Busy(road.world, (i) => lifts.away(i)).here;
			town.yards = [...streets.yards, standing(lifts)];
			offers.push(lifts);
		}
		if (surfing) this.wave = new Wave(surfing);
		if (sheet) this.swim = new Swim(space, sheet);
		if (playing) {
			this.game = new Game(playing, space);
			town.yards = [...town.yards, standing(this.game)];
		}
		offers.push(stadiumSeats, tentSeats);
		const throngs = [stadiumSeats.throng, tentSeats.throng] as unknown as Yard[];
		town.yards = [...town.yards, ...throngs];
		town.offers = offers;
		if (boating) this.moors(new Hire(boating));
		town.aside = (at, dt) => tentSeats.throng.aside(at, dt, space);
		this.object.name = 'guests';
	}

	/** The boats one can take. They come with the lake and go with it: what this returns leaves the
	 * water as if there had never been any. */
	moors(hire: Hire): () => void {
		const { town, object, traveller } = this;
		this.hire = hire;
		// Those of a lake that comes and goes are drawn by it, also for nobody but a bird.
		if (!hire.object!.parent) object.add(hire.object!);
		town.space.enter(jetty);
		town.offers = [...town.offers, ...hire.offers];
		return () => {
			this.hire = undefined;
			object.remove(hire.object!);
			town.space.leave(jetty);
			town.offers = town.offers.filter((it) => !hire.offers.includes(it));
			traveller.say.does = '';
		};
	}

	/** The board at the wave, in the same way. */
	surfs(surfing: Surfing): () => void {
		const wave = new Wave(surfing);
		this.wave = wave;
		return () => {
			wave.drops();
			this.wave = undefined;
		};
	}

	/** Whether one is in the middle of something: a ride, a swim, a wave or a game. */
	get busy(): boolean {
		const { swim, wave, game } = this;
		const { m } = this.traveller;
		return m.way !== 'foot' || !!(swim?.low(m) || wave?.on || game?.on);
	}

	/** One step of whoever moves, on foot or in whatever has taken them along. */
	step(wish: Wish, dt: number, time: number): Cam {
		const { town, streets, traveller, wave, swim, game } = this;
		town.air = streets.air;
		town.walls = streets.walls;
		if (wave?.on || wave?.takes(traveller, wish)) {
			for (const offer of town.offers) offer.to(time, town.air.hour);
			return wave.step(traveller, wish, dt, time);
		}
		if (swim?.step(traveller, wish, dt, time, town)) {
			for (const offer of town.offers) offer.to(time, town.air.hour);
			return traveller.m.cam;
		}
		game?.sees(traveller, wish);
		if (game?.on || game?.takes(traveller, wish)) return game.step(traveller, wish, dt, time, town);
		const cam = travel(traveller, swim?.wish(traveller, wish) ?? wish, dt, time, town);
		wave?.offers(traveller);
		swim?.offers(traveller, time);
		game?.offers(traveller);
		this.beer(cam, time);
		return cam;
	}

	/** The head goes back with a draught, and later the picture sways a little. */
	private beer(cam: Cam, time: number): void {
		const { on, m } = this.traveller;
		if (m.view.zoom >= WALK) return;
		if (on?.ride.kind === 'bench') cam.pitch += headBack(tab, time);
		tab.moves(cam, time);
	}

	update({ time, camera, air }: Pick<Frame, 'time' | 'camera' | 'air'>): void {
		const dt = Math.min(Math.max(time - this.last, 0), 0.1);
		this.last = time;
		const { hire } = this;
		if (hire && hire.object!.parent === this.object) hire.update({ time, dt, camera, air });
		if (this.lifts) this.company!.update(this.lifts.all, time, this.traveller.m.cam, air.night);
	}

	/** Leaves the city as it was before: the traffic and the boats ask nobody of this any more. */
	dispose(): void {
		const { road, lifts, hire, streets } = this;
		if (road && road.world.cast === lifts) road.world.cast = null;
		streets.street?.warn(null);
		// Those of a lake that comes and goes are its own.
		if (hire && hire.object!.parent === this.object) hire.dispose();
		this.company?.dispose();
	}
}

/** Lifts and games as things one cannot walk through. Nobody else may drive them away. */
const standing = (lifts: Pick<Lifts | Game, 'crowd'>): Yard =>
	({
		crowd: (space, x, z, r) => lifts.crowd(space, x, z, r),
		parked: () => -1
	}) as Pick<Yard, 'crowd' | 'parked'> as Yard;
