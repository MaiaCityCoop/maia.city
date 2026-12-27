// The contract between the city and everything in it. A part owns one Object3D, builds it once and
// is told about every frame; it never reaches into another part. What they share is the frame.
import type { Object3D, PerspectiveCamera, Texture, Vector3 } from 'three';
import type { HeightAt } from '../city/height';
import type { Outline } from '../city/outlines';
import type { Layer, Season, Weather } from '../film/types';
import type { Baked } from './parts';
import type { Body } from './body';
import type { Sun } from './sun';

/** The sky's and the ground's state right now, eased: 0 is none, 1 is full. */
export type Air = {
	season: Season;
	weather: Weather;
	/** Local clock hour, 0..24. */
	hour: number;
	/** Share of the sky the clouds cover. */
	cover: number;
	rain: number;
	snowfall: number;
	/** Water on the ground, which stays for a while after the rain. */
	wet: number;
	/** Snow lying on whatever faces up. */
	snow: number;
	fog: number;
	/** Metres per second, and where the wind blows to (x, z). */
	wind: number;
	windTo: [number, number];
	/** 0 by day, 1 when street lamps and windows are lit. */
	night: number;
	/** One flash of lightning, decaying within a few tenths of a second. */
	flash: number;
};

export type Quality = 'low' | 'medium' | 'high';

export type Frame = {
	/** Seconds since the last frame, and since the start. A film sets both, so it replays alike. */
	dt: number;
	time: number;
	camera: PerspectiveCamera;
	/** The point the camera looks at, on or near the ground. */
	look: Vector3;
	/** Camera height over the ground, in metres: the one zoom from street to skyline. */
	above: number;
	sun: Sun;
	air: Air;
	quality: Quality;
};

export type Part = {
	layer: Layer;
	object: Object3D;
	update(frame: Frame): void;
	/** Told instead of `update` while the part is hidden: the time to give back what is heavy. */
	away?(frame: Frame): void;
	dispose(): void;
};

/** Does long work in pieces: at every `yield` a picture may be drawn. How many pieces fit between two
 * pictures is for the city to say (render/arrival.ts). Who waits by a clock of their own instead
 * waits for a whole picture every time, and on a slow machine that takes a second. */
export type Turn = <T>(work: () => Generator<unknown, T>) => Promise<T>;

/** For whoever builds without a city: all of it now. */
export const atOnce: Turn = async (work) => {
	const all = work();
	let step = all.next();
	while (!step.done) step = all.next();
	return step.value;
};

/** Tells every part about the frame. What nobody can see does not move, but may tidy up. */
export function tell(parts: Iterable<Part>, frame: Frame): void {
	for (const part of parts)
		if (part.object.visible) part.update(frame);
		else part.away?.(frame);
}

/** What bodies are named from: the map and nothing drawn, so a gate gets the same without a browser. */
export type Ground = {
	/** What one stands on, bridges included. */
	height: HeightAt;
	/** The houses, as the walls know them. */
	list: readonly Outline[];
	baked?: Partial<Baked>;
};
/** Names every body of what a part shows that stands; solid/register.ts has them all by part. */
export type Solids = (ground: Ground) => Body[];

export type Site = { height: HeightAt; cloudShadow: () => Texture | null };
