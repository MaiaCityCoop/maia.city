// The pictures of whatever grows low: flowers of the four seasons, a clipped hedge, and leaves lying
// on the ground. They join the leaf pictures as further layers.
import { drawLeaf, type Pen, SHEET } from './shapes';
import { chance } from './species';

export const TILES = ['flowers', 'hedge', 'litter'] as const;
/** Quarters of the flower picture, by season. */
export const FLOWERS = { spring: 0, summer: 1, autumn: 2, winter: 3 } as const;

const dicer = (seed: number) => {
	let n = 0;
	return () => chance(seed, ++n);
};
const ink = (tone: number) => {
	const v = Math.round(Math.min(Math.max(tone, 0), 1) * 255);
	return `rgb(${v},${v},${v})`;
};
/** Tones under a half are green, the others petals: one picture, two colours. */
const green = (t: number) => ink(0.06 + t * 0.36);
const petal = (t: number) => ink(0.6 + t * 0.4);

function blade(
	pen: Pen,
	x: number,
	y: number,
	dx: number,
	long: number,
	wide: number,
	tone: number
): void {
	pen.fillStyle = green(tone);
	pen.beginPath();
	pen.moveTo(x - wide, y);
	pen.quadraticCurveTo(x - wide + dx * 0.3, y - long * 0.6, x + dx, y - long);
	pen.quadraticCurveTo(x + wide + dx * 0.4, y - long * 0.5, x + wide, y);
	pen.fill();
}

function tulips(pen: Pen, size: number, dice: () => number): void {
	for (let i = 0; i < 26; i++)
		blade(
			pen,
			24 + dice() * (size - 48),
			size,
			(dice() - 0.5) * 60,
			60 + dice() * 80,
			4 + dice() * 4,
			dice()
		);
	for (let i = 0; i < 13; i++) {
		const [x, high] = [26 + dice() * (size - 52), 110 + dice() * 105];
		blade(pen, x, size, 0, high, 1.6, 0.8);
		const y = size - high;
		const t = dice();
		for (const side of [-1, 1, 0]) {
			pen.fillStyle = petal(t * 0.6 + (side ? 0 : 0.4));
			pen.beginPath();
			pen.ellipse(x + side * 6, y, 8, 17, side * 0.22, 0, 7);
			pen.fill();
		}
	}
}

function mound(pen: Pen, size: number, dice: () => number, heads: number, radius: number): void {
	const high = (x: number) => size * 0.72 * Math.sqrt(Math.max(1 - (x / (size / 2) - 1) ** 2, 0));
	for (let i = 0; i < 260; i++) {
		const x = 14 + dice() * (size - 28);
		const y = size - dice() * high(x);
		pen.fillStyle = green(0.2 + dice() * 0.8);
		pen.beginPath();
		pen.ellipse(x, y, 5 + dice() * 7, 3 + dice() * 4, dice() * 3, 0, 7);
		pen.fill();
	}
	for (let i = 0; i < heads; i++) {
		const x = 22 + dice() * (size - 44);
		const y = size - 12 - (0.15 + dice() * 0.85) * high(x);
		const t = dice();
		for (let k = 0; k < 7; k++) {
			pen.fillStyle = petal(t * 0.5 + dice() * 0.5);
			pen.beginPath();
			pen.ellipse(
				x + Math.cos(k * 0.9) * radius * 0.6,
				y + Math.sin(k * 0.9) * radius * 0.5,
				radius * 0.6,
				radius * 0.4,
				k * 0.9,
				0,
				7
			);
			pen.fill();
		}
	}
}

/** In winter beds lie under fir branches and a few dry stalks. */
function covered(pen: Pen, size: number, dice: () => number): void {
	for (let i = 0; i < 90; i++) {
		const [x, y] = [20 + dice() * (size - 40), size - dice() * 46];
		blade(pen, x, y + 10, (dice() - 0.5) * 70, 16 + dice() * 26, 1.8, dice() * 0.7);
	}
}

export function drawTile(pen: Pen, tile: (typeof TILES)[number], side: number): void {
	const half = side / 2;
	const each = (draw: (size: number, dice: () => number, i: number) => void) => {
		for (let i = 0; i < 4; i++) {
			pen.save();
			pen.translate((i % 2) * half, (i >> 1) * half);
			pen.beginPath();
			pen.rect(1, 1, half - 2, half - 2);
			pen.clip();
			draw(half, dicer(900 + i), i);
			pen.restore();
		}
	};
	if (tile === 'flowers') {
		each((size, dice, i) => {
			const summer = i === FLOWERS.summer;
			if (i === FLOWERS.spring) tulips(pen, size, dice);
			else if (i === FLOWERS.winter) covered(pen, size, dice);
			else mound(pen, size, dice, summer ? 30 : 44, summer ? 15 : 10);
		});
		return;
	}
	const dice = dicer(tile === 'hedge' ? 501 : 777);
	if (tile === 'hedge') {
		pen.fillStyle = ink(0.16);
		pen.fillRect(0, 0, side, side);
		// Small leaves without a gap, repeating at the edges; the last ones are the brightest.
		for (let i = 0; i < 2600; i++) {
			const [x, y, turn] = [dice() * side, dice() * side, dice() * 6.28];
			const tone = 0.22 + (i / 2600) * 0.42 + dice() * 0.24;
			const long = 15 + dice() * 9;
			for (const a of x < 30 ? [x, x + side] : x > side - 30 ? [x, x - side] : [x])
				for (const b of y < 30 ? [y, y + side] : y > side - 30 ? [y, y - side] : [y])
					drawLeaf(pen, SHEET.bush.leaf, a, b, turn, long, tone);
		}
		return;
	}
	each((size, own, i) => {
		// Three quarters are leaves strewn loosely, the last one is a single leaf in the air.
		if (i === 3)
			return drawLeaf(pen, SHEET.maple.leaf, size / 2, size * 0.86, 0, size * 0.74, 0.78);
		for (let k = 0; k < 150; k++) {
			// Thinner towards the edge, so that two heaps run into each other.
			const [a, d] = [own() * 6.28, own() ** 0.8 * size * 0.46];
			const leaf =
				own() < 0.5 ? SHEET.maple.leaf : own() < 0.6 ? SHEET.lime.leaf : SHEET.hornbeam.leaf;
			drawLeaf(
				pen,
				leaf,
				size / 2 + Math.cos(a) * d,
				size / 2 + Math.sin(a) * d,
				own() * 6.28,
				7 + own() * 6,
				0.5 + own() * 0.45
			);
		}
	});
}
