// Life that stays: the market and its beer garden, cafes along the sunny walls, people who stand
// and talk, look at their phones or photograph the town hall.
import type { Outline } from '../../../city/outlines';
import { type Thing, thing } from '../catalog';
import type { Floor } from '../floor';
import { chance, chanceAt, pick } from '../random';
import { along, headingOf, type Plan, rightOf, type Seat } from './kerbside';

const PARASOLS = [0xeee7d6, 0xeee7d6, 0xc9b48a, 0x7d2c2a, 0x2f5a46, 0xd9d4c8];
const AWNINGS = [0x2f6b45, 0xa83a32, 0x2c5f8a, 0xc98b2b, 0x6b3a4e, 0x3d6f6a];
const STALL_TRIM = [0xf0ead9, 0xe9e4d4];

/** Centre and size of the Viktualienmarkt, and of the beer garden under its maypole. */
const MARKET = { x: 62, z: 246, r: 88 };
const GARDEN = { x0: 43, z0: 222, x1: 82, z1: 262 };

export function placeMarket(walls: readonly Outline[], floor: Floor): Plan {
	const plan: Plan = { things: [], seats: [] };
	garden(plan, floor);
	for (const { ring, top } of walls) {
		const [x, z] = ring[0]!;
		if (Math.hypot(x - MARKET.x, z - MARKET.z) > MARKET.r || top > 13 || ring.length > 8) continue;
		const colour = chanceAt(x, z);
		for (let i = 0; i < ring.length; i++)
			if (chanceAt(...ring[i]!, 6) < 0.55)
				stall(plan, floor, ring[i]!, ring[(i + 1) % ring.length]!, colour);
	}
	return plan;
}

/** Counters along one wall of a market hut, with someone behind and people in front. */
function stall(
	plan: Plan,
	floor: Floor,
	a: [number, number],
	b: [number, number],
	colour: number
): void {
	const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const count = Math.floor((size - 0.3) / 2.5);
	const [ex, ez] = [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
	for (let i = 0; i < count; i++) {
		const t = size / 2 + (i - (count - 1) / 2) * 2.45;
		const [x, z] = [a[0] + ex * t, a[1] + ez * t];
		const out = floor.free(x + ez * 1, z - ex * 1) ? 1 : -1;
		const [nx, nz] = [ez * out, -ex * out];
		if (!floor.room(x + nx * 1.6, z + nz * 1.6, 1.1) || !floor.free(x + nx * 3, z + nz * 3))
			continue;
		const heading = headingOf(nx, nz);
		plan.things.push(
			thing('counter', x + nx * 0.06, z + nz * 0.06, {
				heading,
				tint: pick(AWNINGS, colour),
				trim: pick(STALL_TRIM, colour * 7 - Math.floor(colour * 7)),
				extra: chanceAt(x, z)
			})
		);
		floor.take(x + nx * 0.8, z + nz * 0.8, 1.2);
		const seed = Math.round(chanceAt(x, z, 3) * 1e6);
		for (let k = 0; k < 3; k++) {
			if (chance(seed, k) > 0.5) continue;
			const across = (k - 1) * 0.75;
			plan.seats.push({
				x: x + nx * 1.75 + ex * across,
				z: z + nz * 1.75 + ez * across,
				y: 0,
				heading: heading + Math.PI + (chance(seed, k + 5) - 0.5) * 0.7,
				doing: k === 1 ? 'talk' : 'stand',
				scene: 'market'
			});
		}
	}
}

/** Rows of long tables under the chestnuts, two to four guests on every bench. */
function garden(plan: Plan, floor: Floor): void {
	for (let x = GARDEN.x0; x < GARDEN.x1; x += 3.3)
		for (let z = GARDEN.z0; z < GARDEN.z1; z += 2.5) {
			if (![-1, 0, 1].every((o) => floor.room(x + o, z, 0.95))) continue;
			const turn = Math.PI / 2 - Math.PI / 2 + (chanceAt(x, z) - 0.5) * 0.05;
			plan.things.push(thing('beerset', x, z, { heading: turn }));
			for (const o of [-1, 0, 1]) floor.take(x + o, z, 0.9);
			const seed = Math.round(chanceAt(x, z, 1) * 1e6);
			for (let k = 0; k < 8; k++) {
				if (chance(seed, k) > 0.62) continue;
				const near = k % 2 ? 1 : -1;
				plan.seats.push({
					x: x + ((k >> 1) - 1.5) * 0.53,
					z: z + near * 0.6,
					y: 0.02,
					heading: turn + (near > 0 ? 0 : Math.PI),
					doing: chance(seed, k + 20) < 0.7 ? 'dine' : 'sit',
					scene: 'market'
				});
			}
		}
}

/** Where cafes put their tables out: a point, how far around it, and how many tables at most. */
const CAFES: readonly (readonly [number, number, number, number])[] = [
	[-20, 25, 60, 22],
	[70, 20, 50, 14],
	[155, -560, 70, 30],
	[215, -250, 70, 18],
	[-130, 60, 90, 14],
	[40, -170, 90, 20],
	[-330, -90, 120, 16],
	[-690, -160, 80, 18],
	[-560, 340, 80, 14],
	[150, 130, 90, 16],
	[-380, 200, 120, 18],
	[290, -40, 110, 16],
	[-60, -330, 110, 14],
	[430, 230, 90, 14],
	[60, 330, 110, 16],
	[260, -620, 80, 14]
];

export function placeCafes(walls: readonly Outline[], floor: Floor): Plan {
	const plan: Plan = { things: [], seats: [] };
	const left = CAFES.map((c) => c[3]);
	for (const { ring, top } of walls) {
		if (top < 9) continue;
		const cafe = CAFES.findIndex(
			([x, z, r], i) => left[i]! > 0 && Math.hypot(ring[0]![0] - x, ring[0]![1] - z) < r
		);
		if (cafe < 0 || chanceAt(ring[0]![0], ring[0]![1], 9) > 0.5) continue;
		for (let i = 0; i < ring.length && left[cafe]! > 0; i++)
			left[cafe]! -= terrace(
				plan,
				floor,
				ring[i]!,
				ring[(i + 1) % ring.length]!,
				Math.min(left[cafe]!, 8)
			);
	}
	return plan;
}

/** Two rows of tables along a wall, as long as four metres stay free in front of them. */
function terrace(
	plan: Plan,
	floor: Floor,
	a: [number, number],
	b: [number, number],
	most: number
): number {
	const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
	if (size < 7) return 0;
	const [ex, ez] = [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
	const middle: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
	const out = floor.free(middle[0] + ez * 2, middle[1] - ex * 2) ? 1 : -1;
	const [nx, nz] = [ez * out, -ex * out];
	const cloth = pick(PARASOLS, chanceAt(...middle));
	let count = 0;
	for (let t = 1.6; t < size - 1.4 && count < most; t += 2.3)
		for (const deep of [2.0, 4.1]) {
			const [x, z] = [a[0] + ex * t + nx * deep, a[1] + ez * t + nz * deep];
			const clear = floor.march(x, z, nx, nz, 8, floor.free);
			if (!floor.room(x, z, 1) || clear < 5 || count >= most) continue;
			table(plan, floor, x, z, headingOf(nx, nz), cloth, count % 2 === 0);
			count++;
		}
	return count;
}

function table(
	plan: Plan,
	floor: Floor,
	x: number,
	z: number,
	facing: number,
	cloth: number,
	shade: boolean
): void {
	const seed = Math.round(chanceAt(x, z, 5) * 1e6);
	plan.things.push(thing('table', x, z, { heading: chance(seed) * 6, summer: true }));
	if (shade)
		plan.things.push(
			thing('parasol', x + 0.75, z + 0.75, { heading: chance(seed, 1), tint: cloth, summer: true })
		);
	floor.take(x, z, 1.1);
	const seats = 2 + Math.floor(chance(seed, 2) * 3);
	for (let k = 0; k < seats; k++) {
		const turn = facing + (k / seats) * Math.PI * 2 + (chance(seed, 3) - 0.5) * 0.8;
		const [fx, fz] = along(turn);
		const [cx, cz] = [x - fx * 0.62, z - fz * 0.62];
		plan.things.push(thing('chair', cx, cz, { heading: turn, summer: true }));
		if (chance(seed, 10 + k) > 0.72) continue;
		plan.seats.push({
			x: cx,
			z: cz,
			y: 0.01,
			heading: turn,
			doing: chance(seed, 20 + k) < 0.6 ? 'dine' : 'sit',
			scene: 'table'
		});
	}
}

export type Stander = Seat & { arms: string };
/** Where people stop: a point, a radius, how many groups, and a sight worth a picture. */
const MEETING: readonly {
	x: number;
	z: number;
	r: number;
	groups: number;
	sight?: [number, number];
}[] = [
	{ x: 0, z: 2, r: 48, groups: 60, sight: [2, -48] },
	{ x: 155, z: -560, r: 60, groups: 34, sight: [120, -510] },
	{ x: 215, z: -250, r: 45, groups: 16, sight: [270, -270] },
	{ x: -715, z: -180, r: 60, groups: 30 },
	{ x: 60, z: 245, r: 70, groups: 30 },
	{ x: -580, z: 365, r: 60, groups: 18, sight: [-590, 350] },
	{ x: 500, z: 255, r: 55, groups: 14, sight: [505, 262] },
	{ x: -160, z: -26, r: 60, groups: 16 },
	{ x: -330, z: -70, r: 90, groups: 24 },
	{ x: -520, z: -130, r: 90, groups: 22 },
	{ x: 30, z: -130, r: 80, groups: 16 },
	{ x: 260, z: -640, r: 90, groups: 14 },
	{ x: 400, z: -220, r: 90, groups: 10 },
	{ x: -120, z: -60, r: 60, groups: 14, sight: [-150, -110] }
];

export function placeStanders(floor: Floor): Stander[] {
	const all: Stander[] = [];
	MEETING.forEach(({ x, z, r, groups, sight }, m) => {
		let placed = 0;
		for (let n = 0; n < groups * 14 && placed < groups; n++) {
			const seed = m * 10000 + n;
			const [a, d] = [chance(seed, 60) * Math.PI * 2, Math.sqrt(chance(seed, 61)) * r];
			const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
			if (!floor.room(px, pz, 1, floor.calm)) continue;
			placed++;
			floor.take(px, pz, 1);
			const looks = sight && chance(seed, 62) < 0.42;
			all.push(...(looks ? tourists(px, pz, sight, seed) : circle(px, pz, seed)));
		}
	});
	return all;
}

/** People before a sight: some photograph it, some just look, one checks the phone. */
function tourists(x: number, z: number, sight: [number, number], seed: number): Stander[] {
	const heading = headingOf(sight[0] - x, sight[1] - z);
	const [rx, rz] = rightOf(heading);
	const count = 1 + Math.floor(chance(seed, 63) * 2.6);
	return Array.from({ length: count }, (_, k): Stander => {
		const across = (k - (count - 1) / 2) * 0.72;
		const what = chance(seed, 70 + k);
		return {
			x: x + rx * across,
			z: z + rz * across,
			y: 0,
			heading: heading + (chance(seed, 80 + k) - 0.5) * 0.5,
			doing: 'stand',
			arms: what < 0.5 ? 'photo' : what < 0.62 ? 'phone' : '',
			scene: 'square'
		};
	});
}

/** One alone with a phone, or two to four who talk and look at each other. */
export function circle(x: number, z: number, seed: number): Stander[] {
	const count = 1 + Math.floor(chance(seed, 64) ** 0.8 * 3.4);
	if (count === 1) {
		const reads = chance(seed, 66) < 0.6;
		return [
			{
				x,
				z,
				y: 0,
				heading: chance(seed, 65) * 6.28,
				doing: 'stand',
				arms: reads ? 'phone' : '',
				scene: 'square'
			}
		];
	}
	const r = 0.4 + count * 0.07;
	const start = chance(seed, 65) * 6.28;
	return Array.from({ length: count }, (_, k): Stander => {
		const turn = start + (k / count) * Math.PI * 2 + (chance(seed, 90 + k) - 0.5) * 0.4;
		const [fx, fz] = along(turn);
		return {
			x: x - fx * r,
			z: z - fz * r,
			y: 0,
			heading: turn,
			doing: chance(seed, 95 + k) < 0.55 ? 'talk' : 'stand',
			arms: '',
			scene: 'square'
		};
	});
}

/** The dark green tubs that cafes and shops put beside their doors. */
export function placeTubs(cafes: Plan, floor: Floor): Thing[] {
	return cafes.things
		.filter((t) => t.kind === 'parasol')
		.flatMap((t) => {
			const [x, z] = [t.x + 1.9, t.z + 0.4];
			if (chanceAt(x, z) > 0.5 || !floor.room(x, z, 0.4)) return [];
			floor.take(x, z, 0.5);
			return [thing('tub', x, z, { heading: chanceAt(x, z, 1) * 6 })];
		});
}
