// What fills the field behind the fronts and is seen from the air and through every gap: stalls
// along the side lanes, small tents, kitchens, containers, the lorries and caravans of the showmen,
// and gardens with parasols. Everything touches something, as on the photographs from the air.
import { Color, Matrix4 } from 'three';
import { chance, pick } from '../../people/random';
import type { FieldHeight } from '../layout';
import { atOnce } from '../look/steps';
import type { Yard } from '../look/yard';
import { LANES, offField, TENTS, toLane } from '../site';
import { Plot } from './plot';
import {
	awning,
	caravan,
	container,
	kitchen,
	lorry,
	market,
	pagoda,
	parasol,
	smallTent
} from './sheds';

const [TENT, BOX, VAN, KITCHEN, SHADE] = [0, 1, 2, 3, 4] as const;
const [MARKET, PAGODA, LORRY, AWNING] = [5, 6, 7, 8] as const;
/** `long` and `wide` stretch a thing, so that no row looks like a stamp. */
type Spot = {
	a: number;
	b: number;
	turn: number;
	kind: number;
	tint: number;
	long: number;
	wide: number;
};
/** Sun and rain have taken the colour out of nearly all of it: grey, sand, olive, a few faded reds. */
const HUES: readonly (readonly number[])[] = [
	[0xddd6c6, 0xd6cfbd, 0xcfd0cc, 0xd8ccb0, 0x74836f],
	[0xc9c6bc, 0xb8b4a8, 0xd2cfc5, 0x6f7a80, 0x7c8478, 0xaea898, 0x84584a, 0x5f5f5c],
	[0xdedbd2, 0xcfd1cf, 0xd6cdb8, 0xe0ddd4],
	[0xe2ded4],
	[0xd9d2c0, 0xd9d2c0, 0x5c7560, 0xb5a37a],
	[
		0xcfc4a8, 0x93564a, 0x5d7a66, 0x5f7488, 0xb89a5c, 0xd6cebb, 0xa39a86, 0xcfc4a8, 0x7d7468,
		0x8b8a80
	],
	[0xdcd5c5, 0xdcd5c5, 0xd0c4a4, 0xa66a50, 0x73878f],
	[0xd6d2c6, 0x8f5046, 0x536b80, 0xb7995a, 0x64786a, 0xd6d2c6, 0x8d8d88],
	[
		0xcfc7b2, 0x8a8578, 0x5f7462, 0xd4ccba, 0x7f5a4d, 0x6b7f8c, 0xb0a07c, 0x9a968c, 0x6a6660,
		0xbdb7a8
	]
];
/** Half of the ground each takes, along and across its front. */
export const SIZE = [
	[5.2, 7.2],
	[3.1, 1.3],
	[4.3, 1.3],
	[6.3, 3.7],
	[1.75, 1.75],
	[5.1, 4.8],
	[2.6, 2.6],
	[5.4, 1.35],
	[2, 1.5]
] as const;

const lies = (turn: number) => Math.abs(Math.sin(turn)) > 0.7;
/** Half of what a thing takes across and along the field. */
export const reach = ({ turn, kind, long, wide }: Spot): [number, number] => {
	const [half, deep] = [SIZE[kind]![0] * long, SIZE[kind]![1] * wide];
	return lies(turn) ? [half, deep] : [deep, half];
};

const SHOW = LANES.find(({ name }) => name === 'show')!;
/** Along the three wide streets of the visitors nothing on wheels and no container is to be seen. */
const inFront = (a: number, b: number) =>
	Math.abs(a) < 40 || (Math.abs(b) < 29 && a < 122) || toLane(SHOW, a, b) < 25;

/** Tries places and keeps those that are free. */
class Parcels {
	readonly out: Spot[] = [];
	readonly plot = new Plot();

	/** `fit` is the stretch of an awning; other things choose their own. */
	put(a: number, b: number, turn: number, kind: number, fit?: [number, number]): boolean {
		if (!this.plot.open(a, b)) return false;
		const luck = (n: number) => chance(Math.round(a * 7 + b * 3), n + kind);
		const vans = kind === VAN || kind === BOX || kind === LORRY;
		if (vans && inFront(a, b)) return false;
		const spot: Spot = {
			...{ a, b, turn, kind, tint: pick(HUES[kind]!, luck(1)) },
			long: kind === VAN ? 0.72 + 0.42 * luck(2) : kind === MARKET ? 0.7 + 0.32 * luck(2) : 1,
			wide: kind === MARKET ? 0.8 + 0.2 * luck(3) : 1,
			...(fit && { long: fit[0], wide: fit[1] })
		};
		const [u, v] = reach(spot);
		// Pushed up against the lines of the sheet, or a gap of a metre would be lost beside each.
		if (kind !== SHADE) spot.a = Math.floor(a - u) + u + 0.03;
		if (kind !== SHADE) spot.b = Math.floor(b - v) + v + 0.03;
		if (!this.plot.take(spot.a, spot.b, u, v)) return false;
		if (vans) spot.turn += (luck(4) - 0.5) * 0.07;
		this.out.push(spot);
		return true;
	}

	/** Behind the halls: kitchens, stores and the lorries that feed them. */
	behindTents(): void {
		for (const t of TENTS) {
			const [back, away] = [t.side * (21.5 + t.deep), t.side > 0 ? 0 : Math.PI];
			for (const [k, off] of [-20, -4, 12].entries())
				this.put(back + t.side * 5, t.b + off, away, k === 1 ? KITCHEN : BOX);
			for (let off = -26; off < 28; off += 7.4)
				this.put(
					back + t.side * 11.2,
					t.b + off,
					Math.PI / 2,
					chance(off, t.b) < 0.4 ? LORRY : BOX
				);
			for (const s of [-1, 1])
				for (let d = 30; d < t.deep + 16; d += 6.8)
					this.put(t.side * d, t.b + s * (t.wide / 2 + 2.6), Math.PI / 2, BOX);
		}
	}

	/** Both sides of a lane between two halls are lined with stalls, and here and there a garden. */
	sideLanes(): void {
		for (const lane of [-425, -323, -221, -119, 116.5])
			for (const side of [-1, 1])
				for (let a = -108; a < 116; a += 10.8) {
					const b = lane + side * 9.8;
					if (Math.abs(a) < 28) continue;
					if (chance(a, b) < 0.24) {
						for (const x of [-3.6, 0, 3.6])
							for (const z of [-2, 1.7]) this.put(a + x, b + z, 0, SHADE);
					} else this.put(a, b, (side * Math.PI) / 2, MARKET);
				}
		// And a second row behind the booths on the way from the statue to the east.
		for (const side of [-1, 1])
			for (let a = -112; a < 118; a += 10.4)
				if (chance(a, side) < 0.3)
					for (const x of [-3.6, 0, 3.6])
						for (const z of [20.4, 24.2]) this.put(a + x, side * z, 0, SHADE);
				else this.put(a, side * 23.4, Math.PI / 2, chance(side, a) < 0.75 ? MARKET : TENT);
	}

	/** The showmen's own quarter: blocks of vans, each turned as there was room on the first day. */
	quarters(): void {
		for (let b = -560; b < 226; b += 26)
			for (const a of [-126, -108, 131, 180, 206, 232, 258, 284, 306]) {
				const [turned, seed] = [chance(a, b) < 0.5, a * 13 + b];
				const [across, along] = turned ? [9, 3] : [3, 9];
				const [da, db] = [chance(seed, 1) * 3, chance(seed, 2) * 4];
				if (chance(seed, 3) < 0.2) this.put(a, b, turned ? Math.PI / 2 : 0, TENT);
				for (let x = -11.5; x < 12; x += across)
					for (let z = -12; z < 12.5; z += along) {
						const luck = chance(a + x, b + z);
						if (luck > 0.95) continue;
						const kind = luck < 0.5 ? VAN : luck < 0.68 ? LORRY : BOX;
						this.put(a + x + da, b + z + db, turned ? Math.PI / 2 : 0, kind);
					}
			}
	}

	/** Whatever is still free, from the largest thing down to the smallest. */
	*rest(): Generator<void> {
		for (const [kind, step] of [
			[TENT, 4],
			[MARKET, 3],
			[LORRY, 2.2],
			[PAGODA, 1.7],
			[BOX, 1.7]
		] as const)
			for (let b = -570; b < 232; b += step) {
				for (let a = -146; a < 326; a += step) {
					if (!this.plot.open(a + 1, b + 1)) continue;
					const luck = chance(a * 3 + kind, b);
					const [x, z] = [a + luck * 2, b + chance(b, a) * 2];
					const turn = luck < 0.4 ? 0 : Math.PI / 2;
					if (!this.put(x, z, turn, kind)) this.put(x, z, Math.PI / 2 - turn, kind);
				}
				yield;
			}
	}

	/** Cloth over what is left between them, each size where the one before did not fit. */
	*awnings(): Generator<void> {
		for (const [long, wide] of [
			[1.48, 1.32],
			[0.98, 1.32],
			[0.98, 0.98],
			[0.73, 0.65]
		] as const)
			for (let b = -570; b < 232; b++) {
				for (let a = -146; a < 326; a++) {
					if (!this.plot.open(a, b)) continue;
					const turn = chance(a, b * 3) < 0.5 ? 0 : Math.PI / 2;
					if (this.put(a, b, turn, AWNING, [long, wide])) continue;
					this.put(a, b, Math.PI / 2 - turn, AWNING, [long, wide]);
				}
				if (b % 8 === 0) yield;
			}
	}
}

let given: Spot[] | undefined;
/** Who gets a place: first come, first served. Asked for once, some at a time. */
export function* parcelled(): Generator<void, Spot[]> {
	if (given) return given;
	const all = new Parcels();
	yield* all.plot.mark();
	all.behindTents();
	yield;
	all.sideLanes();
	yield;
	all.quarters();
	yield;
	yield* all.rest();
	yield* all.awnings();
	given = all.out;
	return given;
}
export const backyards = (): Spot[] => atOnce(parcelled());
/** Gardens in the gaps, with a table under every parasol. */
export const shaded = (spots: readonly Spot[]): Spot[] => spots.filter((s) => s.kind === SHADE);

/** Share of the field north of `south` that lies under a roof of these. */
export function roofed(spots: readonly Spot[], more: number, south = 230): number {
	let field = 0;
	for (let a = -200; a < 340; a += 4)
		for (let b = -580; b < south; b += 4) if (offField(a, b) < 0) field += 16;
	const own = spots.reduce((sum, s) => sum + 4 * reach(s)[0] * reach(s)[1], 0);
	return (own + more) / field;
}

export function yards(yard: Yard, height: FieldHeight, table: number, spots = backyards()): void {
	const kinds = [
		...[smallTent, container, caravan, kitchen].map((make) =>
			yard.kind({ shape: make(true), until: 110 }, { shape: make(false), until: 1e6 })
		),
		yard.kind({ shape: parasol(), until: 420 }),
		...[market, pagoda, lorry].map((make) =>
			yard.kind({ shape: make(true), until: 100 }, { shape: make(false), until: 1e6 })
		),
		yard.kind(
			{ shape: awning(true), until: 80 },
			{ shape: awning(false), until: 260 },
			{ shape: awning(false, true), until: 1e6 }
		)
	];
	const m = new Matrix4();
	for (const { a, b, turn, kind, tint, long, wide } of spots) {
		m.makeRotationY(Math.PI / 2 - turn);
		m.multiply(new Matrix4().makeScale(long, 1, wide)).setPosition(a, height(a, b), b);
		yard.put(kinds[kind]!, m, new Color(tint));
		if (kind === SHADE) yard.put(table, m);
	}
}
