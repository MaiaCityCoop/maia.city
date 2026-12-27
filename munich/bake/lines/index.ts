// Bakes the official timetables into assets/lines.bin: every line that touches the city, both ways.
// The same files give the same bytes.
//
//   bun munich/bake/lines/index.ts
//
// The files lie in munich/.cache/lines and are not committed: Munich's own operator (MVG, CC BY
// 4.0), the regional buses (MVV, CC BY) and rail in Germany (gtfs.de from DELFI, CC BY 4.0).
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { readOutlines, Walls } from '../../city/outlines';
import { unpack } from '../../city/pack';
import type { Kind } from '../../engine/lines';
import { changed, chosen } from './choose';
import { DECEMBER } from './december';
import { readFeed, type Pattern, type Source } from './feed';
import { Book } from './pack';
import { Ground } from './patch';
import { SOURCES } from './sources';
import { placeStands } from './stands';
import { placeLetters } from './stations';

const FOLDER = new URL('../../.cache/lines', import.meta.url).pathname;
const ASSETS = new URL('../../assets/', import.meta.url).pathname;
const KINDS: Kind[] = ['tram', 'bus', 'u', 's'];

const order = (a: Pattern, b: Pattern) =>
	KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) ||
	a.line.localeCompare(b.line, 'de', { numeric: true }) ||
	b.starts.length - a.starts.length ||
	a.sign.localeCompare(b.sign, 'de');

/** A regional file may name city lines too: the operator's own file, read first, wins. */
function allPatterns(sources: (Source & { valid: string })[]): Pattern[] {
	const out: Pattern[] = [];
	for (const source of sources) {
		const known = new Set(out.map((p) => p.kind + p.line));
		out.push(...readFeed(FOLDER, source).filter((p) => !known.has(p.kind + p.line)));
	}
	return out;
}

const asset = (name: string) =>
	unpack(new Uint8Array(gunzipSync(readFileSync(`${ASSETS}${name}.bin`))).buffer);
const baked = (name: string) => asset(name).arrays;

/** The streets as they are baked: a stop stands on their pavement. */
const streets = () =>
	new Ground(baked('ground'), baked('props'), new Walls(readOutlines(baked('buildings'))));

export function bakeLines(): void {
	const { kept, left } = chosen(changed(allPatterns(SOURCES), DECEMBER));
	kept.sort(order);
	const book = new Book();
	for (const p of kept) book.add(p);
	const signs = [...book.signs.values()];
	const ground = streets();
	const { stands, lost } = placeStands(ground, signs);
	const letters = placeLetters(ground, kept, asset('streets'), asset('under'));
	const valid = Object.fromEntries(SOURCES.map((s) => [s.file, s.valid]));
	const file = gzipSync(book.pack(stands, [...book.signs.keys()], letters, valid), { level: 9 });
	writeFileSync(`${ASSETS}lines.bin`, file);
	const lines = new Set(kept.map((p) => p.kind + p.line)).size;
	const size = (file.length / 1024).toFixed(1);
	console.log(`lines: ${size} KB, ${lines} lines, ${kept.length} ways, ${stands.length} stops`);
	console.log(`  shelters ${stands.filter((s) => s.shelter).length}, no room: ${lost.join(', ')}`);
	console.log(`  signs of the U-Bahn and S-Bahn: ${letters.length}`);
	for (const p of left.sort(order))
		console.log(
			`  left out: ${p.starts.length} x ${p.line} ${p.calls[0]!.name} - ${p.calls.at(-1)!.name}`
		);
}

if (import.meta.main) bakeLines();
