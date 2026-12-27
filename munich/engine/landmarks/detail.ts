// When a landmark shows its small parts: near enough to see them, and never further. They are moulded
// a short walk earlier, and let go when somebody has left: each of these shapes weighs megabytes.
import type { Vector3 } from 'three';
import type { Quality } from '../part';
import type { Model } from './models/model';

/** Metres from a building's edge within which its small parts are drawn. */
const NEAR: Record<Quality, number> = { low: 60, medium: 110, high: 170 };

/** Metres to its edge. How high one stands counts for less: towers reach up to meet the eye. */
export const toEdge = (eye: Vector3, { at: [x, z], reach }: Model): number =>
	Math.hypot(eye.x - x, eye.y * 0.6, eye.z - z) - reach;

const within = ({ near }: Model, quality: Quality) => Math.min(NEAR[quality], near ?? Infinity);

export const nearby = (eye: Vector3, model: Model, quality: Quality): boolean =>
	toEdge(eye, model) < within(model, quality);

/** Metres before the small parts show at which they are moulded, and at which they are let go. */
const AHEAD = 90;
const GONE: Record<Quality, number> = { low: 300, medium: 500, high: 700 };

export const soon = (eye: Vector3, model: Model, quality: Quality): boolean =>
	toEdge(eye, model) < within(model, quality) + AHEAD;

export const left = (eye: Vector3, model: Model, quality: Quality): boolean =>
	toEdge(eye, model) > GONE[quality];
