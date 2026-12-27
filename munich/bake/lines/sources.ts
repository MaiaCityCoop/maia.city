// The timetable files, in the order in which they are believed, and the day read from each.
import type { Kind } from '../../engine/lines';
import type { Source } from './feed';

/** Kinds of route as the operator numbers them: trams 900, buses 700 to 704, U-Bahn 402. */
const MVG: Record<string, Kind> = {
	'0': 'tram',
	'900': 'tram',
	'3': 'bus',
	'702': 'bus',
	'704': 'bus',
	'402': 'u'
};

export const SOURCES: (Source & { valid: string })[] = [
	{
		file: 'mvg-oct.zip',
		day: '2026-12-08',
		valid: 'until 12 December 2026',
		kindOf: ({ type }) => MVG[type]
	},
	{ file: 'mvv.zip', day: '2026-06-16', valid: 'June 2026', kindOf: () => 'bus' },
	{
		file: 'rv.zip',
		day: '2026-06-16',
		valid: 'June 2026',
		kindOf: ({ name }) => (/^S([1-8]|20)$/.test(name) ? 's' : undefined)
	}
];
