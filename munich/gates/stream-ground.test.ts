// The ground out of its tiles is the ground of the whole map: every corner of every kerb, lane and
// lawn in the same place, paved the same way, though no tile knows the land or its neighbours.
import { expect, test } from 'bun:test';
import { WORDS, STEPS } from '../bake/tiles/ground/cells';
import { inBox, WORLD } from '../city/geo';
import type { TileId } from '../city/tile';
import { bending, type Block, block, facing, isOutside, piece, steps } from '../engine/ground/mesh';
import { bare, nothing } from '../engine/meadow/contract';
import { lying } from '../engine/meadow/lying';
import { greenIn, wideGreen } from '../engine/meadow/wide';
import { weightIn, weightOf } from '../engine/stream/contract';
import { WHOLE } from '../engine/stream/ground/data';
import { Lawns } from '../engine/stream/ground/lawns';
import { corner, far, files, laid, lots, whole } from './stream-ground/map';

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const map = () => whole().baked.ground.arrays;

/** As the card gets it; a face without any width looks nowhere. */
const looks = (n: number) => Math.trunc(n) || 0;
/** How many corners of a stretch of a tile are not those of the whole map, to a millimetre in height,
 * a tenth of one across, and one step of a hundred and twenty-seven in where they look. */
function unlike(id: TileId, quarter: number, b: Block): number {
	const { sheets, stretches, from } = laid(id);
	const [sheet] = sheets;
	const { first, many } = stretches[quarter]!;
	if (many !== b.index.length) return Math.max(many, b.index.length);
	const off = new Set<number>();
	for (let i = 0; i < many; i++) {
		const v = b.index[i]!;
		const { at, kind, way, upright, lean } = corner(sheet!, from, sheet!.index[first + i]!);
		const [x, y, z] = [b.pos[v * 3]!, b.pos[v * 3 + 1]!, b.pos[v * 3 + 2]!];
		const same =
			Math.abs(at[0] - x) < 1.1e-3 &&
			Math.abs(at[1] - y) < 0.6e-3 &&
			Math.abs(at[2] - z) < 1.1e-3 &&
			kind === b.what[v * 4] &&
			way === b.what[v * 4 + 1] &&
			Number(upright) === b.what[v * 4 + 2] &&
			Math.abs(lean[0] - looks(b.normal[v * 4]!)) <= 1 &&
			Math.abs(lean[1] - looks(b.normal[v * 4 + 2]!)) <= 1;
		if (!same) off.add(v);
	}
	return off.size;
}

test('corner by corner the tiles are the whole map', () => {
	const { land } = whole();
	const laying = { arrays: map(), height: land, isBent: bending(land) };
	const { fine, plain } = lots();
	const quarters = new Map<TileId, number>();
	const off: [string, string, number][] = [];
	let corners = 0;
	for (const [kind, all] of [
		['fine', fine],
		['plain', plain]
	] as const)
		for (const [id, lot] of [...all].sort(([a], [b]) => (a < b ? -1 : 1))) {
			const b = block(0, 0);
			for (const p of lot.pieces) piece(b, p, laying);
			for (const c of lot.steps) steps(b, c, laying);
			facing(b);
			corners += b.pos.length / 3;
			const tile = kind === 'fine' ? id : id.slice(0, WHOLE);
			const quarter = kind === 'fine' ? 0 : (quarters.get(tile) ?? 0);
			if (kind === 'plain') quarters.set(tile, quarter + 1);
			const wrong = unlike(tile, quarter, b);
			if (wrong) off.push([kind, id, wrong]);
		}
	expect(off).toEqual([]);
	expect(corners).toBeGreaterThan(1.2e6);
});

test('every piece of the map lies in one tile, and again only at the edge of the centre', () => {
	const { fine, plain } = lots();
	const [pieces, cells] = [map().pieces!, map().stepCells!];
	const seen = (of: 'pieces' | 'steps') => {
		const all: number[] = [];
		for (const lot of plain.values()) all.push(...lot[of]);
		for (const lot of fine.values()) all.push(...lot[of].slice(0, lot.own?.[of]));
		return all.sort((a, b) => a - b);
	};
	const every = (many: number, words: number) =>
		Array.from({ length: many / words }, (_, k) => k * words);
	expect(seen('pieces')).toEqual(every(pieces.length, WORDS));
	expect(seen('steps')).toEqual(every(cells.length, STEPS));
	// Where a quarter's kerbs take the place of its plain ground, nothing of that may be missing.
	for (const [id, lot] of fine) {
		const outside = (plain.get(id)?.pieces ?? []).filter((p) =>
			isOutside(
				pieces[p + 1]!,
				pieces[p + 2]! + pieces[p + 4]! / 2,
				pieces[p + 3]! + pieces[p + 4]! / 2
			)
		);
		expect(lot.pieces).toEqual(expect.arrayContaining(outside));
	}
});

test('a tile weighs what the list of all tiles says', () => {
	for (const note of far().tiles.filter((_, k) => k % 23 === 0)) {
		const kind = note.id.length === WHOLE ? 'plain' : 'fine';
		const { sheets, lawns, gaps, field } = laid(note.id);
		const card = sheets.reduce((sum, sheet) => sum + weightOf(sheet), 0);
		const lists = [lawns?.at, lawns?.bits, gaps?.at, gaps?.mm, field?.field];
		const page = lists.reduce((sum, list) => sum + (list?.byteLength ?? 0), 0);
		expect(weightIn(note, kind)).toEqual({ card, page });
	}
});

test('grass grows where the whole map lets it, and stands on the same ground', () => {
	const { land, shades } = whole();
	const lawns = new Lawns();
	for (const id of files().keys()) {
		if (!/^\d/.test(id)) continue;
		const own = laid(id);
		if (own.lawns) lawns.patch(own.lawns.at, own.lawns.bits, true);
		if (own.gaps) lawns.block(own.gaps.at, own.gaps.mm, true);
	}
	const [mine, theirs] = [greenIn(lawns.cover, shades), wideGreen(map(), shades)];
	const [lies, lay] = [lawns.lying(land), lying(map(), land)];
	const next = dice(7);
	let green = 0;
	let off = 0;
	for (let k = 0; k < 20_000; k++) {
		const x = WORLD.minX - 40 + next() * (WORLD.maxX - WORLD.minX + 80);
		const z = WORLD.minZ - 40 + next() * (WORLD.maxZ - WORLD.minZ + 80);
		const [a, b] = [mine(x, z, bare(nothing())), theirs(x, z, bare(nothing()))];
		if (b.edge > 0) green++;
		const same = (Object.keys(b) as (keyof typeof b)[]).every((name) => a[name] === b[name]);
		if (!same || lies(x, z) !== lay(x, z)) off++;
	}
	expect(off).toBe(0);
	expect(green).toBeGreaterThan(3000);
});

test('the far ground lies on the land, and sinks under everything', () => {
	const { land } = whole();
	const { sheet, kinds } = far();
	const [at, deep] = [sheet.rows[0]!.array, sheet.rows[1]!.array];
	let on = 0;
	for (let n = 0; n < deep.length; n++) {
		const [x, y, z] = [at[n * 3]!, at[n * 3 + 1]!, at[n * 3 + 2]!];
		if (!inBox(x, z, WORLD)) continue;
		if (Math.abs(y - land(x, z)) < 0.006) on++;
		expect(deep[n]!).toBeLessThan(land(x, z) - 2);
	}
	expect(on).toBeGreaterThan(33_000);
	expect(kinds.map((level) => level.length)).toEqual([2072576, 518144, 129536, 32384]);
});
