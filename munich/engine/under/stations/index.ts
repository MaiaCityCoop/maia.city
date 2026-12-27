// All stations as rooms, one for every floor. A station that has a folder is built there; its
// index.ts exports `station`, and whoever makes it real changes nothing outside of his folder.
import type { Room } from '../../rooms/contract';
import type { Ways } from '../data';
import type { Folder } from '../places';
import type { Floor } from '../plan';
import { station as isartor } from './isartor';
import { station as karlsplatz } from './karlsplatz';
import { station as marienplatz } from './marienplatz';
import { station as odeonsplatz } from './odeonsplatz';
import { plainRoom } from './plain';
import { station as sendlingerTor } from './sendlinger-tor';

export type Station = {
	folder: Folder;
	/** One of its floors as a room; `floor.name` tells which, as in `marienplatz-4`. */
	room(floor: Floor, ways: Ways): Room;
};

const STATIONS: Record<Folder, Station> = {
	marienplatz,
	karlsplatz,
	odeonsplatz,
	'sendlinger-tor': sendlingerTor,
	isartor
};

export const roomFor = (floor: Floor, ways: Ways): Room =>
	floor.folder ? STATIONS[floor.folder].room(floor, ways) : plainRoom(floor, ways);

export function roomOf(name: string, ways: Ways): Room {
	const floor = ways.floors.find((f) => f.name === name);
	if (!floor)
		throw new Error(`no floor ${name}; there are ${ways.floors.map((f) => f.name).join(', ')}`);
	return roomFor(floor, ways);
}
