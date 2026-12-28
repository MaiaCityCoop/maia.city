// The one sheet of writing on the card: the boards of trams and buses, the number plates, and for
// whoever sits at a wheel the inks that shine in a cockpit. The traffic had one of its own and the
// garages of whoever moves another, 4 MB on a phone and 16 on a computer, with the same words on it.
import type { Texture } from 'three';
import { carry } from '../../render/carry';
import { slim } from '../../render/slim';
import { BUS_LINES, LINES, PLATES, writePaper } from './paper';

type Signs = readonly { line: string; to: string }[];

/** The writing a thing carries that has inks instead of a destination: a line no board has. */
export const INKS = (PLATES - 1) * 2;
const COLOURS = {
	light: '#fff4e2',
	white: '#f2f6ff',
	amber: '#ff9a2a',
	red: '#ff2a12',
	blue: '#2f7dff',
	grey: '#8a94a3',
	night: '#1b2430',
	green: '#5fd08a'
} as const;
export type Ink = keyof typeof COLOURS;
const NAMES = Object.keys(COLOURS) as Ink[];
/** Where an ink lies along its line, from 0 to 1. */
export const inkAt = (ink: Ink): number => (NAMES.indexOf(ink) + 0.5) / NAMES.length;

/** Adds the inks to a sheet, before it goes to the card. */
function inked(sheet: Texture): Texture {
	const canvas = sheet.image as HTMLCanvasElement;
	const g = canvas.getContext('2d')!;
	const [wide, line] = [canvas.width / 2 / NAMES.length, canvas.height / LINES];
	NAMES.forEach((ink, i) => {
		g.fillStyle = COLOURS[ink];
		g.fillRect(i * wide, (INKS / 2) * line, wide, line);
	});
	sheet.needsUpdate = true;
	// Nobody writes on it again, so a phone gets it small from the start.
	for (const _ of slim(sheet, carry.side));
	return sheet;
}

type Open = { sheet: Texture; trams: string; buses: string; first: number; users: number };
const open: Open[] = [];

/** The sheet with the signs of these trams, or for whoever has none any that is there. Each who asks
 * calls its dispose() once; it goes when the last of them has, and is written anew for whoever comes
 * after that: a phone lets go of a sheet once it is on the card. */
export function sheetFor(signs?: Signs): Texture | null {
	const [trams, buses] = [JSON.stringify(signs ?? []), JSON.stringify(BUS_LINES)];
	const known = open.find((o) => o.buses === buses && (!signs || o.trams === trams));
	if (known) {
		known.users++;
		return known.sheet;
	}
	const paper = writePaper([...(signs ?? [])]);
	if (!paper) return null;
	const own: Open = { sheet: inked(paper), trams, buses, first: signs?.length ?? 0, users: 1 };
	const goes = paper.dispose.bind(paper);
	paper.dispose = () => {
		if (--own.users) return;
		open.splice(open.indexOf(own), 1);
		goes();
	};
	open.push(own);
	return own.sheet;
}

/** The number of the first bus line on a sheet: the trams stand before them. */
export const busesOn = (sheet: Texture | null): number =>
	open.find((o) => o.sheet === sheet)?.first ?? 0;
