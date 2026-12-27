// The green dome of St. Lukas: sheet copper of 1896. Each strip between two seams has weathered in
// its own way, and brown water has run down from the lantern along some of them.
import type { Clay, V2, V3 } from '../kit/clay';
import { colour, type RGB, type Skin } from '../kit/skins';
import { chance } from './kit-panes';

/** The brown green of the runs, and the pale bloom of the strips the rain washes. */
const [RUN, PALE] = [colour(0x6f745c), colour(0xb3c4b2)];

const blend = (a: RGB, b: RGB, t: number): RGB => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t
];

/** A hood of eight sides from its rings [radius, height], strip by strip. */
export function sheets(c: Clay, hood: readonly V2[], green: Skin): void {
	const n = c.detail ? 5 : 1;
	const [low, high] = [hood[0]![1], hood.at(-1)![1]];
	const at = (a: number, b: number, t: number, [r, y]: V2): V3 => [
		r * (Math.cos(a) * (1 - t) + Math.cos(b) * t),
		y,
		r * (Math.sin(a) * (1 - t) + Math.sin(b) * t)
	];
	for (let i = 0; i < 8; i++) {
		const [a, b] = [((i - 0.5) * Math.PI) / 4, ((i + 0.5) * Math.PI) / 4];
		for (let k = 0; k < n; k++) {
			const [wet, pale] = [chance(c, i * 3.1, k * 1.7, 2), chance(c, i * 2.3, k * 4.1, 7)];
			// Next to a rib the water runs thickest.
			const run = (n > 1 && (k === 0 || k === n - 1) ? 0.55 : 0.1) + wet * 0.5;
			for (let j = 0; j + 1 < hood.length; j++) {
				const up = ((hood[j]![1] + hood[j + 1]![1]) / 2 - low) / (high - low);
				// From afar a side is one strip, and a step of colour across it would show.
				const brown = c.detail ? Math.min(run * (0.25 + up * 0.9), 0.95) : 0.2 + wet * 0.15;
				const tint = blend(blend(green.tint, PALE, pale * 0.6), RUN, brown);
				c.flat(
					[
						at(a, b, (k + 1) / n, hood[j]!),
						at(a, b, k / n, hood[j]!),
						at(a, b, k / n, hood[j + 1]!),
						at(a, b, (k + 1) / n, hood[j + 1]!)
					],
					{ ...green, tint }
				);
			}
		}
	}
}
