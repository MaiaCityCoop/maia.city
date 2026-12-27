// Everything written on vehicles: where trams and buses go, number plates, the sign of a taxi.
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace, type Texture } from 'three';
import { roads } from '../../render/carry';
import { once } from '../../render/once';
import { chance } from '../sim/kinds';

const [CELL, HIGH, COLUMNS] = [256, 64, 4];
/** Lines on the sheet: two boards in each, then the plates, last the taxi sign. */
export const LINES = 80;
/** Pixels for each unit drawn: enough to read a plate from three metres away. */
const SHARP = 0.75;
/** First line with plates, and how many there are. */
export const PLATES = LINES - 8;
export const PLATE_COUNT = 28;
/** What stands on buses: line and end, each pair once. The timetable fills it (tellBuses). */
export const BUS_LINES: [string, string][] = [['', 'Betriebsfahrt']];

/** Takes over the signs of all bus lines; before that every bus is on its way to the garage. */
export function tellBuses(signs: Iterable<readonly [line: string, to: string]>): void {
	const known = new Map([...signs].map(([line, to]) => [`${line} ${to}`, [line, to]]));
	if (known.size)
		BUS_LINES.splice(0, BUS_LINES.length, ...([...known.values()] as [string, string][]));
}
/** The number of a sign among those of the buses. */
export const boardOf = (line: string, to: string): number =>
	Math.max(
		BUS_LINES.findIndex((b) => b[0] === line && b[1] === to),
		0
	);

/** Draws the sheet; without a page to draw on, as in the gates, there is none. */
export function writePaper(trams: { line: string; to: string }[]): Texture | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	const sharp = SHARP * roads.written;
	canvas.width = CELL * COLUMNS * sharp;
	canvas.height = HIGH * LINES * sharp;
	const g = canvas.getContext('2d')!;
	g.scale(sharp, sharp);
	g.fillStyle = '#000';
	g.fillRect(0, 0, CELL * COLUMNS, HIGH * LINES);
	g.textBaseline = 'middle';
	const boards = [...trams.map((t) => [t.line, t.to] as const), ...BUS_LINES];
	boards.forEach(([line, to], i) => {
		const [x, y] = [(i % 2) * CELL * 2, Math.floor(i / 2) * HIGH];
		g.fillStyle = '#ffb347';
		g.textAlign = 'center';
		g.font = 'bold 54px "Arial Narrow", Arial, sans-serif';
		g.fillText(line, x + CELL / 4, y + HIGH / 2 + 1, CELL / 2 - 16);
		g.textAlign = 'left';
		g.font = '44px "Arial Narrow", Arial, sans-serif';
		g.fillText(to, x + CELL / 2 + 12, y + HIGH / 2 + 2, CELL * 1.5 - 24);
	});
	dots(g, PLATES * HIGH);
	for (let i = 0; i < PLATE_COUNT; i++) plate(g, i);
	const y = (LINES - 1) * HIGH;
	g.fillStyle = '#f2c200';
	g.fillRect(0, y, CELL, HIGH);
	g.fillStyle = '#111';
	g.textAlign = 'center';
	g.font = 'bold 52px Arial, sans-serif';
	g.fillText('TAXI', CELL / 2, y + HIGH / 2 + 1);
	// Whoever writes more on the sheet counts in its pixels.
	g.resetTransform();
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.anisotropy = 8;
	if (roads.written === 1) return texture;
	// It was drawn small, so nobody has to halve it, and nobody writes on it once it is on the card.
	texture.userData.exact = true;
	return once(texture);
}

/** The boards are made of small lamps with dark between them. */
function dots(g: CanvasRenderingContext2D, high: number): void {
	g.fillStyle = 'rgba(0, 0, 0, 0.55)';
	for (let x = 0; x < CELL * COLUMNS; x += 4) g.fillRect(x, 0, 1, high);
	for (let y = 0; y < high; y += 4) g.fillRect(0, y, CELL * COLUMNS, 1);
}

/** A plate from Munich: blue stripe, M, two letters and numbers nobody has been given. */
function plate(g: CanvasRenderingContext2D, i: number): void {
	const [x, y] = [(i % COLUMNS) * CELL, (PLATES + Math.floor(i / COLUMNS)) * HIGH];
	const middle = y + HIGH / 2;
	g.fillStyle = '#17181a';
	g.fillRect(x, y, CELL, HIGH);
	g.fillStyle = '#dededa';
	g.fillRect(x + 4, y + 4, CELL - 8, HIGH - 8);
	g.fillStyle = '#12369c';
	g.fillRect(x + 4, y + 4, 22, HIGH - 8);
	g.textAlign = 'center';
	g.fillStyle = '#e8e8e8';
	g.font = 'bold 18px Arial, sans-serif';
	g.fillText('D', x + 15, y + 46);
	g.fillStyle = '#e8c21a';
	for (let k = 0; k < 12; k++) {
		const t = (k / 12) * Math.PI * 2;
		g.fillRect(x + 14 + Math.cos(t) * 7, y + 20 + Math.sin(t) * 7, 2, 2);
	}
	const letter = (k: number) => 'ABCDEFGHKLMNPRSTUVWXYZ'[Math.floor(chance(i, k, 71) * 22)]!;
	g.fillStyle = '#0c0c0c';
	g.font = 'bold 50px "Arial Narrow", Arial, sans-serif';
	const number = `0${Math.floor(chance(i, 9, 72) * 900 + 100)}`;
	g.fillText('M', x + 50, middle + 3, 34);
	g.fillText(`${letter(1)}${letter(2)}`, x + 121, middle + 3, 50);
	g.fillText(number, x + 200, middle + 3, 92);
	// The two round seals between town and letters: only colour, no arms.
	for (const [dy, colour] of [
		[-11, '#c98a2c'],
		[11, '#a9b0b4']
	] as const) {
		g.fillStyle = colour;
		g.beginPath();
		g.arc(x + 81, middle + dy, 8, 0, Math.PI * 2);
		g.fill();
	}
}
