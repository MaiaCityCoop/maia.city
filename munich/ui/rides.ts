// The buttons that take one to something to ride, to play or to visit, as far as this city has it.
import type { Wanted } from '../engine/guest/spots';
import { sights, takeTo } from '../engine/guest/taken';
import { goTo } from '../engine/move/flight';
import { zoomTo } from '../engine/move/mover';
import { stadiumRooms } from '../engine/stadium/seam';
import type { Controls } from './controls';
import { el } from './dom';
import { NONE, RIDES } from './move/words';
import { Sought } from './sought';
import { OVER, type Travel } from './travel';
import type { Visit } from './visit';

/** What one waits for at a stop. */
const LINED = new Set<Wanted>(['tram', 'bus', 'train']);
const COMES = 'It is being set up. You are taken there in a moment';

/** What there is at this moment: a place that comes by itself brings its own. */
function there({ moving }: Visit): Record<Wanted, unknown> {
	const has = sights(moving);
	return {
		...{ tram: has.world, bus: has.world, train: has.trains, lift: has.lifts, bicycle: has.racks },
		...{ boat: has.hire, wave: has.surfing, swim: has.waters, yard: has.town.walls },
		...{ match: has.town.space.rooms.includes(stadiumRooms), tent: has.fair, fair: has.fair }
	};
}

export class Rides {
	readonly row = el('div', { className: 'munich-choices munich-rides' });
	readonly sought: Sought;

	/** `wished` is what the page was opened anew for. */
	constructor(
		private readonly visit: Visit,
		private readonly controls: Controls,
		private readonly travel: Travel,
		wished: string
	) {
		const { row } = this;
		row.setAttribute('role', 'group');
		row.setAttribute('aria-label', 'Take me to');
		row.append(el('span', { textContent: 'Take me to' }));
		this.sought = new Sought(travel, {
			has: (wish) => !!there(visit)[wish],
			takes: (wish) => this.takes(wish),
			goes: (x, z) => this.goes(x, z)
		});
		const now = there(visit);
		for (const { wish, label } of RIDES) {
			if (!travel.grants(wish, !!now[wish])) continue;
			const b = el('button', { type: 'button', textContent: label });
			b.onclick = () => this.asks(wish);
			if (wish === wished && !travel.awaits(wish)) queueMicrotask(() => b.click());
			row.append(b);
		}
	}

	private asks(wish: Wanted): void {
		const { controls, sought, travel } = this;
		if (wish === 'tent' || wish === 'fair') controls.opens();
		if (travel.for(wish)) return;
		if (sought.asks(wish)) controls.done(COMES);
		else controls.done(this.takes(wish) ? '' : NONE[wish]);
	}

	/** Down to where it is. True as well when the way there is another page. */
	private takes(wish: Wanted): boolean {
		const { controls, travel, visit } = this;
		const spot = takeTo(visit.moving, wish, controls.time);
		// Some things drive only beyond the last street of a small city: it opens anew over there.
		if (spot && travel.to(spot, {}, wish)) return true;
		visit.waits = spot && LINED.has(wish) ? spot : null;
		return !!spot;
	}

	/** Over the roofs of the place, so that one sees it come. */
	private goes(x: number, z: number): void {
		const { mover, town } = this.visit.moving;
		goTo(mover, x, z, town);
		zoomTo(mover, OVER, town);
	}
}
