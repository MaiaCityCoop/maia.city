// Puts the mapped furniture where it stands and turns it the way somebody would have bolted it
// down: benches with their back to the wall, post boxes to the passer-by, racks along the kerb.
import { type Thing, type ThingKind, thing } from '../catalog';
import type { Floor } from '../floor';
import { chance, chanceAt, pick } from '../random';
import type { Signal } from '../signals';
import type { Spot, Street } from '../streets';
import { PILLARS } from '../survey';

export type Seat = {
	x: number;
	z: number;
	y: number;
	heading: number;
	doing: string;
	scene: 'square' | 'table' | 'market';
};
export type Plan = { things: Thing[]; seats: Seat[] };

export const headingOf = (dx: number, dz: number) => Math.atan2(dx, -dz);
/** The unit vector a heading looks along, and the one to its right. */
export const along = (heading: number) => [Math.sin(heading), -Math.cos(heading)] as const;
export const rightOf = (heading: number) => [Math.cos(heading), Math.sin(heading)] as const;

/** The plan is half a metre coarse, so nothing is put right beside a wall or on the kerb's edge. */
const clear = (floor: Floor, x: number, z: number) =>
	floor.room(x, z, 0.5, (a, b) => !floor.wall(a, b) && !floor.driven(a, b));

/** The nearest place a thing can stand: the map's point may be a metre off, in a wall or a lane. */
export function footing(
	floor: Floor,
	x: number,
	z: number,
	r: number,
	most = 8
): [number, number] | null {
	if (floor.room(x, z, r) && clear(floor, x, z)) return [x, z];
	for (let d = 0.5; d <= most; d += 0.5)
		for (let k = 0; k < 16; k++) {
			const [px, pz] = [x + Math.cos((k / 8) * Math.PI) * d, z + Math.sin((k / 8) * Math.PI) * d];
			if (floor.room(px, pz, r) && clear(floor, px, pz)) return [px, pz];
		}
	return null;
}

/** The way something on a pavement looks: away from the wall behind it, else over the open side. */
export function outlook(floor: Floor, x: number, z: number): number {
	const wall = floor.toward(x, z, 4.5, floor.wall);
	const kerb = floor.toward(x, z, 4, floor.driven);
	if (wall && (!kerb || wall.far <= kerb.far)) return headingOf(-wall.x, -wall.z);
	if (kerb) return headingOf(-kerb.x, -kerb.z);
	const green = floor.toward(x, z, 5, (px, pz) => !floor.walkable(px, pz));
	if (green) return headingOf(-green.x, -green.z);
	// In the open the nearest house within sight gives the direction, as paving does.
	const far = floor.toward(x, z, 30, floor.wall);
	return far ? headingOf(-far.x, -far.z) : 0;
}

const PLAIN: Partial<Record<Spot['kind'], ThingKind>> = {
	bin: 'bin',
	bollard: 'bollard',
	postbox: 'postbox',
	info: 'info'
};
const BIKES = [
	0x1b1c1e, 0x23262a, 0x7a1f1f, 0x1f3f6e, 0x9aa0a4, 0x2c5a44, 0xd8d5cc, 0x3b3b3d, 0xb5642a
];

export function placeSpots(spots: Spot[], floor: Floor): Plan {
	const plan: Plan = { things: [], seats: [] };
	const pillars = new Set<string>();
	for (let i = 0; i < PILLARS.length; i += 2) pillars.add(`${PILLARS[i]},${PILLARS[i + 1]}`);
	for (const s of spots) {
		const kind = PLAIN[s.kind];
		if (s.kind === 'hydrant') hydrant(plan, floor, s, pillars);
		else if (s.kind === 'bench') bench(plan, floor, s);
		else if (s.kind === 'bikerack') rack(plan, floor, s);
		else if (kind) {
			const at = footing(floor, s.x, s.z, 0.3);
			if (!at) continue;
			floor.take(...at, 0.5);
			const column =
				kind === 'info' && chanceAt(s.x, s.z) < 0.24 && floor.room(...at, 2.5, floor.walkable);
			plan.things.push(
				thing(column ? 'column' : kind, ...at, {
					heading: outlook(floor, ...at),
					extra: chanceAt(s.x, s.z, 2)
				})
			);
			if (column) floor.take(...at, 1.2);
		}
	}
	return plan;
}

function hydrant(plan: Plan, floor: Floor, s: Spot, pillars: Set<string>): void {
	const stands = pillars.has(`${Math.round(s.x * 100)},${Math.round(s.z * 100)}`);
	if (!stands) {
		plan.things.push(thing('lid', s.x, s.z, { heading: chanceAt(s.x, s.z) * 6 }));
		return;
	}
	const at = footing(floor, s.x, s.z, 0.3);
	if (!at) return;
	floor.take(...at, 0.5);
	plan.things.push(thing('hydrant', ...at, { heading: outlook(floor, ...at) }));
}

function bench(plan: Plan, floor: Floor, s: Spot): void {
	const at = floor.room(
		s.x,
		s.z,
		0.5,
		(x, z) => !floor.wall(x, z) && !floor.driven(x, z) && !floor.taken(x, z)
	)
		? ([s.x, s.z] as [number, number])
		: footing(floor, s.x, s.z, 0.5);
	if (!at) return;
	const heading = outlook(floor, ...at);
	floor.take(...at, 1);
	plan.things.push(thing('bench', ...at, { heading }));
	const [rx, rz] = rightOf(heading);
	const [fx, fz] = along(heading);
	const seed = Math.round(chanceAt(...at) * 1e6);
	for (let k = 0; k < 3; k++) {
		if (chance(seed, k) > 0.62) continue;
		const across = (k - 1) * 0.58;
		plan.seats.push({
			x: at[0] + rx * across - fx * 0.06,
			z: at[1] + rz * across - fz * 0.06,
			y: 0,
			heading: heading + (chance(seed, k + 9) - 0.5) * 0.4,
			doing: chance(seed, k + 5) < 0.35 ? 'rest' : 'sit',
			scene: 'square'
		});
	}
}

/** Three to six hoops across the kerb's line, most with a bicycle on either side. */
function rack(plan: Plan, floor: Floor, s: Spot): void {
	const at = footing(floor, s.x, s.z, 0.5);
	if (!at) return;
	const heading = outlook(floor, ...at);
	const [rx, rz] = rightOf(heading);
	const seed = Math.round(chanceAt(...at) * 1e6);
	const count = 3 + Math.floor(chance(seed) * 5);
	const pole = (x: number, z: number) => floor.walkable(x, z) && !floor.taken(x, z);
	const spots: [number, number][] = [];
	for (const side of [1, -1])
		for (let i = side > 0 ? 0 : 1; i < count; i++) {
			const [x, z] = [at[0] + rx * i * 0.85 * side, at[1] + rz * i * 0.85 * side];
			if (spots.length >= count || !floor.room(x, z, 0.75, pole)) break;
			spots.push([x, z]);
		}
	spots.forEach(([x, z], i) => {
		plan.things.push(thing('hoop', x, z, { heading }));
		for (const side of [-1, 1]) {
			const r = chance(seed, i * 4 + side + 20);
			if (r > 0.72) continue;
			plan.things.push(
				thing('bike', x + rx * side * 0.16, z + rz * side * 0.16, {
					heading:
						heading + (r < 0.36 ? Math.PI : 0) + (chance(seed, i * 4 + side + 60) - 0.5) * 0.16,
					tint: pick(BIKES, chance(seed, i * 4 + side + 40))
				})
			);
		}
	});
	for (const [x, z] of spots) floor.take(x, z, 0.9);
}

/** A post at the right-hand kerb for each mapped light, a tall one with an arm on wide roads. */
export function placeSignals(signals: Signal[], floor: Floor): Thing[] {
	return signals.flatMap((s) => {
		const [rx, rz] = [-s.dz, s.dx];
		const open = (x: number, z: number) => !floor.wall(x, z) && !floor.driven(x, z);
		const closed = (x: number, z: number) => !open(x, z);
		const [right, left] = [1, -1].map((way) =>
			floor.march(s.x, s.z, rx * way, rz * way, 27, closed)
		) as [number, number];
		// The right-hand kerb; the left one only when it is a good deal nearer.
		const side = right <= left + 5 ? 1 : -1;
		const kerb = side > 0 ? right : -left;
		// A step back from the edge, unless the strip between two roads is too narrow for it. A
		// light mapped in the middle of a junction goes to the corner next to it.
		const at = [0.35, 0.1, 0]
			.map((back): [number, number] => [
				s.x + rx * (kerb + back * side),
				s.z + rz * (kerb + back * side)
			])
			.find(([x, z]) => open(x, z));
		const [x, z] = at ?? footing(floor, s.x, s.z, 0.3, 22) ?? [s.x, s.z];
		floor.take(x, z, 0.5);
		const wide = at !== undefined && side > 0 && s.width > 8.6 && kerb > 2.5;
		// Turn and whether it is alone in the whole part, the shift in the rest.
		const extra = s.turn * 1000 + (s.alone ? 2000 : 0) + s.shift;
		return [thing(wide ? 'signalArm' : 'signal', x, z, { heading: headingOf(s.dx, s.dz), extra })];
	});
}

/** Shelters and signs beside the mapped stops: on the pavement next to where the doors open. */
export function placeStops(spots: Spot[], floor: Floor): Plan {
	const plan: Plan = { things: [], seats: [] };
	const done: [number, number][] = [];
	for (const s of spots) {
		if (s.kind !== 'stop' || done.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 16)) continue;
		const kerb = floor.toward(s.x, s.z, 12, floor.walkable);
		if (!kerb) continue;
		const [x, z] = [s.x + kerb.x * (kerb.far + 0.9), s.z + kerb.z * (kerb.far + 0.9)];
		done.push([s.x, s.z]);
		const heading = headingOf(-kerb.x, -kerb.z);
		const post = footing(floor, x, z, 0.3);
		if (!post) continue;
		floor.take(...post, 0.5);
		plan.things.push(thing('signH', ...post, { heading: heading + Math.PI / 2 }));
		const [rx, rz] = rightOf(heading);
		for (const [side, back] of [
			[5, 1.2],
			[-5, 1.2],
			[8, 1.2],
			[5, 2.2],
			[-5, 2.2]
		] as const) {
			const [cx, cz] = [x + rx * side + kerb.x * back, z + rz * side + kerb.z * back];
			const fits = [-1.9, 0, 1.9].every((o) => floor.room(cx + rx * o, cz + rz * o, 0.8));
			if (!fits) continue;
			plan.things.push(thing('shelter', cx, cz, { heading, extra: chanceAt(cx, cz) }));
			for (const o of [-1.7, 0, 1.7]) floor.take(cx + rx * o, cz + rz * o, 0.9);
			waiting(plan, floor, cx, cz, heading);
			break;
		}
	}
	return plan;
}

/** A few people who wait, looking for the tram. */
function waiting(plan: Plan, floor: Floor, x: number, z: number, heading: number): void {
	const [rx, rz] = rightOf(heading);
	const [fx, fz] = along(heading);
	const seed = Math.round(chanceAt(x, z) * 1e6);
	for (let i = 0; i < 7; i++) {
		const across = (chance(seed, i) - 0.5) * 9;
		const ahead = 0.9 + chance(seed, i + 20) * 1.2;
		const [px, pz] = [x + rx * across + fx * ahead, z + rz * across + fz * ahead];
		if (!floor.room(px, pz, 0.3)) continue;
		floor.take(px, pz, 0.4);
		const turn = heading + (chance(seed, i + 40) < 0.7 ? -1.1 : 0.3) + (chance(seed, i + 50) - 0.5);
		plan.seats.push({ x: px, z: pz, y: 0, heading: turn, doing: 'stand', scene: 'square' });
	}
	for (const across of [-1.1, -0.5, 0.2])
		if (chance(seed, 60 + across * 10) < 0.6)
			plan.seats.push({
				x: x + rx * across - fx * 0.42,
				z: z + rz * across - fz * 0.42,
				y: 0,
				heading,
				doing: 'sit',
				scene: 'square'
			});
}

/** Names of the stations under the centre, S for the suburban line, U for the underground. */
const STATIONS: readonly (readonly [number, number, 'U' | 'S' | 'US'])[] = [
	[-8, 29, 'US'],
	[51, -107, 'U'],
	[-735, -232, 'US'],
	[-631, -326, 'U'],
	[568, 354, 'S'],
	[-630, 435, 'U'],
	[61, -597, 'U'],
	[189, -661, 'U'],
	[-104, 886, 'U'],
	[-915, -846, 'U'],
	[924, -251, 'U']
];

/** The signs stand at the top of the stairs nearest to each station. */
export function placeStations(streets: Street[], floor: Floor): Thing[] {
	const stairs = streets.filter((s) => s.kind === 'steps').map((s) => s.line[0]!);
	return STATIONS.flatMap(([x, z, what]) => {
		const near = stairs
			.map((p) => ({ p, far: Math.hypot(p[0] - x, p[1] - z) }))
			.filter((s) => s.far < 110)
			.sort((a, b) => a.far - b.far);
		const chosen: [number, number][] = [];
		for (const { p } of near)
			if (chosen.length < 4 && chosen.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 25))
				chosen.push(p);
		if (!chosen.length) chosen.push([x, z]);
		return chosen.flatMap((p) => {
			const at = footing(floor, p[0], p[1], 0.4);
			if (!at) return [];
			const heading = outlook(floor, ...at);
			floor.take(...at, 0.6);
			const [rx, rz] = rightOf(heading);
			return [...what].flatMap((letter, i) => {
				const [x, z] = [at[0] + rx * i * 0.95, at[1] + rz * i * 0.95];
				if (!floor.walkable(x, z)) return [];
				return [thing(letter === 'U' ? 'signU' : 'signS', x, z, { heading })];
			});
		});
	});
}
