// Where the trains run, as places on the map: every track is one direction of one line pair, named
// by the stop positions it passes, west or north end first in the direction of travel. The path
// between them is found on the mapped rails. Coordinates are metres east and south of Marienplatz.
// Which lines run on a track, how often and where to is not told here: timetable.ts finds it in the
// official files. At its anchor station trains leave at the very second the timetable gives.
import type { Pt } from '../../city/geo';

export type Via = { station: string; at: Pt };
export type Route = {
	name: string;
	system: 'u' | 's';
	anchor: string;
	vias: Via[];
	/** The route whose rails and platforms it shares until the two part. */
	along?: string;
};

const vias = (list: string): Via[] =>
	list.split(';').map((item) => {
		const [station = '', at = ''] = item.trim().split(' ');
		return { station, at: at.split(',').map(Number) as Pt };
	});

/** Stop positions as mapped. Trains keep right, which the gate checks against the platforms. */
export const ROUTES: Route[] = [
	{
		name: 'u36-south',
		system: 'u',
		anchor: 'marienplatz-u',
		vias: vias(
			'giselastrasse 628,-2132; universitaet 414,-1442; odeonsplatz-u36 180,-661; marienplatz-u -20,-62; sendlinger-tor-u36 -657,437; goetheplatz -1340,914; poccistrasse -1883,1317; implerstrasse -2024,1919'
		)
	},
	{
		name: 'u36-north',
		system: 'u',
		anchor: 'marienplatz-u',
		vias: vias(
			'implerstrasse -2008,1913; poccistrasse -1874,1329; goetheplatz -1331,925; sendlinger-tor-u36 -652,448; marienplatz-u 73,-34; odeonsplatz-u36 195,-658; universitaet 426,-1439; giselastrasse 641,-2129'
		)
	},
	{
		name: 'u28-south',
		system: 'u',
		anchor: 'sendlinger-tor-u12',
		vias: vias(
			'josephsplatz -634,-2036; theresienstrasse -826,-1575; koenigsplatz -919,-850; hauptbahnhof-u12 -1076,-291; sendlinger-tor-u12 -659,448; fraunhoferstrasse -100,901; kolumbusplatz 81,1947'
		)
	},
	{
		name: 'u28-north',
		system: 'u',
		anchor: 'sendlinger-tor-u12',
		vias: vias(
			'kolumbusplatz 93,1945; fraunhoferstrasse -90,893; sendlinger-tor-u12 -606,425; hauptbahnhof-u12 -1072,-291; koenigsplatz -908,-846; theresienstrasse -815,-1570; josephsplatz -621,-2033'
		)
	},
	{
		name: 'u17-south',
		system: 'u',
		anchor: 'sendlinger-tor-u12',
		vias: vias(
			'maillingerstrasse -2227,-1394; stiglmaierplatz -1376,-1159; hauptbahnhof-u12 -1087,-292; sendlinger-tor-u12 -659,448; fraunhoferstrasse -100,901; kolumbusplatz 81,1947'
		)
	},
	{
		name: 'u17-north',
		system: 'u',
		anchor: 'sendlinger-tor-u12',
		vias: vias(
			'kolumbusplatz 93,1945; fraunhoferstrasse -90,893; sendlinger-tor-u12 -606,425; hauptbahnhof-u12 -1059,-290; stiglmaierplatz -1374,-1172; maillingerstrasse -2224,-1406'
		)
	},
	{
		name: 'u45-east',
		system: 'u',
		anchor: 'odeonsplatz-u45',
		vias: vias(
			'schwanthalerhoehe -2564,410; theresienwiese -1724,198; hauptbahnhof-u45 -1148,-204; karlsplatz-u -618,-323; odeonsplatz-u45 62,-593; lehel 910,-244; max-weber-platz 1726,200'
		)
	},
	{
		name: 'u45-west',
		system: 'u',
		anchor: 'odeonsplatz-u45',
		vias: vias(
			'max-weber-platz 1727,186; lehel 943,-256; odeonsplatz-u45 69,-618; karlsplatz-u -635,-337; hauptbahnhof-u45 -1126,-220; theresienwiese -1740,187; schwanthalerhoehe -2564,394'
		)
	},
	{
		name: 's-east',
		system: 's',
		anchor: 'marienplatz-s1',
		vias: vias(
			'hauptbahnhof-s -1135,-419; karlsplatz-s -732,-222; marienplatz-s1 4,33; isartor 569,363; rosenheimer-platz 1303,918'
		)
	},
	{
		name: 's-west',
		system: 's',
		anchor: 'marienplatz-s2',
		vias: vias(
			'rosenheimer-platz 1313,908; isartor 576,354; marienplatz-s2 5,31; karlsplatz-s -723,-235; hauptbahnhof-s -1135,-430'
		)
	}
];
/** A track goes on this far past its first and last station, so a train fades into the dark. */
export const BEYOND = { u: 260, s: 420 } as const;
