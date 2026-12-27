// The pen all leaves are drawn with: one leaf, one twig, and leaves hung on twigs in the order in
// which they will fall. Red is the tone, green the leaf's own number, blue that order.
import { SHEET } from '../../plants/shapes';
import type { Dice } from './dice';

/** Points along each side of a picture. */
export const SIDE = 512;

export type Pen = CanvasRenderingContext2D;
export type Outline = (pen: Pen) => void;
export type Seat = { x: number; y: number; turn: number };

const byte = (v: number) => Math.round(Math.min(Math.max(v, 0), 1) * 255);
export const ink = (tone: number, own: number, order: number) =>
	`rgb(${byte(tone)},${byte(own)},${byte(order)})`;

/** Broad below the middle, drawn out to a tip: beech, hornbeam, elm. */
const pointed =
	(wide: number): Outline =>
	(p) => {
		p.moveTo(0, 0);
		p.bezierCurveTo(-wide * 0.9, 0.08, -wide * 1.05, 0.52, -wide * 0.3, 0.84);
		p.quadraticCurveTo(-0.05, 0.92, 0, 1);
		p.quadraticCurveTo(0.05, 0.92, wide * 0.3, 0.84);
		p.bezierCurveTo(wide * 1.05, 0.52, wide * 0.9, 0.08, 0, 0);
	};
export const BEECH = pointed(0.36);
export const MAPLE = SHEET.maple.leaf as unknown as Outline;
export const HEART = SHEET.lime.leaf as unknown as Outline;

type Look = {
	tone: number;
	own: number;
	order: number;
	/** Lying dead on the ground: curled, and without the dark rim that parts leaves on a twig. */
	dry?: boolean;
};

/** One leaf, its stalk at x, y: two halves in different light, and a pale rib. */
export function leaf(
	pen: Pen,
	outline: Outline,
	at: Seat,
	long: number,
	wide: number,
	look: Look
): void {
	const { tone, own, order, dry } = look;
	pen.save();
	pen.translate(at.x, at.y);
	pen.rotate(at.turn);
	pen.scale(long * wide, -long);
	pen.beginPath();
	outline(pen);
	pen.fillStyle = ink(tone, own, order);
	pen.fill();
	pen.save();
	pen.clip();
	pen.fillStyle = ink(tone * (dry ? 0.58 : 0.8), own, order);
	pen.fillRect(0, -1, 1, 3);
	pen.restore();
	// A dark rim parts it from the leaf below.
	pen.strokeStyle = ink(tone * (dry ? 0.86 : 0.4), own, order);
	pen.lineWidth = (dry ? 1.4 : 2.2) / long;
	pen.beginPath();
	outline(pen);
	pen.stroke();
	pen.strokeStyle = ink(tone * 1.22, own, order);
	pen.lineWidth = 1.2 / long;
	pen.beginPath();
	pen.moveTo(0, 0);
	pen.lineTo(0, 0.9);
	pen.stroke();
	pen.restore();
}

/** A line of wood that bends a little, thick to thin; gives back places along it. */
export function twig(
	pen: Pen,
	dice: Dice,
	from: Seat,
	long: number,
	wide: number,
	bend = 0.1
): Seat[] {
	const steps = Math.max(Math.round(long / 14), 3);
	const out: Seat[] = [];
	let { x, y, turn } = from;
	for (let i = 0; i < steps; i++) {
		turn += dice.swing() * bend + (i % 2 ? 0.05 : -0.05);
		const [qx, qy] = [x + (Math.sin(turn) * long) / steps, y - (Math.cos(turn) * long) / steps];
		pen.strokeStyle = ink(0.34 + dice.next() * 0.2, 0, 0);
		pen.lineWidth = Math.max(wide * (1 - (0.7 * i) / steps), 1.1);
		pen.beginPath();
		pen.moveTo(x, y);
		pen.lineTo(qx, qy);
		pen.stroke();
		[x, y] = [qx, qy];
		out.push({ x, y, turn });
	}
	return out;
}

export type Hang = { seat: Seat; long: number; wide: number; order: number };

/** Leaves are painted from the first that falls to the last, so what stays lies on top. */
export function hang(pen: Pen, dice: Dice, outline: Outline, all: Hang[]): void {
	const margin = 6;
	for (const { seat, long, wide, order } of all.sort((a, b) => b.order - a.order)) {
		const tip = {
			x: seat.x + Math.sin(seat.turn) * long,
			y: seat.y - Math.cos(seat.turn) * long
		};
		const out = [tip.x, tip.y, seat.x, seat.y].some((v) => v < margin || v > SIDE - margin);
		if (out) continue;
		leaf(pen, outline, seat, long, wide, {
			// Some lie in the shade of others, some shine: that is what makes foliage sparkle.
			tone: 0.1 + 0.9 * dice.next() ** 0.9,
			own: 0.06 + 0.94 * dice.next(),
			order
		});
	}
}
