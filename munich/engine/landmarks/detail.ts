// When a landmark shows its small parts: near enough to see them, and never further. They are moulded
// a short walk earlier, and let go when somebody has left: each of these shapes weighs megabytes.
import type { Vector3 } from 'three';
import type { Quality } from '../part';
import type { Model } from './models/model';

/** Metres from a building's edge within which its small parts are drawn. */
const NEAR: Record<Quality, number> = { low: 60, medium: 110, high: 170 };

/** What has to be known of an eye and of a building to say so. */
type Eye = Pick<Vector3, 'x' | 'y' | 'z'>;
type Stands = Pick<Model, 'at' | 'reach' | 'near'>;

/** Metres to its edge. How high one stands counts for less: towers reach up to meet the eye. */
export const toEdge = (eye: Eye, { at: [x, z], reach }: Stands): number =>
	Math.hypot(eye.x - x, eye.y * 0.6, eye.z - z) - reach;

/** Metres to its edge within which the small parts of this one are drawn. */
export const within = ({ near }: Pick<Stands, 'near'>, quality: Quality): number =>
	Math.min(NEAR[quality], near ?? Infinity);

export const nearby = (eye: Eye, model: Stands, quality: Quality): boolean =>
	toEdge(eye, model) < within(model, quality);

/** Metres before the small parts show at which they are moulded, and at which they are let go. */
const AHEAD = 90;
const GONE: Record<Quality, number> = { low: 300, medium: 500, high: 700 };

export const soon = (eye: Eye, model: Stands, quality: Quality): boolean =>
	toEdge(eye, model) < within(model, quality) + AHEAD;

export const left = (eye: Eye, model: Stands, quality: Quality): boolean =>
	toEdge(eye, model) > GONE[quality];
