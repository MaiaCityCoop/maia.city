// The way from a thing on the wall to the same thing in the city, as a piece of a link:
// #at=-132,48&stand=14. The city's page reads it with `readVisit` and flies there from above.
import type { Place } from './thing';

export type Visit = { x: number; z: number; stand: number };

/** `stand` is how far away one lands, in metres, so that the whole thing is in view. */
export const written = ({ x, z }: Place, stand: number): string =>
	`#at=${x.toFixed(1)},${z.toFixed(1)}&stand=${Math.round(Math.min(Math.max(stand, 4), 160))}`;

export function readVisit(hash: string): Visit | null {
	const more = new URLSearchParams(hash.replace(/^#/, ''));
	const [x, z] = (more.get('at') ?? '').split(',').map(Number);
	if (x === undefined || z === undefined || !Number.isFinite(x) || !Number.isFinite(z)) return null;
	const stand = Number(more.get('stand') ?? 12);
	return { x, z, stand: Number.isFinite(stand) ? Math.min(Math.max(stand, 4), 160) : 12 };
}

/** Where one stands to look at the place, and which way one faces: north is 0, east a quarter. */
export function landing({ x, z, stand }: Visit): { x: number; z: number; yaw: number } {
	const yaw = -0.5;
	return { x: x - Math.sin(yaw) * stand, z: z + Math.cos(yaw) * stand, yaw };
}
