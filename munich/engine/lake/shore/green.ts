// What grows where at the lake, as the city's grass asks for it (engine/meadow/contract.ts): short
// park meadow up to the ways, thin and yellow where people walk, trodden bare where they feed the
// ducks, moss and earth under old crowns, and high grass at the water where no mower gets to.
import { bare, type Green, type GreenAt } from '../../meadow';
import { BOX, groundAt, LEVEL } from '../place';
import { beach, lumps, smooth } from './land';
import { type Here, PLAN, type Plan } from './plan';

const here: Here = { bank: 0, way: 0, crowns: 0, hard: 0 };

/** Lumps of three sizes in 0..1, as the ground's shader wears the lawn. */
const uneven = (x: number, z: number): number =>
	lumps(x * 0.21, z * 0.21) * 0.45 +
	lumps(x * 0.73 + 5, z * 0.73) * 0.33 +
	lumps(x * 2.6, z * 2.6) * 0.22;

/** 0..1: how trodden a place is by people who feed ducks and look at the water. */
export function trodden(x: number, z: number, bank: number, way: number): number {
	// They stand where the bank is flat and a way is near.
	const open = beach(x, z) * smooth(9, 2.5, way);
	return open * smooth(6.5, 1.6, bank) * (0.55 + 0.6 * uneven(x + 31, z));
}

export function greenOf(plan: Plan): GreenAt {
	return (x, z, out: Green) => {
		bare(out);
		const { bank, way, crowns } = plan.at(x, z, here);
		const rag = uneven(x, z);
		// The meadow ends a little before the water; the last stripe is wet earth and stones.
		out.edge = Math.min(way + 0.04, bank - 0.22 - (rag - 0.5) * 0.7);
		if (out.edge < -1.9) return out;
		const feed = trodden(x, z, bank, way);
		// Shoes leave the way at bends and beside benches, more here and less there.
		const beside = smooth(0.35, 0.75, lumps(x / 7 + 11, z / 7)) * smooth(2.1, 0, way);
		const rim = 0.4 * smooth(0.7, 0, way);
		// A line people walk along the water, where there is no way.
		const along = 0.38 * smooth(0.9, 0, Math.abs(bank - 3.4 - 1.6 * lumps(x / 15, z / 15)));
		const line = along * smooth(1, 3, way) * smooth(0.45, 0.7, lumps(x / 40 + 3, z / 40));
		out.wear = Math.min(Math.max(feed, rim, 0.62 * beside, line), 1);
		out.damp = 0.9 * smooth(5, 0.3, bank);
		out.shade = 0.9 * smooth(0.2, 0.95, crowns);
		const high = smooth(2.2, 0.7, bank + (rag - 0.5) * 2) * (1 - beach(x, z));
		const kept = smooth(0.5, 0.66, lumps(x / 11 + 60, z / 11 + 2));
		out.bank = high * kept * (1 - smooth(0.2, 0.5, out.wear));
		out.flowers =
			(1 - out.bank) * 0.55 * smooth(0.74, 0.86, lumps(x / 13 + 90, z / 13)) * smooth(9, 4, bank);
		out.meadow = Math.max(1 - out.bank - out.flowers, 0) * (0.55 + 0.45 * smooth(1, 4, way));
		return out;
	};
}

/** Height for grass and everything small: from the baked metres, worked out anew only at the bank. */
export function quickHeight(plan: Plan): (x: number, z: number) => number {
	const wide = PLAN.cols + 1;
	return (x, z) => {
		const [u, v] = [x - BOX.minX, z - BOX.minZ];
		if (u < 0 || v < 0 || u >= PLAN.cols || v >= PLAN.rows) return groundAt(x, z);
		if (Math.abs(plan.at(x, z, here).bank) < 1.4) return groundAt(x, z);
		const [i, j] = [Math.floor(u), Math.floor(v)];
		const [f, g] = [u - i, v - j];
		const h = (a: number, b: number) => plan.high[(j + b) * wide + i + a]!;
		return (
			LEVEL + (h(0, 0) * (1 - f) + h(1, 0) * f) * (1 - g) + (h(0, 1) * (1 - f) + h(1, 1) * f) * g
		);
	};
}
