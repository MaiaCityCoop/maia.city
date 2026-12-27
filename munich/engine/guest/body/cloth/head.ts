// The head is never seen by whoever wears it, only its shadow and its dim image in a dark window.
import { type Hold, trunk } from '../bones';
import type { Clay } from '../clay';
import { curve, sheet, soft } from './sheet';

/** Height, half width, front, back. */
const HEAD = curve([
	[1.822, 0.004, 0.004, 0.004],
	[1.814, 0.036, 0.04, 0.046],
	[1.79, 0.06, 0.072, 0.082],
	[1.75, 0.073, 0.092, 0.1],
	[1.7, 0.075, 0.095, 0.1],
	[1.65, 0.07, 0.094, 0.084],
	[1.61, 0.058, 0.092, 0.06],
	[1.585, 0.04, 0.074, 0.05],
	[1.57, 0.054, 0.05, 0.056],
	[1.48, 0.062, 0.056, 0.062]
]);
const hold = (y: number): Hold => {
	const t = soft(1.55, 1.62, y);
	return t > 0.99
		? [[trunk('head'), 1]]
		: (
				[
					[trunk('head'), t],
					[trunk('neck'), 1 - t]
				] as const
			).filter(([, w]) => w > 0.003);
};

/** `long` is how far the hair hangs down behind, in metres from the crown. */
export function buildHead(clay: Clay, long = 0.12): void {
	const line = 1.822 - long;
	sheet(clay, {
		stuff(u, v) {
			const y = 1.822 - v * 0.342;
			const front = Math.abs(u - 0.5);
			// Hair over the forehead, beside the temples and down the back.
			return y > 1.765 || (front > 0.24 && y > line) ? 'hair' : 'face';
		},
		around: 20,
		rows: [0, 0.03, 0.09, 0.17, 0.25, 0.33, 0.42, 0.5, 0.58, 0.65, 0.7, 0.75, 1],
		closed: true,
		at(u, v) {
			const y = 1.822 - v * 0.342;
			const front = Math.abs(u - 0.5);
			const hair = y > 1.765 || (front > 0.24 && y > line) ? 0.012 : 0;
			const nose = 0.022 * soft(0.05, 0, front) * soft(1.635, 1.65, y) * soft(1.7, 1.66, y);
			const a = u * Math.PI * 2;
			const [w, f, b] = [HEAD(y, 1) + hair, HEAD(y, 2) + hair + nose, HEAD(y, 3) + hair];
			const c = Math.cos(a);
			return [Math.sin(a) * w, y, 0.012 + c * (c > 0 ? b : f)];
		},
		hold: (_u, _v, [, y]) => hold(y),
		uv: (u, v) => [u * 0.5, v * 0.34]
	});
}
