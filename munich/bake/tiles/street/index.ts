// Places everything that stands along the streets and writes it down for whoever has no time to plan
// a city (engine/stream/street/data.ts). It is the plan of the whole city, once with all its places
// and once without each: what a place clears away stands there until it comes.
//
//   bun munich/bake/tiles/street/index.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pack } from '../../../city/pack';
import { KINDS, type Thing } from '../../../engine/people/catalog';
import { CELL } from '../../../engine/people/drawn';
import { populate } from '../../../engine/people/plan';
import { cellOf } from '../../../engine/people/things';
import type { PartName } from '../../../engine/solid/register';
import { BRINGS, type StreetFile, SUMMER, TURN } from '../../../engine/stream/street/data';
import { wound } from '../../../engine/stream/wire';
import { Walls } from '../../../city/outlines';
import { CLEARS, readGreen } from '../green/map';

export const STREET = new URL('../../../assets/street/', import.meta.url).pathname;

/** A thing with the height of its foot, and whom it gives way to. */
export type Placed = Thing & { foot: number; whose: number };
export const keyOf = (t: Thing) =>
	`${t.kind} ${t.x.toFixed(3)} ${t.z.toFixed(3)} ${t.y.toFixed(3)} ${t.heading.toFixed(3)}`;

/** The furniture of the city without the places that are `left` out. */
export function furnished(left: ReadonlySet<PartName> = new Set()): Placed[] {
	const { baked, height, outlines } = readGreen(left);
	const { things, floor } = populate({ baked, height, walls: new Walls(outlines) });
	return things.map((t) => ({
		...t,
		foot: height(t.x, t.z) + floor.lift(t.x, t.z) + t.y,
		whose: t.summer ? SUMMER : 0
	}));
}

/** All that ever stands, and with which places. */
export function allThings(): Placed[] {
	const all = new Map(furnished().map((t) => [keyOf(t), t]));
	const whole = new Set(all.keys());
	(Object.keys(CLEARS) as PartName[]).forEach((name, k) => {
		const without = new Map(furnished(new Set([name])).map((t) => [keyOf(t), t]));
		for (const [key, t] of without) {
			if (whole.has(key)) continue;
			const it = all.get(key) ?? t;
			it.whose |= 1 << k;
			all.set(key, it);
		}
		for (const key of whole) if (!without.has(key)) all.get(key)!.whose |= 1 << (k + BRINGS);
	});
	return [...all.values()];
}

export function streetFile(all = allThings()): StreetFile {
	const row = [...all].sort((a, b) => cellOf(a) - cellOf(b));
	const cells = [...Map.groupBy(row, cellOf).values()];
	const corner = (v: number) => Math.floor(v / CELL);
	const looks = new Map<string, number>();
	const lookOf = ({ tint, trim }: Thing) => {
		const key = `${tint},${trim}`;
		if (!looks.has(key)) looks.set(key, looks.size);
		return looks.get(key)!;
	};
	const mm = (v: number) => Math.round(v * 1000);
	const [at, cellAt]: [number[], number[]] = [[], []];
	for (const cell of cells) {
		const low = Math.min(...cell.map(({ foot }) => mm(foot)));
		const [a, b] = [corner(cell[0]!.x), corner(cell[0]!.z)];
		cellAt.push(a, b, low);
		for (const t of cell) at.push(mm(t.x - a * CELL), mm(t.foot) - low, mm(t.z - b * CELL));
	}
	if (Math.max(...at.map(Math.abs)) > 65535)
		throw new Error('a square of the streets is too steep');
	const look = Uint16Array.from(row, lookOf);
	const turned = (v: number) => (((Math.round(v * TURN) % 65536) + 65536) % 65536) as number;
	return {
		meta: {
			looks: [...looks.keys()].map((key) => key.split(',').map(Number) as [number, number]),
			takers: Object.keys(CLEARS)
		},
		arrays: {
			...{ at: wound(at, 3), long: wound(row.map(({ long }) => Math.round(long * 100))) },
			...{ cellAt: Int32Array.from(cellAt), cellMany: Uint16Array.from(cells, (c) => c.length) },
			...{ look, turn: Uint16Array.from(row, ({ heading }) => turned(heading)) },
			kind: Uint8Array.from(row, ({ kind }) => KINDS.indexOf(kind)),
			whose: Uint8Array.from(row, ({ whose }) => whose),
			extra: Float32Array.from(row, ({ extra }) => extra)
		}
	};
}

if (import.meta.main) {
	const { arrays, meta } = streetFile();
	const file = gzipSync(pack(arrays, meta), { level: 9 });
	mkdirSync(STREET, { recursive: true });
	writeFileSync(`${STREET}things.bin`, file);
	const count = arrays.kind!.length;
	console.log(`${count} things, ${(file.length / 1000).toFixed(0)} kB, ${meta.looks.length} looks`);
}
