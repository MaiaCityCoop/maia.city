// Moulds whatever stands of stone in the city and writes it down for a small machine
// (engine/stream/stone): the far shapes of a set of buildings in one file, and for each building a
// file with its small parts and the bodies that are cut out of them.
//
//   bun munich/bake/tiles/stone/index.ts            all sets
//   bun munich/bake/tiles/stone/index.ts riverside  one of them
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { BufferGeometry } from 'three';
import type { Pt } from '../../../city/geo';
import { type Arrays, pack } from '../../../city/pack';
import type { Body } from '../../../engine/body';
import { heldBy } from '../../../engine/stream/stone/carver';
import { type FarMeta, type NearMeta, type Place, STEP } from '../../../engine/stream/stone/data';
import { bodiesTold, Row } from './told';
import { landmarks } from './landmarks';
import { riverside } from './riverside';
import { upon } from './upon';

export const STONE = new URL('../../../assets/tiles/stone/', import.meta.url).pathname;

/** One building of a set: as it is moulded in the whole city, and as it stops people there. */
export type Block = {
	name: string;
	at: Pt;
	reach: number;
	near?: number;
	shape(detail: 0 | 1): BufferGeometry;
	/** Its bodies by the name each lot of them has in the city (engine/mould). */
	bodies(): ReadonlyMap<string, readonly Body[]>;
};
export type Files = Map<string, { arrays: Arrays; meta: object }>;

/** Every set by its name, which is the name of the part of the city, too. */
export const SETS: Readonly<Record<string, () => readonly Block[]>> = { riverside, landmarks };

/** What else belongs into the folder of a set: shapes that are not of stone, file by file. */
export const ALSO: Readonly<Record<string, () => Files>> = { riverside: upon };

/** The name of a file: small letters and lines. */
export const fileOf = (name: string): string =>
	name
		.toLowerCase()
		.replaceAll('ß', 'ss')
		.replace(/[äöü]/g, (c) => `${{ ä: 'a', ö: 'o', ü: 'u' }[c]}e`)
		.replace(/[^a-z0-9]+/g, '-');

export function carve(blocks: readonly Block[]): Files {
	const out: Files = new Map();
	const far = new Row();
	const [places, each]: [Place[], number[]] = [[], []];
	for (const block of blocks) {
		const { name, at, reach, near } = block;
		const file = fileOf(name);
		if (['far', 'upon'].includes(file) || out.has(file))
			throw new Error(`two things are called ${file}`);
		const row = new Row();
		row.add(block.shape(1), STEP);
		const { arrays, lots } = bodiesTold(block.bodies());
		const whole = { arrays: { ...row.arrays(), ...arrays }, meta: { pieces: row.pieces, lots } };
		out.set(file, whole satisfies { meta: NearMeta; arrays: Arrays });
		each.push(far.add(block.shape(0)));
		places.push({
			...{ name, at: [...at], reach, file, bytes: heldBy(whole) },
			...(near !== undefined && { near })
		});
	}
	const meta: FarMeta = { pieces: far.pieces, places, each };
	return new Map([['far', { arrays: far.arrays(), meta }], ...out]);
}

/** Writes a set into its folder, in the place of what lay there, and says what it weighs. */
export function written(set: string, files: Files): string {
	const folder = `${STONE}${set}/`;
	mkdirSync(folder, { recursive: true });
	for (const old of readdirSync(folder)) if (old.endsWith('.bin')) rmSync(folder + old);
	return [...files]
		.map(([name, { arrays, meta }]) => {
			const file = gzipSync(pack(arrays, meta), { level: 9 });
			writeFileSync(`${folder}${name}.bin`, file);
			return `${name} ${(file.length / 1000).toFixed(0)} kB`;
		})
		.join(', ');
}

if (import.meta.main) {
	const asked = process.argv.slice(2);
	for (const [name, blocks] of Object.entries(SETS))
		if (!asked.length || asked.includes(name))
			console.log(name, written(name, new Map([...carve(blocks()), ...(ALSO[name]?.() ?? [])])));
}
