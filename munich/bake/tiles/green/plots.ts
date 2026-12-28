// Cuts the hedges and flower beds into tiles. A plot lies whole in the tile its outline begins in.
import type { HeightAt } from '../../../city/height';
import { Walls } from '../../../city/outlines';
import type { Box } from '../../../city/geo';
import { tileAt } from '../../../city/tile';
import { isPost } from '../../../engine/body';
import { cap } from '../../../engine/plants/beds';
import { hedgeMoulds } from '../../../engine/plants/hedges';
import { type Plot, raised, readPlots, tuftsOn } from '../../../engine/plants/plots';
import { FINE, type PlotsFile } from '../../../engine/stream/green/plots';
import { wound } from '../../../engine/stream/wire';
import type { Green } from './map';

/** Metres a bed runs out over its outline. */
const ROUND = 0.5;
const cm = (v: number) => Math.round(v * 100);

/** Writes down what a shape hears of the land. */
function asking(height: HeightAt, work: (told: HeightAt) => void): number[] {
	const heard: number[] = [];
	work((x, z) => {
		const y = height(x, z);
		heard.push(Math.round(y * FINE));
		return y;
	});
	return heard;
}

function boxRound(plots: readonly Plot[]): Box {
	const box = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
	for (const [x, z] of plots.flatMap(({ rings }) => rings.flat())) {
		[box.minX, box.maxX] = [Math.min(box.minX, x - ROUND), Math.max(box.maxX, x + ROUND)];
		[box.minZ, box.maxZ] = [Math.min(box.minZ, z - ROUND), Math.max(box.maxZ, z + ROUND)];
	}
	return box;
}

/** The bodies of a plot's hedge for whoever walks, cut where it runs into a wall. */
function solidOf(plot: Plot, height: HeightAt, walls: Walls) {
	const [rows, at]: [number[], number[]] = [[], []];
	for (const mould of hedgeMoulds([plot], height, walls))
		for (const body of mould.bodies!()) {
			if (isPost(body)) continue;
			const { low, high, rings } = body;
			rows.push(Math.round(low * FINE), Math.round(high * FINE), rings.length);
			rows.push(...rings.map((ring) => ring.length));
			at.push(...rings.flat().flatMap((p) => p.map((v) => Math.round(v * 1000))));
		}
	return { rows, at };
}

export function cutPlots({ baked, height, outlines }: Green): Map<string, PlotsFile> {
	const walls = new Walls(outlines);
	const all = readPlots(baked.props.arrays).map((plot, i) => ({ plot, i }));
	const by = Map.groupBy(all, ({ plot }) => tileAt(...plot.rings[0]![0]!));
	const files = new Map<string, PlotsFile>();
	for (const [id, own] of [...by].sort(([a], [b]) => (a < b ? -1 : 1))) {
		const plots = own.map(({ plot }) => plot);
		const body = own.map(({ plot, i }) =>
			asking(height, (told) =>
				raised([plot], plot.kind === 'hedge', { height: told, cap }, () => i * 3)
			)
		);
		const tufts = own.map(({ plot, i }) => asking(height, (told) => tuftsOn(plot, i, told)));
		const solid = plots.map((plot) => solidOf(plot, height, walls));
		const points = plots.flatMap(({ rings }) => rings.flat().flatMap((p) => p.map(cm)));
		files.set(id, {
			meta: { box: boxRound(plots) },
			arrays: {
				plots: Uint16Array.from(plots.flatMap(rowOf)),
				plotAt: wound(points, 2),
				numbers: Uint16Array.from(own, ({ i }) => i),
				bodyMany: Uint32Array.from(body, (it) => it.length),
				bodyY: wound(body.flat()),
				tuftMany: Uint32Array.from(tufts, (it) => it.length),
				tuftY: wound(tufts.flat()),
				hedges: Int32Array.from(solid.flatMap(({ rows }) => rows)),
				hedgeAt: wound(
					solid.flatMap(({ at }) => at),
					2
				)
			}
		});
	}
	return files;
}

const KINDS = ['hedge', 'flowers', 'parterre'] as const;
/** A plot as the map counts it (bake/props.ts). */
const rowOf = ({ kind, tall, rings }: Plot): number[] => [
	...[KINDS.indexOf(kind), cm(tall), rings.length],
	...rings.map((ring) => ring.length)
];
