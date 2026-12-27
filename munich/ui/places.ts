// The places of the menu: the squares of the centre, and what one comes to Munich for. `part` is what
// a place is known for; a small city that lacks it opens anew there (travel.ts).
import type { Place } from '../engine/parts';
import type { PartName } from '../engine/solid/register';

export type Goal = { label: string; at: Place; part?: PartName; fair?: true };
export const PLACES: readonly Goal[] = [
	{ label: 'Marienplatz', at: [0, 20] },
	{ label: 'Odeonsplatz', at: [160, -557] },
	{ label: 'Karlsplatz', at: [-712, -178] },
	{ label: 'Sendlinger Tor', at: [-578, 367] },
	{ label: 'Isartor', at: [498, 256] },
	{ label: 'Viktualienmarkt', at: [60, 245] },
	{ label: 'Eisbach wave', at: [911, -680], part: 'Eisbach wave' },
	{ label: 'Chinese Tower', at: [1235, -1686], part: 'beer garden and temple hill' },
	{ label: 'Kleinhesseloher See', at: [1537, -2448], part: 'lake and Seehaus' },
	{ label: 'Isar bridges', at: [100, 1111], part: 'Isar walk, south' },
	{ label: 'Hackerbrücke', at: [-1998, -500], part: 'Hackerbrücke' },
	{ label: 'Oktoberfest', at: [-1917, 645], part: 'Theresienwiese', fair: true },
	{ label: 'Football ground', at: [-77, 2936], part: 'Stadium on Grünwalder Straße' }
];
