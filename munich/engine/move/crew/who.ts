// Who sits, stands and drives: every place in a vehicle has its own row of people. One gets on,
// stays for some stops and gets off again, and which one it is follows from the vehicle, the place
// and the number of the stop. Trams and buses (fellows.ts) and trains (under/folk/riders.ts) fill
// their places here.
import { type Person, someone } from '../../people/crowd';
import { stanceOf } from '../../people/motion/clips';
import { chance } from '../../people/random';
import { lookOf } from '../../people/wardrobe';
import { hasBag, lifted, type Soul, type Stand } from './index';
import { middleOf } from './aside';
import { ARMS, DOES, palmAtPole } from './poses';

export type Fellow = Soul & {
	/** True for whoever is at the wheel: they stay, and nobody counts them as company. */
	drives: boolean;
	/** Which of the cabin's places (placesIn) they have, and which seat of its list, or -1. */
	place: number;
	seat: number;
	/** Metres to the left and ahead of the body's middle, and where they look: clockwise. */
	left: number;
	ahead: number;
	turn: number;
	stands: boolean;
	/** Metres to the left the body is off the middle of its seat, to leave a neighbour room. */
	aside?: number;
	/** Their own floor, where it is higher than the cabin's. */
	up?: number;
	/** Metres their feet are off it, because their legs are too short for the seat. */
	lift: number;
	/** For a child on somebody's lap: the place of whoever holds it. */
	lap?: number;
	/** A dog's person, by the place. */
	with?: number;
};

/** The most places in one body: it bounds what a full tram costs. */
export const MOST = 28;

export type Spot = {
	how: 'window' | 'beside' | 'stands' | 'pole' | 'thing' | 'along' | 'driver';
	seat: number;
	left: number;
	ahead: number;
	/** Radians clockwise from ahead. */
	turn: number;
	/** Its floor, where it is not that of the cabin. */
	up?: number;
	/** For a pole: which hand is on it. */
	right?: boolean;
	/** For the seat beside a window, and for a dog or a child: the place of who has the window. */
	of?: number;
	/** For a thing that stands in the way: metres to keep from it. */
	room?: number;
};

/** Shoulders and knees need this much around them. */
const APART = 0.62;
/** From the hips of whoever sits to one who stands behind the back of their seat. */
const BACK = 0.5;
const WALL = 0.27;

/** Radians on the compass of the people's code (0 looks to the back) for a turn from ahead. */
export const headingOf = (turn: number): number => Math.PI + turn;

/** Where the feet of somebody are whose hand holds a pole. */
export function atPole(
	pole: { left: number; ahead: number },
	turn: number,
	right: boolean,
	scale = 1
) {
	const palm = palmAtPole(right);
	const [c, s] = [Math.cos(headingOf(turn)), Math.sin(headingOf(turn))];
	return {
		left: pole.left - (c * palm.x - s * palm.z) * scale,
		ahead: pole.ahead - (s * palm.x + c * palm.z) * scale
	};
}

/** Stands with a hand on a pole wherever there is room for it, looking out or along the car. */
export function holding(
	{ half, back, front }: { half: number; back: number; front: number },
	poles: readonly { left: number; ahead: number }[],
	taken: Spot[]
): Spot[] {
	const free = (p: { left: number; ahead: number }, own: object) =>
		Math.abs(p.left) < half - WALL &&
		p.ahead > back + WALL &&
		p.ahead < front - WALL &&
		taken.every((t) => {
			// Whoever sits has their knees before them.
			const knees = t.how === 'window' || t.how === 'beside' ? 0.22 : 0;
			const off = (ahead: number) => Math.hypot(t.left - p.left, ahead - p.ahead);
			if (knees && off(t.ahead) < BACK) return false;
			return off(t.ahead + knees * Math.cos(t.turn)) > (t.room ?? APART);
		}) &&
		poles.every((q) => q === own || Math.hypot(q.left - p.left, q.ahead - p.ahead) > 0.24);
	const out: Spot[] = [];
	const middle = middleOf(taken, half);
	poles.forEach((pole, i) => {
		// Beside the way through the car, if there is room, and in it if there is none.
		for (let k = 0; k < 48; k++) {
			const right = (i + k) % 2 === 0;
			const turn = ((k * 5 + i * 7) % 24) * (Math.PI / 12);
			const at = atPole(pole, turn, right);
			// Not with the back in the open door, and not in the middle of the way.
			if (!free(at, pole) || Math.abs(at.left - middle) < (k < 24 ? 0.4 : 0.16)) continue;
			const spot: Spot = { how: 'pole', seat: -1, ...pole, turn, right };
			taken.push({ ...spot, ...at });
			out.push(spot);
			return;
		}
	});
	return out;
}

/** How likely a place is taken, as a share of how full the vehicle is. */
const LIKED = {
	window: 1,
	beside: 0.62,
	stands: 0.6,
	pole: 0.7,
	thing: 0,
	along: 0,
	driver: 0
} as const;
/** The share of people who get off at any one stop. */
const LEAVES = 0.2;

/** At which stop the one got on who has a place now, or -1 when nobody has it. */
export function boardedAt(seed: number, full: number, leg: number): number {
	const some = (k: number, n: number) => chance(seed * 97 + k * 31, n);
	let on = some(0, 1) < full ? 0 : -1;
	// In the long run as many get on as get off, or it would fill up or run empty.
	const comes = (LEAVES * full) / Math.max(1 - full, 0.2);
	for (let k = 1; k <= leg; k++) {
		if (on >= 0) {
			if (some(k, 2) < LEAVES) on = -1;
		} else if (some(k, 3) < comes) on = k;
	}
	return on;
}

/** What somebody does with their time and their hands. */
function busy(spot: Spot, seed: number): Pick<Soul, 'does' | 'rightArm' | 'leftArm'> {
	const at = chance(seed, 71);
	const free = { rightArm: -1, leftArm: -1 };
	if (spot.how === 'driver') return { does: DOES.sit, rightArm: ARMS.wheel, leftArm: ARMS.wheel };
	if (spot.how === 'pole') {
		const own = spot.right ? { rightArm: ARMS.pole } : { leftArm: ARMS.pole };
		// A phone is always in the right hand; its reader looks down at it.
		const phone = !spot.right && at < 0.45 ? { rightArm: ARMS.phone } : {};
		return { does: DOES.stand, ...free, ...own, ...phone };
	}
	if (spot.how === 'stands') {
		// On one leg or the other, each in their own way.
		const own = stanceOf('stand', seed);
		// In the place of one of the ways to stand there is a dog in this table.
		const stands = { does: own === DOES.dog ? DOES.stand : own, ...free };
		if (at < 0.4) return { ...stands, rightArm: ARMS.phone };
		return at < 0.6 ? { ...stands, rightArm: ARMS.folded, leftArm: ARMS.folded } : stands;
	}
	if (at < 0.36) return { does: DOES.sit, ...free, rightArm: ARMS.phone };
	if (at < 0.46) return { does: DOES.reads, ...free };
	if (at < 0.7 && spot.how === 'window') {
		// The left hand is at the window of whoever sits on the left and looks ahead.
		const out = spot.left * Math.cos(spot.turn) > 0;
		return { does: out ? DOES.left : DOES.right, rightArm: ARMS.lap, leftArm: ARMS.lap };
	}
	return { does: DOES.sit, rightArm: ARMS.lap, leftArm: at < 0.85 ? ARMS.lap : -1 };
}

/** The one who got on at stop `on` and took this place. */
function fellow(place: number, spot: Spot, seed: number, on: number): Fellow {
	const own = 400_000 + seed * 64 + on * 7919;
	const stands = spot.how === 'stands' || spot.how === 'pole';
	const child = spot.how === 'beside' && chance(own, 72) < 0.16;
	const doing = busy(spot, own);
	const bag = doing.rightArm === ARMS.lap && doing.leftArm === ARMS.lap;
	const person: Person = someone(own, {
		...{ kind: child ? 'child' : 'adult', seated: !stands, rank: chance(own, 73) },
		...{ doing: stands ? 'stand' : 'sit', arms: doing.rightArm === ARMS.phone ? 'phone' : '' }
	});
	// Hands that hold a bag which is not there hang in the air.
	if (!bag || !hasBag(person))
		for (const arm of ['rightArm', 'leftArm'] as const)
			if (doing[arm] === ARMS.lap) doing[arm] = -1;
	const drives = spot.how === 'driver';
	const turn =
		spot.turn + (chance(own, 74) - 0.5) * (drives ? 0 : spot.how === 'stands' ? 0.7 : 0.1);
	const { scale } = lookOf(person, 'summer');
	const at =
		spot.how === 'pole'
			? atPole(spot, spot.turn, !!spot.right, scale)
			: // Backs lean against the backs of seats.
				{ left: spot.left, ahead: spot.ahead - (stands ? 0 : 0.03 * Math.cos(spot.turn)) };
	return {
		...{ person, ...doing, place, seat: spot.seat, stands, drives, up: spot.up, ...at },
		turn: spot.how === 'pole' ? spot.turn : turn,
		lift: drives ? 0 : lifted(scale, !stands)
	};
}

/** The share of those who sit where there is room for it with a dog, and with a small child. */
const DOGS = 0.16;
const CHILDREN = 0.13;

const tall = (p: Person) => lookOf(p, 'summer').scale;
/** The smallest of some who could come along, or the first one who is small enough. */
function smallest({ seed, rank }: Person, how: Partial<Person>, enough = 0): Person {
	let least: Person | undefined;
	for (let n = 5; n < (enough ? 40 : 10); n++) {
		const one = someone(seed + n, { ...how, rank });
		if (!least || tall(one) < tall(least)) least = one;
		if (tall(least) < enough) break;
	}
	return least!;
}
/** A dog of this size and no bigger one lies under a seat. */
const UNDER = 0.72;

/** A small dog lies under the seats of whoever it belongs to and looks into the aisle. */
function dogOf(owner: Fellow, place: number): Fellow {
	const { left, ahead, turn, up } = owner;
	const person = smallest(owner.person, { kind: 'dog' }, UNDER);
	const at = { left: left - Math.sign(left) * 0.2, ahead: ahead + 0.07 * Math.cos(turn) };
	return {
		...{ person, place, seat: -1, drives: false, stands: true, up, lift: 0, ...at },
		...{ does: DOES.dog, rightArm: -1, leftArm: -1, turn: Math.sign(left) * 1.35 },
		with: owner.place
	};
}

/** A small child on the lap of somebody whose arms are round it. */
function childOf(owner: Fellow, place: number): Fellow {
	const person = smallest(owner.person, { kind: 'child', seated: true });
	const { left, ahead, turn, up, aside } = owner;
	const lap = owner.lift + 0.585 * tall(owner.person);
	const out = left * Math.cos(turn) > 0;
	return {
		...{
			person,
			place,
			seat: -1,
			drives: false,
			stands: false,
			up,
			left,
			aside,
			turn,
			lap: owner.place
		},
		...{ does: out ? DOES.left : DOES.right, rightArm: -1, leftArm: -1 },
		...{ ahead: ahead + 0.22 * Math.cos(turn), lift: lap - 0.45 * tall(person) }
	};
}

/** Room for a dog or a small child with whoever sits in the second row, and in the last one. */
export function along(spots: readonly Spot[]): Spot[] {
	const windows = spots.flatMap(({ how }, i) => (how === 'window' ? [i] : []));
	return [windows[1], windows.at(-1)].flatMap((of) =>
		of === undefined ? [] : [{ ...spots[of]!, how: 'along' as const, seat: -1, of }]
	);
}

/** The height of somebody as a share of a plain body, and the beat of all their movements. */
export const bodyOf = ({ person }: Fellow): { scale: number; beat: number } => ({
	scale: lookOf(person, 'summer').scale,
	beat: Math.fround(chance(person.seed, 30))
});

/** Two who sit side by side and know each other turn to each other. */
function talk(list: (Fellow | null)[], spots: readonly Spot[]): void {
	spots.forEach(({ how, of, left, turn }, i) => {
		const [a, b] = [list[of ?? -1], list[i]];
		if (how !== 'beside' || !a || !b) return;
		const child = b.person.kind === 'child';
		if (!child && chance(a.person.seed + b.person.seed, 75) > 0.38) return;
		// Seen from the one at the window, is the other to the right?
		const right = (spots[of!]!.left - left) * Math.cos(turn) > 0;
		for (const [who, turned] of [
			[a, right],
			[b, !right]
		] as const)
			Object.assign(who, { does: turned ? DOES.right : DOES.left, rightArm: -1, leftArm: -1 });
	});
}

/** Metres from the middle of a window seat to the wall, and how far a neighbour leans out: a
 * little, and more beside somebody broad. */
const TO_WALL = 0.31;
const LEANS = { least: 0.03, broad: 0.5, most: 0.065 } as const;
/** Radians they turn for every metre they lack, and never more than so many. */
const [TURNS, MOST_TURNED] = [3.4, 0.3];
/** Half as wide as somebody is over the arms, with the elbows at the ribs. */
export function halfOf({ person }: Fellow): number {
	const { girth, scale, build } = lookOf(person, 'summer');
	return 0.24 * girth * scale * (1 + 0.024 * Math.max(build?.shoulders ?? 0, 0));
}

/**
 * Two on a pair of seats make room for each other, as everybody does: each moves to their own end
 * of it, and where that is not enough both turn a little the same way, so that one shoulder is
 * before the other and not in it.
 */
function apart(list: (Fellow | null)[], spots: readonly Spot[]): void {
	spots.forEach(({ how, of }, i) => {
		const [a, b] = [list[of ?? -1], list[i]];
		if (how !== 'beside' || !a || !b) return;
		const out = Math.sign(a.left - b.left);
		const wide = halfOf(a) + halfOf(b);
		const lean = Math.min(LEANS.least + LEANS.broad * Math.max(wide - 0.5, 0), LEANS.most);
		a.aside = out * Math.min(Math.max(TO_WALL - halfOf(a), 0), lean);
		b.aside = -out * lean;
		const lacks = wide + 0.02 - Math.abs(a.left + a.aside - b.left - b.aside);
		if (lacks <= 0) return;
		// Towards the aisle, where there is room for knees.
		a.turn += out * Math.cos(a.turn) * Math.min(lacks * TURNS, MOST_TURNED);
		b.turn = a.turn;
	});
}

/**
 * Who has which of these places between stop `leg` - 1 and stop `leg`; null where nobody is. One
 * window seat stays free for whoever comes.
 */
export function fill(
	spots: readonly Spot[],
	seed: number,
	full: number,
	leg: number
): (Fellow | null)[] {
	const windows = spots.flatMap(({ how }, i) => (how === 'window' ? [i] : []));
	const free = windows[Math.floor(chance(seed, 1) * windows.length)];
	const list = spots.map((spot, i): Fellow | null => {
		if (i === free || i >= MOST) return null;
		const own = seed * MOST + i;
		if (spot.how === 'driver') return fellow(i, spot, own, 0);
		const on = boardedAt(own, full * LIKED[spot.how], leg);
		return on < 0 ? null : fellow(i, spot, own, on);
	});
	talk(list, spots);
	apart(list, spots);
	spots.forEach(({ how, of }, i) => {
		const owner = how === 'along' ? list[of!] : null;
		// Whoever comes along gets on and off with them.
		if (owner?.person.kind !== 'adult') return;
		const luck = chance(owner.person.seed, 76);
		if (luck < DOGS) list[i] = dogOf(owner, i);
		else if (luck < DOGS + CHILDREN) {
			const both = { rightArm: ARMS.lap, leftArm: ARMS.lap };
			Object.assign(owner, { does: DOES.sit, ...both, holds: true });
			list[i] = childOf(owner, i);
		}
	});
	return list;
}

/** Where the feet stand, or those that belong to the hips on a seat; `up` is the cabin's floor. */
export const standOf = (f: Fellow, up: number): Stand => ({
	x: f.left + (f.aside ?? 0),
	y: (f.up ?? up) + f.lift,
	z: f.ahead,
	heading: headingOf(f.turn)
});
