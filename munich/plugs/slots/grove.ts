// A few trees and a bed, standing where a slot wants them, grown and dressed by the plants' own code.
import { Group, type InstancedBufferGeometry, type Mesh } from 'three';
import type { Season } from '../../film/types';
import { Bedding } from '../../engine/plants/bedding';
import { grow } from '../../engine/plants/grow';
import { drawLeaves } from '../../engine/plants/leaves';
import { buildModel, dress, type Model } from '../../engine/plants/model';
import { plants } from '../../engine/plants/shade';
import { SHEET } from '../../engine/plants/shapes';
import { chance, type Habit, HABIT, type Species } from '../../engine/plants/species';
import { attributesOf, Stand, type Standing } from '../../engine/plants/stand';
import type { Frame } from '../../engine/part';
import type { Shown } from '../families';
import { lend, once, room } from './alone';
import { habitOf, sheetOf, type Tree } from './species';

export type Planted = { kind: Species; x: number; z: number; tall: number; wide: number };

/** Leaves are drawn on a canvas, so a gate without a document goes without. */
const draw = () => (globalThis.document ? drawLeaves(4) : null);
const leaves = once(draw);
export const wear = (season: Season, own: ReturnType<typeof draw> | undefined = undefined) => {
	plants.uLeaves.value = own ?? leaves();
	plants.uLeafy.value = season === 'winter' ? 0.15 : 1;
};

/** Everything a stand of trees holds on the card, and nothing that others may share. */
function drop(stand: Stand): void {
	for (const mesh of stand.group.children as Mesh<InstancedBufferGeometry>[]) {
		mesh.geometry.dispose();
		(mesh.customDepthMaterial ?? (mesh.material as { dispose(): void })).dispose();
	}
}

/**
 * Trees by their kind; `row` stands in for one kind's own numbers. `seed` picks which of its
 * models grow, how they are turned and how green each one is.
 */
export function grove(
	list: readonly Planted[],
	seed: number,
	row?: { kind: Species; tree: Tree },
	level = 0
): Shown {
	const kinds = [...new Set(list.map((t) => t.kind))];
	const own = row && habitOf(row.tree);
	const as = <T>(kind: Species, work: () => T): T =>
		own && row.kind === kind ? lend(HABIT, kind, own, work) : work();
	const models: Model[] = kinds.map((kind, i) =>
		as(kind, () => buildModel(kind, grow(HABIT[kind], seed * 31 + i + 1)))
	);
	const attributes = models.map(attributesOf);
	const trees = list.map(({ kind, x, z, tall, wide }, i): Standing => {
		// The shade of green follows from the place, and every seed is another place.
		const turn = chance(seed, i + 1) * Math.PI * 2;
		return { x, y: level - 0.12, z, turn, model: kinds.indexOf(kind), tall, wide };
	});
	const stand = new Stand(trees, models, attributes, false);
	const sheet =
		row && globalThis.document
			? lend(SHEET, row.kind, sheetOf(row.tree), () => drawLeaves(4))
			: undefined;
	const reach = Math.max(...list.map((t) => Math.hypot(t.x, t.z) + t.wide / 2));
	room(stand.group, [reach], Math.max(...list.map((t) => t.tall)));
	let worn: Season | undefined;
	return Object.assign(stand.group, {
		userData: { turns: trees.map((t) => t.turn) },
		update(frame: Frame) {
			const { season } = frame.air;
			wear(season, sheet);
			if (worn !== season) {
				worn = season;
				models.forEach((model, i) => {
					as(kinds[i]!, () => dress(model, season));
					attributes[i]![3]!.needsUpdate = attributes[i]![4]!.needsUpdate = true;
				});
				stand.season(season);
			}
			stand.update(frame);
		},
		dispose() {
			drop(stand);
			sheet?.dispose();
		}
	});
}

/** How large a tree of this kind stands in the city, from a young one to an old one. */
export function sizeOf(habit: Habit, seed: number, salt = 0): { tall: number; wide: number } {
	const between = ([a, b]: readonly [number, number], n: number) =>
		a + (b - a) * chance(seed, n + salt);
	const tall = between(habit.tall, 5);
	return { tall, wide: tall * between(habit.wide, 6) };
}

/** The order in which the bake counts its plots (engine/plants/beds.ts). */
const PLOTS = { hedge: 0, flowers: 1, parterre: 2 } as const;
export type Bed = { kind: keyof typeof PLOTS; tall: number; ring: readonly (readonly number[])[] };

export function bed(list: readonly Bed[]): Shown {
	const plots = list.flatMap(({ kind, tall, ring }) => [
		...[PLOTS[kind], Math.round(tall * 100), 1, ring.length]
	]);
	const at = list.flatMap(({ ring }) => ring.flat().map((v) => Math.round(v * 100)));
	const arrays = { plots: Uint16Array.from(plots), plotAt: Int32Array.from(at) };
	const bedding = new Bedding(arrays, () => 0);
	const group = new Group();
	group.add(bedding.group);
	const far = (i: number) =>
		Math.max(...list.flatMap(({ ring }) => ring.map((p) => Math.abs(p[i]!))));
	room(group, [far(0), far(1)], Math.max(...list.map((b) => b.tall)) + 0.35);
	return Object.assign(group, {
		update(frame: Frame) {
			const { season } = frame.air;
			wear(season);
			bedding.season(season);
			plants.uEye.value.copy(frame.camera.position);
			bedding.update(frame);
		},
		dispose: () => bedding.dispose()
	});
}

/** A rectangle around the origin, its corners in the order the map writes them. */
export const plotOf = (long: number, wide: number): number[][] => [
	[-long / 2, -wide / 2],
	[long / 2, -wide / 2],
	[long / 2, wide / 2],
	[-long / 2, wide / 2]
];
