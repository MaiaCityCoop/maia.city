// Everything printed or written in the mezzanine, on one picture: names over the shops, boards
// with light behind them, the fronts of the ticket machines. The texts are made up, and the trade
// names say what is sold and nothing more.
import { FONT } from '../../trains/sheet';
import { badge } from '../../trains/sheet';
import type { LineName } from '../../lines';

type Paint = CanvasRenderingContext2D;
export const [WIDE, TALL] = [1024, 1024];
/** Left, top, width and height in pixels. */
export type Box = readonly [number, number, number, number];
export const NAMES: readonly Box[] = Array.from({ length: 5 }, (_, i) => [0, i * 72, 512, 72]);
export const POSTERS: readonly Box[] = [
	[0, 360, 256, 370],
	[256, 360, 256, 370],
	[512, 0, 256, 370],
	[768, 0, 256, 370]
];
export const MACHINE: Box = [512, 370, 256, 654];
export const PLAN: Box = [768, 370, 256, 370];

/** The uv of a box, left, bottom, right, top; a pixel stays free around it. */
export const uvOf = ([x, y, w, h]: Box): [number, number, number, number] => [
	(x + 1.5) / WIDE,
	1 - (y + h - 1.5) / TALL,
	(x + w - 1.5) / WIDE,
	1 - (y + 1.5) / TALL
];

const text = (c: Paint, s: string, x: number, y: number, size: number, ink: string, wide = 999) => {
	c.fillStyle = ink;
	c.font = `bold ${size}px ${FONT}`;
	c.fillText(s, x, y, wide);
};

/** In the order of the goods in shop.glsl.ts. */
const TRADES = [
	['Brot & Kaffee', '#1d1510', '#f3dfbd'],
	['Blumen', '#16241a', '#e9f0df'],
	['Zeitungen  Tabak', '#101a2c', '#ffffff'],
	['Obst vom Markt', '#22200f', '#f6e7a8'],
	['Schlüssel  Schuhe', '#1b1c1e', '#e7e7e4']
] as const;

function names(c: Paint): void {
	c.textBaseline = 'middle';
	TRADES.forEach(([name, back, ink], i) => {
		const [x, y, w, h] = NAMES[i]!;
		c.fillStyle = back;
		c.fillRect(x, y, w, h);
		c.textAlign = 'center';
		text(c, name, x + w / 2, y + h * 0.54, 40, ink, w - 30);
	});
}

/** Inside one box, so nothing runs over into the next. */
function within(c: Paint, [x, y, w, h]: Box, draw: (w: number, h: number) => void): void {
	c.save();
	c.beginPath();
	c.rect(x, y, w, h);
	c.clip();
	c.translate(x, y);
	c.textAlign = 'left';
	c.textBaseline = 'alphabetic';
	draw(w, h);
	c.restore();
}

/** The river at noon, seen from a bridge: gravel, green water, trees. */
function summer(c: Paint, w: number, h: number): void {
	const sky = c.createLinearGradient(0, 0, 0, h * 0.5);
	sky.addColorStop(0, '#5d93c7');
	sky.addColorStop(1, '#dbe7ea');
	c.fillStyle = sky;
	c.fillRect(0, 0, w, h);
	for (let i = 0; i < 260; i++) {
		const x = (i * 61.8) % w;
		const y = h * 0.44 + Math.sin(i * 7.1) * 16 + (i % 9) * 4;
		c.fillStyle = `hsl(${96 + (i % 5) * 7} ${32 + (i % 4) * 6}% ${20 + ((i * 7) % 18)}%)`;
		c.beginPath();
		c.arc(x, y, 9 + (i % 7) * 2, 0, 7);
		c.fill();
	}
	const water = c.createLinearGradient(0, h * 0.55, 0, h);
	water.addColorStop(0, '#7fa79a');
	water.addColorStop(1, '#2f6d68');
	c.fillStyle = water;
	c.fillRect(0, h * 0.55, w, h);
	for (let i = 0; i < 120; i++) {
		c.fillStyle = `rgba(255,255,255,${0.08 + (i % 5) * 0.05})`;
		c.fillRect((i * 97) % w, h * 0.57 + ((i * 37) % (h * 0.42)), 14 + (i % 6) * 9, 1.5);
	}
	c.fillStyle = '#cfc6b3';
	c.beginPath();
	c.moveTo(0, h);
	c.lineTo(0, h * 0.72);
	c.quadraticCurveTo(w * 0.42, h * 0.74, w * 0.62, h);
	c.fill();
	text(c, 'Vier Grad.', 18, 46, 38, '#ffffff');
	text(c, 'Komm trotzdem rein.', 18, 76, 21, '#ffffff');
}

/** A question on plain paper. */
function plain(c: Paint, w: number, h: number): void {
	c.fillStyle = '#e8432d';
	c.fillRect(0, 0, w, h);
	text(c, 'Wem', 20, 92, 74, '#fff6ea');
	text(c, 'gehört', 20, 162, 74, '#fff6ea', w - 34);
	text(c, 'das hier?', 20, 232, 74, '#fff6ea', w - 34);
	text(c, 'Ein Abend über Häuser. Eintritt frei.', 20, h - 26, 14, '#fff6ea');
}

/** A choir: rows of round heads in the light of a stage. */
function choir(c: Paint, w: number, h: number): void {
	const back = c.createRadialGradient(w / 2, 90, 10, w / 2, 120, 260);
	back.addColorStop(0, '#f0b45a');
	back.addColorStop(0.5, '#7a2f35');
	back.addColorStop(1, '#17101c');
	c.fillStyle = back;
	c.fillRect(0, 0, w, h);
	for (let row = 0; row < 4; row++)
		for (let i = 0; i < 8; i++) {
			const [x, y] = [i * 36 + (row % 2) * 18 - 4, 170 + row * 38];
			c.fillStyle = `hsl(${18 + ((i * 7 + row) % 5) * 4} 40% ${30 + ((i * 3 + row) % 4) * 11}%)`;
			c.beginPath();
			c.arc(x, y, 11, 0, 7);
			c.fill();
			c.fillStyle = '#0c0a12';
			c.beginPath();
			c.ellipse(x, y + 34, 19, 24, 0, 0, 7);
			c.fill();
		}
	text(c, 'Alle singen mit', 18, 48, 30, '#fff1d8', w - 36);
	text(c, 'jeden ersten Montag', 18, 74, 17, '#fff1d8');
}

/** Bread, very near. */
function bread(c: Paint, w: number, h: number): void {
	c.fillStyle = '#efe6d6';
	c.fillRect(0, 0, w, h);
	const crust = c.createRadialGradient(w * 0.45, h * 0.5, 20, w * 0.5, h * 0.62, 190);
	crust.addColorStop(0, '#d9964c');
	crust.addColorStop(0.7, '#8a4a1c');
	crust.addColorStop(1, '#4a230c');
	c.fillStyle = crust;
	c.beginPath();
	c.ellipse(w / 2, h * 0.62, 118, 96, -0.2, 0, 7);
	c.fill();
	c.strokeStyle = '#f0d9ae';
	c.lineWidth = 7;
	for (let i = -1; i < 2; i++) {
		c.beginPath();
		c.moveTo(w / 2 - 60, h * 0.62 + i * 40 + 18);
		c.quadraticCurveTo(w / 2, h * 0.62 + i * 40 - 26, w / 2 + 62, h * 0.62 + i * 40 - 10);
		c.stroke();
	}
	text(c, 'Seit halb fünf wach.', 18, 48, 24, '#3a2415', w - 36);
}

/** The front of a ticket machine: blue steel, a lit screen, slots and keys. */
function machine(c: Paint, w: number, h: number): void {
	c.fillStyle = '#1d4f8f';
	c.fillRect(0, 0, w, h);
	c.fillStyle = '#f2f4f5';
	c.fillRect(0, 0, w, 74);
	text(c, 'Fahrkarten', 22, 50, 38, '#1d4f8f', w - 44);
	c.fillStyle = '#c9d0d4';
	c.fillRect(20, 100, w - 40, 176);
	c.fillStyle = '#0d2b52';
	c.fillRect(28, 108, w - 56, 160);
	['Einzelfahrt', 'Tageskarte', 'Streifen', 'Andere Karten'].forEach((s, i) => {
		c.fillStyle = i ? '#e9eef2' : '#ffcf3f';
		c.fillRect(38 + (i % 2) * 92, 146 + (i >> 1) * 54, 86, 46);
		text(c, s, 44 + (i % 2) * 92, 174 + (i >> 1) * 54, 13, '#10233d', 76);
	});
	text(c, 'Wohin?', 40, 134, 20, '#ffffff');
	c.fillStyle = '#aeb6ba';
	c.fillRect(24, 300, 96, 92);
	c.fillStyle = '#20262b';
	for (let i = 0; i < 12; i++) c.fillRect(32 + (i % 3) * 28, 308 + Math.floor(i / 3) * 20, 22, 14);
	c.fillRect(144, 306, 88, 10);
	c.fillRect(144, 340, 88, 24);
	c.fillStyle = '#ffcf3f';
	c.fillRect(144, 322, 88, 6);
	c.fillStyle = '#0b1420';
	c.fillRect(34, 440, w - 68, 74);
	c.fillStyle = '#16406f';
	c.fillRect(0, 560, w, 6);
}

/** The lines on the plan, as places on its sheet. */
const NETWORK: [string, [number, number][]][] = [
	[
		'#438136',
		[
			[40, 320],
			[70, 250],
			[128, 215],
			[150, 120],
			[210, 50]
		]
	],
	[
		'#c40c37',
		[
			[60, 60],
			[96, 120],
			[110, 190],
			[170, 290],
			[190, 330]
		]
	],
	[
		'#ec6726',
		[
			[128, 40],
			[128, 215],
			[110, 300],
			[60, 340]
		]
	],
	[
		'#0065ae',
		[
			[128, 30],
			[134, 215],
			[120, 330]
		]
	],
	[
		'#00ab85',
		[
			[20, 150],
			[110, 190],
			[180, 170],
			[240, 190]
		]
	],
	[
		'#be7b00',
		[
			[16, 200],
			[100, 200],
			[190, 190],
			[236, 250]
		]
	],
	[
		'#4fa3cf',
		[
			[10, 214],
			[128, 214],
			[250, 214]
		]
	],
	[
		'#6bb43f',
		[
			[10, 220],
			[128, 220],
			[246, 260]
		]
	]
];

/** The network as lines that cross under this square. */
function plan(c: Paint, w: number, h: number, lines: readonly LineName[]): void {
	c.fillStyle = '#f7f7f4';
	c.fillRect(0, 0, w, h);
	c.lineCap = c.lineJoin = 'round';
	for (const [ink, line] of NETWORK) {
		c.strokeStyle = ink;
		c.lineWidth = 5;
		c.beginPath();
		line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
		c.stroke();
		for (const [x, y] of line) {
			c.fillStyle = '#ffffff';
			c.beginPath();
			c.arc(x, y, 3.4, 0, 7);
			c.fill();
		}
	}
	c.fillStyle = '#d3231c';
	c.beginPath();
	c.arc(130, 216, 8, 0, 7);
	c.fill();
	text(c, 'Sie sind hier', 142, 206, 14, '#d3231c');
	const step = Math.min(40, (w - 20) / lines.length);
	lines.forEach((l, i) => badge(c, l, [10 + i * step, 14, step * 0.88, step * 0.54]));
}

/** Paints the whole picture; `lines` are those that call at the station. */
export function print(c: Paint, lines: readonly LineName[]): void {
	c.fillStyle = '#1b1c1e';
	c.fillRect(0, 0, WIDE, TALL);
	names(c);
	[summer, plain, choir, bread].forEach((draw, i) =>
		within(c, POSTERS[i]!, (w, h) => draw(c, w, h))
	);
	within(c, MACHINE, (w, h) => machine(c, w, h));
	within(c, PLAN, (w, h) => plan(c, w, h, lines));
}
