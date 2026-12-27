// The places of the menu: the squares of the centre, and what one comes to Munich for. `part` is what
// a place is known for; a small city that lacks it opens anew there (travel.ts).
import type { Place } from '../engine/parts';
import type { PartName } from '../engine/solid/register';

/** `at` is where one comes down, so it has to be dry and open (gates/landing.test.ts); `look`, in
 * degrees from north, turns one to what one came for. */
export type Goal = { label: string; at: Place; look?: number; part?: PartName; fair?: true };
export const PLACES: readonly Goal[] = [
	{ label: 'Marienplatz', at: [-14, 24], look: 20 },
	{ label: 'Odeonsplatz', at: [160, -557] },
	{ label: 'Karlsplatz', at: [-712, -178] },
	{ label: 'Sendlinger Tor', at: [-578, 367] },
	{ label: 'Isartor', at: [498, 256] },
	{ label: 'Viktualienmarkt', at: [45, 262] },
	{ label: 'Eisbach wave', at: [905, -655], look: 13, part: 'Eisbach wave' },
	{ label: 'Chinese Tower', at: [1206, -1700], look: 116, part: 'beer garden and temple hill' },
	{ label: 'Kleinhesseloher See', at: [1659, -2552], look: 345, part: 'lake and Seehaus' },
	{ label: 'Isar bridges', at: [100, 1111], part: 'Isar walk, south' },
	{ label: 'Hackerbrücke', at: [-2006, -469], look: 335, part: 'Hackerbrücke' },
	{ label: 'Oktoberfest', at: [-2002, 751], look: 7, part: 'Theresienwiese', fair: true },
	{ label: 'Football ground', at: [-77, 2936], part: 'Stadium on Grünwalder Straße' }
];
