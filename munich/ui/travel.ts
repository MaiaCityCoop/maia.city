// Going far with a small city. All that stands everywhere in it comes and goes as one moves
// (engine/stream), and for that nobody is asked anything. A place that does not come yet (it is not
// in SITES, engine/stream/budget.ts) is built only where the page opens beside it: whoever stays
// there has the page open anew, and is told so first.
import type { City } from '../engine/city';
import type { Wanted } from '../engine/guest/spots';
import type { Place } from '../engine/parts';
import { EVERY, LAKE, needed, type Rung, type Stood } from '../engine/pocket';
import { GROWN } from '../engine/small';
import type { PartName } from '../engine/solid/register';
import { BOUND } from '../engine/stream/budget';
import type { View } from '../engine/zoom';
import type { World } from '../film/types';
import { writeAddress } from './address';
import { el } from './dom';
import type { Stay } from './stay';
import { AROUND, FAIR_OPENS, LOADING, LOADS } from './stay/words';

export type At = { x: number; z: number };
export type Found = { name: PartName; at: Place };
type Eye = Pick<View, 'x' | 'z' | 'zoom'> & Partial<View>;

/** Metres from a missing place at which it is offered. */
const NEAR = 500;
/** Metres from a place of the menu within which something missing is what one wants to see there. */
const THERE = 250;
/** Metres from the middle of the Theresienwiese within which one has come to see the fair. */
const MEADOW = 350;
/** Metres before the last tree from which on the bare ground behind it is what one looks at. */
const EDGE = 150;
/** Looks (two a second) somebody has to stay before the city comes along: long enough to read what
 * is about to happen, and to walk past. */
const STAYS = 4;
/** From over the roofs one sees where one has come to. */
export const OVER = 0.3;
/** The zoom from which on coming down is a landing. */
const HIGH = 0.5;
/** The zoom from which on one looks at all of the city and at no place in it: 500 metres up. */
const WHOLE = 0.82;
/** Metres between two looks up to which somebody up there has stopped, and the looks they have to:
 * whoever flies over the city has not arrived. */
const [STILL, HOVERS] = [12, 5];

/** The part without which a wish leads to an empty field. */
export const PART_OF: Partial<Record<Wanted, PartName>> = {
	boat: LAKE.name,
	wave: 'Eisbach wave',
	match: 'Stadium on Grünwalder Straße',
	tent: 'Theresienwiese',
	fair: 'Theresienwiese',
	yard: 'gateways and yards',
	tram: 'traffic',
	bus: 'traffic',
	lift: 'traffic'
};
/** Where one is taken from a small city without traffic: all over the centre it drives. */
const CENTRE: Stood = { name: 'traffic', at: [0, 20] };

const FAIR: PartName = 'Theresienwiese';
/** What the button calls a part, if not by its name in the register. */
const CALLED: Partial<Record<PartName, string>> = { [LAKE.name]: 'Kleinhesseloher See' };
/** The fair stands in autumn only: whether it is closed now, and what opens it. */
export type Fair = { closed: () => boolean; opens: () => void };

const far = (a: At, [x, z]: Place) => Math.hypot(a.x - x, a.z - z);
/** Whether a small city that opened at `home` lacks something there that is all over Munich; not any
 * more once nothing is bound to the place it opened at (engine/stream/budget.ts). */
export const isFar = (home: At, { x, z }: At, rung?: Rung, bound = BOUND.length): boolean =>
	!!rung && !!bound && far(home, [x, z]) >= GROWN[rung] - EDGE;

/** The parts of a list that somebody who opened the page at `home` has to do without. */
export function missing<S extends Stood>(list: readonly S[], home: At, rung?: Rung): S[] {
	const here = new Set(needed(list, home, rung));
	return list.filter((it) => !here.has(it) && (it.at || it.along));
}

const nearest = ({ at, along }: Stood, eye: At): Place =>
	(at ? [at] : along!).reduce((a, b) => (far(eye, b) < far(eye, a) ? b : a));

/** The missing place beside which somebody is, if a page opened there would have it. */
export function nearby(
	left: readonly Stood[],
	eye: At,
	rung: Rung,
	within = NEAR
): Found | undefined {
	const found = left
		.map((it) => ({ it, name: it.name, at: nearest(it, eye) }))
		.filter(({ it, at: [x, z] }) => needed([it], { x, z }, rung).length)
		.sort((a, b) => far(eye, a.at) - far(eye, b.at))[0];
	return found && far(eye, found.at) < within ? { name: found.name, at: found.at } : undefined;
}

/** The address of a place as one arrives there. */
export const arrival = ({ x, z }: At, world: World, view: Partial<View> = {}): string =>
	writeAddress({ zoom: OVER, yaw: 0, tilt: 0, ...view, x, z }, world);

export class Travel {
	/** What offers to load the place one has come to. */
	readonly button = el('button', { type: 'button', className: 'munich-load', hidden: true });
	fair?: Fair;
	private readonly left: readonly Stood[];
	/** The names of all that is missing, also of what stands in no one place. */
	private readonly without: ReadonlySet<PartName | undefined>;
	private offered?: Found;
	/** Where one stands, if there is nothing but ground. */
	private bare?: Eye;
	/** The page is about to open anew. */
	private leaves = false;
	/** Where the fair stands, for whoever is beside it while it is closed. */
	private readonly field = EVERY.find(({ name }) => name === FAIR)!.at!;
	/** One comes from somewhere else, so the fair opens for one. Whoever is there already has the
	 * season they chose, or the one their link asked for. */
	private comes: boolean;
	/** One has been high above and has not come down yet. */
	private lands = false;
	/** For how many looks somebody has been where something is missing. */
	private stayed = 0;
	/** Where one was at the last look. */
	private last?: At;
	/** What is not there now and comes by itself to whoever goes there. */
	private readonly streams: ReadonlySet<PartName>;

	constructor(
		private readonly stay: Stay,
		private readonly world: World,
		private readonly home: At,
		city: City,
		/** How much is still bound to the place where the page opened (engine/stream/budget.ts). With
		 * nothing left and every place coming by itself no page is ever opened anew, and nothing is
		 * ever offered to be loaded: there is nothing that is missing. */
		private readonly bound = BOUND.length
	) {
		this.comes = far(home, this.field) >= NEAR;
		// Whoever built the city knows best what it lacks, and what of it comes by itself.
		const { left: lacks, comes } = city.kit ?? {};
		this.streams = comes ?? new Set();
		const left = lacks && new Set([...lacks].filter((name) => !comes?.has(name)));
		this.left = left
			? EVERY.filter((it) => left.has(it.name) && (it.at || it.along))
			: missing(EVERY, home, this.rung);
		const here = new Set(needed(EVERY, home, this.rung).map(({ name }) => name));
		this.without = left ?? new Set(EVERY.map(({ name }) => name).filter((name) => !here.has(name)));
		this.button.onclick = () => {
			if (this.offered) this.opens(this.offered.at);
			else if (this.bare) {
				this.leaves = false;
				this.follows(this.bare);
			} else this.fair?.opens();
		};
	}

	private get rung(): Rung | undefined {
		return this.stay.rung;
	}

	/** Whether a place in the menu has what it is known for: here, or on a page opened there. */
	offers(part?: PartName): boolean {
		const lost = this.left.find(({ name }) => name === part);
		return !lost || !!this.gives(lost);
	}

	/** To one of the places in the menu, or to where a wish comes true. False if it lies in this city:
	 * then one simply goes. */
	to(place: At, view: Partial<View>, wish = ''): boolean {
		const { rung } = this;
		if (!rung) return false;
		if (!isFar(this.home, place, rung, this.bound) && !nearby(this.left, place, rung, THERE))
			return false;
		this.stay.travels(arrival(place, this.world, view), wish);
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
		if (this.missed(wish) || this.where(wish)) return true;
		return has && !this.without.has(PART_OF[wish]);
	}

	/** Where a wish comes true once its place stands, which it does for whoever goes there. */
	where(wish: Wanted): Place | undefined {
		const name = PART_OF[wish];
		const part = EVERY.find((it) => it.name === name && (it.at || it.along));
		return part && this.streams.has(part.name) ? nearest(part, this.home) : undefined;
	}

	/** Whether the page has to be opened anew for it. */
	awaits(wish: Wanted): boolean {
		return !!this.missed(wish);
	}

	/** The missing part a wish needs, if this small city would have it there. */
	private missed(wish: Wanted): Stood | undefined {
		const name = PART_OF[wish];
		const part = this.left.find((it) => it.name === name);
		if (part) return this.gives(part);
		return name === CENTRE.name && this.without.has(name) ? this.gives(CENTRE) : undefined;
	}

	/** A missing part, if a page opened beside it would have it. */
	private gives(part: Stood): Stood | undefined {
		const { rung } = this;
		const [x, z] = nearest(part, this.home);
		return rung && needed([part], { x, z }, rung)[0];
	}

	/** Offers what one is beside; to be asked twice a second. From high above everything is near.
	 * Whoever comes down from there on something that is missing, or stays over it or in it, has
	 * asked for it already; whoever is not `free`, in a tram, a boat or a game, stays there. */
	show(eye: Eye, free = true): void {
		const { rung } = this;
		const low = eye.zoom < WHOLE;
		const found = rung && low ? nearby(this.left, eye, rung) : undefined;
		const bare = low && isFar(this.home, eye, rung, this.bound);
		const fair = !found && !bare && low && far(eye, this.field) < NEAR && this.fair?.closed();
		this.offered = found;
		this.bare = bare ? eye : undefined;
		const lacks = bare || (!!found && far(eye, found.at) < THERE);
		if (far(eye, this.field) >= NEAR) this.comes = true;
		const down = eye.zoom <= OVER;
		const stops = down || (!!this.last && far(eye, [this.last.x, this.last.z]) < STILL);
		this.last = { x: eye.x, z: eye.z };
		const stays = free && low && stops && (lacks || this.isGuest(eye));
		this.stayed = stays ? this.stayed + 1 : 0;
		const name = found ? (CALLED[found.name] ?? found.name) : bare ? AROUND : '';
		const says = name ? `${stays ? LOADING : LOADS} ${name}` : fair ? FAIR_OPENS : '';
		this.button.hidden = !says;
		if (says && says !== this.button.textContent) this.button.textContent = says;
		this.moves(eye, { down, lacks, missing: !!found || bare });
	}

	/** The city comes along with whoever has landed or stayed. */
	private moves(eye: Eye, on: { down: boolean; lacks: boolean; missing: boolean }): void {
		const lands = this.lands && on.down;
		if (eye.zoom >= HIGH) this.lands = true;
		else if (on.down) this.lands = false;
		if (lands && on.missing) this.follows({ ...eye, zoom: OVER });
		else if (lands || this.stayed > (on.down ? STAYS : HOVERS)) {
			if (on.lacks) this.follows(eye);
			else this.greets(eye);
		}
	}

	/** Whether somebody has come to a meadow on which the fair is closed. */
	private isGuest(eye: At): boolean {
		return this.comes && far(eye, this.field) < MEADOW && !!this.fair?.closed();
	}

	/** Opens the fair for whoever comes to it, once: after that the season is theirs again. */
	private greets(eye: At): void {
		if (!this.isGuest(eye)) return;
		this.comes = false;
		this.fair!.opens();
	}

	/** The page opens anew around where one is, and one sees what one saw. Once: it takes a moment. */
	private follows({ x, z, zoom, yaw = 0, tilt = 0 }: Eye): void {
		if (this.leaves) return;
		this.leaves = true;
		this.greets({ x, z });
		this.stay.travels(arrival({ x, z }, this.world, { yaw, tilt, zoom }));
	}

	private opens([x, z]: Place, wish = ''): void {
		this.greets({ x, z });
		this.stay.travels(arrival({ x, z }, this.world), wish);
	}
}
