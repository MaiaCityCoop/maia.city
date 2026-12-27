// Bakes the light of rooms into munich/assets/room-<name>.bin.
//
//   bun munich/bake/rooms/index.ts [--quick] <room> [...]
import { existsSync, writeFileSync } from 'node:fs';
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
