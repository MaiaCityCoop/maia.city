// What the year does to grass. Colours are the light a single leaf sends back and lets through,
// linear, for red, green and blue; the canopy's darker, richer green follows from them (light.ts).
import type { Season } from '../../film/types';
import type { Air } from '../part';

export type RGB = readonly [number, number, number];

export type Year = {
	/** A leaf in full growth: what it reflects and what shines through it. */
	leaf: RGB;
	through: RGB;
	/** A leaf in dry or poor ground. */
	poor: RGB;
	/** Dead leaves among the living. */
	straw: RGB;
	/** How many are dead or dry where the ground is neither dry nor wet. */
	dry: number;
	/** Times the height a mixture has in June, and how much of it the frost has laid flat. */
	tall: number;
	laid: number;
	/** Fallen leaves on the grass, as a share of the ground. */
	fallen: number;
	/** Flowers per square metre in their best patches: daisy, dandelion, its clock, clover, others. */
	daisy: number;
	dandelion: number;
	clock: number;
	clover: number;
	sown: number;
};

export const YEAR: Record<Season, Year> = {
	spring: {
		leaf: [0.142, 0.205, 0.074],
		through: [0.12, 0.2, 0.038],
		poor: [0.198, 0.216, 0.094],
		straw: [0.3, 0.25, 0.14],
		dry: 0.16,
		tall: 0.8,
		laid: 0.05,
		fallen: 0,
		daisy: 55,
		dandelion: 16,
		clock: 3,
		clover: 0,
		sown: 8
	},
	summer: {
		leaf: [0.157, 0.2, 0.08],
		through: [0.125, 0.178, 0.04],
		poor: [0.232, 0.224, 0.112],
		straw: [0.36, 0.29, 0.155],
		dry: 0.33,
		tall: 1,
		laid: 0.1,
		fallen: 0.006,
		daisy: 16,
		dandelion: 1.6,
		clock: 1.2,
		clover: 14,
		sown: 80
	},
	autumn: {
		leaf: [0.145, 0.178, 0.076],
		through: [0.126, 0.162, 0.038],
		poor: [0.222, 0.205, 0.104],
		straw: [0.3, 0.22, 0.11],
		dry: 0.36,
		tall: 0.85,
		laid: 0.25,
		fallen: 0.2,
		daisy: 5,
		dandelion: 0.8,
		clock: 0.3,
		clover: 2,
		sown: 1.5
	},
	winter: {
		leaf: [0.128, 0.158, 0.07],
		through: [0.104, 0.118, 0.036],
		poor: [0.21, 0.186, 0.112],
		straw: [0.27, 0.215, 0.135],
		dry: 0.34,
		tall: 0.55,
		laid: 0.5,
		fallen: 0.015,
		daisy: 0.8,
		dandelion: 0,
		clock: 0,
		clover: 0,
		sown: 0
	}
};

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** Hoar frost, 0 to 1: clear, still winter nights leave it, and it goes by late morning. */
export function frostOf(air: Pick<Air, 'season' | 'hour' | 'rain' | 'wind' | 'cover' | 'wet'>) {
	if (air.season !== 'winter') return 0;
	const night = 1 - smooth(9.5, 12.5, air.hour) + smooth(20, 23, air.hour);
	const still = (1 - smooth(0.5, 0.9, air.cover)) * (1 - smooth(4, 8, air.wind));
	return Math.min(night, 1) * still * (1 - Math.min(air.rain * 4 + air.wet, 1));
}
