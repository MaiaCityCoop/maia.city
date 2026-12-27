// What grows under the trees of the southern walk and on its banks: shrubs and saplings on the
// steep left bank, a hedge of them behind the right lawns, tall herbs at the foot of the banks and
// where the mower does not reach. The answer is for a place alone, so it is the same every time.
import type { Arrays } from '../../../city/pack';
import { worn } from '../../../modules/list';
import { onDeck } from '../../riverside/decks';
import { unrest } from '../../water/shore';
import { onCourse, waterFrom } from '../course';
import { ours } from '../ways';
import { scrubAt, SILLS } from '../shore/plan';
import { rimAt } from '../shore/rims';
import { SEATS, type Site, STAIRS } from './plan';

/** `ivy` is 1 for ivy, 2 for a willow, 0 for everything else. */
export type Plant = { wide: number; tall: number; ivy: number };
const WILLOW = 2;
type Tree = readonly [x: number, z: number, reach: number];
const CELL = 14;
const key = (x: number, z: number) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
export const ease = (a: number, b: number, v: number): number => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** How deep in a wood a place lies: 0 under the sky, 1 where crowns close over each other. */
export function woodOf({ at, trees }: Arrays): (x: number, z: number) => number {
	const [where, size] = [at as Int32Array, trees as Uint8Array];
	const cells = new Map<number, Tree[]>();
	for (let i = 0; i < size.length / 3; i++) {
		const [x, z] = [where[i * 3 + 1]! / 100, where[i * 3 + 2]! / 100];
		if (z < 560 || x > 960) continue;
		const c = onCourse(x, z);
		if (!c || Math.abs(c[1]) > 285) continue;
		const list = cells.get(key(x, z));
		const tree: Tree = [x, z, (size[i * 3 + 2]! / 10) * 0.62];
		if (list) list.push(tree);
		else cells.set(key(x, z), [tree]);
	}
	return (x, z) => {
		let open = 1;
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++)
				for (const [tx, tz, reach] of cells.get(key(x + a * CELL, z + b * CELL)) ?? []) {
					const far = Math.hypot(tx - x, tz - z) / reach;
					if (far < 1) open *= 1 - 0.72 * (1 - far * far);
				}
		return ease(0.25, 0.85, 1 - open);
	};
}

export type Sow = (x: number, z: number, luck: (n: number) => number) => Plant | null;

/** What decides about every plant. `up` is metres from the water's old shore towards the land. */
function ask(site: Site, wood: (x: number, z: number) => number, x: number, z: number) {
	const c = onCourse(x, z);
	if (!c || !ours(...c) || c[1] > 150 || z < 646) return null;
	const { floor, near, rims } = site;
	const [s, v] = c;
	const dry = floor.dry(x, z);
	if (dry === null ? !GROWN.has(floor.kind(x, z) ?? '') : dry < 0.55) return null;
	const aside = near.off(x, z);
	if (aside < 0.2) return null;
	const right = v > 0;
	const up = waterFrom(x, z, s, rimAt(right ? rims.right : rims.left, s))[1];
	const steep =
		Math.hypot(
			floor.at(x + 1.2, z) - floor.at(x - 1.2, z),
			floor.at(x, z + 1.2) - floor.at(x, z - 1.2)
		) / 2.4;
	return { s, right, up, aside, steep, dry, wood: wood(x, z) };
}
/** 1 on the islands between the river's arms, where scrub and herbs go up to the trunks. */
const isle = (a: { dry: number | null; up: number }): number =>
	a.dry === null ? ease(-6, -10, a.up) : 0;
const GROWN = new Set<string>(['grass', 'wood', 'sand']);

/** Whether people keep this piece of bank open: steps, seats and the ends of the boulder rows. */
function kept(s: number, right: boolean): boolean {
	if (!right) return STAIRS.some((at) => Math.abs(at - s) < 2.4);
	return (
		SEATS.some(({ from, to }) => s > from - 3 && s < to + 3) ||
		SILLS.some((sill) => Math.abs(sill.s - s) < 7)
	);
}

/** Willows as high as a man on the gravel in the stream, in groups with pale stones between. */
function willows(
	{ floor, near }: Site,
	x: number,
	z: number,
	luck: (n: number) => number
): Plant | null {
	const c = z < 646 ? null : onCourse(x, z);
	const deep = c ? scrubAt(...c) : 0;
	if (deep < 0.2 || (floor.dry(x, z) ?? 0) < 0.18) return null;
	// Nothing grows in the dark under a bridge, and nobody lets it grow into a path.
	if (near.off(x, z) < 1.4 || onDeck(x, z)) return null;
	const group = 0.6 * unrest(x, z, 9, 64) + 0.4 * unrest(x, z, 4, 65);
	if (luck(1) > 0.9 * ease(0.2, 0.45, deep) * ease(-0.1, 0.3, group)) return null;
	return { wide: 1.5 + 0.9 * luck(3), tall: 0.9 + 1.2 * luck(2) + 0.5 * deep, ivy: WILLOW };
}

/** Between those willows and round them grows what the high water left standing. */
function reeds(
	{ floor, near }: Site,
	x: number,
	z: number,
	luck: (n: number) => number
): Plant | null {
	const c = z < 646 ? null : onCourse(x, z);
	const deep = c ? scrubAt(...c) : 0;
	const dry = deep > 0.05 ? (floor.dry(x, z) ?? 0) : 0;
	if (dry < 0.42 || near.off(x, z) < 0.3 || onDeck(x, z)) return null;
	const patch = 0.5 + 0.5 * unrest(x, z, 4.5, 66);
	if (luck(1) > 0.62 * patch * ease(0.42, 0.7, dry)) return null;
	return { wide: 0.6 + 0.5 * luck(3), tall: 0.18 + 0.4 * luck(2) * patch, ivy: 0 };
}

/** Whether the border between grass and a playground's or a camp's sand runs right here. The map
 * draws it with a ruler; grass creeps over it. */
function brink({ floor }: Site, x: number, z: number): boolean {
	const kind = (a: number, b: number) => floor.kind(x + a, z + b);
	const own = kind(0, 0);
	if (own !== 'grass' && own !== 'sand') return false;
	const other = own === 'grass' ? 'sand' : 'grass';
	const far = other === 'sand' ? 0.8 : 0.45;
	return [kind(far, 0), kind(-far, 0), kind(0, far), kind(0, -far)].includes(other);
}

export function sowing(site: Site, trees: Arrays): { herb: Sow; bush: Sow } {
	const wood = woodOf(trees);
	const herb: Sow = (x, z, luck) => {
		if (worn(x, z)) return null;
		const reed = reeds(site, x, z, luck);
		if (reed) return reed;
		const a = ask(site, wood, x, z);
		if (!a || kept(a.s, a.right)) return null;
		const patch = 0.5 + 0.5 * unrest(x, z, 5.5, 61);
		// The foot of the bank, which no mower reaches; and the slope over it.
		const foot = ease(-9, -3, a.up) * ease(7, 1, a.up) * (a.right ? 0.55 : 0.95);
		const slope = ease(0.22, 0.42, a.steep);
		const all = Math.max(
			...[foot * patch * 1.25, slope * (0.35 + 0.6 * patch), a.wood * patch * 0.75],
			isle(a) * (0.3 + 0.55 * patch)
		);
		// They stand in beds; a single clump on a mown lawn does not outlast the week.
		const much = all * ease(0.2, 0.46, all);
		if (luck(1) > much) {
			if (a.dry !== null || luck(1) > 0.9 || !brink(site, x, z)) return null;
			return { wide: 0.6 + 0.6 * luck(3), tall: 0.09 + 0.2 * luck(2) * (0.4 + patch), ivy: 0 };
		}
		const ivy = a.wood > 0.4 && patch < 0.42 ? 1 : 0;
		const tall = (0.2 + 0.42 * luck(2) + 0.35 * foot) * (0.4 + 0.6 * ease(0.2, 1.4, a.aside));
		return { wide: 0.7 + 0.5 * luck(3), tall: tall * (1 - 0.55 * ivy), ivy };
	};
	const bush: Sow = (x, z, luck) => {
		if (worn(x, z)) return null;
		const scrub = willows(site, x, z, luck);
		if (scrub) return scrub;
		const a = ask(site, wood, x, z);
		if (!a || a.aside < 1.3 || kept(a.s, a.right)) return null;
		const group = 0.6 * unrest(x, z, 11, 62) + 0.4 * unrest(x, z, 5, 63);
		const slope = ease(0.2, 0.45, a.steep);
		// Left the slope is a thicket with windows; right single groups, and the wood behind.
		const bank = a.right ? 0.1 * ease(-5, -1, a.up) * ease(5, 1, a.up) : slope * ease(-7, -2, a.up);
		const back =
			isle(a) > 0
				? 0.62 * isle(a)
				: a.wood * (a.right ? ease(38, 70, a.up) : 0.5) * ease(1.5, 4, a.aside);
		if (luck(1) > (bank * 0.75 + back * 0.6) * ease(-0.35, 0.3, group)) return null;
		const free = ease(1.3, 5, a.aside);
		const tall = 0.9 + 0.8 * luck(2) + free * (0.9 * luck(3) + (luck(5) < 0.2 ? 2 : 0));
		// By the water it is willow, broad and soft; up the slope hazel, elder and young ash.
		if (isle(a) * luck(6) > 0.3 || a.up + 3 * luck(6) < 2.5)
			return { wide: 1.3 + 0.9 * luck(4), tall: Math.min(tall, 2.3), ivy: WILLOW };
		return { wide: Math.min(0.9 + 0.5 * tall * (0.7 + 0.6 * luck(4)), 3), tall, ivy: 0 };
	};
	return { herb, bush };
}
