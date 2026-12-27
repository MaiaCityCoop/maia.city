// Writes what the scan found as two lists, worst first: ghosts and invisible walls. The head says
// how much of the city was looked at, for a scan is a sample and no count of the whole.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Fault } from './faults';
import { ALL, TILE, type Tile } from './tiles';

type Row = { tile: Tile; faults: Omit<Fault, 'cells'>[] };

export function writeLists(folder: string, files: readonly string[]): void {
	const rows = files.flatMap((file) =>
		readFileSync(file, 'utf8')
			.split('\n')
			.filter(Boolean)
			.map((line) => JSON.parse(line) as Row)
	);
	mkdirSync(folder, { recursive: true });
	const free = rows.filter(({ tile }) => tile.name.startsWith('drawn'));
	const share = ((free.length / ALL) * 100).toFixed(2);
	const on =
		`${rows.length} squares of ${TILE} m: ${rows.length - free.length} places by name and ` +
		`${free.length} drawn by a fixed seed over the whole world, ${share} % of its area`;
	for (const [kind, name, says] of [
		['ghost', 'ghosts', 'drawn between 0.4 and 1.6 m over the ground and a walker walks through'],
		['wall', 'invisible-walls', 'a walker is stopped and nothing is drawn within 45 cm']
	] as const) {
		const list = rows
			.flatMap(({ tile, faults }) =>
				faults.filter((f) => f.kind === kind).map((f) => ({ ...f, tile }))
			)
			.sort((a, b) => b.area - a.area);
		const by = new Map<string, number>();
		for (const { of } of list) by.set(of, (by.get(of) ?? 0) + 1);
		const parts = [...by].sort((a, b) => b[1] - a[1]).map(([of, n]) => `   ${n} ${of || '?'}`);
		const hit = new Set(list.map((f) => f.tile.name)).size;
		const among = list.filter((f) => f.tile.name.startsWith('drawn')).length;
		const text = [
			`${name}: ${list.length} in ${hit} of ${on}; ${among} of them in the drawn squares.`,
			`Counted: ${says}.`,
			'How many by the part they belong to:',
			...parts,
			'x, z: square metres, breadth by depth by height, part [square]',
			...list.map(
				(f) =>
					`${f.x}, ${f.z}: ${f.area} m2, ${f.wide} x ${f.deep} x ${f.high} m, ${f.of || '?'} [${f.tile.name}]`
			)
		].join('\n');
		writeFileSync(`${folder}/${name}.txt`, `${text}\n`);
		console.log(text.split('\n')[0]);
	}
}
