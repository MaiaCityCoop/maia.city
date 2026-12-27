// What is green on the walk: lawns by the quay and between the woods, and under the trees patches of
// ground elder, nettle and ivy with bare leaves between them. Blades and ground ask this one answer.
import type { HeightAt } from '../../../city/height';
import type { Shade } from '../../meadow/city';
import { bare, type GreenAt, REACH } from '../../meadow/contract';
import { byTrunk, smooth, Spots } from '../../meadow/spots';
import { LIES } from './grid';
import { ease, type Land, lumps } from './land';
import { atWalk } from './plan';

/** Metres a crown reaches in the reckoning of shade, as a share of its width. */
const CROWN = 0.62;

/** How deep in a wood a place lies: 0 under the sky, 1 where crowns close over each other. */
export function woodOf(trees: readonly Shade[]): (x: number, z: number) => number {
	const cell = 12;
	const cells = new Map<number, Shade[]>();
	const key = (i: number, j: number) => (i + 512) * 2048 + j + 1024;
	for (const t of trees) {
		if (!atWalk(t.x, t.z, -12)) continue;
		const k = key(Math.floor(t.x / cell), Math.floor(t.z / cell));
		const list = cells.get(k);
		if (list) list.push(t);
		else cells.set(k, [t]);
	}
	return (x, z) => {
		const [i, j] = [Math.floor(x / cell), Math.floor(z / cell)];
		let open = 1;
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++)
				for (const t of cells.get(key(i + a, j + b)) ?? []) {
					const far = Math.hypot(t.x - x, t.z - z) / (t.wide * CROWN);
					if (far < 1) open *= 1 - 0.72 * (1 - far * far);
				}
		return ease(0.25, 0.85, 1 - open);
	};
}

/** Over 0 where willows have taken a gravel bank; nobody spreads a blanket in them. */
export const willows = (x: number, z: number): number =>
	lumps(x, z, 13, 47) * 0.7 + lumps(x, z, 5, 48) * 0.3 - 0.12;

/** Bare earth and herbs share the floor of a wood in patches of some metres. */
export const herbs = (x: number, z: number): number =>
	0.16 + 0.72 * lumps(x, z, 6.3, 21) + 0.45 * lumps(x, z, 2.1, 22);

const toRiver = ({ grid }: Land, x: number, z: number): number =>
	grid.river ? grid.river.edge(x, z) : -REACH;

/** Metres over the calm water up to which a bank stays bare: floods and feet keep it so. */
const FLOOD = 0.5;
/** Grass hangs down over the edge of a grown bank, here a step farther and there less. */
function hanging(land: Land, x: number, z: number, soak: number): number {
	const { river } = land.grid;
	const over = river ? river.over(x, z, land.at) : Number.NaN;
	if (Number.isNaN(over)) return -REACH;
	return Math.min((over - FLOOD) * 1.4 + 0.5 * lumps(x, z, 2.3, 61) - 0.2, (0.92 - soak) * 2);
}

/** The height blades stand at: the walk's land, and on a grown bank the river's own. */
export const bladesOn =
	(land: Land): HeightAt =>
	(x, z) => {
		const { river } = land.grid;
		if (!river || land.read(land.grid.wet, x, z, 250) > 20 || river.edge(x, z) <= 0)
			return land.at(x, z);
		const over = river.over(x, z, land.at);
		return Number.isNaN(over) ? land.at(x, z) : river.level(x, z) + over;
	};

export function walkGreen(
	land: Land,
	wood: (x: number, z: number) => number,
	trees: readonly Shade[]
): GreenAt {
	const trunks = new Spots(
		trees.filter((t) => atWalk(t.x, t.z, -4)).map((t) => [t.x, t.z, t.tall * 0.013 + 0.1] as const),
		3
	);
	const { grid } = land;
	return (x, z, out) => {
		bare(out);
		const aside = land.toPath(x, z) + 0.28 * lumps(x, z, 1.7, 5);
		if (aside < -0.5) return out;
		const share = land.read(grid.share, x, z) / 16;
		const wet = land.read(grid.wet, x, z, 250) / 10;
		const i = grid.index(Math.round(x / 2), Math.round(z / 2));
		if (i < 0 || (wet > 1 && share < 0.1)) return out;
		const deep = wood(x, z);
		// Both shares fall by one within the two metres of a square.
		const soak = land.read(grid.soak, x, z) / 16;
		const shore = Math.min((0.44 - soak) * 2, wet < 4 ? -toRiver(land, x, z) - 0.05 : REACH);
		const bank = shore < 0 ? hanging(land, x, z, soak) : -REACH;
		const border = Math.min(
			wet < 2.5 ? REACH : (share - 0.36) * 2,
			shore < 0.8 ? Math.max(shore, bank) : REACH
		);
		const sandy = grid.lies[i] === LIES.sand ? 1 : 0;
		// The deeper the wood, the more of its floor is leaves and black earth.
		const grown = REACH * (1 - Math.max(deep, sandy)) + Math.max(deep, sandy) * herbs(x, z);
		out.edge = Math.max(Math.min(aside, border, sandy ? grown - 0.4 : grown, REACH), -REACH);
		if (out.edge <= -REACH) return out;
		const some = 0.5 + 0.5 * lumps(x, z, 5.1, 8);
		out.wear = Math.max(
			0.5 * smooth(1.5, 0.1, aside) * some,
			0.7 * trunks.most(x, z, byTrunk) * (1 - deep)
		);
		out.shade = 0.45 * deep;
		out.damp = 0.6 * smooth(6, 1, wet);
		out.bank = ease(0.25, 0.7, deep) * ease(0.1, 1.1, aside);
		out.meadow =
			(1 - out.bank) * smooth(0.4, 3, aside) * ease(4, 14, land.read(grid.hard, x, z) / 10);
		return out;
	};
}
