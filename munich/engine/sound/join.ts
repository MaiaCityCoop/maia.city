// Where the city and its sound meet: made once when the city stands, told once a frame. The parts
// bring what of them can be heard (`asks`); the rooms and the underground say where one is.
import type { Layer } from '../../film/types';
import type { Part } from '../part';
import { earsOf, type Town } from './asks';
import type { Ask } from './asks/ask';
import type { Extra, Moment } from './ears';
import type { RoomName } from './echo';
import { Sound } from './index';

/** As much as the ears need of engine/rooms Rooms and engine/under Under. */
export type Indoors = {
	inside: { room: { name: string } } | null;
	/** Metres past its door. */
	past?: number;
};
export type Below = { below: boolean; inside: unknown; riding?: boolean };

const HALLS: Record<string, RoomName> = {
	...{ frauenkirche: 'cathedral', michaelskirche: 'cathedral', theatinerkirche: 'cathedral' },
	...{ peterskirche: 'cathedral', asamkirche: 'chapel' },
	...{ antiquarium: 'hall', hofbraeuhaus: 'hall' }
};

/** Which walls are around, and how much of the street comes in. */
export function extraOf(rooms?: Indoors, under?: Below): Extra {
	if (under?.riding) return { room: 'cabin', below: true };
	if (under?.below) return { room: under.inside ? 'station' : 'tunnel', below: true };
	const hall = rooms?.inside;
	if (!hall) return {};
	// A few steps from the open door the street is still there, twenty metres in hardly.
	const door = 0.8 * Math.exp(-Math.max(rooms?.past ?? 20, 0) / 7);
	return { room: HALLS[hall.room.name] ?? 'hall', door };
}

type Heard = Pick<Part, 'object'> & { asks?: readonly Ask[] };

export class CitySound extends Sound {
	constructor(town: Town, parts: readonly Heard[]) {
		const ears = earsOf(town);
		// A part that a film hides, an older city without cars, is not heard either.
		for (const { asks, object } of parts)
			for (const ask of asks ?? [])
				ears.add((here, say) => {
					if (object.visible || here.inside) ask(here, say);
				});
		super(ears);
	}

	/** Once a frame, after the parts have moved. `layers` is what a film shows of the city. */
	tell(frame: Moment, rooms?: Indoors, under?: Below, layers?: readonly Layer[]): void {
		this.frame(frame, { ...extraOf(rooms, under), layers });
	}
}
