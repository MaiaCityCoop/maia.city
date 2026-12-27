// Books, jewels and watches, and the papers that stick on every shop's panes.
import { card, chances, drum, type Hue, one, oval, type Pen, round, shape, tone } from './pen';

const COVER: Hue[] = [
	[0, 52, 36],
	[214, 40, 32],
	[40, 50, 72],
	[150, 26, 30],
	[0, 0, 90],
	[24, 70, 52],
	[0, 0, 14],
	[196, 44, 58],
	[330, 40, 48],
	[52, 70, 60]
];

/** One shelf of a book or toy shop: 0.44 metres high. */
export function books(pen: Pen, wide: number, high: number): void {
	const chance = chances(61);
	const m = high / 0.44;
	for (let x = 0.02 * m; x < wide - 0.24 * m; ) {
		if (chance() < 0.4) {
			// Face out, for whoever stops at the window.
			const [w, h] = [(0.13 + chance() * 0.07) * m, (0.2 + chance() * 0.1) * m];
			const hue = one(COVER, chance());
			pen.fillStyle = tone(hue);
			pen.fillRect(x, high - h, w, h);
			pen.fillStyle = tone([hue[0] + 150, 34, hue[2] > 50 ? 24 : 78]);
			if (chance() < 0.5) oval(pen, x + w / 2, high - h * 0.42, w * 0.3, h * 0.2);
			else pen.fillRect(x + w * 0.12, high - h * 0.6, w * 0.76, h * 0.34);
			for (let k = 0; k < 2; k++)
				pen.fillRect(x + w * 0.15, high - h * (0.9 - k * 0.1), w * 0.6, h * 0.05);
			pen.fillStyle = 'rgba(255,255,255,0.25)';
			pen.fillRect(x, high - h, w * 0.05, h);
			x += w + 0.03 * m;
			continue;
		}
		const until = x + (0.2 + chance() * 0.3) * m;
		while (x < until) {
			const [w, h] = [(0.012 + chance() * 0.026) * m, (0.19 + chance() * 0.1) * m];
			const hue = one(COVER, chance());
			round(pen, x, x + w, hue, 14);
			pen.fillRect(x, high - h, w - 0.7, h);
			pen.fillStyle = tone(hue, hue[2] > 50 ? -34 : 40);
			pen.fillRect(x + w * 0.3, high - h * 0.86, w * 0.4, h * 0.42);
			x += w;
		}
		x += 0.02 * m;
	}
}

/** A neck and shoulders of velvet with a chain on it. */
function bust(pen: Pen, x: number, foot: number, half: number, chance: () => number) {
	const dark: Hue = chance() < 0.6 ? [220, 14, 16] : [40, 20, 84];
	round(pen, x - half, x + half, dark, 14);
	shape(
		pen,
		[
			[x - half * 0.35, foot - half * 2.5],
			[x + half * 0.35, foot - half * 2.5],
			[x + half * 0.45, foot - half * 1.7],
			[x + half * 1.15, foot - half * 1.2],
			[x + half * 0.8, foot],
			[x - half * 0.8, foot],
			[x - half * 1.15, foot - half * 1.2],
			[x - half * 0.45, foot - half * 1.7]
		],
		true
	);
	pen.fillStyle = chance() < 0.5 ? 'hsl(46 80% 62%)' : 'hsl(200 20% 92%)';
	for (let i = 0; i <= 18; i++) {
		const a = (i / 18) * Math.PI;
		oval(
			pen,
			x + Math.cos(a) * half * 0.5,
			foot - half * 1.75 + Math.sin(a) * half * 0.85,
			half * 0.06,
			half * 0.06
		);
	}
	oval(pen, x, foot - half * 0.75, half * 0.13, half * 0.17);
}

function watch(pen: Pen, x: number, foot: number, half: number, chance: () => number) {
	pen.fillStyle = tone(chance() < 0.5 ? [24, 44, 24] : [0, 0, 60]);
	pen.fillRect(x - half * 0.3, foot - half * 3, half * 0.6, half * 3);
	pen.fillStyle = chance() < 0.4 ? 'hsl(44 60% 58%)' : 'hsl(210 8% 78%)';
	oval(pen, x, foot - half * 1.6, half * 0.62, half * 0.62);
	pen.fillStyle = chance() < 0.5 ? '#f4f2ea' : '#1c2230';
	oval(pen, x, foot - half * 1.6, half * 0.48, half * 0.48);
	pen.strokeStyle = '#888';
	pen.lineWidth = 1;
	pen.beginPath();
	pen.moveTo(x - half * 0.25, foot - half * 1.8);
	pen.lineTo(x, foot - half * 1.6);
	pen.lineTo(x + half * 0.1, foot - half * 1.95);
	pen.stroke();
}

/** Small dear things on blocks and cushions: 0.44 metres high. */
export function jewels(pen: Pen, wide: number, high: number): void {
	const chance = chances(71);
	const m = high / 0.44;
	for (let x = 0.12 * m; x < wide - 0.14 * m; x += (0.15 + chance() * 0.12) * m) {
		const kind = chance();
		const up = one([0, 0.05, 0.1], chance()) * m;
		pen.fillStyle = tone([36, 12, 80 - up * 0.4]);
		pen.fillRect(x - 0.05 * m, high - up, 0.1 * m, up);
		const foot = high - up;
		if (kind < 0.36) bust(pen, x, foot, 0.075 * m, chance);
		else if (kind < 0.62) watch(pen, x, foot, 0.04 * m, chance);
		else if (kind < 0.8) {
			const hue: Hue = one<Hue>(
				[
					[210, 40, 74],
					[0, 0, 94],
					[14, 50, 44]
				],
				chance()
			);
			drum(pen, [x, foot], [0.045 * m, 0.03 * m, 0.13 * m], hue, tone(hue, -20));
		} else {
			// A pair of glasses on its little stand.
			pen.strokeStyle = tone([chance() * 40, 40, 18]);
			pen.lineWidth = 0.007 * m;
			for (const side of [-1, 1]) {
				pen.beginPath();
				pen.ellipse(x + side * 0.032 * m, foot - 0.09 * m, 0.026 * m, 0.02 * m, 0, 0, 7);
				pen.stroke();
			}
		}
	}
}

function words(
	pen: Pen,
	x: number,
	y: number,
	w: number,
	lines: number,
	step: number,
	chance: () => number
) {
	for (let i = 0; i < lines; i++)
		pen.fillRect(x, y + i * step, w * (0.55 + chance() * 0.45), step * 0.42);
}

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
function hours(pen: Pen, s: number) {
	pen.fillStyle = '#f3f1ea';
	pen.fillRect(s * 0.16, s * 0.06, s * 0.68, s * 0.88);
	pen.fillStyle = '#23262b';
	pen.font = `700 ${s * 0.1}px Arial, sans-serif`;
	pen.textAlign = 'center';
	pen.fillText('Öffnungszeiten', s / 2, s * 0.2, s * 0.6);
	pen.font = `${s * 0.085}px Arial, sans-serif`;
	DAYS.forEach((day, i) =>
		pen.fillText(`${day}  ${i < 5 ? '10 – 19' : '10 – 18'}`, s / 2, s * (0.34 + i * 0.095))
	);
}

/** Round and square stickers as they gather beside a door. */
function stickers(pen: Pen, s: number, chance: () => number) {
	for (let i = 0; i < 6; i++) {
		const [x, y] = [s * (0.22 + (i % 2) * 0.4), s * (0.14 + Math.floor(i / 2) * 0.31)];
		pen.fillStyle = tone(one(COVER, chance()));
		if (chance() < 0.4) oval(pen, x + s * 0.1, y + s * 0.09, s * 0.12, s * 0.12);
		else pen.fillRect(x, y, s * 0.3, s * 0.19);
		pen.fillStyle = 'rgba(255,255,255,0.85)';
		pen.fillRect(x + s * 0.05, y + s * 0.07, s * 0.16, s * 0.05);
	}
}

const CALLS = ['Neu', '20 %', 'Offen', 'Angebot', 'Herbst'];
function poster(pen: Pen, s: number, i: number, chance: () => number) {
	const hue = one(COVER, chance());
	const g = pen.createLinearGradient(0, 0, s, s);
	g.addColorStop(0, tone(hue, 12));
	g.addColorStop(1, tone([hue[0] + 30, hue[1], hue[2]], -10));
	pen.fillStyle = g;
	pen.fillRect(s * 0.14, 0, s * 0.72, s);
	const light = hue[2] > 55 ? '#22242a' : '#f4efe4';
	pen.fillStyle = light;
	if (i < CALLS.length) {
		pen.font = `800 ${s * 0.26}px Arial, sans-serif`;
		pen.textAlign = 'center';
		pen.fillText(CALLS[i]!, s / 2, s * 0.46, s * 0.62);
	} else {
		pen.fillStyle = tone([hue[0] + 180, 30, 70]);
		oval(pen, s * (0.4 + chance() * 0.2), s * 0.4, s * 0.2, s * (0.16 + chance() * 0.12));
		pen.fillStyle = light;
		pen.fillRect(s * 0.22, s * 0.72, s * 0.5, s * 0.07);
	}
	words(pen, s * 0.22, s * 0.83, s * 0.5, 2, s * 0.06, chance);
}

/** A slate in front of a kitchen: chalk lines. */
function menu(pen: Pen, s: number, chance: () => number) {
	pen.fillStyle = 'hsl(28 34% 30%)';
	pen.fillRect(s * 0.14, 0, s * 0.72, s);
	pen.fillStyle = '#20231f';
	pen.fillRect(s * 0.19, s * 0.05, s * 0.62, s * 0.9);
	pen.fillStyle = '#d9d6c8';
	words(pen, s * 0.26, s * 0.14, s * 0.4, 9, s * 0.088, chance);
}

const NUMBERS = [3, 5, 7, 8, 11, 12, 14, 16, 19, 21, 23, 24, 27, 30, 32, 36];
/** Four house numbers on one square, white on blue enamel, each half as wide as the square. */
function numbers(pen: Pen, s: number, first: number) {
	for (let i = 0; i < 4; i++) {
		const [x, y] = [(i % 2) * s * 0.5, Math.floor(i / 2) * s * 0.5];
		pen.fillStyle = '#e9ecee';
		pen.fillRect(x + s * 0.02, y + s * 0.07, s * 0.46, s * 0.36);
		pen.fillStyle = '#1b3a7a';
		pen.fillRect(x + s * 0.035, y + s * 0.085, s * 0.43, s * 0.33);
		pen.fillStyle = '#f3f4f2';
		pen.font = `600 ${s * 0.27}px Arial, sans-serif`;
		pen.textAlign = 'center';
		pen.fillText(String(NUMBERS[first + i]), x + s * 0.25, y + s * 0.345);
	}
}

/** Squares side by side: opening hours, stickers, a slate, a card, posters, house numbers. */
export const PAPERS = 16;
export function papers(pen: Pen, _wide: number, high: number): void {
	const chance = chances(83);
	for (let i = 0; i < PAPERS; i++) {
		pen.save();
		pen.translate(i * high, 0);
		pen.beginPath();
		pen.rect(2, 2, high - 4, high - 4);
		pen.clip();
		if (i === 0) hours(pen, high);
		else if (i < 3) stickers(pen, high, chance);
		else if (i === 3) menu(pen, high, chance);
		else if (i === 4) card(pen, high * 0.2, high * 0.3, high * 0.6, high * 0.4);
		else if (i > 11) numbers(pen, high, (i - 12) * 4);
		else poster(pen, high, i - 5, chance);
		pen.restore();
	}
}
