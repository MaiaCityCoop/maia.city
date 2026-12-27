// The lines under the city: their colours, where they go and how often. Lines and ends as they run
// since December 2024 (S5 in the tunnel, S7 not); the seconds between trains are set here so that
// the hour's headways come out right, they are not the printed timetable. A weekday is assumed.
export type LineName =
	| 'U1'
	| 'U2'
	| 'U3'
	| 'U4'
	| 'U5'
	| 'U6'
	| 'U7'
	| 'S1'
	| 'S2'
	| 'S3'
	| 'S4'
	| 'S5'
	| 'S6'
	| 'S8';

/** Colours of the network map, sRGB; the U7 has two, S8 black writes in yellow. */
export const COLOURS: Record<LineName, { fill: number; also?: number; ink: number }> = {
	U1: { fill: 0x438136, ink: 0xffffff },
	U2: { fill: 0xc40c37, ink: 0xffffff },
	U3: { fill: 0xf36e31, ink: 0xffffff },
	U4: { fill: 0x0ab38d, ink: 0xffffff },
	U5: { fill: 0xb8740e, ink: 0xffffff },
	U6: { fill: 0x006cb3, ink: 0xffffff },
	U7: { fill: 0x438136, also: 0xc40c37, ink: 0xffffff },
	S1: { fill: 0x16bae7, ink: 0xffffff },
	S2: { fill: 0x76b82a, ink: 0xffffff },
	S3: { fill: 0x951b81, ink: 0xffffff },
	S4: { fill: 0xe30613, ink: 0xffffff },
	S5: { fill: 0x005e82, ink: 0xffffff },
	S6: { fill: 0x00975f, ink: 0xffffff },
	S8: { fill: 0x1d1d1b, ink: 0xffcc00 }
};

/** One train in every round of the timetable. */
export type Slot = {
	line: LineName;
	to: string;
	/** Seconds into the round at which it reaches the track's anchor station. */
	at: number;
	/** Runs all day, or only when everyone does. */
	when: 'day' | 'rush';
};
export type Timetable = { anchor: string; round: number; slots: Slot[] };

const slot = (at: number, line: LineName, to: string, when: Slot['when'] = 'day'): Slot => ({
	line,
	to,
	at,
	when
});

/** The U-Bahn repeats every ten minutes, the S-Bahn every twenty with up to thirty trains an hour. */
export const TIMETABLE: Record<string, Timetable> = {
	'u36-south': {
		anchor: 'marienplatz-u',
		round: 600,
		slots: [
			slot(40, 'U3', 'Fürstenried West'),
			slot(190, 'U6', 'Klinikum Großhadern', 'rush'),
			slot(340, 'U6', 'Klinikum Großhadern'),
			slot(490, 'U3', 'Fürstenried West', 'rush')
		]
	},
	'u36-north': {
		anchor: 'marienplatz-u',
		round: 600,
		slots: [
			slot(115, 'U6', 'Garching-Forschungszentrum'),
			slot(265, 'U3', 'Moosach', 'rush'),
			slot(415, 'U3', 'Moosach'),
			slot(565, 'U6', 'Fröttmaning', 'rush')
		]
	},
	'u28-south': {
		anchor: 'sendlinger-tor-u12',
		round: 600,
		slots: [slot(60, 'U2', 'Messestadt Ost'), slot(510, 'U2', 'Messestadt Ost', 'rush')]
	},
	'u28-north': {
		anchor: 'sendlinger-tor-u12',
		round: 600,
		slots: [slot(130, 'U2', 'Feldmoching'), slot(580, 'U2', 'Feldmoching', 'rush')]
	},
	'u17-south': {
		anchor: 'sendlinger-tor-u12',
		round: 600,
		slots: [slot(210, 'U7', 'Neuperlach Zentrum', 'rush'), slot(360, 'U1', 'Mangfallplatz')]
	},
	'u17-north': {
		anchor: 'sendlinger-tor-u12',
		round: 600,
		slots: [
			slot(280, 'U7', 'Olympia-Einkaufszentrum', 'rush'),
			slot(430, 'U1', 'Olympia-Einkaufszentrum')
		]
	},
	'u45-east': {
		anchor: 'odeonsplatz-u45',
		round: 600,
		slots: [
			slot(20, 'U5', 'Neuperlach Süd'),
			slot(170, 'U4', 'Arabellapark', 'rush'),
			slot(320, 'U4', 'Arabellapark'),
			slot(470, 'U5', 'Neuperlach Süd', 'rush')
		]
	},
	'u45-west': {
		anchor: 'odeonsplatz-u45',
		round: 600,
		slots: [
			slot(95, 'U5', 'Laimer Platz'),
			slot(245, 'U4', 'Westendstraße', 'rush'),
			slot(395, 'U4', 'Westendstraße'),
			slot(545, 'U5', 'Laimer Platz', 'rush')
		]
	},
	's-east': {
		anchor: 'marienplatz-s1',
		round: 1200,
		slots: [
			slot(30, 'S8', 'Flughafen München'),
			slot(150, 'S6', 'Ebersberg'),
			slot(270, 'S1', 'Leuchtenbergring'),
			slot(390, 'S2', 'Markt Schwaben', 'rush'),
			slot(510, 'S3', 'Holzkirchen'),
			slot(630, 'S4', 'Trudering'),
			slot(750, 'S5', 'Kreuzstraße'),
			slot(870, 'S2', 'Erding'),
			slot(990, 'S3', 'Deisenhofen', 'rush'),
			slot(1110, 'S4', 'Grafing Bahnhof', 'rush')
		]
	},
	's-west': {
		anchor: 'marienplatz-s2',
		round: 1200,
		slots: [
			slot(80, 'S1', 'Freising / Flughafen München'),
			slot(200, 'S4', 'Geltendorf'),
			slot(320, 'S8', 'Herrsching'),
			slot(440, 'S3', 'Maisach', 'rush'),
			slot(560, 'S2', 'Petershausen'),
			slot(680, 'S6', 'Tutzing'),
			slot(800, 'S3', 'Mammendorf'),
			slot(920, 'S5', 'Germering-Unterpfaffenhofen'),
			slot(1040, 'S4', 'Buchenau', 'rush'),
			slot(1160, 'S2', 'Dachau', 'rush')
		]
	}
};

/** Whether a train that leaves at this hour runs: nothing at night, more when everyone travels. */
export function runs({ when }: Slot, hour: number): boolean {
	const h = ((hour % 24) + 24) % 24;
	if (h > 0.9 && h < 4.3) return false;
	return when === 'day' || (h >= 6.5 && h < 9.5) || (h >= 14.8 && h < 19);
}
