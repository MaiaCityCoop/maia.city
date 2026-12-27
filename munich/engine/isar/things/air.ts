// How full the lawns by the river are, 0 to 1: an afternoon in July fills them, rain and cold empty
// them, and nobody sleeps there. Whatever people bring along follows the same number.
import type { Air } from '../../part';

const DAY = [
	[0, 0.1],
	[2, 0.02],
	[6, 0],
	[9, 0.05],
	[11, 0.22],
	[13, 0.5],
	[15, 0.75],
	[17, 0.95],
	[19, 1],
	[20.5, 0.85],
	[22, 0.45],
	[24, 0.1]
] as const;
const YEAR: Record<Air['season'], number> = { summer: 1, spring: 0.42, autumn: 0.3, winter: 0.02 };

export type Sky = Pick<Air, 'season' | 'hour' | 'rain' | 'snowfall' | 'snow' | 'cover' | 'wet'>;
export function fullness({ season, hour, rain, snowfall, snow, cover, wet }: Sky): number {
	let day = 0;
	for (let i = 1; i < DAY.length; i++) {
		const [a, b] = [DAY[i - 1]!, DAY[i]!];
		if (hour > b[0]) continue;
		day = a[1] + ((b[1] - a[1]) * (hour - a[0])) / (b[0] - a[0]);
		break;
	}
	const dry = Math.max(1 - 3 * (rain + snowfall) - 0.8 * wet - 2 * snow, 0);
	return day * YEAR[season] * dry * (1 - 0.55 * Math.max(cover - 0.35, 0) * 1.5);
}
