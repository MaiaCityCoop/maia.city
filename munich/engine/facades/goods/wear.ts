// What fashion shops show: clothes on figures without a face, shoes, bags and hats on plinths.
import { chances, type Hue, one, oval, type Pen, round, shape, tone } from './pen';

const CLOTH: Hue[] = [
	[222, 32, 20],
	[215, 10, 28],
	[32, 26, 60],
	[38, 26, 82],
	[8, 40, 36],
	[348, 34, 28],
	[90, 12, 30],
	[208, 30, 44],
	[0, 0, 11],
	[40, 8, 86],
	[24, 34, 34],
	[210, 6, 58],
	[222, 24, 30],
	[30, 10, 46],
	[150, 18, 24],
	[14, 44, 46]
];
type Figure = { x: number; foot: number; m: number; chance: () => number };

/** Light and dark lines that fall as cloth does. */
function folds(pen: Pen, x: number, half: number, y0: number, y1: number, chance: () => number) {
	for (let i = 0; i < 7; i++) {
		const at = x + (chance() * 2 - 1) * half * 0.85;
		pen.strokeStyle = chance() < 0.5 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.13)';
		pen.lineWidth = 1 + chance() * 1.4;
		pen.beginPath();
		pen.moveTo(at, y0);
		pen.lineTo(at + (at - x) * 0.18, y1);
		pen.stroke();
	}
}

function legs(pen: Pen, { x, foot, m, chance }: Figure, hue: Hue) {
	for (const side of [-1, 1]) {
		round(pen, x + side * 0.09 * m - 0.07 * m, x + side * 0.09 * m + 0.07 * m, hue, 16);
		shape(pen, [
			[x + side * 0.005 * m, foot - 0.96 * m],
			[x + side * 0.165 * m, foot - 0.96 * m],
			[x + side * 0.145 * m, foot - 0.06 * m],
			[x + side * 0.045 * m, foot - 0.06 * m]
		]);
		pen.fillStyle = tone([25, 30, 16 + chance() * 14]);
		oval(pen, x + side * 0.1 * m, foot - 0.035 * m, 0.065 * m, 0.035 * m);
	}
}

function skirt(pen: Pen, f: Figure, hue: Hue, wide: number, end: number) {
	const { x, foot, m, chance } = f;
	pen.fillStyle = 'rgb(206,190,172)';
	for (const side of [-1, 1])
		pen.fillRect(x + side * 0.07 * m - 0.03 * m, foot - end * m, 0.06 * m, end * m);
	round(pen, x - wide * m, x + wide * m, hue, 24);
	shape(pen, [
		[x - 0.125 * m, foot - 1.08 * m],
		[x + 0.125 * m, foot - 1.08 * m],
		[x + wide * m, foot - end * m],
		[x - wide * m, foot - end * m]
	]);
	folds(pen, x, wide * m * 0.6, foot - 1.0 * m, foot - end * m, chance);
}

/** Jacket, shirt or coat; it ends `low` metres over the floor. */
function top(pen: Pen, { x, foot, m, chance }: Figure, hue: Hue, low: number, coat: boolean) {
	const y = (h: number) => foot - h * m;
	for (const side of [-1, 1]) {
		round(pen, x + side * 0.23 * m - 0.05 * m, x + side * 0.23 * m + 0.05 * m, hue, 18);
		shape(
			pen,
			[
				[x + side * 0.15 * m, y(1.45)],
				[x + side * 0.215 * m, y(1.42)],
				[x + side * 0.275 * m, y(1.12)],
				[x + side * 0.265 * m, y(0.86)],
				[x + side * 0.205 * m, y(0.86)],
				[x + side * 0.2 * m, y(1.15)]
			],
			true
		);
	}
	round(pen, x - 0.2 * m, x + 0.2 * m, hue, 22);
	shape(pen, [
		[x - 0.06 * m, y(1.5)],
		[x + 0.06 * m, y(1.5)],
		[x + 0.2 * m, y(1.43)],
		[x + 0.15 * m, y(1.08)],
		[x + (low < 0.8 ? 0.21 : 0.165) * m, y(low)],
		[x - (low < 0.8 ? 0.21 : 0.165) * m, y(low)],
		[x - 0.15 * m, y(1.08)],
		[x - 0.2 * m, y(1.43)]
	]);
	folds(pen, x, 0.14 * m, y(1.2), y(low), chance);
	if (!coat) return;
	// Shirt and lapels, then the row of buttons.
	pen.fillStyle = tone([210, 10, 90]);
	shape(pen, [
		[x - 0.05 * m, y(1.49)],
		[x + 0.05 * m, y(1.49)],
		[x, y(1.18)]
	]);
	pen.strokeStyle = 'rgba(0,0,0,0.45)';
	pen.lineWidth = 1.5;
	pen.beginPath();
	pen.moveTo(x - 0.06 * m, y(1.49));
	pen.lineTo(x, y(1.17));
	pen.lineTo(x + 0.06 * m, y(1.49));
	pen.moveTo(x, y(1.17));
	pen.lineTo(x, y(low));
	pen.stroke();
}

function figure(pen: Pen, f: Figure, trousers: boolean) {
	const { x, foot, m, chance } = f;
	const [a, b] = [one(CLOTH, chance()), one(CLOTH, chance())];
	const skin = one<Hue>(
		[
			[32, 18, 78],
			[0, 0, 92],
			[30, 14, 30],
			[28, 24, 62]
		],
		chance()
	);
	pen.fillStyle = 'rgba(40,36,32,0.9)';
	oval(pen, x, foot - 2, 0.2 * m, 0.03 * m);
	round(pen, x - 0.05 * m, x + 0.05 * m, skin, 14);
	pen.fillRect(x - 0.04 * m, foot - 1.6 * m, 0.08 * m, 0.14 * m);
	const kind = trousers ? chance() * 0.5 : 0.5 + chance() * 0.5;
	if (kind < 0.34) {
		legs(pen, f, b);
		top(pen, f, a, chance() < 0.4 ? 0.62 : 0.88, true);
	} else if (kind < 0.5) {
		legs(pen, f, b);
		top(pen, f, a, 0.9, false);
	} else if (kind < 0.82) {
		skirt(pen, f, a, 0.2 + chance() * 0.13, 0.34 + chance() * 0.3);
		top(pen, f, a, 1.06, false);
	} else {
		skirt(pen, f, b, 0.22, 0.45);
		top(pen, f, a, 0.98, chance() < 0.5);
	}
	if (chance() < 0.75) {
		round(pen, x - 0.08 * m, x + 0.08 * m, skin, 18);
		oval(pen, x, foot - 1.7 * m, 0.078 * m, 0.115 * m);
	}
	if (chance() < 0.3) bag(pen, x + 0.27 * m, foot - 0.62 * m, 0.13 * m, one(CLOTH, chance()));
}

/** Trousers in the left half of the strip, skirts and dresses in the right one. */
export function clothes(pen: Pen, wide: number, high: number): void {
	const chance = chances(11);
	const m = high / 2;
	for (let x = 0.4 * m; x < wide - 0.3 * m; x += (0.52 + chance() * 0.42) * m)
		figure(pen, { x, foot: high - 3, m, chance }, x < wide / 2);
}

function bag(pen: Pen, x: number, foot: number, half: number, hue: Hue) {
	pen.strokeStyle = tone(hue, -12);
	pen.lineWidth = Math.max(half * 0.12, 1.5);
	pen.beginPath();
	pen.ellipse(x, foot - half * 1.35, half * 0.55, half * 0.75, 0, Math.PI, 0);
	pen.stroke();
	round(pen, x - half, x + half, hue, 20);
	shape(pen, [
		[x - half * 0.82, foot - half * 1.4],
		[x + half * 0.82, foot - half * 1.4],
		[x + half, foot],
		[x - half, foot]
	]);
	pen.fillStyle = 'rgba(0,0,0,0.25)';
	pen.fillRect(x - half * 0.85, foot - half * 0.95, half * 1.7, 1.5);
	pen.fillStyle = 'hsl(44 50% 60%)';
	pen.fillRect(x - half * 0.1, foot - half * 1.05, half * 0.2, half * 0.2);
}

function shoe(pen: Pen, x: number, foot: number, long: number, hue: Hue, heel: number) {
	const up = heel * long;
	round(pen, x - long / 2, x + long / 2, hue, 18);
	shape(
		pen,
		[
			[x - long * 0.5, foot - up - long * 0.36],
			[x - long * 0.22, foot - up - long * 0.36],
			[x + long * 0.08, foot - long * 0.2 - up * 0.3],
			[x + long * 0.55, foot - long * 0.1],
			[x + long * 0.5, foot],
			[x + long * 0.1, foot],
			[x - long * 0.5, foot - up]
		],
		true
	);
	pen.fillStyle = tone(hue, -18);
	pen.fillRect(x - long * 0.46, foot - up, long * 0.16, up);
	pen.fillRect(x - long * 0.45, foot - 2, long * 0.95, 2);
}

function hat(pen: Pen, x: number, foot: number, half: number, hue: Hue) {
	round(pen, x - half, x + half, hue, 20);
	oval(pen, x, foot - half * 0.1, half, half * 0.2);
	round(pen, x - half * 0.6, x + half * 0.6, hue, 22);
	shape(
		pen,
		[
			[x - half * 0.62, foot - half * 0.1],
			[x - half * 0.6, foot - half * 0.95],
			[x, foot - half * 0.82],
			[x + half * 0.6, foot - half * 0.95],
			[x + half * 0.62, foot - half * 0.1]
		],
		true
	);
	pen.fillStyle = tone(hue, -20);
	pen.fillRect(x - half * 0.56, foot - half * 0.36, half * 1.12, half * 0.18);
}

/** Leather goods, each on its own block: 0.64 metres high. */
export function leather(pen: Pen, wide: number, high: number): void {
	const chance = chances(23);
	const m = high / 0.64;
	for (let x = 0.18 * m; x < wide - 0.2 * m; x += (0.3 + chance() * 0.16) * m) {
		const up = one([0.04, 0.12, 0.2], chance()) * m;
		const half = 0.13 * m;
		pen.fillStyle = `hsl(36 ${8 + chance() * 14}% ${58 + chance() * 30}%)`;
		pen.fillRect(x - half, high - up, half * 2, up);
		pen.fillStyle = 'rgba(0,0,0,0.25)';
		pen.fillRect(x + half * 0.55, high - up, half * 0.45, up);
		const hue = one<Hue>(
			[[22, 46, 30], [16, 40, 20], [0, 0, 10], [30, 40, 52], [350, 46, 32], ...CLOTH],
			chance()
		);
		const kind = chance();
		if (kind < 0.5) {
			const heel = chance() < 0.4 ? 0.3 : 0.08;
			shoe(pen, x - 0.03 * m, high - up, 0.2 * m, hue, heel);
			shoe(pen, x + 0.03 * m, high - up + 2, 0.2 * m, hue, heel);
		} else if (kind < 0.85) bag(pen, x, high - up, 0.12 * m, hue);
		else hat(pen, x, high - up, 0.13 * m, hue);
	}
}
