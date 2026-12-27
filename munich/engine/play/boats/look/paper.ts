// What is written on boats and hut: the numbers on the bows, and the board with the plain words of
// a boat hire. Letters only, no name and no sign of a house.
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace, type Texture } from 'three';

/** The sheet: the ten digits in the top row, the board of the hut below. */
export const SHEET = { wide: 1280, high: 768, digit: 128, row: 192 } as const;

/** Draws the sheet; without a page to draw on, as in the gates, there is none. */
export function writePaper(): Texture | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = SHEET.wide;
	canvas.height = SHEET.high;
	const g = canvas.getContext('2d')!;
	g.fillStyle = '#000';
	g.fillRect(0, 0, canvas.width, canvas.height);
	g.fillStyle = '#fff';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.font = 'bold 176px Arial, "Liberation Sans", sans-serif';
	for (let i = 0; i < 10; i++)
		g.fillText(`${i}`, (i + 0.5) * SHEET.digit, SHEET.row / 2 + 8, SHEET.digit - 14);
	board(g, SHEET.row, SHEET.wide, SHEET.high - SHEET.row);
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.anisotropy = 8;
	return texture;
}

/** White paint on dark green boards, as a sign painter would set it. */
function board(g: CanvasRenderingContext2D, y: number, wide: number, high: number): void {
	g.fillStyle = '#1f3a2c';
	g.fillRect(0, y, wide, high);
	g.strokeStyle = '#e9e4d2';
	g.lineWidth = 6;
	g.strokeRect(22, y + 22, wide - 44, high - 44);
	g.fillStyle = '#efead9';
	g.font = 'bold 200px Georgia, "Liberation Serif", serif';
	g.fillText('Bootsverleih', wide / 2, y + 170, wide - 130);
	g.font = '84px Georgia, "Liberation Serif", serif';
	g.fillText('Ruderboote  ·  Tretboote', wide / 2, y + 338, wide - 130);
	g.font = '58px Georgia, "Liberation Serif", serif';
	g.fillText('Bitte am Steg warten, wir helfen beim Einsteigen.', wide / 2, y + 456, wide - 130);
}
