// The ground as one seamless puzzle: every square metre belongs to exactly one surface, so nothing
// flickers and nothing overlaps. Cut into cells, small ones in the centre.
import { CORE, WORLD, type Box } from '../city/geo';
import { SURFACES, type Surface } from '../city/layers';
import type { Arrays } from '../city/pack';
import {
	boundsOf,
	boxPath,
	combine,
	overlaps,
	toPath,
	triangulate,
	widen,
	type Paths
} from './clip';
import { linesOfRow, polygonsOf, rows, type Row } from './source';

const CORE_CELL = 64;
const FAR_CELL = 256;
type Shape = { box: Box; paths: Paths };

const LAND: Record<string, Surface> = {
	grass: 'grass',
	park: 'grass',
	garden: 'grass',
	meadow: 'grass',
	flowerbed: 'grass',
	cemetery: 'grass',
	recreation_ground: 'grass',
	village_green: 'grass',
	traffic_island: 'grass',
	wood: 'wood',
	forest: 'wood',
	scrub: 'wood',
	pedestrian: 'plaza',
	plaza: 'plaza',
	pitch: 'path',
	playground: 'path',
	track: 'path'
};
const RIVER_WIDTH: Record<string, number> = { river: 14, stream: 3.5, canal: 6, ditch: 1.5 };

const areaOf = (row: Row): Paths => polygonsOf(row.geometry).flatMap((p) => p.map(toPath));

export function gather(streets: Map<Surface, Paths[]>): Map<Surface, Shape[]> {
	const out = new Map<Surface, Shape[]>(SURFACES.map((s) => [s, []]));
	const put = (s: Surface, paths: Paths) => {
		if (paths.length) out.get(s)!.push({ box: boundsOf(paths), paths });
	};
	for (const [surface, list] of streets) for (const paths of list) put(surface, paths);
	for (const row of [...rows('land_use'), ...rows('land')]) {
		const surface = LAND[String(row.class)];
		if (surface) put(surface, combine('union', areaOf(row)));
	}
	for (const row of rows('water')) {
		if (row.geometry.type.includes('Polygon')) put('water', combine('union', areaOf(row)));
		else if (!(row.level_rules as { value: number }[] | null)?.some((l) => l.value < 0))
			for (const line of linesOfRow(row.geometry))
				put('water', widen(line, RIVER_WIDTH[String(row.class)] ?? 3, 0.1));
	}
	return out;
}

const inside = (a: Box, b: Box) =>
	a.minX >= b.minX && a.maxX <= b.maxX && a.minZ >= b.minZ && a.maxZ <= b.maxZ;

export function cells(): { box: Box; core: boolean }[] {
	const out: { box: Box; core: boolean }[] = [];
	const cut = (b: Box, size: number, core: boolean) => {
		for (let x = b.minX; x < b.maxX; x += size)
			for (let z = b.minZ; z < b.maxZ; z += size)
				out.push({ box: { minX: x, minZ: z, maxX: x + size, maxZ: z + size }, core });
	};
	cut(CORE, CORE_CELL, true);
	const far: { box: Box; core: boolean }[] = [];
	for (let x = WORLD.minX; x < WORLD.maxX; x += FAR_CELL)
		for (let z = WORLD.minZ; z < WORLD.maxZ; z += FAR_CELL) {
			const box = { minX: x, minZ: z, maxX: x + FAR_CELL, maxZ: z + FAR_CELL };
			if (inside(box, CORE)) continue;
			if (!overlaps(box, CORE)) {
				far.push({ box, core: false });
				continue;
			}
			// A cell across the edge of the centre: only the small cells outside it.
			for (let i = 0; i < FAR_CELL; i += CORE_CELL)
				for (let j = 0; j < FAR_CELL; j += CORE_CELL) {
					const small = {
						minX: x + i,
						minZ: z + j,
						maxX: x + i + CORE_CELL,
						maxZ: z + j + CORE_CELL
					};
					if (!overlaps(small, CORE)) far.push({ box: small, core: false });
				}
		}
	return [...out, ...far];
}

/** Splits one cell between the surfaces. Exported so a gate can prove nothing overlaps. */
export function cutCell(box: Box, shapes: Map<Surface, Shape[]>): Map<Surface, Paths> {
	const frame = [boxPath(box)];
	const out = new Map<Surface, Paths>();
	let taken: Paths = [];
	for (const surface of SURFACES) {
		const here =
			surface === 'pavement'
				? frame
				: combine(
						'and',
						shapes
							.get(surface)!
							.filter((s) => overlaps(s.box, box))
							.flatMap((s) => s.paths),
						frame
					);
		const own = here.length && taken.length ? combine('minus', here, taken) : here;
		if (!own.length) continue;
		out.set(surface, own);
		taken = combine('union', [...taken, ...own]);
	}
	return out;
}

export function bakeGround(streets: Map<Surface, Paths[]>): { arrays: Arrays; meta: object } {
	const shapes = gather(streets);
	const pieces: number[] = [];
	const xz: number[] = [];
	const index: number[] = [];
	const squareMetres: Partial<Record<Surface, number>> = {};
	const all = cells();
	for (const { box, core } of all) {
		const scale = 65535 / (box.maxX - box.minX);
		for (const [surface, paths] of cutCell(box, shapes)) {
			const tri = triangulate(paths);
			if (!tri.index.length) continue;
			pieces.push(
				SURFACES.indexOf(surface),
				core ? 1 : 0,
				box.minX,
				box.minZ,
				box.maxX - box.minX,
				xz.length / 2,
				tri.xz.length / 2,
				index.length,
				tri.index.length
			);
			for (let i = 0; i < tri.xz.length; i += 2)
				xz.push(
					Math.round((tri.xz[i]! - box.minX) * scale),
					Math.round((tri.xz[i + 1]! - box.minZ) * scale)
				);
			for (const i of tri.index) index.push(i);
			squareMetres[surface] = (squareMetres[surface] ?? 0) + areaOfTri(tri.xz, tri.index);
		}
	}
	return {
		meta: { cells: all.length, squareMetres },
		arrays: {
			pieces: new Int32Array(pieces),
			xz: new Uint16Array(xz),
			index: new Uint32Array(index)
		}
	};
}

function areaOfTri(xz: number[], index: number[]): number {
	let sum = 0;
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [index[i]! * 2, index[i + 1]! * 2, index[i + 2]! * 2];
		sum +=
			Math.abs(
				(xz[b]! - xz[a]!) * (xz[c + 1]! - xz[a + 1]!) -
					(xz[c]! - xz[a]!) * (xz[b + 1]! - xz[a + 1]!)
			) / 2;
	}
	return sum;
}
