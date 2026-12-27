// The stations the trains pass, how deep their platforms lie under the street, and how sure that
// number is. `sourced` stands in a published source, `calculated` follows from a published length of
// an escalator or from mapped stairs at 30 degrees, `assumed` is the usual depth of its level.
//
// Sources: u-bahn-muenchen.de (Karlsplatz about 25 m and the network's lowest place, about 36 m, on
// the way to Odeonsplatz; its escalator to Lenbachplatz 56.5 m long and 20.63 m high; Marienplatz 22
// to 23 m; Sendlinger Tor "just under 20 m"; Hauptbahnhof U1/U2 24 to 25 m, U4/U5 15.7 m; the
// escalator at Odeonsplatz U4/U5 52.8 m long); Wikipedia (S-Bahn platforms 210 m long and 0.96 m high).
export type System = 'u' | 's';
export type Sure = 'sourced' | 'calculated' | 'assumed';
export type Place = {
	key: string;
	/** As it stands on the walls. */
	title: string;
	system: System;
	/** The level of its platforms on the map. Two S-Bahn tracks at Marienplatz have one each. */
	level: number;
	/** Metres from the street down to the platform's edge. */
	depth: number;
	sure: Sure;
	/** The folder in stations/ that builds it; without one it is drawn plain. */
	folder?: Folder;
};
export const FOLDERS = [
	'marienplatz',
	'karlsplatz',
	'odeonsplatz',
	'sendlinger-tor',
	'isartor'
] as const;
export type Folder = (typeof FOLDERS)[number];

const place = (
	key: string,
	title: string,
	system: System,
	level: number,
	depth: number,
	sure: Sure,
	folder?: Folder
): Place => ({ key, title, system, level, depth, sure, folder });

const STACHUS = 'Karlsplatz (Stachus)';

export const PLACES: Place[] = [
	place('giselastrasse', 'Giselastraße', 'u', -2, 11, 'assumed'),
	place('universitaet', 'Universität', 'u', -2, 11, 'assumed'),
	place('odeonsplatz-u36', 'Odeonsplatz', 'u', -2, 10.8, 'calculated', 'odeonsplatz'),
	place('marienplatz-u', 'Marienplatz', 'u', -4, 22.5, 'sourced', 'marienplatz'),
	place('sendlinger-tor-u36', 'Sendlinger Tor', 'u', -2, 10.4, 'calculated', 'sendlinger-tor'),
	place('goetheplatz', 'Goetheplatz', 'u', -2, 10, 'assumed'),
	place('poccistrasse', 'Poccistraße', 'u', -2, 11, 'assumed'),
	place('implerstrasse', 'Implerstraße', 'u', -2, 11, 'assumed'),
	place('josephsplatz', 'Josephsplatz', 'u', -2, 12, 'assumed'),
	place('theresienstrasse', 'Theresienstraße', 'u', -2, 11, 'assumed'),
	place('koenigsplatz', 'Königsplatz', 'u', -2, 12, 'assumed'),
	place('maillingerstrasse', 'Maillingerstraße', 'u', -2, 13, 'assumed'),
	place('stiglmaierplatz', 'Stiglmaierplatz', 'u', -2, 13, 'assumed'),
	place('hauptbahnhof-u12', 'Hauptbahnhof', 'u', -4, 24.5, 'sourced'),
	place('sendlinger-tor-u12', 'Sendlinger Tor', 'u', -3, 19.7, 'sourced', 'sendlinger-tor'),
	place('fraunhoferstrasse', 'Fraunhoferstraße', 'u', -2, 18, 'assumed'),
	place('kolumbusplatz', 'Kolumbusplatz', 'u', -2, 14, 'assumed'),
	place('schwanthalerhoehe', 'Schwanthalerhöhe', 'u', -2, 15, 'assumed'),
	place('theresienwiese', 'Theresienwiese', 'u', -2, 13, 'assumed'),
	place('hauptbahnhof-u45', 'Hauptbahnhof', 'u', -2, 15.7, 'sourced'),
	place('karlsplatz-u', STACHUS, 'u', -5, 25, 'sourced', 'karlsplatz'),
	place('odeonsplatz-u45', 'Odeonsplatz', 'u', -3, 23.6, 'calculated', 'odeonsplatz'),
	place('lehel', 'Lehel', 'u', -2, 20, 'assumed'),
	place('max-weber-platz', 'Max-Weber-Platz', 'u', -3, 24, 'assumed'),
	place('hauptbahnhof-s', 'Hauptbahnhof', 's', -2, 12.5, 'assumed'),
	place('karlsplatz-s', STACHUS, 's', -3, 15.5, 'calculated', 'karlsplatz'),
	place('marienplatz-s1', 'Marienplatz', 's', -2, 10.4, 'calculated', 'marienplatz'),
	place('marienplatz-s2', 'Marienplatz', 's', -3, 15.7, 'calculated', 'marienplatz'),
	place('isartor', 'Isartor', 's', -2, 14, 'calculated', 'isartor'),
	place('rosenheimer-platz', 'Rosenheimer Platz', 's', -2, 24, 'assumed')
];
export const placeOf = (key: string): Place => {
	const found = PLACES.find((p) => p.key === key);
	if (!found) throw new Error(`no station named ${key}`);
	return found;
};

/** Platform over the rail's head: from the map's tags and Wikipedia. */
export const RISE = { u: 1.0, s: 0.96 } as const;
/** Half a train's width and the gap to the platform: 2.90 m (sourced) and 3.02 m wide. */
export const EDGE = { u: 1.53, s: 1.6 } as const;
/** How long the platforms are used by a train: 115 m (sourced), 3 units of 67.4 m (assumed). */
export const TRAIN = { u: 115, s: 202 } as const;
