// Everything that runs on a line, as something to ride in. The streets and the stations know their
// vehicles as rides (move/ride.ts); each kind has a file in kinds/ that adds what a passenger
// finds inside and how long one needs to get in.
import type { Cabin, Ride, Rides } from '../move/ride';
import { bus } from './kinds/bus';
import { sbahn } from './kinds/sbahn';
import { tram } from './kinds/tram';
import { ubahn } from './kinds/ubahn';
import type { Entrance, Offer, Offers, Place, Room } from './offer';

/** What a kind adds to the plain cabin. */
export type Inside = {
	/** Poles to hold: metres left and ahead of the middle, by cabin. */
	poles(cabin: Cabin): readonly (readonly [left: number, ahead: number])[];
	/** Seconds to get in, and metres from the sill to the upper edge of the door. */
	takes: number;
	high: number;
	/** Whoever drives lets a guest out between two stops as well, if asked. */
	asks?: boolean;
};
/** Whether something that listens to its guests can let them out now, away from its stops. */
export type Between = (ride: Ride, time: number) => boolean;

export const INSIDE: Record<string, Inside> = { tram, bus, ubahn, sbahn };

const rooms = new WeakMap<Cabin, Room>();

/** A cabin with its poles and doors as a guest finds them. */
export function roomFrom(cabin: Cabin, { poles, takes, high }: Inside): Room {
	let room = rooms.get(cabin);
	if (!room) {
		const holds = poles(cabin).map(
			([left, ahead]): Place => ({
				...{ at: [left, cabin.floor.up, ahead], face: Math.sign(left) * 1.1 },
				...{ sit: false, holds: true }
			})
		);
		const doors = cabin.doors.map((door) => ({ ...door, takes, high }));
		room = { ...cabin, doors, seats: [...cabin.seats, ...holds] };
		rooms.set(cabin, room);
	}
	return room;
}

export class Lines implements Offers {
	private readonly known = new WeakMap<Ride, Offer>();
	private readonly found: Ride[] = [];

	constructor(
		private readonly rides: Rides,
		private readonly between: Between = () => false
	) {}

	to(time: number, hour: number): void {
		this.rides.to(time, hour);
	}

	near(time: number, x: number, y: number, z: number, r: number, out: Offer[]): number {
		const { rides, found } = this;
		const n = rides.near(time, x, y, z, r, found);
		for (let i = 0; i < n; i++) out[i] = this.offer(found[i]!);
		return n;
	}

	/** A ride with an entrance of its own tells it itself. */
	enters(x: number, y: number, z: number): Entrance | null {
		return (this.rides as Partial<Offers>).enters?.(x, y, z) ?? null;
	}

	/** The same, for a driver who can be asked to stop. */
	private asked(ride: Ride, offer: Offer): Offer {
		let [asked, there, climbs] = [false, false, false];
		// Away from its stops it lets nobody out into the traffic.
		const strict = offer.cabins.map((c) => ({
			...c,
			doors: c.doors.map((door) => ({ ...door, kerb: true }))
		}));
		return {
			...offer,
			get cabins() {
				return there ? strict : offer.cabins;
			},
			trip: (time, out) => {
				ride.trip(time, out);
				// Nobody shuts a door on somebody who stands in it.
				there = asked && !out.doors && ((there && climbs) || this.between(ride, time));
				if (!there) return;
				out.doors = 1;
				out.side = -1;
			},
			tell: (word) => {
				climbs = word === 'climbs';
				if (word === 'stop') asked = true;
				else if (!climbs) asked = false;
			}
		};
	}

	private offer(ride: Ride): Offer {
		let offer = this.known.get(ride);
		if (!offer) {
			const inside = INSIDE[ride.kind];
			// A kind nobody has written about can still be ridden: it is an offer as it is.
			offer = inside
				? {
						...{ id: ride.id, kind: ride.kind },
						cabins: ride.cabins.map((c) => roomFrom(c, inside)),
						pose: (time, body, out) => ride.pose(time, body, out),
						trip: (time, out) => ride.trip(time, out),
						ends: (time) => ride.ends?.(time) ?? Infinity
					}
				: ride;
			if (inside?.asks) offer = this.asked(ride, offer);
			this.known.set(ride, offer);
		}
		return offer;
	}
}
