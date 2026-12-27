// The printed things at a stop, drawn by code on one sheet: the sign with every line and its end,
// the timetable in its case, the name over the shelter, and the lamps of the board.
import type { Kind } from '..';
import { hoursOf, type Next, type Plate } from './plates';

type Pen = CanvasRenderingContext2D;
export type Box = readonly [x: number, y: number, w: number, h: number];

const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';
const BLUE = '#0d3b78';

/** Trams are red, city buses blue-green, metro buses orange, the night black and yellow. */
export function colourOf(kind: Kind, line: string): { fill: string; ink: string } {
	if (/^N/.test(line)) return { fill: '#14161c', ink: '#ffd500' };
	if (kind === 'tram') return { fill: '#c8102e', ink: '#ffffff' };
	if (/^X/.test(line)) return { fill: '#3f9c8c', ink: '#ffffff' };
	return line.length === 2
		? { fill: '#dd6b10', ink: '#ffffff' }
		: { fill: '#00586a', ink: '#ffffff' };
}

function words(g: Pen, text: string, [x, y, w, h]: Box, size: number, weight = ''): void {
	g.font = `${weight} ${size}px ${FONT}`.trim();
	// A long name is written smaller first and only then narrower.
	const wide = g.measureText(text).width;
	if (wide > w) g.font = `${weight} ${Math.max(size * 0.72, (size * w) / wide)}px ${FONT}`.trim();
	g.fillText(text, x, y + h * 0.53, w);
}

function badge(g: Pen, { kind, line }: Pick<Plate, 'kind' | 'line'>, [x, y, w, h]: Box): void {
	const { fill, ink } = colourOf(kind, line);
	g.fillStyle = fill;
	g.fillRect(x, y, w, h);
	g.fillStyle = ink;
	g.textAlign = 'center';
	words(g, line, [x + w / 2, y, w - 6, h], h * 0.76, 'bold');
	g.textAlign = 'left';
}

/** The sign at the post: the name on blue, below it a row for every line and where it goes. */
export function drawFlag(g: Pen, name: string, plates: Plate[], [x, y, w, h]: Box): void {
	g.textBaseline = 'middle';
	g.textAlign = 'left';
	g.fillStyle = '#f4f4f0';
	g.fillRect(x, y, w, h);
	const head = h * 0.2;
	g.fillStyle = BLUE;
	g.fillRect(x, y, w, head);
	g.fillStyle = '#ffffff';
	words(g, name, [x + 16, y, w - 32, head], head * 0.56, 'bold');
	const columns = plates.length > 7 ? 2 : 1;
	const rows = Math.max(Math.ceil(plates.length / columns), 3);
	const [wide, high] = [w / columns, (h - head) / rows];
	const long = Math.min(high * 1.7, wide * 0.24);
	const room = wide - long - 30;
	// All rows in one size: the longest one decides, down to a size that can still be read.
	const full = Math.min(high * 0.56, h * 0.13);
	g.font = `${full}px ${FONT}`;
	const wideOf = (text: string) => g.measureText(text).width;
	const ends = plates.map((p) => endsOf(p, (text) => wideOf(text) * FAIR <= room));
	const size =
		full * Math.min(1, Math.max(SMALL, (room * 1.08) / Math.max(...ends.map(wideOf), 1)));
	plates.forEach((p, i) => {
		const left = x + Math.floor(i / rows) * wide + 12;
		const top = y + head + (i % rows) * high;
		badge(g, p, [left, top + high * 0.12, long, high * 0.76]);
		g.fillStyle = '#15181c';
		g.font = `${size}px ${FONT}`;
		g.fillText(ends[i]!, left + long + 10, top + high * 0.53, room);
	});
}

/** The smallest writing on the sign against its full size, and what a second end may cost. */
const [SMALL, FAIR] = [0.66, 0.9];
/** Where a line goes from here, the commonest ends first: as many as there is room for. */
function endsOf({ to }: Plate, fits: (text: string) => boolean): string {
	for (let n = Math.min(to.length, 3); n > 1; n--) {
		const text = to.slice(0, n).join(' / ');
		if (fits(text)) return text;
	}
	return to[0]!;
}

const two = (n: number) => String(n).padStart(2, '0');

/** One line on the sheet: its badge, where it goes, and a row of minutes for every hour. */
function column(g: Pen, p: Plate, [x, y, w, h]: Box, size: number): void {
	const head = size * 1.9;
	badge(g, p, [x + size * 0.4, y, size * 2.6, size * 1.4]);
	g.fillStyle = '#15181c';
	words(g, p.to[0]!, [x + size * 3.4, y, w - size * 3.8, size * 1.4], size * 0.95, 'bold');
	const hours = hoursOf(p);
	const high = (h - head) / Math.max(hours.length, 18);
	hours.forEach(({ hour, minutes }, i) => {
		const top = y + head + i * high;
		if (i % 2) {
			g.fillStyle = '#e3e9f1';
			g.fillRect(x + size * 0.3, top, w - size * 0.6, high);
		}
		g.fillStyle = BLUE;
		words(g, two(hour), [x + size * 0.5, top, size * 1.5, high], high * 0.74, 'bold');
		g.fillStyle = '#15181c';
		const at: Box = [x + size * 2.3, top, w - size * 2.8, high];
		words(g, minutes.map(two).join(' '), at, high * 0.7);
	});
}

/** The sheet in the case: a column for each line, the minutes of every hour as they really run. */
export function drawTimes(g: Pen, name: string, plates: Plate[], [x, y, w, h]: Box): void {
	g.textBaseline = 'middle';
	g.textAlign = 'left';
	g.fillStyle = '#fbfaf5';
	g.fillRect(x, y, w, h);
	const size = w / 32;
	g.fillStyle = BLUE;
	g.fillRect(x, y, w, size * 2);
	g.fillStyle = '#ffffff';
	words(g, name, [x + size * 0.6, y, w - size * 1.2, size * 2], size * 1.25, 'bold');
	const wide = w / Math.max(plates.length, 1);
	plates.forEach((p, k) => {
		const left = x + k * wide;
		column(g, p, [left, y + size * 2.5, wide, h - size * 3.7], size);
		if (!k) return;
		g.fillStyle = '#b9c0c9';
		g.fillRect(left, y + size * 2.4, 1, h - size * 3.4);
	});
	g.fillStyle = '#5d6670';
	words(g, 'Montag - Freitag', [x + size * 0.6, y + h - size, w - size, size], size * 0.7);
}

/** White on blue under the roof of the shelter. */
export function drawName(g: Pen, name: string, [x, y, w, h]: Box): void {
	g.textBaseline = 'middle';
	g.fillStyle = BLUE;
	g.fillRect(x, y, w, h);
	g.fillStyle = '#ffffff';
	g.textAlign = 'center';
	words(g, name, [x + w / 2, y, w - 24, h], h * 0.62, 'bold');
	g.textAlign = 'left';
}

/** What a row of the board says: whole minutes, 0 while it comes in. */
export const minutesOf = (next: Next) => Math.max(0, Math.floor(next.in / 60));

export const wordsOn = (list: Next[]): string =>
	list.map((n) => `${n.line}|${n.to}|${minutesOf(n)}`).join('\n');

/** Amber lamps on black. */
export function drawBoard(g: Pen, list: Next[], [x, y, w, h]: Box, rows: number): void {
	g.fillStyle = '#000000';
	g.fillRect(x, y, w, h);
	g.fillStyle = '#ffae1a';
	g.textBaseline = 'middle';
	const high = h / rows;
	list.slice(0, rows).forEach((n, i) => {
		const top = y + i * high;
		const put = (text: string, at: number, wide: number) =>
			g.fillText(text, at, top + high * 0.53, wide);
		// Lamps know one size: a long name only gets narrower.
		g.font = `bold ${high * 0.66}px ${FONT}`;
		g.textAlign = 'left';
		put(n.line, x + 12, 66);
		put(n.to, x + 84, w - 150);
		g.textAlign = 'right';
		put(String(minutesOf(n)), x + w - 12, 50);
	});
	g.textAlign = 'left';
	// Single lamps with dark between them.
	g.fillStyle = 'rgba(0, 0, 0, 0.5)';
	for (let i = 0; i < w; i += 4) g.fillRect(x + i, y, 1, h);
	for (let i = 0; i < h; i += 4) g.fillRect(x, y + i, w, 1);
}
