// The shore's own questions cost a walk along the whole bank each. Flocks ask them hundreds of
// thousands of times in the same few places, so every answer is kept on a fine grid and read
// between its corners.
import { BENCHES, BINS, LAMPS } from '../../place';
import { treesHere } from '../../seam';
import { boleOf } from '../../shore/willow';
import { Company, type Fixed } from './company';
import { lakeCrowns } from './crowns';
import type { Ground } from './flock';

type Ask = (x: number, z: number) => number;
/** What was asked can be let go: whoever asks again hears the same, only later. */
type Forgets = { forget(): void };
export type Box = { minX: number; minZ: number; maxX: number; maxZ: number };

/** Metres between two kept answers. The bank is drawn from points several metres apart. */
const STEP = 0.5;
/** Answers along one side of a page. Only the pages somebody has been on are there: birds keep to a
 * few stretches of the bank, and the whole park weighed ten megabytes for each question. */
const [PAGE, BITS] = [32, 5];

/** `told` hears how many bytes each new page takes. */
export function remember(
	ask: Ask,
	{ minX, minZ, maxX, maxZ }: Box,
	step = STEP,
	told?: (bytes: number) => void
): Ask & Forgets {
	const wide = Math.ceil((maxX - minX) / step) + 2;
	const deep = Math.ceil((maxZ - minZ) / step) + 2;
	const across = (wide >> BITS) + 1;
	const pages: (Float32Array | null)[] = Array(across * ((deep >> BITS) + 1)).fill(null);
	const fresh = (page: number): Float32Array => {
		const kept = new Float32Array(PAGE * PAGE).fill(Number.NaN);
		told?.(kept.byteLength);
		pages[page] = kept;
		return kept;
	};
	const corner = (i: number, j: number): number => {
		const page = (j >> BITS) * across + (i >> BITS);
		const kept = pages[page] ?? fresh(page);
		const at = (j % PAGE) * PAGE + (i % PAGE);
		const v = kept[at]!;
		if (!Number.isNaN(v)) return v;
		kept[at] = ask(minX + i * step, minZ + j * step);
		// Read back, so that the first who asks hears the same as everybody after him.
		return kept[at]!;
	};
	const answer = (x: number, z: number): number => {
		const u = (x - minX) / step;
		const v = (z - minZ) / step;
		const i = Math.floor(u);
		const j = Math.floor(v);
		if (i < 0 || j < 0 || i > wide - 2 || j > deep - 2) return ask(x, z);
		const a = corner(i, j) + (corner(i + 1, j) - corner(i, j)) * (u - i);
		const b = corner(i, j + 1) + (corner(i + 1, j + 1) - corner(i, j + 1)) * (u - i);
		return a + (b - a) * (v - j);
	};
	return Object.assign(answer, { forget: () => void pages.fill(null) });
}

/** What a bird walks round on the shore. A bench is a row of three. */
const standing = (): Fixed[] => [
	...treesHere().map((tree) => ({ x: tree.x, z: tree.z, r: boleOf(tree) })),
	...[...BINS, ...LAMPS].map(([x, z]) => ({ x, z, r: 0.2 })),
	...BENCHES.flatMap(({ x, z, turn }) =>
		[-0.65, 0, 0.65].map((o) => ({ x: x + Math.cos(turn) * o, z: z + Math.sin(turn) * o, r: 0.34 }))
	)
];

/** The same ground, answered from what was asked before, with everything that stands there. */
export const known = (g: Ground, box: Box): Ground & Forgets => {
	const [height, bank] = [remember(g.height, box), remember(g.toBank, box)];
	const company = new Company(standing(), height, g.level);
	return {
		...{ level: g.level, toBank: bank, height, company, crowns: lakeCrowns() },
		forget() {
			for (const it of [height, bank, company]) it.forget();
		}
	};
};
