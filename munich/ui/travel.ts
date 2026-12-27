// Going far with a small city. A phone is given only the surroundings of the place where the page
// opened (engine/pocket.ts); at another place the page opens anew, so that its memory is empty again.
import type { City } from '../engine/city';
import type { Wanted } from '../engine/guest/spots';
import { type Listed, PARTS, type Place } from '../engine/parts';
import { needed, REACH, type Rung } from '../engine/pocket';
import type { PartName } from '../engine/solid/register';
import type { View } from '../engine/zoom';
import type { World } from '../film/types';
import { writeAddress } from './address';
import { el } from './dom';
import type { Stay } from './stay';
import { LOADS } from './stay/words';

export type At = { x: number; z: number };
export type Found = { name: PartName; at: Place };

/** Metres from a missing place at which it is offered. */
const NEAR = 500;
/** From over the roofs one sees where one has come to. */
const OVER = 0.3;
/** The zoom from which on one looks at all of the city and at no place in it. */
const HIGH = 0.5;

/** The part without which a wish leads to an empty field. */
export const PART_OF: Partial<Record<Wanted, PartName>> = {
	wave: 'Eisbach wave',
	match: 'Stadium on Grünwalder Straße',
	tent: 'Theresienwiese',
	fair: 'Theresienwiese',
	yard: 'gateways and yards'
};

const far = (a: At, [x, z]: Place) => Math.hypot(a.x - x, a.z - z);
export const isFar = (home: At, { x, z }: At): boolean => far(home, [x, z]) >= REACH;

/** The parts of a list that somebody who opened the page at `home` has to do without. */
export function missing(list: readonly Listed[], home: At, rung?: Rung): Listed[] {
	const here = new Set(needed(list, home, rung));
	return list.filter((it) => !here.has(it) && (it.at || it.along));
}

const nearest = ({ at, along }: Listed, eye: At): Place =>
	(at ? [at] : along!).reduce((a, b) => (far(eye, b) < far(eye, a) ? b : a));

/** The missing place beside which somebody is, if a page opened there would have it. */
export function nearby(left: readonly Listed[], eye: At, rung: Rung): Found | undefined {
	const found = left
		.map((it) => ({ it, name: it.name, at: nearest(it, eye) }))
		.filter(({ it, at: [x, z] }) => needed([it], { x, z }, rung).length)
		.sort((a, b) => far(eye, a.at) - far(eye, b.at))[0];
	return found && far(eye, found.at) < NEAR ? { name: found.name, at: found.at } : undefined;
}

/** The address of a place as one arrives there. */
export const arrival = ({ x, z }: At, world: World, view: Partial<View> = {}): string =>
	writeAddress({ zoom: OVER, yaw: 0, tilt: 0, ...view, x, z }, world);

export class Travel {
	/** What offers to load the place one has come to. */
	readonly button = el('button', { type: 'button', className: 'munich-load', hidden: true });
	private readonly left: readonly Listed[];
	/** The names of all that is missing, also of what stands in no one place. */
	private readonly without: ReadonlySet<PartName | undefined>;
	private offered?: Found;

	constructor(
		private readonly stay: Stay,
		private readonly world: World,
		private readonly home: At,
		city: City
	) {
		// Whoever built the city knows best what it lacks.
		const left = city.kit?.left;
		this.left = left
			? PARTS.filter((it) => left.has(it.name) && (it.at || it.along))
			: missing(PARTS, home, stay.rung);
		const here = new Set(needed(PARTS, home, stay.rung).map(({ name }) => name));
		this.without = left ?? new Set(PARTS.map(({ name }) => name).filter((name) => !here.has(name)));
		this.button.onclick = () => this.offered && this.opens(this.offered.at);
	}

	/** To one of the places in the menu. False if it lies in this city: then one simply goes. */
	to(place: At, view: Partial<View>): boolean {
		if (!this.stay.rung || !isFar(this.home, place)) return false;
		this.stay.travels(arrival(place, this.world, view));
		return true;
	}

	/** To what somebody wishes for, if it is among the missing; it is done on arrival. */
	for(wish: Wanted): boolean {
		const part = this.missed(wish);
		if (!part) return false;
		this.opens(nearest(part, this.home), wish);
		return true;
	}

	/** Whether a wish can come true: here, where the city `has` it, or on a page opened anew. */
	grants(wish: Wanted, has: boolean): boolean {
		return this.missed(wish) ? true : has && !this.without.has(PART_OF[wish]);
	}

	/** Whether the page has to be opened anew for it. */
	awaits(wish: Wanted): boolean {
		return !!this.missed(wish);
	}

	private lacks(wish: Wanted): Listed | undefined {
		return this.left.find(({ name }) => name === PART_OF[wish]);
	}

	/** The missing part a wish needs, if this small city would have it there. */
	private missed(wish: Wanted): Listed | undefined {
		const { rung } = this.stay;
		const part = this.lacks(wish);
		if (!rung || !part) return undefined;
		const [x, z] = nearest(part, this.home);
		return needed([part], { x, z }, rung)[0];
	}

	/** Offers what one is beside; to be asked now and then. From high above everything is near. */
	show(eye: Pick<View, 'x' | 'z' | 'zoom'>): void {
		const { rung } = this.stay;
		const found = rung && eye.zoom < HIGH ? nearby(this.left, eye, rung) : undefined;
		this.button.hidden = !found;
		if (found && found.name !== this.offered?.name)
			this.button.textContent = `${LOADS} ${found.name}`;
		this.offered = found;
	}

	private opens([x, z]: Place, wish = ''): void {
		this.stay.travels(arrival({ x, z }, this.world), wish);
	}
}
