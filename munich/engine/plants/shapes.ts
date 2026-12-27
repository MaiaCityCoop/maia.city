// Outlines of leaves and flowers, drawn with a pen on a canvas. A leaf points up, its stalk is at
// 0,0 and it is one unit long.
import type { Species } from './species';

export type Pen = CanvasRenderingContext2D;
type Leaf = (pen: Pen) => void;

const heart: Leaf = (p) => {
	p.moveTo(0, 0);
	p.bezierCurveTo(-0.3, -0.16, -0.56, 0.12, -0.44, 0.42);
	p.bezierCurveTo(-0.36, 0.7, -0.12, 0.8, 0, 1);
	p.bezierCurveTo(0.12, 0.8, 0.36, 0.7, 0.44, 0.42);
	p.bezierCurveTo(0.56, 0.12, 0.3, -0.16, 0, 0);
};
const oval =
	(wide: number, tip = 0.15): Leaf =>
	(p) => {
		p.moveTo(0, 0);
		p.bezierCurveTo(-wide, 0.2, -wide * 0.9, 0.75 - tip, 0, 1);
		p.bezierCurveTo(wide * 0.9, 0.75 - tip, wide, 0.2, 0, 0);
	};
/** Five pointed lobes, as maples and planes have. */
const lobed =
	(depth: number): Leaf =>
	(p) => {
		const tips = [-128, -62, 0, 62, 128].map((d) => (d * Math.PI) / 180);
		const long = [0.42, 0.72, 0.86, 0.72, 0.42];
		p.moveTo(0, 0.02);
		tips.forEach((a, i) => {
			const [x, y] = [Math.sin(a) * long[i]!, 0.2 + Math.cos(a) * long[i]!];
			const before = a - 0.52;
			p.lineTo(Math.sin(before) * depth, 0.2 + Math.cos(before) * depth);
			const m = a - 0.17;
			p.lineTo(Math.sin(m) * long[i]! * 0.72, 0.2 + Math.cos(m) * long[i]! * 0.72);
			p.lineTo(x, y);
			const n = a + 0.17;
			p.lineTo(Math.sin(n) * long[i]! * 0.72, 0.2 + Math.cos(n) * long[i]! * 0.72);
		});
		p.lineTo(Math.sin(2.75) * depth, 0.2 + Math.cos(2.75) * depth);
		p.closePath();
	};
const triangle: Leaf = (p) => {
	p.moveTo(0, 0);
	p.bezierCurveTo(-0.3, -0.05, -0.5, 0.12, -0.42, 0.3);
	p.lineTo(0, 1);
	p.lineTo(0.42, 0.3);
	p.bezierCurveTo(0.5, 0.12, 0.3, -0.05, 0, 0);
};

export type Sheet = {
	leaf: Leaf;
	/** Length of a leaf in pixels of a 256 pixel card, and leaves on a full spray. */
	long: number;
	count: number;
	/** Leaflets on one stalk: spread like fingers, or in pairs along it. */
	compound?: 'fingers' | 'pairs';
	flower?: 'candle' | 'ball' | 'dots';
};

export const SHEET: Record<Species, Sheet> = {
	lime: { leaf: heart, long: 21, count: 180 },
	maple: { leaf: lobed(0.34), long: 26, count: 135, flower: 'dots' },
	plane: { leaf: lobed(0.42), long: 27, count: 130 },
	chestnut: { leaf: oval(0.24, -0.12), long: 34, count: 27, compound: 'fingers', flower: 'candle' },
	robinia: { leaf: oval(0.3, 0.05), long: 11, count: 38, compound: 'pairs' },
	hornbeam: { leaf: oval(0.36), long: 20, count: 190 },
	poplar: { leaf: triangle, long: 20, count: 150 },
	spruce: { leaf: oval(0.05), long: 17, count: 0 },
	birch: { leaf: triangle, long: 16, count: 160 },
	cherry: { leaf: oval(0.28), long: 28, count: 100, flower: 'ball' },
	clipped: { leaf: heart, long: 24, count: 165 },
	bush: { leaf: oval(0.34), long: 22, count: 140, flower: 'dots' }
};

const grey = (tone: number) => {
	const v = Math.round(Math.min(Math.max(tone, 0), 1) * 255);
	return `rgb(${v},${v},${v})`;
};

/** One leaf at a place, with a lighter rib and one half in its own shade. `over`: it lies on others
 * and throws a soft shade on them, never on the sky between them. `slim`: how much of its blade it
 * shows, 1 the whole. */
export function drawLeaf(
	pen: Pen,
	leaf: Leaf,
	x: number,
	y: number,
	turn: number,
	long: number,
	tone: number,
	over = false,
	slim = 1
): void {
	if (over) {
		pen.save();
		pen.globalCompositeOperation = 'source-atop';
		pen.translate(x + long * 0.07, y + long * 0.13);
		pen.rotate(turn);
		pen.scale(long * 1.1 * slim, -long * 1.1);
		pen.beginPath();
		leaf(pen);
		pen.fillStyle = 'rgba(12,12,12,0.55)';
		pen.fill();
		pen.restore();
	}
	pen.save();
	pen.translate(x, y);
	pen.rotate(turn);
	pen.scale(long * slim, -long);
	pen.beginPath();
	leaf(pen);
	pen.fillStyle = grey(tone);
	pen.fill();
	pen.save();
	pen.clip();
	pen.fillStyle = grey(tone * 0.86);
	pen.fillRect(0, -1, 1, 3);
	pen.restore();
	pen.strokeStyle = grey(tone * 1.16);
	pen.lineWidth = 1.1 / long;
	pen.beginPath();
	pen.moveTo(0, 0);
	pen.lineTo(0, 0.86);
	pen.stroke();
	pen.restore();
}

export function drawCompound(
	pen: Pen,
	sheet: Sheet,
	x: number,
	y: number,
	turn: number,
	long: number,
	tone: number,
	dice: () => number
): void {
	if (sheet.compound === 'fingers') {
		for (const [i, a] of [-1.75, 1.75, -1.12, 1.12, -0.55, 0.55, 0].entries())
			drawLeaf(
				pen,
				sheet.leaf,
				x,
				y,
				turn + a,
				long * (0.62 + 0.065 * i),
				tone * (0.8 + dice() * 0.36),
				i === 0 || i === 6
			);
		return;
	}
	const stalk = long * 5.2;
	const [dx, dy] = [Math.sin(turn), -Math.cos(turn)];
	pen.strokeStyle = grey(tone * 0.9);
	pen.lineWidth = 1;
	pen.beginPath();
	pen.moveTo(x, y);
	pen.lineTo(x + dx * stalk, y + dy * stalk);
	pen.stroke();
	for (let i = 1; i <= 8; i++) {
		const t = (i / 8.3) * stalk;
		for (const side of i === 8 ? [0] : [-1.25, 1.25])
			drawLeaf(
				pen,
				sheet.leaf,
				x + dx * t,
				y + dy * t,
				turn + side,
				long,
				tone * (0.86 + dice() * 0.24)
			);
	}
}

/** Blossom: upright candles of the chestnut, the cherry's double flowers, small loose clusters. */
export function drawFlower(
	pen: Pen,
	kind: Sheet['flower'],
	x: number,
	y: number,
	dice: () => number
): void {
	const petal = (px: number, py: number, r: number, tone: number) => {
		pen.fillStyle = grey(tone);
		pen.beginPath();
		pen.ellipse(px, py, r, r * 0.8, dice() * 3, 0, 7);
		pen.fill();
	};
	if (kind === 'candle') {
		for (let i = 0; i < 120; i++) {
			const t = dice();
			const wide = 17 * (1 - t) ** 0.7 + 2;
			petal(x + (dice() * 2 - 1) * wide, y - t * 92, 4.6 - t * 1.6, 0.72 + dice() * 0.28);
		}
		return;
	}
	const [n, wide, r] = kind === 'ball' ? [22, 13, 6] : [9, 9, 3.4];
	for (let i = 0; i < n; i++) {
		const [a, d] = [dice() * 6.28, Math.sqrt(dice()) * wide];
		petal(
			x + Math.cos(a) * d,
			y + Math.sin(a) * d,
			r * (0.7 + dice() * 0.5),
			0.74 + dice() * 0.26 - (i < 6 ? 0.16 : 0)
		);
	}
}
