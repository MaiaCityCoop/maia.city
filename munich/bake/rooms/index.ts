// Bakes the light of rooms into munich/assets/room-<name>.bin.
//
//   bun munich/bake/rooms/index.ts [--quick] <room> [...]
//
// A room's photographs, if it has any, are packed beside it as room-<name>-pictures.bin.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pack } from '../../city/pack';
import { ROOMS, type RoomName } from '../../engine/rooms/contract';
import { ground } from '../../gates/read';
import { roomNamed } from '../../engine/rooms/named';
import { bakeRoom, FULL, QUICK } from './bake';

const ROOT = new URL('../../', import.meta.url).pathname;
const args = process.argv.slice(2);
const names = args.filter((a) => !a.startsWith('--')) as RoomName[];
if (!names.length) throw new Error(`say which: ${ROOMS.join(', ')} or test`);

for (const name of names) {
	const room = roomNamed(name);
	const { meta, bytes, triangles, patches } = bakeRoom(
		room,
		ground(),
		args.includes('--quick') ? QUICK : FULL
	);
	writeFileSync(`${ROOT}assets/room-${name}.bin`, bytes);
	console.log(
		`room-${name}.bin ${(bytes.length / 1024).toFixed(0)} kB, ${meta.size.join(' x ')} points ` +
			`${meta.cell} m apart, ${triangles} triangles, ${patches} patches, ` +
			`${((meta.rays ?? 0) / 1e6).toFixed(1)} M rays, ${meta.took} s`
	);
	console.log(meta.sets.map((s) => `${s.name} ${s.key.toPrecision(2)}`).join('  '));
	pictures(name, room.pictures ?? []);
}
ready();

/** Which rooms are lit, so that the city asks for no file that does not exist. */
function ready(): void {
	const lit = ROOMS.filter((name) => existsSync(`${ROOT}assets/room-${name}.bin`));
	const list = lit.map((name) => `'${name}'`).join(', ');
	writeFileSync(
		`${ROOT}engine/rooms/ready.ts`,
		`// Written by bake/rooms/index.ts: the rooms whose light is baked. Their doors stand open.\n` +
			`export const READY: readonly string[] = [${list}];\n`
	);
}

function pictures(name: string, files: string[]): void {
	if (!files.length) return;
	const folder = `${ROOT}engine/rooms/${name}/pictures/`;
	if (!existsSync(`${folder}pictures.md`))
		throw new Error(`${folder}pictures.md has to say where each picture comes from`);
	const arrays = Object.fromEntries(
		files.map((f) => [f, new Uint8Array(readFileSync(folder + f))] as const)
	);
	const bytes = gzipSync(pack(arrays, { room: name }));
	writeFileSync(`${ROOT}assets/room-${name}-pictures.bin`, bytes);
	console.log(`room-${name}-pictures.bin ${(bytes.length / 1024).toFixed(0)} kB`);
}
