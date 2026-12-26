// Downloads the map of the city centre from Overture Maps (OpenStreetMap and others, on AWS Open
// Data) into munich/.cache, reading only the parts of each file that touch the extent.
//
//   bun munich/bake/fetch.ts
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { zstdDecompressSync } from 'node:zlib';
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import { EXTENT } from '../city/geo';

const RELEASE = '2026-12-16.0';
const HOST = 'https://overturemaps-us-west-2.s3.amazonaws.com';
export const CACHE = new URL('../.cache/', import.meta.url).pathname;
const TYPES = [
	'buildings/building',
	'buildings/building_part',
	'transportation/segment',
	'base/infrastructure',
	'base/land',
	'base/land_use',
	'base/water'
];

type Bbox = { xmin: number; xmax: number; ymin: number; ymax: number };
const compressors = {
	ZSTD: (input: Uint8Array, size: number) =>
		new Uint8Array(zstdDecompressSync(input)).subarray(0, size)
};

async function keysOf(type: string): Promise<string[]> {
	const [theme, name] = type.split('/');
	const prefix = `release/${RELEASE}/theme=${theme}/type=${name}/`;
	const xml = await (await fetch(`${HOST}/?list-type=2&prefix=${prefix}`)).text();
	return [...xml.matchAll(/<Key>([^<]+\.parquet)<\/Key>/g)].map((m) => m[1]!);
}

const touches = (b: Bbox) =>
	b.xmin < EXTENT.east && b.xmax > EXTENT.west && b.ymin < EXTENT.north && b.ymax > EXTENT.south;

async function rowsOf(key: string): Promise<Record<string, unknown>[]> {
	const file = await asyncBufferFromUrl({ url: `${HOST}/${key}` });
	const metadata = await parquetMetadataAsync(file);
	const out: Record<string, unknown>[] = [];
	let start = 0;
	for (const group of metadata.row_groups) {
		const end = start + Number(group.num_rows);
		const stat = (leaf: string, side: 'min_value' | 'max_value') =>
			Number(
				group.columns.find((c) => c.meta_data?.path_in_schema.join('.') === `bbox.${leaf}`)
					?.meta_data?.statistics?.[side]
			);
		const box = {
			xmin: stat('xmin', 'min_value'),
			xmax: stat('xmax', 'max_value'),
			ymin: stat('ymin', 'min_value'),
			ymax: stat('ymax', 'max_value')
		};
		if (touches(box)) {
			const rows = await parquetReadObjects({
				file,
				metadata,
				rowStart: start,
				rowEnd: end,
				compressors
			});
			out.push(...rows.filter((r) => touches(r.bbox as Bbox)));
		}
		start = end;
	}
	return out;
}

const plain = (_: string, v: unknown) => (typeof v === 'bigint' ? Number(v) : v);

if (import.meta.main) {
	mkdirSync(CACHE, { recursive: true });
	for (const type of TYPES) {
		const path = `${CACHE}${type.split('/')[1]}.json`;
		if (existsSync(path)) continue;
		const keys = await keysOf(type);
		const rows: Record<string, unknown>[] = [];
		const queue = [...keys];
		const worker = async () => {
			for (let key = queue.pop(); key; key = queue.pop()) rows.push(...(await rowsOf(key)));
		};
		await Promise.all(Array.from({ length: 12 }, worker));
		rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
		writeFileSync(path, JSON.stringify(rows, plain));
		console.log(`${type}: ${rows.length} rows from ${keys.length} files`);
	}
}
