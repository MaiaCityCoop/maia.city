// What changed with the timetable of 13 December 2026, laid over the last file that can be had,
// which is valid until 12 December. WHEN A NEWER FILE ARRIVES: put it into munich/.cache/lines,
// set its name and a day in sources.ts, empty this table and bake. Nothing else has to change.
//
// NOT IN HERE, because their new ways are in no file we can reach: the inner city buses X30, 52,
// 54, 58, 68, 100, 132, 153, 187 and 199 were rearranged, and 64, 101 and 133 are new. The city
// shows the old lines as they ran until 12 December and leaves out the new ones.
// The U7 runs on school days in the rush hours only; the file of December already says so.
import type { Kind } from '../../engine/lines';

export type Changes = {
	/** Two lines change their branches beyond the stop `at`, which both serve. */
	swapped: { kind: Kind; lines: [string, string]; at: string; branches: [string, string] }[];
	/** A short run that no longer runs in these hours. */
	thinned: { kind: Kind; line: string; ends: [string, string]; hours: number[] }[];
	renamed: [string, string][];
};

export const DECEMBER: Changes = {
	swapped: [
		{
			kind: 'tram',
			lines: ['19', '21'],
			at: 'Maximilianeum',
			// Where the eastern branches end: the old 19 at Berg am Laim, the old 21 at St.-Veit-Straße.
			branches: ['Berg am Laim Bf.', 'St.-Veit-Straße']
		}
	],
	thinned: [
		{
			kind: 'tram',
			line: '25',
			ends: ['Max-Weber-Platz', 'Großhesseloher Brücke'],
			hours: [9, 10, 11, 12]
		}
	],
	renamed: [['Tierpark (Alemannenstr.)', 'Tierpark Hellabrunn']]
};
