// What a passenger sees of a tram or a bus from within: the car they are in, the ones before and
// behind it, and everybody aboard (crew/). And what one sees of the two nearest from the street or
// from a car beside them: the same rooms and the same people, through the panes and open doors.
import { Group } from 'three';
import { noRoofs } from '../sky/roofs';
import type { Ahead } from '../under/soon';
import type { Rider } from './aboard';
import { lookAround, newSlots, ownGlass, tellGlass } from './crew/beside';
import { Saloon, type Sight as Seen } from './crew/saloon';
import { peopled } from './fellows';
import type { Rides } from './ride';
import { openBefore, tellTraffic } from './room/kerb';

/** How many places of the garage all this takes: the rooms bring their own meshes. */
export const PLACES = 0;

/** Everything that is asked of the city in a frame. */
export type Sight = Seen & { rides?: readonly Rides[] };

/** Whether one sees into body `k` from where one rides. */
const near = (r: Rider, k: number): boolean => Math.abs(k - r.body) < 3;

export class Inside {
	readonly object = new Group();
	private readonly saloons = [new Saloon(), new Saloon()];
	private readonly slots = newSlots();
	private warm = false;

	/** `city` knows how to have shaders compiled beside the running picture. */
	constructor(private readonly city?: { ahead?: Ahead | undefined }) {
		this.object.name = 'fellows';
		this.object.add(...this.saloons.map((s) => s.object));
	}

	/** Nobody inside and nothing close by means that nothing is drawn. */
	update(r: Rider | null, now: number, sight: Sight): void {
		const { slots, saloons, city } = this;
		noRoofs();
		// The people's shaders are read before anybody comes near a tram, so that nothing waits then.
		if (!this.warm && city?.ahead) {
			this.warm = true;
			for (const saloon of saloons) void city.ahead(saloon.first());
		}
		// Trams and buses of the street have nothing inside; trains bring their own seats. The one
		// ridden in counts as close by, or its painted end walls would stand across the way through.
		if (r) ownGlass(slots, peopled(r.ride.kind) ? r.ride : null, (k) => near(r, k));
		else lookAround(slots, sight.rides, now, sight.camera.position);
		tellGlass(slots);
		const door = r ? null : openBefore(sight.rides, now, sight.camera.position);
		let [hole, open] = [0, 0];
		for (const [i, saloon] of saloons.entries()) {
			if (r) {
				const own = i === 0 && peopled(r.ride.kind) ? r : null;
				saloon.show(own?.ride ?? null, (k) => near(r, k), now, sight, own);
				continue;
			}
			const { ride, shares } = slots[i]!;
			const shown = saloon.show(ride, (k) => shares[k]! > 0, now, sight, null);
			if (ride && ride.id === door?.ride.id) [hole, open] = [shown, saloon.open];
		}
		tellTraffic(door?.ride.id ?? '', hole, open);
	}

	dispose(): void {
		for (const saloon of this.saloons) saloon.dispose();
	}
}
