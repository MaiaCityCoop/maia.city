// The signs of the trains, all on one picture: a row for every line and end. Drawn by code in the
// browser; the letters are the system's own sans serif, the lines' colours are the network's.
import {
	CanvasTexture,
	DataTexture,
	LinearMipmapLinearFilter,
	SRGBColorSpace,
	type Texture
} from 'three';
import { SIGNS } from '../dark';
import { colourOf, type Goal, type LineName, type RailTimes } from '../lines';

/** Most lines and ends the picture has room for. */
export const ROWS = SIGNS;
const [WIDE, HIGH] = [512, 48];

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
export const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';

/** A line's badge as on every sign: U lines a square, S lines a rounded pill. */
export function badge(
	c: CanvasRenderingContext2D,
	line: LineName,
	[x, y, w, h]: [number, number, number, number]
): void {
	const { fill, also, ink } = colourOf(line);
	c.fillStyle = css(fill);
	c.beginPath();
	c.roundRect(x, y, w, h, line[0] === 'S' ? h / 2 : 0);
	c.fill();
	if (also !== undefined) {
		c.fillStyle = css(also);
		c.beginPath();
		c.moveTo(x + w, y);
		c.lineTo(x + w, y + h);
		c.lineTo(x, y + h);
		c.fill();
	}
	c.fillStyle = css(ink);
	c.font = `bold ${h * 0.74}px ${FONT}`;
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.fillText(line, x + w / 2, y + h * 0.54);
}

/** Every line and end of the day, a row for each, in the order of the timetable's goals. */
export function signSheet(goals: readonly Goal[]): Texture {
	if (typeof document === 'undefined') return new DataTexture(new Uint8Array(4), 1, 1);
	const canvas = document.createElement('canvas');
	canvas.width = WIDE;
	canvas.height = HIGH * ROWS;
	const c = canvas.getContext('2d')!;
	c.fillStyle = '#050505';
	c.fillRect(0, 0, canvas.width, canvas.height);
	goals.slice(0, ROWS).forEach(({ line, to }, i) => {
		badge(c, line, [10, i * HIGH + 7, 72, HIGH - 14]);
		c.fillStyle = '#ffb437';
		c.textAlign = 'left';
		c.font = `bold 32px ${FONT}`;
		c.fillText(to, 96, i * HIGH + HIGH * 0.54, WIDE - 104);
	});
	const picture = new CanvasTexture(canvas);
	picture.flipY = false;
	picture.colorSpace = SRGBColorSpace;
	picture.minFilter = LinearMipmapLinearFilter;
	picture.anisotropy = 4;
	return picture;
}

const [LONG, TALL] = [1280, 160];
/** The plans over the doors, a strip for each line: its stops, and what one can change to there. */
export function planSheet(plans: RailTimes['plans']): Texture {
	if (typeof document === 'undefined' || !plans.length) {
		const paper = new DataTexture(new Uint8Array([240, 240, 235, 255]), 1, 1);
		paper.needsUpdate = true;
		return paper;
	}
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [LONG, TALL * plans.length];
	const c = canvas.getContext('2d')!;
	c.fillStyle = '#f4f4f0';
	c.fillRect(0, 0, canvas.width, canvas.height);
	plans.forEach(({ line, stops }, i) => {
		const top = i * TALL;
		badge(c, line, [14, top + 100, 64, 36]);
		const [from, to, y] = [112, LONG - 92, top + 118];
		const at = (k: number) => from + ((to - from) * k) / Math.max(stops.length - 1, 1);
		c.fillStyle = css(colourOf(line).fill);
		c.fillRect(from, y - 4, to - from, 8);
		const size = Math.min(15, ((to - from) / stops.length) * 0.5);
		stops.forEach(({ name, change }, k) => {
			c.fillStyle = '#ffffff';
			c.strokeStyle = '#111111';
			c.lineWidth = 2.5;
			c.beginPath();
			c.arc(at(k), y, change.length ? 7 : 4.5, 0, Math.PI * 2);
			c.fill();
			c.stroke();
			c.fillStyle = '#111111';
			c.textAlign = 'left';
			c.textBaseline = 'middle';
			c.save();
			c.translate(at(k), y - 13);
			c.rotate(-Math.PI / 4);
			c.font = `${change.length ? 'bold ' : ''}${size}px ${FONT}`;
			c.fillText(name, 0, 0, 142);
			c.restore();
			// U-Bahn and S-Bahn that call there too, one under the other and two abreast.
			change.slice(0, 6).forEach((other, n) => {
				const w = Math.min(16, (at(1) - at(0)) / 2 - 1);
				badge(c, other, [at(k) - w + (n % 2) * (w + 1), y + 10 + Math.floor(n / 2) * 10, w, 9]);
			});
		});
	});
	const picture = new CanvasTexture(canvas);
	picture.flipY = false;
	picture.colorSpace = SRGBColorSpace;
	picture.minFilter = LinearMipmapLinearFilter;
	picture.anisotropy = 8;
	return picture;
}
