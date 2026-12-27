// Everything written on vehicles: where trams and buses go, number plates, the sign of a taxi.
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace, type Texture } from 'three';
import { chance } from '../sim/kinds';

const [CELL, HIGH, COLUMNS, LINES] = [128, 32, 4, 32];
/** First line with plates, how many there are, and the line with the taxi sign. */
const PLATES = 24;
export const PLATE_COUNT = 28;
/** Bus lines that run through the centre, with their ends. */
export const BUS_LINES: [string, string][] = [
	['100', 'Hauptbahnhof'],
	['100', 'Ostbahnhof'],
	['58', 'Hauptbahnhof'],
	['68', 'Hauptbahnhof'],
	['62', 'Rotkreuzplatz'],
	['62', 'Ostbahnhof'],
	['52', 'Marienplatz'],
	['132', 'Forstenrieder Park'],
	['154', 'Nordbad'],
	['153', 'Odeonsplatz']
];

/** Draws the sheet; without a page to draw on, as in the gates, there is none. */
export function writePaper(trams: { line: string; to: string }[]): Texture | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = CELL * COLUMNS;
	canvas.height = HIGH * LINES;
	const g = canvas.getContext('2d')!;
	g.fillStyle = '#000';
	g.fillRect(0, 0, canvas.width, canvas.height);
	g.textBaseline = 'middle';
	const boards = [...trams.map((t) => [t.line, t.to] as const), ...BUS_LINES];
	boards.forEach(([line, to], i) => {
		const [x, y] = [(i % 2) * CELL * 2, Math.floor(i / 2) * HIGH];
		g.fillStyle = '#ffb347';
		g.textAlign = 'center';
		g.font = 'bold 27px "Arial Narrow", Arial, sans-serif';
		g.fillText(line, x + CELL / 4, y + HIGH / 2 + 1, CELL / 2 - 8);
		g.textAlign = 'left';
		g.font = '22px "Arial Narrow", Arial, sans-serif';
		g.fillText(to, x + CELL / 2 + 6, y + HIGH / 2 + 1, CELL * 1.5 - 12);
	});
	for (let i = 0; i < PLATE_COUNT; i++) plate(g, i);
	const y = 31 * HIGH;
	g.fillStyle = '#f2c200';
	g.fillRect(0, y, CELL, HIGH);
	g.fillStyle = '#111';
	g.textAlign = 'center';
	g.font = 'bold 26px Arial, sans-serif';
	g.fillText('TAXI', CELL / 2, y + HIGH / 2 + 1);
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.anisotropy = 4;
	return texture;
}

/** A plate from Munich: blue stripe, M, two letters and numbers nobody has been given. */
function plate(g: CanvasRenderingContext2D, i: number): void {
	const [x, y] = [(i % COLUMNS) * CELL, (PLATES + Math.floor(i / COLUMNS)) * HIGH];
	g.fillStyle = '#f4f4f0';
	g.fillRect(x, y, CELL, HIGH);
	g.strokeStyle = '#111';
	g.lineWidth = 2;
	g.strokeRect(x + 1, y + 1, CELL - 2, HIGH - 2);
	g.fillStyle = '#12369c';
	g.fillRect(x + 2, y + 2, 11, HIGH - 4);
	const letter = (k: number) => 'ABCDEFGHKLMNPRSTUVWXYZ'[Math.floor(chance(i, k, 71) * 22)]!;
	g.fillStyle = '#0a0a0a';
	g.textAlign = 'center';
	g.font = 'bold 25px "Arial Narrow", Arial, sans-serif';
	const number = `0${Math.floor(chance(i, 9, 72) * 900 + 100)}`;
	g.fillText(`M ${letter(1)}${letter(2)} ${number}`, x + CELL / 2 + 6, y + HIGH / 2 + 1, CELL - 24);
}
