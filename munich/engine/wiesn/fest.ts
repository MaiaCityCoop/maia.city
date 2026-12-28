// When the fair is on: in autumn by itself, or at any time for whoever asks for it, by
// `fest.open = true` in the code or with ?wiesn=on (or off) in the address.
import type { Season } from '../../film/types';

export const fest: { open: boolean | null } = { open: null };
const asked =
	typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('wiesn');
if (asked === 'on' || asked === 'off') fest.open = asked === 'on';

export const isOpen = (season: Season): boolean => fest.open ?? season === 'autumn';

const ease = (from: number, to: number, v: number) =>
	Math.min(Math.max((v - from) / (to - from), 0), 1);
/** How full the lanes are over the day, 0 to 1: from ten in the morning until the last mug. */
export const crowdAt = (hour: number): number =>
	Math.min(
		0.06 + 0.5 * ease(9, 12, hour) + 0.44 * ease(13, 17, hour),
		1 - 0.94 * ease(22.6, 24, hour)
	);
/** Whether the lamps burn, over how dark it is; at half past eleven they go out. */
export const lampsAt = (hour: number, night: number): number =>
	(hour > 23.6 || hour < 9 ? 0.06 : 1) * night;
/** Whether the rides run. */
export const HOURS = 'ten in the morning to half past eleven at night';
export const runsAt = (hour: number): boolean => hour >= 10 && hour < 23.6;
