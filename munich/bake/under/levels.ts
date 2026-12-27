// How deep each mapped level of a station lies, in metres under the street at its middle, and the
// few places where the map's level is missing or means something else. Platform levels come from
// places.ts; the floors between them are set so that the mapped stairs climb at a real angle.
import type { Folder } from '../../engine/under/places';

export type Levels = {
	/** The part of the map that belongs to the station. */
	box: [number, number, number, number];
	depth: Record<number, number>;
	/** Inside this box a way on level `of` (0 where the map names none) really lies on level `is`. */
	fix?: { box: [number, number, number, number]; of: number; is: number }[];
	/** Flights whose floors the map leaves out: lower level, upper level, which end is the lower. */
	known?: Record<string, [number, number, 'first' | 'last']>;
	/** Flights drawn twice, as two halves of one that is there already. */
	skip?: string[];
};

export const LEVELS: Record<Folder, Levels> = {
	marienplatz: {
		box: [-180, -140, 100, 62],
		depth: { 0: 0, [-1]: 5.2, [-2]: 10.4, [-3]: 15.7, [-4]: 22.5 },
		known: { '29d48c': [-2, -1, 'last'] }
	},
	karlsplatz: {
		box: [-890, -410, -525, -145],
		depth: { 0: 0, [-1]: 5.4, [-2]: 10.6, [-3]: 15.5, [-4]: 20.8, [-5]: 25 },
		fix: [
			// The fountain's court: the ways between two flights have no level on the map.
			{ box: [-760, -196, -735, -168], of: 0, is: -1 }
		]
	},
	odeonsplatz: {
		box: [-70, -780, 225, -545],
		depth: { 0: 0, [-1]: 5, [-2]: 10.8, [-3]: 23.6, [-5]: 23.6 },
		fix: [
			// Beside the upper platform level -3 is the landing at that platform's own height.
			{ box: [155, -612, 185, -578], of: -3, is: -2 }
		]
	},
	'sendlinger-tor': {
		box: [-760, 375, -535, 525],
		depth: { 0: 0, [-1]: 4.9, [-2]: 10.4, [-3]: 19.7, [-4]: 19.7 },
		known: {
			d5468d: [-2, -1, 'first'],
			f1856f: [-2, -1, 'first'],
			'4dde3c': [-2, -1, 'first'],
			'3d1624': [-2, -1, 'first'],
			'168986': [-2, -1, 'first'],
			'4640d6': [-2, -1, 'last'],
			c7462d: [-2, -1, 'last'],
			d836e6: [-2, -1, 'first']
		}
	},
	isartor: {
		box: [425, 230, 660, 440],
		depth: { 0: 0, [-1]: 5.2, [-2]: 14 },
		known: { '4e382b': [-2, -1, 'first'], bb136c: [-2, -1, 'last'] },
		skip: ['6d40a0', 'dd4916', 'bed962', '2bbef6', '7e706f']
	}
};
