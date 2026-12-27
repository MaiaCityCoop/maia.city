// Who sits on the hill: small groups on the slopes that look at the towers and at the evening sun,
// a few on the temple's own steps, others spread over the big meadow below. Nobody on a path.
import type { Pt } from '../../../city/geo';
import { type Person, someone } from '../../people/crowd';
import { chance } from '../../people/random';
import { HILL, hillAt } from '../../riverside/hill';
import { STEPS } from '../../riverside/houses/monopteros';
import { MOVE, SUNK } from '../moves';
import { toClimb } from '../site';

/** Everyone of the hill comes from this number on, so nobody has a twin in the city. */
const SEED = 7_400_000;
const GROUPS = 74;

export type Rug = { x: number; z: number; turn: number; seed: number; rank: number };

/** Which way the ground falls at a place, and how steeply. */
export function fall(x: number, z: number): { dx: number; dz: number; steep: number } {
	const [gx, gz] = [
		hillAt(x + 0.5, z) - hillAt(x - 0.5, z),
		hillAt(x, z + 0.5) - hillAt(x, z - 0.5)
	];
	const steep = Math.hypot(gx, gz);
	return { dx: steep ? -gx / steep : -1, dz: steep ? -gz / steep : 0, steep };
}
const towards = (dx: number, dz: number) => Math.atan2(dx, -dz);

/** From south over west to north-west, thickest where the towers stand over the trees. */
function spots(): Pt[] {
	const out: Pt[] = [];
	for (let n = 0; out.length < GROUPS && n < 900; n++) {
		const seed = SEED + n * 7;
		const turn = Math.PI * (0.5 + 0.75 * chance(seed, 1));
		const far = 11.5 + 62 * chance(seed, 2) ** 1.25;
		const [x, z] = [HILL.at[0] + Math.cos(turn) * far, HILL.at[1] + Math.sin(turn) * far];
		if (toClimb(x, z) < 1.4) continue;
		if (out.some((o) => Math.hypot(o[0] - x, o[1] - z) < 3.2)) continue;
		out.push([x, z]);
	}
	return out;
}

/**
 * How somebody sits and how far they turn away from the fall of the ground. On a slope a third
 * have their feet on the grass before them, others stretch out downhill; whoever has the arms
 * round the knees or lies down does it across the slope, where the ground is level under them.
 */
function manner(
	luck: number,
	{ steep, side, alone }: { steep: number; side: number; alone: boolean }
): { doing: string; turn: number } {
	const inwards = side > 0 ? -1 : 1;
	if (steep <= 0.16)
		return {
			doing: luck < 0.42 ? MOVE.knees : luck < 0.78 ? MOVE.lounge : MOVE.lie,
			turn: inwards * Math.min(Math.abs(side), 1) * 0.5
		};
	// Where it is steepest nobody can stretch out without sliding.
	if (luck < 0.34 || (steep > 0.5 && luck < 0.55)) return { doing: MOVE.slope, turn: 0 };
	if (luck < 0.68) return { doing: MOVE.lean, turn: 0 };
	const across = inwards * (Math.PI / 2 - 0.2 * luck);
	// A body across the slope takes the room of three, so in company nobody lies down there.
	if (luck < 0.86 || steep > 0.45 || !alone) return { doing: MOVE.knees, turn: across };
	return { doing: MOVE.lie, turn: across };
}

function group([x, z]: Pt, n: number): { people: Person[]; rug: Rug | null } {
	const seed = SEED + 20_000 + n * 16;
	const { dx, dz, steep } = fall(x, z);
	const west = -Math.PI * 0.62;
	const base = steep > 0.1 ? towards(dx, dz) : west + (chance(seed, 3) - 0.5) * 1.6;
	const size = 1 + Math.floor(chance(seed, 4) ** 0.8 * 4.4);
	const rank = chance(seed, 5);
	// Couples sit close, friends leave room for a bottle, and nobody measures it.
	const gaps = Array.from({ length: size }, (_, k) => 0.45 + 0.65 * chance(seed + k, 10));
	const long = gaps.slice(1).reduce((sum, gap) => sum + gap, 0);
	const people: Person[] = [];
	let along = 0;
	for (let k = 0; k < size; k++) {
		const own = seed + k;
		// Side by side along the slope, a little before or behind each other.
		if (k) along += gaps[k]!;
		const [side, ahead] = [along - long / 2, (chance(own, 6) - 0.5) * 0.9];
		const { doing, turn } = manner(chance(own, 8), { steep, side, alone: size === 1 });
		// Legs that lie across the slope need the place of a second one.
		if (Math.abs(turn) > 1) along += 0.35;
		const heading = base + turn + (chance(own, 7) - 0.5) * 0.6;
		const [px, pz] = [
			x + Math.cos(base) * side + Math.sin(base) * ahead,
			z + Math.sin(base) * side - Math.cos(base) * ahead
		];
		if (toClimb(px, pz) < 0.5) continue;
		people.push(
			someone(own, {
				...{ x: px, z: pz, y: -SUNK, heading, rank: Math.min(rank + k * 0.01, 0.99) },
				...{ doing, place: 'park', seated: true }
			})
		);
	}
	const rug = chance(seed, 9) < 0.5 && steep < 0.3 && size > 1;
	return { people, rug: rug ? { x, z, turn: base, seed, rank } : null };
}

/** On the temple's round steps, their feet on the next. */
function onSteps(): Person[] {
	const { floor, edge, rise, tread } = STEPS;
	return Array.from({ length: 16 }, (_, n) => {
		const seed = SEED + 40_000 + n;
		const a = Math.PI * (0.55 + 0.066 * n + chance(seed, 1) * 0.024);
		const down = 1 + (chance(seed, 4) < 0.45 ? 1 : 0);
		const r = edge + tread * (down - 0.55);
		return someone(seed, {
			...{ x: HILL.at[0] + Math.cos(a) * r, z: HILL.at[1] + Math.sin(a) * r },
			...{ y: floor - down * rise - SUNK, rank: chance(seed, 2) },
			heading: a + Math.PI / 2 + (chance(seed, 6) - 0.5) * 0.9,
			...{ doing: MOVE.slope, place: 'park', seated: true },
			...{ arms: chance(seed, 7) < 0.2 ? 'phone' : '' }
		});
	});
}

/** A few who stand between the columns and before them, and look. */
function standing(): Person[] {
	return (
		[
			[0.72, 7.6, 0, 'photo'],
			[0.95, 4.7, STEPS.floor, 'folded'],
			[1.02, 7.2, 0, ''],
			[0.66, 3.9, STEPS.floor, ''],
			[0.685, 3.9, STEPS.floor, 'phone']
		] as const
	).map(([turn, r, y, arms], n) => {
		const a = Math.PI * turn;
		return someone(SEED + 41_000 + n, {
			...{ x: HILL.at[0] + Math.cos(a) * r, z: HILL.at[1] + Math.sin(a) * r },
			...{ y, heading: a + Math.PI / 2, rank: 0.2 * n },
			...{ doing: 'stand', arms, place: 'park' }
		});
	});
}

export function onTheHill(): { people: Person[]; rugs: Rug[] } {
	const groups = spots().map(group);
	return {
		people: [...groups.flatMap((g) => g.people), ...onSteps(), ...standing()],
		rugs: groups.flatMap((g) => (g.rug ? [g.rug] : []))
	};
}

/** How many of them are there: a warm evening fills the hill, rain empties it. */
export function hillNow(air: { hour: number; season: string; rain: number; wet: number }): number {
	const day: readonly (readonly [number, number])[] = [
		[0, 0.12],
		[2, 0],
		[8, 0],
		[11, 0.3],
		[14, 0.62],
		[17, 0.9],
		[19.5, 1],
		[21.5, 0.9],
		[23, 0.35],
		[24, 0.12]
	];
	let share = 0;
	for (let i = 1; i < day.length; i++) {
		const [a, b] = [day[i - 1]!, day[i]!];
		if (air.hour >= a[0] && air.hour <= b[0])
			share = a[1] + ((b[1] - a[1]) * (air.hour - a[0])) / (b[0] - a[0]);
	}
	const mild = { summer: 1, spring: 0.7, autumn: 0.42 }[air.season] ?? 0;
	return share * mild * (1 - Math.min(air.rain * 2.5 + air.wet * 0.7, 1));
}
