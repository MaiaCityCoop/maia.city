import type { Room, RoomName } from './contract';
import { LIST } from './list';
import { room as test } from './test';

/** A room by its name; the plain test room stands in no city but can be baked and looked at. */
export function roomNamed(name: RoomName | (string & {})): Room {
	const room = [...LIST, test].find((r) => r.name === name);
	if (!room) throw new Error(`no room named ${name}`);
	return room;
}
