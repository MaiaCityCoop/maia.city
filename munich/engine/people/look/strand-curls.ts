// Locks of curls: each hair is wound up, so it cannot be drawn row by row as the others are.
import { chance } from '../random';
import { lay, type Sheet, TALL, WIDE } from './strand-sheet';

/** A curl is a hair wound up: it comes to the front in a bow, and goes back behind the next. */
export function curls(s: Sheet, seed: number, tight: boolean): void {
	const r = (i: number, salt: number) => chance(seed * 1013 + i, salt);
	const bunches = tight ? 34 : 13;
	const each = tight ? 9 : 24;
	const bits: { x: number; y: number; half: number; tone: number; high: number; shift: number }[] =
		[];
	for (let b = 0; b < bunches; b++) {
		// Strewn over an oval, so that the rim of the card has no straight side.
		const far = Math.sqrt((b + 0.4) / bunches) * (tight ? 0.4 : 0.31);
		const [cx, cy] = [
			0.5 + Math.sin(b * 2.399963) * far,
			0.5 + Math.cos(b * 2.399963) * far * 1.02
		];
		const size = (tight ? 0.085 : 0.15) * (0.75 + 0.5 * r(b, 1));
		const [turn, flat, tilt] = [r(b, 2) * 6.28, 0.62 + 0.38 * r(b, 3), r(b, 4) * 3.14];
		const [over, light] = [r(b, 5), r(b, 6) - 0.5];
		const [c, d] = [Math.cos(tilt), Math.sin(tilt)];
		for (let i = 0; i < each; i++) {
			const own = size * (1 + (tight ? 0.5 : 0.42) * (r(b * 97 + i, 7) - 0.62));
			const [ox, oy] = [(r(b * 97 + i, 8) - 0.5) * 0.02, (r(b * 97 + i, 9) - 0.5) * 0.02];
			const round = 4.6 + 1.4 * r(b * 97 + i, 10);
			const tone = 0.5 + 0.1 * light + 0.16 * (r(b * 97 + i, 11) - 0.5);
			const steps = Math.ceil(own * WIDE * round * 0.8);
			for (let k = 0; k <= steps; k++) {
				const a = turn + (k / steps) * round;
				const [u, w] = [Math.cos(a) * own, Math.sin(a) * own * flat];
				// Its outer bow lies in front, and light runs over it there.
				const front = 0.5 + 0.5 * Math.sin((k / steps) * Math.PI);
				bits.push({
					x: (cx + ox + u * c - w * d) * WIDE,
					y: ((cy + oy) * WIDE + (u * d + w * c) * WIDE * 1) * (TALL / WIDE),
					half: (0.7 + 0.5 * r(b * 97 + i, 12)) * (0.45 + 0.55 * front),
					tone,
					high: 0.12 + 0.5 * front + 0.3 * over + 0.12 * (r(b * 97 + i, 13) - 0.5),
					shift: 0.5 + 0.45 * Math.sin(a - turn - round / 2) * 0.6 + 0.3 * light
				});
			}
		}
	}
	// From the lowest to the highest, in 32 heaps: to sort them all would take longer than to paint them.
	const heaps = Array.from({ length: 32 }, () => [] as typeof bits);
	for (const q of bits) heaps[Math.min(Math.max(Math.floor(q.high * 32), 0), 31)]!.push(q);
	for (const heap of heaps) for (const q of heap) dab(s, q);
}

/** One point of a curl: twice as long as it is wide, because the picture is. */
function dab(
	s: Sheet,
	q: { x: number; y: number; half: number; tone: number; high: number; shift: number }
): void {
	for (let y = Math.floor(q.y - 2 * q.half - 1); y <= q.y + 2 * q.half + 1; y++)
		for (let x = Math.floor(q.x - q.half - 0.5); x <= q.x + q.half + 0.5; x++) {
			if (x < 1 || x >= WIDE - 1 || y < 1 || y >= TALL - 1) continue;
			const [dx, dy] = [x + 0.5 - q.x, (y + 0.5 - q.y) / 2];
			const far = Math.sqrt(dx * dx + dy * dy);
			const much = Math.min(q.half + 0.5 - far, 1);
			if (much > 0) lay(s, y * WIDE + x, much * 0.8, q.tone, q.high, q.shift);
		}
}
