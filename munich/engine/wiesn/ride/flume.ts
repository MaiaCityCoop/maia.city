// The flume: a stream in a trough that winds round a mountain of boards. A chain hauls the logs
// up, the water carries them, and at the end they shoot down into a pond that takes their pace.
import type { V3 } from '../look/clay';
import { G } from './pace';
import { Rails } from './rails';

/** Where the logs stop: the middle of the quay, its length and its height. */
export const QUAY = { x: 2, z: 13.6, y: 1.35, long: 12 } as const;
export const flumeKnots: readonly V3[] = [
	[QUAY.x, 1.2, QUAY.z],
	[-10, 1.25, QUAY.z],
	[-22, 1.4, 12.6],
	[-28.4, 2, 8],
	[-29.6, 4.4, 1.6],
	[-29.2, 8.6, -5],
	[-26, 12.4, -11.4],
	[-18.6, 14.9, -15.4],
	[-8, 15.2, -15],
	[1.4, 15, -11.4],
	[4.6, 14.7, -4],
	[1, 14.3, 2.6],
	[-6.4, 13.9, 5.2],
	[-14.4, 13.4, 3.4],
	[-18, 12.9, -2.4],
	[-14.8, 12.4, -8],
	[-7.6, 12, -9.4],
	[2, 11.7, -9],
	[7.6, 11.3, -8.8],
	[11.6, 9.4, -8.8],
	[21, 2.4, -8.8],
	[25.6, 1.3, -8],
	[29.6, 1.2, -3.4],
	[30, 1.2, 4],
	[26.4, 1.2, 10.8],
	[18, 1.2, QUAY.z]
];
export const flumeRails = (): Rails =>
	new Rails(flumeKnots, {
		...{ step: 0.4, soft: 2, leans: 2 },
		pace: (v, fall, step, p, s, long) => {
			// Off with the stream; a chain up to the mountain; then the water and the slope.
			if (s < 8) return Math.min(Math.sqrt(2 * 0.5 * s + 0.0004), 1.9);
			const steep = fall / step;
			const lifted = p.x < -20 && p.y > 1.5 && p.y < 14.8;
			let v2 = v * v;
			if (lifted) v2 = 2.6 * 2.6;
			else {
				const flow = p.y > 2 ? 2.8 : 2.2;
				const drag = 0.34 * (v - flow) * Math.max(v / 3, 1) * (steep > 0.2 ? 0.08 : 1);
				v2 += 2 * (steep > 0.02 ? G * steep * 0.94 : 0) * step - 2 * drag * step;
				if (p.y < 1.9 && v > 2.4) v2 -= 2 * 5.4 * step;
			}
			const free = Math.sqrt(Math.max(v2, 1.2));
			return Math.min(free, Math.sqrt(2 * 0.7 * Math.max(long - s, 0) + 0.0004));
		}
	});
